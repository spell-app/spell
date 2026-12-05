import { proto, upperFirst, type PropRule } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { SubjectIts } from "spell/parser/spell/rules/types"
// Through the folder, not its own file:  importing its file would load it first,
// but `outline_specifier_enum` registers AFTER us, and the registration order must not change.
// Read only when called, once the folder has loaded.
import {
  MustRule,
  OutlineSpecifierEnum,
  OutlineSpecifierMedia,
  OutlineSpecifierSort,
  OutlineSpecifierSearch,
  OutlineSpecifierList,
  OutlineSpecifierYesNoOrNothing,
  PropertyBodyMust,
  QuotedPropertyFormula,
  TypeSpecifierEnum,
  TypeSpecifierTextKind
} from "spell/parser/spell/rules/classes"
import { QuotedTypeExpression } from "spell/parser/spell/rules/methods"
import { QuotedMember } from "spell/parser/spell/rules/properties"
// Through the folder:  read only when called, once the folder has loaded
import { noteMediaName } from "spell/parser/spell/rules/UI"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"
import { PreferencePerCollection } from "./PreferencePerCollection"

/**
 * What may follow a property's declaration:  its RULES -- see `DefinePropertyHas.rulesOf()` (epic `property-editor` P9).
 * - its length in letters, on its line:  `, with maximum length 1`, `, with a minimum length of 2`
 *   (Owen, 2026-11-04, epic `atmosphere`)
 * - the property holding the id it's loaded by, a link's:  `, loaded by author key` (epic `data-explorer` P7)
 * - where a list under each thing is read, its address:  `, loaded from "/posts/{id}/comments"` (epic `data` P67, Q145)
 * - one on its line:  `, which must not be empty`
 * - an indented body of them:  `- it must not be empty`
 */
export const RULES =
  "(or [nothing:{word:text} or])? (,? stored as {storedAs:text})? (,? loaded by {loadedBy:member_words})? (,? loaded from {loadedFrom:text})? (,? with a? ((minimum:minimum)|(maximum:maximum)) length of? {lengthCount:number})? (,? which must {rule:must_rule})? {nested_statements}?"

/** The built-in member a new thing a member holds is named by:  every thing's `id` -- see `withMemberId()`. */
const MEMBER_ID = "id"

/** The kind of place whose rows link to each other by address. */
const WEB_SERVER = "web server"

/**
 * `define_property_has` rule:  declares an instance property on `type`,
 * optionally constrained/initialized by a `type_specifier`.
 * - e.g. `a card has a suit as one of clubs, diamonds, hearts, spades`
 * - e.g. `todos have a title as text`
 * - `Priority.declaration`, so this wins over other `{type} has|have ...` -ish statement rules.
 * - SIDE EFFECT: stubs `type` into `scope.types` if not yet declared -- see `P.TypeScope.getOrStub()`.
 * - SIDE EFFECT: when `specifier` is an enumeration, also:
 *   - adds a pluralized class variable holding the raw values, e.g. `Suits`, which `card suits` reads
 *     through `class_member` -- and its instance twin, so `the suits of the card` finds it
 *   - adds string values to `scope.constants`
 * - Its name is `member_words`, e.g. `a card has short rank as text`;  the article is optional.
 * - With no type, e.g. `a calculator has an input`, it asks for one:  a warning -- see `warnUntyped()`.
 * - Compiles to a reactive getter / setter pair in its class, its type declared in the class's schema:
 *   see `P.ASTReactiveProperty`.
 *   - e.g. `a player has a name as text` =>
 *     - `static { this.declareProp("name", { type: "text" }) }`
 *     - `get name() { return this.getProp("name") }`
 *     - `set name(value) { this.setProp("name", value) }`
 * - An enumeration's values also go on the class, e.g. `static Suits = ["clubs", ...]` -- see `class_member`.
 * - A new thing it holds from the start takes the member's name as its `id`, unless its line gives one:
 *   `"T1" is a new tableau` => `init: () => new Tableau({ id: "T1" })` -- see `withMemberId()`.
 *   Not a thing of a type saved in a place:  that's a draft, saved as a new row of its own.
 * - Its RULES, what its value must be (epic `property-editor` P9):
 *   - on its line:  `, which must ...`;  its length, `, with maximum length 1`;  `required`, in `a required date`
 *   - indented under it:  `- it must ...` (`property_body_must`)
 *   - Both say a `must_rule`;  and `as a url` / `as an email` brings one.
 *   - They go in its declaration, `{ type: "text", rules: [{ type: "empty" }] }`,
 *     and on its record, for its declarations (`P.TypeScope.addPropertyRules()`).
 * - A PREFERENCE, kept for the person from one visit to the next (epic `data-explorer` P4):
 *   `- its "theme" is a preference:  one of light or dark, with default light` =>
 *   `{ oneOf: ..., remembered: true }`;  `, for each tab` => `remembered: "tab"` (`spell/parser/core/remembered`).
 *   - A rule on a line of its own, `- its title must ...`, is `property_must`'s.
 */
export class DefinePropertyHas extends SpellStatement<
  "type|property|specifier?|nothing?|storedAs?|loadedBy?|loadedFrom?|minimum?|maximum?|lengthCount?|rule?|body?|preference?|each_tab?",
  { valueType?: P.TypeScope; builtInName?: string; ownName?: string }
> {
  @proto static priority = Priority.declaration
  @proto static alias = "statement"
  @proto static declares: P.DeclaresSpec = { kind: "property", name: "property", of: "type", detail: "specifier" }

  /**
   * Refused on a built-in type -- see `SpellStatement.refuseBuiltInType()`.
   * - A built-in member a type may declare again, e.g. a list's `name`, in the language's own words
   *   (`nombre`):  notes the member's name, `data.builtInName`, which it declares and compiles to.
   * - Notes the type its specifier names, e.g. `Suit` for `its "suit" is a suit`:
   *   if it's a VALUE kind, its setter checks against its list -- see `value_kind`.
   *   - The type's RECORD, read when compiling, as a call reads `data.method.returns`.
   *   - Why:  a value kind may be declared further down, e.g. the deck below the card,
   *     so here it's still a stub (epic page `outline-spell`, issue I3).
   */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    // it stops short of its line, so it isn't what's meant:  a worked-out value, which reads the whole line
    // (`- its "high cards" is cards in its cards where ...`, not `cards`, then words nothing reads;  epic `data` I1)
    if (match.groups.type.is(SubjectIts) && match.length < tokens.length) return undefined
    const { specifier } = match.groups
    const valueType = specifier?.datatype ? scope.types?.get(specifier.datatype) : undefined
    if (valueType) match.data.valueType = valueType
    DefinePropertyHas.warnUntyped(match)
    const { type, property } = match.groups
    const refused = SpellStatement.refuseBuiltInType(match, type, property, specifier?.datatype, { givesWay: true })
    if (refused !== match) return refused
    const builtIn = SP.builtInStoredMember(scope.types?.get(`${type.value}`), `${property.value}`)
    // a field named as a member that gives way to it, a place's `its "id" is a number`:  the field's, under a name
    // of its own, `id field` (`idField`), so the two never meet;  `its spell id` reads the member (epic `data` P54)
    if (builtIn?.member.givesWay) match.data.ownName = `${builtIn.name}Field`
    // a built-in member in the language's own words, e.g. Spanish's `una pila tiene un nombre como texto`:
    // it declares the member, `name`, not a property of its own
    else if (builtIn && builtIn.name !== property.value) match.data.builtInName = builtIn.name
    return match
  }

  /** Name of the property `match` declares, as its type knows it:  its words', or the built-in member's it names. */
  static propertyName(match: P.MatchFor<DefinePropertyHas>): string {
    return match.data.builtInName ?? `${match.groups.property.value}`
  }

  /**
   * Name of the property `match` declares, as it compiles:  `propertyName()`, unless it's a field named as a member
   * that gives way to it (`SP.BuiltInMember.givesWay`):  then a name of its own, `id field` (`idField`), stored as `id`.
   */
  static compiledName(match: P.MatchFor<DefinePropertyHas>): string {
    return match.data.ownName ?? DefinePropertyHas.propertyName(match)
  }

  /**
   * Refuse a type which, by a chain of `a new ...` properties, makes itself:  it could never finish being made.
   * - e.g. `a chicken has an egg as a new egg`, `an egg has a chicken as a new chicken` (epic `language`, r2).
   * - Asked when errors are gathered:  the other half may be further down, or in another file.
   * - A property holding one, with no `new`, breaks the chain:  nothing's made until an action makes it.
   */
  private static refuseCircle(match: P.MatchFor<DefinePropertyHas>, type: P.TypeScope): void {
    const circle = () => DefinePropertyHas.circleFrom(type)
    const language = SP.Language.of(match.scope)
    const nameOf = (it: P.TypeScope) => SP.SpellWarnings.exampleNoun(match.scope, it, "definite")
    const message = () =>
      language.parserMessage("made-from-each-other", {
        circle: upperFirst((circle() ?? [type]).map(nameOf).join(" => "))
      })
    SP.SpellWarnings.refuseIf(match, message, () => !!circle())
  }

  /**
   * Where a list under each thing of a type is read, when its property's line says it (epic `data` P67, Q145):
   * `its "comments" is a list of comments, loaded from "/posts/{id}/comments"`.
   * - The property's words, the address, and the lines under it (its own refresh and wait);  `undefined` for any other line.
   * - Its type's place reads it, as it does `its comments are loaded from "..."` (`ListLoadedFrom`).
   */
  static loadedFromOf(match: P.Match): { property: string; path: string; body: P.Match | undefined } | undefined {
    if (!match.is(DefinePropertyHas)) return undefined
    const { loadedFrom, property } = match.groups
    if (!loadedFrom) return undefined
    const text = (each: P.Match) => `${each.raw ?? ""}`.trim().replace(/^["'`]|["'`]$/g, "")
    return { property: text(property), path: text(loadedFrom), body: (match.rule as DefinePropertyHas).getBody(match) }
  }

  /**
   * Refuse a link loaded by an id that can't be (epic `data-explorer` P7):
   * - its type declares no property by that name, its own or a parent's:  `its "job" is a job, loaded by job id`
   *   with no `its "job id" is text`
   * - what it links to is kept in no place:  there's nowhere to ask for it by its id
   * - Asked when errors are gathered:  either line may be further down, or in another file.
   */
  private static refuseLoadedByNothing(match: P.MatchFor<DefinePropertyHas>, type: P.TypeScope): void {
    const { scope } = match
    const language = SP.Language.of(scope)
    const name = `${match.groups.loadedBy!.value}`
    const written = `${match.groups.loadedBy!.raw ?? name}`.trim()
    const property = `${match.groups.property.raw ?? match.groups.property.value}`.trim().replace(/^["']|["']$/g, "")
    const AType = () => upperFirst(SP.SpellWarnings.exampleNoun(scope, type))
    const hasIt = () => type.chain().some((each) => !!each.variables.get(name, "LOCAL_ONLY"))
    SP.SpellWarnings.refuseIf(
      match,
      () => language.parserMessage("loaded-by-no-property", { AType: AType(), name: written, property }),
      () => !hasIt(),
      match.groups.loadedBy
    )
    const datatype = match.groups.specifier?.datatype
    const target = scope.types?.get(P.itemTypeOf(datatype) ?? datatype ?? "")
    SP.SpellWarnings.refuseIf(
      match,
      () =>
        language.parserMessage("loaded-by-not-saved", {
          AType: upperFirst(SP.SpellWarnings.exampleNoun(scope, target ?? type)),
          property
        }),
      () => !target?.savedPlace()
    )
  }

  /** The chain of types `start` makes as it's made, back to `start`:  `[chicken, egg, chicken]`, or `undefined`. */
  private static circleFrom(start: P.TypeScope): P.TypeScope[] | undefined {
    const seen = new Set<P.TypeScope>()
    const walk = (type: P.TypeScope, path: P.TypeScope[]): P.TypeScope[] | undefined => {
      for (const next of DefinePropertyHas.typesMadeBy(type)) {
        if (next.isA(start)) return [...path, next]
        if (seen.has(next)) continue
        seen.add(next)
        const found = walk(next, [...path, next])
        if (found) return found
      }
      return undefined
    }
    return walk(start, [start])
  }

  /** The types `type`, or a type it's built on, makes as it's made:  each property that's `a new ...`. */
  private static typesMadeBy(type: P.TypeScope): P.TypeScope[] {
    return type.chain().flatMap((each) =>
      each.variables
        .get()
        .filter(
          (variable) =>
            (variable.declaredBy?.groups as { specifier?: P.Match } | undefined)?.specifier?.AST instanceof
            P.ASTNewInstanceExpression
        )
        .flatMap((variable) => each.parentScope?.types?.get(`${variable.datatype}`) ?? [])
    )
  }

  /**
   * Ask for a type it doesn't say (epic `output-targets`, Q24):  a warning, the property compiles as it is.
   * - none at all, e.g. `a calculator has an input` => `Say what "input" is, e.g. "a calculator has an input as text"`
   * - a list of nothing said, e.g. `a todos-app has tasks as a new list` =>
   *   `Say what "tasks" holds, e.g. "a todos-app has tasks as a new list of tasks"`
   * - NOT an enumeration (`as one of ...`), a type, a new thing, or a list of something:  they say.
   */
  private static warnUntyped(match: P.MatchFor<DefinePropertyHas>): void {
    const { property, specifier } = match.groups
    const words = property.raw ?? `${property.value}`
    const said = match.inputText.trim()
    const language = SP.Language.of(match.scope)
    if (!specifier) {
      const type = SP.SpellWarnings.exampleType(match.scope, words)
      SP.SpellWarnings.note(match, language.parserMessage("untyped-property", { name: words, line: said, type }))
    } else if (specifier.datatype === "list") {
      const items = SP.SpellWarnings.exampleItemType(match.scope, words)
      // the line up to its specifier:  `a todos-app has tasks`
      const line = said.slice(0, said.length - specifier.inputText.trim().length).trimEnd()
      // `its "books" is a new list`:  the verb's said already, and `is as a new list` wouldn't parse
      const message = /\bas$|\bcomo$/.test(specifier.inputText.trim().split(/\s+/)[0]!)
        ? "untyped-list-property"
        : "untyped-list-property-is"
      SP.SpellWarnings.note(match, language.parserMessage(message, { name: words, line, items }))
    }
  }

  /**
   * SIDE EFFECT:  declares the KIND of an enumerated property's values (epic `spanish` P22),
   * e.g. `card suit` for a card's `its "suit" is one of clubs, diamonds, hearts or spades`.
   * - Named in the language's word order (`SP.Language.propertyKindName()`):  `card suit`, `palo de carta`.
   * - So another type can say `its "suit" is a card suit`:  one of the card's suits, `Card.Suits`.
   *   And `card suits` / `every card suit` is that list, `a random card suit` one of it.
   * - A `P.TypeScope` with a `valueKind` naming its `property`:  no class of its own, so nothing compiles for it,
   *   and the project neither exports it nor writes it in its declarations (`P.ValueKind.property`).
   * - Claims a stub of it:  a mention above, or the pre-pass's (`SpellParser.declaredTypes()`).
   * - A type declared with that name keeps it, e.g. `a card suit is a thing`:  no kind then.
   * - Returns its name, e.g. `CardSuit` -- `undefined` when another type has it.
   */
  private static declareKind(
    match: P.Match,
    typeScope: P.TypeScope,
    values: Array<string | number>,
    listName: string,
    property: { name: string; written: string }
  ): string | undefined {
    const { scope } = match
    const language = SP.Language.of(scope)
    const name = language.propertyKindType(typeScope.name, property.written)
    const valueKind = { values, listOn: typeScope.name, listName, property: property.name }
    const existing = scope.types?.get(name)
    if (!existing) scope.types?.add({ name, valueKind, declaredBy: match })
    // a stub, or ours from an earlier parse of this statement -- see `P.TypeScope.sameStatement()`
    else if (existing.stub || P.TypeScope.sameStatement(existing.declaredBy, match)) {
      existing.claim(match, undefined, { valueKind })
    } else if (existing.declaredBy !== match) return undefined
    return name
  }

  mutateScope(match: P.MatchFor<this>) {
    const { scope } = match
    const { type, property, specifier } = match.groups
    const specifierAST = specifier?.AST

    const typeName = type.value
    const typeScope = P.TypeScope.getOrStub(scope, typeName, match)
    // what its specifier says it holds, e.g. `text`, `choice`, `thing` for `as a new thing`
    const name = DefinePropertyHas.propertyName(match)
    // what it measures, if it's a measure:  `its "height" is a length in cm` (epic `language` P23)
    const { measure } = (specifier?.data ?? {}) as { measure?: P.Measure }
    const { ownName: output } = match.data
    const own = output ? { output } : {}
    typeScope.declareProperty(name, match, { asWritten: property.raw, datatype: specifier?.datatype, measure, ...own })
    if (specifierAST instanceof P.ASTNewInstanceExpression) DefinePropertyHas.refuseCircle(match, typeScope)
    if (match.groups.loadedBy) DefinePropertyHas.refuseLoadedByNothing(match, typeScope)
    // a sound or a video, by its name:  `play sound "card slide"` finds it (epic `language` P65)
    if (specifier?.is(OutlineSpecifierMedia)) noteMediaName(scope, `${property.raw ?? property.value}`)
    const lineRules = DefinePropertyHas.lineRulesOf(match)
    if (lineRules.length) typeScope.addPropertyRules(name, lineRules, match)

    // If there is a specifier as enumerated values, add rules to match it
    if (specifierAST instanceof P.ASTEnumeration) {
      DefinePropertyHas.declareEnumeration(
        match,
        typeScope,
        { name, written: `${property.raw ?? property.value}` },
        specifierAST.values
      )
    }
  }

  /**
   * SIDE EFFECT:  declares a property's own list of values on `typeScope`, e.g. a card's `one of clubs, diamonds ...`:
   * - its class variable, by the property's name made plural (`Suits`), and its instance twin -- `card suits`,
   *   `the suits of the card`
   * - the kind of its values, e.g. `card suit` -- see `declareKind()`
   * - each text value as a constant, so `it is clubs` reads it
   * - Shared with `property_value_getter`'s worked-out value from its own list, `- its "color" is one of red, black:`
   *   (epic `elemental-spell` P5).
   */
  static declareEnumeration(
    match: P.Match,
    typeScope: P.TypeScope,
    property: { name: string; written: string },
    values: Array<string | number>
  ): void {
    const { scope } = match
    const groupName = P.pluralize(upperFirst(property.name))
    // the kind of its values, e.g. `card suit`:  its list is a list of them, so a loop over it knows each is one
    const kind = DefinePropertyHas.declareKind(match, typeScope, values, groupName, property)
    const varProps: P.ScopeVariableProps & { enumeration: Array<string | number> } = {
      name: groupName,
      datatype: kind && P.listOf(kind),
      enumeration: values,
      initializer: P.enumerationInitializer(values),
      declaredBy: match
    }
    // Add variables to scope for lookup elsewhere
    typeScope.classVariables.add({ ...varProps })
    typeScope.variables.add({ ...varProps })

    // Add enumeration string values to scope as constants.
    values.forEach((value) => {
      if (typeof value === "string") scope.constants?.add({ name: value, declaredBy: match })
    })

    // the property remembers its list:  it's what a quoted value is checked against, and what `it is clubs` finds
    const record = typeScope.variables.get(property.name, "LOCAL_ONLY")
    if (record) P.ParseJournal.assign(scope.parser?.journal, record, { listedValues: values })
  }

  /**
   * The scope of our body, the rules indented under us:  a `P.SubjectScope` declared by us, so its lines find us.
   * - `it` there is our property, not the type (`property_body_must`).
   */
  getNestedScopeForMatch(match: P.MatchFor<this>): P.SubjectScope {
    return new P.SubjectScope({ parentScope: match.scope, subject: `${match.groups.type.value}`, declaredBy: match })
  }

  /**
   * SIDE EFFECT:  once our body has parsed, our property records every rule we say, its own line's and its body's.
   * - Returns them, as text, so an edit changing them re-parses what follows.
   */
  mutateScopeFromBody(match: P.Match): string | undefined {
    DefinePropertyHas.warnAboutOtherLines(match as P.MatchFor<DefinePropertyHas>)
    const rules = DefinePropertyHas.rulesOf(match as P.MatchFor<DefinePropertyHas>)
    if (!rules.length) return undefined
    const { type } = (match as P.MatchFor<DefinePropertyHas>).groups
    const name = DefinePropertyHas.propertyName(match as P.MatchFor<DefinePropertyHas>)
    P.TypeScope.getOrStub(match.scope, `${type.value}`, match).addPropertyRules(name, rules, match)
    return JSON.stringify(rules)
  }

  /**
   * The statements of `match`'s body, one per line that has one:  its rules (`- it must ...`), its aliases
   * (`- it "is a (suit)"`) and anything else written there.
   */
  static bodyStatementsOf(match: P.MatchFor<DefinePropertyHas>): P.Match[] {
    const lines = (match.rule as DefinePropertyHas).getBody(match)?.matched ?? []
    return lines.flatMap((line) => {
      const statement = line instanceof P.Match ? (line.data as { statement?: P.Match }).statement : undefined
      return statement ? [statement] : []
    })
  }

  /**
   * Is `statement` one a property's body is for:  one of its rules, or one of its aliases (epic `elemental-spell` Q13)?
   * - e.g. under `- its "suit" is one of clubs, ...`:  `- it must not be empty`, `- it "is a (suit)"`
   */
  static isPropertyBodyStatement(statement: P.Match): boolean {
    return statement.is(PropertyBodyMust) || statement.is(QuotedPropertyFormula) || statement.is(QuotedTypeExpression)
  }

  /**
   * SIDE EFFECT:  warns about each line under a property that is neither one of its rules nor one of its aliases,
   * e.g. a `- to turn it over:` indented by mistake:  it still compiles, as if it were written after the property.
   */
  private static warnAboutOtherLines(match: P.MatchFor<DefinePropertyHas>): void {
    const language = SP.Language.of(match.scope)
    for (const statement of DefinePropertyHas.bodyStatementsOf(match)) {
      if (DefinePropertyHas.isPropertyBodyStatement(statement)) continue
      // a list loaded from its own address takes its own refresh and wait under it (epic `data` P67)
      if (match.groups.loadedFrom && isPlaceLine(statement)) continue
      SP.SpellWarnings.note(statement, language.parserMessage("not-a-property-body-line"))
    }
  }

  /**
   * The rules `match` says on its own line, in order:
   * - `required` (`a required date`):  `{ type: "empty" }`, as `must not be empty`
   * - `as a url` / `as an email`:  text that must be one
   * - `, with maximum length 1`:  `{ type: "maxLength", value: "1" }`, in letters, as `must be at most 1 letter long`
   * - `, which must ...`
   * - Reads ONLY matches:  pure.
   */
  static lineRulesOf(match: P.MatchFor<DefinePropertyHas>): PropRule[] {
    const rules: PropRule[] = []
    const { rule, specifier, minimum, lengthCount } = match.groups
    if ((specifier?.groups as { required?: P.Match } | undefined)?.required) rules.push({ type: "empty" })
    if (specifier?.is(TypeSpecifierTextKind)) rules.push(TypeSpecifierTextKind.ruleOf(specifier))
    if (lengthCount) rules.push({ type: minimum ? "minLength" : "maxLength", value: `${lengthCount.value}` })
    if (rule) rules.push(MustRule.ruleOf(rule as P.MatchFor<MustRule>))
    return rules
  }

  /**
   * Every rule `match` says, in order:  its line's (`, which must ...`), then its body's (`- it must ...`).
   * - Reads ONLY matches:  pure, for `getAST()` too.
   */
  static rulesOf(match: P.MatchFor<DefinePropertyHas>): PropRule[] {
    const rules = DefinePropertyHas.lineRulesOf(match)
    for (const statement of DefinePropertyHas.bodyStatementsOf(match)) {
      if (statement.is(PropertyBodyMust)) rules.push(MustRule.ruleOf(statement.groups.rule as P.MatchFor<MustRule>))
    }
    return rules
  }

  /**
   * The long form of an outline line -- see `SpellStatement.getLongForm()`:
   * - `its "rank" is a number` => `a card has a rank as a number`
   * - `its direction is up or down` => `a card has a direction as one of up or down`
   * - `its "people" is a list of people` => `a friend-list has a people as a new list of people`
   * - the same with the subject left out (epic page `outline-spell`, P8):  `"rank" is a number`
   */
  getLongForm(match: P.Match): string | undefined {
    const params = SpellStatement.longFormParams(match)
    const { type, property, specifier } = match.groups as { type: P.Match; property: P.Match; specifier?: P.Match }
    // `its "rank" is ...`, or `"rank" is ...`:  NOT `it has ...` / `has ...`, which say it as the sentence style does
    const isItsForm = type.is(SubjectIts) || (!type.length && property.start === match.start)
    if (!params || !isItsForm) return super.getLongForm(match)
    const language = SP.Language.of(match.scope)
    const propertyWords = `${property.raw}`
    const has = { ...params, property: propertyWords, aProperty: language.withArticle("indefinite", propertyWords) }
    const said = specifier?.inputText.trim()
    if (!said) return language.parserMessage("long-form-has", has)
    // `its "status" as one of ...` (epic `data` J289):  its specifier says its `as` / `como` already
    if (specifier!.is(TypeSpecifierEnum) && !specifier.is(OutlineSpecifierEnum)) {
      return language.parserMessage("long-form-has-as", { ...has, specifier: said.replace(/^\S+\s+/, "") })
    }
    // an enumeration with no `either` / `one of`:  no words before its list
    if (specifier!.is(OutlineSpecifierEnum) && (specifier.groups.enumeration as P.Match).start === specifier.start) {
      return language.parserMessage("long-form-has-one-of", { ...has, values: said })
    }
    // `a list of people`, which a sentence says `as a new list of people`
    if (specifier!.is(OutlineSpecifierList)) {
      const items = `${(specifier.groups.instanceType as P.Match).raw}`
      return language.parserMessage("long-form-has-list", { ...has, items })
    }
    return language.parserMessage("long-form-has-as", { ...has, specifier: said })
  }

  getAST(match: P.MatchFor<this>): P.ASTStatementGroup {
    const { type, property } = match.groups
    const typeAST = P.matchAST<P.ASTTypeExpression>(type)
    const statements: NonNullable<P.ASTStatementGroup["statements"]> = []
    // what its setter warns about -- see `SC.PropCheck`
    const check = new P.ASTObjectLiteral(match)
    let initializer: P.ASTExpression | undefined
    let early: boolean | undefined

    const specifier = match.groups.specifier?.AST
    // Enumerated values as strings/numbers/etc, as a static on the class, e.g. `Card.Suits`
    if (specifier instanceof P.ASTEnumeration) {
      const name = P.pluralize(upperFirst(property.value))
      statements.push(new P.ASTStaticDefinition(match, { type: typeAST, name, value: specifier }))
      check.addProp("oneOf", new P.ASTPropertyExpression(match, { object: typeAST, property: name }))
      // `one of a, b or nothing`:  unset, or a place's `null`, it's nothing, with no warning (`PropInfo.orNothing`)
      if (specifier.orNothing) check.addProp("orNothing", new P.ASTBooleanLiteral(match, true))
      // where it starts, on its line:  `one of up or down, with default down` (epic `language` P48)
      const { start, word } = (match.groups.specifier?.groups ?? {}) as { start?: P.Match; word?: P.Match }
      initializer = word
        ? new P.ASTStringLiteral(word, { value: JSON.stringify(`${word.value}`) })
        : (start?.AST as P.ASTExpression | undefined)
    }
    // instance specifier:  a default, made once per instance -- a list's says what it holds, for saving
    else if (specifier instanceof P.ASTNewInstanceExpression) {
      initializer = DefinePropertyHas.withMemberId(match, specifier)
      const itemType = DefinePropertyHas.itemTypeOf(specifier)
      if (itemType) check.addProp("itemType", itemType)
    }
    // a sound or a video, made with its thing so its name is found at once:  `its "card slide" is a sound at "..."`
    // (epic `language` P65)
    else if (match.groups.specifier?.is(OutlineSpecifierMedia)) {
      initializer = OutlineSpecifierMedia.madeAs(match.groups.specifier, `${property.raw ?? property.value}`)
      early = true
    }
    // a sort a page holds, and where it starts:  `its "order" is a sort:  completion, newest first`
    else if (match.groups.specifier?.is(OutlineSpecifierSort)) {
      initializer = P.asAST<P.ASTExpression>(match.groups.specifier.AST)
    }
    // a search a page holds, empty to start:  `its "searches" is a search` (epic `data-explorer` P3)
    else if (match.groups.specifier?.is(OutlineSpecifierSearch)) {
      initializer = P.asAST<P.ASTExpression>(match.groups.specifier.AST)
    }
    // a value kind, e.g. `a suit`:  one of its list, e.g. `Deck.Suits` -- its values are plain text.  Read when set:
    // the list's class names ours (`static instanceType = Card`), so one of the two is defined second
    else if (match.data.valueType?.valueKind) {
      const { listOn, listName } = match.data.valueType.valueKind
      const list = new P.ASTPropertyExpression(match, {
        object: new P.ASTTypeExpression(match, { name: listOn }),
        property: listName
      })
      check.addProp("oneOf", new P.ASTMethodDefinition(match, { inline: true, body: list }))
    }
    // type
    else if (specifier) {
      // Only `type_specifier_datatype`/`type_specifier_yes_or_no` can produce a `specifier` that reaches here,
      // both of which return a `TypeExpression`.
      // Not statically provable:  `type_specifier`'s `getAST()` can only be typed as returning `ASTNode` in general.
      const typeExpression = specifier as P.ASTTypeExpression
      // a type's name as text, so a writer can read the type:  `TSWriter` types the property from it.
      // Checked at runtime by its class's name:  see `P.ASTTypeExpression.runtimeName`.
      check.addProp("type", new P.ASTTypeNameLiteral(match, { value: typeExpression.runtimeName, quote: "'" }))
      // a yes or no that can be nothing:  unset, it reads as nothing, not no (`PropInfo.orNothing`)
      if (match.groups.specifier?.is(OutlineSpecifierYesNoOrNothing))
        check.addProp("orNothing", new P.ASTBooleanLiteral(match, true))
      // where it starts:  `a number starting at 0`, made once per instance
      initializer = (match.groups.specifier?.groups as { start?: P.Match } | undefined)?.start?.AST as
        | P.ASTExpression
        | undefined
    }
    // its rules, what its value must be (epic `property-editor` P9)
    const rules = DefinePropertyHas.rulesOf(match)
    if (rules.length) {
      const items = rules.map((rule) => MustRule.astOf(match, rule))
      check.addProp("rules", new P.ASTArrayLiteral(match, { items }))
    }

    // a preference, kept for the person (epic `data-explorer` P4):  `its "theme" is a preference:  one of light or dark`
    // => `remembered: true`;  `, for each tab` => `remembered: "tab"`, this browser tab's only (`core/remembered.ts`)
    // ... and every value a preference per collection keeps, `its "visible" is yes or no` under its
    // `for each property in the collection`, kept as its line says (epic `data-explorer` I5)
    const remembered = match.groups.preference
      ? match.groups.each_tab
        ? "tab"
        : true
      : PreferencePerCollection.rememberedOf(match.scope.getType(`${match.groups.type.value}`))
    if (remembered) {
      check.addProp(
        "remembered",
        remembered === "tab"
          ? new P.ASTStringLiteral(match, { value: JSON.stringify("tab") })
          : new P.ASTBooleanLiteral(match, { value: true })
      )
    }

    // what its place calls it, and its words for no value:  `stored as "avg_ht"`, `or "unknown"` (epic `data` P23)
    // a field under a name of its own (`idField`) is its place's by the name it was written with
    const { storedAs } = match.groups
    const stored = storedAs ? textOf(storedAs) : match.data.ownName && DefinePropertyHas.propertyName(match)
    if (stored) check.addProp("storedAs", new P.ASTStringLiteral(match, { value: JSON.stringify(stored) }))
    const nothingAs = DefinePropertyHas.nothingWordsOf(match)
    if (nothingAs.length) {
      const items = nothingAs.map((word) => new P.ASTStringLiteral(match, { value: JSON.stringify(word) }))
      check.addProp("nothingAs", new P.ASTArrayLiteral(match, { items }))
    }

    // a link loaded by the id another property holds:  `its "job" is a job, loaded by job id` (epic `data-explorer` P7)
    const { loadedBy } = match.groups
    const linksTo = loadedBy ? DefinePropertyHas.loadedTypeOf(match) : DefinePropertyHas.linkedTypeOf(match)
    if (linksTo && !(specifier instanceof P.ASTNewInstanceExpression))
      check.addProp("link", new P.ASTBooleanLiteral(match, { value: true }))
    // it holds nothing itself:  no place is asked for it, and it's never written
    if (linksTo && loadedBy) check.addProp("inPlaces", new P.ASTBooleanLiteral(match, { value: false }))
    statements.push(
      new P.ASTReactiveProperty(match, {
        type: typeAST,
        property: DefinePropertyHas.compiledName(match),
        check: check.properties.length ? check : undefined,
        initializer,
        ...(early && { early }),
        ...(linksTo && { linksTo: new P.ASTTypeExpression(match, { name: linksTo }) }),
        ...(linksTo && loadedBy && { loadedBy: new P.ASTPropertyLiteral(loadedBy, `${loadedBy.value}`) })
      })
    )
    // what its body says besides its rules, e.g. its aliases (epic `elemental-spell` Q13):  compiled after it,
    // as if written after its line, each with its `SPELL: DECLARES` comment, so an importer reads them too
    const body = this.getBody(match)
    // its body's first lines, when they're its description, are written above it (epic `language` P48)
    const description = new Set(body?.data.describes ? SP.Block.descriptionLinesOf(body) : [])
    for (const line of (body?.matched ?? []) as P.Match[]) {
      if (description.has(line)) continue
      const statement = (line.data as { statement?: P.Match }).statement
      if (statement?.is(PropertyBodyMust)) continue
      const declares = statement && SP.SpellDeclarations.commentFor(statement)
      if (declares) statements.push(declares)
      const ast = line.AST
      if (ast) statements.push(ast as P.ASTStatement)
    }
    return new P.ASTStatementGroup(match, { statements })
  }

  /**
   * `made`, a new thing a member holds from the start, with the member's name as its `id`:
   * `"T1" is a new tableau` => `new Tableau({ id: "T1" })` (Owen, 2026-11-12).
   * - So the thing is found by that name, `tableau T1`, `<tableau "T1"/>`, with no `with name "T1"`:
   *   `core.thingNamed()` matches a chosen id after names.
   * - Its name as one word, each word as written (`QuotedMember.idOf()`, language T147):  `"discard pile"` =>
   *   `discard-pile`, what `<discard-pile "discard pile"/>` names it by.
   * - Not when its line gives an `id` itself:  `with id "first"` wins.
   * - Not a new LIST:  it's made when first read, and its member's name is no id of a thing (`madeEarly()`).
   * - Not a thing of a type saved in a place, e.g. Recipe Box's `"new recipe" is a new recipe`:
   *   that's a draft, added as a new row when it's done, and every row needs an id of its own.
   *   - Its type's RECORD, read when compiling (`data.valueType`):  the line saying where it's saved may be further down.
   * - A new AST, `made` left as it is:  `getAST()` stays pure.
   */
  private static withMemberId(
    match: P.MatchFor<DefinePropertyHas>,
    made: P.ASTNewInstanceExpression
  ): P.ASTNewInstanceExpression {
    if (made.type.name === "List" || match.data.valueType?.savedPlace()) return made
    const said = made.props?.properties ?? []
    const hasId = said.some((it) => it instanceof P.ASTObjectLiteralProperty && it.property.value === MEMBER_ID)
    if (hasId) return made
    const props = new P.ASTObjectLiteral(made.props?.match ?? match, { properties: said })
    const { property } = match.groups
    const words = property.raw === undefined ? `${property.value}` : textOf(property)
    const id = new P.ASTStringLiteral(property, { value: QuotedMember.idOf(words), quote: '"' })
    props.properties.unshift(new P.ASTObjectLiteralProperty(match, { property: MEMBER_ID, value: id }))
    return new P.ASTNewInstanceExpression(made.match, { type: made.type, props })
  }

  /** The words its place writes for no value, as written:  `["n/a", "unknown"]` for `or "n/a" or "unknown"`. */
  static nothingWordsOf(match: P.MatchFor<DefinePropertyHas>): string[] {
    const list = match.groups.nothing as P.Match | undefined
    const said = (list?.matched ?? []).filter((item): item is P.Match => item instanceof P.Match && !!item.raw)
    return said.filter((item) => /^["']/.test(`${item.raw}`)).map(textOf)
  }

  /**
   * The name of the saved type this property holds the address of, or a list of:  `undefined` if it doesn't (epic `data` I33).
   * - e.g. `its "homeworld" is a planet`, `its "films" is a list of films`, on a type on a web server:
   *   such a server's rows link to each other by address, and a read of one follows it.
   * - Read when compiling, as a kind's list is:  the line saying where the other type lives may be further down.
   * - Only a web server, for now:  what other places hold is a reference, or the thing itself, read at once.
   * - A type kept nowhere, inside a web server's row, links too (epic `data` P27):  PokéAPI's `types` entries,
   *   whose `type` is `{ "name": "electric", "url": "https://..." }`.  Handed the thing itself, it holds it, as ever.
   */
  private static linkedTypeOf(match: P.MatchFor<DefinePropertyHas>): string | undefined {
    const { scope } = match
    const ownSaved = scope.types?.get(`${match.groups.type.value}`)?.savedPlace()
    if (ownSaved && ownSaved.placeType.placeKind !== WEB_SERVER) return undefined
    const datatype = match.groups.specifier?.datatype
    const name = P.itemTypeOf(datatype) ?? datatype
    const target = name ? scope.types?.get(name) : undefined
    const targetSaved = target?.savedPlace()
    if (!target || !targetSaved || (!ownSaved && targetSaved.placeType.placeKind !== WEB_SERVER)) return undefined
    return target.name
  }

  /**
   * The name of the saved type a link loaded by an id reads, or a list of:  `undefined` if it's kept in no place
   * (epic `data-explorer` P7).
   * - e.g. `Job` for `its "job" is a job, loaded by job id`:  reading it asks the job's place for the one job with
   *   the id its `job id` holds, by any kind of place, as `the job whose id is its job id` does.
   * - Read when compiling, as `linkedTypeOf()`:  the line saying where the other type lives may be further down.
   */
  private static loadedTypeOf(match: P.MatchFor<DefinePropertyHas>): string | undefined {
    const datatype = match.groups.specifier?.datatype
    const name = P.itemTypeOf(datatype) ?? datatype
    const target = name ? match.scope.types?.get(name) : undefined
    return target?.savedPlace() ? target.name : undefined
  }

  /**
   * What a new list holds, as its schema says it:  `'Task'` for `new List({ instanceType: "Task" })`.
   * - So saving knows a list of people holds people, before it holds any (epic `people-and-orgs`, P1).
   * - `undefined` for a new thing, or a list that doesn't say.
   */
  private static itemTypeOf(made: P.ASTNewInstanceExpression): P.ASTStringLiteral | undefined {
    if (made.type.name !== "List") return undefined
    const said = made.props?.properties.find(
      (it): it is P.ASTObjectLiteralProperty =>
        it instanceof P.ASTObjectLiteralProperty && it.property.value === "instanceType"
    )?.value
    if (!(said instanceof P.ASTStringLiteral)) return undefined
    return new P.ASTStringLiteral(said.match, { value: said.value, quote: "'" })
  }
}

/** A text's words, without its quotes. */
function textOf(text: P.Match): string {
  return `${text.raw}`.trim().replace(/^["'`]|["'`]$/g, "")
}

/** Is `statement` a place's line (`PlaceDetail`'s), by its rule's own say:  a list's refresh or wait under its address. */
function isPlaceLine(statement: P.Match): boolean {
  return typeof (statement.rule as { detailOf?: unknown }).detailOf === "function"
}
