import { FieldNames, nameStyleLike, type NameStyle } from "spell/places/FieldNames"
import { elementTagFor } from "spell/util"
import { P } from "spell/parser/parser"

// Import directly to avoid circular import
import { TSWriter } from "./TSWriter"
import { forEachNode } from "./WriterProject"
import {
  elementNameOf,
  elementProjectOf,
  isCoreCall,
  kindFromDatatype,
  objectText,
  textValue,
  topLevelOf,
  unwrapped
} from "./jsShapes"
import { ReactData, plural, type ReactEndpoint, type ReactHook, type ReactSaved, type WriteKind } from "./ReactData"
import { camel, type ReactElements } from "./ReactElements"
import { ReactExportFiles, relativeModule, type ComponentFacts, type PersonDoes } from "./ReactExportFiles"
import type {
  ComponentMap,
  ElementMap,
  Held,
  ListPropMap,
  HelperMap,
  OutputProfile,
  OutputRoutingProfile,
  PartMap
} from "./OutputProfile"
import { routeKeyOf, slugOf } from "./ReactRoutes"
import { HELPER_FUNCTIONS, HELPER_WORDS, VALUE_HELPERS, tight } from "./ReactValues"
import { ReactWrappers, type ReactVersion } from "./ReactWrappers"

/** `core`'s helpers the writer writes itself, from the tree, besides the value helpers (`VALUE_HELPERS`). */
export const WRITTEN_BY_THE_WRITER = [
  // `x is defined`:  `x !== undefined`
  "isDefined",
  // `now`:  `new Date()`
  "now",
  // a Spell test:  Vitest's `test()` and `expect()`
  "test",
  "expect",
  // a sound:  left out, with a warning
  "play",
  // a list a page holds, changed:  its setter, handed a new array
  "append",
  "prepend",
  "remove",
  "clear",
  // drawing:  JSX (`ReactWriter.drawn()`)
  "h",
  "drawIf",
  "drawEach",
  "drawItems",
  "drawThing",
  "drawRead",
  "drawLooking",
  // a place:  its line read for the endpoints (`ReactData`);  its reads the app's data hooks, its writes mutations
  "place",
  "savedThings",
  "savedThingWithId",
  "saveThing",
  "removeSaved"
] as const

/** `core`'s calls that read or write a place:  a write is a mutation (`ReactWriter.dataCall()`), a read a data hook. */
/** Spell's helpers for a list in hand (`core.filter()`, `core.sortedBy()`):  see `writesAwait()`. */
const LIST_IN_HAND = new Set(["filter", "sortedBy"])

/**
 * Does a step inside `node` wait, as React has it:  a pause (`pause for 50 msec`), or an action of the app's own;
 * never a read of a place (a hook's data) nor a list helper.
 */
function stepsWaitIn(node: P.ASTNode): boolean {
  let waits = false
  forEachNode([node], (inside) => {
    if (inside === node || waits) return
    if (inside instanceof P.ASTCoreMethodInvocation) {
      if (inside.methodName === "pauseFor") waits = true
    } else if (inside instanceof P.ASTMethodInvocation || inside instanceof P.ASTScopedMethodInvocation) {
      if (!isCoreCall(inside)) waits = true
    }
  })
  return waits
}

const DATA_CALLS = new Set(
  (
    "savedThings savedThingsSortedBy savedThingsMatching savedCount placeTotalOf savedThingAt savedThingWithId " +
    "savedThingsWithIds linked saveThing removeSaved draftOf saveDraft discardDraft reloadSaved callPlace " +
    "savedThingOrMissing drawRead"
  ).split(" ")
)

/** `core`'s helpers that hand back a list:  what a value helper is handed one of. */
/** Core calls that read or work out a list:  a place's every thing, some of a list, a copy of one (a loop's). */
const LIST_CALLS = new Set(["savedThings", "filter", "sortedBy", "mapToList", "duplicateList"])

const LIST_RESULTS = new Set(["filter", "sortedBy", "map", "mapToList", "rangeBetween", "rangeStartingAt", "firstFew"])

/** A list a page holds, changed in place by `core`:  written as its setter, handed a new array. */
const LIST_CHANGES = new Set(["append", "prepend", "remove", "clear"])

/** Spell's rounding, as `Math`'s. */
const ROUNDING: Record<string, string> = { round: "round", roundUp: "ceil", roundDown: "floor" }

/** A comment naming an epic or one of its items:  left out of what's written (`P3`, `epic data`). */
const NAMES_AN_ID = /\bepic\b|\b[PTIJQDCRM]\d+\b/

/** A type's drawing, by its member's name:  `draw`, `drawChecklist`. */
const DRAWING = /^draw(?:[A-Z]|$)/

/** Spell's two times a saved type gets from `it is loaded from`:  not on the wire unless it says so. */
const TIMES = new Set(["created", "modified"])

/****************
 * ### `ReactWriter`
 * Writes a Spell project as React 18 and TypeScript, as a React developer writes it by hand,
 * into the files and folders of the app it's for:  that app's PROFILE says where each goes (`OutputProfile`).
 * - It extends `TSWriter`, as `LibraryWriter` does:  expressions, statements and types as TypeScript writes them,
 *   but each value helper of Spell's core as plain TypeScript (`ReactValues`), never a call into Spell's runtime.
 * - What it writes, from each type the project declares (`exportProject()`):
 *   - a PAGE (a `Page`, or a type named `... page`):  a function component, default-exported, in the house order:
 *     its properties `useState`s;  its reads of places data hooks, and its writes mutations (`dataHooks()`);
 *     its derived values constants (`useMemo` when they walk a list);  its actions handler functions;  its drawing
 *   - a VIEW (any other type that draws):  a function component, its properties its props, its slots too
 *   - a thing read from a place, or one inside one:  a type in `types.ts`, with the server's field names
 *     (`FieldNames`), and its derived values as plain functions in `lib/`, `labelOf(product)`;
 *     one that draws gets a component too, `<Type>Item`, its thing a prop
 *   - any other thing (a `Thing`, or a type of ours below one):  a type in `types.ts`, with our names;
 *     never a place, an app or a site, which React has none of
 *   - Spell's tests (`to test ...`) of a type of the last two kinds:  Vitest tests, beside its `lib/` file
 * - What it can't write it never guesses at:  each is noted (`cantWrite`), and `ReactExport.check()` stops the export,
 *   naming each.  A core helper it can't write says why, from React's not-ported list (`reactNotPortedYet.json5`).
 * - Drawing (`drawing()`, `drawn()`):  JSX, each tag as the profile says -- the app's component, Spell UI's element
 *   through its wrapper (checked against Spell UI's element list, `ReactElements`), layout words as plain elements
 *   with the app's classes;  `<if>` a `?:`, `<for>` a `.map()` with its `key`, a table the app's table component.
 *   - An app that ships no Spell UI (the profile's `spellUi: false`):  no wrapper, ever;  a Spell UI tag the profile
 *     names no component for is noted, with the page or view it's in.
 * - Data (`ReactData`, the RTK Query adapter):  `api.ts`, each read an endpoint and its hook, each write a mutation;
 *   a read waiting on another skipped until it answers;  a read under each thing of a list read by the thing's own
 *   component (`PostItem`), as a hook can't be called in a loop;  every hook before the drawing.
 *   - a read in a drawing or a derived value:  the component's hook;
 *     in a handler, its lazy hook, asked as it runs (`await getProducts().unwrap()`)
 *   - saving a thing made there adds it, any other updates it;  a draft (`a draft of its recipe`) a copy in state,
 *     saved by its update;  `try again` each read's `refetch`
 *   - a thing a server sends with no id, that nothing writes or reads by id:  no `id` in its type, keyed by place
 * - Comments carried over are the docstrings above each member, less any naming an epic or an item.
 * - NOT here:  listing it among the targets (P6), writing files and formatting them (P5).
 ****************/
export class ReactWriter extends TSWriter {
  /** The writer with no project, made the first time it's asked for (as `TSWriter.instance`). */
  static override get instance(): ReactWriter {
    return (ReactWriter.react ??= new ReactWriter())
  }

  /** `instance`, once made. */
  private static react: ReactWriter | undefined

  /**
   * Spell UI's words in other languages than English, read back to its own:
   * `<es-contenedor ancho="20em">` is `<ui-container width="20em">`.
   * - Set by Spell's `react` target, from the component packs it registered (`SP.ComponentPacks`):
   *   the parser knows no pack.
   * - Unset, a tag and its attributes are taken as written.
   */
  static packWords: PackWords | undefined

  /** The app it writes for:  set by `exportProject()`. */
  profile: OutputProfile | undefined

  /** What it couldn't write, so far:  see `ReactExport.cantWrite`. */
  readonly cantWrite: CantWrite[] = []

  /** The component, lib file or test being written:  how `it` and its members are written. */
  protected frame: Frame | undefined

  /** The types written to `types.ts`, by name:  each one's fields, and how its server spells them. */
  protected readonly dataTypes = new Map<string, DataType>()

  /** Each derived value of a data type, as its `lib/` function's name, by `<Type>.<spell name>`:  `labelOf`. */
  protected readonly libFunctions = new Map<string, string>()

  /** The derived values of a data type that read a place, by `<Type>.<spell name>`:  no `lib/` function of theirs. */
  protected readonly libReads = new Set<string>()

  /** The data adapter:  the places, and the endpoints the pages read and write through (`api.ts`). */
  protected data: ReactData | undefined

  /** Spell UI's elements, when handed in:  see `ReactElements`. */
  protected elements: ReactElements | undefined

  /** The React the app is on, which Spell UI's wrappers are written for:  see `exportProject()`. */
  protected react: ReactVersion = 18

  /** Spell UI's elements the export draws through their wrappers, by tag:  `exportFiles()` writes each wrapper. */
  protected readonly wrapped = new Set<string>()

  /** What the export should say, though it wrote everything:  see `ReactExport.warnings`. */
  readonly warnings: string[] = []

  /** Each class the project declares, by name:  set by `exportFiles()`. */
  protected classes = new Map<string, P.ASTClassDeclaration>()

  /**
   * Each class of the project's and those it imports, written or not, as declared (a page a view is handed, which
   * pages are built on):  set by `exportFiles()`.
   */
  protected everyClass = new Map<string, P.ASTClassDeclaration>()

  /**
   * Each view type of ours by its tags (`tagsOf()`), the name of the type whose component draws it:
   * its own, or the view it's built on (`viewBuiltOn()`).
   */
  protected readonly viewTags = new Map<string, string>()

  /** Every tag the project's drawings draw, as Spell read it (`<my-app-priority-badge>`):  set by `exportFiles()`. */
  protected readonly tagsDrawn = new Set<string>()

  /** The modules a file's drawing and hooks import, by module, each with its names:  `withImports()` writes them. */
  protected readonly drawingImports = new Map<string, Set<string>>()

  /** Where the drawing being written is:  the form around it, the conditions it's under, its loops' variables. */
  protected drawingAt: DrawingAt = { conditions: [], loops: new Map(), named: new Map() }

  /** Writing a handler that waits:  a write is awaited, `await addTodo(todo).unwrap()`. */
  protected awaiting = false

  /** The handler being written:  a read of a place in it is its lazy hook's, read when it runs (`handlerRead()`). */
  protected handlerMethod: P.ASTMethodDefinition | undefined

  /** The handler or derived value being written:  a variable it sets to a new thing is made here (`isMadeHere()`). */
  protected methodWritten: P.ASTMethodDefinition | undefined

  /** The list a loop being written goes over, when a step reads or works it out:  a list (`loop()`). */
  protected loopsOver: P.ASTExpression | undefined
  /** The values a read's getter sets before it reads, by their Spell names, as written:  see `readGetter()`. */
  protected valuesSet = new Map<string, string>()

  /** The list a loop being written goes over, which changes each thing in it:  each a copy (`coreCall()`). */
  protected copiesItems: P.ASTExpression | undefined

  /** The reads of places a derived value being written uses, by their data's name:  its `useMemo()`'s dependencies. */
  protected readsUsed: Set<string> | undefined

  ////////////////
  // ## The export
  ////////////////

  /**
   * `parts`, a project's files as their trees, written for the app `profile` describes:  see `ReactExport`.
   * - `scope`:  the project's, parsed (`parseSpellProject()`'s `scope`).
   * - `feature`:  the feature folder its files go in, `public-servers`.
   * - `elements`:  Spell UI's elements, the app's pinned version's (`ReactElements.fromManifest()`), read by the caller;
   *   left out, tags aren't checked against them, and the export warns.
   * - `endpoints`:  the app's own endpoints, reused when a read or write has their method and path.
   * - `react`:  the React the app is on (its `package.json`'s), which Spell UI's wrappers are written for;
   *   the profile's `spellUi.react` wins, else 18
   * - `known`:  every file of the project, when `parts` are only some of them (one page's):
   *   read for what things are (`the public servers' atlas`, the page itself), never written
   * - `imported`:  those of `parts` and `known` that are files of a project this one imports compiled:
   *   their things and places are read from, their pages and views never written
   * - `section`:  the side menu's section a new page goes in, as the shell patch names it (`shell.section`'s title,
   *   else the project's words):  a page's key in the routes object (`routing`)
   * - NEVER throws for what it can't write:  `ReactExport.check()` does.
   */
  static exportProject({
    parts,
    known = parts,
    scope,
    profile,
    feature,
    elements,
    endpoints = [],
    react,
    imported = [],
    section
  }: {
    parts: Array<P.ASTNode | undefined>
    known?: Array<P.ASTNode | undefined>
    imported?: Array<P.ASTNode | undefined>
    scope: P.Scope
    profile: OutputProfile
    feature: string
    elements?: ReactElements | undefined
    endpoints?: readonly ReactEndpoint[]
    react?: ReactVersion | undefined
    section?: string | undefined
  }): ReactExport {
    const statementsOf = (part: P.ASTNode | undefined) =>
      part instanceof P.ASTStatementGroup ? (part.statements ?? []) : part ? [part] : []
    const files = parts.map(statementsOf)
    const write = () => {
      const writer = ReactWriter.instance.forProject(known === parts ? files : known.map(statementsOf), scope)
      writer.profile = profile
      writer.elements = elements
      writer.react = (profile.spellUi || undefined)?.react ?? react ?? 18
      writer.data = new ReactData(profile, feature, endpoints)
      // one page alone when a file of the project's own, not one it imports, is left out of `parts`
      writer.onePage = known.some((part) => part !== undefined && !parts.includes(part) && !imported.includes(part))
      writer.ownFiles = parts.filter((part) => !imported.includes(part)).map(statementsOf)
      writer.section = profile.shell.section?.title ?? section ?? feature.replace(/[-_]+/g, " ")
      writer.sitePages = sitePagesIn(known.map(statementsOf))
      writer.siteDialogs = siteDialogsIn(known.map(statementsOf))
      forEachNode(imported.map(statementsOf), (node) => {
        if (node instanceof P.ASTClassDeclaration) writer.importedTypes.add(node.type.name)
      })
      return writer.exportFiles(files, feature)
    }
    const parser = scope.parser
    return parser ? parser.inPlay(write) : write()
  }

  /** Every file of `files`, a project's statements, for `feature`:  see `exportProject()`. */
  protected exportFiles(files: P.ASTNode[][], feature: string): ReactExport {
    const profile = this.profile!
    forEachNode(files, (node) => {
      if (!(node instanceof P.ASTJSXElement)) return
      this.tagsDrawn.add(node.tagName)
      const uses = this.attributesGiven.get(node.tagName) ?? []
      uses.push(new Set((node.attrs ?? []).map((it) => it.name)))
      this.attributesGiven.set(node.tagName, uses)
    })
    this.everyClass = this.classesIn(files)
    const every = this.builtOnWhole(this.everyClass)
    for (const [name, declaration] of every) for (const tag of this.tagsOf(declaration)) this.typeTags.set(tag, name)
    // a whole project beside the projects it imports (their files handed in too, for their places and things):
    // every type of its own, and what those reach;  with none, every type
    const classes = this.onePage
      ? this.drawnByAPage(every, (declaration) => this.isPage(declaration))
      : this.ownFiles.length < files.length
        ? this.drawnByAPage(every, (declaration) => !this.importedTypes.has(declaration.type.name))
        : every
    this.classes = classes
    // only what's written is checked:  a line Spell can't read in a type one page alone never draws stops nothing
    forEachNode(this.onePage ? [...classes.values()] : this.ownFiles, (node) => {
      if (node instanceof P.ASTParseError)
        this.noteCantWrite(`a line Spell can't read`, node, `${node.value};  fix it in the Spell first`)
    })
    this.data?.notePlaces(files)
    // the project's own functions:  a file's statements, or a group's of them
    const topLevel = (statements: P.ASTNode[]): void => {
      for (const statement of statements) {
        if (statement instanceof P.ASTStatementGroup) topLevel(statement.statements ?? [])
        else if (statement instanceof P.ASTMethodDefinition && statement.methodName)
          this.functions.set(statement.methodName, statement)
      }
    }
    for (const file of files) topLevel(file)
    forEachNode(files, (node) => {
      if (!(node instanceof P.ASTStaticDefinition)) return
      const listed = unwrapped(node.value)
      if (!(listed instanceof P.ASTEnumeration) || !listed.values.every((it) => typeof it === "string")) return
      // its list is named for its words (`Formats`), and each word is of the kind its name says one of (`Format`)
      // a name of more than one word comes joined by `_` (`Node_types`):  the kind is said joined up (`NodeType`)
      const kind = P.singularize(node.name)
        .split("_")
        .map((word) => upperFirst(word))
        .join("")
      this.wordKinds.add(kind)
      // its words, for the field's type;  two lists of the same name with other words:  text, plainly
      const words = listed.values as string[]
      const before = this.wordChoices.get(kind)
      this.wordChoices.set(
        kind,
        before === undefined || (before && before.join("\n") === words.join("\n")) ? words : null
      )
    })
    this.noteWrites(classes)
    this.noteDataTypes(files, classes, every)
    const written = new Map<string, string>()
    const paths = new ReactPaths(profile, feature)
    this.paths = paths
    for (const [name, declaration] of classes) {
      if (this.isPage(declaration) || this.dataTypes.has(name)) continue
      // a view the app has a component for (`views`):  drawn by the app's, never written
      if (this.appsViewOf(declaration)) continue
      // a view that draws nothing itself is drawn as the view it's built on, by that view's component
      const drawnAs = this.draws(declaration) ? name : this.viewBuiltOn(declaration)
      if (drawnAs) for (const tag of this.tagsOf(declaration)) this.viewTags.set(tag, drawnAs)
    }
    this.noteWrappersAskedFor()
    if (!this.elements)
      this.warnings.push("Spell UI's element list wasn't handed in:  its tags and attributes weren't checked")
    // an app with no Spell UI pins none:  nothing to say
    else if (this.elements.source === "spell" && !this.noSpellUi)
      this.warnings.push(
        "Spell UI's tags were checked against Spell's own element list:  the app's pinned Spell UI ships none, and may differ"
      )

    // types.ts:  every type that isn't a page or a view
    const types = [...this.dataTypes.values()].filter((type) => !type.from).map((type) => this.typeDeclaration(type))
    if (types.length) written.set(paths.types, types.join("\n\n") + "\n")

    // lib/<type>.ts:  each data type's derived values
    for (const type of this.dataTypes.values()) {
      // one of the app's own, known only for its names (`noteDataTypes()`):  nothing of it is written
      if (!classes.has(type.name)) continue
      const lib = this.libFile(classes.get(type.name)!, type)
      if (lib) written.set(paths.lib(type), this.withImports(lib, paths.lib(type), paths))
    }

    // pages and views
    for (const declaration of classes.values()) {
      const kind = this.componentKind(declaration)
      if (!kind) continue
      if (kind !== "page" && this.appsViewOf(declaration)) continue
      // a view the profile leaves out (`leftOut`) is drawn nowhere:  not written
      if (kind !== "page" && this.tagsOf(declaration).some((tag) => this.leftOutWhy(tag) !== undefined)) continue
      const name = this.componentName(declaration.type.name, kind, declaration)
      const path = kind === "page" ? paths.page(name) : paths.component(name)
      written.set(path, this.withImports(this.component(declaration, kind), path, paths))
    }

    // lib/icons.ts:  the app's icons by name, for an icon named by a value
    if (this.iconsLookedUp) written.set(paths.icons, this.iconsFile())

    // api.ts:  the endpoints the pages read and write through
    const api = this.data?.apiFile(
      relativeModule(paths.api, paths.types),
      new Map([...this.dataTypes.values()].flatMap((type) => (type.from ? [[type.typeName, type.from]] : [])))
    )
    if (api) written.set(paths.api, api)

    // Spell's tests
    for (const [typeName, tests] of this.testsIn(files)) {
      const type = this.dataTypes.get(typeName)
      if (!type) {
        const declaration = classes.get(typeName)
        if (declaration && this.componentKind(declaration))
          this.warnings.push(`The tests of '${typeName}' aren't written:  it's a component, tested in the app`)
        else this.noteCantWrite(`a test of '${typeName}', which isn't a thing read or kept as data`, tests[0])
        continue
      }
      const path = paths.libTest(type)
      written.set(path, this.withImports(this.testFile(tests, type), path, paths))
    }
    // Spell UI's wrappers, for the elements drawn through them, and what the app's setup needs once
    const wrappers = this.elements && !this.noSpellUi && new ReactWrappers(this.elements, profile, this.react)
    const setup = this.wrapped.size && wrappers ? wrappers.setup() : []
    if (wrappers) for (const [path, code] of wrappers.files(this.wrapped, this.warnings)) written.set(path, code)

    // each file ends with one newline
    for (const [path, code] of written) written.set(path, code.replace(/\n*$/, "\n"))
    return new ReactExport(written, this.cantWrite, {
      routes: this.routes,
      warnings: this.warnings,
      tagTypes: [...(this.data?.tagTypes ?? [])],
      facts: this.facts,
      setup
    })
  }

  /**
   * The kinds whose values are words a property lists (`its "format" as one of csv, json or other`:  `Format`):
   * each is text.  Set by `exportFiles()`.
   */
  protected readonly wordKinds = new Set<string>()

  /** Each of `wordKinds`' words, for a field's type (`"open" | "closed"`);  `null` when two lists share its name. */
  protected readonly wordChoices = new Map<string, string[] | null>()

  /** Where each file goes:  set by `exportFiles()`. */
  protected paths: ReactPaths | undefined

  /** The types of the projects this one imports compiled, by name (`exportProject()`'s `imported`):  never a page or a view. */
  protected readonly importedTypes = new Set<string>()

  /**
   * One page is exported alone (`exportProject()`'s `parts` leave out some of its own `known`, not just files of the
   * projects it imports):  see `drawnByAPage()`.
   */
  protected onePage = false

  /** The statements of each file of `parts` that isn't one of a project it imports:  see `exportProject()`. */
  protected ownFiles: P.ASTNode[][] = []

  /** The side menu's section a new page goes in:  its key in the routes object (`exportProject()`'s `section`). */
  protected section = ""

  /** The site's pages and their addresses, from the project's site (`it has a ... at "/..."`):  for `routing`. */
  protected sitePages: SitePage[] = []

  /** The site's dialogs (`it has an Uptime dialog`), and the view each draws:  see `siteDialogsShown()`. */
  protected siteDialogs: SiteDialog[] = []

  /** Each page's address after its route, by its component:  `/:picked/:tab?`, for the router (`ReactExport.routes`). */
  protected readonly routes = new Map<string, string>()

  /** Each type of the project's by its tags (`tagsOf()`), whether it's written or not:  set by `exportFiles()`. */
  protected readonly typeTags = new Map<string, string>()

  /**
   * The types of `classes` a page of them draws or names, through any number of views:  what one page exported alone
   * writes.  Its files bring more (a title's file holds its card too), which the page may never draw.
   * - `isRoot`:  where it starts, each page;  for a whole project beside the ones it imports, each type of its own.
   * - A view is reached by its tag, any other type by its name, said anywhere in a type already reached.
   * - Nothing inside a tag the profile leaves out (`leftOutWhy()`) is reached through it.
   */
  protected drawnByAPage(
    classes: Map<string, P.ASTClassDeclaration>,
    isRoot: (declaration: P.ASTClassDeclaration) => boolean
  ): Map<string, P.ASTClassDeclaration> {
    const reached = new Set<string>()
    const asData = new Set<P.ASTJSXElement>()
    const visit = (name: string | undefined) => {
      const declaration = name === undefined ? undefined : classes.get(name)
      if (!declaration || reached.has(name!)) return
      reached.add(name!)
      // one of the app's own types brings none of what it names:  the app's type has them already;  nor does a view
      // the app has a component for (`views`)
      if (this.profile?.data.types?.[super.typeNameOf(name!)] || this.appsViewOf(declaration!)) return
      visit(declaration.superType?.name)
      const unused = this.unusedOf(declaration)
      walk(membersOf(declaration).filter((member) => !unused.has(memberNameOf(member) ?? "")))
    }
    const walk = (node: unknown) => {
      if (Array.isArray(node)) {
        for (const item of node) walk(item)
        return
      }
      if (!(node instanceof P.ASTNode)) return
      if (this.isLeftOut(node)) return
      if (node instanceof P.ASTJSXElement && !asData.has(node)) visit(this.typeTags.get(node.tagName))
      // children an app's component takes as data (`listProps`):  never drawn, so their views aren't written
      const listed = node instanceof P.ASTJSXElement ? this.appsViewFor(node.tagName)?.listProps : undefined
      const listProps = listed && everyListProp(listed)
      if (listProps)
        forEachNode([(node as P.ASTJSXElement).children ?? []], (child) => {
          if (child instanceof P.ASTJSXElement && this.listPropOf(child, listProps)) asData.add(child)
        })
      const fields = node as unknown as Record<string, unknown>
      for (const key in fields) {
        if (key === "match" || !Object.hasOwn(fields, key)) continue
        const value = fields[key]
        if (typeof value === "string" && (/name$/i.test(key) || key === "value")) visit(value)
        else if (value && typeof value === "object") walk(value)
      }
    }
    for (const [name, declaration] of classes) if (isRoot(declaration)) visit(name)
    return new Map([...classes].filter(([name]) => reached.has(name)))
  }

  /**
   * The app's own component for view `declaration`, when the profile names one (`OutputProfile.views`), by the view's
   * name in words (`priority badge`):  the app's draws it, and its own drawing is never written.
   */
  protected appsViewOf(declaration: P.ASTClassDeclaration): ComponentMap | undefined {
    if (this.isPage(declaration)) return undefined
    return this.profile?.views[kebab(declaration.type.name).replace(/-/g, " ")]
  }

  /**
   * A call of one of the project's own functions (`the shown name of (thing)`):
   * - the app's own function for it, when the profile names one (`helpers`, by the function's words, a `...` for each
   *   value:  `"the shown name of ..."`), handed the same values, and imported
   * - else as ever, the function written after the component that calls it (`helpersOf()`)
   */
  ASTMethodInvocation(node: P.ASTMethodInvocation): string {
    // the design's own pick of a table's columns, where the app's table picks them itself (`table.picks`):  every column
    const picked = this.picksCallOf(node)
    if (picked) return this.bare(picked.columns)
    const declared = node instanceof P.ASTScopedMethodInvocation ? undefined : this.functions.get(node.methodName)
    if (declared) {
      const words = node.methodName
        .replace(/\$[A-Za-z0-9]+/g, "...")
        .replace(/_+/g, " ")
        .trim()
      const helper = this.profile?.helpers[words]
      if (helper) {
        this.frame?.imports?.add(helper)
        return `${helper.use}${this.argsOf(node)}`
      }
      this.frame?.functions?.add(node.methodName)
    }
    return super.ASTMethodInvocation(node)
  }

  /** The project's own functions (`to the shown name of (thing)`), by their method's name:  set by `exportFiles()`. */
  protected readonly functions = new Map<string, P.ASTMethodDefinition>()

  /** The app's own component for tag `tag` (`OutputProfile.views`):  by the tag in words, or by its view's name. */
  protected appsViewFor(tag: string): ComponentMap | undefined {
    const views = this.profile?.views
    if (!views) return undefined
    const type = this.typeTags.get(tag)
    return views[tag.replace(/-/g, " ")] ?? (type ? views[kebab(type).replace(/-/g, " ")] : undefined)
  }

  /**
   * Why the profile leaves tag `tag` out (`OutputProfile.leftOut`), `undefined` when it doesn't:
   * by the tag in words (`ui-popup`:  `popup`), or for a view of the project's by its type's (`agent picker`).
   */
  protected leftOutWhy(tag: string, node?: P.ASTJSXElement): string | undefined {
    const leftOut = this.profile?.leftOut
    if (!leftOut) return undefined
    // a key naming one of its attributes first (`popup[open-on=click]`);  one `ui` draws so is drawn
    if (node) {
      const keyed = this.attributeKeyed(leftOut, node)
      if (keyed !== undefined) return keyed
      if (this.attributeKeyed(this.profile?.ui ?? {}, node)) return undefined
    }
    const type = this.typeTags.get(tag)
    return (
      leftOut[tag.replace(/^ui-/, "").replace(/-/g, " ")] ??
      (type ? leftOut[kebab(type).replace(/-/g, " ")] : undefined)
    )
  }

  /**
   * The entry of `entries` (the profile's `ui` or `leftOut`) under a key naming `node`'s tag and one of its attributes
   * with its value, `popup[open-on=click]`;  `undefined` for none.
   */
  protected attributeKeyed<T>(entries: Record<string, T>, node: P.ASTJSXElement): T | undefined {
    return this.attributeKey(entries, node)?.entry
  }

  /** `attributeKeyed()`, and the attribute its key names (`open-on`). */
  protected attributeKey<T>(
    entries: Record<string, T>,
    node: P.ASTJSXElement
  ): { entry: T; attribute: string } | undefined {
    const word = this.tagOf(node).replace(/^ui-/, "")
    for (const [key, entry] of Object.entries(entries)) {
      const keyed = /^(?:ui-)?([\w-]+)\[([\w-]+)=([^\]]*)\]$/.exec(key)
      if (!keyed || keyed[1] !== word) continue
      const attribute = this.attributesOf(node).find((it) => it.name === keyed[2])
      if (attribute && (textValue(attribute.value) ?? "") === keyed[3]) return { entry, attribute: attribute.name }
    }
    return undefined
  }

  /**
   * The attribute naming the profile's `ui` entry drawing `node` (`message[state=warning]`:  `state`):  the entry
   * says it already, so it isn't written again (a `class` the key names is no class of the app's);  unless the entry
   * maps it to a prop too (`card[link=]`, its `link` its `to`).
   */
  protected keyedAttributeOf(node: P.ASTJSXElement): string | undefined {
    return this.attributeKey(this.profile?.ui ?? {}, node)?.attribute
  }

  /**
   * Is everything `node` draws left out (`leftOutWhy()`):  a tag the profile leaves out, or an `<if>`, a fragment or a
   * list of children drawing nothing else?
   */
  protected isLeftOut(node: unknown): boolean {
    if (Array.isArray(node)) {
      const drawn = node.filter(
        (it) => !(it instanceof P.ASTJSXEndTag) && !(it instanceof P.ASTJSXText && !it.value.trim())
      )
      return drawn.length > 0 && drawn.every((it) => this.isLeftOut(it))
    }
    if (!this.profile?.leftOut || !(node instanceof P.ASTNode)) return false
    const inner = unwrapped(node as P.ASTExpression)
    // a fragment is an element too:  asked first
    if (inner instanceof P.ASTJSXFragment) return this.isLeftOut(inner.children ?? [])
    if (inner instanceof P.ASTJSXElement) return this.leftOutWhy(this.tagOf(inner), inner) !== undefined
    if (inner instanceof P.ASTArrayLiteral) return this.isLeftOut(inner.items ?? [])
    if (inner instanceof P.ASTJSXExpression) return !!inner.output && this.isLeftOut(inner.output)
    if (inner instanceof P.ASTJSXLiveValue) return this.isLeftOut(inner.expression)
    if (inner instanceof P.ASTMethodDefinition) {
      const value = returnedBy(inner)
      return !!value && this.isLeftOut(value)
    }
    if (isCoreCall(inner) && (inner as P.ASTScopedMethodInvocation).methodName === "drawIf") {
      const [, then, otherwise] = ((inner as P.ASTScopedMethodInvocation).args.args ?? []) as P.ASTExpression[]
      return !!then && this.isLeftOut(then) && (!otherwise || this.isLeftOut(otherwise))
    }
    return false
  }

  /** SIDE EFFECT:  says each tag left out under `node`, once each for the page or view being written. */
  protected sayLeftOut(node: P.ASTNode): void {
    forEachNode(node, (inner) => {
      if (!(inner instanceof P.ASTJSXElement)) return
      const tag = this.tagOf(inner)
      const why = this.leftOutWhy(tag, inner)
      if (why === undefined) return
      const { kind, typeName } = this.frame ?? {}
      const where = typeName ? `, in ${kind === "page" ? "page" : "view"} '${typeName}'` : ""
      const type = this.typeTags.get(tag)
      const word = type ? kebab(type) : tag.replace(/^ui-/, "")
      const said = `<${word}>${where}, is left out:  ${why}`
      if (!this.warnings.includes(said)) this.warnings.push(said)
    })
  }

  /**
   * The members of `declaration`, by Spell's name, that only its left-out tags use (`OutputProfile.leftOut`):
   * none of them is written.
   * - a property read only inside what's left out (`<agent-picker team={its team}>`, or the `<if>` round it), or in
   *   an action that isn't written
   * - an action that only sets such properties, or hands them on, and that nothing still written runs but a click
   * - Worked out together, as each rests on the other.
   */
  protected unusedOf(declaration: P.ASTClassDeclaration): Set<string> {
    const known = this.unusedMembers.get(declaration)
    if (known) return known
    const unused = new Set<string>()
    this.unusedMembers.set(declaration, unused)
    if (!this.profile?.leftOut) return unused
    const members = membersOf(declaration)
    const isAction = (it: P.ASTNode): it is P.ASTPropertyDefinition =>
      it instanceof P.ASTPropertyDefinition && !!it.method && !DRAWING.test(it.property.value)
    const actions = new Map(members.filter(isAction).map((it) => [it.property.value, it]))
    const state = new Set(
      members
        .filter((it) => it instanceof P.ASTReactiveProperty)
        .map((it) => (it as P.ASTReactiveProperty).property.value)
    )
    // who uses each:  an action by its name, a click alone by "click", anything else written by ""
    const usedBy = new Map<string, Set<string>>()
    const goneWith = new Set<string>()
    const noteUse = (name: string, user: string) => usedBy.set(name, (usedBy.get(name) ?? new Set()).add(user))
    const ownNamed = (node: P.ASTNode): string | undefined => {
      if (node instanceof P.ASTPropertyExpression && isSelf(unwrapped(node.object))) return node.property.value
      if (node instanceof P.ASTScopedMethodInvocation && !isCoreCall(node) && isSelf(unwrapped(node.thing)))
        return node.methodName
      return undefined
    }
    const walk = (node: unknown, user: string, gone: boolean) => {
      if (Array.isArray(node)) {
        for (const item of node) walk(item, user, gone)
        return
      }
      if (!(node instanceof P.ASTNode)) return
      const here = gone || this.isLeftOut(node)
      // a click that only runs an action:  `onClick={show the picker}`
      const click = user === "" && !here ? clickedActionOf(node) : undefined
      if (click && actions.has(click)) {
        noteUse(click, "click")
        return
      }
      const name = ownNamed(node)
      if (name !== undefined && (state.has(name) || actions.has(name))) {
        if (here) goneWith.add(name)
        else noteUse(name, user)
      }
      const fields = node as unknown as Record<string, unknown>
      for (const key in fields) {
        if (key === "match" || !Object.hasOwn(fields, key)) continue
        const value = fields[key]
        if (value && typeof value === "object") walk(value, user, here)
      }
    }
    for (const member of members) {
      const name = memberNameOf(member)
      if (isAction(member)) walk(member.method, name!, false)
      else if (member instanceof P.ASTReactiveProperty) walk(member.initializer, "", false)
      else walk(member, "", false)
    }
    // what each action changes of its own, and whether it does anything else
    const changes = new Map<string, { sets: Set<string>; calls: P.ASTScopedMethodInvocation[] }>()
    for (const [name, action] of actions) {
      const sets = new Set<string>()
      const calls: P.ASTScopedMethodInvocation[] = []
      forEachNode(action.method, (node) => {
        if (node instanceof P.ASTAssignmentStatement && !node.isNewVariable) {
          let thing = unwrapped(node.thing)
          while (thing instanceof P.ASTPropertyExpression && !isSelf(unwrapped(thing.object)))
            thing = unwrapped(thing.object)
          if (thing instanceof P.ASTPropertyExpression) sets.add(thing.property.value)
        } else if (node instanceof P.ASTScopedMethodInvocation && !READS.has(node.methodName)) calls.push(node)
      })
      changes.set(name, { sets, calls })
    }
    const names = (node: P.ASTNode) => {
      const found = new Set<string>()
      forEachNode(node, (inner) => {
        const name = ownNamed(inner)
        if (name !== undefined) found.add(name)
      })
      return found
    }
    // start with all that what's left out uses, or that sets it;  take out each that something written still needs
    for (const name of state) if (goneWith.has(name)) unused.add(name)
    for (const [name, { sets }] of changes) if ([...sets].some((it) => unused.has(it))) unused.add(name)
    for (let changed = true; changed;) {
      changed = false
      for (const name of [...unused]) {
        const users = [...(usedBy.get(name) ?? [])]
        let needed = users.some((user) => user === "" || (user !== "click" && !unused.has(user)))
        const change = changes.get(name)
        if (change && !needed) {
          needed =
            [...change.sets].some((it) => !unused.has(it)) ||
            change.calls.some((call) => ![...names(call)].some((it) => state.has(it) && unused.has(it)))
        }
        if (needed) {
          unused.delete(name)
          changed = true
        }
      }
    }
    return unused
  }

  /** `unusedOf()`, by declaration. */
  private readonly unusedMembers = new Map<P.ASTClassDeclaration, Set<string>>()

  /** The members of the page or view being written that only its left-out tags use:  `unusedOf()`. */
  protected get unusedHere(): Set<string> {
    const declaration = this.frame && this.classes.get(this.frame.typeName)
    return declaration ? this.unusedOf(declaration) : NONE
  }

  /** What component `declaration` is written as:  `undefined` when it isn't one (it doesn't draw, and isn't a page). */
  protected componentKind(declaration: P.ASTClassDeclaration): FrameKind | undefined {
    if (!this.draws(declaration) && !this.isPage(declaration)) return undefined
    return this.dataTypes.has(declaration.type.name) ? "item" : this.isPage(declaration) ? "page" : "view"
  }

  ////////////////
  // ## What each type is
  ////////////////

  /** Each class the project declares, by name, with its members from every file (`withProjectMembers()`). */
  protected classesIn(files: P.ASTNode[][]): Map<string, P.ASTClassDeclaration> {
    const classes = new Map<string, P.ASTClassDeclaration>()
    forEachNode(files, (node) => {
      if (node instanceof P.ASTClassDeclaration && !classes.has(node.type.name)) {
        classes.set(node.type.name, this.withProjectMembers(node))
      }
    })
    return classes
  }

  /**
   * `classes`, each view or page built on another of the project's that it can't simply be drawn as, holding that
   * one's members as its own:  React has no view built on another, so a component has every prop, derived value and
   * drawing it uses.
   * - Built on a view that draws nothing (`a "status pill" is a toned view`, the toned view its status and the words
   *   for it):  the pill's component takes `status` and works out `words` itself.
   * - Built on one that draws, with members of its own (`System Screen is a browser page`, with its own address's
   *   values):  that one's members and drawing, then its own, its own winning where both have one.
   * - One that draws, with no members of its own, is left as it is:  drawn as the one it's built on (`viewBuiltOn()`);
   *   unless that one asks whether it is this one (`if it is an instance view`), which each is, as it's written.
   * - A page another page is built on is no page of its own:  left out, its members in the pages built on it.
   */
  protected builtOnWhole(classes: Map<string, P.ASTClassDeclaration>): Map<string, P.ASTClassDeclaration> {
    const chainOf = (declaration: P.ASTClassDeclaration) => {
      const chain: P.ASTClassDeclaration[] = []
      let above = classes.get(declaration.superType?.name ?? "")
      while (above && above !== declaration && !chain.includes(above) && !this.importedTypes.has(above.type.name)) {
        chain.push(above)
        above = classes.get(above.superType?.name ?? "")
      }
      return chain
    }
    const ownMembers = (declaration: P.ASTClassDeclaration) =>
      membersOf(declaration).some(
        (member) => member instanceof P.ASTPropertyDefinition || member instanceof P.ASTReactiveProperty
      )
    const whole = new Map(classes)
    const pageBases = new Set<string>()
    for (const [name, declaration] of classes) {
      if (this.importedTypes.has(name)) continue
      const chain = chainOf(declaration)
      if (!chain.length) continue
      const drawingAbove = chain.some((above) => this.draws(above))
      if (drawingAbove && !ownMembers(declaration) && !chain.some((above) => asksIfItIs(above, name))) continue
      // every member, the farthest one's first, a nearer one's in its place:  so the type's own come last, and win
      const every = [...chain]
        .reverse()
        .flatMap((one) => membersOf(one))
        .concat(membersOf(declaration))
      const members = every.filter((member, at) => {
        const key = memberNameOf(member)
        return key === undefined || !every.slice(at + 1).some((later) => memberNameOf(later) === key)
      })
      const { match, type } = declaration
      const superType = chain.at(-1)!.superType
      whole.set(name, new P.ASTClassDeclaration(match, { type, superType, members }))
      for (const above of chain) if (this.isPage(above)) pageBases.add(above.type.name)
    }
    for (const name of pageBases) whole.delete(name)
    return whole
  }

  /** Does `declaration` draw:  a `draw` method, or a part's (`drawChecklist`)? */
  protected draws(declaration: P.ASTClassDeclaration): boolean {
    if (this.importedTypes.has(declaration.type.name)) return false
    return membersOf(declaration).some(
      (member) => member instanceof P.ASTPropertyDefinition && !!member.method && DRAWING.test(member.property.value)
    )
  }

  /**
   * Is `declaration` a page:  a `Page` or an `App`, or a type named `... page` (`a "jsonplaceholder page" is a thing`)?
   * - Any other type that draws is a view.
   * - So is a type named `... page` that a drawing draws by its tag (`<desk-page queue="...">`, a layout other
   *   pages are drawn in):  a page is gone to, never drawn inside another.
   * - TODO: P4 finishes it -- the profile may name the project's pages
   */
  protected isPage(declaration: P.ASTClassDeclaration): boolean {
    // an app that draws is the page it shows:  React has no app of Spell's
    if (this.importedTypes.has(declaration.type.name)) return false
    if (/^(?:Page|App)$/.test(declaration.superType?.name ?? "")) return true
    return /Page$/.test(declaration.type.name) && !this.tagsOf(declaration).some((tag) => this.tagsDrawn.has(tag))
  }

  /**
   * Does `code`, a file as written, name the type `name`:  the word, anywhere but in a text?
   * - Anywhere:  `: Ticket`, `<Ticket>`, `=> Ticket`, `= Ticket[]`, `[Ticket, Reply]`, `satisfies Ticket` ...
   * - Never in a text, which says it without using it (`header: "Agent"`, a column's header):
   *   a quoted string, a template's words (what its `${...}` hold still counts), the words between two tags.
   */
  static namesType(code: string, name: string): boolean {
    const used = code.replace(TEXTS, (text) => (text[0] === "`" ? (text.match(/\$\{[^}]*\}/g) ?? []).join(" ") : " "))
    return new RegExp(`\\b${name}\\b`).test(used)
  }

  /** The tags a drawing draws `declaration` by:  see `ReactWriter.tagsFor()`. */
  protected tagsOf(declaration: P.ASTClassDeclaration): string[] {
    return ReactWriter.tagsFor(declaration)
  }

  /**
   * The tags a drawing draws `declaration` by:  its name's (`<priority-badge>`), and for a type that is a view, with an
   * element of its own, that element's, which starts with its project's name (`<my-app-priority-badge>`):
   * Spell reads `<priority-badge>` as that (`SpellJSX.componentTagFor()`).
   */
  static tagsFor(declaration: P.ASTClassDeclaration): string[] {
    const name = declaration.type.name
    const project = elementProjectOf(declaration)
    if (project === undefined) return [kebab(name)]
    return [kebab(name), elementTagFor(project, elementNameOf(declaration) ?? name)]
  }

  /**
   * The view `declaration` is built on and drawn as, when it's a view that draws nothing itself:
   * `a "queue view" is a ticket list` is drawn by `TicketList`'s component.
   * - `undefined` for any other type, and for one that says anything of its own (a field, an action), which that
   *   component wouldn't have:  noted, the export stops naming it.
   */
  protected viewBuiltOn(declaration: P.ASTClassDeclaration): string | undefined {
    if (elementProjectOf(declaration) === undefined || this.draws(declaration)) return undefined
    const seen = new Set([declaration])
    let above = this.classes.get(declaration.superType?.name ?? "")
    while (above && !seen.has(above) && !this.draws(above)) {
      seen.add(above)
      above = this.classes.get(above.superType?.name ?? "")
    }
    if (!above || !this.draws(above) || this.isPage(above)) return undefined
    const itsOwn = membersOf(declaration).some(
      (member) => member instanceof P.ASTPropertyDefinition || member instanceof P.ASTReactiveProperty
    )
    if (!itsOwn) return above.type.name
    this.noteCantWrite(
      `the view '${declaration.type.name}', drawn as '${above.type.name}' with members of its own`,
      declaration,
      "only a view that says nothing of its own is written as the component of the view it's built on, so far"
    )
    return undefined
  }

  /** The app's own types a page reaches only through another, each as `noteDataTypes()` has it:  never written. */
  protected readonly reachedTypes = new Map<string, DataType>()

  /**
   * SIDE EFFECT:  notes every type of `classes` written to `types.ts` (`dataTypes`):
   * - each saved in a place, and each a field of one holds, its server's names
   * - each other type that doesn't draw, our names
   * - each of the app's own types with a place, reached only through another of `every`:  its fields (`reachedTypes`)
   * - one of the app's own types (`data.types`) a field of another holds, though no page reaches it
   *   (`drawnByAPage()`):  its server's names too, as what's read of it is written;  never written itself
   * - `every`:  every type, `classes` those written
   */
  protected noteDataTypes(
    files: P.ASTNode[][],
    classes: Map<string, P.ASTClassDeclaration>,
    every: Map<string, P.ASTClassDeclaration> = classes
  ): void {
    const styles = placeStylesIn(files)
    const saved = this.reads?.savedTypes ?? new Map<string, { place: string }>()
    const add = (name: string, style: NameStyle | undefined, isSaved: boolean) => {
      const own = this.profile?.data.types?.[super.typeNameOf(name)]
      const declaration = classes.get(name) ?? (own ? every.get(name) : undefined)
      if (!declaration || this.dataTypes.has(name)) return
      const hasId = isSaved && this.hasId(name, declaration)
      const type: DataType = {
        name,
        typeName: this.typeNameOf(name),
        fields: [],
        isSaved,
        hasId,
        style,
        ...(own && { from: own.from }),
        ...(own?.undeclared && { undeclared: own.undeclared })
      }
      this.dataTypes.set(name, type)
      type.fields = this.fieldsOf(declaration, type)
      for (const field of type.fields) if (field.typeName) add(field.typeName, style, false)
    }
    for (const [name, { place }] of saved) add(name, styles.get(place), true)
    // one of the app's own types with a place of its own, a page reaches only through another (`its ticket's
    // note`):  its fields by its place's names, though nothing of it is written (`reachedTypes`)
    for (const [name, declaration] of every) {
      const own = !classes.has(name) && this.profile?.data.types?.[super.typeNameOf(name)]
      const place = own ? this.reads?.savedTypeFor(name)?.place : undefined
      if (!own || !place) continue
      const type: DataType = {
        name,
        typeName: this.typeNameOf(name),
        fields: [],
        isSaved: true,
        hasId: this.hasId(name, declaration),
        style: styles.get(place),
        from: own.from
      }
      type.fields = this.fieldsOf(declaration, type)
      this.reachedTypes.set(name, type)
    }
    for (const [name, declaration] of classes) {
      const isThing =
        !declaration.superType || declaration.superType.name === "Thing" || classes.has(declaration.superType.name)
      // a view drawn as the view it's built on is that view's component, never a type of data
      const isData = !this.draws(declaration) && !this.isPage(declaration) && !this.viewBuiltOn(declaration)
      if (isThing && isData) add(name, undefined, false)
    }
    // a thing that draws, made as a value (`a new fact with label "Mass", ...`), that never changes itself:
    // a plain object, drawn by its item component;  never a view of Spell's own kinds (`a clickable two sided view`)
    for (const name of this.madeAsValues(files, classes)) {
      const declaration = classes.get(name)!
      const superType = declaration.superType?.name
      const isThing = !superType || superType === "Thing" || classes.has(superType)
      if (isThing && this.draws(declaration) && !this.isPage(declaration) && !this.changedBy(declaration).size)
        add(name, undefined, false)
    }
    // a type that draws, read from a place:  its type here, its component an item's
    // ... but a derived value that reads a place, or uses one that does:  never a function, as a hook can't be called
    // in one, so noted only where it's used (a view built on the type reads it as its own)
    for (const type of this.dataTypes.values()) {
      const getters = gettersOf((classes.get(type.name) ?? every.get(type.name))!)
      const reads = new Set(getters.filter((it) => this.readsAPlace(it.get!)).map((it) => it.property.value))
      for (let more = true; more;) {
        more = false
        for (const getter of getters) {
          if (reads.has(getter.property.value) || !usesOwn(getter.get!, reads)) continue
          reads.add(getter.property.value)
          more = true
        }
      }
      for (const getter of getters) {
        const key = `${type.name}.${getter.property.value}`
        if (reads.has(getter.property.value)) this.libReads.add(key)
        else this.libFunctions.set(key, `${this.nameOf(getter.property.value)}Of`)
      }
    }
    // the same name for two types' derived values (an incident's and a maintenance window's `component ids`):  each
    // named for its type too, `componentIdsOfStatusIncident`, so a file importing one never meets the other
    const named = new Map<string, number>()
    for (const name of this.libFunctions.values()) named.set(name, (named.get(name) ?? 0) + 1)
    for (const [key, name] of this.libFunctions) {
      if (named.get(name)! > 1) this.libFunctions.set(key, `${name}${this.typeNameOf(key.split(".")[0]!)}`)
    }
  }

  /**
   * SIDE EFFECT:  notes what the project writes (`written`):  the places it saves to or removes from, and the types it
   * reads one of by its id.
   */
  protected noteWrites(classes: Map<string, P.ASTClassDeclaration>): void {
    for (const [name, declaration] of classes) {
      this.inClass(name, () => {
        forEachNode([membersOf(declaration)], (node) => {
          if (!isCoreCall(node)) return
          const call = node as P.ASTScopedMethodInvocation
          const first = call.args?.args?.[0] as P.ASTExpression | undefined
          if (call.methodName === "savedThingWithId") {
            const typeName = first && typeNameIn(first)
            if (typeName) this.written.byId.add(typeName)
            return
          }
          if (!/^(?:saveThing|removeSaved|saveDraft)$/.test(call.methodName) || !first) return
          const inner = unwrapped(first)
          const kind = isSelf(inner)
            ? name
            : inner instanceof P.ASTNewInstanceExpression
              ? inner.type.name
              : (typeNameIn(inner) ?? this.kindOf(first))
          const place = kind && this.reads?.savedTypeFor(kind)?.place
          if (place) this.written.places.add(place)
          else this.written.unknown = true
        })
        return ""
      })
    }
  }

  /** What the project writes:  see `noteWrites()`. */
  protected readonly written = { places: new Set<string>(), byId: new Set<string>(), unknown: false }

  /**
   * Do things of saved type `name` have an id the app can use:  its type declares one, its place gives one
   * (`ReactData.givesIds()`), or the project writes to its place or reads one by its id (so its server must send one).
   * - Else a read-only list from a server that may send none (REST Countries):  no `id`, its rows keyed by position.
   */
  protected hasId(name: string, declaration: P.ASTClassDeclaration): boolean {
    if (membersOf(declaration).some((it) => it instanceof P.ASTReactiveProperty && isIdProperty(it))) return true
    const saved = this.reads?.savedTypeFor(name)
    if (!saved || !this.data || this.data.givesIds(saved)) return true
    return this.written.unknown || this.written.places.has(saved.place) || this.written.byId.has(name)
  }

  /** The types of ours made as values (`a new fact with ...`), but a page's own view, made as it starts. */
  protected madeAsValues(files: P.ASTNode[][], classes: Map<string, P.ASTClassDeclaration>): Set<string> {
    const held = new Set<P.ASTNode>()
    for (const declaration of classes.values()) {
      if (!this.isPage(declaration)) continue
      for (const member of membersOf(declaration))
        if (member instanceof P.ASTReactiveProperty && member.initializer) held.add(unwrapped(member.initializer))
    }
    const made = new Set<string>()
    forEachNode(files, (node) => {
      if (node instanceof P.ASTNewInstanceExpression && classes.has(node.type.name) && !held.has(node))
        made.add(node.type.name)
    })
    return made
  }

  /** A type's name as TypeScript has it:  the profile's own name for it (`names.types`), else Spell's. */
  override typeNameOf(name: string): string {
    const written = super.typeNameOf(name)
    const own = this.profile?.data.types?.[written]
    if (own) return own.name ?? written
    return this.profile?.names?.types?.[written] ?? written
  }

  /** The fields of data type `type`, declared by `declaration`, each as it's sent. */
  protected fieldsOf(declaration: P.ASTClassDeclaration, type: DataType): DataField[] {
    const properties = membersOf(declaration).filter(
      (member): member is P.ASTReactiveProperty => member instanceof P.ASTReactiveProperty
    )
    const named: Record<string, string> = {}
    for (const property of properties) {
      const storedAs = property.check && objectText(property.check, "storedAs")
      if (storedAs) named[this.propertyName(property.property)] = storedAs
    }
    const names = new FieldNames(named, type.style)
    // one of the app's own types has its id as its place names it (`ticket_no`), not Spell's `id`
    const saved = type.from ? this.reads?.savedTypeFor(type.name) : undefined
    const idNamed = (saved && this.data?.idNamed(saved)) ?? "id"
    const fields: DataField[] = type.hasId
      ? [{ name: "id", spellName: "id", wireName: idNamed, type: this.profile?.data.idType ?? "number" }]
      : []
    for (const property of properties) {
      // a link, or a list loaded from an address of its own:  read by its own request, not on the wire
      // (a thing no place sends holds what it links to, `its goods`, a list of products)
      if (property.loadedBy || (property.linksTo && (type.isSaved || type.style !== undefined))) continue
      const spellName = property.property.value
      const name = this.propertyName(property.property)
      if (TIMES.has(name) && /^\s*it is loaded/.test(property.match?.inputText ?? "")) continue
      // its id (`its "id" is a number`, compiled as `idField`):  the one every saved thing has, first;  a thing of the
      // page's own making (`a new queue line with id = ...`) holds it as any other field, `id`
      if (name === "id" || isIdProperty(property)) {
        if (!type.hasId && !fields.some((it) => it.name === "id"))
          fields.push({ name: "id", spellName, wireName: "id", type: this.fieldType(property, false) })
        continue
      }
      const typeName = this.fieldTypeName(property)
      fields.push({
        name,
        spellName,
        wireName: names.serverName(name),
        type: this.fieldType(property, type.isSaved || type.style !== undefined),
        ...(typeName && { typeName })
      })
    }
    return fields
  }

  /** The type a field of a data type holds, or lists, when it's one of ours:  `Address`, `Comment`. */
  protected fieldTypeName(property: P.ASTReactiveProperty): string | undefined {
    const name =
      (property.check && (objectText(property.check, "itemType") ?? objectText(property.check, "type"))) ??
      this.propertyKind(property)
    // one of a property's words (`one of open or closed`):  text, no type of ours
    return name && /^[A-Z]/.test(name) && !this.wordKinds.has(name) ? name : undefined
  }

  /**
   * A field's TypeScript type:  `string`, `number`, `boolean`, `Address`, `Comment[]`.
   * - `onTheWire`:  as its server sends it, a date as text.
   */
  protected fieldType(property: P.ASTReactiveProperty, onTheWire: boolean): string {
    const check = property.check
    const item = check && objectText(check, "itemType")
    if (item) return `${this.plainType(item, onTheWire)}[]`
    // one of its type's words (`one of open, waiting or closed`):  those words, from the list its type keeps them in
    const words = check && this.choicesOf(check)
    if (words) return words.length ? words.map((word) => JSON.stringify(word)).join(" | ") : "string"
    const type = (check && objectText(check, "type")) ?? this.propertyKind(property)
    return this.plainType(type, onTheWire)
  }

  /**
   * The words a property's check says it's one of (`{ oneOf: StatusNode.States }`), from that type's list
   * (`States`, an `ASTEnumeration`);  `undefined` when it says none, `[]` when they can't be told.
   */
  protected choicesOf(check: P.ASTObjectLiteral): string[] | undefined {
    const oneOf = propertyOf(check, "oneOf")
    const list = oneOf && unwrapped(oneOf)
    if (!(list instanceof P.ASTPropertyExpression)) return undefined
    const owner = unwrapped(list.object)
    const typeName = owner instanceof P.ASTTypeExpression ? owner.name : undefined
    const declaration = typeName ? this.everyClass.get(typeName) : undefined
    const kept = declaration
      ? membersOf(declaration).find(
          (it): it is P.ASTStaticDefinition => it instanceof P.ASTStaticDefinition && it.name === list.property.value
        )
      : undefined
    const value = kept && unwrapped(kept.value)
    return value instanceof P.ASTEnumeration && value.values.every((it) => typeof it === "string")
      ? (value.values as string[])
      : []
  }

  /** Spell's kind `kind` as a plain TypeScript type:  `text` => `string`;  a list of things;  a type's name. */
  protected plainType(kind: string | undefined, onTheWire = false): string {
    if (!kind) return "unknown"
    if (kind === "text") return "string"
    if (kind === "number" || kind === "integer") return "number"
    if (kind === "choice") return "boolean"
    if (kind === "date") return onTheWire ? "string" : "Date"
    if (kind === "list" || kind === "array") return "unknown[]"
    // one of a property's words:  the words themselves, `"open" | "closed"`
    if (this.wordKinds.has(kind)) {
      const words = this.wordChoices.get(kind)
      return words?.length ? words.map((word) => JSON.stringify(word)).join(" | ") : "string"
    }
    const item = P.itemTypeOf(kind)
    if (item) return `${this.plainType(item, onTheWire)}[]`
    return /^[A-Z]/.test(kind) ? this.typeNameOf(kind) : "unknown"
  }

  ////////////////
  // ## types.ts
  ////////////////

  /** `export type Todo = { id: number; userId: number; ... }`, as its server sends it. */
  protected typeDeclaration(type: DataType): string {
    const fields = type.fields.map((field) => {
      const optional = field.typeName && !field.type.endsWith("[]") ? "?" : ""
      return `  ${quotedKey(field.wireName)}${optional}: ${field.type}`
    })
    return `export type ${type.typeName} = {\n${fields.join("\n")}\n}`
  }

  ////////////////
  // ## lib/<type>.ts
  ////////////////

  /** Each derived value of data type `type`, a function of its thing:  `export function labelOf(product: Product) {...}`. */
  protected libFile(declaration: P.ASTClassDeclaration, type: DataType): string | undefined {
    const getters = gettersOf(declaration).filter((it) => this.libFunctions.has(`${type.name}.${it.property.value}`))
    if (!getters.length) return undefined
    const self = this.selfName(type.name)
    return this.inFrame({ kind: "lib", typeName: type.name, self, members: new Map() }, () =>
      getters.map((getter) => this.libFunction(declaration, type, getter, self)).join("\n\n")
    )
  }

  /** One derived value as its `lib/` function:  a hook for `ReactOneFile`'s source marks. */
  protected libFunction(
    declaration: P.ASTClassDeclaration,
    type: DataType,
    getter: P.ASTPropertyDefinition,
    self: string
  ): string {
    const name = this.libFunctions.get(`${type.name}.${getter.property.value}`)!
    const comment = this.commentAbove(declaration, getter)
    // a list it makes, then adds to, is changed in place (`localListChange()`)
    const outer = this.methodWritten
    this.methodWritten = getter.get!
    try {
      return comment + `export function ${name}(${self}: ${type.typeName}) ${this.functionBody(getter.get!)}`
    } finally {
      this.methodWritten = outer
    }
  }

  ////////////////
  // ## Components
  ////////////////

  /**
   * `declaration`, a type that draws, as a function component of `kind`:
   * - `page`:  `export default function Deck() {...}`, its properties state
   * - `view`:  `export function StatusPill({ status }: { status: string }) {...}`, its properties props
   * - `item`:  `export function TodoItem({ todo }: { todo: Todo }) {...}`, its thing a prop
   * - Its body in the house order:  state, data hooks, derived values, handlers, then its drawing.
   */
  protected component(declaration: P.ASTClassDeclaration, kind: FrameKind): string {
    const typeName = declaration.type.name
    const members = membersOf(declaration)
    const frame: Frame = {
      kind,
      typeName,
      members: new Map(),
      reads: new Map(),
      mutations: new Map(),
      constants: new Map(),
      locals: new Map(),
      does: [],
      shows: new Set(),
      readDerived: [],
      columns: [],
      icons: new Map(),
      drawings: new Map(),
      ...(kind === "item" && { self: this.selfName(typeName) })
    }
    const properties =
      kind === "item"
        ? []
        : members.filter(
            (it): it is P.ASTReactiveProperty =>
              it instanceof P.ASTReactiveProperty && !this.unusedOf(declaration).has(it.property.value)
          )
    const getters = kind === "item" ? [] : gettersOf(declaration)
    // what only its left-out tags use isn't written
    const unused = this.unusedOf(declaration)
    let actions = members.filter(
      (it): it is P.ASTPropertyDefinition =>
        it instanceof P.ASTPropertyDefinition &&
        !!it.method &&
        !DRAWING.test(it.property.value) &&
        !unused.has(it.property.value)
    )
    // `when creating it`, setting where its state starts:  those values its state's own, no handler
    const starts = kind === "item" ? undefined : this.startsSetBy(actions)
    if (starts) actions = actions.filter((it) => this.nameOf(it.property.value) !== "create")
    frame.starts = starts
    const drawings = members.filter(
      (it): it is P.ASTPropertyDefinition =>
        it instanceof P.ASTPropertyDefinition && !!it.method && DRAWING.test(it.property.value)
    )
    for (const drawing of drawings) frame.drawings!.set(drawing.property.value, drawing)
    frame.slots = slotsIn(drawings)
    // a view's properties are its props, but those it changes itself:  its state
    const changed = kind === "view" ? this.changedBy(declaration) : new Set<string>()
    for (const property of properties) {
      const name = this.propertyName(property.property)
      const held = kind === "page" ? this.heldView(property) : undefined
      const handed = kind === "view" ? this.fieldTypeName(property) : undefined
      const page = handed ? this.everyClass.get(handed) : undefined
      frame.members.set(
        property.property.value,
        held
          ? { kind: "view", name, held }
          : page && this.isPage(page)
            ? { kind: "prop", name, page: true }
            : kind === "page" || changed.has(property.property.value)
              ? { kind: "state", name, setter: `set${upperFirst(name)}`, ...(property.initializer && { given: true }) }
              : { kind: "prop", name }
      )
    }
    // a thing loaded by an id it's given (`its "assignee" is an agent, loaded by agent id`):  a read by that id,
    // its hook skipped while there's no id;  never a prop
    const linked = properties.filter((property) => this.linkedRead(property, frame))
    for (const property of linked) properties.splice(properties.indexOf(property), 1)
    // a draft of a thing (`its "draft" is a draft of its recipe`):  its own state, a copy of the thing to change
    const drafts = getters.filter((getter) => draftOfIn(getter.get!))
    const placeReads = getters.filter((getter) => !drafts.includes(getter) && this.readsAPlace(getter.get!))
    for (const getter of getters) {
      const name = this.nameOf(getter.property.value)
      const draftOf = draftOfIn(getter.get!)
      frame.members.set(
        getter.property.value,
        draftOf
          ? { kind: "state", name, setter: `set${upperFirst(name)}`, given: true, draftOf }
          : { kind: "derived", name }
      )
    }
    // a line Spell couldn't read, noted with its parse error:  still named where it's used
    for (const member of members)
      if (member instanceof P.ASTPropertyDefinition && member.get && !frame.members.has(member.property.value))
        frame.members.set(member.property.value, { kind: "derived", name: this.nameOf(member.property.value) })
    for (const action of actions)
      frame.members.set(action.property.value, {
        kind: "handler",
        name: `handle${upperFirst(this.nameOf(action.property.value))}`
      })
    // a page's values kept in its address (`routing`):  read from it, and set by changing it
    const site = kind === "page" && this.profile?.routing ? this.sitePageOf(typeName) : undefined
    if (site) {
      const name = this.componentName(typeName, kind, declaration)
      const rest = site.path.slice(site.route.length)
      if (rest) this.routes.set(name, rest)
      for (const property of properties) {
        const member = frame.members.get(property.property.value)!
        const said = plainWords(property.property.value)
        const param = site.params.find((it) => plainWords(it.name) === said)
        const query = site.query.find((it) => plainWords(it) === said)
        if (member.kind === "state" && (param || query))
          member.address = { kind: param ? "path" : "query", key: param?.name ?? query! }
      }
    }
    // a new thing a form fills in:  only the fields it changes are state (J19)
    for (const property of properties) {
      const member = frame.members.get(property.property.value)!
      if (member.kind === "state") this.splitDraft(declaration, property, member, frame)
    }
    // values written more than once:  named, above the component (J19)
    frame.literals = { nodes: literalsNamedIn(declaration), written: [] }
    // the site's dialogs it shows:  whether each is open, its state
    if (kind === "page" || kind === "view") frame.dialogs = this.siteDialogsShown(declaration)

    return this.inFrame(frame, () => {
      const name = this.componentName(typeName, kind, declaration)
      const inAddress = properties.filter((property) => frame.members.get(property.property.value)!.address)
      const state = [
        ...this.addressState(inAddress, frame, site),
        ...properties
          .filter((property) => frame.members.get(property.property.value)!.kind === "state")
          .filter((property) => !inAddress.includes(property))
          .map((property) => this.useState(declaration, property, frame)),
        ...drafts.map((getter) => this.draftState(declaration, getter, frame)),
        ...[...(frame.dialogs?.values() ?? [])].map(
          (dialog) => `const [${dialog.open}, ${dialog.setter}] = useState(false)`
        )
      ]
      // the reads first, so what reads them knows their names;  their hooks are written once the drawing's are known
      // a getter whose read isn't one of a hook's shapes:  a derived value, each read in it a hook of its own
      const hooked = placeReads.filter((getter) => this.readGetter(declaration, getter, frame))
      // a getter that is a read thing's own (`its "profile" is its user's profile`):  the read under it
      hooked.push(
        ...getters.filter((it) => !hooked.includes(it) && !drafts.includes(it) && this.readUnderGetter(it, frame))
      )
      const derivedGetters = orderedByUse(
        getters.filter((it) => !hooked.includes(it) && !drafts.includes(it)),
        frame
      )
      const derived = derivedGetters.map((getter) => this.derivedValue(declaration, getter, frame))
      const handlers = actions.map((action) => this.handler(declaration, action, frame))
      const drawing = this.drawing(declaration, drawings, frame)
      // a derived value the design reads but nothing written does (it fed only a style or an attribute left out, and
      // said), or one a type it's built on offers that it never reads:  not written
      // its members, those of the types it's built on with them (`builtOnWhole()`);  its own, as the design says it
      const readInSpell = readsOfOwn(declaration)
      const ownMembers = new Set<P.ASTNode>(membersOf(this.everyClass.get(declaration.type.name) ?? declaration))
      for (let dropped = true; dropped;) {
        dropped = false
        for (const [at, value] of derived.entries()) {
          // or one a type it's built on offers (`its tone`), that it doesn't read
          const getter = derivedGetters[at]!
          const named =
            readInSpell.has(getter.property.value) || !ownMembers.has(getter)
              ? /^const ([\w$]+) =/.exec(value)?.[1]
              : undefined
          const rest = [
            // what the reads are asked with, their hooks written further on
            ...[...frame.reads!.values()].map((read) => JSON.stringify(read)),
            ...frame.locals!.values(),
            ...frame.readDerived!,
            ...derived.filter((_, other) => other !== at),
            ...(frame.columns ?? []),
            ...handlers,
            drawing
          ].join("\n")
          if (named && !new RegExp(`\\b${named.replace("$", "\\$")}\\b`).test(rest)) {
            derived.splice(at, 1)
            derivedGetters.splice(at, 1)
            dropped = true
            break
          }
        }
      }
      // `try again`:  every read of the component asked again, now its reads are known
      // (the frame being written:  `inFrame()` writes in a copy of `frame`)
      const asksAgain = !!this.frame!.reloads
      const reloads = [...frame.reads!.values()]
      for (const read of reloads) read.refetch = asksAgain
      if (asksAgain && !reloads.length)
        this.noteCantWrite(
          "'reloadSaved', which reads or writes a place",
          declaration,
          "it reads no place to ask again"
        )
      const hooks = this.dataHooks(declaration, placeReads, frame)
      const reload = reloads.map((read) => `${read.shownAs ?? read.name}Refetch()`)
      // the address's setters nothing calls aren't written;  `navigate` once, first, when anything goes anywhere
      const icons = [...(frame.icons?.values() ?? [])]
      const written = [hooks, frame.locals!.values(), frame.readDerived!, derived, frame.columns ?? [], icons, handlers]
        .flatMap((it) => [...it])
        .concat(drawing)
        .join("\n")
      for (const at of [...state.keys()].reverse()) {
        const setter = /^const (set\w+) = \(next: string\) =>/.exec(state[at]!)?.[1]
        const elsewhere = [written, ...state.filter((_, other) => other !== at)].join("\n")
        if (setter && !new RegExp(`\\b${setter}\\b`).test(elsewhere)) state.splice(at, 1)
      }
      // the routes, imported for a setter that isn't written and named nowhere else:  not imported
      const routes = this.profile?.shell?.routes
      const routesModule =
        routes && new ReactExportFiles(this.profile!, this.paths?.feature ?? "").moduleFor(routes.file)
      const imports = routesModule ? this.drawingImports.get(routesModule) : undefined
      if (imports?.has(routes!.object) && !new RegExp(`\\b${routes!.object}\\.`).test([...state, written].join("\n"))) {
        imports.delete(routes!.object)
        if (!imports.size) this.drawingImports.delete(routesModule!)
      }
      if (/\bnavigate\(/.test([...state, written].join("\n"))) {
        this.imported("react-router-dom", "useNavigate")
        state.unshift("const navigate = useNavigate()")
      }
      const body = [
        state.join("\n"),
        [...hooks, ...frame.locals!.values()].join("\n"),
        [...declaredBeforeUse([...frame.readDerived!, ...derived]), ...(frame.columns ?? []), ...icons].join("\n"),
        handlers.join("\n\n"),
        drawing
      ]
        .filter(Boolean)
        .join("\n\n")
      const exported =
        kind === "page" && this.profile?.app.page.export !== "named function"
          ? "export default function"
          : "export function"
      const named = this.namedLiterals(frame)
      const constants = [named.constants.join("\n"), [...frame.constants!.values()].join("\n")]
        .filter(Boolean)
        .join("\n\n")
      const filled = named.filled(
        body.replaceAll(RELOAD_MARK, reload.length > 1 ? `Promise.all([${reload.join(", ")}])` : (reload[0] ?? ""))
      )
      this.noteFacts(name, frame, handlers)
      const code = `${exported} ${name}(${this.propsOf(properties, frame, filled, readInSpell)}) {\n${indented(filled)}\n}\n`
      return constants ? `${constants}\n\n${code}` : code
    })
  }

  /**
   * A component's name:  a page's without `Page` (`Deck`), an item's with `Item` (`TodoItem`), a view's as it is.
   * - A page named as its file is (`a "jsonplaceholder page"` in `JSONPlaceholder.spell`) takes the file's capitals,
   *   a run of them one word:  `JsonPlaceholder`.
   * - A page the profile names (`names.pages`):  the app's name for it.
   */
  componentName(typeName: string, kind: FrameKind, declaration?: P.ASTClassDeclaration): string {
    const name = this.typeNameOf(typeName)
    if (kind === "page") {
      // the app's own name for it (`names.pages`), by the page's words
      const plain = (words: string) => words.toLowerCase().replace(/[^a-z0-9]/g, "")
      const named = Object.entries(this.profile?.names?.pages ?? {}).find(([words]) => plain(words) === plain(typeName))
      if (named) return named[1]
      return pageNameLike(name.replace(/(.)Page$/, "$1"), fileNameOf(declaration))
    }
    return kind === "item" ? `${name}Item` : name
  }

  /**
   * SIDE EFFECT:  notes `property`, a thing loaded by an id the component holds (`its "assignee" is an agent, loaded
   * by agent id`), as one of its data hooks:
   * `const { data: assignee } = useGetAgentQuery(agentId, { skip: !agentId })`.
   * - `false` for any other property;  a place the profile doesn't map is noted.
   */
  protected linkedRead(property: P.ASTReactiveProperty, frame: Frame): boolean {
    const by = property.loadedBy?.value
    const typeName = property.linksTo && typeNameIn(property.linksTo as unknown as P.ASTExpression)
    if (!by || !typeName) return false
    const saved = this.savedOf(typeName)
    const id = frame.members.get(by)
    if (!saved || !id) return false
    const spellName = property.property.value
    const name = this.propertyName(property.property)
    frame.members.set(spellName, { kind: "derived", name })
    const hook = this.data?.readById(saved)
    if (hook)
      frame.reads!.set(spellName, { name, hook, args: id.name, place: saved.place, waitsOn: id.name, byId: id.name })
    else this.noteCantWrite(`the place '${saved.place}'`, property, PLACE_WHY)
    return true
  }

  /** Each tag's attributes, as each drawing of it gives them:  `propsOf()` makes a prop some leave out optional. */
  protected readonly attributesGiven = new Map<string, Array<Set<string>>>()

  /**
   * Does some drawing of view `typeName` leave its attribute for `spellName` out (`<card-grid columns="2" />`, with no
   * `widest`)?  Then its prop is optional, and is its empty value when not given, as a Spell view's is.
   */
  protected leftOutSomewhere(typeName: string, spellName: string): boolean {
    const declaration = this.classes.get(typeName)
    if (!declaration) return false
    const names = new Set([kebab(spellName), spellName, spellName.replace(/[\s_]+/g, "-")])
    return this.tagsOf(declaration).some((tag) =>
      (this.attributesGiven.get(tag) ?? []).some((given) => ![...names].some((name) => given.has(name)))
    )
  }

  /** Does some drawing of `typeName` give it its `spellName`, as an attribute? */
  protected givenSomewhere(typeName: string, spellName: string): boolean {
    const declaration = this.classes.get(typeName)
    if (!declaration) return false
    const names = new Set([kebab(spellName), spellName, spellName.replace(/[\s_]+/g, "-")])
    return this.tagsOf(declaration).some((tag) =>
      (this.attributesGiven.get(tag) ?? []).some((given) => [...names].some((name) => given.has(name)))
    )
  }

  /**
   * A component's props, destructured and typed:  `{ todo }: { todo: Todo }`;  `""` for none.
   * - `body`:  the component's body, as written;  a prop the design reads (`readInSpell`) but the body never does
   *   (it fed only a style or an attribute left out, and said) keeps its type, so what draws it still may give it,
   *   but isn't destructured.
   */
  protected propsOf(
    properties: P.ASTReactiveProperty[],
    frame: Frame,
    body?: string,
    readInSpell?: Set<string>
  ): string {
    if (frame.kind === "item") return `{ ${frame.self} }: { ${frame.self}: ${this.typeNameOf(frame.typeName)} }`
    const slots = [...(frame.slots ?? [])]
    if (frame.kind !== "view") return ""
    // a prop each, and each state that starts as it's given:  `initialCount`
    const given = properties.flatMap(
      (property): Array<{ name: string; spellName: string; type: string; optional?: boolean; empty?: string }> => {
        const member = frame.members.get(property.property.value)!
        const spellName = property.property.value
        if (member.kind === "prop") {
          const type = this.fieldType(property, false)
          // a switch (`its "compact" is yes or no`) is off when it isn't said
          if (type === "boolean") return [{ name: member.name, spellName, type, optional: true }]
          // one some drawing leaves out:  its empty value then (text "", a list none), as the view's own is
          if (this.leftOutSomewhere(frame.typeName, property.property.value)) {
            const empty = type === "string" || type === "number" || type.endsWith("[]") ? defaultFor(type) : undefined
            return [{ name: member.name, spellName, type, optional: true, ...(empty && { empty }) }]
          }
          return [{ name: member.name, spellName, type }]
        }
        if (member.kind === "state" && !property.initializer)
          return [{ name: initialName(member.name), spellName, type: this.fieldType(property, false), optional: true }]
        return []
      }
    )
    if (!given.length && !slots.length) return ""
    const read = (it: { name: string; spellName: string }) =>
      body === undefined ||
      !readInSpell?.has(it.spellName) ||
      new RegExp(`\\b${it.name.replace("$", "\\$")}\\b`).test(body)
    // one it doesn't read that nothing gives it either:  not a prop at all
    const kept = given.filter((it) => read(it) || this.givenSomewhere(frame.typeName, it.spellName))
    given.splice(0, given.length, ...kept)
    if (!given.length && !slots.length) return ""
    const names = [...given.filter(read).map((it) => (it.empty ? `${it.name} = ${it.empty}` : it.name)), ...slots]
    const types = [
      ...given.map((it) => `${it.name}${it.optional ? "?" : ""}: ${it.type}`),
      ...slots.map((slot) => `${slot}?: ReactNode`)
    ]
    // none read:  the props unnamed, their types kept for what draws it
    return names.length ? `{ ${names.join(", ")} }: { ${types.join("; ")} }` : `_props: { ${types.join("; ")} }`
  }

  /**
   * A page's values kept in its address (`OutputProfile.routing`), each read from it, its starting value when it
   * isn't there:
   * - in its path (`:picked`):  `const { picked = "" } = useParams<{ picked: string }>()`;  set by going to the page's
   *   address with the new value in it
   * - in its query (`{?tab}`):  `searchParams.get("tab") ?? "open"`;  set by writing it into the address, and taking
   *   it out when it's the starting value, in place or as a step Back undoes (`routing.query`)
   * - Each setter only when something calls it (`component()` drops the rest).
   */
  protected addressState(properties: P.ASTReactiveProperty[], frame: Frame, site: SitePage | undefined): string[] {
    if (!properties.length || !site) return []
    const routing = this.profile!.routing!
    const startOf = (property: P.ASTReactiveProperty) => {
      const started = frame.starts?.get(property.property.value) ?? property.initializer
      return started ? this.bare(started) : '""'
    }
    for (const property of properties) {
      const type = this.fieldType(property, true)
      if (type !== "string")
        this.noteCantWrite(
          `its '${property.property.value}', kept in the address`,
          property,
          "a value in the address is text:  make it text in the page"
        )
    }
    const lines: string[] = []
    const path = properties.filter((it) => frame.members.get(it.property.value)!.address!.kind === "path")
    if (path.length) {
      this.imported("react-router-dom", "useParams")
      const keyOf = (key: string) => (/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key))
      const said = path.map((property) => {
        const member = frame.members.get(property.property.value)!
        const key = member.address!.key
        return { key, member, start: startOf(property) }
      })
      lines.push(
        `const { ${said.map(({ key, member, start }) => `${key === member.name ? key : `${keyOf(key)}: ${member.name}`} = ${start}`).join(", ")} } = useParams<{ ${said.map(({ key }) => `${keyOf(key)}: string`).join("; ")} }>()`
      )
      for (const { key, member } of said) {
        const here = new Map(
          site.params.map((it) => [
            it.name,
            it.name === key ? "next" : (frame.members.get(this.memberNamed(frame, it.name) ?? "")?.name ?? "")
          ])
        )
        const address = this.addressWritten(site, (name) => here.get(name) || undefined, new Map())
        lines.push(`const ${member.setter} = (next: string) => navigate(${address})`)
      }
    }
    const query = properties.filter((it) => frame.members.get(it.property.value)!.address!.kind === "query")
    if (query.length) {
      this.imported("react-router-dom", "useSearchParams")
      lines.push("const [searchParams, setSearchParams] = useSearchParams()")
      for (const property of query) {
        const member = frame.members.get(property.property.value)!
        const key = JSON.stringify(member.address!.key)
        const start = startOf(property)
        lines.push(
          `const ${member.name} = searchParams.get(${key}) ?? ${start}`,
          [
            `const ${member.setter} = (next: string) =>`,
            `  setSearchParams(`,
            `    (current) => {`,
            `      const params = new URLSearchParams(current)`,
            `      if (next === ${start}) params.delete(${key})`,
            `      else params.set(${key}, next)`,
            `      return params`,
            `    }${routing.query === "push" ? "" : ","}`,
            ...(routing.query === "push" ? [] : [`    { replace: true }`]),
            `  )`
          ].join("\n")
        )
      }
    }
    return lines
  }

  /** The Spell name of `frame`'s member said by `words` (an address's `:picked`), when it has one. */
  protected memberNamed(frame: Frame, words: string): string | undefined {
    return [...frame.members.keys()].find((name) => plainWords(name) === plainWords(words))
  }

  /** The site's entry for the page whose type is `typeName`, or whose words are `words` (`Ticket Screen`). */
  protected sitePageOf(typeName: string, words?: string): SitePage | undefined {
    const plain = (it: string) => it.toLowerCase().replace(/[^a-z0-9]/g, "")
    return this.sitePages.find(
      (page) => page.page === typeName || (words !== undefined && plain(page.name) === plain(words))
    )
  }

  /**
   * A site page's address, as the app's router has it (`routing.addresses`):  its route (`ROUTES.work.ticket`, or its
   * fixed start as text), then its path with the values `valueOf` gives, each encoded, then the query's `settings`.
   * - An optional value with none is left out;  a needed one with none is noted.
   */
  protected addressWritten(
    site: SitePage,
    valueOf: (name: string) => string | undefined,
    settings: Map<string, string>
  ): string {
    const routing = this.profile!.routing!
    const parts: string[] = []
    if ((routing.addresses ?? "routes") === "routes") {
      const object = this.profile!.shell.routes.object
      const module = new ReactExportFiles(this.profile!, this.paths?.feature ?? "").moduleFor(
        this.profile!.shell.routes.file
      )
      if (module) this.imported(module, object)
      const declaration = this.classes.get(site.page)
      const name = this.componentName(site.page, "page", declaration)
      parts.push(`\${${object}.${routeKeyOf(this.section, name)}}`)
    } else parts.push(site.route)
    for (const segment of site.path.slice(site.route.length).split("/").filter(Boolean)) {
      const param = /^:([\w-]+)(\?)?$/.exec(segment)
      if (!param) {
        parts.push(`/${segment}`)
        continue
      }
      const value = valueOf(param[1]!)
      if (value === undefined) {
        if (!param[2])
          this.noteCantWrite(`the address of '${site.name}' with no ${param[1]}`, undefined, "the page needs it")
        continue
      }
      parts.push(`/${encodedIn(value)}`)
    }
    const query = [...settings].map(([key, value]) => `${key}=${encodedIn(value)}`)
    if (query.length) parts.push(`?${query.join("&")}`)
    if (parts.length === 1 && parts[0]!.startsWith("${")) return parts[0]!.slice(2, -1)
    const text = parts.join("")
    return text.includes("${") ? `\`${text}\`` : JSON.stringify(text)
  }

  /**
   * `the address of the Ticket Screen for its number with tab = "notes"` (`core.siteAddressOf()`), or `go to` it
   * (`core.showSitePart()`):  the page's address as the app's router has it (`addressWritten()`), or its own function
   * for it (`routing.paths`), called with its values in its address's order.
   */
  protected siteAddress(node: P.ASTScopedMethodInvocation): string {
    const [named, thing, settings] = (node.args.args ?? []) as P.ASTExpression[]
    const words = unquoted(textValue(named) ?? "")
    const site = this.sitePageOf("", words)
    if (!site) {
      this.noteCantWrite(`the address of '${words}'`, node, "the project's site lists no page of that name")
      return '""'
    }
    const given = new Map<string, string>()
    const inner = thing && unwrapped(thing)
    if (inner && !(inner instanceof P.ASTNothingLiteral) && site.params[0])
      given.set(site.params[0].name, this.bare(inner))
    const query = new Map<string, string>()
    const object = settings && unwrapped(settings)
    for (const property of object instanceof P.ASTObjectLiteral ? (object.properties ?? []) : []) {
      if (!(property instanceof P.ASTObjectLiteralProperty) || !property.value) continue
      const said = plainWords(property.property.value)
      const param = site.params.find((it) => plainWords(it.name) === said)
      const key = param?.name ?? site.query.find((it) => plainWords(it) === said) ?? property.property.value
      ;(param ? given : query).set(key, this.bare(property.value))
    }
    const helper = Object.entries(this.profile!.routing!.paths ?? {}).find(
      ([page]) => plainWords(page) === plainWords(site.name)
    )?.[1]
    if (helper) {
      this.imported(
        helper.from,
        helper.name && helper.name !== helper.use ? `${helper.name} as ${helper.use}` : helper.use
      )
      const args = site.params.map((it) => given.get(it.name) ?? "undefined")
      while (args.at(-1) === "undefined") args.pop()
      const call = `${helper.use}(${args.join(", ")})`
      if (!query.size) return call
      const search = [...query].map(([key, value]) => `${key}=${encodedIn(value)}`).join("&")
      return `\`\${${call}}?${search}\``
    }
    return this.addressWritten(site, (name) => given.get(name), query)
  }

  /**
   * The site's dialogs that `declaration` shows (`show the Uptime dialog`, `core.showSitePart()`), by name:  the
   * component showing one holds whether it's open, its state, as React has it (`siteDialogDrawn()`).
   */
  protected siteDialogsShown(declaration: P.ASTClassDeclaration): Map<string, ShownDialog> | undefined {
    if (!this.siteDialogs.length) return undefined
    const shown = new Map<string, ShownDialog>()
    forEachNode(declaration, (node) => {
      if (!isCoreCall(node) || (node as P.ASTScopedMethodInvocation).methodName !== "showSitePart") return
      const dialog = this.siteDialogOf(node as P.ASTScopedMethodInvocation)
      if (!dialog || shown.has(dialog.name)) return
      const open = `${camel(slugOf(dialog.name))}Open`
      shown.set(dialog.name, { dialog, open, setter: `set${upperFirst(open)}` })
    })
    return shown.size ? shown : undefined
  }

  /** The site's dialog `call` shows or closes (`core.showSitePart("Uptime dialog")`):  `undefined` for a page. */
  protected siteDialogOf(call: P.ASTScopedMethodInvocation): SiteDialog | undefined {
    const named = (call.args.args ?? [])[0] as P.ASTExpression | undefined
    const words = named && unquoted(textValue(named) ?? "")
    return words ? this.siteDialogs.find((it) => plainWords(it.name) === plainWords(words)) : undefined
  }

  /**
   * `show the Uptime dialog`, `close the Uptime dialog` (`core.showSitePart()`, `core.closeSitePart()`):  its state set,
   * `setUptimeDialogOpen(true)`;  `undefined` for a page, which isn't a dialog.
   * - Closed outside the component that shows it, or shown for a thing (its view handed it):  noted.
   */
  protected siteDialogCall(call: P.ASTScopedMethodInvocation): string | undefined {
    const dialog = this.siteDialogOf(call)
    if (!dialog) return undefined
    const shown = this.frame?.dialogs?.get(dialog.name)
    const thing = (call.args.args ?? [])[1] as P.ASTExpression | undefined
    if (call.methodName === "showSitePart" && thing && !(unwrapped(thing) instanceof P.ASTNothingLiteral)) {
      this.noteCantWrite(`the ${dialog.name}, shown for a thing`, call, "a dialog is shown here for nothing yet")
      return '""'
    }
    if (!shown) {
      this.noteCantWrite(
        `the ${dialog.name}, closed`,
        call,
        "the page or view showing a dialog holds whether it's open:  close it there"
      )
      return '""'
    }
    return `${shown.setter}(${call.methodName === "showSitePart"})`
  }

  /**
   * One of the site's dialogs a component shows (`siteDialogsShown()`), drawn after its drawing:  the profile's dialog
   * (`ui.modal`), its parts as its `holds` say, open while its state says, the view it draws inside.
   * - Its heading as Spell's site shows it:  none for a dialog drawing a view, whose drawing heads it;  its words for
   *   one of no view.
   * - Its close event (`events["ui-closed"]`) sets its state:  the event's own value, when it's whether it's open.
   */
  protected siteDialogDrawn(shown: ShownDialog, at: P.ASTNode): string {
    const map = this.profile?.ui.modal
    const visible = map && "component" in map ? map.props?.visible : undefined
    if (!map || !("component" in map) || !visible) {
      this.noteCantWrite(
        `the ${shown.dialog.name}`,
        at,
        "the profile names no component of the app's for a dialog that opens by a value (`ui.modal`, its `props.visible`)"
      )
      return ""
    }
    const node = new P.ASTJSXElement(at.match, { tagName: "ui-modal", children: [] })
    const source = this.partSource(node, map, [])
    const view = shown.dialog.view
    if (view) {
      const name = this.componentName(view, "view")
      this.imported(`@component:${name}`, name)
      source.drawn = { rest: [`<${name} />`] }
      if (holdsHeld(map.holds ?? [], "attribute heading"))
        this.warn(
          `<modal>${this.whereSaid}, the ${shown.dialog.name}:  it has no heading, so the part of the app's that holds one is left out, and a screen reader has nothing to call it;  give it a heading`
        )
    } else source.drawn = { attributes: new Map([["heading", jsxText(shown.dialog.name)]]) }
    const props = [`${visible}={${shown.open}}`]
    const closed = map.events?.["ui-closed"]
    if (closed)
      props.push(
        closed.parameter && closed.when === `!${closed.parameter}`
          ? `${closed.prop}={${shown.setter}}`
          : `${closed.prop}={(${closed.parameter ?? ""}) => ${closed.when ? `{ if (${closed.when}) ${shown.setter}(false) }` : `${shown.setter}(false)`}}`
      )
    props.push(...(map.with ?? []))
    return this.jsxTag(this.importedComponent(map), props, this.heldDrawn(map.holds ?? [], source, map))
  }

  /** The app's link to one of its pages (`routing.link`), imported:  React Router's `Link` by default. */
  protected linkComponent(routing: OutputRoutingProfile): string {
    return this.importedComponent(routing.link ?? { component: "Link", from: "react-router-dom" })
  }

  /** A page's property as its state:  `const [search, setSearch] = useState("")`. */
  protected useState(declaration: P.ASTClassDeclaration, property: P.ASTReactiveProperty, frame: Frame): string {
    const member = frame.members.get(property.property.value)!
    if (member.fields) {
      const comment = this.commentAbove(declaration, property)
      return (
        comment +
        [...member.fields.values()]
          .map((field) => {
            const typed = /^(?:string|number|boolean)$/.test(field.type) ? "" : `<${field.type}>`
            return `const [${field.name}, ${field.setter}] = useState${typed}(${this.draftFieldValue(member.fixed!, field.spellName, field)})`
          })
          .join("\n")
      )
    }
    const type = this.fieldType(property, true)
    const started = frame.starts?.get(property.property.value)
    const given = (started ?? property.initializer) && unwrapped(started ?? property.initializer!)
    const isNewList = given instanceof P.ASTNewInstanceExpression && given.type.name === "List"
    const initial =
      given && !isNewList
        ? this.bare(started ?? property.initializer!)
        : frame.kind === "view" && !given
          ? `${initialName(member.name)} ?? ${defaultFor(type)}`.replace(/ \?\? undefined$/, "")
          : defaultFor(type)
    // a new thing a place will save:  its id is the place's to give
    const isDraft = given instanceof P.ASTNewInstanceExpression && this.dataTypes.get(given.type.name)?.isSaved
    const typed = /^(?:string|number|boolean)$/.test(type)
      ? ""
      : isDraft
        ? `<Omit<${type}, "id">>`
        : initial === "undefined"
          ? `<${type} | undefined>`
          : `<${type}>`
    const comment = this.commentAbove(declaration, property)
    return `${comment}const [${member.name}, ${member.setter}] = useState${typed}(${initial === "undefined" ? "" : initial})`
  }

  /**
   * SIDE EFFECT:  page state `member`, a new saved thing (`"new todo" is a new todo with user id = 1`), split into a state
   * for each field its forms change (`newTitle`), when every other field stays as it started (J19):
   * - its forms' controls (`<form value={its new todo}>`, `name="title"`) say which fields change
   * - each time it's set again, `set its new todo to a new todo ...`, its other fields must be what they started as
   * - read whole (`add its new todo to ...`), it's built where it's read:  `{ userId: 1, title: newTitle, completed: false }`
   */
  protected splitDraft(
    declaration: P.ASTClassDeclaration,
    property: P.ASTReactiveProperty,
    member: Member,
    frame: Frame
  ): void {
    const started = frame.starts?.get(property.property.value) ?? property.initializer
    const made = started && unwrapped(started)
    if (!(made instanceof P.ASTNewInstanceExpression)) return
    const type = this.dataTypes.get(made.type.name)
    if (!type?.isSaved) return
    const spellName = property.property.value
    const isIt = (node: P.ASTExpression | undefined) => {
      const inner = node && unwrapped(node)
      return inner instanceof P.ASTPropertyExpression && isSelf(inner.object) && inner.property.value === spellName
    }
    // the fields its forms change
    const changed = new Set<string>()
    forEachNode(declaration, (node) => {
      if (!(node instanceof P.ASTJSXElement) || node.tagName.replace(/^ui-/, "") !== "form") return
      if (!isIt(node.attrs?.find((it) => it.name === "value")?.value)) return
      forEachNode(node.children ?? [], (inner) => {
        if (!(inner instanceof P.ASTJSXElement)) return
        const name = textValue(inner.attrs?.find((it) => it.name === "name")?.value)
        if (name) changed.add(name)
      })
    })
    // set again:  each field its forms don't change as it started;  a field set by itself is changed
    let fits = true
    forEachNode(declaration, (node) => {
      if (!(node instanceof P.ASTAssignmentStatement)) return
      const thing = unwrapped(node.thing)
      if (thing instanceof P.ASTPropertyExpression && isIt(thing.object)) changed.add(thing.property.value)
      if (!isIt(thing)) return
      const value = unwrapped(node.value)
      if (!(value instanceof P.ASTNewInstanceExpression) || value.type.name !== made.type.name) fits = false
      else
        for (const field of type.fields) {
          if (changed.has(field.spellName) || changed.has(field.name)) continue
          const before = literalOf(givenIn(made, field))
          const after = literalOf(givenIn(value, field))
          if (before !== after || before === "?") fits = false
        }
    })
    const fields = type.fields.filter((field) => changed.has(field.spellName) || changed.has(field.name))
    if (!fits || !fields.length) return
    const prefix = member.name.endsWith(type.typeName) ? member.name.slice(0, -type.typeName.length) : member.name
    member.fixed = made
    member.fields = new Map(
      fields.map((field) => {
        const name = prefix ? `${prefix}${upperFirst(field.name)}` : field.name
        return [
          field.spellName,
          { name, setter: `set${upperFirst(name)}`, spellName: field.spellName, type: field.type }
        ]
      })
    )
  }

  /** Field `spellName` of new thing `made`, as written:  given, else its empty value. */
  protected draftFieldValue(made: P.ASTNewInstanceExpression, spellName: string, field: { type: string }): string {
    const type = this.dataTypes.get(made.type.name)
    const known = type?.fields.find((it) => it.spellName === spellName)
    const given = known && givenIn(made, known)
    return given ? this.bare(given) : defaultFor(field.type)
  }

  /**
   * The values of the component written more than once, each a constant above it (J19):  `const USER_ID = 1`;
   * those written once, as they are.
   * - Each value written marked (`ASTNumericLiteral()`, `failedDrawn()`);  `filled()` takes the marks out.
   * - A number's name, the field it fills (`userId: 1` => `USER_ID`);  one only ever an id stays as it is.
   * - A read's failed words:  `FAILED_MESSAGE`.
   */
  protected namedLiterals(frame: Frame): { constants: string[]; filled: (code: string) => string } {
    const written = frame.literals?.written ?? []
    const names = new Set<string>()
    const constants: string[] = []
    const replacements = written.map((literal) => {
      const hint = literal.hints.find((it) => !/^id$/i.test(it))
      const base = literal.text !== undefined ? "FAILED_MESSAGE" : hint && constantName(hint)
      if (literal.count < 2 || !base) return undefined
      let name = base
      for (let n = 2; names.has(name); n++) name = `${base}_${n}`
      names.add(name)
      constants.push(`const ${name} = ${literal.value}`)
      return name
    })
    return {
      constants,
      filled: (code) =>
        // oxlint-disable-next-line no-control-regex -- the marks are control characters on purpose:  no code writes one
        code.replace(/(\{?)\u0001(\d+)\u0001(\}?)/g, (_all, open: string, at: string, close: string) => {
          const literal = written[Number(at)]!
          const name = replacements[Number(at)]
          if (name) return `${open}${name}${close}`
          return literal.text !== undefined && open ? jsxText(literal.text) : `${open}${literal.value}${close}`
        })
    }
  }

  /** A mark for literal `value`, written in the component:  `namedLiterals()` names or restores it. */
  protected literalMark(key: string, value: string, hint: string | undefined, text?: string): string {
    const written = this.frame?.literals?.written
    if (!written) return value
    let at = written.findIndex((it) => it.key === key)
    if (at < 0) at = written.push({ key, value, hints: [], count: 0, ...(text !== undefined && { text }) }) - 1
    const literal = written[at]!
    literal.count++
    if (hint && !literal.hints.includes(hint)) literal.hints.push(hint)
    return `\u0001${at}\u0001`
  }

  /** A number:  marked, when it fills a field or names an id (`literalsNamedIn()`), to be named if written twice. */
  ASTNumericLiteral(node: P.ASTNumericLiteral): string {
    const written = this.ASTLiteral(node)
    const hint = this.frame?.literals?.nodes.get(node)
    return hint === undefined ? String(written) : this.literalMark(`n:${written}`, String(written), hint)
  }

  /**
   * A draft of a thing as its state, a copy to change until it's saved:  `const [draft, setDraft] = useState(() => ({ ...recipe }))`.
   * - saving it (`save its draft`) writes the thing (`dataCall()`);  discarding it starts the copy again
   */
  protected draftState(declaration: P.ASTClassDeclaration, getter: P.ASTPropertyDefinition, frame: Frame): string {
    const member = frame.members.get(getter.property.value)!
    const kind = this.kindOf(member.draftOf!)
    const typed = kind && /^[A-Z]/.test(kind) ? `<${this.typeNameOf(kind)}>` : ""
    return `${this.commentAbove(declaration, getter)}const [${member.name}, ${member.setter}] = useState${typed}(() => (${this.draftCopy(member)}))`
  }

  /** What a draft starts as:  a copy of its thing, `{ ...recipe }`. */
  protected draftCopy(member: Member): string {
    return `{ ...${this.bare(member.draftOf!)} }`
  }

  /** A derived value:  `const label = first?.name || "-"`;  one that walks a list in `useMemo()`. */
  protected derivedValue(declaration: P.ASTClassDeclaration, getter: P.ASTPropertyDefinition, frame: Frame): string {
    const name = frame.members.get(getter.property.value)!.name
    const method = getter.get!
    const comment = this.commentAbove(declaration, getter)
    const outer = { readsUsed: this.readsUsed, methodWritten: this.methodWritten }
    const reads = (this.readsUsed = new Set())
    this.methodWritten = method
    let value: { expression?: string; block: string }
    try {
      value = this.inBlock(() => this.valueWritten(method))
    } finally {
      this.readsUsed = outer.readsUsed
      this.methodWritten = outer.methodWritten
    }
    if (!this.remembersGetter(getter) && !reads.size) {
      return `${comment}const ${name} = ${value.expression ?? `(() => ${value.block})()`}`
    }
    const deps = [...reads, ...this.depsOf(method, frame)]
    return `${comment}const ${name} = useMemo(() => ${value.expression ?? value.block}, [${deps.join(", ")}])`
  }

  /** An action as a handler:  `function handleClear() { setSearch("") }`. */
  protected handler(declaration: P.ASTClassDeclaration, action: P.ASTPropertyDefinition, frame: Frame): string {
    const name = frame.members.get(action.property.value)!.name
    const method = action.method!
    const async = method.isAsync ? "async " : ""
    const outer = { awaiting: this.awaiting, handlerMethod: this.handlerMethod, methodWritten: this.methodWritten }
    this.awaiting = method.isAsync
    this.handlerMethod = this.methodWritten = method
    try {
      return `${this.commentAbove(declaration, action)}${async}function ${name}${this.params(method)} ${this.functionBody(method)}`
    } finally {
      this.awaiting = outer.awaiting
      this.handlerMethod = outer.handlerMethod
      this.methodWritten = outer.methodWritten
    }
  }

  ////////////////
  // ## Drawing
  ////////////////

  /**
   * The `return` of the JSX a component draws, from its `draw` method:
   * `return (<div className="flex flex-col gap-2">...</div>)`.
   * - Its other drawing methods (`to draw its checklist`) are drawn where it calls them, inline.
   * - `return null` when it draws nothing (a page with no `to draw it`).
   * - `if` ... `return` first, drawing nothing or something else:  returned early, before it
   *   (`if (time === undefined) return null`;  `stepsDrawn()`)
   */
  protected drawing(declaration: P.ASTClassDeclaration, drawings: P.ASTPropertyDefinition[], frame: Frame): string {
    const draw = drawings.find((it) => it.property.value === "draw")
    if (!draw) return "return null"
    this.drawingAt = { conditions: [], loops: new Map(), named: new Map() }
    this.onItsOwnLine = true
    const root = frame.kind === "page" ? returnedBy(draw.method!) : undefined
    this.pageRoot = root ? unwrapped(root) : undefined
    const outer = this.earlyReturns
    const early: string[] = []
    this.earlyReturns = early
    let drawn: string
    try {
      drawn = this.methodDrawn(draw.method!, declaration)
    } finally {
      this.earlyReturns = outer
    }
    // a thing's several elements, with no stack around them:  one block of its own (J16)
    if (frame.kind === "item" && drawn.startsWith("<>") && drawn.endsWith("</>")) {
      const layout = this.profile!.layout
      const classes = layout.article ?? `flex flex-col ${layout.spacing.sm ?? ""}`.trim()
      drawn = `<article${classProp(classes)}>${drawn.slice(2, -3)}</article>`
    }
    // the site's dialogs it shows, after what it draws
    const dialogs = [...(frame.dialogs?.values() ?? [])].map((it) => this.siteDialogDrawn(it, draw)).filter(Boolean)
    if (dialogs.length) drawn = withLast(drawn, dialogs)
    return [...early, `return ${returnedJSX(drawn)}`].join("\n\n")
  }

  /**
   * The early returns of the component being drawn, while its `draw` method is (`drawing()`):  `if (...) return null`;
   * `undefined` drawing anything else, a drawing method drawn inline, whose `if`s are `?:`s.
   */
  protected earlyReturns: string[] | undefined

  /** The outermost element of the page being drawn, when its drawing is one element:  see `OutputLayoutProfile.page`. */
  protected pageRoot: P.ASTNode | undefined

  /**
   * What drawing method `method` draws, as JSX:  its one `return`, or its steps (`stepsDrawn()`);
   * `null`, and noted, for any other shape.
   */
  protected methodDrawn(method: P.ASTMethodDefinition, declaration?: P.ASTClassDeclaration): string {
    const value = returnedBy(method)
    if (value) return this.drawn(value)
    const body = method.body as P.ASTNode & { statements?: P.ASTNode[] }
    // the component's own drawing:  its first `if`s that return may return early
    const early = this.earlyReturns
    this.earlyReturns = undefined
    const steps = this.stepsDrawn(Array.isArray(body.statements) ? body.statements : [body], early)
    if (steps !== undefined) return steps
    this.noteCantWrite(
      `the drawing of '${declaration?.type.name ?? this.frame?.typeName}', which has steps before what it draws`,
      method
    )
    return "null"
  }

  /**
   * A drawing's steps, each drawing something or choosing what to:  `undefined` for any other step.
   * - `if its showing` ... `otherwise` ...:  a `?:`, each branch its own steps;  no `otherwise`, `null`
   * - an `if` whose branches all draw, with steps after it:  those steps are its `otherwise`, as a `return` leaves
   *   - `early`, the component's own drawing's:  an `if` alone before anything is drawn, returned early, added to it,
   *     `if (time === undefined) return null`
   * - a `return` with nothing:  nothing drawn, `null`
   * - one thing drawn:  it;  several:  a fragment of them
   */
  protected stepsDrawn(statements: P.ASTNode[], early?: string[]): string | undefined {
    const lines = drawnSteps(statements)
    const parts: string[] = []
    for (let at = 0; at < lines.length; at++) {
      const line = lines[at]!
      const after = lines[at + 1]
      const returns = line instanceof P.ASTIfStatement ? drawnSteps(line.statements?.statements ?? []) : []
      if (
        early &&
        !parts.length &&
        returns.at(-1) instanceof P.ASTReturnStatement &&
        after &&
        !(after instanceof P.ASTElseIfStatement) &&
        !(after instanceof P.ASTElseStatement)
      ) {
        const drawn = this.stepsDrawn(returns)
        if (drawn === undefined) return undefined
        early.push(`if (${this.bare(unwrapped((line as P.ASTIfStatement).condition))}) return ${returnedJSX(drawn)}`)
        continue
      }
      if (line instanceof P.ASTReturnStatement && !line.value) {
        if (!parts.length) parts.push("null")
        break
      }
      if (line instanceof P.ASTIfStatement) {
        const branches: Array<[string, string]> = []
        let last: string | undefined
        let next = at
        for (; next < lines.length; next++) {
          const branch = lines[next]!
          if (next > at && !(branch instanceof P.ASTElseIfStatement) && !(branch instanceof P.ASTElseStatement)) break
          const drawn = this.stepsDrawn((branch as P.ASTIfStatement).statements?.statements ?? [])
          if (drawn === undefined) return undefined
          if (branch instanceof P.ASTElseStatement) {
            last = drawn
            next++
            break
          }
          const condition = unwrapped((branch as P.ASTIfStatement).condition)
          branches.push([this.bare(condition), drawn])
        }
        if (last === undefined && next < lines.length) {
          last = this.stepsDrawn(lines.slice(next))
          if (last === undefined) return undefined
          next = lines.length
        }
        parts.push(ternaryChain(branches, last ?? "null"))
        at = next - 1
        continue
      }
      const value =
        line instanceof P.ASTReturnStatement ? line.value : line instanceof P.ASTExpression ? line : undefined
      if (!value) return undefined
      parts.push(this.drawn(value))
    }
    if (!parts.length) return undefined
    return parts.length === 1
      ? parts[0]
      : wrapped(
          "<>",
          parts.map((it) => (it.startsWith("<") ? it : `{${it}}`)),
          "</>"
        )
  }

  /**
   * `node`, something a drawing draws, as a JSX expression:  an element, a fragment, a `?:` chain, a `.map()`, a value.
   * - an element, a fragment:  `element()`, `fragment()`
   * - `<if>` (`core.drawIf()`):  `a ? <A /> : <B />`, or `a && <A />`
   * - `<for>` (`core.drawEach()`), `draw each` (`core.drawItems()`):  a `.map()`, each with its `key`
   * - a read drawn with its waiting and failing (`core.drawRead()`):  `readDrawn()`
   * - `draw the checklist of it`, its own drawing method:  that method's drawing, here
   * - anything else:  a value, as an expression
   */
  protected drawn(node: P.ASTExpression): string {
    const inner = unwrapped(node)
    if (inner instanceof P.ASTJSXFragment) return this.fragment(inner.children ?? [])
    if (inner instanceof P.ASTJSXElement) return this.element(inner)
    if (inner instanceof P.ASTArrayLiteral) return this.fragment((inner.items ?? []) as P.ASTExpression[])
    if (inner instanceof P.ASTJSXExpression) return inner.output ? this.drawn(inner.output) : "null"
    if (inner instanceof P.ASTJSXLiveValue) return this.drawn(inner.expression)
    // `if its picked is ""` ... a step of a drawing, as a value:  a `?:`, each branch drawn
    if (inner instanceof P.ASTTernaryExpression) {
      const otherwise = unwrapped(inner.falseValue)
      const isNothing =
        otherwise instanceof P.ASTNothingLiteral ||
        (otherwise instanceof P.ASTVariableExpression && otherwise.name === "undefined")
      const test = this.bare(inner.condition)
      if (isNothing)
        return `${/\s(?:\?|\|\||\?\?)\s/.test(topLevelOf(test)) ? `(${test})` : test} && ${this.drawn(inner.trueValue)}`
      return ternaryChain([[test, this.drawn(inner.trueValue)]], this.drawn(inner.falseValue))
    }
    if (isCoreCall(inner)) {
      const call = inner as P.ASTScopedMethodInvocation
      const args = (call.args.args ?? []) as P.ASTExpression[]
      if (call.methodName === "drawIf" && this.isLeftOut(call)) {
        this.sayLeftOut(call)
        return ""
      }
      if (call.methodName === "drawIf") return this.ifDrawn(args)
      if (call.methodName === "drawEach") return this.eachDrawn(args[0]!, args[1]!)
      if (call.methodName === "drawItems") return this.itemsDrawn(args[0]!)
      if (call.methodName === "drawThing") return this.thingDrawn(args[0]!)
      if (call.methodName === "drawRead") return this.readDrawn(call, args)
    }
    if (inner instanceof P.ASTScopedMethodInvocation && isSelf(inner.thing)) {
      const drawing = this.frame?.drawings?.get(inner.methodName)
      if (drawing) return this.methodDrawn(drawing.method!)
    }
    return this.bare(inner)
  }

  /** `node`, one child of an element or a fragment:  JSX as it is, a value in braces, text as text;  `""` for nothing. */
  protected childDrawn(node: P.ASTExpression): string {
    if (node instanceof P.ASTJSXEndTag) return ""
    if (node instanceof P.ASTJSXText) return jsxText(node.value)
    const text = textValue(node instanceof P.ASTJSXExpression ? node.output : node)
    if (text !== undefined && !/[{}<>"\\]/.test(text)) return jsxText(text)
    const drawn = this.drawn(node)
    // something left out, with a warning:  nothing
    if (!drawn) return ""
    return drawn.startsWith("<") ? drawn : `{${drawn}}`
  }

  /** `children` as an element's children, one a line;  short text and values inline. */
  protected childrenDrawn(children: P.ASTExpression[]): string[] {
    const outer = this.onItsOwnLine
    // text beside them:  they're part of a line of text
    if (children.some((child) => child instanceof P.ASTJSXText && child.value.trim())) this.onItsOwnLine = false
    try {
      const moved = this.beforesIn(children)
      return children
        .filter((child) => !moved.has(child))
        .map((child) => this.childDrawn(child))
        .filter(Boolean)
    } finally {
      this.onItsOwnLine = outer
    }
  }

  /**
   * SIDE EFFECT:  the elements among `children` that a widget right after them holds (`"before"`, a popup's button),
   * each noted as that widget's (`befores`):  they're drawn there, not here.
   */
  protected beforesIn(children: P.ASTExpression[]): Set<P.ASTExpression> {
    const moved = new Set<P.ASTExpression>()
    children.forEach((child, at) => {
      if (!(child instanceof P.ASTJSXElement) || child instanceof P.ASTJSXFragment) return
      const tag = this.tagOf(child)
      if (this.viewTags.has(tag) || this.leftOutWhy(tag, child) !== undefined) return
      const map = this.appsViewFor(tag) ?? this.uiMapFor(child)
      if (!map || !("component" in map) || !holdsBefore(map.holds ?? [])) return
      for (let back = at - 1; back >= 0; back--) {
        const before = children[back]
        if (before instanceof P.ASTJSXEndTag || (before instanceof P.ASTJSXText && !before.value.trim())) continue
        if (before instanceof P.ASTJSXElement && !(before instanceof P.ASTJSXFragment) && !moved.has(before)) {
          moved.add(before)
          this.befores.set(child, before)
        }
        break
      }
    })
    return moved
  }

  /** `children` in a fragment, `<>...</>`:  the one child alone, when it's JSX. */
  protected fragment(children: P.ASTExpression[]): string {
    const drawn = this.childrenDrawn(children)
    if (drawn.length === 1 && drawn[0]!.startsWith("<")) return drawn[0]!
    if (drawn.length === 1 && /^\{.*\}$/s.test(drawn[0]!)) return drawn[0]!.slice(1, -1)
    return wrapped("<>", drawn, "</>")
  }

  ////////////////
  // ## Elements
  ////////////////

  /**
   * An element, as the app draws it, in this order:
   * - `<children name="...">`, a view's slot:  its prop
   * - `<form value={...}>`:  a form whose controls each show and change a field of that value
   * - layout (`stack`, `text`, `header`, `link`):  plain elements with the profile's classes
   * - a view of ours:  its component
   * - one the profile names:  the app's component, or Spell UI's element through its wrapper
   * - one of Spell UI's elements:  through its wrapper
   *   - with no Spell UI in the app (`noSpellUi`), neither of those wrappers:  noted, the export stops naming it
   * - plain HTML:  as it is
   * - anything else:  noted, the export stops naming it
   * - Its waiting and failing (`<failed>` inside it):  `withLooking()`.
   */
  protected element(node: P.ASTJSXElement): string {
    const touched = this.readsTouched
    this.readsTouched = new Set()
    const onItsOwnLine = (this.elementOnItsOwnLine = this.onItsOwnLine)
    const word = this.tagOf(node).replace(/^ui-/, "")
    this.onItsOwnLine = BLOCK_TAGS.has(word) || (word === "form" && onItsOwnLine)
    try {
      const drawn = this.elementItself(node)
      const reads = this.readsTouched
      return node.looking ? this.withLooking(node, drawn, reads) : drawn
    } finally {
      for (const read of this.readsTouched) touched?.add(read)
      this.readsTouched = touched
      this.onItsOwnLine = onItsOwnLine
    }
  }

  /** The reads drawn inside the element being written:  for its `<failed>`, `withLooking()`. */
  protected readsTouched: Set<ReadHook> | undefined

  /**
   * Is what's drawn here on a line of its own:  a drawing's step, a stack's child, not inside a line of text, a heading
   * or a control?  `element()` sets it for each element's children.
   */
  protected onItsOwnLine = true

  /** `onItsOwnLine`, for the element being written itself:  `<text>` there is a `<p>` (J16). */
  protected elementOnItsOwnLine = true

  /** `element()`, without its waiting and failing. */
  protected elementItself(node: P.ASTJSXElement): string {
    const tag = this.tagOf(node)
    if (node.action) {
      const drawn = this.actionDrawn(node, node.action)
      if (drawn) return drawn
    }
    // Spell's own undo and redo:  the app has none to call, so their buttons are left out
    if (node.action && SPELLS_OWN_ACTIONS.has(this.nameOf(node.action, "method"))) {
      this.warnings.push(
        `<action "${node.action}">, a button for Spell's own ${this.nameOf(node.action, "method")}, is left out:  the app has none`
      )
      return ""
    }
    if (node.action || node.contextMenu) {
      this.noteCantWrite(node.action ? "an action's button" : "a right-click menu", node, NO_REACT_WHY)
      return "null"
    }
    const word = tag.replace(/^ui-/, "")
    const leftOut = this.leftOutWhy(tag, node)
    if (leftOut !== undefined) {
      this.sayLeftOut(node)
      return ""
    }
    // a style of its own:  the app's class for each of its declarations the profile names (`layout.styles`), on a
    // layout tag;  the rest left out, and said (never silently)
    const style = (node.attrs ?? []).find((it) => it.name === "style" && !it.error)
    let styled: string[] = []
    const iconTag = this.isIconTag(node, word)
    if (style && !/^cursor:var\(--ui-control-cursor/.test(textValue(style.value) ?? "")) {
      const value = textValue(style.value)
      const { classes, left } =
        value === undefined
          ? { classes: [], left: ["{...}"] }
          : this.styleClasses(value, LAYOUT_TAGS.has(word) || iconTag)
      styled = classes
      if (left.length) {
        const said = value === undefined ? "{...}" : `"${left.join("; ")}"`
        this.warn(`<${word} style=${said}>${this.whereSaid}:  a style of its own is left out`)
      }
    }
    const eachPart = this.eachParts?.get(word)
    if (eachPart) return this.eachPartDrawn(node, eachPart.part, eachPart.from)
    if (word === "slot") return this.slotDrawn(node)
    if (word === "form") return this.formDrawn(node)
    if (LAYOUT_TAGS.has(word)) return this.layoutDrawn(node, word, styled)
    if (iconTag) return this.iconTagDrawn(node, styled)
    const view = this.viewTags.get(tag)
    if (view) return this.viewDrawn(node, view)
    let mapped = this.appsViewFor(tag) ?? this.uiMapFor(node)
    // a table written out row by row, not a read shown as one:  its own entry (`ComponentMap.rows`)
    if (mapped && "component" in mapped && mapped.table && word === "table" && this.writtenRowByRow(node)) {
      if (!mapped.rows) {
        this.noteCantWrite(
          `the table written out row by row${this.whereSaid}`,
          node,
          `the profile's table (\`ui.table\`, ${mapped.component}) draws a read shown as a table:  name the app's component for one written row by row (\`rows\`)`
        )
        return "null"
      }
      mapped = mapped.rows
    }
    if (mapped && "component" in mapped)
      return mapped.panes
        ? this.panesDrawn(node, mapped, mapped.panes)
        : mapped.holds
          ? this.partsDrawn(node, mapped)
          : this.componentDrawn(node, mapped)
    const isSpellUis = !!mapped || !!this.elements?.element(tag) || (!this.elements && tag.startsWith("ui-"))
    if (isSpellUis && this.noSpellUi) {
      const { kind, typeName } = this.frame ?? {}
      this.noteCantWrite(
        `the tag <${node.tagName}>${typeName ? `, in ${kind === "page" ? "page" : "view"} '${typeName}'` : ""}`,
        node,
        "the profile names no component of the app's for it (`ui`), and the app ships no Spell UI (`spellUi: false`)"
      )
      return "null"
    }
    if (mapped) return this.wrapperDrawn(node, mapped)
    if (isSpellUis) return this.wrapperDrawn(node, { element: `ui-${tag.replace(/^ui-/, "")}` })
    if (HTML_TAGS.has(tag)) return this.htmlDrawn(node)
    this.noteCantWrite(
      `the tag <${node.tagName}>`,
      node,
      "the profile names no component for it, and it isn't one of Spell UI's elements"
    )
    return "null"
  }

  /**
   * `<action "take the tour" appearance="tertiary"/>`, a button for one of the component's own actions:
   * the app's button, its words the action's (`Take the tour`) or its `title`, a click its handler.
   * - `icon-only`:  its words its `aria-label`.
   * - `undefined` when the action isn't the component's own:  noted by the caller.
   */
  protected actionDrawn(node: P.ASTJSXElement, action: string): string | undefined {
    const said = (name: string) =>
      name
        .replace(/[_\s]+/g, " ")
        .trim()
        .toLowerCase()
    const member = [...(this.frame?.members ?? [])].find(
      ([name, it]) => it.kind === "handler" && said(name) === said(action)
    )?.[1]
    if (!member) return undefined
    const attributes = this.attributesOf(node)
    const title = textValue(attributes.find((it) => it.name === "title")?.value)
    const words = title ?? upperFirst(said(action))
    const iconOnly = attributes.some((it) => it.name === "icon-only")
    const extra = {
      props: [`onClick={${member.name}}`, ...(iconOnly ? [`aria-label="${words}"`] : [])],
      children: iconOnly ? [] : [jsxText(words)]
    }
    const map = this.uiMapOf("button")
    if (map && "component" in map) return this.componentDrawn(node, map, extra)
    return this.jsxTag("button", ['type="button"', ...extra.props], extra.children)
  }

  /** Is `<table>` `node` written out row by row (a `<row>` in it), not a read shown as a table? */
  protected writtenRowByRow(node: P.ASTJSXElement): boolean {
    let found = false
    forEachNode(node.children ?? [], (inner) => {
      if (inner instanceof P.ASTJSXElement && this.tagOf(inner).replace(/^ui-/, "") === "row") found = true
    })
    return found
  }

  /** Does the profile say the app ships no Spell UI (`OutputProfile.spellUi`, `false`)?  Then no wrapper is written. */
  protected get noSpellUi(): boolean {
    return this.profile?.spellUi === false
  }

  /**
   * SIDE EFFECT:  with no Spell UI in the app, notes each entry of the profile's `ui` asking for a wrapper
   * (`ElementMap`) as something it can't write, once, wherever the tag is drawn or not:  the profile's to fix.
   */
  protected noteWrappersAskedFor(): void {
    if (!this.noSpellUi) return
    for (const [tag, map] of Object.entries(this.profile?.ui ?? {})) {
      if ("component" in map) continue
      this.noteCantWrite(
        `the profile's ui.${tag}, Spell UI's <${map.element}> through a wrapper`,
        undefined,
        "the profile says the app ships no Spell UI (`spellUi: false`):  name the app's component for it, or take it out"
      )
    }
  }

  /** The profile's entry for element `node`:  under a key naming one of its attributes first, else its tag's. */
  protected uiMapFor(node: P.ASTJSXElement): ComponentMap | ElementMap | undefined {
    return this.attributeKeyed(this.profile?.ui ?? {}, node) ?? this.uiMapOf(this.tagOf(node))
  }

  /** The profile's entry for Spell UI tag `tag`, as written (`button`) or in full (`ui-button`). */
  protected uiMapOf(tag: string): ComponentMap | ElementMap | undefined {
    const ui = this.profile?.ui ?? {}
    return ui[tag] ?? ui[`ui-${tag}`] ?? ui[tag.replace(/^ui-/, "")]
  }

  /** `<children name="actions"/>`, in a view's drawing:  its prop, `actions`;  `children` for the default one. */
  protected slotDrawn(node: P.ASTJSXElement): string {
    return slotNameOf(node)
  }

  /**
   * `<form value={...}>`:  its controls, each showing and changing a field of the value (`boundControl()`).
   * - On a page:  a `<form>` that never sends itself (`event.preventDefault()`).
   * - On an item, editing its own thing:  its controls alone, each change written at once.
   */
  protected formDrawn(node: P.ASTJSXElement): string {
    const value = this.attributesOf(node).find((it) => it.name === "value")?.value
    const outer = this.drawingAt.form
    this.drawingAt.form = value
    try {
      const children = this.childrenDrawn(node.children ?? [])
      if (value && isSelf(value) && this.frame?.self)
        return children.length === 1 && children[0]!.startsWith("<")
          ? children[0]!
          : wrapped("<>", children, "</>", true)
      const open = `<form onSubmit={(event) => event.preventDefault()}>`
      return wrapped(open, children, "</form>")
    } finally {
      this.drawingAt.form = outer
    }
  }

  /**
   * Layout words as plain elements with the profile's classes (decision 5:  never a component):
   * - `<stack spacing="sm" direction="horizontal" align="center" justify="between" wrap>`:  a flex `<div>`;
   *   a `<section>` when it starts with a header below the page's title (an `h2`, `h3` ...)
   * - `<text color="grey" size="small" bold>`:  a `<p>` alone on its line (`onItsOwnLine`) or with `paragraph`,
   *   else a `<span>`;  with the classes the profile's `textAlso` adds when it says no colour
   * - `<header size="large">`:  the profile's heading tag and classes
   * - `<link link="...">`:  an `<a>`, opening another site in a new tab
   * - A word the profile has no class for:  noted, the export stops naming it.
   */
  protected layoutDrawn(node: P.ASTJSXElement, tag: string, styled: string[] = []): string {
    const layout = this.profile!.layout
    const attributes = this.attributesOf(node)
    const said = (name: string) => textValue(attributes.find((it) => it.name === name)?.value)
    const has = (name: string) => attributes.some((it) => it.name === name)
    const classes: string[] = []
    const classFor = (map: Record<string, string>, word: string | undefined, what: string) => {
      if (word === undefined) return
      const found = map[word]
      if (found) classes.push(found)
      else this.warnings.push(`<${tag} ${what}="${word}">:  the profile's layout has no class for it, so it's left out`)
    }
    let element = "div"
    const used = new Set<string>()
    // a page's outermost stack:  the app's own page element and classes, and its page header
    const page = tag === "stack" && node === this.pageRoot ? layout.page : undefined
    let children = (node.children ?? []) as P.ASTExpression[]
    const led: string[] = []
    if (tag === "stack" && node === this.pageRoot) {
      const headed = this.pageHeaderDrawn(children)
      if (headed) {
        led.push(headed.drawn)
        children = headed.rest
      }
    }
    if (page) {
      element = page.tag ?? "div"
      classes.push(page.className)
      classFor(layout.spacing, said("spacing"), "spacing")
      for (const name of ["direction", "wrap", "align", "justify", "spacing"]) used.add(name)
    } else if (tag === "stack") {
      if (said("direction") !== "horizontal" && this.startsWithAHeader(node)) element = "section"
      classes.push(said("direction") === "horizontal" ? "flex" : "flex flex-col")
      if (has("wrap")) classes.push("flex-wrap")
      const align = said("align")
      if (align) classes.push(`items-${align}`)
      const justify = said("justify")
      if (justify) classes.push(`justify-${justify}`)
      classFor(layout.spacing, said("spacing"), "spacing")
      for (const name of ["direction", "wrap", "align", "justify", "spacing"]) used.add(name)
    } else if (tag === "text") {
      element = has("paragraph") || this.elementOnItsOwnLine ? "p" : "span"
      classFor(layout.text, said("size"), "size")
      classFor(layout.text, said("color"), "color")
      const styles = ["bold", "italic", "all-caps", "placeholder"].filter(has)
      for (const word of styles) classFor(layout.text, word, "style")
      classFor(layout.text, said("font"), "font")
      classFor(layout.text, said("wrap"), "wrap")
      // the app's habit for a word, when the text says no colour of its own:  small print is grey
      if (!has("color"))
        for (const word of [said("size"), ...styles]) {
          const also = word === undefined ? undefined : layout.textAlso?.[word]
          if (also) classes.push(also)
        }
      for (const name of ["paragraph", "size", "color", "bold", "italic", "all-caps", "placeholder", "font", "wrap"])
        used.add(name)
    } else if (tag === "header") {
      const size = said("size") ?? HEADER_LEVELS[said("level") ?? ""] ?? "medium"
      const header = layout.headers[size]
      if (header) {
        element = header.tag
        classes.push(header.className)
      } else this.warnings.push(`<header size="${size}">:  the profile's layout has no heading for it, so it's a <div>`)
      used.add("size")
      used.add("level")
    } else if (tag === "container") {
      // a centred column of the page's width:  its own words (`text`, `width`) are Spell UI's, left out
      if (layout.container) classes.push(layout.container)
      for (const { name } of attributes) if (name !== "class") used.add(name)
    } else if (tag === "link") {
      element = "a"
      if (layout.link) classes.push(layout.link)
      used.add("link")
    }
    // a link whose click isn't written (it only fed what's left out), and that goes nowhere else:  its words alone
    if (tag === "link" && !has("link") && (node.attrs ?? []).length > 0) {
      const clicks = (node.attrs ?? []).filter((it) => /^on[A-Z]/.test(it.name))
      if (clicks.length && !attributes.some((it) => /^on[A-Z]/.test(it.name))) {
        const { kind, typeName } = this.frame ?? {}
        const said = `a <link>${typeName ? ` in ${kind === "page" ? "page" : "view"} '${typeName}'` : ""} is drawn as its words alone:  its click only opens what's left out`
        if (!this.warnings.includes(said)) this.warnings.push(said)
        return this.fragment((node.children ?? []) as P.ASTExpression[])
      }
    }
    const props: string[] = []
    if (tag === "link") {
      const link = attributes.find((it) => it.name === "link")
      const href = link?.value ? this.attributeValue(link.value) : '""'
      // one of the app's own pages, through its router (`routing`):  its link component
      const routing = this.profile?.routing
      if (routing && link?.value && isOwnAddress(link.value)) {
        element = this.linkComponent(routing)
        props.push(`to=${href}`)
      } else {
        props.push(`href=${href}`)
        if (/^"https?:/.test(href)) props.push(`target="_blank"`, `rel="noopener noreferrer"`)
      }
    }
    if (page) props.push(...(page.props ?? []))
    props.push(...this.htmlProps(attributes.filter((it) => !used.has(it.name))))
    const all = [...classes, ...styled.filter((it) => !classes.includes(it))]
    return this.jsxTag(element, [...withClasses(props, all)], [...led, ...this.childrenDrawn(children)])
  }

  /**
   * Style `style`'s declarations as the app's classes (`OutputLayoutProfile.styles`):  `min-width: 0` => `min-w-0`;
   * `left`, those it names none for, as written.  `drawn`:  is the tag one the export draws with classes of its own
   * (a layout tag)?  Else every declaration is left.
   */
  protected styleClasses(style: string, drawn: boolean): { classes: string[]; left: string[] } {
    const styles = new Map(Object.entries(this.profile?.layout.styles ?? {}).map(([it, to]) => [declared(it), to]))
    const classes: string[] = []
    const left: string[] = []
    for (const declaration of style.split(";").map(declared).filter(Boolean)) {
      const to = drawn ? styles.get(declaration) : undefined
      if (to) classes.push(to)
      else left.push(declaration)
    }
    return { classes, left }
  }

  /**
   * The app's page header (`OutputLayoutProfile.pageHeader`) for a page's title:  the header that starts `children`,
   * a page's outermost stack's, with the text right after it as its description;  `undefined` when the profile names
   * none, or the stack doesn't start with the page's title (the profile's `h1`).
   * - `rest`:  the children still to draw.
   */
  protected pageHeaderDrawn(children: P.ASTExpression[]): { drawn: string; rest: P.ASTExpression[] } | undefined {
    const map = this.profile!.layout.pageHeader
    if (!map) return undefined
    const drawn = children.filter(
      (child) => !(child instanceof P.ASTJSXEndTag) && !(child instanceof P.ASTJSXText && !child.value.trim())
    )
    const wordOf = (child: P.ASTExpression | undefined) =>
      child instanceof P.ASTJSXElement && !(child instanceof P.ASTJSXFragment)
        ? this.tagOf(child).replace(/^ui-/, "")
        : undefined
    const [first, second] = drawn
    if (wordOf(first) !== "header") return undefined
    const header = first as P.ASTJSXElement
    const said = (name: string) => textValue(this.attributesOf(header).find((it) => it.name === name)?.value)
    const size = said("size") ?? HEADER_LEVELS[said("level") ?? ""] ?? "medium"
    if (this.profile!.layout.headers[size]?.tag !== "h1") return undefined
    const name = this.importedComponent({
      component: map.component,
      from: map.from,
      ...(map.name && { name: map.name })
    })
    const props = [`${map.props.title}=${this.textProp((header.children ?? []) as P.ASTExpression[])}`]
    const taken = new Set<P.ASTExpression>([header])
    if (map.props.description && wordOf(second) === "text") {
      const text = second as P.ASTJSXElement
      props.push(`${map.props.description}=${this.textProp((text.children ?? []) as P.ASTExpression[])}`)
      taken.add(text)
    }
    return { drawn: this.jsxTag(name, props, []), rest: children.filter((child) => !taken.has(child)) }
  }

  /** Does stack `node` start with a header below the page's title (the profile's `h2` ... `h4`)? */
  protected startsWithAHeader(node: P.ASTJSXElement): boolean {
    const first = (node.children ?? []).find(
      (child) => !(child instanceof P.ASTJSXEndTag) && !(child instanceof P.ASTJSXText && !child.value.trim())
    )
    if (!(first instanceof P.ASTJSXElement) || this.tagOf(first).replace(/^ui-/, "") !== "header") return false
    const said = (name: string) => textValue(this.attributesOf(first).find((it) => it.name === name)?.value)
    const size = said("size") ?? HEADER_LEVELS[said("level") ?? ""] ?? "medium"
    const heading = this.profile!.layout.headers[size]?.tag
    return !!heading && heading !== "h1"
  }

  /** A view of ours, `<status-pill status="done">`:  its component, its slots (`in="actions"`) as props. */
  protected viewDrawn(node: P.ASTJSXElement, typeName: string): string {
    const name = this.componentName(typeName, "view")
    this.imported(`@component:${name}`, name)
    const declaration = this.classes.get(typeName)
    const props = this.attributesOf(node)
      .filter((it) => it.name !== "class")
      .map((it) => {
        const prop = this.nameOf(it.name.replace(/-/g, "_"), "property")
        if (!it.value) return prop
        const value = this.attributeValue(it.value)
        // text read off what may be nothing (`build?.verification_status`):  "" then, as Spell's text of nothing is
        const property = declaration && propertyNamed(declaration, it.name)
        const inner = /^\{([\s\S]*)\}$/.exec(value)?.[1]
        if (
          inner &&
          property &&
          /\?\./.test(inner) &&
          !/\?\?/.test(inner) &&
          this.fieldType(property, false) === "string"
        )
          return `${prop}={${/^[\w$.?[\]]+$/.test(inner) ? inner : `(${inner})`} ?? ""}`
        return `${prop}=${value}`
      })
    const { slotted, rest } = this.slottedChildren(node)
    for (const [slot, children] of slotted) props.push(`${slot}={${this.asOneNode(children)}}`)
    return this.jsxTag(name, props, this.childrenDrawn(rest))
  }

  /**
   * One of the app's components, as the profile maps a Spell UI tag or one of Spell's views to it (`ComponentMap`):
   * - each attribute through its `props` and `values`;  a plain HTML one (`aria-label`, `title`, `onClick`) as it is;
   *   any other of Spell UI's left out
   * - `icon="close"`:  the icon, its first child (`iconDrawn()`)
   * - `label`, when it has no prop for it:  a `<label>` around it (`label: "wrap"`)
   * - its children:  a slot's (`in="action"`) as the prop the profile says;  text only, as its `props.children`;
   *   for one that takes none, drawn after it, the two in a row (`children: "after"`)
   * - inside a form, a control naming a field (`name="title"`):  bound to it (`boundControl()`)
   */
  protected componentDrawn(
    node: P.ASTJSXElement,
    map: ComponentMap,
    extra: { props: string[]; children: string[] } = { props: [], children: [] }
  ): string {
    const name = this.importedComponent(map)
    const control = this.controlProps(node, map, this.attributesOf(node))
    const props: string[] = [...control.props]
    const children: string[] = []
    let label: string | undefined
    let field: string | undefined
    const gathered = new Map<string, string[]>()
    const keyed = this.keyedAttributeOf(node)
    for (const attribute of this.attributesOf(node)) {
      const { name: attributeName, value } = attribute
      if (control.used.has(attributeName) || (attributeName === keyed && !map.props?.[keyed])) continue
      if (attributeName === "icon") {
        const icon = value && this.iconDrawn(value, node)
        // into the prop the profile names for it (`props: { icon: "icon" }`), else before its children
        if (icon && map.props?.icon) props.push(`${map.props.icon}={${icon}}`)
        else if (icon) children.push(icon)
        continue
      }
      if (attributeName === "label" && map.label && value) {
        label = this.childDrawn(value)
        continue
      }
      if (attributeName === "name" && this.drawingAt.form && map.bind) {
        field = textValue(attribute.value)
        const bound = this.boundControl(attribute, map.bind, node)
        if (bound) props.push(...bound)
        continue
      }
      if (attributeName === "class") {
        props.push(`className=${value ? this.attributeValue(value) : '""'}`)
        continue
      }
      const prop = map.props?.[attributeName]
      const values = map.values?.[attributeName]
      if (values) {
        const word = textValue(value)
        const mapped = word !== undefined ? values[word] : undefined
        if (mapped === undefined) {
          this.warnings.push(
            `<${this.tagOf(node)} ${attributeName}="${word ?? "..."}">:  the profile's component has no value for it, so it's left out`
          )
          continue
        }
        props.push(`${prop ?? attributeName}="${mapped}"`)
      } else if (prop?.includes(".")) {
        // a key of an object prop (`file.sizeBytes`):  gathered into it
        const [object, ...keys] = prop.split(".")
        const written = value ? this.attributeValue(value) : "{true}"
        const code = written.startsWith("{") ? written.slice(1, -1) : written
        // where its first key is
        if (!gathered.has(object!)) props.push(`\u0000${object}`)
        gathered.set(object!, [...(gathered.get(object!) ?? []), `${quotedKey(keys.join("."))}: ${code}`])
      } else if (prop) {
        props.push(value ? `${prop}=${this.attributeValue(value)}` : prop)
      } else if (isHTMLAttribute(attributeName)) {
        props.push(value ? `${attributeName}=${this.attributeValue(value)}` : attributeName)
      }
    }
    for (const [object, keys] of gathered)
      props[props.indexOf(`\u0000${object}`)] = `${object}={{ ${keys.join(", ")} }}`
    props.push(...control.events, ...(map.with ?? []))
    const { slotted, rest: unslotted } = this.slottedChildren(node)
    let rest = unslotted
    if (map.listProps) {
      const taken = this.listPropsDrawn(unslotted, map.listProps)
      props.push(...taken.props)
      rest = taken.rest
    }
    if (map.childProps) {
      const taken = this.childPropsDrawn(rest, map.childProps)
      props.push(...taken.props)
      rest = taken.rest
    }
    const after: string[] = []
    for (const [slot, slotChildren] of slotted) {
      const prop = map.slots?.[slot]
      if (prop) {
        // drawn in its slot, it's drawn instead of what an attribute said for the same prop (`label="..."`)
        const said = props.findIndex((it) => it === prop || it.startsWith(`${prop}=`))
        if (said >= 0) props.splice(said, 1)
        props.push(`${prop}={${this.asOneNode(slotChildren)}}`)
      } else if (map.children === "after") after.push(...this.childrenDrawn(slotChildren))
      else children.push(...this.childrenDrawn(slotChildren))
    }
    const textProp = map.props?.children
    const isText = rest.every((child) => !(child instanceof P.ASTJSXElement))
    if (textProp && isText && rest.some((child) => !(child instanceof P.ASTJSXEndTag))) {
      props.push(`${textProp}=${this.textProp(rest)}`)
    } else if (map.children === "after") after.push(...this.childrenDrawn(rest))
    else children.push(...this.childrenDrawn(rest))
    this.noteWhatPeopleDo(node, map, [...props, ...extra.props], { field, label, rest })
    // a label of its own, beside it, naming it by its id (J20)
    const id = label !== undefined && map.label === "for" ? this.controlId(field) : undefined
    if (id) props.unshift(`id={${id}}`)
    let drawn = this.jsxTag(name, [...props, ...extra.props], [...children, ...extra.children])
    if (id) {
      const { row, label: labelClasses } = this.profile!.layout.labelFor ?? {}
      const labelled = this.jsxTag(
        "label",
        [`htmlFor={${id}}`, ...withClasses([], labelClasses ? [labelClasses] : [])],
        [label!]
      )
      drawn = wrapped(`<div${classProp(row)}>`, [drawn, labelled], "</div>")
    } else if (label !== undefined)
      drawn = wrapped(`<label${classProp(this.profile!.layout.label)}>`, [drawn, label], "</label>")
    if (after.length) drawn = wrapped(`<div${classProp(this.profile!.layout.row)}>`, [drawn, ...after], "</div>")
    return drawn
  }

  /**
   * A control's value and events, as the profile's component takes them (`ComponentMap.bind`, `events`):  its props,
   * and the attributes they used, which nothing else writes.
   * - `name="tab"` outside a form:  the page's or view's own state of that name, `value={tab} onValueChange={setTab}`
   *   (in a form:  `boundControl()`, as ever)
   * - `value={...}` with `on-ui-changed={...}`:  the value, and the handler handed the new one,
   *   `onValueChange={(value) => handlePick(value)}`
   * - another of Spell UI's events the profile names, `on-ui-closed`:  its handler prop, run when `when` says,
   *   `onOpenChange={(open) => { if (!open) handleStopAsking() }}`
   */
  protected controlProps(
    node: P.ASTJSXElement,
    map: ComponentMap,
    attributes: Attribute[]
  ): { props: string[]; events: string[]; used: Set<string> } {
    const props: string[] = []
    const used = new Set<string>()
    const bind = map.bind
    const changed = bind && attributes.find((it) => uiEventOf(it.name) === "ui-changed")
    const value = changed && attributes.find((it) => it.name === "value")
    if (bind && changed?.value && value?.value) {
      used.add(value.name).add(changed.name)
      props.push(
        `${bind.value}=${this.attributeValue(value.value)}`,
        `${bind.onChange}={(${bind.parameter}) => ${this.handlerCall(changed.value, bind.read)}}`
      )
    }
    const named = bind && !this.drawingAt.form && attributes.find((it) => it.name === "name")
    if (bind && named) {
      used.add(named.name)
      const field = textValue(named.value)
      const member = field === undefined ? undefined : this.frame?.members.get(field)
      if (member?.kind === "state" && member.setter)
        props.push(
          `${bind.value}={${member.name}}`,
          `${bind.onChange}={${bind.read === bind.parameter ? member.setter : `(${bind.parameter}) => ${member.setter}(${bind.read})`}}`
        )
      else
        this.noteCantWrite(
          `the control naming '${field ?? "..."}'`,
          node,
          "a control outside a form names a value its page or view holds itself"
        )
    }
    const events: string[] = []
    for (const attribute of attributes) {
      // Spell UI's (`on-ui-closed`), or any other the profile names (`onDesk-board-pick`, an element's own)
      const event = uiEventOf(attribute.name) ?? eventOf(attribute.name)
      const said = event && map.events?.[event]
      if (!said || !attribute.value || used.has(attribute.name)) continue
      used.add(attribute.name)
      // the event's detail's value is what the handler is handed (`onValueChange={(value) => ...}`)
      const call = this.handlerCall(attribute.value, said.parameter)
      events.push(`${said.prop}={(${said.parameter ?? ""}) => ${said.when ? `{ if (${said.when}) ${call} }` : call}}`)
    }
    return { props, events, used }
  }

  /**
   * What a handler written in the design (`on-ui-closed={stop asking}`) does, as an arrow's body:  `handleStopAsking()`.
   * - `read`:  what the arrow reads its new value with, written for the event's (`the event's detail's value`);
   *   `detail`, the event's whole detail, for any of its values (`the event's detail's path`:  `detail.path`).
   */
  protected handlerCall(value: P.ASTExpression, read?: string): string {
    const inner = unwrapped(value)
    if (!(inner instanceof P.ASTMethodDefinition)) return `${this.bare(inner)}()`
    const returned = returnedBy(inner)
    const written = returned ? this.bare(returned).replace(/^await /, "") : this.functionBody(inner)
    if (read === undefined) return written
    // handed the event's whole detail (`parameter: "detail"`):  what the design reads of it, read of that
    if (read === "detail") return written.replace(/\bevent\??\.detail\b/g, "detail")
    return written.replace(/\bevent\.detail\??\.value\b/g, read)
  }

  /**
   * `children`, some going into props as the profile's component takes them (`ComponentMap.childProps`), by their tag:
   * `message="..."`, `actions={<Button ...>}`;  looking through one stack they're all in.
   * - A `<text>`:  its words;  any other:  as drawn.
   * - `rest`:  those it doesn't name, still its children.
   */
  protected childPropsDrawn(
    children: P.ASTExpression[],
    childProps: Record<string, string>
  ): { props: string[]; rest: P.ASTExpression[] } {
    const drawn = (list: P.ASTExpression[]) =>
      list.filter((it) => !(it instanceof P.ASTJSXEndTag) && !(it instanceof P.ASTJSXText && !it.value.trim()))
    const wordOf = (child: P.ASTExpression) =>
      child instanceof P.ASTJSXElement && !(child instanceof P.ASTJSXFragment)
        ? this.tagOf(child).replace(/^ui-/, "")
        : undefined
    const [only, ...others] = drawn(children)
    const looked =
      only && !others.length && wordOf(only) === "stack" ? ((only as P.ASTJSXElement).children ?? []) : children
    const byProp = new Map<string, P.ASTJSXElement[]>()
    const rest: P.ASTExpression[] = []
    for (const child of looked) {
      const prop = childProps[wordOf(child) ?? ""]
      if (prop) byProp.set(prop, [...(byProp.get(prop) ?? []), child as P.ASTJSXElement])
      else rest.push(child)
    }
    if (!byProp.size) return { props: [], rest: children }
    const props = [...byProp].map(([prop, taken]) =>
      taken.length === 1 && wordOf(taken[0]!) === "text"
        ? `${prop}=${this.textProp((taken[0]!.children ?? []) as P.ASTExpression[])}`
        : `${prop}={${this.asOneNode(taken)}}`
    )
    return { props, rest: drawn(rest).length ? rest : [] }
  }

  /**
   * A widget of panes (`ComponentMap.panes`, a split panel):  the widget, each of its children in a pane, a bar
   * between each two when it says so (`resizable`):
   * `<Group orientation="horizontal"><Pane minSize="10%">...</Pane><Bar /><Pane defaultSize="120px">...</Pane></Group>`.
   * - Each child is a pane, an `<if>` and its `<otherwise>` one pane;  an `<if>` with no `<otherwise>` a pane only while
   *   it holds:  `{notesShown && (<><Bar /><Pane>...</Pane></>)}`.
   * - Its sizes (`sizes`):  the attribute's comma list, one a pane in order, `*` none:  as written, `"*,120px"`;  a
   *   choice between two lists, `"280px,*" if its wide else "200px,*"`, each pane's own choice;  a value kept elsewhere
   *   or a list (`its sizes or "*,120px"`), the list, as the panes keep their sizes themselves:  under the value's
   *   name when the profile says where (`keptIn`, `storageKey="sizes"`).
   * - An event the panes handle themselves (`keeps`, a bar let go):  the design's handler for it is left out, and said.
   * - Its class, and plain HTML attributes, stay on the widget;  `panes.props` go on every pane.
   */
  protected panesDrawn(node: P.ASTJSXElement, map: ComponentMap, panes: NonNullable<ComponentMap["panes"]>): string {
    const name = this.importedComponent(map)
    const from = map.from
    const pane = this.importedComponent({ component: panes.pane, from: from ?? "" })
    const attributes = this.attributesOf(node)
    const resizable = !panes.when || attributes.some((it) => it.name === panes.when)
    const bar = panes.bar && resizable ? this.importedComponent({ component: panes.bar, from: from ?? "" }) : undefined
    const props: string[] = []
    const paneProps: string[] = []
    let sizes: string[][] | undefined
    let choice: string | undefined
    let sizeProp: string | undefined
    for (const attribute of attributes) {
      const { name: attributeName, value } = attribute
      const sized = panes.sizes[attributeName]
      if (sized) {
        props.push(`${panes.orientation}="${sized.orientation}"`)
        sizeProp = sized.prop
        const said = value ? this.paneSizes(value, node) : undefined
        sizes = said?.lists
        choice = said?.test
        if (said?.kept && panes.keptIn) props.push(`${panes.keptIn}="${said.kept}"`)
        continue
      }
      if (uiEventOf(attributeName) && panes.keeps?.includes(uiEventOf(attributeName)!)) {
        this.warn(
          `<${this.tagOf(node).replace(/^ui-/, "")} ${attributeName}>${this.whereSaid}:  left out, as the app's panes keep their sizes themselves`
        )
        continue
      }
      if (attributeName === panes.when || attributeName === "style") continue
      if (attributeName === "class") props.push(`className=${value ? this.attributeValue(value) : '""'}`)
      else if (panes.props?.[attributeName]) paneProps.push(this.propWritten(panes.props[attributeName]!, value))
      else if (map.props?.[attributeName]) props.push(this.propWritten(map.props[attributeName]!, value))
      else if (isHTMLAttribute(attributeName)) props.push(this.propWritten(attributeName, value))
    }
    if (!sizes && !props.some((it) => it.startsWith(`${panes.orientation}=`))) {
      const first = Object.values(panes.sizes)[0]
      if (first) props.unshift(`${panes.orientation}="${first.orientation}"`)
    }
    const children = ((node.children ?? []) as P.ASTExpression[]).filter(
      (it) => !(it instanceof P.ASTJSXEndTag) && !(it instanceof P.ASTJSXText && !it.value.trim())
    )
    const drawn: string[] = []
    let index = 0
    for (const child of children) {
      const at = index
      const sizeOf = () => {
        const size = sizes?.map((list) => list[at]).filter((it) => it !== undefined)
        if (!sizeProp || !size?.length) return []
        // one size for each choice the list was:  the same one, or a choice between them
        if (size.every((it) => it === size[0])) return size[0] === "*" ? [] : [`${sizeProp}="${size[0]}"`]
        return choice
          ? [`${sizeProp}={${choice} ? ${size.map((it) => (it === "*" ? "undefined" : `"${it}"`)).join(" : ")}}`]
          : []
      }
      const inner = unwrapped(child instanceof P.ASTJSXExpression && child.output ? child.output : child)
      const onlyIf =
        isCoreCall(inner) &&
        (inner as P.ASTScopedMethodInvocation).methodName === "drawIf" &&
        ((inner as P.ASTScopedMethodInvocation).args.args ?? []).length === 2
          ? ((inner as P.ASTScopedMethodInvocation).args.args as P.ASTExpression[])
          : undefined
      if (onlyIf && this.isLeftOut(inner)) {
        this.sayLeftOut(inner as P.ASTScopedMethodInvocation)
        continue
      }
      if (onlyIf) {
        const [conditionMethod, thenMethod] = onlyIf.map((it) => unwrapped(it))
        const condition =
          conditionMethod instanceof P.ASTMethodDefinition ? returnedBy(conditionMethod) : conditionMethod
        const then = thenMethod instanceof P.ASTMethodDefinition ? returnedBy(thenMethod) : thenMethod
        if (!condition || !then) continue
        const test = this.bare(condition)
        this.drawingAt.conditions.push(condition)
        try {
          const body = this.jsxTag(pane, [...sizeOf(), ...paneProps], [this.childDrawn(then)].filter(Boolean))
          const both = [...(bar && index ? [`<${bar} />`] : []), body]
          const group = both.length > 1 ? wrapped("<>", both, "</>") : body
          drawn.push(
            `{${/\s(?:\?|\|\||\?\?)\s/.test(topLevelOf(test)) ? `(${test})` : test} && (\n${indented(group)}\n)}`
          )
        } finally {
          this.drawingAt.conditions.pop()
        }
        index++
        continue
      }
      const one = this.childDrawn(child)
      if (!one) continue
      if (bar && index) drawn.push(`<${bar} />`)
      drawn.push(this.jsxTag(pane, [...sizeOf(), ...paneProps], [one]))
      index++
    }
    return this.jsxTag(name, [...props, ...(map.with ?? [])], drawn)
  }

  /**
   * A widget of panes' sizes attribute (`columns`, `rows`) as its lists, each a pane's size in order:  one list, or two
   * for a choice between them, `test` the choice's;  `undefined`, and said, for a value known only as it runs.
   */
  protected paneSizes(
    value: P.ASTExpression,
    node: P.ASTJSXElement
  ): { lists: string[][]; test?: string; kept?: string } | undefined {
    const listOf = (it: P.ASTExpression | undefined) => {
      const text = it && textValue(it)
      return text === undefined ? undefined : text.split(",").map((size) => size.trim())
    }
    const inner = unwrapped(value instanceof P.ASTJSXExpression && value.output ? value.output : value)
    const plain = listOf(inner)
    if (plain) return { lists: [plain] }
    if (inner instanceof P.ASTTernaryExpression) {
      const yes = listOf(unwrapped(inner.trueValue))
      const no = listOf(unwrapped(inner.falseValue))
      if (yes && no) return { lists: [yes, no], test: this.bare(inner.condition) }
    }
    // a value kept elsewhere, or a list:  the list, as the panes keep their sizes themselves
    if (inner instanceof P.ASTInfixExpression && ["or", "||", "??"].includes(String(inner.operator))) {
      const fallback = listOf(unwrapped(inner.rhs))
      const where = unwrapped(inner.lhs)
      const kept =
        where instanceof P.ASTPropertyExpression ? where.property.value.trim().replace(/\s+/g, "-") : undefined
      if (fallback) return { lists: [fallback], ...(kept && { kept }) }
    }
    this.warn(
      `<${this.tagOf(node).replace(/^ui-/, "")}>${this.whereSaid}:  its sizes are known only as it runs, so they're left out`
    )
    return undefined
  }

  /**
   * Children that go into list props (`ComponentMap.listProps`):  each list prop, `items={[{ ... }, ...]}`, and the
   * children left.
   */
  protected listPropsDrawn(
    children: P.ASTExpression[],
    listProps: Record<string, ListPropMap>
  ): { props: string[]; entries: Map<string, string[]>; rest: P.ASTExpression[] } {
    const entries = new Map<string, string[]>()
    const rest: P.ASTExpression[] = []
    for (const child of children) {
      const taken = this.listEntryOf(child, listProps)
      if (taken) entries.set(taken.prop, [...(entries.get(taken.prop) ?? []), taken.code])
      else rest.push(child)
    }
    const props = [...entries].map(([prop, items]) => `${prop}={[${items.join(", ")}]}`)
    const drawn = rest.filter(
      (it) => !(it instanceof P.ASTJSXEndTag) && !(it instanceof P.ASTJSXText && !it.value.trim())
    )
    return { props, entries, rest: drawn.length ? rest : [] }
  }

  /**
   * `child`, an entry of one of `listProps`:  a tag it names, as its object;  a `<for>` of them, each thing's object,
   * spread (`...(tickets ?? []).map(...)`).  `undefined` for any other child.
   */
  protected listEntryOf(
    child: P.ASTExpression,
    listProps: Record<string, ListPropMap>
  ): { prop: string; code: string } | undefined {
    let inner = unwrapped(child)
    if (inner instanceof P.ASTJSXExpression && inner.output) inner = unwrapped(inner.output)
    if (inner instanceof P.ASTJSXElement && !(inner instanceof P.ASTJSXFragment)) {
      const spec = this.listPropOf(inner, listProps)
      return spec && { prop: spec.prop, code: this.listItem(inner, spec) }
    }
    const called = isCoreCall(inner) ? (inner as P.ASTScopedMethodInvocation).methodName : undefined
    if (called !== "drawEach" && called !== "drawRead") return undefined
    const [listed, each] = ((inner as P.ASTScopedMethodInvocation).args.args ?? []) as P.ASTExpression[]
    // a read's list is handed as a function giving it (`core.drawRead(() => list, each, ...)`)
    const listMethod = listed && unwrapped(listed)
    const list = listMethod instanceof P.ASTMethodDefinition ? returnedBy(listMethod) : listed
    const method = each && unwrapped(each)
    if (!list || !(method instanceof P.ASTMethodDefinition)) return undefined
    let value = returnedBy(method) && unwrapped(returnedBy(method)!)
    if (value instanceof P.ASTJSXExpression && value.output) value = unwrapped(value.output)
    const spec = value instanceof P.ASTJSXElement ? this.listPropOf(value, listProps) : undefined
    if (!spec) return undefined
    const variable = method.args?.[0] instanceof P.ASTVariableExpression ? method.args[0].name : "item"
    const itemType = this.itemTypeOf(list)
    if (itemType) this.drawingAt.loops.set(variable, itemType)
    try {
      const rows = this.listCode(list).replace(/\?$/, "")
      const item = this.listItem(value as P.ASTJSXElement, spec)
      return { prop: spec.prop, code: `...(${rows} ?? []).map((${this.nameOf(variable, "variable")}) => (${item}))` }
    } finally {
      this.drawingAt.loops.delete(variable)
    }
  }

  /** The entry of `listProps` naming `node`'s tag:  by its words (`fact line`), or its view's name. */
  protected listPropOf(node: P.ASTJSXElement, listProps: Record<string, ListPropMap>): ListPropMap | undefined {
    const tag = this.tagOf(node)
    const type = this.typeTags.get(tag)
    return listProps[tag.replace(/-/g, " ")] ?? (type ? listProps[kebab(type).replace(/-/g, " ")] : undefined)
  }

  /** One child of a list prop as its object:  `{ label: "Owner", value: ticket.owner }` (`ListPropMap`). */
  protected listItem(node: P.ASTJSXElement, spec: ListPropMap): string {
    const fields: string[] = []
    const key = (name: string) => {
      const said = spec.props?.[name] ?? camel(name)
      return /^[A-Za-z_$][\w$]*$/.test(said) ? said : JSON.stringify(said)
    }
    for (const { name, value } of this.attributesOf(node)) {
      const inner = value && unwrapped(value)
      const written = !inner
        ? "true"
        : inner instanceof P.ASTJSXLiveValue
          ? this.bare(inner.expression)
          : this.bare(inner)
      fields.push(`${key(name)}: ${written}`)
    }
    let children = (node.children ?? []) as P.ASTExpression[]
    if (spec.listProps) {
      const taken = this.listPropsDrawn(children, spec.listProps)
      for (const [prop, items] of taken.entries) fields.push(`${prop}: [${items.join(", ")}]`)
      children = taken.rest
    }
    const held = children.filter(
      (it) => !(it instanceof P.ASTJSXEndTag) && !(it instanceof P.ASTJSXText && !it.value.trim())
    )
    if (held.length) fields.push(`${key("children")}: ${this.asOneNode(children)}`)
    return `{ ${fields.join(", ")} }`
  }

  /**
   * A widget of several of the app's components (`ComponentMap.holds`):  the widget, holding its parts, each holding
   * what the profile says, read from the Spell tag's attributes and children (`heldDrawn()`).
   * - Each attribute goes to the first of them naming it (`props`, `values`), the widget first;  a plain HTML one none
   *   names stays on the widget;  any other is left out, and said.
   */
  protected partsDrawn(node: P.ASTJSXElement, map: ComponentMap): string {
    const attributes = this.attributesOf(node)
    // a control's value on one of its parts (`PartMap.bind`:  a search box's input, inside its frame)
    const boundPart = map.bind ? undefined : boundPartOf(map.holds ?? [])
    const bind = map.bind ?? boundPart?.bind
    const control = this.controlProps(node, { ...map, bind }, attributes)
    const source = this.partSource(node, map, attributes)
    this.emptyItemWords(map, source)
    const bound = boundPart ? [...control.props] : []
    if (boundPart) source.bound = { part: boundPart, props: bound }
    const props = boundPart ? [] : [...control.props]
    const keyed = this.keyedAttributeOf(node)
    for (const attribute of attributes) {
      if (
        control.used.has(attribute.name) ||
        source.held.has(attribute.name) ||
        (attribute.name === keyed && !map.props?.[keyed])
      )
        continue
      if (attribute.name === "name" && this.drawingAt.form && bind) {
        ;(boundPart ? bound : props).push(...(this.boundControl(attribute, bind, node) ?? []))
        continue
      }
      const owner = source.ownerOf(attribute.name)
      if (owner === map) props.push(...this.mappedProp(node, map, attribute))
      else if (owner) continue
      else if (attribute.name === "class")
        props.push(`className=${attribute.value ? this.attributeValue(attribute.value) : '""'}`)
      else if (isHTMLAttribute(attribute.name) && !uiEventOf(attribute.name))
        props.push(this.propWritten(attribute.name, attribute.value))
      else {
        const said = `<${this.tagOf(node).replace(/^ui-/, "")} ${attribute.name}>:  none of the app's parts for it takes it, so it's left out`
        if (!this.warnings.includes(said)) this.warnings.push(said)
      }
    }
    props.push(...control.events, ...(map.with ?? []))
    // a widget whose parts hold a heading, given none (a dialog):  the part is left out, and said
    if (holdsHeld(map.holds ?? [], "attribute heading")) {
      const given = attributes.some((it) => it.name === "heading") || source.children.has("header")
      if (!given)
        this.warn(
          `<${this.tagOf(node).replace(/^ui-/, "")}>${this.whereSaid}:  it has no heading, so the part of the app's that holds one is left out, and a screen reader has nothing to call it;  give it a heading`
        )
    }
    return this.jsxTag(this.importedComponent(map), props, this.heldDrawn(map.holds ?? [], source, map))
  }

  /** Where the export is drawing, for a note:  `, in page 'TicketScreen'`;  `""` outside a page or view. */
  protected get whereSaid(): string {
    const { kind, typeName } = this.frame ?? {}
    return typeName ? `, in ${kind === "page" ? "page" : "view"} '${typeName}'` : ""
  }

  /** SIDE EFFECT:  `said` among the export's notes, once. */
  protected warn(said: string): void {
    if (!this.warnings.includes(said)) this.warnings.push(said)
  }

  /** Attribute `attribute` of `node` as `map` names it (`props`, `values`):  its prop, or none when its value has none. */
  protected mappedProp(node: P.ASTJSXElement, map: ComponentMap | PartMap, attribute: Attribute): string[] {
    const { name, value } = attribute
    const prop = map.props?.[name]
    const values = map.values?.[name]
    // a whole number for one of React's number props (`columns="8"`:  `colSpan={8}`), as its type says
    const number = prop && NUMBER_PROPS.has(prop) && value ? textValue(value) : undefined
    if (!values && number !== undefined && /^\d+$/.test(number)) return [`${prop}={${number}}`]
    if (!values) return [prop && value ? `${prop}=${this.attributeValue(value)}` : (prop ?? name)]
    const word = textValue(value)
    const mapped = word !== undefined ? values[word] : undefined
    if (mapped !== undefined) return [`${prop ?? name}="${mapped}"`]
    this.warnings.push(
      `<${this.tagOf(node)} ${name}="${word ?? "..."}">:  the profile's component has no value for it, so it's left out`
    )
    return []
  }

  /**
   * What a widget's parts read from Spell tag `node` (`ComponentMap.holds`):  its attributes and who takes each, its
   * children by what holds them, and the element before it.
   * - `owners`:  the components its attributes may go to, in order:  the widget (or a part written for each of its
   *   children) and the parts it holds, but those written for each child, which read their child.
   */
  protected partSource(node: P.ASTJSXElement, map: ComponentMap | PartMap, attributes: Attribute[]): PartSource {
    const owners: Array<ComponentMap | PartMap> = [map]
    const held = new Set<string>()
    const named = new Set<string>()
    const eachTags = new Set<string>()
    const walk = (holds: Held[]) => {
      for (const it of holds) {
        if (typeof it !== "string") {
          if (it.each) eachTags.add(it.each)
          else {
            owners.push(it)
            walk(it.holds ?? [])
          }
        } else if (it.startsWith("attribute ")) held.add(it.slice(10))
        else if (it.startsWith("child ")) named.add(it.slice(6))
      }
    }
    walk(map.holds ?? [])
    const wordOf = (child: P.ASTExpression) =>
      child instanceof P.ASTJSXElement && !(child instanceof P.ASTJSXFragment)
        ? this.tagOf(child).replace(/^ui-/, "")
        : undefined
    const drawsTag = (child: P.ASTExpression, tag: string) => {
      let found = false
      forEachNode(child, (inner) => {
        if (inner instanceof P.ASTJSXElement && this.tagOf(inner).replace(/^ui-/, "") === tag) found = true
      })
      return found
    }
    const { slotted, rest: unslotted } = this.slottedChildren(node)
    const children = new Map<string, P.ASTJSXElement>()
    const each = new Map<string, P.ASTExpression[]>()
    const rest: P.ASTExpression[] = []
    for (const child of unslotted) {
      const word = wordOf(child)
      if (word && named.has(word) && !children.has(word)) {
        children.set(word, child as P.ASTJSXElement)
        continue
      }
      const tag = [...eachTags].find((it) => word === it || (!word && drawsTag(child, it)))
      if (tag) each.set(tag, [...(each.get(tag) ?? []), child])
      else rest.push(child)
    }
    return {
      node,
      attributes,
      held,
      ownerOf: (name) => owners.find((it) => it.props?.[name] !== undefined || it.values?.[name] !== undefined),
      slotted,
      children,
      each,
      rest,
      before: this.befores.get(node)
    }
  }

  /**
   * What `holds` hold, drawn in order, from `source`, a widget's Spell tag (or one of its children, for a part written
   * for each):  see `Held`.
   * - A part with things to hold, none of them there, isn't written.
   */
  protected heldDrawn(holds: Held[], source: PartSource, widget: ComponentMap | PartMap): string[] {
    const outer = this.onItsOwnLine
    // what a part holds is a block of its own:  a text alone in it a paragraph
    this.onItsOwnLine = true
    try {
      return this.heldDrawnHere(holds, source, widget)
    } finally {
      this.onItsOwnLine = outer
    }
  }

  /** `heldDrawn()`, on its own line. */
  protected heldDrawnHere(holds: Held[], source: PartSource, widget: ComponentMap | PartMap): string[] {
    const drawn: string[] = []
    const from = (widget as ComponentMap).from
    for (const held of holds) {
      if (typeof held !== "string") {
        if (held.each) {
          const outer = this.eachParts
          this.eachParts = new Map(outer).set(held.each, { part: held, from: held.from ?? from })
          try {
            drawn.push(...this.childrenDrawn(source.each.get(held.each) ?? []))
          } finally {
            this.eachParts = outer
          }
          continue
        }
        const props = [
          ...(source.bound?.part === held ? source.bound.props : []),
          ...source.attributes.flatMap((attribute) =>
            source.ownerOf(attribute.name) === held ? this.mappedProp(source.node, held, attribute) : []
          )
        ]
        // the words of an item with no value, for a prop the widget was given none of
        for (const [name, words] of source.emptyWords ?? [])
          if (held.props?.[name] && !source.attributes.some((it) => it.name === name))
            props.push(
              /["\\{}]/.test(words)
                ? `${held.props[name]}={${JSON.stringify(words)}}`
                : `${held.props[name]}="${words}"`
            )
        const inside = this.heldDrawn(held.holds ?? [], source, { ...held, from: held.from ?? from })
        if (held.holds?.length && !inside.length) continue
        if (held.copies) {
          const copied = this.copiedBy(source, held.copies)
          if (copied === undefined) continue
          props.push(copied)
        }
        const name = this.importedComponent({ component: held.component, from: held.from ?? from ?? "" })
        drawn.push(this.jsxTag(name, [...props, ...(held.with ?? [])], inside))
      } else if (held === "rest") drawn.push(...(source.drawn?.rest ?? this.childrenDrawn(source.rest)))
      else if (held === "before") {
        if (!source.before) continue
        // what opens it is the app's button, so a keyboard reaches it:  anything else is drawn as it is, and said
        const opener = this.tagOf(source.before).replace(/^ui-/, "")
        if (opener !== "button")
          this.warn(
            `<${this.tagOf(source.node).replace(/^ui-/, "")}>${this.whereSaid} opens from a <${opener}>, not a button:  a keyboard can't open it;  make it a button`
          )
        drawn.push(this.drawn(source.before))
      } else if (held.startsWith("attribute ")) {
        const given = source.drawn?.attributes?.get(held.slice(10))
        if (given !== undefined) {
          drawn.push(given)
          continue
        }
        const value = source.attributes.find((it) => it.name === held.slice(10))?.value
        if (!value) continue
        const shown =
          held === "attribute icon"
            ? this.iconDrawn(value, source.node, this.profile?.layout.icon?.size?.medium)
            : this.childDrawn(value)
        if (shown) drawn.push(shown)
      } else if (held.startsWith("child ")) {
        const child = source.children.get(held.slice(6))
        if (child) drawn.push(...this.childrenDrawn((child.children ?? []) as P.ASTExpression[]))
      } else if (held.startsWith("slot ")) drawn.push(...this.childrenDrawn(source.slotted.get(held.slice(5)) ?? []))
      else if (held.startsWith("icon ")) {
        const icon = this.iconNamed(held.slice(5))
        if (icon) drawn.push(icon)
      }
    }
    return drawn
  }

  /**
   * The click of a part copying its widget's words (`PartMap.copies`):  `onClick={() => void copyToClipboard(jobId)}`,
   * the widget's content as one value, through the app's helper.
   * - `undefined` when its content is more than words and values (an element):  noted, as it can't be copied.
   */
  protected copiedBy(source: PartSource, helper: HelperMap): string | undefined {
    const children = ((source.node.children ?? []) as P.ASTExpression[]).filter(
      (it) => !(it instanceof P.ASTJSXEndTag) && !(it instanceof P.ASTJSXText && !it.value.trim())
    )
    if (!children.length || children.some((it) => it instanceof P.ASTJSXElement)) {
      this.noteCantWrite(
        `the copy button of <${this.tagOf(source.node).replace(/^ui-/, "")}>${this.whereSaid}`,
        source.node,
        "it copies its words, and what it holds is more than words"
      )
      return undefined
    }
    const value = this.textProp(children)
    this.imported(
      helper.from,
      helper.name && helper.name !== helper.use ? `${helper.name} as ${helper.use}` : helper.use
    )
    return `onClick={() => void ${helper.use}(${value.startsWith("{") ? value.slice(1, -1) : value})}`
  }
  /**
   * A widget's child drawn as the part written for each of them (`PartMap.each`):  `<TabsTrigger value="open">`,
   * its props and what it holds read from the child;  a `<for>` or `<if>` round it is drawn round it, as ever.
   * - One whose value is empty (`value=""`, a list's stand-in while it loads) is left out:  the app's part takes none.
   *   Its words are the widget's placeholder instead (`PartMap.emptyAs`), or, when there is none to give, it is said.
   */
  protected eachPartDrawn(node: P.ASTJSXElement, part: PartMap, from: string | undefined): string {
    const attributes = this.attributesOf(node)
    const value = attributes.find((it) => it.name === "value")
    if (value && part.props?.value && textValue(value.value) === "") {
      if (this.emptyShown.has(node)) return ""
      const said = `<${this.tagOf(node).replace(/^ui-/, "")} value="">:  the app's ${part.component} takes no empty value, so it's left out`
      if (!this.warnings.includes(said)) this.warnings.push(said)
      return ""
    }
    const source = this.partSource(node, part, attributes)
    const props = attributes.flatMap((attribute) =>
      source.ownerOf(attribute.name) === part ? this.mappedProp(node, part, attribute) : []
    )
    const outer = this.eachParts
    this.eachParts = undefined
    try {
      const name = this.importedComponent({ component: part.component, from: part.from ?? from ?? "" })
      return this.jsxTag(
        name,
        [...props, ...(part.with ?? [])],
        this.heldDrawn(part.holds ?? [], source, { ...part, from })
      )
    } finally {
      this.eachParts = outer
    }
  }

  /**
   * SIDE EFFECT:  an item with an empty value (`PartMap.emptyAs`) among `source`'s children, whose words are plain text:
   * they go in `source.emptyWords` as the widget's `emptyAs` attribute, unless it was given one, and the item is noted
   * as shown (`eachPartDrawn()` leaves it out without a note).
   * - Given a placeholder of its own, the item's words are lost, and said.
   */
  protected emptyItemWords(map: ComponentMap, source: PartSource): void {
    const walk = (holds: Held[]) => {
      for (const part of holds) {
        if (typeof part === "string") continue
        if (!part.each) walk(part.holds ?? [])
        else if (part.emptyAs && part.props?.value) {
          for (const item of source.each.get(part.each) ?? []) {
            if (!(item instanceof P.ASTJSXElement) || item instanceof P.ASTJSXFragment) continue
            const value = this.attributesOf(item).find((it) => it.name === "value")
            if (!value || textValue(value.value) !== "") continue
            const kids = ((item.children ?? []) as P.ASTExpression[]).filter((it) => !(it instanceof P.ASTJSXEndTag))
            const words = kids.every((it) => it instanceof P.ASTJSXText)
              ? kids
                  .map((it) => (it as P.ASTJSXText).value)
                  .join("")
                  .replace(/\s+/g, " ")
                  .trim()
              : ""
            if (!words || source.attributes.some((it) => it.name === part.emptyAs)) continue
            ;(source.emptyWords ??= new Map()).set(part.emptyAs, words)
            this.emptyShown.add(item)
          }
        }
      }
    }
    walk(map.holds ?? [])
  }

  /** Items with an empty value whose words are the widget's `emptyAs` attribute instead. */
  protected readonly emptyShown = new WeakSet<P.ASTJSXElement>()

  /** The parts written for each of a widget's children, by the child's tag, while its children are drawn. */
  protected eachParts: Map<string, { part: PartMap; from: string | undefined }> | undefined

  /** Each widget's element before it, which it holds (`"before"`), by the widget:  `childrenDrawn()` sets them. */
  protected readonly befores = new Map<P.ASTJSXElement, P.ASTJSXElement>()

  /**
   * SIDE EFFECT:  notes what a person does with control `node`, for the page's test (`ComponentFacts`, J22):
   * - a checkbox in an item, named by a field of its thing, whose change writes the thing:  a tick
   * - a text box on a page, named by its `aria-label`:  something to fill in before a click
   * - a button, named by its `aria-label` or its words:  a click, its write found once the handlers are written
   */
  protected noteWhatPeopleDo(
    node: P.ASTJSXElement,
    map: ComponentMap,
    props: string[],
    { field, label, rest }: { field: string | undefined; label: string | undefined; rest: P.ASTExpression[] }
  ): void {
    const frame = this.frame
    if (!frame?.does) return
    const tag = this.tagOf(node).replace(/^ui-/, "")
    const said = (name: string) => textValue(this.attributesOf(node).find((it) => it.name === name)?.value)
    const self = frame.self
    if (tag === "checkbox" && field && self && map.bind) {
      const nameField = label && new RegExp(`^\\{${self}\\.(\\w+)\\}$`).exec(label)?.[1]
      const change = props.find((it) => it.startsWith(`${map.bind!.onChange}=`))
      if (nameField && change)
        frame.does.push({
          raw: change,
          act: {
            kind: "tick",
            type: this.typeNameOf(frame.typeName),
            nameField,
            field: this.fieldNameFor(this.drawingAt.form!, field)
          }
        })
      return
    }
    if (tag === "input" && field && !self) {
      const name = said("aria-label")
      if (name) frame.does.push({ act: { kind: "fill", name } })
      return
    }
    if (tag === "button") {
      const words = rest
        .map((it) => (it instanceof P.ASTJSXText ? it.value : ""))
        .join("")
        .trim()
      const name = said("aria-label") ?? (words || undefined)
      const click = props.find((it) => it.startsWith("onClick="))
      if (name && click)
        frame.does.push({
          raw: click,
          act: { kind: "click", name, ...(self && { type: this.typeNameOf(frame.typeName) }) }
        })
    }
  }

  /**
   * SIDE EFFECT:  the facts of component `name` for the page's test (`facts`):  what it draws, and what a person does
   * with it, each act's write found in its handler (`handlers`, the component's own, written).
   */
  protected noteFacts(name: string, frame: Frame, handlers: string[]): void {
    const writes = [...(frame.mutations ?? [])].map(([hook, { name: variable }]) => ({ hook, variable }))
    const writeIn = (code: string) => writes.find((it) => new RegExp(`\\b${it.variable}\\(`).test(code))
    const does: PersonDoes[] = []
    for (const { raw, act } of frame.does ?? []) {
      if (act.kind === "fill") {
        does.push(act)
        continue
      }
      const handler = /=\{(\w+)\}$/.exec(raw ?? "")?.[1]
      const code = handler ? (handlers.find((it) => it.includes(`function ${handler}`)) ?? "") : (raw ?? "")
      const write = writeIn(code)
      if (!write) continue
      const withId = !!frame.self && new RegExp(`\\b${write.variable}\\(${frame.self}\\.id\\)`).test(code)
      does.push({ ...act, write: write.hook, withId } as PersonDoes)
    }
    this.facts.set(name, {
      uses: [...this.drawingImports.keys()].filter((it) => it.startsWith("@component:")).map((it) => it.slice(11)),
      shows: [...(frame.shows ?? [])],
      does
    })
  }

  /** What each component draws, and what a person does with it, by its name:  `ReactExport.facts`. */
  protected readonly facts = new Map<string, ComponentFacts>()

  /**
   * SIDE EFFECT:  a control's id, a value of the component's (`Frame.locals`), for its `<label htmlFor>`:  its name.
   * - In an item:  its thing's type and id, `const id = \`todo-\${todo.id}\``;  elsewhere one of React's, `useId()`.
   * - `id` for the first;  another, by its field:  `titleId`.
   */
  protected controlId(field: string | undefined): string {
    const locals = this.frame!.locals!
    const name = !locals.has("id") ? "id" : `${this.nameOf(field ?? "control", "property")}Id`
    const self = this.frame!.self
    const value = self
      ? `\`${kebab(this.typeNameOf(this.frame!.typeName))}-\${${self}.id}${name === "id" ? "" : `-${kebab(name)}`}\``
      : "useId()"
    locals.set(name, `const ${name} = ${value}`)
    return name
  }

  /**
   * One of Spell UI's elements, through its React wrapper (generated from its element list, P10):
   * `<UiComment author={comment.email} description={comment.body} />`.
   * - Its attributes as props, an event (`onChanged`) as the wrapper's (`onUiChanged`).
   * - Its parts, child elements with no attributes of their own (`<author>`):  a prop each, by the part's name;
   *   a part holding only parts is opened up (`<content>`).
   * - An attribute its element list doesn't have:  left out, with a warning.
   * - A field of a form's value (`<select name="language">` in `<form value={it}>`):  bound as Spell UI's controls
   *   are, `value={language}`, its change `onUiChanged={(event) => setLanguage(event.detail.value)}` (`UI_BIND`)
   */
  protected wrapperDrawn(node: P.ASTJSXElement, map: ElementMap): string {
    const tag = map.element
    const name = wrapperName(tag)
    const module =
      map.wrapper ?? (this.profile?.wrappers ?? "@/components/spell-ui/{Wrapper}").replace("{Wrapper}", name)
    this.imported(module, name)
    const element = this.elements?.element(tag)
    if (element) this.wrapped.add(element.tag)
    const props: string[] = []
    for (const attribute of this.attributesOf(node)) {
      const { name: attributeName, value } = attribute
      if (attributeName === "class") {
        props.push(`className=${value ? this.attributeValue(value) : '""'}`)
        continue
      }
      if (attributeName === "name" && this.drawingAt.form) {
        // a control that may send several values (a select's `multiple`):  its text, as the field holds text
        const many = element?.eventTypes.get("ui-changed")?.includes("string[]")
        const bound = this.boundControl(
          attribute,
          many ? { ...UI_BIND, read: `String(${UI_BIND.read})` } : UI_BIND,
          node
        )
        if (bound) props.push(...bound)
        continue
      }
      const event = /^on([A-Z]\w*)$/.exec(attributeName)
      if (event) {
        const uiEvent = `ui-${kebab(event[1]!)}`
        const prop = element?.events.includes(uiEvent) ? `onUi${event[1]}` : attributeName
        props.push(`${prop}=${value ? this.attributeValue(value) : "{undefined}"}`)
        continue
      }
      // another name of one of its attributes (`active`, `selected`'s):  that attribute (I6)
      const named = element?.aliases.get(attributeName) ?? attributeName
      if (element && !element.attributes.has(named) && !isHTMLAttribute(named)) {
        this.warnings.push(`<${tag}> has no attribute '${attributeName}' in Spell UI's element list:  left out`)
        continue
      }
      // one of its attributes by its wrapper's name (`column-titles` => `columnTitles`);  HTML's (`aria-label`) as is
      const prop = !named.includes("-")
        ? this.nameOf(named, "property")
        : element?.attributes.has(named)
          ? camel(named)
          : named
      props.push(this.propWritten(prop, value))
    }
    const children: P.ASTExpression[] = []
    // its parts the wrapper takes as props (`ui-author`);  every attribute-less child, with no element list
    const partTags = element && this.elements!.partsOf(element)
    const isPart = (child: P.ASTJSXElement) => {
      const childTag = this.tagOf(child)
      return !partTags || partTags.includes(childTag.startsWith("ui-") ? childTag : `ui-${childTag}`)
    }
    const parts = (list: P.ASTExpression[]) => {
      for (const child of list) {
        if (
          child instanceof P.ASTJSXElement &&
          !child.attrs?.length &&
          !this.viewTags.has(child.tagName) &&
          isPart(child)
        ) {
          const inner = (child.children ?? []).filter((it) => !(it instanceof P.ASTJSXEndTag))
          if (inner.length && inner.every((it) => it instanceof P.ASTJSXElement)) parts(inner)
          else
            props.push(`${this.nameOf(this.tagOf(child).replace(/^ui-/, ""), "property")}={${this.asOneNode(inner)}}`)
        } else children.push(child)
      }
    }
    parts(node.children ?? [])
    return this.jsxTag(name, props, this.childrenDrawn(children))
  }

  /** A plain HTML element, as it is:  `class` as `className`, `for` as `htmlFor`. */
  protected htmlDrawn(node: P.ASTJSXElement): string {
    const props = this.htmlProps(this.attributesOf(node), true)
    return this.jsxTag(node.tagName, props, this.childrenDrawn(node.children ?? []))
  }

  /** `attributes` as JSX props, React's names:  only plain HTML ones, unless `every`. */
  protected htmlProps(attributes: Attribute[], every = false): string[] {
    return attributes.flatMap(({ name, value }) => {
      if (!every && name !== "class" && !isHTMLAttribute(name)) return []
      const prop = name === "class" ? "className" : name === "for" ? "htmlFor" : name
      return [this.propWritten(prop, value)]
    })
  }

  /** `<tag props>children</tag>`:  short ones on one line, else one child a line;  `<tag props />` for none. */
  protected jsxTag(tag: string, props: string[], children: string[]): string {
    let open = `<${tag}${props.map((prop) => ` ${prop}`).join("")}`
    // a prop a line, as a formatter puts them, when they're long or one takes lines of its own
    const broken = open.includes("\n") || open.length > PROPS_LINE
    if (broken) open = `<${tag}\n${indented(props.join("\n"))}\n`
    if (!children.length) return `${open}${broken ? "" : " "}/>`
    return wrapped(`${open}>`, children, `</${tag}>`)
  }

  /** A prop with its value, `prop={value}`;  a `true` one bare, `collapsed`, as React writes it. */
  protected propWritten(prop: string, value: P.ASTExpression | undefined): string {
    const written = value && this.attributeValue(value)
    return !written || written === "{true}" ? prop : `${prop}=${written}`
  }

  /**
   * An attribute's value, after its `=`:  `"text"`, `{value}`, a handler `{handleAdd}` or `{() => removeTodo(todo.id)}`.
   */
  protected attributeValue(value: P.ASTExpression): string {
    const inner = unwrapped(value)
    if (inner instanceof P.ASTMethodDefinition) return `{${this.handlerArrow(inner)}}`
    if (inner instanceof P.ASTStringLiteral && inner.quote && !/["\\\n{}]/.test(inner.value)) return `"${inner.value}"`
    if (inner instanceof P.ASTJSXLiveValue) return this.attributeValue(inner.expression)
    return `{${this.bare(inner)}}`
  }

  /** A handler, as a prop takes it:  the page's own, `handleAdd`;  else an arrow, `() => removeTodo(todo.id)`. */
  protected handlerArrow(method: P.ASTMethodDefinition): string {
    const value = returnedBy(method)
    if (value) {
      // a handler that waits is called, and not waited for:  a click goes on
      const written = this.bare(value).replace(/^await /, "")
      const called = /^(\w+)\(\)$/.exec(written)
      if (called && [...(this.frame?.members.values() ?? [])].some((it) => it.name === called[1])) return called[1]!
      return `() => ${written}`
    }
    return `() => ${this.functionBody(method)}`
  }

  /** Text children as one prop's value:  `"Asking JSONPlaceholder"`, or `{...}` for a value. */
  protected textProp(children: P.ASTExpression[]): string {
    const values = children.filter((it) => !(it instanceof P.ASTJSXEndTag))
    if (values.length === 1) {
      const only = values[0]!
      const text =
        only instanceof P.ASTJSXText ? only.value : textValue(only instanceof P.ASTJSXExpression ? only.output : only)
      if (text !== undefined && !/["\\\n{}]/.test(text)) return `"${text.trim()}"`
      return `{${this.drawn(only)}}`
    }
    return `{${this.asOneNode(values)}}`
  }

  /** `children` as ONE node, for a prop:  the one element, a fragment, or a value. */
  protected asOneNode(children: P.ASTExpression[]): string {
    return this.fragment(children)
  }

  /** `node`'s children by the slot each goes in (`in="actions"`, `slot="action"`), and the rest. */
  protected slottedChildren(node: P.ASTJSXElement): {
    slotted: Map<string, P.ASTExpression[]>
    rest: P.ASTExpression[]
  } {
    const slotted = new Map<string, P.ASTExpression[]>()
    const rest: P.ASTExpression[] = []
    for (const child of node.children ?? []) {
      const slot = this.slotOf(child)
      if (slot) slotted.set(slot, [...(slotted.get(slot) ?? []), child])
      else rest.push(child)
    }
    return { slotted, rest }
  }

  /**
   * The slot `child` goes in (`in="metadata"`):  an element's own;  an `<if>`'s, when what it draws goes in one slot,
   * both ways when it has an `<otherwise>`.  `undefined` for none.
   */
  protected slotOf(child: P.ASTExpression): string | undefined {
    let inner = unwrapped(child)
    if (inner instanceof P.ASTJSXExpression && inner.output) inner = unwrapped(inner.output)
    if (inner instanceof P.ASTJSXLiveValue) inner = unwrapped(inner.expression)
    if (inner instanceof P.ASTMethodDefinition) {
      const value = returnedBy(inner)
      return value && this.slotOf(value)
    }
    if (inner instanceof P.ASTTernaryExpression) {
      const slot = this.slotOf(inner.trueValue)
      const otherwise = unwrapped(inner.falseValue)
      const isNothing =
        otherwise instanceof P.ASTNothingLiteral ||
        (otherwise instanceof P.ASTVariableExpression && otherwise.name === "undefined")
      return slot && (isNothing || this.slotOf(inner.falseValue) === slot) ? slot : undefined
    }
    if (inner instanceof P.ASTJSXFragment) {
      const drawn = (inner.children ?? []).filter(
        (it) => !(it instanceof P.ASTJSXEndTag) && !(it instanceof P.ASTJSXText && !it.value.trim())
      )
      const slots = new Set(drawn.map((it) => this.slotOf(it)))
      return drawn.length && slots.size === 1 ? [...slots][0] : undefined
    }
    if (inner instanceof P.ASTJSXElement)
      return textValue(inner.attrs?.find((it) => it.name === "slot" || it.name === "in")?.value)
    if (isCoreCall(inner) && (inner as P.ASTScopedMethodInvocation).methodName === "drawIf") {
      const [, then, otherwise] = ((inner as P.ASTScopedMethodInvocation).args.args ?? []) as P.ASTExpression[]
      const slot = then && this.slotOf(then)
      return slot && (!otherwise || this.slotOf(otherwise) === slot) ? slot : undefined
    }
    return undefined
  }

  /** The component `map` names, imported:  its name here. */
  protected importedComponent(map: ComponentMap): string {
    // an HTML element (`code`, `div`):  written as it is, never imported
    if (isHTMLElementName(map.component)) return map.component
    if (map.from === undefined) {
      this.noteCantWrite(
        `the profile's component '${map.component}'`,
        undefined,
        "it names no module to import it from (`from`):  only an HTML element, in small letters, needs none"
      )
      return map.component
    }
    if (map.default) this.imported(map.from, `default as ${map.component}`)
    else
      this.imported(
        map.from,
        map.name && map.name !== map.component ? `${map.name} as ${map.component}` : map.component
      )
    return map.component
  }

  /**
   * Is `node` an `<icon>` drawn as the app's icon component itself (`iconTagDrawn()`):  the app ships no Spell UI, its
   * profile says how an icon looks (`layout.icon`), and its `ui` names no component for it?
   */
  protected isIconTag(node: P.ASTJSXElement, word: string): boolean {
    return word === "icon" && this.noSpellUi && !!this.profile?.layout.icon && !this.uiMapFor(node)
  }

  /**
   * `<icon name="clock outline" size="small" color="grey" />`:  the app's icon component, as `icon="..."` is
   * (`iconDrawn()`), with the profile's classes for its size and colour (`layout.icon`):
   * `<Clock className="size-3 text-muted-foreground" aria-hidden />`.
   * - No size:  the profile's `medium`, Spell UI's own.
   * - `aria-label`:  it says something, so it's kept, as an image (`role="img"`);  else hidden from a screen reader.
   * - `styled`:  the classes of its own style's declarations (`layout.styles`).
   * - A size, or a colour, the profile has no class for, or one given by a value:  left out, and said.
   * - Named by a value (`name={its icon}`):  not written yet, and said.
   */
  protected iconTagDrawn(node: P.ASTJSXElement, styled: string[]): string {
    const look = this.profile!.layout.icon!
    const attributes = this.attributesOf(node)
    const named = attributes.find((it) => it.name === "name")
    const name = named?.value && textValue(named.value)
    let component: string | undefined
    let looked: string | undefined
    if (name === undefined) {
      looked = named?.value && this.iconLookedUp(named.value)
      if (!looked) {
        this.noteCantWrite(
          "an icon named by a value",
          node,
          "the app's icons are components, one a name:  only a name the page or view holds itself (a prop, its state, a derived value) is looked up, and this one isn't"
        )
        return "null"
      }
      component = looked
    } else {
      component = this.iconComponentOf(name)
      if (!component) {
        this.warn(`The icon '${name}' is left out:  the profile's icons don't name it, and it isn't a Lucide name`)
        return ""
      }
      this.imported(this.profile?.iconsFrom ?? "lucide-react", component)
    }
    const classes: string[] = look.className ? [look.className] : []
    for (const [what, words] of [
      ["size", look.size],
      ["color", look.color]
    ] as const) {
      const attribute = attributes.find((it) => it.name === what)
      const word = attribute ? textValue(attribute.value) : what === "size" ? "medium" : undefined
      if (attribute && word === undefined) {
        this.warn(`<icon ${what}={...}>${this.whereSaid}:  a ${what} given by a value has no class, so it's left out`)
        continue
      }
      if (word === undefined) continue
      const found = words?.[word]
      if (found) classes.push(found)
      else if (attribute)
        this.warn(`<icon ${what}="${word}">:  the profile's layout has no class for it, so it's left out`)
    }
    classes.push(...styled)
    const props = classes.length ? [`className="${classes.join(" ")}"`] : []
    const label = attributes.find((it) => it.name === "aria-label")
    if (label?.value) props.push(this.propWritten("aria-label", label.value), 'role="img"')
    else props.push("aria-hidden")
    const drawn = this.jsxTag(component, props, [])
    // a name the app's icons may not have:  drawn only when it has
    return looked ? `${looked} && ${drawn}` : drawn
  }

  /**
   * An `<icon>`'s name given by a value the page or view holds itself (`name={its icon}`:  a prop, its state, a
   * derived value):  the app's icon for it, looked up by name in the export's table of the profile's `icons`
   * (`iconsFile()`), a constant above the drawing, `const Icon = ICONS[icon]`;  its name here.
   * - `undefined` for any other value (an item's, in a loop):  a constant above the drawing can't read it.
   */
  protected iconLookedUp(value: P.ASTExpression): string | undefined {
    const frame = this.frame
    if (!frame) return undefined
    // its own:  `its icon`, never an item's (`kind`, in a loop), even of the same name
    const inner = unwrapped(value)
    if (!(inner instanceof P.ASTPropertyExpression) || !isSelf(unwrapped(inner.object))) return undefined
    const written = this.bare(inner)
    if (!/^[A-Za-z_$][\w$]*$/.test(written) || ![...frame.members.values()].some((it) => it.name === written))
      return undefined
    const local = upperFirst(written) + (/icon$/i.test(written) ? "" : "Icon")
    ;(frame.icons ??= new Map()).set(local, `const ${local} = ICONS[${written}]`)
    this.imported(ICONS_MODULE, "ICONS")
    this.iconsLookedUp = true
    return local
  }

  /**
   * The export's table of the app's icons by Spell UI's names, every one of the profile's `icons`, for an icon named
   * by a value (`iconLookedUp()`):  `export const ICONS: Record<string, LucideIcon> = { clock: Clock, ... }`.
   */
  protected iconsFile(): string {
    const from = this.profile?.iconsFrom ?? "lucide-react"
    const entries = Object.entries(this.profile?.icons ?? {})
    const components = [...new Set(entries.map(([, component]) => component))].sort()
    const lucide = from === "lucide-react"
    const type = lucide ? "LucideIcon" : "ComponentType<{ className?: string }>"
    const imports = lucide
      ? [`import { ${[...components, "type LucideIcon"].join(", ")} } from "${from}"`]
      : [`import type { ComponentType } from "react"`, `import { ${components.join(", ")} } from "${from}"`]
    const key = (name: string) => (/^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name))
    return `${imports.join("\n")}

/** The design's icons, by the names its data and views hand round, as the app's:  for an icon named by a value. */
export const ICONS: Record<string, ${type}> = {
${entries.map(([name, component]) => `  ${key(name)}: ${component}`).join(",\n")}
}
`
  }

  /** An icon was named by a value somewhere:  the icons' table is written (`iconsFile()`). */
  protected iconsLookedUp = false

  /**
   * An icon, `icon="close"`, as the app's icon component:  `<X aria-hidden />`.
   * - The profile's `icons` first;  a Lucide name (`lucide:arrow-up-right`) is lucide-react's, `ArrowUpRight`.
   * - Any other:  noted, the export stops naming it.
   */
  protected iconDrawn(value: P.ASTExpression, node: P.ASTNode, classes?: string): string | undefined {
    void node
    return this.iconNamed(textValue(value), classes)
  }

  /**
   * The app's icon component for Spell's icon `name`:  the profile's `icons`, else a Lucide name's;  `undefined` for
   * neither.
   * - One of lucide-react's named as a type the export writes or imports (`Download`):  its other name, `DownloadIcon`,
   *   so the two never clash in a file.
   */
  protected iconComponentOf(name: string): string | undefined {
    const component = this.profile?.icons[name] ?? lucideComponentName(name)
    if (!component || (this.profile?.iconsFrom ?? "lucide-react") !== "lucide-react" || component.endsWith("Icon"))
      return component
    return [...this.dataTypes.values()].some((it) => it.typeName === component) ? `${component}Icon` : component
  }

  /** The app's icon named `name` in Spell (`iconDrawn()`):  `<X aria-hidden />`;  `undefined`, and said, for none. */
  protected iconNamed(name: string | undefined, classes?: string): string | undefined {
    const component = name === undefined ? undefined : this.iconComponentOf(name)
    if (!component) {
      this.warnings.push(
        `The icon '${name ?? "..."}' is left out:  the profile's icons don't name it, and it isn't a Lucide name`
      )
      return undefined
    }
    this.imported(this.profile?.iconsFrom ?? "lucide-react", component)
    return classes ? `<${component} className="${classes}" aria-hidden />` : `<${component} aria-hidden />`
  }

  /**
   * A form's control naming field `name="title"`, showing it and changing it, through the component's `bind`:
   * - a thing a page holds (`<form value={its new todo}>`):  `value={newTodo.title}`,
   *   its change `setNewTodo({ ...newTodo, title: event.target.value })`
   * - the page itself (`<form value={it}>`):  its state, `setTitle(...)`
   * - a page handed to the view (`<form value={its screen}>`):  `value={screen.section}`, `onValueChange={screen.setSection}`
   * - an item's thing, saved in a place (`<form value={it}>` on a todo):
   *   the change written at once, `updateTodo({ id: todo.id, completed: checked === true })`
   * - any other:  noted
   */
  protected boundControl(
    attribute: Attribute,
    bind: NonNullable<ComponentMap["bind"]>,
    node: P.ASTJSXElement
  ): string[] | undefined {
    const field = textValue(attribute.value)
    const form = this.drawingAt.form
    if (!field || !form || !this.frame) return undefined
    const read = bind.read
    const shown = (value: string, change: string) => [
      `${bind.value}={${value}}`,
      `${bind.onChange}={(${bind.parameter}) => ${change}}`
    ]
    const inner = unwrapped(form)
    // a page handed to the view (`<form value={its screen}>`):  its value, changed by its setter
    const page = this.handedPageOf(inner)
    if (page) {
      const setter = this.handedSetter(page, field)
      return [
        `${bind.value}={${page.name}.${this.handedField(field)}}`,
        `${bind.onChange}={${read === bind.parameter ? setter : `(${bind.parameter}) => ${setter}(${read})`}}`
      ]
    }
    if (inner instanceof P.ASTPropertyExpression) {
      const state = this.stateOf(inner)
      const split = state?.fields?.get(field)
      if (split) return shown(split.name, `${split.setter}(${read})`)
      if (state) {
        const wire = this.fieldNameFor(inner, field)
        return shown(`${state.name}.${wire}`, `${state.setter}({ ...${state.name}, ${quotedKey(wire)}: ${read} })`)
      }
    }
    if (isSelf(inner) && !this.frame.self) {
      const member = this.frame.members.get(field)
      if (member?.kind === "state") return shown(member.name, `${member.setter}(${read})`)
    }
    if (isSelf(inner) && this.frame.self) {
      const saved = this.savedOf(this.frame.typeName)
      const mutation = saved && this.mutation(saved, "update", node)
      const wire = this.fieldNameFor(inner, field)
      if (mutation)
        return shown(
          `${this.frame.self}.${wire}`,
          `${mutation}({ id: ${this.frame.self}.id, ${quotedKey(wire)}: ${read} })`
        )
    }
    this.noteCantWrite(
      `the field '${field}' of the form's value`,
      node,
      "a form edits a thing a page holds, or an item's own"
    )
    return undefined
  }

  /**
   * An element's `<failed>` and waiting (`ASTJSXElement.looking`), for the reads drawn inside it:
   * - a read that already says its own (`if that fails say ...`) needs none
   * - else:  `xError ? <p className="text-destructive">...</p> : <the element>`
   * - no read inside:  nothing can fail, so left out
   */
  protected withLooking(node: P.ASTJSXElement, drawn: string, reads: Set<ReadHook>): string {
    const failed = node.looking?.failed
    const unsaid = [...reads].filter((read) => !read.failsSaid)
    if (!failed || !unsaid.length) return drawn
    for (const read of unsaid) read.error = true
    const condition = unsaid.map((read) => `${read.shownAs ?? read.name}Error`).join(" || ")
    const said = this.drawnFailing(unsaid, () => this.failedDrawn(failed.children ?? []))
    return ternaryChain([[condition, said]], drawn)
  }

  /** What a read that failed says, `<failed>...</failed>`:  text in the profile's failed classes, else as drawn. */
  protected failedDrawn(children: P.ASTExpression[]): string {
    const values = children.filter((it) => !(it instanceof P.ASTJSXEndTag))
    const isText = values.every((it) => !(it instanceof P.ASTJSXElement))
    if (!isText) return this.fragment(values)
    const only = values.length === 1 ? values[0]! : undefined
    const text =
      only instanceof P.ASTJSXText
        ? only.value.trim()
        : textValue(only instanceof P.ASTJSXExpression ? only.output : only)
    const drawn =
      text !== undefined && this.frame?.literals
        ? [`{${this.literalMark(`t:${text}`, JSON.stringify(text), undefined, text)}}`]
        : this.childrenDrawn(values)
    return wrapped(`<p${classProp(this.profile!.layout.failed)}>`, drawn, "</p>")
  }

  ////////////////
  // ## Conditions and loops
  ////////////////

  /**
   * `<if>`, `<otherwise if>` and `<otherwise>` (`core.drawIf(condition, then, condition, then, ..., else)`):
   * `a ? <A /> : b ? <B /> : <C />`;  `a && <A />` for an `<if>` alone, `null` at the end with no `<otherwise>`.
   */
  protected ifDrawn(args: P.ASTExpression[]): string {
    const parts = args.map((it) => unwrapped(it))
    const valueOf = (method: P.ASTExpression | undefined) =>
      method instanceof P.ASTMethodDefinition ? returnedBy(method) : method
    const branches: Array<[string, string]> = []
    let at = 0
    // the conditions each branch is drawn under
    const pushed: P.ASTExpression[] = []
    try {
      for (; at + 1 < parts.length; at += 2) {
        const condition = valueOf(parts[at])
        if (!condition) return "null"
        const test = this.bare(condition)
        this.drawingAt.conditions.push(condition)
        pushed.push(condition)
        const value = valueOf(parts[at + 1])
        branches.push([test, value ? this.drawn(value) : "null"])
        this.drawingAt.conditions.pop()
        pushed.pop()
      }
      const elseValue = at < parts.length ? valueOf(parts[at]) : undefined
      const last = elseValue ? this.drawn(elseValue) : undefined
      if (!branches.length) return last ?? "null"
      // `&&` binds looser than a comparison, tighter than `?:` and `||`
      if (branches.length === 1 && last === undefined) {
        const [[test, then]] = branches as [[string, string]]
        return `${/\s(?:\?|\|\||\?\?)\s/.test(topLevelOf(test)) ? `(${test})` : test} && ${then}`
      }
      return ternaryChain(branches, last ?? "null")
    } finally {
      for (const _ of pushed) this.drawingAt.conditions.pop()
    }
  }

  /** `<for word in its words>` (`core.drawEach(list, each)`):  `words.map((word) => <span key={word}>...</span>)`. */
  protected eachDrawn(list: P.ASTExpression, each: P.ASTExpression): string {
    // a list of one made here (`its "drawn" is [its shown]`, so Spell draws it again as that changes):  what it draws,
    // once, its item named by what it is;  React draws it again anyway
    const only = this.onlyItemOf(list)
    const method = unwrapped(each)
    const value = method instanceof P.ASTMethodDefinition ? returnedBy(method) : undefined
    const variable =
      method instanceof P.ASTMethodDefinition && method.args?.[0] instanceof P.ASTVariableExpression
        ? method.args[0].name
        : undefined
    if (only && value && variable) {
      const written = this.valuesSet.get(variable)
      this.valuesSet.set(variable, this.bare(only))
      this.drawingAt.named.set(variable, only)
      try {
        return this.drawn(value)
      } finally {
        if (written === undefined) this.valuesSet.delete(variable)
        else this.valuesSet.set(variable, written)
        this.drawingAt.named.delete(variable)
      }
    }
    return this.mapped(this.listCode(list), unwrapped(each), this.itemTypeOf(list))
  }

  /** The one item of `list`, when it's a list of one made here (`[its shown]`, or a value of its own that is one). */
  protected onlyItemOf(list: P.ASTExpression): P.ASTExpression | undefined {
    const inner = this.valueOf(list)
    const items =
      inner instanceof P.ASTListExpression || inner instanceof P.ASTArrayLiteral
        ? ((inner.items ?? []) as P.ASTExpression[])
        : undefined
    return items?.length === 1 ? items[0] : undefined
  }

  /**
   * What `node` stands for, as far as it can be followed here:  a value of the page's or view's own (`its shown`), its
   * one expression;  a loop's item drawn once (`eachDrawn()`), that item;  else `node` itself.
   */
  protected valueOf(node: P.ASTExpression, seen = new Set<string>()): P.ASTExpression {
    let inner = unwrapped(node)
    while (inner instanceof P.ASTAwaitExpression) inner = unwrapped(inner.expression)
    if (inner instanceof P.ASTVariableExpression && !isSelf(inner)) {
      const named = this.drawingAt.named.get(inner.name)
      return named && !seen.has(inner.name) ? this.valueOf(named, seen.add(inner.name)) : inner
    }
    if (inner instanceof P.ASTPropertyExpression && isSelf(unwrapped(inner.object))) {
      const name = inner.property.value
      const declaration = this.frame && this.classes.get(this.frame.typeName)
      const getter = declaration && gettersOf(declaration).find((it) => it.property.value === name)
      const value = getter && returnedBy(getter.get!)
      return value && !seen.has(name) ? this.valueOf(value, seen.add(name)) : inner
    }
    return inner
  }

  /** The profile's table's column picks (`table.picks`), when it has them. */
  protected get tablePicks(): NonNullable<NonNullable<ComponentMap["table"]>["picks"]> | undefined {
    const map = this.uiMapOf("table")
    return map && "component" in map ? map.table?.picks : undefined
  }

  /**
   * A call of the design's function picking a table's columns (`table.picks.use`), its two values:  every column, and
   * the name the picks are kept by;  `undefined` for any other.
   * - A function whose first value is a list is called on it (`the shown columns of (columns as a list) in ...`):  its
   *   words say `list` there.
   */
  protected picksCallOf(node: P.ASTNode | undefined): { columns: P.ASTExpression; name: P.ASTExpression } | undefined {
    const picks = this.tablePicks
    if (!picks || !(node instanceof P.ASTMethodInvocation) || isCoreCall(node)) return undefined
    const words = node.methodName
      .replace(/\$[A-Za-z0-9]+/g, "...")
      .replace(/_+/g, " ")
      .trim()
    const args = (node.args?.args ?? []) as P.ASTExpression[]
    if (node instanceof P.ASTScopedMethodInvocation) {
      if (isSelf(unwrapped(node.thing)) || words.replace(/\blist\b/, "...") !== picks.use || args.length !== 1)
        return undefined
      return { columns: node.thing, name: args[0]! }
    }
    if (!this.functions.has(node.methodName) || words !== picks.use || args.length !== 2) return undefined
    return { columns: args[0]!, name: args[1]! }
  }

  /** A list as `.map()` is called on it:  `todos?` when it's read from a place, and so nothing until it answers. */
  protected listCode(list: P.ASTExpression): string {
    const read = this.readOf(list)
    if (!read) return this.bare(list)
    this.readsTouched?.add(read)
    return `${read.shownAs ?? read.name}?`
  }

  /**
   * `draw each card in its cards` (`core.drawItems(list)`):  each its type's component, `<CardItem card={card} />`.
   * - keyed by its id, else by its place in the list
   */
  protected itemsDrawn(list: P.ASTExpression): string {
    const itemType = this.itemTypeOf(list)
    const component = itemType && this.thingComponent(itemType, list)
    if (!component) return "null"
    const variable = this.selfName(itemType)
    // a thing with no id of its own (a country's currencies):  its place in the list
    const key = this.keyOf(variable, itemType)
    const args = key ? variable : `${variable}, index`
    return `${this.listCode(list)}.map((${args}) => <${component.name} key={${key ?? "index"}} ${component.prop}={${variable}} />)`
  }

  /** `draw it`, a thing drawn by its type's drawing (`core.drawThing(thing)`):  `<TodoItem todo={todo} />`. */
  protected thingDrawn(thing: P.ASTExpression): string {
    const inner = unwrapped(thing)
    const held =
      inner instanceof P.ASTPropertyExpression && isSelf(inner.object) && this.frame && !this.frame.self
        ? this.frame.members.get(inner.property.value)
        : undefined
    if (held?.kind === "view") return this.heldViewDrawn(held.held!)
    // a view or a page made where it's drawn, `draw (a new page top with title = "Films")`:  its component
    if (inner instanceof P.ASTNewInstanceExpression) {
      const declaration = this.classes.get(inner.type.name)
      const kind = declaration && this.componentKind(declaration)
      if (kind === "view" || kind === "page") return this.heldViewDrawn(inner)
    }
    const typeName =
      (inner instanceof P.ASTVariableExpression && this.drawingAt.loops.get(inner.name)) || this.kindOf(thing)
    const component = typeName && this.thingComponent(typeName, thing)
    if (!component) return "null"
    return `<${component.name} ${component.prop}={${this.bare(thing)}} />`
  }

  /**
   * What `when creating it` sets its properties to, by Spell's name, when that's all it does:
   * `set its region to "Europe"`, its state's `useState("Europe")`;  `undefined` for none, or one that does more.
   */
  protected startsSetBy(actions: P.ASTPropertyDefinition[]): Map<string, P.ASTExpression> | undefined {
    const create = actions.find((it) => this.nameOf(it.property.value) === "create")
    if (!create || create.method?.args?.length) return undefined
    const starts = new Map<string, P.ASTExpression>()
    for (const statement of create.method!.body.statements ?? []) {
      if (statement instanceof P.ASTBlankLine || statement instanceof P.ASTComment) continue
      const thing = statement instanceof P.ASTAssignmentStatement ? unwrapped(statement.thing) : undefined
      if (
        !(thing instanceof P.ASTPropertyExpression) ||
        !isSelf(thing.object) ||
        (statement as P.ASTAssignmentStatement).isNewVariable
      )
        return undefined
      starts.set(thing.property.value, (statement as P.ASTAssignmentStatement).value)
    }
    return starts.size ? starts : undefined
  }

  /**
   * A view a page holds, `"counter" is a new counter`, drawn (`draw the counter`):
   * its component, what it was made with its props, `<Counter />`;
   * a state it starts as it's given, as its `initial` prop.
   */
  protected heldViewDrawn(made: P.ASTNewInstanceExpression): string {
    const typeName = made.type.name
    const declaration = this.classes.get(typeName)
    const isPage = !!declaration && this.componentKind(declaration) === "page"
    const name = this.componentName(typeName, isPage ? "page" : "view", declaration)
    if (!isPage) this.imported(`@component:${name}`, name)
    else if (this.profile?.app.page.export === "named function") this.imported(`@page:${name}`, name)
    else this.imported(`@page:${name}`, `default as ${name}`)
    const changed = declaration ? this.changedBy(declaration) : new Set<string>()
    const props: string[] = []
    for (const property of made.props?.properties ?? []) {
      if (!(property instanceof P.ASTObjectLiteralProperty) || !property.value) continue
      const spellName = property.property.value
      // its name on the page (`"counter" is ...`):  React's component needs none
      if (spellName === "id") continue
      const prop = this.nameOf(spellName, "property")
      props.push(`${changed.has(spellName) ? initialName(prop) : prop}=${this.attributeValue(property.value)}`)
    }
    return this.jsxTag(name, props, [])
  }

  /**
   * The view `property` of a page holds, made as the page starts:  `"counter" is a new counter`;
   * or another page it shows (`"github" is a new github page`), drawn as that page's component.
   */
  protected heldView(property: P.ASTReactiveProperty): P.ASTNewInstanceExpression | undefined {
    const made = property.initializer && unwrapped(property.initializer)
    if (!(made instanceof P.ASTNewInstanceExpression)) return undefined
    const declaration = this.classes.get(made.type.name)
    const kind = declaration && this.componentKind(declaration)
    return kind === "view" || kind === "page" ? made : undefined
  }

  /**
   * The properties a type changes itself, by Spell's name:  its state, when it's a view.
   * - set by its own steps (`set the count to ...`, `clear the input`), or a list of its own changed (`add ... to its cities`)
   * - a field of a form on itself (`<form value={it}>`'s `<input name="name">`)
   */
  protected changedBy(declaration: P.ASTClassDeclaration): Set<string> {
    const changed = new Set<string>()
    const ownProperty = (node: P.ASTExpression | undefined) => {
      let inner = node && unwrapped(node)
      while (inner instanceof P.ASTPropertyExpression && !isSelf(inner.object)) inner = unwrapped(inner.object)
      return inner instanceof P.ASTPropertyExpression ? inner.property.value : undefined
    }
    const forms: P.ASTJSXElement[] = []
    forEachNode(membersOf(declaration), (node) => {
      if (node instanceof P.ASTAssignmentStatement && !node.isNewVariable) {
        const name = ownProperty(node.thing)
        if (name) changed.add(name)
      } else if (isCoreCall(node) && LIST_CHANGES.has((node as P.ASTScopedMethodInvocation).methodName)) {
        const name = ownProperty((node as P.ASTScopedMethodInvocation).args.args?.[0])
        if (name) changed.add(name)
      } else if (node instanceof P.ASTJSXElement && /^(?:ui-)?form$/.test(node.tagName)) {
        const value = node.attrs?.find((it) => it.name === "value")?.value
        if (value && isSelf(value)) forms.push(node)
      }
    })
    forEachNode(forms, (node) => {
      if (!(node instanceof P.ASTJSXElement)) return
      const field = textValue(node.attrs?.find((it) => it.name === "name")?.value)
      if (field) changed.add(field)
    })
    // a control outside any form naming one of its own values (`<tabs name="tab">`), through the profile's `bind`
    const inForms = new Set<P.ASTNode>()
    forEachNode(membersOf(declaration), (node) => {
      if (node instanceof P.ASTJSXElement && /^(?:ui-)?form$/.test(node.tagName))
        forEachNode(node.children ?? [], (inner) => void inForms.add(inner))
    })
    forEachNode(membersOf(declaration), (node) => {
      if (!(node instanceof P.ASTJSXElement) || inForms.has(node)) return
      const field = textValue(node.attrs?.find((it) => it.name === "name")?.value)
      const map = field && this.uiMapFor(node)
      if (map && "component" in map && map.bind) changed.add(field)
    })
    return changed
  }

  /** The component a thing of `typeName` is drawn by, and the prop it takes it as;  noted when it has none. */
  protected thingComponent(typeName: string, node: P.ASTNode): { name: string; prop: string } | undefined {
    const declaration = this.classes.get(typeName)
    const kind = declaration && this.componentKind(declaration)
    if (kind === "item") {
      const name = this.componentName(typeName, "item")
      this.imported(`@component:${name}`, name)
      return { name, prop: this.selfName(typeName) }
    }
    this.noteCantWrite(
      `a '${typeName}' drawn by its type's drawing`,
      node,
      "only a thing read from a place draws by itself so far"
    )
    return undefined
  }

  /**
   * `list.map((item) => ...)`, `each` its function, the item's type `itemType`:  the root of what each draws
   * gets a `key` (`keyOf()`).
   */
  protected mapped(list: string, each: P.ASTExpression, itemType: string | undefined): string {
    if (!(each instanceof P.ASTMethodDefinition)) return `${list}.map(${this.bare(each)})`
    const variable = each.args?.[0] instanceof P.ASTVariableExpression ? each.args[0].name : "item"
    const name = this.nameOf(variable, "variable")
    const value = returnedBy(each)
    if (!value) return "null"
    if (itemType) this.drawingAt.loops.set(variable, itemType)
    const shown = itemType && this.dataTypes.get(itemType)
    try {
      const drawn = this.drawn(value)
      // its words drawn, for the page's test to find:  one of its fields read here, or its item's own drawing;  not
      // a thing only handed on whole (`<SystemCard entry={entry} />`), or only what it holds drawn
      const item = shown && this.componentName(itemType!, "item")
      if (shown && (new RegExp(`\\b${name}\\??\\.[A-Za-z_$]`).test(drawn) || drawn.startsWith(`<${item}`)))
        this.frame?.shows?.add(shown.typeName)
      const key = this.keyOf(name, itemType)
      return `${list}.map((${name}${key ? "" : ", index"}) => ${keyed(drawn, key ?? "index", (it) => this.imported("react", it))})`
    } finally {
      this.drawingAt.loops.delete(variable)
    }
  }

  /**
   * What tells an item drawn in a list from the rest, its `key`:  a saved thing's id, a thing's field its server
   * calls `id` (`its "node id" is text, stored as "id"`), text itself;  else its index.
   */
  protected keyOf(variable: string, itemType: string | undefined): string | undefined {
    const type = itemType ? this.dataTypes.get(itemType) : undefined
    if (type?.hasId) return `${variable}.${this.idNameOf(itemType!)}`
    const fromServer = !!type && (type.isSaved || type.style !== undefined)
    const idField = fromServer ? type.fields.find((it) => it.wireName === "id") : undefined
    if (idField) return `${variable}.${idField.wireName}`
    if (type) return undefined
    if (!itemType || /^(?:text|number)$/.test(itemType)) return variable
    return undefined
  }

  /** The type of the things list `node` holds:  `Card`, `text`. */
  protected itemTypeOf(node: P.ASTExpression): string | undefined {
    const inner = unwrapped(node)
    const read = this.readOf(inner, false)
    if (read) return read.itemType
    if (inner instanceof P.ASTPropertyExpression) {
      const object = unwrapped(inner.object)
      const owner = isSelf(object)
        ? this.frame?.typeName
        : ((object instanceof P.ASTVariableExpression ? this.drawingAt.loops.get(object.name) : undefined) ??
          this.kindOf(inner.object))
      const item = owner ? this.memberItemType(owner, inner.property.value) : undefined
      if (item) return item
    }
    const kind = this.kindOf(node)
    return (kind && P.itemTypeOf(kind)) || undefined
  }

  /**
   * The type of the things member `name` of type `owner` lists:  a property's declared (`a list of status nodes`), or
   * a derived value's, from what it returns:  a list it made (`set found to a new list of queue lines`, ...,
   * `return found`), another list looked through or sorted (`incidents in its incidents where ...`), another's member
   * (`return its report's open incidents`).
   */
  protected memberItemType(owner: string, name: string, seen = new Set<string>()): string | undefined {
    const key = `${owner}.${name}`
    if (seen.has(key)) return undefined
    seen.add(key)
    const property = this.project.propertyOf(owner, name)
    const item = property?.check && objectText(property.check, "itemType")
    if (item) return item
    const declaration = this.classes.get(owner) ?? this.everyClass.get(owner)
    const getter =
      declaration &&
      membersOf(declaration).find(
        (it): it is P.ASTPropertyDefinition => it instanceof P.ASTPropertyDefinition && it.property.value === name
      )
    if (!getter?.get) return undefined
    const made = madeListItemType(getter.get)
    if (made) return made
    const returned: P.ASTExpression[] = []
    const value = returnedBy(getter.get)
    if (value) returned.push(value)
    else
      forEachNode([getter.get.body], (node) => {
        if (node instanceof P.ASTReturnStatement && node.value) returned.push(node.value)
      })
    for (const each of returned) {
      const found = this.listItemTypeIn(each, owner, seen)
      if (found) return found
    }
    return undefined
  }

  /** The type of the things list value `node` holds, read inside type `self`:  see `memberItemType()`. */
  protected listItemTypeIn(node: P.ASTExpression, self: string, seen: Set<string>): string | undefined {
    let inner = unwrapped(node)
    while (inner instanceof P.ASTAwaitExpression) inner = unwrapped(inner.expression)
    if (inner instanceof P.ASTPropertyExpression) {
      const object = unwrapped(inner.object)
      const owner = isSelf(object) ? self : this.kindOf(inner.object)
      return owner ? this.memberItemType(owner, inner.property.value, seen) : undefined
    }
    if (isCoreCall(inner) && LIST_IN_HAND.has((inner as P.ASTScopedMethodInvocation).methodName)) {
      const [first] = ((inner as P.ASTScopedMethodInvocation).args.args ?? []) as P.ASTExpression[]
      return first ? this.listItemTypeIn(first, self, seen) : undefined
    }
    if (inner instanceof P.ASTNewInstanceExpression && inner.type.name === "List" && inner.props)
      return objectText(inner.props, "instanceType")
    return undefined
  }

  ////////////////
  // ## Reads
  ////////////////

  /**
   * A list read from a place, drawn (`for todo in its todos`, `while waiting: ...`, `if that fails say ...`;
   * `core.drawRead(list, each, { waiting, failedSay, failed, empty, items })`):
   * - `todosLoading ? <Loader /> : todosError ? <p>...</p> : todos?.map((todo) => <TodoItem ... />)`
   * - a read that waits on another (`its person's posts`) waits for it too:  `!person || postsLoading ? ...`
   * - shown in a table (`show them in: <table>`):  the profile's table component (`tableDrawn()`)
   * - a list a page holds, not read:  its `.map()`, alone
   */
  protected readDrawn(call: P.ASTScopedMethodInvocation, args: P.ASTExpression[]): string {
    const [listMethod, each, options] = args.map((it) => unwrapped(it))
    const list = listMethod instanceof P.ASTMethodDefinition ? returnedBy(listMethod) : listMethod
    if (!list) return "null"
    const read = this.readOf(list)
    const said = new Map<string, P.ASTExpression>()
    if (options instanceof P.ASTObjectLiteral) {
      for (const property of options.properties ?? []) {
        if (!(property instanceof P.ASTObjectLiteralProperty) || !property.value) continue
        const value = unwrapped(property.value)
        const returned = value instanceof P.ASTMethodDefinition ? returnedBy(value) : value
        if (returned) said.set(property.property.value, returned)
      }
    }
    const listCode = read ? (read.shownAs ?? read.name) : this.bare(list)
    const itemType = read?.itemType ?? this.itemTypeOf(list)
    if (read) {
      this.readsTouched?.add(read)
      if (said.has("failedSay") || said.has("failed")) read.failsSaid = true
    }
    const table = said.get("items")
    if (table instanceof P.ASTJSXElement && this.tagOf(table).replace(/^ui-/, "") === "table" && each)
      return this.tableDrawn(call, listCode, read, each, itemType, said)
    // a list of one made here (`its "drawn" is [its shown]`), its item a value that waits:  drawn once, as `eachDrawn()`
    // draws one;  what it draws waits on that value's read itself
    if (!read && each && this.onlyItemOf(list)) return this.eachDrawn(list, each)
    const drawn = each ? this.mapped(read ? `${listCode}?` : listCode, each, itemType) : listCode
    const branches: Array<[string, string]> = []
    if (read && said.has("waiting")) {
      read.loading = true
      const waits = read.waitsOn ? `!${read.waitsOn} || ` : ""
      branches.push([`${waits}${listCode}Loading`, this.drawn(said.get("waiting")!)])
    }
    if (read && (said.has("failedSay") || said.has("failed"))) {
      read.error = true
      const failed = said.get("failed")
      branches.push([
        `${listCode}Error`,
        this.drawnFailing(read, () => (failed ? this.drawn(failed) : this.failedDrawn([said.get("failedSay")!])))
      ])
    }
    if (said.has("empty")) branches.push([`!${listCode}?.length`, this.drawn(said.get("empty")!)])
    return branches.length ? ternaryChain(branches, drawn) : drawn
  }

  /**
   * A list shown in a table (`for country in its countries`, `<cell "Country">...</cell>`, `show them in: <table>`):
   * the profile's table component, a column a cell, `{ id, header, cell: (country) => ... }`.
   */
  protected tableDrawn(
    call: P.ASTScopedMethodInvocation,
    list: string,
    read: ReadHook | undefined,
    each: P.ASTExpression,
    itemType: string | undefined,
    said: Map<string, P.ASTExpression>
  ): string {
    const map = this.uiMapOf("table")
    if (!map || !("component" in map) || !map.table) {
      this.noteCantWrite(
        "a list shown in a table",
        call,
        "the profile names no table component (`ui.table`, with `table`)"
      )
      return "null"
    }
    const table = map.table
    const name = this.importedComponent(map)
    const method = unwrapped(each)
    const variable =
      method instanceof P.ASTMethodDefinition && method.args?.[0] instanceof P.ASTVariableExpression
        ? method.args[0].name
        : "row"
    const row = this.nameOf(variable, "variable")
    const cells = method instanceof P.ASTMethodDefinition ? returnedBy(method) : undefined
    const elements = (cells instanceof P.ASTJSXFragment ? (cells.children ?? []) : cells ? [cells] : []).filter(
      (it): it is P.ASTJSXElement => it instanceof P.ASTJSXElement && this.tagOf(it).replace(/^ui-/, "") === "cell"
    )
    // cells drawn in a loop of their own (`<for column in picked><cell ...>`):  its columns are known only as it runs;
    // a table that picks its columns itself (`table.picks`) takes every column the design's pick is made from, else
    // the table component takes them as written
    const looped = (cells instanceof P.ASTJSXFragment ? (cells.children ?? []) : cells ? [cells] : []).find((it) => {
      const inner = unwrapped(it instanceof P.ASTJSXExpression && it.output ? it.output : it)
      return isCoreCall(inner) && /^draw(?:Each|Read)$/.test((inner as P.ASTScopedMethodInvocation).methodName)
    })
    const picks = looped ? this.columnsPicked(looped) : undefined
    if (looped && !picks) {
      this.noteCantWrite(
        "a table's cells drawn in a loop",
        looped,
        table.picks
          ? `its columns are known only as it runs, and they aren't the columns '${table.picks.use}' picks (\`table.picks\`)`
          : "its columns are known only as it runs, and the profile's table takes its columns as written (`ui.table`)"
      )
      return "null"
    }
    // the app's type of a column (`columnsType`):  the columns a memo, each cell typed by it
    const columnsType = table.columnsType && itemType && this.frame?.columns ? table.columnsType : undefined
    const typed = itemType && !columnsType ? `: ${this.plainType(itemType)}` : ""
    const idOf = (title: string) =>
      table.ids === "snake"
        ? title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "_")
            .replace(/^_|_$/g, "")
        : title
    if (itemType) this.drawingAt.loops.set(variable, itemType)
    // a cell's text is part of its line:  a `<span>`, never a paragraph
    const cellDrawn = (cell: P.ASTJSXElement) => {
      const outer = this.onItsOwnLine
      this.onItsOwnLine = false
      try {
        return this.fragment(cell.children ?? [])
      } finally {
        this.onItsOwnLine = outer
      }
    }
    let columns: string[]
    try {
      columns = picks
        ? [this.pickedColumns(picks, (cell) => `cell: (${row}${typed}) => ${cellDrawn(cell)}`)]
        : elements.map((cell) => {
            const title =
              this.attributesOf(cell)
                .map((it) => textValue(it.value))
                .find((it) => it !== undefined && it !== "") ?? ""
            return `{ id: ${JSON.stringify(idOf(title))}, header: ${JSON.stringify(title)}, cell: (${row}${typed}) => ${cellDrawn(cell)} }`
          })
    } finally {
      this.drawingAt.loops.delete(variable)
    }
    // picked:  every column, made as it runs;  else each written out
    const listed = (it: string[]) => (picks ? it[0]! : `[\n${indented(it.join(",\n"))}\n]`)
    let columnsProp = `{${listed(columns)}}`
    if (columnsType) {
      const type = columnsType.name ?? columnsType.type
      this.imported(columnsType.from, `type ${columnsType.name ? `${columnsType.name} as ${columnsType.type}` : type}`)
      let memo = `${row}Columns`
      for (let n = 2; this.frame!.columns!.some((it) => it.startsWith(`const ${memo} =`)); n++)
        memo = `${row}Columns${n}`
      // picked:  the page's or view's own values the columns written read (not what only a cell's attributes, never
      // written, read:  its kept width);  else those the design's cells read
      const deps = picks
        ? this.depsWritten(listed(columns))
        : method instanceof P.ASTMethodDefinition
          ? this.depsOf(method, this.frame!)
          : []
      this.frame!.columns!.push(
        `const ${memo} = useMemo<${columnsType.type}<${this.plainType(itemType!)}>[]>(() => ${listed(columns)}, [${deps.join(", ")}])`
      )
      columnsProp = `{${memo}}`
    }
    const props = [
      ...(table.label ? [`${table.label}=${this.quoted(this.tableLabelOf(said.get("items"), list))}`] : []),
      ...(picks && table.picks ? [`${table.picks.keptIn}={${this.bare(picks.name)}}`] : []),
      `${table.columns}=${columnsProp}`,
      `${table.rows}={${list}${read ? " ?? []" : ""}}`
    ]
    // the columns picked from:  those not unticked show from the start
    if (picks && table.shown) props.push(`${table.shown}={${this.shownPicked(picks)}}`)
    // every column the design draws shows from the start, where the table would hide some until they're picked
    else if (table.shown && this.frame?.constants) {
      const ids = elements.map((cell) =>
        JSON.stringify(
          idOf(
            this.attributesOf(cell)
              .map((it) => textValue(it.value))
              .find((it) => it !== undefined && it !== "") ?? ""
          )
        )
      )
      // named after what a row is:  `TICKET_COLUMN_IDS`
      const constant = `${constantName(row) || "TABLE"}_COLUMN_IDS`
      this.frame.constants.set(constant, `const ${constant} = [${ids.join(", ")}]`)
      props.push(`${table.shown}={${constant}}`)
    }
    // the table's own attributes the profile maps (`props`):  `resizable-columns` as `resizableColumns`
    props.push(...this.tableProps(map, said.get("items")))
    // each row told apart by its id;  a thing with none (a read-only server's, I5) by its place in the list
    if (table.rowId && itemType && this.dataTypes.get(itemType)?.hasId) {
      const id = `${row}.${this.idNameOf(itemType)}`
      props.push(`${table.rowId}={(${row}) => ${this.profile?.data.idType === "string" ? id : `String(${id})`}}`)
    } else if (table.rowId && itemType && this.dataTypes.get(itemType)?.isSaved)
      props.push(`${table.rowId}={(${row}) => String(${read ? `(${list} ?? [])` : list}.indexOf(${row}))}`)
    // waiting drawn (`while waiting: ...`) or only said how (`loading="skeleton"`):  the table's own loading
    if (read && (said.has("waiting") || said.has("waitingSay")) && table.loading) {
      read.loading = true
      props.push(`${table.loading}={${read.waitsOn ? `!${read.waitsOn} || ` : ""}${read.shownAs ?? read.name}Loading}`)
    }
    // what it says when its read fails:  words (`if that fails say "..."`, a `<failed>` of one text) in its own box;
    // a `<failed>` that draws more, in place of the table
    const failed = said.get("failedSay")
    const failedDrawn = said.get("failed")
    let instead: string | undefined
    if (read && failedDrawn && this.wordsOf(failedDrawn) === undefined) {
      read.error = true
      read.failsSaid = true
      instead = this.drawnFailing(read, () => this.drawn(failedDrawn))
    } else if (read && (failed || failedDrawn) && table.error) {
      read.error = true
      read.failsSaid = true
      const says = failed ? this.bare(failed) : this.stateSaid(failedDrawn!)
      props.push(`${table.error}={${read.shownAs ?? read.name}Error ? ${says} : undefined}`)
    }
    // what it says with nothing to show:  `<empty>`'s
    const empty = said.get("empty") ?? said.get("none")
    if (empty && table.empty) props.push(`${table.empty}=${this.stateSaid(empty, true)}`)
    const drawn = this.jsxTag(name, props, [])
    return instead && read ? ternaryChain([[`${read.shownAs ?? read.name}Error`, instead]], drawn) : drawn
  }

  /**
   * The columns a table's cell loop draws (`<for column in picked><cell ...>`), when they're the design's pick
   * (`table.picks`):  the list the loop runs over, the two values the pick is made with, the loop's variable, its one
   * cell, and what a column is;  `undefined` when they aren't, or can't be followed there.
   * - Followed through the page's or view's own values and a loop drawn once (`valueOf()`):  `picked`, of
   *   `<for picked in its drawn>`, `its drawn` being `[its shown]` and `its shown` the pick.
   */
  protected columnsPicked(looped: P.ASTExpression): PickedColumns | undefined {
    const inner = unwrapped(looped instanceof P.ASTJSXExpression && looped.output ? looped.output : looped)
    if (!this.tablePicks || !isCoreCall(inner)) return undefined
    const called = (inner as P.ASTScopedMethodInvocation).methodName
    if (called !== "drawEach" && called !== "drawRead") return undefined
    const [listed, each] = ((inner as P.ASTScopedMethodInvocation).args.args ?? []) as P.ASTExpression[]
    // a loop over what waits (`core.drawRead()`) is handed its list as a function returning it
    const list = listed instanceof P.ASTMethodDefinition ? returnedBy(listed) : listed
    const method = each && unwrapped(each)
    if (!list || !(method instanceof P.ASTMethodDefinition) || !(method.args?.[0] instanceof P.ASTVariableExpression))
      return undefined
    const call = this.picksCallOf(this.valueOf(list))
    const value = returnedBy(method)
    const drawn = (value instanceof P.ASTJSXFragment ? (value.children ?? []) : value ? [value] : []).filter(
      (it) => !(it instanceof P.ASTJSXEndTag) && !(it instanceof P.ASTJSXText && !it.value.trim())
    )
    const [cell] = drawn
    if (!call || drawn.length !== 1 || !(cell instanceof P.ASTJSXElement) || this.tagOf(cell).replace(/^ui-/, "") !== "cell")
      return undefined
    return { list, ...call, variable: method.args[0].name, cell, itemType: this.itemTypeOf(call.columns) }
  }

  /**
   * Every column picked from, each `{ id, header, cell }`, as it runs:
   * `shown.map((column) => ({ id: column.property, header: column.title, cell: (row) => ... }))`.
   * - `cell`:  the column's `cell: ...`, its cell drawn while the loop's column is known.
   */
  protected pickedColumns(picked: PickedColumns, cell: (cell: P.ASTJSXElement) => string): string {
    const { column } = this.tablePicks!
    const name = this.nameOf(picked.variable, "variable")
    if (picked.itemType) this.drawingAt.loops.set(picked.variable, picked.itemType)
    try {
      const fields = `id: ${name}.${this.pickedField(picked, column.id)}, header: ${name}.${this.pickedField(picked, column.header)}`
      return `${this.bare(picked.list)}.map((${name}) => ({ ${fields}, ${cell(picked.cell)} }))`
    } finally {
      this.drawingAt.loops.delete(picked.variable)
    }
  }

  /** The ids of the columns picked from that show from the start:  each not unticked (`picks.column.hidden`). */
  protected shownPicked(picked: PickedColumns): string {
    const { column } = this.tablePicks!
    const name = this.nameOf(picked.variable, "variable")
    const hidden = column.hidden ? `.filter((${name}) => !${name}.${this.pickedField(picked, column.hidden)})` : ""
    return `${this.bare(picked.list)}${hidden}.map((${name}) => ${name}.${this.pickedField(picked, column.id)})`
  }

  /** A column's field, by Spell's name (`property`), as what a column is calls it. */
  protected pickedField(picked: PickedColumns, spellName: string): string {
    const field = picked.itemType
      ? this.dataTypes.get(picked.itemType)?.fields.find((it) => it.spellName === spellName)
      : undefined
    return field?.wireName ?? this.nameOf(spellName, "property")
  }

  /**
   * The props a table drawn from a list (`tableDrawn()`) takes from its `<table>`'s own attributes, as the profile's
   * table maps them (`props`):  `resizable-columns` as `resizableColumns`;  its events the table handles itself
   * (`table.picks.keeps`) are left out, and said.
   */
  protected tableProps(map: ComponentMap, shownIn: P.ASTExpression | undefined): string[] {
    const element = shownIn && unwrapped(shownIn)
    if (!(element instanceof P.ASTJSXElement)) return []
    const props: string[] = []
    for (const { name, value } of this.attributesOf(element)) {
      const event = uiEventOf(name)
      if (event && this.tablePicks?.keeps?.includes(event)) {
        this.warn(`<table ${name}>${this.whereSaid}:  left out, as the app's table handles it itself`)
        continue
      }
      const prop = map.props?.[name]
      if (!prop) continue
      // a bare attribute (`resizable-columns`):  a bare prop
      const inner = value && unwrapped(value)
      const bare = !inner || (inner instanceof P.ASTBooleanLiteral && inner.value)
      const text = bare ? undefined : textValue(inner)
      props.push(bare ? prop : text !== undefined ? `${prop}=${this.quoted(text)}` : `${prop}={${this.bare(inner)}}`)
    }
    return props
  }

  /** What a table's state (`<empty>`, `<failed>`) says when it's one text alone, its words;  else `undefined`. */
  protected wordsOf(node: P.ASTExpression): string | undefined {
    const inner = unwrapped(node)
    const children =
      inner instanceof P.ASTJSXElement &&
      !(inner instanceof P.ASTJSXFragment) &&
      this.tagOf(inner).replace(/^ui-/, "") === "text"
        ? (inner.children ?? []).filter((it) => !(it instanceof P.ASTJSXEndTag))
        : []
    const only = children.length === 1 ? children[0]! : undefined
    return only instanceof P.ASTJSXText
      ? only.value.trim()
      : only
        ? textValue(only instanceof P.ASTJSXExpression ? only.output : only)
        : undefined
  }

  /**
   * What a table says in one of its states (`<empty>`, `<failed>`):  its words alone when it's one text
   * (`<text color="grey">The queue is clear.</text>`, as the table's own component styles what it's handed),
   * else as drawn.
   * - `asProp`:  as a prop's whole value, `"The queue is clear."` or `{...}`;  else as a value.
   */
  protected stateSaid(node: P.ASTExpression, asProp = false): string {
    const text = this.wordsOf(node)
    if (text !== undefined) {
      const quoted = this.quoted(text)
      return asProp ? (/["\\\n{}]/.test(text) ? `{${quoted}}` : `"${text}"`) : quoted
    }
    const outer = this.onItsOwnLine
    this.onItsOwnLine = false
    try {
      const drawn = this.drawn(node)
      return asProp ? `{${drawn}}` : drawn
    } finally {
      this.onItsOwnLine = outer
    }
  }

  /** A thing's id as its type has it:  `id`, or for one of the app's own types its place's name for it, `ticket_no`. */
  protected idNameOf(typeName: string): string {
    return this.dataTypes.get(typeName)?.fields.find((it) => it.spellName === "id")?.wireName ?? "id"
  }

  /** A table's name for a screen reader:  its own `aria-label`, else its list's, `countries` => `Countries`. */
  protected tableLabelOf(shownIn: P.ASTExpression | undefined, list: string): string {
    const element = shownIn && unwrapped(shownIn)
    const label =
      element instanceof P.ASTJSXElement
        ? this.attributesOf(element)
            .filter((it) => it.name === "aria-label")
            .map((it) => textValue(it.value))[0]
        : undefined
    if (label) return label
    const words = /^[A-Za-z_$][\w$]*$/.test(list) ? list.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase() : ""
    return upperFirst(words || "rows")
  }

  /**
   * The read `node` makes of a place, as one of this component's hooks;  `undefined` when it reads none.
   * - a page's getter that reads one (`its todos`):  its hook, noted by `readGetter()`
   * - a list under a thing read from a place (`its person's posts`, `its comments` in a post's drawing):
   *   its own hook, waiting for the thing when that's a read too (`skip: !person`)
   * - one under a loop's thing:  noted, as a hook can't be called in a loop;  a type's own drawing reads its own
   * - `note`:  add a hook for one not seen before
   */
  protected readOf(node: P.ASTExpression, note = true): ReadHook | undefined {
    const frame = this.frame
    let inner = unwrapped(node)
    while (inner instanceof P.ASTAwaitExpression) inner = unwrapped(inner.expression)
    // a read made where it's drawn, `<for recipe in every recipe>`:  a hook of the component's
    if (
      frame?.reads &&
      !this.handlerMethod &&
      isCoreCall(inner) &&
      READS.has((inner as P.ASTScopedMethodInvocation).methodName)
    )
      return this.componentRead(inner as P.ASTScopedMethodInvocation)
    if (!frame?.reads || !(inner instanceof P.ASTPropertyExpression)) return undefined
    if (isSelf(inner.object) && !frame.self) return frame.reads.get(inner.property.value)
    const ownerKind = isSelf(inner.object) ? frame.typeName : this.kindOf(inner.object)
    const owner = ownerKind && this.savedOf(ownerKind)
    const field = this.nameOf(inner.property.value, "property")
    if (!owner || !this.data?.listUnderPath(owner, field)) return undefined
    const ownerCode = this.bare(inner.object)
    const key = `${ownerCode}.${field}`
    const known = frame.reads.get(key)
    if (known || !note) return known
    const root = rootVariableOf(inner.object)
    if (root && this.drawingAt.loops.has(root)) {
      this.noteCantWrite(
        `'${inner.property.value}', read inside a loop`,
        node,
        "a hook can't be called in a loop:  draw each one with its type's own drawing, which reads it"
      )
      return undefined
    }
    const property = this.project.propertyOf(ownerKind, inner.property.value)
    // a list under it (`its posts`), or one thing of its own (`its profile`, `loaded from "/users/{id}/profile"`)
    const listed = property?.check && objectText(property.check, "itemType")
    const itemKind = listed ?? (property?.check && objectText(property.check, "type"))
    const item = itemKind && this.savedOf(itemKind)
    const hook = item && this.data.readListUnder(owner, field, item, !listed)
    if (!hook || !item) {
      this.noteCantWrite(`the place '${owner.place}'`, node, PLACE_WHY)
      return undefined
    }
    const ownerRead = isSelf(inner.object) ? undefined : this.readOf(inner.object, false)
    const name = isSelf(inner.object) ? field : `${ownerCode.replace(/\W/g, "")}${upperFirst(field)}`
    const idNamed = this.data.idNamed(owner) ?? "id"
    const noId = this.data.idType === "string" ? '""' : "0"
    // under a thing read by an id the component holds:  read by that id, at once, as the thing is
    const read: ReadHook = {
      name,
      hook,
      args: ownerRead?.byId ?? (ownerRead ? `${ownerRead.name}?.${idNamed} ?? ${noId}` : `${ownerCode}.${idNamed}`),
      place: owner.place,
      itemType: itemKind,
      ...(ownerRead && !ownerRead.byId && { waitsOn: ownerRead.name })
    }
    frame.reads.set(key, read)
    return read
  }

  /**
   * SIDE EFFECT:  notes a getter that is what a thing the component reads loads from an address of its own
   * (`its "profile" is its user's profile`, the user read by its id, its profile `loaded from "/users/{id}/profile"`):
   * one of its hooks, named for the getter, read by the same id as the thing (`readOf()`).
   * - `false` for any other getter.
   */
  protected readUnderGetter(getter: P.ASTPropertyDefinition, frame: Frame): boolean {
    let value = returnedBy(getter.get!)
    while (value instanceof P.ASTParenthesizedExpression) value = value.expression
    if (!(value instanceof P.ASTPropertyExpression) || isSelf(value.object) || !this.readOf(value.object, false))
      return false
    const read = this.readOf(value)
    if (!read) return false
    const key = [...frame.reads!].find(([, it]) => it === read)?.[0]
    if (key !== undefined) frame.reads!.delete(key)
    frame.reads!.set(getter.property.value, { ...read, name: frame.members.get(getter.property.value)!.name })
    return true
  }

  /**
   * SIDE EFFECT:  notes a page's getter that reads a place (`its "todos" is every todo where its user id is 1`)
   * as one of its hooks:
   * - one thing by its id (`core.savedThingWithId()`):  `useGetTodoQuery(id)`
   * - every thing (`core.savedThings()`), the server filtering where it says it filters by that field:
   *   `useGetTodosQuery({ userId: 1 })`;  filtered here where it doesn't, `all.filter(...)` in a `useMemo()`
   * - any other read:  `false`, so it's written as a derived value, each read in it a hook of its own (`componentRead()`)
   */
  protected readGetter(declaration: P.ASTClassDeclaration, getter: P.ASTPropertyDefinition, frame: Frame): boolean {
    const looked = readLookedThrough(getter.get!)
    if (looked) {
      this.readLookedThrough(declaration, getter, frame, looked)
      return true
    }
    // values set first (`set wanted to its instance's id`):  each written where it's used, as the hook is called
    // before any line of the getter's could be
    const first = valuesThenReturned(getter.get!)
    const call = first ? readCallIn(first.returned) : readCallOf(getter.get!)
    if (!first || !call) return this.readGetterOf(declaration, getter, frame, call)
    const previous = new Map(this.valuesSet)
    try {
      for (const { name, value } of first.values) this.valuesSet.set(name, this.tight(value))
      return this.readGetterOf(declaration, getter, frame, call)
    } finally {
      this.valuesSet = previous
    }
  }

  /** `readGetter()`'s, for `call`, the read its getter returns. */
  protected readGetterOf(
    declaration: P.ASTClassDeclaration,
    getter: P.ASTPropertyDefinition,
    frame: Frame,
    call: P.ASTScopedMethodInvocation | undefined
  ): boolean {
    const spellName = getter.property.value
    const name = frame.members.get(spellName)!.name
    const args = (call?.args.args ?? []) as P.ASTExpression[]
    const typeName = args[0] && typeNameIn(args[0])
    const saved = typeName && this.savedOf(typeName)
    if (!call || !saved) return false
    const comment = this.commentAbove(declaration, getter)
    if (call.methodName === "savedThingWithId") {
      const hook = this.data?.readById(saved)
      const id = this.bare(args[1]!)
      const byId = /^[A-Za-z_$][\w$]*$/.test(id) ? id : undefined
      if (hook)
        frame.reads!.set(spellName, { name, hook, args: id, place: saved.place, comment, ...(byId && { byId }) })
      else this.noteCantWrite(`the place '${saved.place}'`, getter, PLACE_WHY)
      return true
    }
    const query = args[1] && unwrapped(args[1])
    const filter = query instanceof P.ASTObjectLiteral ? propertyOf(query, "filter") : undefined
    const others =
      query instanceof P.ASTObjectLiteral
        ? (query.properties ?? []).filter(
            (it) => it instanceof P.ASTObjectLiteralProperty && !/^(?:filter|page)$/.test(it.property.value)
          )
        : []
    if (others.length || args.length > 2) return false
    const { onServer, here } = this.filtersOf(saved, typeName, filter)
    const size = this.pageSizeAsked(saved, typeName, query)
    if (size) onServer.push(size)
    const hook = this.data?.readList(saved, onServer)
    if (!hook) {
      this.noteCantWrite(`the place '${saved.place}'`, getter, PLACE_WHY)
      return true
    }
    const argument = filterArgument(onServer, hook.params)
    const dataName = here.length ? `all${upperFirst(name)}` : name
    frame.reads!.set(spellName, {
      name: dataName,
      hook,
      args: argument,
      place: saved.place,
      itemType: typeName,
      comment,
      ...(here.length && { shownAs: name })
    })
    if (here.length) {
      const item = this.selfName(typeName)
      // what it's filtered by that the component works out (`buildId`) is among what it's worked out again for
      const test = hereTest(item, here)
      const deps = [
        dataName,
        ...valuesReadIn(
          test,
          [...frame.members.values()].map((it) => it.name)
        )
      ]
      frame.readDerived!.push(
        `const ${name} = useMemo(() => ${dataName}?.filter((${item}) => ${test}), [${deps.join(", ")}])`
      )
    }
    return true
  }

  /**
   * How many a read handed whole to its place asks it for (`the first 25 tickets where its queue is "open"`:
   * `{ filter, page: { size: 25 } }`):  that many, by the name its place's line gives it (`limit`);  `undefined` for a
   * read that asks no size.
   * - A place that says nothing of how many it gives at a time:  every one it sends, and said.
   */
  protected pageSizeAsked(saved: ReactSaved, typeName: string, query: P.ASTNode | undefined): ServerFilter | undefined {
    const page = query instanceof P.ASTObjectLiteral ? propertyOf(query, "page") : undefined
    const object = page && unwrapped(page)
    const size = object instanceof P.ASTObjectLiteral ? propertyOf(object, "size") : undefined
    if (!size) return undefined
    const asked = this.data?.sizeAskedWith(saved.place)
    if (asked) return { name: asked, type: "number", value: this.bare(size) }
    const many = unwrapped(size)
    const said = many instanceof P.ASTNumericLiteral ? `the first ${many.value}` : "the first few"
    this.warn(
      `${said} ${plural(typeName).toLowerCase()}${this.whereSaid}:  the place '${saved.place.split("#").pop()}' says nothing of how many it gives at a time, so every one it sends is shown`
    )
    return undefined
  }

  /**
   * A read's `filter` (`{ makerId: 1 }`), split:  the fields its place's server filters by (`it filters by maker-id`),
   * sent;  the rest, filtered here.
   */
  protected filtersOf(
    saved: ReactSaved,
    typeName: string,
    filter: P.ASTExpression | undefined
  ): { onServer: ServerFilter[]; here: Array<{ name: string; value: string }> } {
    const type = this.dataTypes.get(typeName)
    const serverFilters = new Set(this.data?.serverFilters(saved) ?? [])
    const askedBy = new Set(this.data?.askedBy(saved) ?? [])
    const onServer: ServerFilter[] = []
    const here: Array<{ name: string; value: string }> = []
    for (const property of filter instanceof P.ASTObjectLiteral ? (filter.properties ?? []) : []) {
      if (!(property instanceof P.ASTObjectLiteralProperty) || !property.value) continue
      const ours = property.property.value
      const field = type?.fields.find((it) => it.name === ours || it.spellName === ours)
      const wire = field?.wireName ?? ours
      const value = this.bare(property.value)
      if (serverFilters.has(ours) || (field && serverFilters.has(field.name))) {
        const asked = askedBy.has(ours) || (!!field && askedBy.has(field.name))
        onServer.push({ name: wire, type: field?.type ?? "unknown", value, ...(asked && { asked }) })
      } else here.push({ name: wire, value })
    }
    return { onServer, here }
  }

  /**
   * What read `call` (`core.savedThings(Recipe, { filter })`, `core.savedThingWithId(Recipe, id)`) asks its place:
   * its hook, what the hook's called with, and what's filtered here;  `undefined`, and noted, for a shape it can't.
   * - `lazy`:  read when a handler runs, its lazy hook (`ReactData.lazy()`)
   */
  protected readAsked(
    call: P.ASTScopedMethodInvocation,
    lazy: boolean
  ):
    | {
        saved: ReactSaved
        typeName: string
        hook: ReactHook
        args: string
        here: Array<{ name: string; value: string }>
      }
    | undefined {
    const args = (call.args.args ?? []) as P.ASTExpression[]
    const typeName = args[0] && typeNameIn(args[0])
    const saved = typeName ? this.savedOf(typeName) : undefined
    const what = `'${call.methodName}', which reads or writes a place`
    if (!typeName || !saved) {
      this.noteCantWrite(what, call, READ_WHY)
      return undefined
    }
    let read: ReactHook | undefined
    let asked = ""
    let here: Array<{ name: string; value: string }> = []
    if (call.methodName === "savedThingWithId") {
      read = this.data?.readById(saved)
      asked = args[1] ? this.bare(args[1]) : ""
    } else {
      const query = args[1] && unwrapped(args[1])
      // a read looked through here (`every book where its title includes the search`):  its search only spares the
      // server, so every thing is read, and looked through as Spell's helpers write it
      const looksThrough = textValue(args[2]) === "looks through"
      const others =
        query instanceof P.ASTObjectLiteral
          ? (query.properties ?? []).filter(
              (it) =>
                it instanceof P.ASTObjectLiteralProperty &&
                it.property.value !== "filter" &&
                !(it.property.value === "page" && pageSizeOf(it.value) !== undefined) &&
                !(looksThrough && it.property.value === "search")
            )
          : []
      // a third value says only how it's drawn or looked through:  the same read
      if (others.length || (query && !(query instanceof P.ASTObjectLiteral))) {
        this.noteCantWrite(what, call, "only a filter is written so far, not a sort or a search")
        return undefined
      }
      const filter = query instanceof P.ASTObjectLiteral ? propertyOf(query, "filter") : undefined
      const split = this.filtersOf(saved, typeName, filter)
      // the first few (`the first 20 tickets`):  that many asked of its server, where its line says how
      // (`lookedThroughHere()` never cuts the list short here)
      const said = args[3] && unwrapped(args[3])
      // ... or asked of its server as a page's size (`the first 3 tickets where its queue is "open"`)
      const page = query instanceof P.ASTObjectLiteral ? propertyOf(query, "page") : undefined
      const first = (said instanceof P.ASTObjectLiteral ? propertyOf(said, "first") : undefined) ?? pageSizeOf(page)
      const sizeAskedWith = this.data?.sizeAskedWith(saved.place)
      // ... unless some of its filter is done here:  the first few of those are among them all, not the first few sent
      if (first && sizeAskedWith && !split.here.length)
        split.onServer.push({ name: sizeAskedWith, type: "number", value: this.bare(first) })
      else if (first && !said) {
        const many = unwrapped(first)
        const howMany = many instanceof P.ASTNumericLiteral ? `the first ${many.value}` : "the first few"
        this.warn(
          `${howMany} ${plural(typeName).toLowerCase()}${this.whereSaid}:  the place '${saved.place.split("#").pop()}' says nothing of how many it gives at a time, so every one it sends is shown`
        )
      }
      read = this.data?.readList(saved, split.onServer)
      asked = filterArgument(split.onServer, read?.params)
      here = split.here
    }
    if (!read) {
      this.noteCantWrite(`the place '${saved.place}'`, call, PLACE_WHY)
      return undefined
    }
    return { saved, typeName, hook: lazy ? this.data!.lazy(read) : read, args: asked, here }
  }

  /**
   * A read of a place inside a component's drawing or derived values, not a getter of its own
   * (`<for recipe in every recipe>`, `there are no recipes`):  a hook of the component's, its data named for what it
   * reads (`recipes`), filtered here in a `useMemo()` where its server doesn't.
   * - the same read twice:  one hook
   * - a read that depends on a value only known where it's made (a loop's, a step's):
   *   noted, as a hook can't wait for it
   */
  protected componentRead(call: P.ASTScopedMethodInvocation): ReadHook | undefined {
    const frame = this.frame
    const what = `'${call.methodName}', which reads or writes a place`
    if (!frame?.reads || (frame.kind !== "page" && frame.kind !== "view" && frame.kind !== "item")) {
      this.noteCantWrite(what, call, "only a page, a view or a thing's drawing reads a place")
      return undefined
    }
    // a test's own thing (`where its subject is not nothing`, `(ticket) => ...`) is known in the test:
    // never a value waited for
    const given = (call.args.args ?? []).slice(1) as P.ASTNode[]
    const named = new Set<string>()
    forEachNode(given, (node) => {
      if (!(node instanceof P.ASTMethodDefinition)) return
      for (const arg of node.args ?? []) if (arg instanceof P.ASTVariableExpression) named.add(arg.name)
    })
    let local: string | undefined
    forEachNode(given, (node) => {
      if (node instanceof P.ASTVariableExpression && !isSelf(node) && !named.has(node.name)) local ??= node.name
    })
    const asked = this.readAsked(call, false)
    if (!asked) return undefined
    const { typeName, hook, args, here } = asked
    const isList = call.methodName !== "savedThingWithId"
    const looked = isList ? this.lookedThroughHere(call, typeName) : []
    if (!looked) return undefined
    // a value only known where it's read (a loop's, a step's) that only what's looked through here uses:
    // every thing its server is asked for, read by the component's hook, then looked through where it's read
    if (local) {
      const written = this.nameOf(local, "variable")
      if (!isList || new RegExp(`\\b${written}\\b`).test(args)) {
        this.noteCantWrite(
          what,
          call,
          `it reads with '${local}', only known where it's read:  a hook can't wait for it, so read it in a getter of its own`
        )
        return undefined
      }
      const whole = this.componentReadHook(frame, { ...asked, here: [] }, [], true)
      const item = this.selfName(typeName)
      const list = whole.readOff ? `(${listOff(whole.name, hook, true)} ?? [])` : `(${whole.name} ?? [])`
      const filtered = here.length ? `.filter((${item}) => ${hereTest(item, here)})` : ""
      return { ...whole, shownAs: undefined, inline: `${list}${filtered}${looked.join("")}` }
    }
    return this.componentReadHook(frame, asked, looked, isList)
  }

  /** `componentRead()`'s hook for `asked`, then `looked`, its data named for what it reads:  one for the same read. */
  protected componentReadHook(
    frame: Frame,
    asked: NonNullable<ReturnType<ReactWriter["readAsked"]>>,
    looked: string[],
    isList: boolean
  ): ReadHook {
    const { typeName, hook, args, here } = asked
    const reads = frame.reads!
    const key = `read:${hook.hook}(${args})${here.map((it) => `${it.name}=${it.value}`).join(",")}${looked.join("")}`
    const known = reads.get(key)
    if (known) return known
    const base = isList ? lowerFirst(plural(this.typeNameOf(typeName))) : this.selfName(typeName)
    const taken = new Set([
      ...[...frame.members.values()].map((it) => it.name),
      ...[...reads.values()].flatMap((it) => [it.name, it.shownAs ?? it.name])
    ])
    const name = [base, `saved${upperFirst(base)}`, `all${upperFirst(base)}`].find((it) => !taken.has(it)) ?? base
    const wrapped = isList && (!!hook.rowsIn || !!hook.one)
    const derived = here.length > 0 || looked.length > 0 || wrapped
    const dataName = wrapped ? `${name}Page` : derived ? `all${upperFirst(name)}` : name
    const read: ReadHook = {
      name: dataName,
      hook,
      args,
      place: asked.saved.place,
      ...(isList && { itemType: typeName }),
      ...(derived && { shownAs: name }),
      ...(wrapped && { readOff: true })
    }
    reads.set(key, read)
    if (derived) {
      const item = this.selfName(typeName)
      const filtered = here.length ? `.filter((${item}) => ${hereTest(item, here)})` : ""
      const worked = `${filtered}${looked.join("")}`
      const list = wrapped ? listOff(dataName, hook, !!worked) : `${dataName}?`
      // worked out again when what it's filtered by changes, a value of the component's (`buildId`)
      const deps = [
        dataName,
        ...valuesReadIn(
          worked,
          [...frame.members.values()].map((it) => it.name)
        )
      ]
      frame.readDerived!.push(
        worked ? `const ${name} = useMemo(() => ${list}${worked}, [${deps.join(", ")}])` : `const ${name} = ${list}`
      )
    }
    return read
  }

  /**
   * What a read looked through here says of its things, its fourth value (`the first 50 tickets where its subject is
   * not nothing`, `{ first: 50, where: (ticket) => ... }`), as what's done to the list read:
   * `.filter((ticket) => ticket.subject !== undefined)`.
   * - How many (`first`) is never a cut here:  every thing its server sends is shown.  Its server is asked for that
   *   many where its place's line says how (`readAsked()`);  else that's said in a note.
   * - `[]` when it says none;  `undefined`, and noted, when it says anything else (a sort).
   */
  protected lookedThroughHere(call: P.ASTScopedMethodInvocation, typeName: string): string[] | undefined {
    const said = call.args.args?.[3] && unwrapped(call.args.args[3] as P.ASTExpression)
    if (!said) return []
    const done: string[] = []
    const where = said instanceof P.ASTObjectLiteral ? propertyOf(said, "where") : undefined
    const first = said instanceof P.ASTObjectLiteral ? propertyOf(said, "first") : undefined
    const others =
      said instanceof P.ASTObjectLiteral
        ? (said.properties ?? []).filter(
            (it) => !(it instanceof P.ASTObjectLiteralProperty) || !/^(?:where|first)$/.test(it.property.value)
          )
        : [said]
    if (others.length) {
      this.noteCantWrite(
        `'${call.methodName}', which reads or writes a place`,
        call,
        "of a read looked through here, only its test (`where`) and how many (`the first 20`) are written so far"
      )
      return undefined
    }
    const test = where && unwrapped(where)
    if (test instanceof P.ASTMethodDefinition) {
      const variable = test.args?.[0] instanceof P.ASTVariableExpression ? test.args[0].name : undefined
      if (variable) this.drawingAt.loops.set(variable, typeName)
      try {
        // a test that waits for nothing is no async one (a promise is always true to `filter()`)
        const written = this.bare(test)
        done.push(`.filter(${/\bawait\b/.test(written) ? written : written.replace(/^async /, "")})`)
      } finally {
        if (variable) this.drawingAt.loops.delete(variable)
      }
    } else if (test) done.push(`.filter(${this.bare(test)})`)
    const place = this.savedOf(typeName)?.place
    if (first && place && !this.data?.sizeAskedWith(place)) {
      const many = unwrapped(first)
      const said = many instanceof P.ASTNumericLiteral ? `the first ${many.value}` : "the first few"
      this.warn(
        `${said} ${plural(typeName).toLowerCase()}${this.whereSaid}:  the place '${place.split("#").pop()}' says nothing of how many it gives at a time, so every one it sends is shown`
      )
    }
    return done
  }

  /**
   * A read of a place in a handler (`for task in every task`, as it runs):  its lazy hook's trigger, waited for,
   * `(await getTasks().unwrap())`, filtered here where its server doesn't;  noted in a handler that doesn't wait.
   */
  protected handlerRead(call: P.ASTScopedMethodInvocation): string | undefined {
    if (!this.awaiting) {
      this.noteCantWrite(`'${call.methodName}', which reads or writes a place`, call, "a handler that doesn't wait")
      return undefined
    }
    const asked = this.readAsked(call, true)
    if (!asked) return undefined
    const name = asked.hook.hook
      .replace(/^useLazy(\w)/, (_whole, letter: string) => letter.toLowerCase())
      .replace(/Query$/, "")
    this.frame?.mutations?.set(asked.hook.hook, { name, ...(asked.hook.from && { from: asked.hook.from }) })
    const read = `(await ${name}(${asked.args}).unwrap())`
    if (!asked.here.length) return read
    const item = this.selfName(asked.typeName)
    return `${read}.filter((${item}) => ${hereTest(item, asked.here)})`
  }

  /** A read of a place as a value, where it's written:  a handler's lazy read, else the component's hook's data. */
  protected readWritten(call: P.ASTScopedMethodInvocation): string | undefined {
    if (this.handlerMethod) return this.handlerRead(call)
    const read = this.componentRead(call)
    if (!read) return undefined
    const shown = read.shownAs ?? read.name
    this.readsUsed?.add(shown)
    this.readsTouched?.add(read)
    if (read.inline) return read.inline
    return read.itemType ? `(${shown} ?? [])` : shown
  }

  /**
   * A read of every thing, looked through here (`every country where ..., sorted by ..., filtered here`):
   * the list's hook, `allCountries`, then the looking through in a `useMemo()`, as Spell's helpers write it.
   */
  protected readLookedThrough(
    declaration: P.ASTClassDeclaration,
    getter: P.ASTPropertyDefinition,
    frame: Frame,
    { call, value }: { call: P.ASTScopedMethodInvocation; value: P.ASTExpression }
  ): void {
    const spellName = getter.property.value
    const name = frame.members.get(spellName)!.name
    const typeName = typeNameIn(call.args.args![0] as P.ASTExpression)
    const saved = typeName && this.savedOf(typeName)
    if (!saved) return this.noteCantWrite(`'${spellName}', read from a place`, getter, READ_WHY)
    const hook = this.data?.readList(saved, [])
    if (!hook) return this.noteCantWrite(`the place '${saved.place}'`, getter, PLACE_WHY)
    const dataName = `all${upperFirst(name)}`
    frame.reads!.set(spellName, {
      name: dataName,
      hook,
      args: "",
      place: saved.place,
      itemType: typeName,
      comment: this.commentAbove(declaration, getter),
      shownAs: name
    })
    this.readsWritten.set(call, `(${dataName} ?? [])`)
    try {
      const deps = [dataName, ...this.depsOf(getter.get!, frame)]
      frame.readDerived!.push(`const ${name} = useMemo(() => ${this.bare(value)}, [${deps.join(", ")}])`)
    } finally {
      this.readsWritten.delete(call)
    }
  }

  /** A read of a place written as its hook's data, while what looks through it is written:  `readLookedThrough()`. */
  protected readonly readsWritten = new Map<P.ASTNode, string>()

  /** A call;  a read written as its hook's data (`readsWritten`) is there already, and waits for nothing. */
  override ASTScopedMethodInvocation(node: P.ASTScopedMethodInvocation): string {
    const picked = this.picksCallOf(node)
    if (picked) return this.bare(picked.columns)
    return this.readsWritten.get(node) ?? super.ASTScopedMethodInvocation(node)
  }

  /** `await x`;  a read written as its hook's data (`readsWritten`) is there already, and waits for nothing. */
  override ASTAwaitExpression(node: P.ASTAwaitExpression): string {
    const inner = unwrapped(node.expression)
    const read = this.readsWritten.get(inner)
    if (read) return read
    // the design's pick of a table's columns, which waits for what it kept:  every column, waiting for nothing
    const picked = this.picksCallOf(inner)
    if (picked) return this.bare(picked.columns)
    // a read or write of a place:  its hook's data,
    // or in a handler its trigger or mutation, waited for there (`readWritten()`, `dataCall()`)
    if (isCoreCall(inner) && DATA_CALLS.has((inner as P.ASTScopedMethodInvocation).methodName))
      return this.call(inner as P.ASTScopedMethodInvocation)
    return super.ASTAwaitExpression(node)
  }

  /** What a step waits for, waited for:  `await text`;  but not the browser's own dialog, `window.alert()`, which waits for nothing. */
  protected override waited(text: string): string {
    return text.startsWith("window.alert(") ? text : super.waited(text)
  }

  /** Does `node`'s call wait?  Never a read or write of a place:  `dataCall()` says itself where it's waited for. */
  /**
   * A loop, as `JSWriter` writes it;  and over a list a step reads or works out
   * (`for product in every product where ...`, a place's read, then a filter):  a `for...of`, never core's `map`.
   */
  override loop(node: P.ASTExpression, returns = false): string | undefined {
    const call = unwrapped(node)
    const [collection] = isCoreCall(call) ? ((call as P.ASTScopedMethodInvocation).args.args ?? []) : []
    const previous = this.loopsOver
    // a list a step reads or works out, or one the writer knows is a list (`its links`, declared a list of links)
    this.loopsOver =
      collection && (isListResult(collection) || this.valueKind(collection) === "list")
        ? unwrapped(collection)
        : undefined
    try {
      return this.overNothing(super.loop(node, returns))
    } finally {
      this.loopsOver = previous
    }
  }

  /** Spell's own `isList()`;  and the list a loop being written goes over, when a step reads or works it out. */
  override isList(node: P.ASTExpression): boolean {
    return (!!this.loopsOver && unwrapped(node) === this.loopsOver) || super.isList(node)
  }

  /**
   * A property Spell may wait for (a list of things a place keeps, `its goods`):  read as it is, `shelf.goods`.
   * - what a place sends comes whole from its hook, and a list it loads apart is a hook of its own (`readOf()`)
   */
  protected override answerOf(node: P.ASTPropertyExpression, object: string, name: string): string {
    return `${object}${this.memberDot(node)}${name}`
  }

  /** A loop of steps;  over a list read off what may be nothing (`report?.maintenance`), none to go over then. */
  private overNothing(written: string | undefined): string | undefined {
    return written?.replace(
      /^(for \(const [\w$]+ of )(.+?)(\) \{)/s,
      (whole, start: string, list: string, end: string) =>
        /\?\./.test(list) && !/\?\? \[\]$/.test(list) ? `${start}${list} ?? []${end}` : whole
    )
  }

  /**
   * Is a variable set again, so `let`, not `const`:  in the getter or handler being written, when there is one;  a list
   * only added to (`add x to found`, `found.push(x)`) is never set again.  Spell's own reads the whole project, by name.
   */
  override isReassigned(variables: P.ASTVariableExpression[]): boolean {
    const method = this.methodWritten
    if (!method) return super.isReassigned(variables)
    const names = new Set(variables.map((it) => it.name))
    let again = false
    forEachNode([method.body], (node) => {
      if (again) return
      if (node instanceof P.ASTAssignmentStatement && !node.isNewVariable) {
        const thing = unwrapped(node.thing)
        if (thing instanceof P.ASTVariableExpression && names.has(thing.name)) again = true
      } else if (node instanceof P.ASTDestructuredAssignment && !node.isNewVariable) {
        if (node.variables.some((it) => names.has(it.name))) again = true
      }
    })
    return again
  }

  protected override writesAwait(node: P.ASTNode): boolean {
    if (isCoreCall(node) && DATA_CALLS.has((node as P.ASTScopedMethodInvocation).methodName)) return false
    // a list looked through, sorted or gone over (`QueueLines in its lines where ...`, `sorted by ...`):  its things
    // came whole from a hook, so it waits for nothing, unless a step in it does (a pause, an action of the app's own)
    if (isCoreCall(node) && LIST_IN_HAND.has((node as P.ASTScopedMethodInvocation).methodName) && !stepsWaitIn(node))
      return false
    return super.writesAwait(node)
  }

  /**
   * The lines calling this component's data hooks, after its state:
   * `const { data: todos, isLoading: todosLoading, error: todosError } = useGetTodosQuery({ userId: 1 }, POLLING)`,
   * then its mutations, `const [addTodo] = useAddTodoMutation()`.
   * - `isLoading` and `error` only when its drawing shows them.
   * - Polling, from the place's `check it every ...`, a constant above the component (`POLLING`).
   * - A read waiting on another is skipped until it answers:  `{ ...POLLING, skip: !person }`.
   */
  protected dataHooks(
    _declaration: P.ASTClassDeclaration,
    _getters: P.ASTPropertyDefinition[],
    frame: Frame
  ): string[] {
    const lines: string[] = []
    const places = new Set([...frame.reads!.values()].map((read) => read.place))
    for (const read of frame.reads!.values()) {
      // the app's own hook answers the list wrapped, or one thing:  the list read off it, in a line of its own
      const readOff = !!read.itemType && !read.readOff && (!!read.hook.rowsIn || !!read.hook.one)
      const parts = [`data: ${readOff ? `${read.name}Page` : read.name}`]
      const shown = read.shownAs ?? read.name
      if (read.loading) parts.push(`isLoading: ${shown}Loading`)
      if (read.error) parts.push(`error: ${shown}Error`)
      if (read.refetch) parts.push(`refetch: ${shown}Refetch`)
      const options = this.data?.hookOptions(read.place) ?? []
      let constant: string | undefined
      if (options.length) {
        constant = places.size === 1 ? "POLLING" : `${read.place.replace(/^.*#/, "").toUpperCase()}_POLLING`
        frame.constants!.set(
          constant,
          `// ${this.data!.hookOptionsSaid(read.place)}\nconst ${constant} = { ${options.join(", ")} }`
        )
      }
      const optionsCode = read.waitsOn ? `{ ${constant ? `...${constant}, ` : ""}skip: !${read.waitsOn} }` : constant
      const args = [read.args || (optionsCode ? "undefined" : ""), optionsCode].filter(Boolean).join(", ")
      this.imported(read.hook.from ?? "@api", read.hook.hook)
      lines.push(`${read.comment ?? ""}const { ${parts.join(", ")} } = ${read.hook.hook}(${args})`)
      if (readOff) lines.push(`const ${read.name} = ${listOff(`${read.name}Page`, read.hook)}`)
    }
    for (const [hook, { name, from }] of frame.mutations!) {
      this.imported(from ?? "@api", hook)
      lines.push(`const [${name}] = ${hook}()`)
    }
    return lines
  }

  /**
   * `node`, a core call that reads or writes a place (`DATA_CALLS`), as the app's mutation:
   * - `add the new todo to the saved todos` (`core.saveThing(this.newTodo)`, a thing a page holds):
   *   `addTodo(newTodo)`, awaited in a handler that waits, `await addTodo(newTodo).unwrap()`
   * - `core.saveThing(this)` in an item:  `updateTodo(todo)`
   * - `remove it from the saved todos` (`core.removeSaved(this)`):  `removeTodo(todo.id)`
   * - any other:  noted
   */
  protected dataCall(node: P.ASTScopedMethodInvocation): string {
    const name = node.methodName
    const [first] = (node.args.args ?? []) as P.ASTExpression[]
    if (READS.has(name)) return this.readWritten(node) ?? `${name}${this.argsOf(node)}`
    // `try again`:  each of the component's reads asked again (`refetch`), filled in once they're known
    if (name === "reloadSaved" && !first && this.frame?.reads) {
      this.frame.reloads = true
      return RELOAD_MARK
    }
    const draft =
      first && unwrapped(first) instanceof P.ASTPropertyExpression
        ? this.stateOf(unwrapped(first) as P.ASTPropertyExpression)
        : undefined
    if ((name === "saveDraft" || name === "discardDraft") && draft?.draftOf) {
      if (name === "discardDraft") return `${draft.setter}(${this.draftCopy(draft)})`
      const kind = this.kindOf(draft.draftOf)
      const saved = kind ? this.savedOf(kind) : undefined
      const mutation = saved && this.mutation(saved, "update", node)
      if (mutation) return this.awaiting ? `await ${mutation}(${draft.name}).unwrap()` : `${mutation}(${draft.name})`
    }
    if ((name === "saveThing" || name === "removeSaved") && first && this.frame) {
      const kind = isSelf(first) && this.frame.self ? this.frame.typeName : this.kindOf(first)
      const saved = kind ? this.savedOf(kind) : undefined
      const inner = unwrapped(first)
      const isDraft = inner instanceof P.ASTPropertyExpression && !!this.stateOf(inner)
      const isItself = isSelf(first) && !!this.frame.self
      const writeKind: WriteKind | undefined =
        name === "removeSaved"
          ? "remove"
          : isDraft || this.isMadeHere(inner)
            ? "add"
            : isItself || inner instanceof P.ASTVariableExpression
              ? "update"
              : undefined
      const mutation = saved && writeKind && this.mutation(saved, writeKind, node)
      if (mutation) {
        const thing = this.bare(first)
        const call = `${mutation}(${writeKind === "remove" ? `${thing}.id` : thing})`
        return this.awaiting ? `await ${call}.unwrap()` : call
      }
    }
    this.noteCantWrite(`'${name}', which reads or writes a place`, node, WRITE_WHY)
    return `${name}${this.argsOf(node)}`
  }

  /**
   * Is `node` a thing made here:  `a new recipe with ...`, or a variable the handler or derived value being written
   * sets to one (`set task to a new task ...`)?
   * - so saving it adds it (`add task to the tasks`), and changing a list of its changes it in place
   */
  protected isMadeHere(node: P.ASTExpression): boolean {
    if (node instanceof P.ASTNewInstanceExpression) return true
    if (!(node instanceof P.ASTVariableExpression) || !this.methodWritten) return false
    let made = false
    forEachNode(this.methodWritten.body, (inner) => {
      if (
        inner instanceof P.ASTAssignmentStatement &&
        unwrapped(inner.thing) instanceof P.ASTVariableExpression &&
        (unwrapped(inner.thing) as P.ASTVariableExpression).name === node.name &&
        unwrapped(inner.value) instanceof P.ASTNewInstanceExpression
      )
        made = true
    })
    return made
  }

  /** The variable of the mutation writing `saved` as `kind` says, its hook noted for the component:  `addTodo`. */
  protected mutation(saved: ReactSaved, kind: WriteKind, node: P.ASTNode): string | undefined {
    const hook = this.data?.write(saved, kind)
    if (!hook) {
      this.noteCantWrite(`the place '${saved.place}'`, node, PLACE_WHY)
      return undefined
    }
    const name = hook.hook
      .replace(/^use(\w)/, (_whole, letter: string) => letter.toLowerCase())
      .replace(/Mutation$/, "")
    this.frame?.mutations?.set(hook.hook, { name, ...(hook.from && { from: hook.from }) })
    return name
  }

  /** Where type `typeName` is saved, as the data adapter takes it;  `undefined` when it isn't. */
  protected savedOf(typeName: string): ReactSaved | undefined {
    const saved = this.reads?.savedTypeFor(typeName)
    if (!saved) return undefined
    const fromWire = this.fromWireOf(typeName, "row")
    return {
      place: saved.place,
      collection: saved.collection,
      typeName: this.typeNameOf(typeName),
      ...(this.dataTypes.get(typeName)?.hasId === false && { hasNoId: true }),
      ...(fromWire && { fromWire: `(row: ${this.typeNameOf(typeName)}) => (${fromWire})` })
    }
  }

  /**
   * `row`, a thing of `typeName` as its place sends it, as the core reads it;  `undefined` when that's the same:
   * - a list of things with a `code` (or a `key`) sent as a map by it (`"currencies": { "EUR": { ... } }`):
   *   `listByCode(row.currencies, "code")`, as the core's `rowsOfMapByKey()` reads one
   * - a thing held inside, read the same way:  `row.name && { ...row.name, native: ... }`
   */
  protected fromWireOf(typeName: string, row: string, depth = 0): string | undefined {
    const type = this.dataTypes.get(typeName)
    if (!type || depth > 4) return undefined
    const changes: string[] = []
    for (const field of type.fields) {
      const inner = field.typeName && this.dataTypes.get(field.typeName)
      if (!inner) continue
      const read = /^[A-Za-z_$][\w$]*$/.test(field.wireName)
        ? `${row}.${field.wireName}`
        : `${row}[${JSON.stringify(field.wireName)}]`
      if (field.type.endsWith("[]")) {
        const key = MAP_KEY_FIELDS.map((name) => inner.fields.find((it) => it.spellName === name)).find(Boolean)
        if (!key) continue
        const others = inner.fields.filter((it) => it !== key)
        const only = others.length === 1 ? `, ${JSON.stringify(others[0]!.wireName)}` : ""
        const list = `listByCode(${read}, ${JSON.stringify(key.wireName)}${only})`
        const each = this.fromWireOf(inner.name, "item", depth + 1)
        changes.push(`${quotedKey(field.wireName)}: ${list}${each ? `.map((item) => (${each}))` : ""}`)
      } else {
        const each = this.fromWireOf(inner.name, read, depth + 1)
        if (each) changes.push(`${quotedKey(field.wireName)}: ${read} && ${each}`)
      }
    }
    return changes.length ? `{ ...${row}, ${changes.join(", ")} }` : undefined
  }

  /** SIDE EFFECT:  notes `name`, from `module`, for the file being written's imports (`withImports()`). */
  protected imported(module: string, name: string): void {
    this.drawingImports.set(module, (this.drawingImports.get(module) ?? new Set()).add(name))
  }

  /** Does `method` read a place:  a core call that does (`DATA_CALLS`)? */
  protected readsAPlace(method: P.ASTMethodDefinition): boolean {
    let reads = false
    forEachNode(method.body, (node) => {
      if (isCoreCall(node) && DATA_CALLS.has((node as P.ASTScopedMethodInvocation).methodName)) reads = true
    })
    return reads
  }

  ////////////////
  // ## Tests
  ////////////////

  /** Each test of a type (`to test it`, its `it` made first), by the type it makes. */
  protected testsIn(files: P.ASTNode[][]): Map<string, P.ASTMethodDefinition[]> {
    const tests = new Map<string, P.ASTMethodDefinition[]>()
    forEachNode(files, (node) => {
      if (!(node instanceof P.ASTMethodDefinition)) return
      const run = testRunOf(node)
      if (!run) return
      let made: string | undefined
      forEachNode(run.body, (inner) => {
        if (!made && inner instanceof P.ASTNewInstanceExpression) made = inner.type.name
      })
      if (made) tests.set(made, [...(tests.get(made) ?? []), node])
    })
    return tests
  }

  /** `tests`, of data type `type`, as Vitest's:  `test("test it", () => {...})`. */
  protected testFile(tests: P.ASTMethodDefinition[], type: DataType): string {
    return this.inFrame(
      { kind: "test", typeName: type.name, members: new Map() },
      () =>
        tests
          .map((test) => {
            const call = testCallOf(test)!
            const run = testRunOf(test)!
            const title = call.args.args![0]!
            return `test(${this.bare(title)}, () => ${this.inBlock(() => this.write(run.body))})`
          })
          .join("\n\n") + "\n"
    )
  }

  ////////////////
  // ## Expressions
  ////////////////

  /** `it`:  an item's or a lib function's thing (`todo`);  in a page or a view, not a value React has. */
  ASTSelfLiteral(node: P.ASTSelfLiteral | P.ASTVariableExpression): string {
    if (this.frame?.self) return this.frame.self
    // a page handing itself to a view (`<view-switch screen={it}/>`):  its values, a setter for each, and its actions,
    // as the view reads them off what it's handed (`screen.section`, `screen.setSection("notes")`)
    if (this.frame?.kind === "page") return this.pageHanded(this.frame)
    if (this.frame) this.noteCantWrite(`'it', the ${this.frame.kind} itself, as a value`, node)
    return "this"
  }

  /** Is type `typeName`, as declared, type `wanted` (Spell's words or its name), or built on it? */
  protected isOrIsBuiltOn(typeName: string, wanted: string): boolean {
    const seen = new Set<string>()
    for (let at = this.everyClass.get(typeName); at && !seen.has(at.type.name);) {
      const name = at.type.name
      seen.add(name)
      if (plainWords(name) === plainWords(wanted)) return true
      at = this.everyClass.get(at.superType?.name ?? "")
    }
    return false
  }

  /** `frame`, a page, as the object a view it's handed to reads:  `{ section, setSection, pickPart: handlePickPart }`. */
  protected pageHanded(frame: Frame): string {
    const parts: string[] = []
    for (const [spellName, member] of frame.members) {
      // what a view changes or reads of it:  its own values, never what it works out (the view works that out itself)
      if (member.kind === "state") {
        parts.push(member.name)
        if (member.setter) parts.push(member.setter)
      } else if (member.kind === "handler") {
        const key = this.nameOf(spellName, "method")
        parts.push(key === member.name ? key : `${quotedKey(key)}: ${member.name}`)
      }
    }
    return `{ ${parts.join(", ")} }`
  }

  /** `tight()`, but never two parentheses where one will do:  a read written as its data, `(todos ?? [])`, already has its own. */
  override tight(node: P.ASTExpression): string {
    const text = super.tight(node)
    return wrappedWhole(text) && wrappedWhole(text.slice(1, -1)) ? text.slice(1, -1) : text
  }

  /** `this`, as a variable:  as `it`, `ASTSelfLiteral()`.  A value a read's getter set first, as it was set. */
  ASTVariableExpression(node: P.ASTVariableExpression): string {
    const set = this.valuesSet.get(node.name)
    if (set !== undefined) return set
    // `the error` a read's `<failed>` is handed:  the read's error, in words (`errorMessage()`)
    if (node.name === "error" && this.failing?.length) {
      this.frame?.helpers?.add("errorMessage")
      // several reads round one `<failed>`:  the first that failed
      return `errorMessage(${this.failing.map((read) => `${read.shownAs ?? read.name}Error`).join(" ?? ")})`
    }
    return isSelf(node) ? this.ASTSelfLiteral(node) : super.ASTVariableExpression(node)
  }

  /** The reads whose `<failed>` is being drawn:  `the error` is the error of the first that failed. */
  protected failing: ReadHook[] | undefined

  /** `draw()`, drawing what reads `reads` say when one fails:  `the error` its error. */
  protected drawnFailing(reads: ReadHook | ReadHook[] | undefined, draw: () => string): string {
    const outer = this.failing
    this.failing = reads === undefined ? undefined : [reads].flat()
    try {
      return draw()
    } finally {
      this.failing = outer
    }
  }

  /**
   * `object.property`, as React has it:
   * - a page's or view's own member, by its name:  `search`, `found`
   * - a data type's derived value, its `lib/` function:  `labelOf(product)`
   * - a data type's field, by its server's name:  `product.hair_color`
   * - safe through nothing, `first?.name`, as Spell's chains are
   */
  ASTPropertyExpression(node: P.ASTPropertyExpression): string {
    const object = unwrapped(node.object)
    const spellName = node.property.value
    // a draft split into its fields' states (`splitDraft()`):  a field, its state or what it started as;  whole, built here
    const split = object instanceof P.ASTPropertyExpression ? this.stateOf(object) : undefined
    if (split?.fields) {
      const field = split.fields.get(spellName)
      return field ? field.name : this.draftFieldValue(split.fixed!, spellName, { type: "string" })
    }
    if (isSelf(object) && this.frame && !this.frame.self) {
      const member = this.frame.members.get(spellName)
      if (member?.fields) return this.wholeDraft(member)
      // a thing loaded by an id (`linkedRead()`):  a read the `<failed>` round it is for
      const read = member && this.frame.reads?.get(spellName)
      if (read?.byId) this.readsTouched?.add(read)
      if (member) return member.name
    }
    // the page being written, reached another way (`the public servers' atlas's language`):  one of a kind, so itself
    if (this.frame?.kind === "page" && !isSelf(object) && this.kindOf(node.object) === this.frame.typeName) {
      const member = this.frame.members.get(spellName)
      if (member) return member.name
    }
    const kind =
      this.kindOf(node.object) ??
      (object instanceof P.ASTVariableExpression ? this.drawingAt.loops.get(object.name) : undefined)
    const type = kind ? (this.dataTypes.get(kind) ?? this.reachedTypes.get(kind)) : undefined
    if (type) {
      const lib = this.libFunctions.get(`${type.name}.${spellName}`)
      if (lib) return `${lib}(${this.bare(node.object)})`
      if (this.libReads.has(`${type.name}.${spellName}`)) {
        this.noteCantWrite(
          `'${spellName}'`,
          node,
          "it reads a place, and only a page, a view or a thing's drawing reads one"
        )
        return this.nameOf(spellName)
      }
      // its id, compiled as `idField`:  the type's `id`
      const field = type.fields.find(
        (it) => it.spellName === spellName || (spellName === "idField" && it.name === "id")
      )
      // a field the app's own type doesn't declare:  read with its type said
      const said = (read: string) =>
        field && type.undeclared?.includes(field.wireName) && !this.isSetting(node)
          ? `(${read} as ${field.type} | undefined)`
          : read
      if (field && (field.wireName !== field.name || spellName === "idField")) {
        const written = /^[A-Za-z_$][\w$]*$/.test(field.wireName)
        const dot = this.memberDot(node)
        return said(
          written
            ? `${this.memberObject(node.object)}${dot}${field.wireName}`
            : `${this.memberObject(node.object)}${dot === "." ? "" : dot}[${this.quoted(field.wireName)}]`
        )
      }
      if (field && type.undeclared?.includes(field.wireName)) return said(super.ASTPropertyExpression(node))
    }
    return super.ASTPropertyExpression(node)
  }

  /** `?.` off anything that isn't `it` or a variable, as Spell reads off nothing safely;  never when set. */
  memberDot(node: P.ASTPropertyExpression): string {
    if (this.isSetting(node)) return "."
    const object = unwrapped(node.object)
    if (isSelf(object) || object instanceof P.ASTVariableExpression) return super.memberDot(node)
    // a page's state given a value to start with, or a page handed to a view:  never nothing
    if (object instanceof P.ASTPropertyExpression && (this.stateOf(object)?.given || this.handedPageOf(object)))
      return "."
    const kind = this.kindOf(node.object)
    return kind && /^(?:text|number|choice|list|array)$/.test(kind) ? "." : "?."
  }

  /**
   * `set ... to ...`, as React has it:
   * - a page's state:  `setSearch("")`
   * - a field of a thing a page holds:  `setNewTodo({ ...newTodo, title: "" })`
   * - a field of a page handed to a view:  the page's setter, `screen.setSection("notes")`
   * - anything else of a page's or view's, noted as not written
   */
  ASTAssignmentStatement(node: P.ASTAssignmentStatement): string {
    const thing = unwrapped(node.thing)
    if (!node.isNewVariable && thing instanceof P.ASTPropertyExpression && this.frame && !this.frame.self) {
      const state = this.stateOf(thing)
      if (state?.fields) {
        const value = unwrapped(node.value) as P.ASTNewInstanceExpression
        return [...state.fields.values()]
          .map((field) => `${field.setter}(${this.draftFieldValue(value, field.spellName, field)})`)
          .join("\n")
      }
      if (state) return `${state.setter}(${this.bare(node.value)})`
      // a field of a page handed to the view:  the page's setter for it
      const page = this.handedPageOf(thing.object)
      if (page) return `${this.handedSetter(page, thing.property.value)}(${this.bare(node.value)})`
      const inner = unwrapped(thing.object)
      const held = inner instanceof P.ASTPropertyExpression ? this.stateOf(inner) : undefined
      const split = held?.fields?.get(thing.property.value)
      if (split) return `${split.setter}(${this.bare(node.value)})`
      if (held) {
        const field = this.fieldNameFor(inner as P.ASTPropertyExpression, thing.property.value)
        return `${held.setter}({ ...${held.name}, ${quotedKey(field)}: ${this.bare(node.value)} })`
      }
      if (this.touchesSelf(thing))
        this.noteCantWrite("a change to something a page or view holds, but not its state", node)
    }
    return super.ASTAssignmentStatement(node)
  }

  /** `node`'s call, as React has it:  a page's own action, `handleClear()`;  a core helper, `coreCall()`'s. */
  protected call(node: P.ASTScopedMethodInvocation): string {
    const read = this.readsWritten.get(node)
    if (read) return read
    const thing = unwrapped(node.thing)
    if (isSelf(thing) && this.frame && !this.frame.self) {
      const member = this.frame.members.get(node.methodName)
      if (member?.kind === "handler") return `${member.name}${this.argsOf(node)}`
    }
    if (thing instanceof P.ASTCoreExpression && DATA_CALLS.has(node.methodName)) return this.dataCall(node)
    return super.call(node)
  }

  /**
   * A `core` helper as plain TypeScript:
   * - the app's own, where the profile names one (`OutputProfile.helpers`)
   * - else the value helper's (`VALUE_HELPERS`), or one the writer writes itself (`WRITTEN_BY_THE_WRITER`)
   * - else noted as not written, with why (`reactNotPortedYet.json5`)
   */
  coreCall(node: P.ASTScopedMethodInvocation): string | undefined {
    const name = node.methodName
    // a date shown:  the thing it's shown in picks how dates look in Spell;  the app shows them one way, its helper's
    const args = name === "dateShown" ? (node.args.args ?? []).slice(0, 1) : (node.args.args ?? [])
    const [first, ...rest] = args
    // one of the site's dialogs shown or closed:  its state, in the component showing it
    if (name === "showSitePart" || name === "closeSitePart") {
      const shown = this.siteDialogCall(node)
      if (shown !== undefined) return shown
    }
    // a page's address, and going to it, through the app's router (`routing`)
    if (this.profile?.routing && name === "siteAddressOf") return this.siteAddress(node)
    if (this.profile?.routing && name === "showSitePart") return `navigate(${this.siteAddress(node)})`
    if (name === "isDefined" && first) return `${this.tight(first)} !== undefined`
    // `it is an instance view`, in a component:  known as it's written, each view built on another its own component
    if (name === "isOfType" && first && isSelf(unwrapped(first)) && !this.frame?.self && rest.length === 1) {
      const wanted = textValue(rest[0])
      if (wanted && this.frame) return String(this.isOrIsBuiltOn(this.frame.typeName, wanted))
    }
    if (first && name in ROUNDING) return `Math.${ROUNDING[name]}(${this.bare(first)})`
    if (name === "now") return "new Date()"
    // a value worked out from what may still be arriving (`core.waitedValue(this, "matches", () => ...)`):
    // its reads are hooks here, so it's worked out as it is
    if (name === "waitedValue") {
      const work = rest[1] && unwrapped(rest[1] as P.ASTExpression)
      if (work instanceof P.ASTMethodDefinition) {
        const value = returnedBy(work)
        return value ? this.bare(value) : `(() => ${this.functionBody(work)})()`
      }
    }
    // a sound:  a React app has none of Spell's
    if (name === "play" && this.frame?.kind !== "lib") {
      this.warnings.push("Sounds (`play ...`) are left out:  the app has none of Spell's")
      return ""
    }
    // a test's step, said as it runs:  Vitest says nothing
    if (name === "echoTestAction" && this.frame?.kind === "test") return ""
    if (name === "expect" && this.frame?.kind === "test") {
      const [, expected] = rest
      return expected
        ? `expect(${this.bare(first!)}).toEqual(${this.bare(expected)})`
        : `expect(${this.bare(first!)}).toBeTruthy()`
    }
    // a loop over a list a step reads or works out, or one it knows is a list, alone on its line:  a `for...of`
    if (
      (name === "map" || name === "forEach") &&
      first &&
      (isListResult(first) || this.valueKind(first) === "list") &&
      this.statements.has(node)
    ) {
      const previous = this.copiesItems
      this.copiesItems = changesItsItem(rest[0]) ? unwrapped(first) : undefined
      try {
        const loop = this.loop(node)
        if (loop) return loop
      } finally {
        this.copiesItems = previous
      }
    }
    // the things a place sent, each changed in the loop:  copies, as the app's store keeps what it sent as it was
    if (name === "duplicateList" && first && unwrapped(node) === this.copiesItems && readsAPlace(first)) {
      return `${this.tight(first)}.map((thing) => ({ ...thing }))`
    }
    if (LIST_CHANGES.has(name) && first) {
      const changed = this.listChange(name, first, rest)
      if (changed) return changed
    }
    const values = this.positionArgs(name, args)
    const kinds = args.map((arg) => this.valueKind(arg))
    const helper = this.profileHelper(name, values)
    if (helper) return helper
    const written = VALUE_HELPERS[name]?.(values, kinds)
    if (written !== undefined) {
      for (const used of Object.keys(HELPER_FUNCTIONS)) if (written.includes(`${used}(`)) this.frame?.helpers?.add(used)
      return written
    }
    this.noteCantWrite(`'${name}'`, node, NOT_PORTED_WHY, name)
    return `${name}(${values.join(", ")})`
  }

  /**
   * What `node` is, for a value helper:  `kindOf()`'s, a list said as `list` whatever its class,
   * and a property's declared kind where `kindOf()` can't tell (`its cards`, a list of cards).
   */
  protected valueKind(node: P.ASTExpression): string | undefined {
    let called = unwrapped(node)
    while (called instanceof P.ASTAwaitExpression) called = unwrapped(called.expression)
    if (isCoreCall(called) && LIST_RESULTS.has((called as P.ASTScopedMethodInvocation).methodName)) return "list"
    // every thing a place sends (`the first ticket where ...` is its first)
    if (isCoreCall(called) && (called as P.ASTScopedMethodInvocation).methodName === "savedThings") return "list"
    const kind = this.kindOf(node)
    if (kind === "List" || (kind && this.project.isListClass(kind))) return "list"
    // one of a property's words (`its "format" as one of csv, json or other`):  text
    if (kind && this.wordKinds.has(kind)) return "text"
    if (kind) return kind
    if (this.isList(node)) return "list"
    const inner = unwrapped(node)
    const datatype = inner.match?.datatype
    if (typeof datatype === "string" && datatype.startsWith("list")) return "list"
    if (inner instanceof P.ASTPropertyExpression) {
      const owner = isSelf(inner.object) ? this.frame?.typeName : this.kindOf(inner.object)
      const property = this.project.propertyOf(owner, inner.property.value)
      if (property?.check && objectText(property.check, "itemType")) return "list"
      const declared = property?.check && objectText(property.check, "type")
      if (declared) return kindFromDatatype(declared) ?? declared
    }
    return kindFromDatatype(datatype)
  }

  /** A list a page holds, changed:  `setCards([...cards, card])`;  `undefined` for any other list. */
  protected listChange(name: string, list: P.ASTExpression, rest: P.ASTExpression[]): string | undefined {
    const inner = unwrapped(list)
    const state = inner instanceof P.ASTPropertyExpression ? this.stateOf(inner) : undefined
    const items = rest.map((it) => this.bare(it))
    if (!state) return this.heldListChange(name, inner, items) ?? this.localListChange(name, inner, items)
    if (name === "clear") return `${state.setter}([])`
    if (name === "append") return `${state.setter}([...${state.name}, ${items.join(", ")}])`
    if (name === "prepend") return `${state.setter}([${items.join(", ")}, ...${state.name}])`
    if (name === "remove" && items.length === 1)
      return `${state.setter}(${state.name}.filter((item) => item !== ${items[0]}))`
    return undefined
  }

  /**
   * A list a thing in a page's state holds, changed (`add (a new step) to its draft's steps`):
   * the state's setter, handed the thing with a new array, `setDraft({ ...draft, steps: [...draft.steps, step] })`.
   */
  protected heldListChange(name: string, list: P.ASTExpression, items: string[]): string | undefined {
    if (!(list instanceof P.ASTPropertyExpression)) return undefined
    const holder = unwrapped(list.object)
    const state = holder instanceof P.ASTPropertyExpression ? this.stateOf(holder) : undefined
    if (!state) return undefined
    const field = this.fieldNameFor(holder, list.property.value)
    const now = `${state.name}.${field}`
    const changed =
      name === "append"
        ? `[...${now}, ${items.join(", ")}]`
        : name === "prepend"
          ? `[${items.join(", ")}, ...${now}]`
          : name === "clear"
            ? "[]"
            : name === "remove" && items.length === 1
              ? `${now}.filter((item) => item !== ${items[0]})`
              : undefined
    return changed && `${state.setter}({ ...${state.name}, ${quotedKey(field)}: ${changed} })`
  }

  /**
   * A list made where it's changed (`set known to a new list of facts`, then `add ... to known`), or one a thing made
   * there holds:  changed in place, as Spell changes it, `known.push(fact)`.
   * - never one of a page's or a view's own, nor of a thing it's handed:
   *   React redraws only what a state's setter is handed
   */
  protected localListChange(name: string, list: P.ASTExpression, items: string[]): string | undefined {
    const root = rootOf(list)
    if (!(root instanceof P.ASTVariableExpression) || isSelf(root) || !this.isMadeHere(root)) return undefined
    const written = this.tight(list)
    if (name === "append") return `${written}.push(${items.join(", ")})`
    if (name === "prepend") return `${written}.unshift(${items.join(", ")})`
    if (name === "clear") return `${written}.splice(0)`
    return undefined
  }

  /** The app's own helper for core helper `name`, called with `values`:  see `OutputProfile.helpers`. */
  protected profileHelper(name: string, values: string[]): string | undefined {
    for (const [key, helper] of Object.entries(this.profile?.helpers ?? {})) {
      if (key === name) {
        this.frame?.imports?.add(helper)
        // a value in brackets of its own (`(ticket.opened_at as string | undefined)`) needs none as a value handed over
        const given = values.map((value) => (wrappedWhole(value) ? value.slice(1, -1) : value))
        return `${helper.use}(${given.join(", ")})`
      }
      const words = HELPER_WORDS[key]
      if (!words || words.helper !== name) continue
      const given = values.slice(values.length - words.given.length)
      if (given.length === words.given.length && given.every((value, at) => value === words.given[at])) {
        this.frame?.imports?.add(helper)
        return `${helper.use}(${values.slice(0, values.length - words.given.length).join(", ")})`
      }
    }
    return undefined
  }

  /** A position known when it runs, as an index:  `n - 1`, counting from 1 (no `position()` to call). */
  index(node: P.ASTExpression): string {
    const written = super.index(node)
    const called = /^position\((.*)\)$/s.exec(written)
    return called ? `${tight(called[1]!)} - 1` : written
  }

  /** An index coming out as a position:  `+ 1`, counting from 1. */
  positionOut(written: string): string {
    return this.listsStartAt === 0 ? written : `${written} + 1`
  }

  /** A range's end known when it runs:  as it is, Spell's last included is `slice()`'s end. */
  endIndex(node: P.ASTExpression): string | undefined {
    const written = super.endIndex(node)
    const called = written && /^endPosition\((.*)\)$/s.exec(written)
    return called ? called[1] : written
  }

  /** A position helper of Spell's core:  none in React, so noted as not written;  but `position()`, `index()`'s. */
  protected positionHelper(name: string): string {
    // a position known when it runs:  `index()` writes it as `n - 1`
    if (name === "position") return name
    this.noteCantWrite(`'${name}', a list's position, here`, undefined)
    return name
  }

  /** A thing made:  a data type's as an object of its fields, `{ userId: 1, title: "", completed: false }`. */
  ASTNewInstanceExpression(node: P.ASTNewInstanceExpression): string {
    return this.newThing(node)
  }

  /** A draft split into its fields' states (`splitDraft()`), whole:  `{ userId: 1, title: newTitle, completed: false }`. */
  protected wholeDraft(member: Member): string {
    return this.newThing(
      member.fixed!,
      new Map([...member.fields!].map(([spellName, field]) => [spellName, field.name]))
    )
  }

  /** `ASTNewInstanceExpression()`, with `instead`'s values for its fields, by Spell's name. */
  /** The items a new list is made with (`a new list of columns:`, a `- ...` line each);  `undefined` for none. */
  protected listItemsOf(node: P.ASTNewInstanceExpression): P.ASTExpression[] | undefined {
    const items = node.props?.properties?.find(
      (it): it is P.ASTObjectLiteralProperty => it instanceof P.ASTObjectLiteralProperty && it.property.value === "items"
    )?.value
    const inner = items && unwrapped(items)
    if (inner instanceof P.ASTListExpression) return inner.items ?? []
    if (inner instanceof P.ASTArrayLiteral) return (inner.items ?? []) as P.ASTExpression[]
    return undefined
  }

  protected newThing(node: P.ASTNewInstanceExpression, instead = new Map<string, string>()): string {
    const type = this.dataTypes.get(node.type.name)
    // a new list (`a new list of facts`):  an array, typed by what it holds;  a new date:  now
    // - one made with its items (`a new list of columns:`, a `- ...` line each):  those items, in order
    if (!type && node.type.name === "List") {
      const item = node.props && objectText(node.props, "instanceType")
      const items = this.listItemsOf(node)
      if (items?.length) return `[${items.map((it) => this.bare(it)).join(", ")}]`
      return item ? `[] as ${this.plainType(item)}[]` : "[]"
    }
    if (!type && node.type.name === "Date" && !node.props?.properties?.length) return "new Date()"
    if (!type) {
      this.noteCantWrite(`a new '${node.type.name}', which is a page or a view`, node)
      return super.ASTNewInstanceExpression(node)
    }
    const given = new Map<string, string>()
    for (const property of node.props?.properties ?? []) {
      if (property instanceof P.ASTObjectLiteralProperty && property.value) {
        given.set(property.property.value, this.bare(property.value))
      }
    }
    // each field given, else its empty value;  a thing of ours (`its address`) only when given
    const fields = type.fields.flatMap((field) => {
      // a saved thing's id is its server's to give;  a thing of the page's own making holds the one it's given
      if (field.name === "id" && type.hasId) return []
      const value =
        instead.get(field.spellName) ??
        given.get(field.spellName) ??
        given.get(field.name) ??
        (field.name === "id" ? given.get("idField") : undefined)
      const empty = field.type.endsWith("[]") ? "[]" : field.typeName ? undefined : defaultFor(field.type)
      return (value ?? empty) ? [`${quotedKey(field.wireName)}: ${value ?? empty}`] : []
    })
    return `{ ${fields.join(", ")} }`
  }

  /** A docstring, as a `//` comment above what it documents:  left out when it names an epic or an item. */
  ASTDocComment(node: P.ASTDocComment): string {
    const text = node.lines.join(" ").trim()
    return !text || NAMES_AN_ID.test(text) ? "" : `// ${text}`
  }

  ////////////////
  // ## Helpers
  ////////////////

  /** `write()`, with `frame` as the frame:  how `it` and its members are written. */
  protected inFrame(frame: Frame, write: () => string): string {
    const outer = this.frame
    this.frame = { helpers: new Set(), imports: new Set(), functions: new Set(), ...frame }
    try {
      const code = this.inClass(frame.typeName, write)
      return code + this.helpersOf(this.frame, code)
    } finally {
      this.frame = outer
    }
  }

  /**
   * The helper functions `frame` used, written after its code, and the profile's helpers, noted for its imports.
   * - `code`:  the code written;  a function of the project's only a value it doesn't write called (one that fed only
   *   a style left out, and said) isn't written either
   */
  private helpersOf(frame: Frame, code?: string): string {
    // the project's own functions it calls, and any they call in turn:  each written only once it's called, so one
    // nothing written calls refuses nothing (a place it reads that the profile doesn't map)
    const named = [...(frame.functions ?? [])].map((name) => ({ name, named: this.nameOf(name) }))
    const calls = (text: string, it: { named: string }) => new RegExp(`\\b${it.named.replace("$", "\\$")}\\(`).test(text)
    const texts = new Map<string, string>()
    const write = (it: { name: string; named: string }) => {
      const method = this.functions.get(it.name)!
      texts.set(it.name, `function ${it.named}${this.params(method)} ${this.functionBody(method)}`)
    }
    for (const it of named) if (code === undefined || calls(code, it)) write(it)
    for (let more = true; more;) {
      more = false
      // a function written may call one of the project's this frame hadn't, noted as it's written
      for (const name of frame.functions ?? [])
        if (!named.some((it) => it.name === name)) named.push({ name, named: this.nameOf(name) })
      for (const it of named)
        if (!texts.has(it.name) && [...texts.values()].some((text) => calls(text, it))) {
          write(it)
          more = true
        }
    }
    const own = named.filter((it) => texts.has(it.name)).map((it) => texts.get(it.name)!)
    for (const helper of frame.imports ?? []) this.fileImports.add(helper)
    const used = [...(frame.helpers ?? [])].map((name) => HELPER_FUNCTIONS[name])
    const after = [...own, ...used]
    return after.length ? `\n\n${after.join("\n\n")}\n` : ""
  }

  /** The profile's helpers the file being written uses:  `withImports()` imports them. */
  protected readonly fileImports = new Set<{ use: string; from: string }>()

  /** `method`'s body as a function's:  `{ return ... }`. */
  protected functionBody(method: P.ASTMethodDefinition): string {
    return this.inBlock(() => this.inFunction(false, () => String(this.write(method.body))))
  }

  /** `method`'s value:  the expression it returns, when that's all it does, else its block. */
  protected valueWritten(method: P.ASTMethodDefinition): { expression?: string; block: string } {
    const statements = (method.body.statements ?? []).filter((it) => !(it instanceof P.ASTBlankLine))
    const [only] = statements
    if (statements.length === 1 && only instanceof P.ASTReturnStatement && only.value) {
      const value = unwrapped(only.value)
      const expression = this.bare(only.value)
      return { expression: value instanceof P.ASTObjectLiteral ? `(${expression})` : expression, block: "" }
    }
    return { block: this.functionBody(method) }
  }

  /** The page's or view's own values code `code` names, as written there:  a `useMemo()`'s dependencies. */
  protected depsWritten(code: string, frame: Frame = this.frame!): string[] {
    if (frame.self) return [frame.self]
    const names = new Set<string>()
    for (const member of frame.members.values()) {
      if (member.kind === "handler") continue
      for (const name of member.fields ? [...member.fields.values()].map((it) => it.name) : [member.name])
        if (new RegExp(`(?<![.\\w$])${name.replace(/\$/g, "\\$")}\\b`).test(code)) names.add(name)
    }
    return [...names]
  }

  /** The members of the frame `method` reads, for a `useMemo()`'s dependencies:  `[cards, search]`. */
  protected depsOf(method: P.ASTMethodDefinition, frame: Frame): string[] {
    if (frame.self) return [frame.self]
    const read = new Set<string>()
    forEachNode(method.body, (node) => {
      if (node instanceof P.ASTPropertyExpression && isSelf(node.object)) {
        const member = frame.members.get(node.property.value)
        if (member?.fields) for (const field of member.fields.values()) read.add(field.name)
        else if (member && member.kind !== "handler") read.add(member.name)
      }
    })
    return [...read]
  }

  /** The state a page holds that `node` reads:  `its search`. */
  protected stateOf(node: P.ASTPropertyExpression): Member | undefined {
    if (!isSelf(node.object)) return undefined
    const member = this.frame?.members.get(node.property.value)
    return member?.kind === "state" ? member : undefined
  }

  /** The page handed to the view being written that `node` names (`its screen`):  see `Member.page`. */
  protected handedPageOf(node: P.ASTExpression | undefined): Member | undefined {
    const inner = node && unwrapped(node)
    if (!(inner instanceof P.ASTPropertyExpression) || !isSelf(inner.object)) return undefined
    const member = this.frame?.members.get(inner.property.value)
    return member?.page ? member : undefined
  }

  /** The setter of field `spellName` of a page handed to a view, on the object it's handed as:  `screen.setSection`. */
  protected handedSetter(page: Member, spellName: string): string {
    return `${page.name}.set${upperFirst(this.handedField(spellName))}`
  }

  /** Field `spellName` of a page handed to a view, as its object names it:  `note search` => `noteSearch`. */
  protected handedField(spellName: string): string {
    return this.nameOf(spellName.replace(/[\s-]+/g, "_"), "property")
  }

  /** Does `node` read from `it`, at its root? */
  protected touchesSelf(node: P.ASTExpression): boolean {
    let inner = unwrapped(node)
    while (inner instanceof P.ASTPropertyExpression) inner = unwrapped(inner.object)
    return isSelf(inner)
  }

  /** What field `spellName` of what `holder` holds is called:  its server's name, for a data type. */
  protected fieldNameFor(holder: P.ASTExpression, spellName: string): string {
    const kind = this.kindOf(holder)
    const field = kind ? this.dataTypes.get(kind)?.fields.find((it) => it.spellName === spellName) : undefined
    return field?.wireName ?? this.nameOf(spellName, "property")
  }

  /** The name a thing of `typeName` goes by, as a prop or a parameter:  `todo`, `placeholderUser`. */
  protected selfName(typeName: string): string {
    const name = this.typeNameOf(typeName)
    return name.charAt(0).toLowerCase() + name.slice(1)
  }

  /** The docstrings right above `member` in `declaration`, as `//` comments, each on its own line. */
  protected commentAbove(declaration: P.ASTClassDeclaration, member: P.ASTNode): string {
    const members = membersOf(declaration)
    const lines: string[] = []
    for (let at = members.indexOf(member as never) - 1; at >= 0; at--) {
      const above = members[at]
      if (!(above instanceof P.ASTDocComment)) break
      const written = this.ASTDocComment(above)
      if (written) lines.unshift(written)
    }
    return lines.map((line) => `${line}\n`).join("")
  }

  /**
   * `node`'s tag in Spell UI's own words:  `ui-container` for `<es-contenedor>` (`packWords`);
   * a view of ours, or a tag no pack knows, as written.
   */
  protected tagOf(node: P.ASTJSXElement): string {
    const tag = node.tagName
    if (tag.startsWith("ui-") || this.viewTags.has(tag) || !/^[a-z]{2}-/.test(tag)) return tag
    return ReactWriter.packWords?.tagOf(tag) ?? tag
  }

  /**
   * `node`'s attributes, but a part's and a slot's name and its style, in Spell UI's own words:
   * `<es-boton tamano="grande">`'s `size="large"` (`packWords`).
   */
  protected attributesOf(node: P.ASTJSXElement): Attribute[] {
    const tag = node.tagName
    const words = tag === this.tagOf(node) ? undefined : ReactWriter.packWords
    const unused = this.unusedHere
    const runsNothing = (value: P.ASTExpression | undefined) => {
      const action = unused.size && value ? clickedActionOf(value) : undefined
      return action !== undefined && unused.has(action)
    }
    return (node.attrs ?? [])
      .filter((it) => !it.error && !/^(?:part|in|slot|style)$/.test(it.name) && !runsNothing(it.value))
      .map((it) => {
        if (!words) return { name: it.name, value: it.value }
        const said = textValue(it.value)
        const read = words.attributeOf(tag, it.name, said ?? true)
        if (!read) return { name: it.name, value: it.value }
        const value =
          said !== undefined && typeof read.value === "string" && read.value !== said
            ? new P.ASTStringLiteral(it.value!.match, { value: read.value, quote: '"' })
            : it.value
        return { name: read.attribute, value }
      })
  }

  /** How many it has noted it can't write. */
  protected override notesMark(): number {
    return this.cantWrite.length
  }

  /** A try thrown away, written again (an `if`'s one statement, then as a block):  its notes go with it. */
  protected override dropNotesSince(mark: number): void {
    this.cantWrite.splice(mark)
  }

  /** SIDE EFFECT:  notes `what`, at `node`'s line, as something it can't write:  see `ReactExport.cantWrite`. */
  noteCantWrite(what: string, node: P.ASTNode | undefined, why?: string, helper?: string): void {
    const line = node?.match?.inputText?.split(/\r?\n/)[0]?.trim()
    if (this.cantWrite.some((it) => it.what === what && it.line === line)) return
    this.cantWrite.push({ what, ...(line && { line }), ...(why && { why }), ...(helper && { helper }) })
  }

  /**
   * `code`, a file at `path`, led by its imports, in two groups:
   * - packages:  React's hooks it calls and `ReactNode`, icons, Vitest's for a test
   * - the app's:  its components, the profile's helpers, Spell UI's wrappers, the feature's hooks (`api.ts`),
   *   components and `lib/` functions, then the types of `types.ts` it names
   */
  protected withImports(code: string, path: string, paths: ReactPaths): string {
    const modules = new Map<string, Set<string>>()
    const add = (module: string, name: string) => modules.set(module, (modules.get(module) ?? new Set()).add(name))
    for (const hook of ["useId", "useMemo", "useState"]) if (new RegExp(`\\b${hook}\\b`).test(code)) add("react", hook)
    if (/\bReactNode\b/.test(code)) add("react", "type ReactNode")
    if (path.endsWith(".test.ts")) for (const name of ["expect", "test"]) add("vitest", name)
    for (const [module, names] of this.drawingImports) {
      const resolved =
        module === "@api"
          ? relativeModule(path, paths.api)
          : module === ICONS_MODULE
            ? relativeModule(path, paths.icons)
            : module.startsWith("@component:")
              ? relativeModule(path, paths.component(module.slice("@component:".length)))
              : module.startsWith("@page:")
                ? relativeModule(path, paths.page(module.slice("@page:".length)))
                : module
      for (const name of names) add(resolved, name)
    }
    this.drawingImports.clear()
    for (const helper of this.fileImports) {
      if (new RegExp(`\\b${helper.use}\\(`).test(code)) add(helper.from, helper.use)
    }
    this.fileImports.clear()
    for (const [key, name] of this.libFunctions) {
      const type = this.dataTypes.get(key.split(".")[0]!)!
      const libPath = paths.lib(type)
      if (libPath !== path && new RegExp(`\\b${name}\\(`).test(code)) add(relativeModule(path, libPath), name)
    }
    const isApp = (module: string) =>
      module.startsWith(".") || Object.keys(this.profile?.app.aliases ?? {}).some((alias) => module.startsWith(alias))
    const line = (module: string) => {
      const names = [...modules.get(module)!].sort((a, b) =>
        a.replace(/^type /, "").localeCompare(b.replace(/^type /, ""))
      )
      // a module used for types alone:  `import type`
      if (names.every((it) => it.startsWith("type ")))
        return `import type { ${names.map((it) => it.slice(5)).join(", ")} } from "${module}"`
      return `import { ${names.join(", ")} } from "${module}"`
    }
    const external = [...modules.keys()]
      .filter((it) => !isApp(it))
      .sort((a, b) => (a === "react" ? -1 : b === "react" ? 1 : a.localeCompare(b)))
    const app = [...modules.keys()]
      .filter(isApp)
      .sort((a, b) => Number(a.startsWith(".")) - Number(b.startsWith(".")) || a.localeCompare(b))
    const named = [...this.dataTypes.values()].filter(
      (type) => path !== paths.types && ReactWriter.namesType(code, type.typeName)
    )
    const types = named.filter((type) => !type.from).map((type) => type.typeName)
    const groups = [external.map(line), app.map(line)]
    // the app's own types, each from its module
    const own = new Map<string, string[]>()
    for (const type of named) if (type.from) own.set(type.from, [...(own.get(type.from) ?? []), type.typeName])
    for (const [module, names] of [...own].sort(([a], [b]) => a.localeCompare(b)))
      groups[1]!.push(`import type { ${names.sort().join(", ")} } from "${module}"`)
    if (types.length)
      groups[1]!.push(`import type { ${types.sort().join(", ")} } from "${relativeModule(path, paths.types)}"`)
    const header = groups
      .filter((group) => group.length)
      .map((group) => group.join("\n"))
      .join("\n\n")
    return header ? `${header}\n\n${code}` : code
  }
}

/** Each text in a written file:  a quoted string, a template string, the words between a tag and a closing one. */
const TEXTS = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`|>[^<>{}]*<\//g

////////////////
// ## The export
////////////////

/****************
 * ### `ReactExport`
 * What `ReactWriter.exportProject()` wrote:  its files, by path, and what it couldn't write.
 * - Paths are under the app's source folder (`OutputProfile.app.src`):  `features/public-servers/types.ts`.
 * - Unformatted:  the export formats them as the profile says (P5).
 ****************/
export class ReactExport {
  /** What the export should say, though it wrote everything:  Spell UI's element list it used, attributes left out. */
  readonly warnings: readonly string[]

  /**
   * The tag types the endpoints of `api.ts` use:  `Todo`.
   * - Those the app's API object doesn't declare (`OutputProfile.data.api.tagTypes`) `api.ts` adds itself.
   */
  readonly tagTypes: readonly string[]

  /** What each component draws and what a person does with it, by its name:  for each page's test (`ComponentFacts`). */
  readonly facts: ReadonlyMap<string, ComponentFacts>

  /**
   * Each page's address after its route, when it takes values (`/:picked/:tab?`), by its component:  the router's
   * line for it is its route with this after it (`OutputProfile.routing`).
   */
  readonly routes: ReadonlyMap<string, string>

  /**
   * What the app's own setup needs once, for the export to print, when a page draws Spell UI's elements:
   * its Vite settings and `<ui-root appContext>` (`ReactWrappers.setup()`);  none when it draws none.
   */
  readonly setup: readonly string[]

  constructor(
    /** Each file's code, by its path under the app's source folder. */
    readonly files: Map<string, string>,
    /** What the writer couldn't write:  each stops the export (`check()`). */
    readonly cantWrite: readonly CantWrite[],
    {
      warnings = [],
      tagTypes = [],
      facts = new Map(),
      setup = [],
      routes = new Map()
    }: {
      routes?: ReadonlyMap<string, string>
      warnings?: readonly string[]
      tagTypes?: readonly string[]
      facts?: ReadonlyMap<string, ComponentFacts>
      setup?: readonly string[]
    } = {}
  ) {
    this.warnings = [...new Set(warnings)]
    this.tagTypes = tagTypes
    this.facts = facts
    this.setup = setup
    this.routes = routes
  }

  /**
   * The files, once the writer wrote everything.
   * - throws a `P.ParserError` naming each thing it couldn't write, with its line and why
   */
  check(): Map<string, string> {
    if (!this.cantWrite.length) return this.files
    const each = this.cantWrite.map(
      ({ what, line, why }) => `- ${what}${line ? `, in "${line}"` : ""}${why ? `:  ${why}` : ""}`
    )
    throw new P.ParserError({
      message: `The React export can't write these yet:\n${each.join("\n")}`,
      activity: "ReactExport.check",
      params: { count: this.cantWrite.length }
    })
  }
}

/** Spell UI's words in another language, read back to its own:  see `ReactWriter.packWords`. */
export type PackWords = {
  /** The pack's own tag a page's tag stands for:  `es-contenedor` => `ui-container`;  `undefined` if none. */
  tagOf(tag: string): string | undefined
  /**
   * An attribute of `tag`, as written, in the pack's own words:
   * `("es-boton", "tamano", "grande")` => `{ attribute: "size", value: "large" }`;
   * `undefined` if the pack can't read it.
   */
  attributeOf(
    tag: string,
    attribute: string,
    value: string | number | boolean
  ): { attribute: string; value: string | number | boolean } | undefined
}

/** Something the React writer can't write:  see `ReactExport.cantWrite`. */
export type CantWrite = {
  /** What it is:  `'whileWaiting'`, `the drawing of 'Deck'`. */
  what: string
  /** The Spell line it's in, its first line. */
  line?: string
  /** Why, in a few words. */
  why?: string
  /**
   * A core helper's name, when it's one not written yet:  its group in `reactNotPortedYet.json5` says why,
   * for the export's "what dropped" report (P5).
   */
  helper?: string
}

/** Where each file goes, from the profile's paths:  `{feature}`, `{Page}`, `{View}`, `{name}` filled in. */
class ReactPaths {
  constructor(
    private readonly profile: OutputProfile,
    readonly feature: string
  ) {}

  /** `types.ts`. */
  get types(): string {
    return this.filled(this.profile.app.api.types)
  }

  /** `api.ts`:  the endpoints and their hooks. */
  get api(): string {
    return this.filled(this.profile.app.api.file)
  }

  /** A data type's `lib/` file. */
  lib(type: DataType): string {
    return this.filled(this.profile.app.api.lib, {
      name: type.typeName.charAt(0).toLowerCase() + type.typeName.slice(1)
    })
  }

  /** The table of the app's icons by name (`ReactWriter.iconsFile()`):  a `lib/` file, `icons.ts`. */
  get icons(): string {
    return this.filled(this.profile.app.api.lib, { name: "icons" })
  }

  /** The tests of a data type, beside its `lib/` file. */
  libTest(type: DataType): string {
    return this.lib(type).replace(/\.ts$/, ".test.ts")
  }

  /** A page's file. */
  page(name: string): string {
    return this.filled(this.profile.app.page.file, { Page: name })
  }

  /** A view's or an item's file. */
  component(name: string): string {
    return this.filled(this.profile.app.component.file, { View: name })
  }

  /** `template` with its `{feature}` and `fills` filled in. */
  private filled(template: string, fills: Record<string, string> = {}): string {
    return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
      key === "feature" ? this.feature : (fills[key] ?? whole)
    )
  }
}

////////////////
// ## Types
////////////////

/** What a frame writes:  a component of one of three kinds, a type's `lib/` functions, or its tests. */
type FrameKind = "page" | "view" | "item" | "lib" | "test"

/** The component, lib file or test being written:  see `ReactWriter.frame`. */
type Frame = {
  /** What's written. */
  kind: FrameKind
  /** The type it's for, Spell's name:  `DeckPage`. */
  typeName: string
  /** How `it` is written, where it's a value:  an item's prop, a lib function's parameter (`todo`). */
  self?: string
  /** A page's or view's own members, by Spell's name. */
  members: Map<string, Member>
  /** The helper functions it calls (`HELPER_FUNCTIONS`), written after it. */
  helpers?: Set<string>
  /** The project's own functions it calls, by their method's name (`ReactWriter.functions`), written after it. */
  functions?: Set<string>
  /** The profile's helpers it calls, to import. */
  imports?: Set<{ use: string; from: string }>
  /** A component's reads of places, its data hooks:  a getter's by its Spell name, a list under a thing's by its code. */
  reads?: Map<string, ReadHook>
  /** A component's mutations, by hook:  the variable it's called by, and where the hook comes from. */
  mutations?: Map<string, { name: string; from?: string }>
  /** Constants written above a component, by name:  `POLLING`. */
  constants?: Map<string, string>
  /**
   * Its values that may be named, and those written (`ReactWriter.namedLiterals()`):
   * - `nodes`:  each number that fills a field or names an id, with that field's name (`literalsNamedIn()`)
   * - `written`:  each value written, marked, with how often and the fields it filled
   */
  literals?: {
    nodes: Map<P.ASTNode, string>
    written: Array<{ key: string; value: string; text?: string; hints: string[]; count: number }>
  }
  /** What a person does with its controls, as drawn (`noteWhatPeopleDo()`):  its write found by `noteFacts()`. */
  does?: Array<{ raw?: string; act: DistributiveOmit<PersonDoes, "write" | "withId"> }>
  /** The things it draws from a list, by their type's name:  `Todo`. */
  shows?: Set<string>
  /** Values the drawing names, by name, each a line written before it:  a control's id, `const id = \`todo-\${todo.id}\``. */
  locals?: Map<string, string>
  /** Lines of derived values from reads, filtered here:  written first among the derived values. */
  readDerived?: string[]
  /** Its tables' columns, each a memo (`table.columnsType`):  written last among the derived values. */
  columns?: string[]
  /** Its icons named by a value, each looked up by its name here (`iconLookedUp()`):  written after its columns. */
  icons?: Map<string, string>
  /** A component's drawing methods, by name:  `drawChecklist`. */
  drawings?: Map<string, P.ASTPropertyDefinition>
  /** A view's slots (`<children name="actions"/>`), each a prop:  `actions`, `children`. */
  slots?: Set<string>
  /** It asks its reads again (`try again`, `core.reloadSaved()`):  each hook's `refetch`. */
  reloads?: boolean
  /** What `when creating it` sets its properties to, by Spell's name:  their state starts there (`startsSetBy()`). */
  starts?: Map<string, P.ASTExpression>
  /** The site's dialogs it shows, by their name (`Uptime dialog`):  see `ReactWriter.siteDialogsShown()`. */
  dialogs?: Map<string, ShownDialog>
}

/** One of the site's dialogs (`it has an Uptime dialog`):  see `siteDialogsIn()`. */
type SiteDialog = {
  /** Its words, as the site's line names it:  `Uptime dialog`. */
  name: string
  /** The view it draws, its type:  `Uptime`;  none for a dialog of no view of its own. */
  view?: string
}

/** One of the site's dialogs, as the component showing it holds it:  whether it's open, its state. */
type ShownDialog = {
  /** The dialog. */
  dialog: SiteDialog
  /** Its state:  `uptimeDialogOpen`. */
  open: string
  /** Its state's setter:  `setUptimeDialogOpen`. */
  setter: string
}

/** A component's read of a place, as one of its data hooks:  see `ReactWriter.dataHooks()`. */
type ReadHook = {
  /** What its data is called:  `todos`. */
  name: string
  /** What the drawing calls it, when its data is filtered here first:  `todos` (its data `allTodos`). */
  shownAs?: string
  /** Its hook. */
  hook: ReactHook
  /**
   * Its things are read off its data where it's read (`componentRead()`), when the app's own hook answers them wrapped
   * or as one thing:  else in a line after the hook's (`dataHooks()`).
   */
  readOff?: boolean
  /** What it's called with:  `{ userId: 1 }`, `person?.id ?? 0`;  `""` for nothing. */
  args: string
  /** Its place's name. */
  place: string
  /**
   * What's written where it's read, when that's more than its data:  every thing read, looked through there with a
   * value only known there (`(systemEntries ?? []).filter((systemEntry) => systemEntry.status_id === node.id)`).
   */
  inline?: string
  /** The type of the things it reads, Spell's name. */
  itemType?: string
  /** The read it waits for:  `person`, so it's skipped until that answers. */
  waitsOn?: string
  /** A read of one thing by an id the component holds:  that id, `personId`, which what's read under it is read by too. */
  byId?: string
  /** The drawing shows it waiting:  `isLoading`. */
  loading?: boolean
  /** The drawing shows it failing:  `error`. */
  error?: boolean
  /** The component asks it again (`try again`):  `refetch`. */
  refetch?: boolean
  /** The drawing says its own failure, so a `<failed>` around it needn't. */
  failsSaid?: boolean
  /** Comments above it, as `//` lines. */
  comment?: string
}

/** Where the drawing being written is:  see `ReactWriter.drawingAt`. */
type DrawingAt = {
  /** The value of the form around it:  `its new todo`. */
  form?: P.ASTExpression | undefined
  /** The `<if>`s it's under. */
  conditions: P.ASTExpression[]
  /** Its loops' variables, Spell's names, each with its item's type. */
  loops: Map<string, string>
  /** The variables of the loops over a list of one drawn once (`eachDrawn()`), each with that one item. */
  named: Map<string, P.ASTExpression>
}

/** A table's columns picked by the design, which the app's table picks itself:  see `ReactWriter.columnsPicked()`. */
type PickedColumns = {
  /** What the cell loop runs over:  `picked`. */
  list: P.ASTExpression
  /** Every column the pick is made from, and the name its picks are kept by:  the pick's two values. */
  columns: P.ASTExpression
  name: P.ASTExpression
  /** The loop's variable, Spell's name:  `column`;  its one cell;  and what a column is, when known. */
  variable: string
  cell: P.ASTJSXElement
  itemType: string | undefined
}

/** An element's attribute:  its name, and its value (none for a bare one, `hidden`). */
type Attribute = { name: string; value: P.ASTExpression | undefined }

/** What a widget's parts read from its Spell tag:  see `ReactWriter.partSource()`. */
type PartSource = {
  /** The Spell tag:  the widget's, or one of its children's, for a part written for each. */
  node: P.ASTJSXElement
  /** Its attributes. */
  attributes: Attribute[]
  /** The attributes its parts hold as content (`"attribute label"`):  never a prop. */
  held: Set<string>
  /** The component an attribute goes to:  the first naming it. */
  ownerOf: (name: string) => ComponentMap | PartMap | undefined
  /** Its children by the slot each goes in (`in="actions"`). */
  slotted: Map<string, P.ASTExpression[]>
  /** Its children held by their tag (`"child content"`), by the tag. */
  children: Map<string, P.ASTJSXElement>
  /** What an empty-valued child's words stand for (`PartMap.emptyAs`):  attribute => words. */
  emptyWords?: Map<string, string>
  /** Its children a part is written for, each (`PartMap.each`), with the `<for>`s and `<if>`s round them, by the tag. */
  each: Map<string, P.ASTExpression[]>
  /** Its other children:  `"rest"`. */
  rest: P.ASTExpression[]
  /** The element before it, which it holds (`"before"`). */
  before: P.ASTJSXElement | undefined
  /** The part taking the widget's value (`PartMap.bind`), and its props for it:  `value={search}`, `onChange=...`. */
  bound?: { part: PartMap; props: string[] }
  /** What a widget the export draws itself holds, drawn already (a site's dialog):  its `"rest"`, its attributes. */
  drawn?: { rest?: string[]; attributes?: Map<string, string> }
}

/** A page's or view's member, as React has it. */
type Member = {
  /** Its kind. */
  kind: "state" | "prop" | "derived" | "handler" | "view"
  /** Its name in the component:  `search`, `handleClear`. */
  name: string
  /** A state's setter:  `setSearch`. */
  setter?: string
  /** A state given a value to start with:  never nothing. */
  given?: boolean
  /** A draft of a thing (`a draft of its recipe`):  the thing it's a copy of. */
  draftOf?: P.ASTExpression
  /** A view a page holds, made as it starts (`"counter" is a new counter`):  drawn as its component. */
  held?: P.ASTNewInstanceExpression
  /** A draft split into a state for each field its forms change, by Spell's name (`ReactWriter.splitDraft()`). */
  fields?: Map<string, { name: string; setter: string; spellName: string; type: string }>
  /** A split draft's new thing, as it starts:  its other fields' values. */
  fixed?: P.ASTNewInstanceExpression
  /** A page's value kept in its address (`OutputProfile.routing`):  in its path or its query, and its name there. */
  address?: { kind: "path" | "query"; key: string }
  /**
   * A view's page, handed to it (`its "screen" is a ticket browser page`):  a prop, an object of the page's values,
   * a setter for each, and its actions, so a change is the page's, never a copy's (`handedPageOf()`).
   */
  page?: true
}

/** One of the site's pages (`it has a Ticket Screen at "/tickets/:picked{?tab}"`):  see `sitePagesIn()`. */
type SitePage = {
  /** Its words, as the site's line names it:  `Ticket Screen`. */
  name: string
  /** Its type:  `TicketScreen`. */
  page: string
  /** Its address's path:  `/tickets/:picked/:part?`. */
  path: string
  /** The start of its path before any value:  `/tickets`. */
  route: string
  /** The values in its path, in order:  `picked`, and `part`, which may be left out. */
  params: Array<{ name: string; optional: boolean }>
  /** The values its query may keep:  `tab`. */
  query: string[]
}

/** `Omit` over each member of a union. */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never

/** A type written to `types.ts`. */
type DataType = {
  /** Spell's name:  `JsonplaceholderUser`. */
  name: string
  /** As TypeScript names it. */
  typeName: string
  /** Its fields, in order. */
  fields: DataField[]
  /** It's saved in a place. */
  isSaved: boolean
  /** Its things have an `id` (`ReactWriter.hasId()`):  each saved type's, but a read-only one's that may have none. */
  hasId: boolean
  /** How its server spells names, when it says (`it writes names like "hair_color"`). */
  style: NameStyle | undefined
  /** One of the app's own types (`OutputProfile.data.types`):  the module it's imported from, never written to `types.ts`. */
  from?: string
  /** Of one of the app's own types:  the fields it doesn't declare, by their server's names (`data.types`' `undeclared`). */
  undeclared?: string[]
}

/** A field of a data type. */
type DataField = {
  /** Our name:  `userId`. */
  name: string
  /** Spell's:  `user_id`. */
  spellName: string
  /** Its server's:  `user_id`, or `userId`. */
  wireName: string
  /** Its TypeScript type. */
  type: string
  /** The type of ours it holds or lists, if any. */
  typeName?: string
}

/** The fields a list sent as a map by a key can go in, in each thing it makes:  the core's own (`rowsOfMapByKey()`). */
const MAP_KEY_FIELDS = ["code", "key"]

/** Why a core helper isn't written:  its group in the list says more (`CantWrite.helper`). */
const NOT_PORTED_WHY = "not written as plain TypeScript yet (reactNotPortedYet.json5)"

/** Where `try again` (`core.reloadSaved()`) is, in a component's body, until its reads are known. */
const RELOAD_MARK = "\u0000reloadSaved\u0000"

/** `core`'s reads of a place written as a hook's data, or a handler's lazy read (`ReactWriter.readWritten()`). */
const READS = new Set(["savedThings", "savedThingWithId"])

/** A filter a place's server is sent:  its name there, its TypeScript type, its value. */
/** A filter its server is sent:  its name there, its type, its value;  `asked`, one it's asked for by (`ReactData.askedBy()`). */
type ServerFilter = { name: string; type: string; value: string; asked?: boolean }

/** Why a place's read isn't written:  its shape isn't one the writer knows. */
const READ_WHY = "only a read of one thing by its id, or of every thing filtered, is written as a data hook so far"

/** Why a place's write isn't written:  its shape isn't one the writer knows. */
const WRITE_WHY =
  "only adding a thing a page holds, and changing or removing an item's own, are written as mutations so far"

/** Why a place isn't written:  the profile doesn't say where its reads go. */
const PLACE_WHY =
  "the profile's data.places doesn't say where its reads go on the app's server, or its line has no address"

/** Spell's own actions, a page's button for one left out with a warning:  the app has no undo of Spell's. */
const SPELLS_OWN_ACTIONS = new Set(["undo", "redo"])

/** Why something of Spell's own page isn't written:  React has none. */
const NO_REACT_WHY = "Spell's actions and menus:  React has none, so not written yet"

/**
 * How a Spell UI control's value is shown and changed, through its wrapper:  `value`, and its `ui-changed` event,
 * whose `detail.value` is the new one (a controlled `value`:  `UISelect`, in Spell UI).
 */
const UI_BIND = { value: "value", onChange: "onUiChanged", parameter: "event", read: "event.detail.value" }

/** Spell's layout words:  plain elements with the profile's classes, never a component (`ReactWriter.layoutDrawn()`). */
const LAYOUT_TAGS = new Set(["stack", "text", "header", "link", "container"])

/** The module the icons' table is imported from, as drawn:  `lib/icons.ts` (`ReactPaths.icons`). */
const ICONS_MODULE = "@icons"

/** React's props for HTML attributes that take a number, not text:  a whole number's written as one (`colSpan={8}`). */
const NUMBER_PROPS = new Set(["colSpan", "rowSpan", "span", "tabIndex", "maxLength", "minLength", "rows", "cols"])

/** The layout words whose children are each on a line of their own (`ReactWriter.onItsOwnLine`). */
const BLOCK_TAGS = new Set(["stack", "container"])

/** A header's `level`, when it says no `size`:  the size of heading it is. */
const HEADER_LEVELS: Record<string, string> = { "1": "large", "2": "medium", "3": "small" }

/** Plain HTML's tags:  written as they are. */
const HTML_TAGS = new Set(
  (
    "a abbr article aside b blockquote br caption code dd details div dl dt em figcaption figure footer h1 h2 h3 h4 h5 " +
    "h6 hr i img label li main nav ol p pre section small span strong sub summary sup table tbody td tfoot th thead tr " +
    "u ul"
  ).split(" ")
)

/** Plain HTML's attributes a component takes as they are:  besides `aria-*`, `data-*` and handlers (`onClick`). */
const HTML_ATTRIBUTES = new Set(
  "id title placeholder disabled type href target rel alt src role tabIndex autoFocus required readOnly min max step value checked".split(
    " "
  )
)

////////////////
// ## Helpers
////////////////

/** Is `property` a thing's id, `its "id" is a number`:  compiled by a name of its own, `idField` (epic `data` P54). */
/** No names. */
const NONE: Set<string> = new Set()

/** A member's name as Spell has it:  a property's, a derived value's, an action's;  `undefined` for anything else. */
function memberNameOf(member: P.ASTNode): string | undefined {
  return member instanceof P.ASTReactiveProperty || member instanceof P.ASTPropertyDefinition
    ? member.property.value
    : undefined
}

/**
 * The one action of its own type `node` runs and nothing else, when it's a handler given to an element:
 * `onClick={show the picker}` is `"showThePicker"`;  `undefined` for anything else.
 */
function clickedActionOf(node: P.ASTNode): string | undefined {
  let inner = unwrapped(node as P.ASTExpression)
  if (inner instanceof P.ASTJSXLiveValue) inner = unwrapped(inner.expression)
  if (!(inner instanceof P.ASTMethodDefinition)) return undefined
  let value = returnedBy(inner)
  value = value && unwrapped(value)
  while (value instanceof P.ASTAwaitExpression) value = unwrapped(value.expression)
  return value instanceof P.ASTScopedMethodInvocation && !isCoreCall(value) && isSelf(unwrapped(value.thing))
    ? value.methodName
    : undefined
}

function isIdProperty(property: P.ASTReactiveProperty): boolean {
  return property.property.value === "id" || property.property.value === "idField"
}

/** Is `node` `it`, the thing a method is of:  `this`, as a literal or a variable. */
/** `declaration`'s property an attribute named `attribute` gives (`verification-status`, `verification_status`). */
function propertyNamed(declaration: P.ASTClassDeclaration, attribute: string): P.ASTReactiveProperty | undefined {
  const said = attribute.replace(/[\s_]+/g, "-").toLowerCase()
  return membersOf(declaration).find(
    (it): it is P.ASTReactiveProperty =>
      it instanceof P.ASTReactiveProperty && it.property.value.replace(/[\s_]+/g, "-").toLowerCase() === said
  )
}

/** The members of `declaration` that another of its members reads (`its tone`), by Spell's name. */
function readsOfOwn(declaration: P.ASTClassDeclaration): Set<string> {
  const read = new Set<string>()
  for (const member of membersOf(declaration)) {
    const own = memberNameOf(member)
    forEachNode(member, (node) => {
      if (node instanceof P.ASTPropertyExpression && isSelf(unwrapped(node.object)) && node.property.value !== own)
        read.add(node.property.value)
    })
  }
  return read
}

function isSelf(node: P.ASTExpression): boolean {
  const inner = unwrapped(node)
  return inner instanceof P.ASTSelfLiteral || (inner instanceof P.ASTVariableExpression && inner.name === "this")
}

/** `core.test(title, run)`, the call a Spell test is written as:  its whole body, or what it returns. */
function testCallOf(method: P.ASTMethodDefinition): P.ASTScopedMethodInvocation | undefined {
  const body = method.body as P.ASTNode
  const statements = body instanceof P.ASTStatementBlock ? (body.statements ?? []) : [body]
  const [only] = statements.filter((it) => !(it instanceof P.ASTBlankLine))
  const value = only instanceof P.ASTReturnStatement ? only.value : only
  if (!value || !isCoreCall(value) || (value as P.ASTScopedMethodInvocation).methodName !== "test") return undefined
  return value as P.ASTScopedMethodInvocation
}

/** A Spell test's own steps:  `core.test()`'s function. */
function testRunOf(method: P.ASTMethodDefinition): P.ASTMethodDefinition | undefined {
  const run = testCallOf(method)?.args.args?.[1]
  const inner = run && unwrapped(run)
  return inner instanceof P.ASTMethodDefinition ? inner : undefined
}

/** A class's members, from every file. */
function membersOf(declaration: P.ASTClassDeclaration): P.ASTNode[] {
  return (declaration.members ?? []) as P.ASTNode[]
}

/** A class's getters, its derived values. */
function gettersOf(declaration: P.ASTClassDeclaration): P.ASTPropertyDefinition[] {
  return membersOf(declaration).filter(
    (it): it is P.ASTPropertyDefinition =>
      // an empty one is a line Spell couldn't read:  noted with its parse error (`exportFiles()`), never written
      it instanceof P.ASTPropertyDefinition && !!it.get && !!it.get.body?.statements?.length
  )
}

/** How each place's server spells names, by the place's name:  its `core.place(..., { namesLike })`. */
function placeStylesIn(files: P.ASTNode[][]): Map<string, NameStyle | undefined> {
  const styles = new Map<string, NameStyle | undefined>()
  forEachNode(files, (node) => {
    if (!isCoreCall(node) || (node as P.ASTScopedMethodInvocation).methodName !== "place") return
    const details = (node as P.ASTScopedMethodInvocation).args.args?.[1]
    const object = details && unwrapped(details)
    if (!(object instanceof P.ASTObjectLiteral)) return
    const name = objectText(object, "name")
    const example = objectText(object, "namesLike")
    if (name) styles.set(name, example ? nameStyleLike(example) : undefined)
  })
  return styles
}

/** `getters` in an order each is declared after those it reads (a constant can't be read before it's set). */
/** Which of `names` (a component's values) `code` reads:  not an arrow's own parameter named so, nor a field. */
function valuesReadIn(code: string, names: string[]): string[] {
  const own = new Set(
    [...code.matchAll(/\(\s*([\w$]+)(?:\s*:[^()]*)?\)\s*=>|\b([\w$]+)\s*=>/g)].map((it) => it[1] ?? it[2])
  )
  return [...new Set(names)].filter(
    (name) => !own.has(name) && new RegExp(`(?<![\\w$.])${name.replace("$", "\\$")}\\b`).test(code)
  )
}

/**
 * A component's worked-out values, as written (`const tickets = useMemo(...)`), each after those it reads:  a read
 * filtered here by a value worked out (`buildId`) comes after it.  Otherwise in the order given.
 */
function declaredBeforeUse(lines: string[]): string[] {
  const named = lines.map((line) => /^const ([\w$]+)\b/.exec(line)?.[1])
  const ordered: string[] = []
  const visiting = new Set<number>()
  const visit = (at: number) => {
    if (ordered.includes(lines[at]!) || visiting.has(at)) return
    visiting.add(at)
    const value = lines[at]!.replace(/^const [\w$]+\s*=/, "")
    // an arrow's own parameter (`(ticket: Ticket) => ...`) is no read of a value named so
    const own = new Set(
      [...value.matchAll(/\(\s*([\w$]+)(?:\s*:[^()]*)?\)\s*=>|\b([\w$]+)\s*=>/g)].map((it) => it[1] ?? it[2])
    )
    named.forEach((name, other) => {
      if (
        name &&
        other !== at &&
        !own.has(name) &&
        new RegExp(`(?<![\\w$.])${name.replace("$", "\\$")}\\b`).test(value)
      )
        visit(other)
    })
    ordered.push(lines[at]!)
  }
  lines.forEach((_, at) => visit(at))
  return ordered
}

function orderedByUse(getters: P.ASTPropertyDefinition[], frame: Frame): P.ASTPropertyDefinition[] {
  const byName = new Map(getters.map((getter) => [getter.property.value, getter]))
  const ordered: P.ASTPropertyDefinition[] = []
  const visiting = new Set<P.ASTPropertyDefinition>()
  const visit = (getter: P.ASTPropertyDefinition) => {
    if (ordered.includes(getter) || visiting.has(getter)) return
    visiting.add(getter)
    forEachNode(getter.get!.body, (node) => {
      if (node instanceof P.ASTPropertyExpression && isSelf(node.object)) {
        const read = byName.get(node.property.value)
        if (read && frame.members.get(node.property.value)?.kind === "derived") visit(read)
      }
    })
    ordered.push(getter)
  }
  getters.forEach(visit)
  return ordered
}

/** React's not-ported list's shape, as Python's:  `{ about, groups: [{ why, names }] }`. */
export type NotPortedList = { about: string; groups: Array<{ why: string; names: string[] }> }

/** A plain value of TypeScript type `type`, for a state or a field with none given:  `""`, `0`, `false`, `[]`. */
function defaultFor(type: string): string {
  if (type === "string") return '""'
  if (type === "number") return "0"
  if (type === "boolean") return "false"
  if (type.endsWith("[]")) return "[]"
  return "undefined"
}

/** `name` as an object's key:  quoted when it isn't a plain name (`"hair color"`). */
function quotedKey(name: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name)
}

/** The prop a view's state starts as, when it has no value of its own to start with:  `initialCount`. */
function initialName(name: string): string {
  return `initial${upperFirst(name)}`
}

/** A read's filters its server is sent, as its hook's argument:  `{ makerId: 1 }`;  `""` for none. */
function filterArgument(onServer: ServerFilter[], params?: Record<string, string>): string {
  // one of the app's own hooks, handed a value under a name of its own (`ReactEndpoint.params`):  that name
  const named = (name: string) => params?.[name] ?? name
  return onServer.length ? `{ ${onServer.map((it) => `${quotedKey(named(it.name))}: ${it.value}`).join(", ")} }` : ""
}

/** A read's filters done here, as a test of `item`:  `product.inStock === true`. */
/**
 * A list read off `data`, what one of the app's own hooks answers:  under its key when it comes wrapped
 * (`ticketsPage?.results`), or the one thing it answers as a list of one (`status ? [status] : undefined`).
 * - `chained`:  more is done to it after (`.filter(...)`), so a list of one is in brackets
 */
function listOff(data: string, hook: ReactHook, chained = false): string {
  if (hook.rowsIn) return `${data}?.${hook.rowsIn}`
  return chained ? `(${data} ? [${data}] : undefined)` : `${data} ? [${data}] : undefined`
}

/** Does `declaration` ask whether it is type `typeName` (`if it is an instance view`), a type built on it? */
function asksIfItIs(declaration: P.ASTClassDeclaration, typeName: string): boolean {
  let asks = false
  forEachNode(membersOf(declaration), (node) => {
    if (asks || !isCoreCall(node) || (node as P.ASTScopedMethodInvocation).methodName !== "isOfType") return
    const [thing, type] = (node as P.ASTScopedMethodInvocation).args.args ?? []
    const said = type && textValue(type)
    asks = !!thing && isSelf(unwrapped(thing)) && !!said && plainWords(said) === plainWords(typeName)
  })
  return asks
}

/** How many a read's `page` asks for (`{ size: 3 }`, `the first 3 ...`), as Spell wrote it;  `undefined` for none. */
function pageSizeOf(page: P.ASTExpression | P.ASTNode | undefined): P.ASTExpression | undefined {
  const inner = page && unwrapped(page as P.ASTExpression)
  if (!(inner instanceof P.ASTObjectLiteral)) return undefined
  const others = (inner.properties ?? []).filter(
    (it) => !(it instanceof P.ASTObjectLiteralProperty) || it.property.value !== "size"
  )
  return others.length ? undefined : propertyOf(inner, "size")
}

function hereTest(item: string, here: Array<{ name: string; value: string }>): string {
  return here
    .map((it) => `${item}.${quotedKey(it.name) === it.name ? it.name : `[${JSON.stringify(it.name)}]`} === ${it.value}`)
    .join(" && ")
}

/** Is `text` one group in parentheses, `(a ?? b)`, not two side by side, `(a) + (b)`? */
function wrappedWhole(text: string): boolean {
  if (!text.startsWith("(") || !text.endsWith(")")) return false
  let depth = 0
  for (let at = 0; at < text.length; at++) {
    if (text[at] === "(") depth++
    else if (text[at] === ")") depth--
    if (depth === 0 && at < text.length - 1) return false
  }
  return true
}

/** `name` with its first letter small. */
function lowerFirst(name: string): string {
  return name.charAt(0).toLowerCase() + name.slice(1)
}

/** `name` with its first letter a capital. */
function upperFirst(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/**
 * JSX `drawn` with `last` drawn after what it holds:  inside it, when it's an element of the page's own taking more
 * than a line, or a fragment;  else the two in a fragment.
 */
function withLast(drawn: string, last: string[]): string {
  const lines = drawn.split("\n")
  const tag = /^<([a-z][\w-]*)?[\s>]/.exec(drawn)?.[1] ?? ""
  if (lines.length > 1 && lines.at(-1) === `</${tag}>`)
    return [...lines.slice(0, -1), indented(last.join("\n")), lines.at(-1)].join("\n")
  return wrapped("<>", [drawn.startsWith("<") ? drawn : `{${drawn}}`, ...last], "</>")
}

/** `statements` but their blank lines and comments. */
function drawnSteps(statements: P.ASTNode[]): P.ASTNode[] {
  return statements.filter((it) => !(it instanceof P.ASTBlankLine) && !(it instanceof P.ASTComment))
}

/** JSX `drawn` as a `return` gives it back:  in parentheses of its own when it takes more than a line. */
function returnedJSX(drawn: string): string {
  return drawn.includes("\n") ? `(\n${indented(drawn)}\n)` : drawn
}

/** `code`, each line indented 2 spaces. */
function indented(code: string): string {
  return code
    .split("\n")
    .map((line) => (line ? `  ${line}` : line))
    .join("\n")
}

/** `to`'s module, as `from` imports it:  `../types`. */

/** `name` as a tag's words:  `StatusPill` => `status-pill`. */
/** `listProps` and the list props each holds in turn, in one map, by their tags (`ComponentMap.listProps`). */
function everyListProp(listProps: Record<string, ListPropMap>): Record<string, ListPropMap> {
  const every: Record<string, ListPropMap> = {}
  for (const [tag, spec] of Object.entries(listProps)) {
    every[tag] = spec
    if (spec.listProps) Object.assign(every, everyListProp(spec.listProps))
  }
  return every
}

function kebab(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1-$2")
    .toLowerCase()
}

/**
 * The numbers in `declaration` that could be named (`ReactWriter.namedLiterals()`), each with the field it fills:
 * a field given (`with user id = 1`, `where its user id is 1`), or an id (`whose id is 1`).
 */
function literalsNamedIn(declaration: P.ASTClassDeclaration): Map<P.ASTNode, string> {
  const found = new Map<P.ASTNode, string>()
  forEachNode(declaration, (node) => {
    if (node instanceof P.ASTObjectLiteralProperty && node.value) {
      const value = unwrapped(node.value)
      if (value instanceof P.ASTNumericLiteral && Number(value.value) !== 0) found.set(value, node.property.value)
    }
    if (isCoreCall(node) && (node as P.ASTScopedMethodInvocation).methodName === "savedThingWithId") {
      const id = (node as P.ASTScopedMethodInvocation).args.args?.[1]
      const value = id && unwrapped(id)
      if (value instanceof P.ASTNumericLiteral) found.set(value, "id")
    }
  })
  return found
}

/** A field's name as a constant's:  `userId`, `user id` => `USER_ID`. */
function constantName(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .toUpperCase()
}

/** The value `field` is given in new thing `made`, by its Spell or its own name;  none when it isn't. */
function givenIn(
  made: P.ASTNewInstanceExpression,
  field: { spellName: string; name: string }
): P.ASTExpression | undefined {
  for (const property of made.props?.properties ?? [])
    if (
      property instanceof P.ASTObjectLiteralProperty &&
      (property.property.value === field.spellName || property.property.value === field.name)
    )
      return property.value
  return undefined
}

/** A literal's value, to tell two apart:  `undefined` for nothing, `"?"` for anything but a number or text. */
function literalOf(node: P.ASTExpression | undefined): string | undefined {
  const inner = node && unwrapped(node)
  if (!inner) return undefined
  if (inner instanceof P.ASTNumericLiteral || inner instanceof P.ASTStringLiteral) return String(inner.value)
  return "?"
}

/** `open`, `children` one a line, indented, `close`;  on one line when short and plain (`inline` for any short). */
function wrapped(open: string, children: string[], close: string, inline = false): string {
  if (!children.length) return `${open}${close}`
  const oneLine = `${open}${children.join("")}${close}`
  const plain = inline || !children.some((child) => child.startsWith("<"))
  if (plain && !oneLine.includes("\n") && oneLine.length <= JSX_LINE) return oneLine
  return `${open}\n${indented(children.join("\n"))}\n${close}`
}

/** The longest line written on one line by `wrapped()`. */
const JSX_LINE = 100

/** The longest start tag written on one line by `jsxTag()`:  the formatter's width. */
const PROPS_LINE = 120

/** Text in JSX:  as it is, a space kept at either end (`{" "}`), in a string when it holds what JSX reads. */
function jsxText(text: string): string {
  if (!text) return ""
  if (/[{}<>]/.test(text) || !text.trim()) return `{${JSON.stringify(text)}}`
  const lead = /^\s/.test(text) ? `{" "}` : ""
  const trail = /\s$/.test(text) ? `{" "}` : ""
  return `${lead}${text.trim()}${trail}`
}

/** `a ? (A) : b ? (B) : (last)`, each branch on lines of its own. */
function ternaryChain(branches: Array<[string, string]>, last: string): string {
  const lines = branches.map(([test, value], at) => `${at ? ") : " : ""}${test} ? (\n${indented(value)}\n`)
  return `${lines.join("")}) : (\n${indented(last)}\n)`
}

/**
 * `drawn` with a `key` on its root:  `<TodoItem key={todo.id} ... />`;
 * a fragment as `<Fragment key={...}>` (`importFragment` notes React's `Fragment` for its imports).
 */
function keyed(drawn: string, key: string, importFragment: (name: string) => void): string {
  if (drawn.startsWith("<>")) {
    importFragment("Fragment")
    return `<Fragment key={${key}}>${drawn.slice(2, -3)}</Fragment>`
  }
  const tag = /^<([\w.]+)/.exec(drawn)
  if (tag) return `<${tag[1]} key={${key}}${drawn.slice(tag[0].length)}`
  return drawn
}

/** A style's declaration said one way, to look it up:  `Min-Width:0 ` => `min-width: 0`. */
function declared(declaration: string): string {
  const at = declaration.indexOf(":")
  if (at < 0) return declaration.trim()
  const value = declaration
    .slice(at + 1)
    .trim()
    .replace(/\s+/g, " ")
  return `${declaration.slice(0, at).trim().toLowerCase()}: ${value}`
}

/** ` className="..."`, or `""` for none. */
function classProp(classes: string | undefined): string {
  return classes ? ` className="${classes}"` : ""
}

/** `props` with `classes` joined into their `className`. */
function withClasses(props: string[], classes: string[]): string[] {
  const joined = classes.filter(Boolean).join(" ")
  if (!joined) return props
  const at = props.findIndex((prop) => prop.startsWith("className="))
  if (at < 0) return [`className="${joined}"`, ...props]
  const given = props[at]!.slice("className=".length)
  const merged = /^"/.test(given) ? `"${joined} ${given.slice(1)}` : `{\`${joined} \${${given.slice(1, -1)}}\`}`
  return [...props.slice(0, at), `className=${merged}`, ...props.slice(at + 1)]
}

/** What `method` returns, when that's all it does (comments and blank lines aside). */
/** Does `method` use one of its own values in `names` (`its earlier parts`)? */
function usesOwn(method: P.ASTMethodDefinition, names: Set<string>): boolean {
  let uses = false
  forEachNode(method.body, (node) => {
    if (node instanceof P.ASTPropertyExpression && isSelf(node.object) && names.has(node.property.value)) uses = true
  })
  return uses
}

/**
 * A getter's values set before what it returns, when that's all it does first
 * (`set wanted to its instance's id`, then `return every asset where its scope id is wanted`):  each set, in order,
 * and what it returns.  `undefined` for any other shape, or one with none set first.
 */
function valuesThenReturned(
  method: P.ASTMethodDefinition
): { values: Array<{ name: string; value: P.ASTExpression }>; returned: P.ASTExpression } | undefined {
  const lines = (method.body?.statements ?? []).filter(
    (it) => !(it instanceof P.ASTBlankLine) && !(it instanceof P.ASTComment)
  )
  const last = lines.pop()
  if (!lines.length || !(last instanceof P.ASTReturnStatement) || !last.value) return undefined
  const values: Array<{ name: string; value: P.ASTExpression }> = []
  for (const line of lines) {
    const thing = line instanceof P.ASTAssignmentStatement ? unwrapped(line.thing) : undefined
    if (!(thing instanceof P.ASTVariableExpression) || !(line as P.ASTAssignmentStatement).value) return undefined
    values.push({ name: thing.name, value: (line as P.ASTAssignmentStatement).value })
  }
  return { values, returned: last.value }
}

/**
 * The type of the things a derived value's steps make a list of and return (`set found to a new list of queue
 * lines`, ..., `return found sorted by its words`):  `QueueLine`;  `undefined` when it makes none, or more than one.
 */
function madeListItemType(method: P.ASTMethodDefinition): string | undefined {
  const made = new Map<string, string>()
  forEachNode([method.body], (node) => {
    if (!(node instanceof P.ASTAssignmentStatement)) return
    const thing = unwrapped(node.thing)
    const value = unwrapped(node.value)
    const item =
      value instanceof P.ASTNewInstanceExpression && value.type.name === "List" && value.props
        ? objectText(value.props, "instanceType")
        : undefined
    if (thing instanceof P.ASTVariableExpression && item) made.set(thing.name, item)
  })
  if (made.size !== 1) return undefined
  const [[name, item]] = [...made]
  let returned = false
  forEachNode([method.body], (node) => {
    if (!(node instanceof P.ASTReturnStatement) || !node.value) return
    forEachNode([node.value], (inside) => {
      if (inside instanceof P.ASTVariableExpression && inside.name === name) returned = true
    })
  })
  return returned ? item : undefined
}

function returnedBy(method: P.ASTMethodDefinition): P.ASTExpression | undefined {
  const body = method.body as P.ASTNode & { statements?: P.ASTNode[] }
  const statements = Array.isArray(body.statements) ? body.statements : [body]
  const lines = statements.filter((it) => !(it instanceof P.ASTBlankLine) && !(it instanceof P.ASTComment))
  const [only] = lines
  if (lines.length !== 1) return undefined
  if (only instanceof P.ASTReturnStatement) return only.value
  return only instanceof P.ASTExpression ? only : undefined
}

/** The thing a getter is a draft of, when that's all it is (`its "draft" is a draft of its recipe`):  `its recipe`. */
function draftOfIn(method: P.ASTMethodDefinition): P.ASTExpression | undefined {
  let value = returnedBy(method)
  while (value instanceof P.ASTParenthesizedExpression || value instanceof P.ASTAwaitExpression)
    value = value.expression
  if (!value || !isCoreCall(value) || (value as P.ASTScopedMethodInvocation).methodName !== "draftOf") return undefined
  return (value as P.ASTScopedMethodInvocation).args.args?.[0] as P.ASTExpression | undefined
}

/** A getter's read of a place, when that's all it does:  `core.savedThings(Todo, ...)`, `core.savedThingWithId(...)`. */
function readCallOf(method: P.ASTMethodDefinition): P.ASTScopedMethodInvocation | undefined {
  return readCallIn(returnedBy(method))
}

/** `value`, when it's a read of one thing by its id or of every thing:  `readCallOf()`'s. */
function readCallIn(value: P.ASTExpression | undefined): P.ASTScopedMethodInvocation | undefined {
  while (value instanceof P.ASTParenthesizedExpression || value instanceof P.ASTAwaitExpression)
    value = value.expression
  if (!value || !isCoreCall(value)) return undefined
  const call = value as P.ASTScopedMethodInvocation
  return call.methodName === "savedThings" || call.methodName === "savedThingWithId" ? call : undefined
}

/**
 * A read of every thing of a type, looked through here, that `method` returns:
 * `core.sortedBy(core.filter(core.savedThings(Country, {}, "looks through"), ...), ...)`.
 * - `call`:  the read, every thing, with no filter of the place's;  `value`:  what looks through it
 * - `undefined` for any other shape, a bare read included (`readCallOf()`'s)
 */
function readLookedThrough(
  method: P.ASTMethodDefinition
): { call: P.ASTScopedMethodInvocation; value: P.ASTExpression } | undefined {
  let value = returnedBy(method)
  while (value instanceof P.ASTParenthesizedExpression) value = value.expression
  if (!value || !isCoreCall(value) || !LIST_RESULTS.has((value as P.ASTScopedMethodInvocation).methodName))
    return undefined
  let inner: P.ASTExpression | undefined = value
  while (inner && isCoreCall(inner) && LIST_RESULTS.has((inner as P.ASTScopedMethodInvocation).methodName)) {
    inner = unwrapped((inner as P.ASTScopedMethodInvocation).args.args?.[0] as P.ASTExpression)
    while (inner instanceof P.ASTAwaitExpression || inner instanceof P.ASTParenthesizedExpression)
      inner = unwrapped(inner.expression)
  }
  if (!inner || !isCoreCall(inner)) return undefined
  const call = inner as P.ASTScopedMethodInvocation
  if (call.methodName !== "savedThings") return undefined
  const query = call.args.args?.[1] && unwrapped(call.args.args[1] as P.ASTExpression)
  const isPlain = !query || (query instanceof P.ASTObjectLiteral && !query.properties?.length)
  return isPlain ? { call, value } : undefined
}

/** The type a read names, `Todo`, from its first value. */
function typeNameIn(node: P.ASTExpression): string | undefined {
  const inner = unwrapped(node) as P.ASTExpression & { name?: unknown; type?: { name?: unknown } }
  if (typeof inner.name === "string") return inner.name
  if (typeof inner.type?.name === "string") return inner.type.name
  return undefined
}

/** Object literal `object`'s value for `name`. */
function propertyOf(object: P.ASTObjectLiteral, name: string): P.ASTExpression | undefined {
  for (const property of object.properties ?? []) {
    if (property instanceof P.ASTObjectLiteralProperty && property.property.value === name)
      return property.value && unwrapped(property.value)
  }
  return undefined
}

/** An element's attributes, but those the drawing adds for Spell's page (`part`) and a child's slot (`in`, `slot`). */
/** A view's slot's name, `<children name="actions"/>`:  `actions`;  `children` for its default one. */
function slotNameOf(node: P.ASTJSXElement): string {
  const name = textValue(node.attrs?.find((it) => it.name === "name")?.value)
  return name ? name.replace(/[-\s]+(\w)/g, (_whole, letter: string) => letter.toUpperCase()) : "children"
}

/** A view's slots, from its drawings' `<children>`:  `actions`, `children`. */
function slotsIn(drawings: P.ASTPropertyDefinition[]): Set<string> {
  const slots = new Set<string>()
  forEachNode(
    drawings.map((it) => [it]),
    (node) => {
      if (node instanceof P.ASTJSXElement && /^(?:ui-)?slot$/.test(node.tagName)) slots.add(slotNameOf(node))
    }
  )
  return slots
}

/** The variable at the root of `node`, Spell's name:  `post` for `post's comments`. */
function rootVariableOf(node: P.ASTExpression): string | undefined {
  const root = rootOf(node)
  return root instanceof P.ASTVariableExpression && !isSelf(root) ? root.name : undefined
}

/** Is `node` a list a core call reads or works out (`every product where ...`), through an `await`? */
function isListResult(node: P.ASTExpression): boolean {
  let inner = unwrapped(node)
  if (inner instanceof P.ASTAwaitExpression) inner = unwrapped(inner.expression)
  return isCoreCall(inner) && LIST_CALLS.has((inner as P.ASTScopedMethodInvocation).methodName)
}

/** Does loop step `callback` set something of the thing it's handed (`set the in stock of product to yes`)? */
function changesItsItem(callback: P.ASTExpression | undefined): boolean {
  const method = callback && unwrapped(callback)
  const [item] = method instanceof P.ASTMethodDefinition ? (method.args ?? []) : []
  const name = item && (item as { name?: string }).name
  if (!name) return false
  let changes = false
  forEachNode(method, (inner) => {
    if (!(inner instanceof P.ASTAssignmentStatement)) return
    const thing = unwrapped(inner.thing)
    const root = thing instanceof P.ASTPropertyExpression ? rootOf(thing) : undefined
    if (root instanceof P.ASTVariableExpression && root.name === name) changes = true
  })
  return changes
}

/** Does `node` read a place, through what works it out (`every product where ...`)? */
function readsAPlace(node: P.ASTExpression): boolean {
  let found = false
  forEachNode(node, (inner) => {
    if (isCoreCall(inner) && (inner as P.ASTScopedMethodInvocation).methodName === "savedThings") found = true
  })
  return found
}

/** What `node` reads its properties of:  `aisle` of `aisle's items`. */
function rootOf(node: P.ASTExpression): P.ASTExpression {
  let inner = unwrapped(node)
  while (inner instanceof P.ASTPropertyExpression) inner = unwrapped(inner.object)
  return inner
}

/** Each page of a site among `files` (`static pages`, nested as its lines nest), with its address taken apart. */
function sitePagesIn(files: P.ASTNode[][]): SitePage[] {
  const pages: SitePage[] = []
  const entries = (list: P.ASTExpression | undefined) => {
    const inner = list && unwrapped(list)
    if (!(inner instanceof P.ASTListExpression)) return
    for (const item of inner.items ?? []) {
      const entry = unwrapped(item)
      if (!(entry instanceof P.ASTObjectLiteral)) continue
      const said = (key: string) => {
        const value = propertyOf(entry, key)
        return value && unquoted(textValue(value) ?? "")
      }
      const [name, page, address] = [said("name"), said("page"), said("address")]
      if (name && page && address?.startsWith("/")) {
        const [path = "", search = ""] = address.split("{")
        const route = path.split("/:")[0]!.replace(/\/$/, "")
        pages.push({
          name,
          page,
          path,
          route,
          params: [...path.matchAll(/:([\w-]+)(\?)?/g)].map(([, param, optional]) => ({
            name: param!,
            optional: !!optional
          })),
          query:
            /^\?([^}]*)\}?/
              .exec(search)?.[1]
              ?.split(",")
              .map((it) => it.trim())
              .filter(Boolean) ?? []
        })
      }
      entries(propertyOf(entry, "pages"))
    }
  }
  forEachNode(files, (node) => {
    if (node instanceof P.ASTStaticDefinition && node.name === "pages") entries(node.value)
  })
  return pages
}

/** The site's dialogs among `files` (`static dialogs`), each with the view it draws. */
function siteDialogsIn(files: P.ASTNode[][]): SiteDialog[] {
  const dialogs: SiteDialog[] = []
  forEachNode(files, (node) => {
    if (!(node instanceof P.ASTStaticDefinition) || node.name !== "dialogs") return
    const list = unwrapped(node.value)
    if (!(list instanceof P.ASTListExpression)) return
    for (const item of list.items ?? []) {
      const entry = unwrapped(item)
      if (!(entry instanceof P.ASTObjectLiteral)) continue
      const said = (key: string) => {
        const value = propertyOf(entry, key)
        return value && unquoted(textValue(value) ?? "")
      }
      const [name, view] = [said("name"), said("view")]
      if (name) dialogs.push({ name, ...(view && { view }) })
    }
  })
  return dialogs
}

/** Value `code` as a piece of an address, in a template string:  text encoded now, any other value as it's read. */
function encodedIn(code: string): string {
  const text = /^"([^"\\]*)"$/.exec(code)?.[1]
  return text !== undefined ? encodeURIComponent(text).replace(/[`$]/g, "\\$&") : `\${encodeURIComponent(${code})}`
}

/** `text` without the quotes a site's list keeps it in:  `"Ticket Screen"` => `Ticket Screen`. */
function unquoted(text: string): string {
  if (!/^".*"$/s.test(text)) return text
  try {
    return String(JSON.parse(text))
  } catch {
    return text.slice(1, -1)
  }
}

/** `words` as one plain run, to match a name said two ways:  `picked part`, `picked_part`, `pickedPart`. */
function plainWords(words: string): string {
  return words.toLowerCase().replace(/[^a-z0-9]/g, "")
}

/** Is `value`, a link's, an address of the app's own (`the address of ...`, `"/tickets/" + ...`), not another site's? */
function isOwnAddress(value: P.ASTExpression): boolean {
  let inner = unwrapped(value)
  if (inner instanceof P.ASTJSXLiveValue) inner = unwrapped(inner.expression)
  if (isCoreCall(inner) && (inner as P.ASTScopedMethodInvocation).methodName === "siteAddressOf") return true
  while (inner instanceof P.ASTInfixExpression) inner = unwrapped(inner.lhs)
  const text = textValue(inner)
  return text !== undefined && text.startsWith("/") && !text.startsWith("//")
}

/** The Spell UI event attribute `name` hears, by the event's name:  `on-ui-closed`, `onUi-closed` => `ui-closed`. */
function uiEventOf(name: string): string | undefined {
  const event = /^on-?(ui-?[A-Za-z][\w-]*)$/i.exec(name)?.[1]
  return (
    event &&
    kebab(event)
      .replace(/-+/g, "-")
      .replace(/^ui(?=[a-z])/, "ui-")
  )
}

/** The event attribute `name` hears, by the event's name:  `on-part-picked`, `onPart-picked` => `part-picked`. */
function eventOf(name: string): string | undefined {
  const event = /^on-?([A-Za-z][\w-]*)$/.exec(name)?.[1]
  return event && kebab(event).replace(/-+/g, "-")
}

/** Do `holds`, or any part they hold, hold the element before the widget (`"before"`)? */
function holdsBefore(holds: Held[]): boolean {
  return holdsHeld(holds, "before")
}

/** Do `holds`, or any part they hold (not one written for each child), hold `held`:  `"attribute heading"`? */
function holdsHeld(holds: Held[], held: string): boolean {
  return holds.some((it) => it === held || (typeof it !== "string" && !it.each && holdsHeld(it.holds ?? [], held)))
}

/** Is `name` an attribute a component takes as it is:  plain HTML's, `aria-*`, `data-*`, a handler? */
/** The first of `holds`' parts taking the widget's value (`PartMap.bind`), looking inside each in turn. */
function boundPartOf(holds: Held[]): PartMap | undefined {
  for (const held of holds) {
    if (typeof held === "string" || held.each) continue
    const found = held.bind ? held : boundPartOf(held.holds ?? [])
    if (found) return found
  }
  return undefined
}

/** Is `component`, as a profile names it, an HTML element (`code`, `div`), not a component:  a small first letter. */
function isHTMLElementName(component: string): boolean {
  return /^[a-z]/.test(component)
}

function isHTMLAttribute(name: string): boolean {
  return HTML_ATTRIBUTES.has(name) || /^(?:aria|data)-/.test(name) || /^on[A-Z]/.test(name)
}

/** The wrapper of Spell UI element `tag`:  `ui-comment` => `UiComment` (`ReactWrappers.nameOf()`). */
function wrapperName(tag: string): string {
  return ReactWrappers.nameOf(tag)
}

/**
 * A Lucide icon's lucide-react component, from its name in Spell (`lucide:arrow-up-right`):  `ArrowUpRight`.
 * - Each word a capital, numbers kept:  `arrow-down-0-1` => `ArrowDown01`, `axis-3d` => `Axis3d`, as lucide-react
 *   exports them (checked against lucide-react 0.5;  no Lucide name starts with a number).
 * - `undefined` for a name that isn't Lucide's.
 */
export function lucideComponentName(name: string): string | undefined {
  const lucide = /^lucide:([a-z0-9-]+)$/.exec(name)
  return lucide ? wrapperName(lucide[1]!) : undefined
}

/**
 * `name`, a page's (`Jsonplaceholder`), with the capitals of `fileName` when they're the same words (`JSONPlaceholder`):
 * a run of capitals one word, `JsonPlaceholder`.
 */
function pageNameLike(name: string, fileName: string | undefined): string {
  if (!fileName || fileName.replace(/[^a-z0-9]/gi, "").toLowerCase() !== name.toLowerCase()) return name
  const words = fileName.match(/[A-Z]+(?=[A-Z][a-z])|[A-Z]?[a-z0-9]+|[A-Z]+/g) ?? [name]
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join("")
}

/** The name of the file `declaration` is in, without its folder and `.spell`:  `JSONPlaceholder`. */
function fileNameOf(declaration: P.ASTClassDeclaration | undefined): string | undefined {
  const path = declaration?.match?.getScopeOfType(P.FileScope)?.path
  return path?.replace(/^.*\//, "").replace(/\.spell$/, "")
}
