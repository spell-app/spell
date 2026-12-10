import JSON5 from "json5"
// semver's functions one by one:  its whole barrel is 6.7 KB brotli in the language worker (epic `solid-2-final` I64)
import major from "semver/functions/major"
import satisfies from "semver/functions/satisfies"
import valid from "semver/functions/valid"

import { placeIdFor } from "spell/places/places.types"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"

/**
 * A project's declarations:  everything it added to scope while parsing, as plain data -- see `SP.SpellDeclarationsData`.
 * - Why:  they live in `<Project>.declarations.json5`, committed beside its source,
 *   so another project can import it WITHOUT re-parsing its `.spell` files.
 * - Gathered from the AST, in two steps:
 *   - while compiling, `commentFor()` gives each declaring statement a `/*! SPELL: DECLARES {...} *\/` comment
 *     above its code -- a MARKER, never written to disk
 *   - `split()` takes the markers back OUT of the project's compiled text, into the declarations,
 *     noting where each statement's code starts (`codeLines`), so a Type Explorer can still show it
 * - Each marker is a JS object literal, read back with `JSON5`.
 * - `read()` reads a declarations file.
 * - `load()` replays it into another project's import layer.
 * - A project compiled before the file existed has its declarations in its compiled `.js` instead:
 *   `fromComments()`.
 */
export class SpellDeclarations {
  ////////////////
  // ## Writing
  ////////////////

  /**
   * Project `scope`'s compiled text, with markers (see `commentFor()`), split in two:
   * - `code`:  the text, markers out
   * - `declarations`:  its versions, what it `provides`, each marker's statement and where its code starts
   *
   * - `version` / `exports` come from its project file -- see `provides()`.
   * - `languages`:  the languages its files are written in, in file order, e.g. `["en", "es"]`:
   *   its declarations say them with the one its program speaks first (`speakingFirst()`), and none for English alone.
   * - `packs`:  the component packs its running code loads, by module (`SpellProject.packModules`):  so a project
   *   importing it loads them too;  none says nothing.
   * - A marker MUST start its line, and end one:  as `ASTPreservedComment` writes it, indented in a class body.
   */
  static split(
    compiled: string,
    scope: P.ProjectScope,
    {
      version,
      exports,
      languages = [],
      packs = []
    }: { version?: string; exports?: string[]; languages?: string[]; packs?: string[] } = {}
  ): { code: string; declarations: SP.SpellDeclarationsData } {
    const code: string[] = []
    const statements: SP.SpellDeclaration[] = []
    const codeLines: number[] = []
    const lines = compiled.split("\n")
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index]!
      if (!MARKER_START.test(line)) {
        code.push(line)
        continue
      }
      const body: string[] = []
      while (index < lines.length && !MARKER_END.test(lines[index]!)) body.push(lines[index++]!)
      body.push(lines[index] ?? "")
      const literal = body.join("\n")
      statements.push(
        JSON5.parse<SP.SpellDeclaration>(literal.slice(literal.indexOf("{"), literal.lastIndexOf("}") + 1))
      )
      codeLines.push(code.length)
    }
    const spoken = SpellDeclarations.speakingFirst(languages, statements)
    const subclasses = SpellDeclarations.subclassesOf(scope, statements)
    const declarations = definedOnly({
      version,
      spellVersion: SP.SPELL_VERSION,
      // English alone, the default, says nothing:  every English project's declarations stay as they were
      languages: spoken.length === 1 && spoken[0] === SP.SpellWords.LANG ? undefined : spoken,
      provides: SpellDeclarations.provides(scope, exports, subclasses),
      subclasses: subclasses.length ? subclasses : undefined,
      packs: packs.length ? packs : undefined,
      alonePages: SpellDeclarations.alonePagesOf(scope),
      statements,
      codeLines
    })
    return { code: code.join("\n"), declarations }
  }

  /**
   * Each page alone in its file in project `scope`, its class's name by its file, from the project's folder:
   * `{ Chrome: "/Chrome.spell" }` (`SP.SpellDeclarationsData.alonePages`);  `undefined` for none.
   * - Declared before anything parses (`SP.AlonePage.declareIn()`):  a site's frame, compiled without them, has them.
   */
  static alonePagesOf(scope: P.ProjectScope): Record<string, string> | undefined {
    const pages = scope.types
      .get()
      .filter((type) => type.alonePage)
      .map((type) => [type.name, fileInProject(type.alonePage!)] as const)
    return pages.length ? Object.fromEntries(pages) : undefined
  }

  /**
   * Names parsed project `scope` offers importers:  its own types, then its top-level functions.
   * - `exports` from its project file limits them, default everything.
   * - Throws if it names something the project doesn't declare.
   */
  static provides(scope: P.ProjectScope, exports?: string[], subclasses: string[] = []): string[] {
    // a property's kind has no class to export:  an importer makes it again (`P.ValueKind.property`)
    const types = scope.types
      .get()
      .filter((type) => !type.stub && !type.valueKind?.property)
      .map((type) => type.name)
    const functions = scope.rules
      .get()
      .filter(({ declaredBy }) => declaredBy?.rule.getDeclaration(declaredBy)?.kind === "function")
      .map((rule) => rule.name)
    const declared = [...types, ...subclasses, ...functions]
    const unknown = exports?.find((name) => !declared.includes(name))
    if (unknown) {
      throw new P.ParserError({
        message: `'${scope.name}' exports '${unknown}', which it doesn't declare.`,
        activity: "SpellDeclarations.provides",
        params: { exports }
      })
    }
    return exports ?? declared
  }

  /**
   * The imported types project `scope` adds members to, in the order its `statements` first do, e.g. `["Card"]`:
   * each compiles to a class of our own extending the imported one -- see `SP.subclassImportedTypes()`.
   * - Not one imported under another name (`Card:Playingcard`):  that one is patched, as before.
   */
  static subclassesOf(scope: P.ProjectScope, statements: SP.SpellDeclaration[]): string[] {
    const imports = scope.parentScope
    if (!(imports instanceof P.ImportScope)) return []
    const names = statements.flatMap(({ of, type }) => (of && !type ? [of] : []))
    return [...new Set(names)].filter((name) => {
      const type = imports.types.get(name, "LOCAL_ONLY")
      return !!type && !type.runtimeName && imports.origins.has(name)
    })
  }

  /**
   * `/*! SPELL: DECLARES {...} *\/` comment for `statement`, to compile just above its code.
   * - `undefined` if it declared nothing another project could see.  See `declarationFor()`.
   * - Props packed a few to a line, then where it is (`defined`) last on its own:  3-8 lines all told
   *   (8 for a group's first member, its description on a line of its own).
   * - `group`:  the group of its template's members it's under, or the heading (epic `debut` P26) -- see
   *   `declarationFor()`.
   */
  static commentFor(statement: P.Match, group?: SP.MemberGroup): P.ASTPreservedComment | undefined {
    const lines = SpellDeclarations.commentLines(statement, group)
    return lines && new DeclaresComment(statement, { lines, group })
  }

  /** The lines of `commentFor()`'s comment, worked out now -- `undefined` if `statement` declared nothing. */
  static commentLines(statement: P.Match, group?: SP.MemberGroup): string[] | undefined {
    const declaration = SpellDeclarations.declarationFor(statement, group)
    if (!declaration) return undefined
    const { defined, ...props } = declaration
    const lines = [`${DECLARES_MARKER} {`, ...packProps(props)]
    lines.push(...packProps(definedOnly({ defined })))
    lines.push("}")
    return lines
  }

  /**
   * What `statement` declared, as ONE flat object:  from the scope records it noted while parsing.
   * - Those are `match.data.declared` -- see `P.ScopeList.noteDeclared()`.
   * - `undefined` if nothing another project could see.
   * - Records share keys, e.g. a method's `of` is also its rule's owner.
   *   Throws if two disagree.
   * - Leaves out what loading works out again -- see `SP.SpellDeclaration`.
   * - Its `kind` and `name` are what its rule's `getDeclaration()` says -- unless a key already says, e.g. `type`.
   * - Skips:
   *   - what it no longer declares, e.g. a type it stubbed which a later `a card is a thing` claimed
   *   - what never leaves its file, e.g. local variables
   *   - the kind of a property's values, e.g. `CardSuit` (`P.ValueKind.property`):
   *     loading makes it again from the property's list -- see `loadVariables()`
   * - A record is ours if its `declaredBy` holds the SAME `declared` list:
   *   - this statement
   *   - or a clone of it which incremental parsing re-bodied (`BlockLine.reparseBody()`):
   *     `Match.clone()` copies `data` shallowly
   * - Throws if a rule it built wasn't `specialize()`d from a class with an `importableAs`:
   *   another project couldn't rebuild it.  See `P.Rule.importableAs`.
   * - `group`:  the group of its template's members it's under (`- group "rank"`), or the heading
   *   (`## turning it over`), which `Block` hands down (epic `debut` P26):
   *   - a MEMBER (one with `of`) notes its name, `group: "rank"`, so the words file can list a type's members
   *     by group (`SP.SpellWords`)
   *   - the group's first member notes its description too, `groupDescription: "Ace is low"`
   *   - NOT the group's own line:  a marker there would leave a line behind in the compiled code
   */
  static declarationFor(statement: P.Match, group?: SP.MemberGroup): SP.SpellDeclaration | undefined {
    const declared = (statement.data as { declared?: unknown[] }).declared ?? []
    const mine = declared.filter(
      (item) => ((item as { declaredBy?: P.Match }).declaredBy?.data as { declared?: unknown[] })?.declared === declared
    )
    const declaration: SP.SpellDeclaration = {}
    const constants: string[] = []
    const constantOutputs: Record<string, string> = {}
    for (const item of mine) {
      if (item instanceof P.TypeScope) {
        // a property's kind, e.g. `CardSuit`:  loading makes it again from the property's own list
        if (!item.stub && !item.valueKind?.property) {
          const { name: type, superType, aka, gender, itemType, units } = item
          const place = SpellDeclarations.placeDeclaration(item)
          merge({ type, superType, aka, gender, itemType, units, place, savedIn: savedDeclaration(item) })
        }
      } else if (item instanceof P.ScopeMethod) {
        merge(SpellDeclarations.methodDeclaration(item))
      } else if (item instanceof P.ScopeVariable) {
        // a saved type's two times come with its `savedIn`:  `loadSaved()`
        if (item.isSavedTime) continue
        // a thing's last list comes with its list, the one this statement declares:  `loadVariables()`
        if (item.lastOwner) continue
        if (item.scope instanceof P.TypeScope) merge(SpellDeclarations.variableDeclaration(item, item.scope, mine))
      } else if (item instanceof P.ScopeConstant) {
        constants.push(item.name)
        if (item.output !== `'${item.name}'`) constantOutputs[item.name] = item.output
      } else if (isScopeRule(item)) {
        merge({ ...SpellDeclarations.ruleDeclaration(item), of: SpellDeclarations.ownerOf(statement) })
      }
    }
    // a view's slots aren't scope records:  its rule notes them -- see `HasSlots`
    const declaresSlots = (statement.data as { declaresSlots?: SP.DeclaredSlots }).declaresSlots
    if (declaresSlots) merge({ of: declaresSlots.of, slots: declaresSlots.slots })
    // an app's widget defaults aren't scope records either:  its `<ui-defaults>` block notes them (`ui_defaults`)
    const declaresDefaults = (statement.data as { declaresDefaults?: SP.UIDefaultsTable }).declaresDefaults
    if (declaresDefaults) merge({ uiDefaults: declaresDefaults })
    // constants an `enumeration` declares are loaded from it
    const fromEnumeration = enumerationConstants(declaration.enumeration)
    const others = constants.filter((name) => !fromEnumeration.includes(name))
    if (others.length) declaration.constants = others
    if (Object.keys(constantOutputs).length) declaration.constantOutputs = constantOutputs
    if (!Object.keys(declaration).length) return undefined

    const { kind, name } = statement.rule.getDeclaration(statement) ?? {}
    if (kind && !(kind in declaration)) {
      declaration.kind = kind
      if (name !== declaration.syntax) declaration.name = name
    }
    if (group && declaration.of) {
      declaration.group = group.name
      if (group.description) declaration.groupDescription = group.description
    }
    return orderedProps({ ...declaration, defined: SpellDeclarations.definedAt(statement) })

    /** Add `props`' defined values to `declaration` -- throws if one it already has says something else. */
    function merge(props: SP.SpellDeclaration) {
      for (const [key, value] of Object.entries(props)) {
        if (value === undefined) continue
        if (key in declaration && JSON.stringify(declaration[key]) !== JSON.stringify(value)) {
          throw new P.ParserError({
            message: `'${statement.inputText}' declares two different '${key}'s:  ${toLiteral(declaration[key])} and ${toLiteral(value)}.`,
            context: statement,
            activity: "SpellDeclarations.declarationFor",
            params: { key }
          })
        }
        declaration[key] = value
      }
    }
  }

  /**
   * `languages`, a project's files' in file order, with the one its program speaks to the person running it first
   * (epic `spanish` P19):
   * - the language of the file declaring its app (a type that is an `App`), from where `statements` say it's defined
   * - else its first file's, where it starts running
   * - English for none
   */
  static speakingFirst(languages: string[], statements: SP.SpellDeclaration[]): string[] {
    const superTypes = new Map(statements.filter((it) => it.type).map((it) => [it.type!, it.superType]))
    const isApp = (type: string | undefined, seen = new Set<string>()): boolean => {
      if (!type || seen.has(type)) return false
      if (type === "App") return true
      return isApp(superTypes.get(type), seen.add(type))
    }
    const app = statements.find((it) => it.type && isApp(it.type))
    const appLang = app?.defined ? (SP.Language.langOfFile(app.defined) ?? SP.SpellWords.LANG) : undefined
    const spoken = appLang ?? languages[0] ?? SP.SpellWords.LANG
    return [spoken, ...languages.filter((lang) => lang !== spoken)]
  }

  /**
   * Codes of the languages `declarations`' project is written in, the one its program speaks first, e.g. `["es", "en"]`:
   * one words file each (`SP.SpellWords`).
   * - English alone when they say none.
   * - Declarations from before epic `spanish` P19 say ONE, `language`.
   */
  static languagesOf(declarations: SP.SpellDeclarationsData): string[] {
    return declarations.languages ?? [declarations.language ?? SP.SpellWords.LANG]
  }

  ////////////////
  // ## Reading
  ////////////////

  /**
   * Declarations in `json`, a project's `<Project>.declarations.json5` -- `undefined` if it isn't one.
   * - Reads TEXT:  never runs anything.
   */
  static read(json: string): SP.SpellDeclarationsData | undefined {
    try {
      const data = JSON.parse(json) as Partial<SP.SpellDeclarationsData>
      if (typeof data.spellVersion !== "string" || !Array.isArray(data.statements)) return undefined
      return data as SP.SpellDeclarationsData
    } catch {
      return undefined
    }
  }

  /**
   * Declarations in `compiled`, a project's `<Project>.spell.js` from before declarations had a file of their own
   * (epic `output-targets`, P5).
   * - `undefined` if it has no `/*! SPELL: PROJECT {...} *\/` header.
   * - Reads TEXT:  never runs the compiled code.
   */
  static fromComments(compiled: string): SP.SpellDeclarationsData | undefined {
    const header = compiled.match(new RegExp(`/\\*! ${PROJECT_MARKER} (\\{.*\\}) \\*/`))
    if (!header) return undefined
    const statements = [...compiled.matchAll(DECLARES_COMMENT)].map(([, body]) =>
      JSON5.parse<SP.SpellDeclaration>(body!)
    )
    return { ...JSON5.parse(header[1]!), statements } as SP.SpellDeclarationsData
  }

  /**
   * `compiled` without its `/*! SPELL: DECLARES` comments.
   * - e.g. for a rule's unit tests, which are about its code:  declarations have their own tests.
   */
  static stripComments(compiled: string): string {
    // with its indent, if it's in a class body
    return compiled.replace(new RegExp(`^[ \\t]*${DECLARES_COMMENT.source}\\n?`, "gm"), "")
  }

  ////////////////
  // ## Loading
  ////////////////

  /**
   * New `P.ImportScope` under `parentScope`, holding each of `imports` -- a project's import layer.
   * - A project's scope goes UNDER it, with a clone of its `parser` -- see `P.ImportScope`.
   * - Throws `P.ParserError` if any can't be loaded -- see `load()`.
   */
  static importScope(parentScope: P.Scope, imports: SP.DeclarationsImport[]): P.ImportScope {
    const scope = new P.ImportScope({
      name: "imports",
      parser: parentScope.parser!.clone({ module: "imports" }),
      parentScope
    })
    const apart = SpellDeclarations.placesKeptApart(imports)
    imports.forEach((it, index) => {
      SpellDeclarations.notePlaces(scope, it)
      SpellDeclarations.load(scope, it, apart[index])
    })
    return scope
  }

  /**
   * For each of `imports`, the place types it brings only because a type it picked is saved there, which another
   * import also has a type by the name of (epic `language` P69, J310):  kept apart.
   * - e.g. `@test/store-a` whole, and `@test/store-b` for `Film`, saved in ITS `store`:  B's `Store` isn't one of the
   *   importer's names, nor on its JavaScript import line.  `Film` alone knows it, as the place it's saved in.
   * - The two places are told apart as the program runs, by their projects (`SP.placeIdFor()`).
   * - Picked by name, or by `*`, a place type is the importer's:  two of one name are still an error.
   */
  private static placesKeptApart(imports: SP.DeclarationsImport[]): Array<Set<string>> {
    const loads = imports.map(({ from, declarations, import: picks = ["*"] }) => {
      const { names, renames } = SpellDeclarations.picked(from, declarations, picks)
      const asked = new Set(picks.map((pick) => pick.split(":")[0]!.trim()))
      const places = declarations.statements.filter(({ type, place }) => type && place).map(({ type }) => type!)
      // a place type it brings along, not asked for
      const along = asked.has("*") ? [] : places.filter((type) => names.has(type) && !asked.has(type))
      return { along, known: new Set([...names].map((name) => renames.get(name) ?? name)) }
    })
    return loads.map(({ along }, index) => {
      const elsewhere = (type: string) => loads.some(({ known }, other) => other !== index && known.has(type))
      return new Set(along.filter(elsewhere))
    })
  }

  /**
   * SIDE EFFECT:  every place `declarations` has goes in `scope.places`, by its id, picked or not
   * (epic `language` P69, bug 3).
   * - Importing a project runs its whole module, so each of its places is declared as the program runs.
   * - Each is known by its project and its name (`@test/store-a#store`, J310), so two projects' places of one name
   *   both work.  Only places of projects with no address can still have one id:  they'd mix up silently, the last
   *   one declared winning.
   * - Throws `P.ParserError` if another import already has a place of that id.
   */
  private static notePlaces(scope: P.ImportScope, { from, declarations }: SP.DeclarationsImport) {
    for (const { place } of declarations.statements) {
      if (!place) continue
      const id = placeIdFor(place.project, place.name)
      const other = scope.places.get(id)
      if (other !== undefined && other !== from) throw samePlaceError(place.name, [other, from])
      scope.places.set(id, from)
    }
  }

  /**
   * Load one project's `declarations` into import layer `scope`:
   * just what `import` picks, replaying each statement's in order.
   * - Each picked name brings its type dependencies (`superType`, property datatypes, the place it's saved in)
   *   and what it owns:
   *   its properties, constants and rules, e.g. `Card` brings `card suits`.
   *   - A property of a kind, e.g. a foundation's `its "suit" is a card suit`, brings the type listing it, `Card`.
   * - A type picked as `Card:Playingcard` loads as `Playingcard`, everywhere a loaded record names it:
   *   see `renamed()`.
   *   - Its `runtimeName` stays `Card`:  its class is still called that when the code runs.
   * - `scope`:  a project's import layer;  or a ROOT, for spell's built-in templates written in spell
   *   (`SP.loadBuiltInTemplates()`, epic `elemental-spell` Q71).
   * - Records where each name came from in `scope.origins`, and what `module` provides in `scope.modules`:
   *   an import layer only.
   * - Each record keeps where it was declared, in `projectId`'s sources, for editors (see `P.DeclaredAt`):
   *   - `declaredAt` on types, variables and constants
   *   - `declared` on rules
   *   - It has no `declaredBy`.
   * - Throws `P.ParserError`, rather than loading something half right, if
   *   - it was written by a compiler of another MAJOR version -- see `SP.SPELL_VERSION`
   *   - its `version` doesn't satisfy the importer's range
   *   - `import` names something it doesn't provide, or renames it badly -- see `picked()`
   *   - a type it declares was already imported, from elsewhere -- NOT a rule:  see `checkImportClashes()`
   */
  static load(
    scope: P.RootScope,
    { from, projectId = from, declarations, import: picks = ["*"], version, module }: SP.DeclarationsImport,
    placesApart = new Set<string>()
  ) {
    SpellDeclarations.checkVersions(from, declarations, version)
    const { names: originals, renames } = SpellDeclarations.picked(from, declarations, picks)
    for (const type of placesApart) originals.delete(type)
    // each place type kept apart, known only to the types saved in it
    const apart = new Map<string, P.TypeScope>()
    for (const { type, place } of declarations.statements) {
      if (type && place && placesApart.has(type)) apart.set(type, SpellDeclarations.placeTypeApart(type, place))
    }
    // what the importer's compiled JS imports:  names its JS exports, which we loaded -- aliased if renamed
    const provided = declarations.provides
      .filter((name) => originals.has(name))
      .map((name) => (renames.has(name) ? `${name} as ${renames.get(name)}` : name))
    if (module && scope instanceof P.ImportScope) scope.modules.set(module, provided)
    SpellDeclarations.loadSubclasses(scope, from, declarations, originals, module)
    SpellDeclarations.loadUIViews(scope, declarations)
    // names as the importer knows them
    const names = new Set([...originals].map((name) => renames.get(name) ?? name))
    const saved: SP.SpellDeclaration[] = []
    const owners: { declaration: SP.SpellDeclaration; declaredAt: P.DeclaredAt | undefined }[] = []
    for (const original of declarations.statements) {
      const declaration = SpellDeclarations.renamed(original, renames)
      const declaredAt = SpellDeclarations.declaredAt(projectId, declaration.defined)
      if (declaration.type) {
        const runtimeName = declaration.type === original.type ? undefined : original.type
        const { type, superType, aka, gender, itemType, classVariable, of, enumeration } = declaration
        // a value kind, e.g. `Suit`:  its values, and the list holding them, `Card.Suits` -- see `P.TypeScope.valueKind`
        const values = classVariable && of && !superType ? spellValues(enumeration) : undefined
        const valueKind = values && { values, listOn: of!, listName: classVariable! }
        const props = { name: type, superType, aka, gender, itemType, valueKind, runtimeName, declaredAt }
        SpellDeclarations.loadType(scope, from, names, props)
        const loaded = names.has(type) ? scope.types.get(type, "LOCAL_ONLY") : undefined
        // a dimension's units, `data size is a dimension:` (epic `language` T34)
        if (loaded && declaration.units) {
          loaded.units = declaration.units
          declaration.units.forEach(SP.noteUnitNames)
        }
        if (loaded && declaration.place) SpellDeclarations.loadPlace(scope, loaded, declaration.place)
      }
      SpellDeclarations.loadVariables(scope, names, declaration, declaredAt)
      SpellDeclarations.loadConstants(scope, from, names, declaration, declaredAt)
      // an enumeration's rule, from before `class_member` read every type's class variables:  nothing to load
      const { rule } = declaration
      if (rule && rule !== LEGACY_ENUMERATION_RULE) {
        SpellDeclarations.loadRule(scope, from, names, rule, declaration, declaredAt)
      }
      SpellDeclarations.loadMethod(scope, names, declaration, declaredAt)
      SpellDeclarations.loadSlots(scope, names, declaration)
      if (declaration.uiDefaults) SpellDeclarations.loadUIDefaults(scope, projectId, declaration)
      if (declaration.savedIn) saved.push(declaration)
      if (declaration.exclusive) owners.push({ declaration, declaredAt })
    }
    // after every statement:  a type's line may come before the line declaring its place
    for (const declaration of saved) SpellDeclarations.loadSaved(scope, names, declaration, apart)
    // and before its list's:  `a card belongs to one pile` in the card's own outline
    for (const { declaration, declaredAt } of owners)
      SpellDeclarations.loadLastOwner(scope, names, declaration, declaredAt)
  }

  /**
   * SIDE EFFECT:  the member naming the list a thing was in before its latest move, `the card's last pile`
   * (epic `language` P56), beside `declaration`'s `exclusive` property, `pile`, as `a card belongs to one pile` gives it.
   * - Named in the words of the file that declared it:  Spanish's `última pila`.
   * - After every statement:  the card's members may come before the pile's type.
   */
  private static loadLastOwner(
    scope: P.RootScope,
    names: Set<string>,
    declaration: SP.SpellDeclaration,
    declaredAt: P.DeclaredAt | undefined
  ) {
    const { property, of, datatype, exclusive } = declaration
    const typeScope = of && names.has(of) ? scope.types.get(of, "LOCAL_ONLY") : undefined
    const listType = datatype ? scope.types.get(`${datatype}`) : undefined
    if (!typeScope || !listType || property !== listType.ownerMemberName) return
    const language = declaration.defined ? SP.Language.forFile(declaration.defined) : SP.Language.of(scope)
    const name = language.lastListName(listType)
    typeScope.variables.add({ name, datatype, exclusive, lastOwner: true, declaredAt })
  }

  /**
   * SIDE EFFECT:  `type` is the place `place` says, for what the compiler asks of it (epic `data` I19).
   * - And its one instance, `family_cookbook`, as the words `the family cookbook` mean:
   *   so a project can name it on its own type's line, `a note is saved in the family cookbook` (T161).
   */
  private static loadPlace(scope: P.RootScope, type: P.TypeScope, place: SP.DeclaredPlace) {
    SpellDeclarations.assignPlace(type, place)
    scope.variables.add({ name: place.name, datatype: type.name, kind: "only" })
  }

  /** SIDE EFFECT:  `type` is the place `place` says:  its name, project, kind, address and what its lines say. */
  private static assignPlace(type: P.TypeScope, { name, project, kind, at, details }: SP.DeclaredPlace) {
    const props = {
      placeName: name,
      placeProject: project,
      placeKind: kind,
      placeAt: at,
      importedPlaceDetails: details
    }
    Object.assign(type, definedOnly(props))
  }

  /**
   * Place type `name`, kept apart (`placesKeptApart()`):  known only to the types saved in it, never one of the
   * importer's names.
   */
  private static placeTypeApart(name: string, place: SP.DeclaredPlace): P.TypeScope {
    const type = new P.TypeScope(name)
    SpellDeclarations.assignPlace(type, place)
    return type
  }

  /**
   * SIDE EFFECT:  `declaration`'s type, if picked, is saved where it says (epic `data` I19).
   * - Its place's type, when it's loaded;  it's picked along with the type.
   * - A place the project itself imported from a third one isn't in its declarations:
   *   the type still counts as saved, with nothing known of the place, as with a library's kind.
   */
  private static loadSaved(
    scope: P.RootScope,
    names: Set<string>,
    { type: name, savedIn }: SP.SpellDeclaration,
    apart: Map<string, P.TypeScope>
  ) {
    const type = name && names.has(name) ? scope.types.get(name, "LOCAL_ONLY") : undefined
    if (!type || !savedIn) return
    const { place, placeType: placeTypeName, collection, keepsNoTimes, enabledOperations } = savedIn
    const placeType =
      apart.get(placeTypeName) ?? scope.types.get(placeTypeName, "LOCAL_ONLY") ?? new P.TypeScope(placeTypeName)
    placeType.placeName ??= place
    type.saved = { place, placeType, collection }
    if (enabledOperations) type.enabledOperations = enabledOperations
    if (keepsNoTimes) return
    for (const word of Object.values(SP.Language.of(scope).words.savedTimeWords)) {
      if (!type.variables.get(word, "LOCAL_ONLY"))
        type.variables.add({ name: word, datatype: "date", isSavedTime: true })
    }
  }

  /**
   * `declaration`'s widget defaults (an imported project's `<ui-defaults>` block), kept by its file's address,
   * `@spell/library/theme/ui-defaults.spell`, for `uiDefaultsIn()`.
   */
  private static loadUIDefaults(scope: P.RootScope, projectId: string, declaration: SP.SpellDeclaration) {
    const file = declaration.defined?.replace(/:[^:]*$/, "") ?? ""
    let byFile = UI_DEFAULTS.get(scope)
    if (!byFile) UI_DEFAULTS.set(scope, (byFile = new Map()))
    byFile.set(`${projectId}${file}`, declaration.uiDefaults!)
  }

  /**
   * The widget defaults another project's file holds, by its address (`<ui-defaults source="...">`, epic `language` P29):
   * from the declarations of the projects `scope`'s project imports.
   * - `undefined` when none of them has that file, or it holds no `<ui-defaults>` block.
   */
  static uiDefaultsIn(scope: P.Scope, address: string): SP.UIDefaultsTable | undefined {
    for (let at: P.Scope | undefined = scope; at; at = at.parentScope) {
      const table = UI_DEFAULTS.get(at)?.get(address)
      if (table) return table
    }
    return undefined
  }

  /**
   * The imported types `declarations`' project makes its own class of (`subclasses`), if picked (epic `language` P26):
   * its class is the one an importer gets from now on, by that name.
   * - So a chain of them, in import order:  Solitaire's card extends jokers' card extends the cards library's.
   * - Its `Card` is imported from it, `module`, NOT from the project before it:  that one's import line drops it.
   * - Its members' rules load as any of its declarations' do, onto the type already there.
   * - throws if the type isn't there yet:  the project it comes from is imported after this one, or not at all
   */
  private static loadSubclasses(
    scope: P.RootScope,
    from: string,
    declarations: SP.SpellDeclarationsData,
    picked: Set<string>,
    module: string | undefined
  ) {
    for (const name of declarations.subclasses ?? []) {
      if (!picked.has(name)) continue
      if (!scope.types.get(name, "LOCAL_ONLY")) {
        SpellDeclarations.fail(
          from,
          `it adds to '${name}', which isn't imported yet:  import the project it comes from first`
        )
      }
      if (!(scope instanceof P.ImportScope)) continue
      scope.origins.set(name, from)
      if (!module) continue
      for (const [other, names] of scope.modules) {
        if (other !== module && names.includes(name))
          scope.modules.set(
            other,
            names.filter((it) => it !== name)
          )
      }
    }
  }

  /**
   * Throws `P.ParserError` if parsed project `scope` itself declares a type it also imports,
   * e.g. its own `a card is a thing` when `Card` comes from `owen@spell/cards`.
   * - Its imports are the `P.ImportScope` above it -- nothing to check without one.
   * - Types only:  a RULE name may repeat.
   *   - e.g. `draw` methods on two types merge into one `P.Group`, as they would parsing everything from source
   * - Only a project's own names can clash:  parse it first.
   */
  static checkImportClashes(scope: P.ProjectScope) {
    const imports = scope.parentScope
    if (!(imports instanceof P.ImportScope)) return
    const clash = scope.types
      .get()
      .filter((type) => !type.stub)
      .map((type) => type.name)
      .find((name) => imports.origins.has(name))
    if (clash) {
      throw new P.ParserError({
        message: `'${scope.name}' declares '${clash}', which it also imports from '${imports.origins.get(clash)}'.`,
        activity: "SpellDeclarations.checkImportClashes",
        params: { name: clash }
      })
    }
    // a place of its own with the id of one an import has, which it didn't pick:  both run, and would mix up
    const place = scope.types
      .get()
      .find(
        (type) =>
          !type.stub &&
          type.placeName !== undefined &&
          imports.places.has(placeIdFor(type.placeProject, type.placeName))
      )
    if (place)
      throw samePlaceError(place.placeName!, [imports.places.get(placeIdFor(place.placeProject, place.placeName!))!])
  }

  /**
   * Type `type`, if picked -- throws if another import already declared it.
   * - `runtimeName`:  its class's name when the code runs, if it was renamed -- see `P.TypeScope.runtimeName`.
   */
  /**
   * SIDE EFFECT:  each Spell UI element's view a type of `declarations` is built on, e.g. `UiTreeView`,
   * added to `scope` when it doesn't have it yet (epic `from-console` I19) -- see `SP.UIViews.typeNamed()`.
   * - Not in `declarations` themselves:  each project makes its own, from its packs, the first time it's named.
   */
  private static loadUIViews(scope: P.RootScope, declarations: SP.SpellDeclarationsData) {
    const declared = new Set(declarations.statements.map((it) => it.type).filter(Boolean))
    for (const { superType } of declarations.statements) {
      if (!superType || declared.has(superType) || scope.getType(superType)) continue
      SP.UIViews.typeNamed(scope, superType)
    }
  }

  private static loadType(scope: P.RootScope, from: string, names: Set<string>, type: P.TypeScopeProps) {
    const { name } = type
    if (!names.has(name)) return
    if (scope.types.get(name, "LOCAL_ONLY")) {
      SpellDeclarations.fail(from, `type '${name}' was already imported from '${originOf(scope, name)}'`)
    }
    scope.types.add(definedOnly(type))
    if (scope instanceof P.ImportScope) scope.origins.set(name, from)
  }

  /**
   * `declaration`'s `property` and `classVariable`, if their type `of` was picked.
   * - A `classVariable` goes on instances too, with its `enumeration` as initializer:
   *   as `define_property_has` declares it.
   * - An `exclusive` property is the member `a card belongs to one pile` gave, e.g. `pile` on `Card`:
   *   read-only, as there -- see `P.TypeScope.declareOwnerMember()`.
   *   - With the one it was in before, `last pile`, as that statement gives it:  `loadLastOwner()`, after every statement.
   * - A value kind's property keeps its `readAs`, its static method's call, e.g. `Suit.color({it})`:
   *   so an importer's `the color of its suit` calls it too (epic `spanish` P11).
   * - A property with its own list of values brings the kind of its values (epic `spanish` P22),
   *   e.g. `CardSuit` for a card's `suit`, named in the language its declaration is written in:
   *   so an importer can say `its "suit" is a card suit` too -- see `loadPropertyKind()`.
   */
  private static loadVariables(
    scope: P.RootScope,
    names: Set<string>,
    declaration: SP.SpellDeclaration,
    declaredAt: P.DeclaredAt | undefined
  ) {
    const {
      property,
      asWritten,
      classVariable,
      of,
      datatype,
      initializer,
      enumeration,
      enumerationOutputs,
      autoDeclared,
      exclusive,
      rules,
      readAs,
      measure,
      output
    } = declaration
    const typeScope = of && names.has(of) ? scope.types.get(of, "LOCAL_ONLY") : undefined
    if (!typeScope) return
    if (property) {
      typeScope.variables.add(
        definedOnly({
          name: property,
          // compiled by another name:  a built-in template's Spanish `dirección` reads `.direction`
          output,
          // and its values too:  `arriba` sets `.direction` to `up`
          valueOutputs: enumerationOutputs,
          // what it can be:  a quoted value is checked against it
          listedValues: classVariable ? spellValues(enumeration) : undefined,
          asWritten,
          datatype,
          readAs,
          measure,
          initializer,
          autoDeclared,
          exclusive,
          rules,
          declaredAt
        })
      )
    }
    if (classVariable) {
      const kind = property && SpellDeclarations.loadPropertyKind(scope, typeScope, declaration, declaredAt)
      const variable = definedOnly({
        name: classVariable,
        datatype: kind && P.listOf(kind),
        enumeration: spellValues(enumeration),
        initializer: enumerationInitializer(enumeration),
        declaredAt
      })
      typeScope.classVariables.add({ ...variable })
      typeScope.variables.add({ ...variable })
    }
  }

  /**
   * The kind of `declaration`'s property's values, made again in import layer `scope`, e.g. `CardSuit`:
   * as `define_property_has` declared it, where the declaration was written (epic `spanish` P22).
   * - Its name is in the language of the file that declared it, `defined`:  `palo de carta` from a Spanish file.
   * - None if a type of that name is there already, e.g. one the project declared itself:  returns `undefined`.
   * - Returns its name.
   */
  private static loadPropertyKind(
    scope: P.RootScope,
    typeScope: P.TypeScope,
    { property, asWritten, classVariable, enumeration, defined }: SP.SpellDeclaration,
    declaredAt: P.DeclaredAt | undefined
  ): string | undefined {
    const language = SP.Language.forFile(defined)
    const name = language.propertyKindType(typeScope.name, `${asWritten ?? property}`)
    if (scope.types.get(name, "LOCAL_ONLY")) return undefined
    const values = spellValues(enumeration) ?? []
    const valueKind = { values, listOn: typeScope.name, listName: `${classVariable}`, property: `${property}` }
    scope.types.add(definedOnly({ name, valueKind, declaredAt }))
    return name
  }

  /**
   * `declaration`'s constants -- its `constants`, plus `enumeration`'s strings -- if their owner `of` was picked.
   * - The same constant twice is fine, unless it means something else.
   */
  private static loadConstants(
    scope: P.RootScope,
    from: string,
    names: Set<string>,
    { of, enumeration, constants = [], constantOutputs = {} }: SP.SpellDeclaration,
    declaredAt: P.DeclaredAt | undefined
  ) {
    if (of && !names.has(of)) return
    for (const name of [...enumerationConstants(enumeration), ...constants]) {
      const output = constantOutputs[name] ?? `'${name}'`
      const existing = scope.constants.get(name, "LOCAL_ONLY")
      if (existing?.output === output) continue
      if (existing) SpellDeclarations.fail(from, `constant '${name}' was already imported, as '${existing.output}'`)
      scope.constants.add(definedOnly({ name, output, declaredAt }))
    }
  }

  /**
   * `declaration`'s rule, if its owner was picked.
   * - The rule:  class `importableAs`, `specialize()`d with `declaration`, which picks out what it needs.
   * - Owner:  type `of`, else itself, for a top-level function.
   * - Its `P.ScopeRule.declared` keeps its owner, what its statement declared and where -- for editors.
   */
  private static loadRule(
    scope: P.RootScope,
    from: string,
    names: Set<string>,
    importableAs: string,
    declaration: SP.SpellDeclaration,
    declaredAt: P.DeclaredAt | undefined
  ) {
    const owner = declaration.of ?? declaration.output ?? ""
    if (!names.has(owner)) return
    const ruleClass = P.Rule.importableRule(importableAs)
    if (!ruleClass) SpellDeclarations.fail(from, `no rule class is importable as '${importableAs}'`)
    const rule = ruleClass.specialize(declaration as P.RuleStatics)
    const { syntax } = declaration
    const declared = definedOnly({ owner, declaration: SpellDeclarations.editorDeclaration(declaration), declaredAt })
    scope.addRule(rule, syntax === undefined ? {} : { syntax }, undefined, declared)
    if (rule.ruleName && scope instanceof P.ImportScope) scope.origins.set(rule.ruleName, from)
  }

  /**
   * `declaration`'s slots, and the names they compile by, onto its type `of` -- if it was picked.
   * - See `P.TypeScope.slots` and `slotOutputs`.
   */
  private static loadSlots(scope: P.RootScope, names: Set<string>, { of, slots, slotOutputs }: SP.SpellDeclaration) {
    const typeScope = of && names.has(of) ? scope.types.get(of, "LOCAL_ONLY") : undefined
    if (!typeScope || !slots) return
    typeScope.slots = [...new Set([...(typeScope.slots ?? []), ...slots])]
    if (slotOutputs) typeScope.slotOutputs = { ...typeScope.slotOutputs, ...slotOutputs }
  }

  /**
   * `declaration`'s method record, if it declared a method or function and its owner was picked.
   * - See `P.ScopeMethod`.
   * - On its type `of`, else the import layer's own `methods`, for a free function.
   * - Keys a compiler from before P4 didn't write -- `params`, `returns` -- load as unknown.
   */
  private static loadMethod(
    scope: P.RootScope,
    names: Set<string>,
    declaration: SP.SpellDeclaration,
    declaredAt: P.DeclaredAt | undefined
  ) {
    const { kind, output, of, params, returns, syntax, waits } = declaration
    if ((kind !== "method" && kind !== "function") || !output) return
    const owner = of ?? output
    if (!names.has(owner)) return
    const methods = of ? scope.types.get(of, "LOCAL_ONLY")?.methods : scope.methods
    const asWritten = declaration.name ?? syntax
    methods?.add(definedOnly({ name: output, asWritten, params, returns, of, waits, declaredAt }))
  }

  /**
   * What `declaration`'s statement declared, as its rule's `getDeclaration()` said when it was parsed.
   * - `undefined` if it doesn't say.
   * - `kind` and `name` where `declarationFor()` left them out because a key says, e.g. `property`.
   * - `name` defaults to `syntax`, e.g. `play fizzbuzz`.
   * - `detail` defaults to `output()` by its javascript name, `playFizzbuzz()`, as `MethodDefinition` says.
   */
  private static editorDeclaration(declaration: SP.SpellDeclaration): P.ImportedRuleDeclared["declaration"] {
    const { type, property, classVariable, of, syntax, output } = declaration
    const kind = (declaration.kind ?? (type ? "type" : property || classVariable ? "property" : undefined)) as
      | P.DeclarationKind
      | undefined
    const name =
      declaration.name ?? (kind === "type" ? type : kind === "property" ? (property ?? classVariable) : syntax)
    if (!kind || name === undefined) return undefined
    const isMethod = kind === "method" || kind === "function"
    return definedOnly({
      kind,
      name,
      of,
      detail: isMethod && output ? `${P.JSWriter.instance.nameOf(output)}()` : undefined
    })
  }

  /**
   * Where a statement `defined` itself (`<file>:<start>-<end>`) in project `projectId`:
   * e.g. `{ path: "@spell/examples/Solitaire/Card.spell", start: 23, end: 412 }`.
   * - `undefined` if it doesn't say.
   * - Reverses `definedAt()`.
   */
  private static declaredAt(projectId: string, defined: string | undefined): P.DeclaredAt | undefined {
    const match = defined?.match(/^(.*):(\d+)-(\d+)$/)
    if (!match) return undefined
    return { path: SP.SpellLocation.join(projectId, match[1]!), start: Number(match[2]), end: Number(match[3]) }
  }

  /** Throws unless `declarations` suit this compiler, and the importer's `range`, if any. */
  private static checkVersions(from: string, declarations: SP.SpellDeclarationsData, range: string | undefined) {
    const { spellVersion, version } = declarations
    if (!valid(spellVersion) || major(spellVersion) !== major(SP.SPELL_VERSION)) {
      SpellDeclarations.fail(from, `it was compiled by spell ${spellVersion}, this is spell ${SP.SPELL_VERSION}`)
    }
    if (range && !(version && satisfies(version, range))) {
      SpellDeclarations.fail(from, `its version ${version ?? "(none)"} isn't '${range}'`)
    }
  }

  /**
   * What `picks` load, all by their names in `declarations`:
   * - each picked name, plus the types it depends on:  its `superType`, and types its properties hold
   * - what to rename, e.g. `Card` => `Playingcard`
   *
   * - `"*"` ~== everything `declarations` provides, under its own name -- bar what's renamed.
   * - `"Card:Playingcard"` picks `Card`, as `Playingcard`.
   *   Throws unless it's a TYPE, and the new name is one word (dashes OK) that nothing else loaded is called.
   */
  private static picked(
    from: string,
    declarations: SP.SpellDeclarationsData,
    picks: string[]
  ): { names: Set<string>; renames: Map<string, string> } {
    const { provides, statements } = declarations
    const names = new Set<string>()
    const renames = new Map<string, string>()
    for (const pick of picks) {
      if (pick === "*") {
        provides.forEach((name) => names.add(name))
        continue
      }
      const [name = "", alias] = pick.split(":").map((part) => part.trim())
      if (!provides.includes(name)) SpellDeclarations.fail(from, `it doesn't provide '${name}'`)
      names.add(name)
      if (alias === undefined) continue
      if (!statements.some(({ type }) => type === name)) {
        SpellDeclarations.fail(from, `only a type can be renamed, not '${name}'`)
      }
      if (!P.ALPHANUMERIC_WORD_WITH_DASHES.test(alias)) {
        SpellDeclarations.fail(from, `'${alias}' isn't a type name:  one word, dashes OK`)
      }
      renames.set(name, P.typeCase(alias))
    }
    // what each type needs -- `names` grows as we go, so dependencies' dependencies come too
    const needs = new Map<string, string[]>()
    // the kind of a property's values, e.g. `CardSuit`, by the type listing them, `Card`:  a type, as far as needs go
    const kindsListedBy = new Map<string, string>()
    for (const declaration of statements) {
      const { type, superType, property, of, datatype, classVariable, asWritten, defined, savedIn } = declaration
      if (type) needs.set(type, [...(needs.get(type) ?? []), superType ?? ""])
      if (type && savedIn) needs.set(type, [...(needs.get(type) ?? []), savedIn.placeType])
      if (property && of && datatype) needs.set(of, [...(needs.get(of) ?? []), datatype])
      if (property && of && classVariable) {
        kindsListedBy.set(SP.Language.forFile(defined).propertyKindType(of, asWritten ?? property), of)
      }
    }
    for (const name of names) {
      for (const need of needs.get(name) ?? []) {
        const needed = kindsListedBy.get(P.typeCase(need)) ?? P.typeCase(need)
        if (need && needs.has(needed)) names.add(needed)
      }
    }
    // a new name MUST be unique among what's loaded
    const loaded = [...names].map((name) => renames.get(name) ?? name)
    const twice = loaded.find((name, index) => loaded.indexOf(name) !== index)
    if (twice) SpellDeclarations.fail(from, `two things it loads would both be called '${twice}'`)
    return { names, renames }
  }

  /**
   * `declaration` with each type it names renamed by `renames`, e.g. `of: "Card"` => `of: "Playingcard"`.
   * - Its `type`, `superType`, `of`, `datatype`, `itemType`, `returns` and its `params`' datatypes.
   * - A rule built from it takes the new name from `of`, e.g. a quoted alias `playingcard is a queen`.
   * - NOT method names, syntax or constants:  those don't hold type names.
   */
  private static renamed(declaration: SP.SpellDeclaration, renames: Map<string, string>): SP.SpellDeclaration {
    if (!renames.size) return declaration
    const renamed = { ...declaration }
    for (const key of ["type", "superType", "of", "datatype", "itemType", "returns"] as const) {
      const name = declaration[key]
      const to = name === undefined ? undefined : renames.get(P.typeCase(name))
      if (to) renamed[key] = to
    }
    if (declaration.savedIn) {
      const to = renames.get(P.typeCase(declaration.savedIn.placeType))
      if (to) renamed.savedIn = { ...declaration.savedIn, placeType: to }
    }
    if (declaration.params) {
      renamed.params = declaration.params.map((param) => {
        const to = param.datatype === undefined ? undefined : renames.get(P.typeCase(param.datatype))
        return to ? { ...param, datatype: to } : param
      })
    }
    return renamed
  }

  /** Throw a `P.ParserError` saying why import `from` can't be loaded. */
  private static fail(from: string, why: string): never {
    throw new P.ParserError({
      message: `Can't import '${from}':  ${why}.`,
      activity: "SpellDeclarations.load",
      params: { from }
    })
  }

  ////////////////
  // ## Declaring
  ////////////////

  /**
   * A variable on type `typeScope`, as `property` or `classVariable` props -- `{}` for what goes without saying.
   * - Instance twin of a `classVariable` in `declared` goes without saying -- `loadVariables()` adds it.
   * - Only a `classVariable` says its `enumeration` -- as `define_property_has` declares it.
   * - `initializer` left out when it's just `enumeration`, as `[a, b]`.
   */
  private static variableDeclaration(
    variable: P.ScopeVariable,
    typeScope: P.TypeScope,
    declared: unknown[]
  ): SP.SpellDeclaration {
    const { name, asWritten, datatype, readAs, enumeration, initializer, autoDeclared, exclusive, rules, measure } =
      variable
    // compiled by a name of its own, a field named as a member that gives way to it:  `id` as `idField` (epic `data` P54)
    const output = variable.output && variable.output !== name ? variable.output : undefined
    const of = typeScope.name
    const derived = enumerationInitializer(enumeration)
    const ownInitializer = initializer === derived ? undefined : initializer
    if (variable.kind === "static") return { classVariable: name, of, enumeration, initializer: ownInitializer }
    const isTwin = declared.some(
      (it) => it instanceof P.ScopeVariable && it !== variable && it.kind === "static" && it.name === name
    )
    if (isTwin) return {}
    return {
      property: name,
      asWritten,
      output,
      of,
      datatype,
      readAs,
      autoDeclared,
      exclusive,
      rules,
      measure,
      initializer: ownInitializer
    }
  }

  /**
   * What `type` is as a place, for a project importing it (epic `data` I19):  `undefined` for any other type.
   * - What its lines say comes from its rule:  see `CreatePlace.importedDetailsOf()`.
   */
  private static placeDeclaration(type: P.TypeScope): SP.DeclaredPlace | undefined {
    const { placeName, placeKind, placeAt, placeProject, declaredBy } = type
    if (!placeName) return undefined
    const rule = declaredBy?.rule.constructor as
      | {
          importedDetailsOf?(place: P.TypeScope): P.ImportedPlaceDetails | undefined
          servedDetailsOf?(place: P.TypeScope): SP.ServedPlace | undefined
        }
      | undefined
    return definedOnly({
      name: placeName,
      project: placeProject,
      kind: placeKind,
      at: placeAt,
      details: rule?.importedDetailsOf?.(type),
      served: rule?.servedDetailsOf?.(type)
    })
  }

  /**
   * A method's record as props:  its `params`, what it `returns`, whether it waits, and an action's own title
   * (`- titled "Compile and Run"`) -- only what's known.
   * - Its name, owner and syntax come from its rule -- see `ruleDeclaration()`.
   */
  private static methodDeclaration({ params, returns, declaredBy }: P.ScopeMethod): SP.SpellDeclaration {
    return definedOnly({
      params: params.length ? params : undefined,
      returns,
      waits: waits(declaredBy) || undefined,
      title: titleOf(declaredBy)
    })
  }

  /**
   * A rule built while parsing, as props:  `rule`, then what its class says to write.
   * - `rule` names the class it was `specialize()`d from, by its `importableAs`.
   * - What that class writes:  see `P.Rule.declarationProps()`.
   * - Throws if it wasn't `specialize()`d from a class with an `importableAs`.
   */
  private static ruleDeclaration({ name, rule, definition }: P.ScopeRule): SP.SpellDeclaration {
    // `specializedFrom` / `specializedWith` are plain statics:  only a class `specialize()` made has its OWN
    const ruleClass = rule as P.RuleClass
    const base = Object.hasOwn(ruleClass, "specializedFrom") ? ruleClass.specializedFrom : undefined
    const statics = Object.hasOwn(ruleClass, "specializedWith") ? ruleClass.specializedWith : undefined
    // the base's OWN `importableAs`, which registered it -- a subclass merely inherits one
    const importableAs = base && Object.hasOwn(base.prototype, "importableAs") ? base.prototype.importableAs : undefined
    if (!base || !statics || !importableAs || P.Rule.importableRule(importableAs) !== base) {
      throw new P.ParserError({
        message: `Rule '${name}' wasn't specialize()d from a rule class with an 'importableAs', so it can't be declared.`,
        context: rule,
        activity: "SpellDeclarations.ruleDeclaration",
        params: { name, base }
      })
    }
    return { rule: importableAs, ...base.declarationProps(statics, definition.syntax) }
  }

  ////////////////
  // ## Helpers
  ////////////////

  /**
   * PascalCase name of the type `statement` declares something ON, from its `getDeclaration().of`.
   * - e.g. `Card` for `cards have a suit as ...`
   * - The type it names, as the statement's scope knows it, when there is one -- or the body's own, for its `it`:  a type of several words keeps its
   *   class name, `TwoSidedView` for `two sided view` -- NOT `Twosidedview`, which no type is called, so its rule
   *   would never load.
   * - `undefined` if it isn't on a type.
   */
  private static ownerOf(statement: P.Match): string | undefined {
    const of = statement.rule.getDeclaration(statement)?.of
    if (!of) return undefined
    // `it` in a type's body says its instance name, which can't be turned back into a class name of several words:
    // `twosidedview` -- so the body's own type, when it's the one
    const subject = P.SubjectScope.of(statement.scope)?.subjectType
    if (subject && subject.instanceName === of) return subject.name
    const known = statement.scope.getType(CLASS_NAME.test(of) ? of : SP.typeName(of))?.name
    return known ?? (CLASS_NAME.test(of) ? of : P.typeCase(P.singularize(of)))
  }

  /**
   * `<file>:<start>-<end>` character offsets of `match` in its file, e.g. `/FizzBuzz.spell:23-412`:
   * if it came from a file.
   * - Project-relative, e.g. `/Card.spell` not `owen@spell/cards/Card.spell`:  a library may move.
   */
  private static definedAt(match: P.Match): string | undefined {
    const path = match.getScopeOfType(P.FileScope)?.path
    const { start, end } = match
    if (!path || start === undefined || end === undefined) return undefined
    return `${fileInProject(path)}:${start}-${end}`
  }
}

/** File `path`, a `P.FileScope`'s, from its project's folder:  `/Chrome.spell`;  as it is when it has no project. */
function fileInProject(path: string): string {
  return (SP.SpellLocation.isAddress(path) && SP.SpellLocation.filePathOf(path)) || path
}

/**
 * A `/*! SPELL: DECLARES {...} *\/` comment, its lines worked out each time it's written -- see `commentFor()`.
 * - Why:  its `defined` is where its statement is now.
 *   A body's AST is memoized (an outline's type body, e.g. `- its "jokers" is yes or no`),
 *   and kept when an edit above it only moves it:  lines worked out once would keep the old offsets.
 * - NOT enumerable, so a walk over the tree never works them out (`P.forEachNode()` ...):
 *   only a writer reading them does.
 *   Working them out reads where the statement ends, and every compile walks the tree several times:
 *   enumerable, they were about 60% of Solitaire's whole-project write (epic `language` P57).
 */
class DeclaresComment extends P.ASTPreservedComment {
  constructor(statement: P.Match, props: { lines: string[]; group?: SP.MemberGroup }) {
    super(statement, { lines: props.lines })
    Object.defineProperty(this, "lines", {
      get: () => SpellDeclarations.commentLines(this.match as P.Match, props.group) ?? props.lines,
      enumerable: false,
      configurable: true
    })
  }
}

/** Started the one-line header comment of a project's compiled JS, before declarations files -- see `fromComments()`. */
const PROJECT_MARKER = "SPELL: PROJECT"

/**
 * `rule` of an enumerated property's declaration from before `class_member`,
 * which compiled `card suits` with a rule per enumeration.
 * - Loading skips it:  `class_member` reads any type's class variables.
 * - Epic page D37:  no version bump, so an old compiled library still loads.
 */
const LEGACY_ENUMERATION_RULE = "enumeration"

/** A class name as compiled code has it, e.g. `Card`, `TwoSidedView`:  a capital, then no spaces -- see `ownerOf()`. */
const CLASS_NAME = /^\p{Lu}[^\s]*$/u

/** Starts each declaring statement's comment -- see `commentFor()`. */
const DECLARES_MARKER = "SPELL: DECLARES"

/**
 * One `/*! SPELL: DECLARES {...} *\/` comment, its object literal captured -- see `read()`.
 * - Ends at the first `} *` + `/`:  `toLiteral()` never writes one inside a string.
 */
const DECLARES_COMMENT = new RegExp(`/\\*! ${DECLARES_MARKER} (\\{[\\s\\S]*?\\}) \\*/`, "g")

/** A marker's first line, maybe indented -- see `split()`. */
const MARKER_START = new RegExp(`^[ \\t]*/\\*! ${DECLARES_MARKER} \\{`)

/** A marker's last line -- see `split()`. */
const MARKER_END = /\} \*\/\s*$/

/** Widest line `packProps()` makes, indent included -- a longer prop gets a line to itself. */
const LINE_WIDTH = 100

/**
 * Order props are written in, so each comment reads the same way -- what it declares first, `defined` last.
 * - Others, e.g. a rule's `ruleData`, go after these, before `defined`.
 */
const PROP_ORDER = [
  "type",
  "superType",
  "aka",
  "gender",
  "property",
  "asWritten",
  "classVariable",
  "syntax",
  "output",
  "rule",
  "of",
  "alias",
  "group",
  "groupDescription",
  "kind",
  "name",
  "datatype",
  "readAs",
  "autoDeclared",
  "getter",
  "itemType",
  "units",
  "place",
  "savedIn",
  "measure",
  "exclusive",
  "rules",
  "params",
  "returns",
  "waits",
  "title",
  "initializer",
  "constants",
  "constantOutputs",
  "enumeration"
]

/** Where `type` itself is saved, for its declaration:  `undefined` for a type kept in memory, or one inheriting it. */
function savedDeclaration({ saved, keepsNoTimes, enabledOperations }: P.TypeScope): SP.DeclaredSaved | undefined {
  return (
    saved && {
      place: saved.place,
      placeType: saved.placeType.name,
      collection: saved.collection,
      ...(keepsNoTimes && { keepsNoTimes }),
      ...(enabledOperations && { enabledOperations: [...enabledOperations] })
    }
  )
}

/** Is `item` a `P.ScopeRule`, the record `scope.addRule()` notes? */
function isScopeRule(item: unknown): item is P.ScopeRule {
  return !!item && typeof item === "object" && "rule" in item && "definition" in item
}

/** `declaration`'s defined props, in `PROP_ORDER`, with `defined` last. */
function orderedProps(declaration: SP.SpellDeclaration): SP.SpellDeclaration {
  // where it is last
  const rank = (key: string) => (key === "defined" ? 1000 : PROP_ORDER.indexOf(key) + 1 || PROP_ORDER.length + 1)
  const entries = Object.entries(definedOnly(declaration)).sort(([a], [b]) => rank(a) - rank(b))
  return Object.fromEntries(entries) as SP.SpellDeclaration
}

/**
 * `props` as `key: value,` lines, packed a few to a line up to `LINE_WIDTH`, indented 2:
 * e.g. `  syntax: "play fizzbuzz", output: "play_fizzbuzz",`
 */
function packProps(props: Record<string, unknown>): string[] {
  const lines: string[] = []
  let line = ""
  for (const [key, value] of Object.entries(props)) {
    const prop = `${literalKey(key)}: ${toLiteral(value)},`
    if (line && 2 + line.length + 1 + prop.length > LINE_WIDTH) {
      lines.push(`  ${line}`)
      line = prop
    } else {
      line = line ? `${line} ${prop}` : prop
    }
  }
  if (line) lines.push(`  ${line}`)
  return lines
}

/**
 * `value` as ONE line of JS object literal, spaced to read, e.g. `{ type: "Card", superType: "Thing" }`.
 * - Plain data only, so `JSON5.parse()` reads it back.
 * - A `*` + `/` inside a string is written `*\/` -- still the same string, and can't end the comment it's in.
 * - A string holding `"` but no `'` is single-quoted, to read as written, e.g. `'"is face up"'`.
 */
function toLiteral(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(toLiteral).join(", ")}]`
  if (value && typeof value === "object") {
    const entries = Object.entries(value).filter(([, entry]) => entry !== undefined)
    return `{ ${entries.map(([key, entry]) => `${literalKey(key)}: ${toLiteral(entry)}`).join(", ")} }`
  }
  let literal = JSON.stringify(value)
  // only `"` needed escaping -- nothing single quotes would read differently
  const onlyQuotes =
    typeof value === "string" && !value.includes("'") && literal === `"${value.replaceAll('"', '\\"')}"`
  if (onlyQuotes && value.includes('"')) literal = `'${value}'`
  return literal.replace(/\*\//g, "*\\/")
}

/** `key` bare if it's an identifier, else quoted, e.g. `ruleName` but `"is-a"`. */
function literalKey(key: string): string {
  return /^[\p{L}_$][\p{L}\p{M}\d_$]*$/u.test(key) ? key : toLiteral(key)
}

/**
 * Does the method `declaredBy` declares wait, e.g. `pause for 50 msec`?
 * - Its definition's `isAsync`, which says it waits or calls what does:
 *   a compile sets it for the whole project (`P.WriterProject.findWaiting()`) before it writes this.
 */
function waits(declaredBy: P.Match | undefined): boolean {
  let found: P.ASTMethodDefinition | undefined
  P.forEachNode(declaredBy?.current.AST, (node) => {
    if (!found && node instanceof P.ASTMethodDefinition) found = node
  })
  return !!found?.isAsync
}

/**
 * The title action `declaredBy` says it has, as written (`- titled "Compile and Run"`), fill-ins as typed -- else `undefined`.
 * - Why:  a words file in another language gives each title its words there (`SP.SpellWords.titlesFrom()`).
 */
function titleOf(declaredBy: P.Match | undefined): string | undefined {
  let found: string | undefined
  P.forEachNode(declaredBy?.current.AST, (node) => {
    if (!found && node instanceof P.ASTTypeDescription && node.describes === "action") found = node.title
  })
  return found
}

/** Constants enumerated values declare:  their strings, e.g. `["up", 2]` => `["up"]` (older `["'up'"]` too). */
function enumerationConstants(enumeration: Array<string | number> | undefined): string[] {
  return (enumeration ?? []).filter((value): value is string => typeof value === "string").map(P.spellValueOf)
}

/** Initializer of a variable holding `enumeration`, e.g. `['up', 'down']` -- as `define_property_has` writes it. */
function enumerationInitializer(enumeration: Array<string | number> | undefined): string | undefined {
  return enumeration && P.enumerationInitializer(enumeration)
}

/**
 * `enumeration`'s values as spell's:  `["clubs", 2]`.
 * - Declarations before epic `python-target` P3 quoted them as javascript, `["'clubs'", 2]`:  read so too.
 */
function spellValues(enumeration: Array<string | number> | undefined): Array<string | number> | undefined {
  return enumeration?.map(P.spellValueOf)
}

/**
 * Two places named `place` in one program (epic `language` P69, bug 3):  two imports' (`projects`, both),
 * or the project's own and an import's (`projects`, the import alone).
 * - Words checked with `epic voice check`:  the novice voice.
 */
function samePlaceError(place: string, projects: string[]): P.ParserError {
  const name = place.replace(/_/g, " ")
  const [first, second] = projects
  const message =
    second === undefined
      ? `Your project and ${first}, a project it uses, both keep their data in a place named "${name}".  ` +
        `Spell doesn't know which "${name}" you mean, so it can't run your project yet.  ` +
        `You can fix this in two ways.  Rename your own "${name}" to something unique.  ` +
        `Or remove ${first} from the list of projects yours uses.`
      : `Your project uses two other projects, ${first} and ${second}, and both keep their data in a place named ` +
        `"${name}".  Spell doesn't know which "${name}" you mean, so it can't run your project yet.  ` +
        `You can fix this in two ways.  Remove one of the two from the list of projects yours uses.  ` +
        `Or, if you wrote one of them, rename its "${name}" to something unique.`
  return new P.ParserError({ message, activity: "SpellDeclarations.importScope", params: { place, projects } })
}

/** Where import layer `scope` got `name` from -- a root has no record of it. */
function originOf(scope: P.RootScope, name: string): string | undefined {
  return scope instanceof P.ImportScope ? scope.origins.get(name) : undefined
}

/**
 * `record` without its `undefined` props -- so declarations hold only what's there, as JSON would.
 * - Shallow:  nested records clean themselves as they're built.
 */
function definedOnly<T extends object>(record: T): T {
  return Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined)) as T
}

/** Each import layer's widget defaults, by file address (`SpellDeclarations.uiDefaultsIn()`). */
const UI_DEFAULTS = new WeakMap<P.Scope, Map<string, SP.UIDefaultsTable>>()
