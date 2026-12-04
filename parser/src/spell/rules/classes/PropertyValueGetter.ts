import { proto, upperFirst } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { getKnownType } from "spell/parser/spell/rules/types"
// Through the folder:  read only when called, once the folder has loaded
import { DefinePropertyHas } from "spell/parser/spell/rules/classes"
import { SpellConstant } from "spell/parser/spell/rules/constants"
import { PossessiveProperty } from "spell/parser/spell/rules/properties"
// Import directly to avoid circular import
import { Block } from "spell/parser/spell/rules/Block"
import { BlockLine } from "spell/parser/spell/rules/BlockLine"
import { SpellStatement } from "spell/parser/spell/rules/Statement"
import { DRAFT_DATATYPE } from "spell/parser/spell/rules/places/DraftOf"
import { type MethodBody } from "./classes.shared"

/** `core`'s reads of a place that run again whenever its rows change:  what's read off them is followed. */
const FOLLOWED_READS = new Set([
  "savedThings",
  "savedThingsSortedBy",
  "savedThingsMatching",
  "savedCount",
  "savedThingWithId",
  "savedThingsWithIds"
])

/** The type a getter's literal value says, by its rule, as its language's message writes it:  `a number` ... */
const LITERAL_TYPES: Record<string, SP.ParserMessageKey> = {
  number: "example-number",
  text: "example-text",
  boolean: "example-yes-or-no"
}

/**
 * `property_value_getter` rule:  `the value of a card is:` -- defines a property getter whose body is an inline
 * EXPRESSION or nested block (`{expression_body}?`), with `its`/`it` mapped to `this` inside.
 * - `getNestedScopeForMatch()` maps `it`/`its` to `this` via `mapItTo`, so the body can say
 *   `return the first word of the name` instead of repeating `of the card`.
 * - Compiles to a getter in its class running the parsed body, e.g.
 *   `the value of a card is its name` => `get value() { return this.name }`.
 * - Or as a possessive, in English (epic `language` T24):  `a card's value is its name`, the same getter.
 *   `a card' value is ...` is refused, saying to write `a card's value`.
 *   A plural with no article, `cards' value is ...`, is the same getter, warning to write `a card's value` (T26).
 * - A draft kept in a property, for separate Save and Cancel actions (epic `data` T135):
 *   `- its "draft" is a draft of its recipe` => `get draft() { return core.draftOf(this.recipe) }`.
 * - A worked-out value from a list of its own (epic `elemental-spell` P5, Q13):
 *
 *   ```spell
 *   - its "color" is one of red, black:
 *   	red if it is a diamond or it is a heart
 *   	black otherwise
 *   	- it "is (color)"
 *   	- it "is a (color) card"
 *   ```
 *
 *   - Its list is declared as a stored property's is (`DefinePropertyHas.declareEnumeration()`):
 *     `static Colors = ["red", "black"]`, the kind `card color`, the constants `red` and `black`.
 *   - Its BULLETED lines (`- it "is (color)"`) are its members, NOT its body:  its aliases, parsed as the type's
 *     outline body parses them, and compiled after the getter -- see `parseNestedBlock()`.
 *     Any getter's indented body may have them, its value lines first.
 */
export class PropertyValueGetter extends SpellStatement<
  "property|type|specifier?|body?",
  { valueKind?: boolean; inheritedType?: string; inheritedOutput?: string; members?: P.Match }
> {
  @proto static alias = "statement"
  @proto static declares: P.DeclaresSpec = { kind: "property", name: "property", of: "type" }

  /**
   * Refused on a built-in type -- see `SpellStatement.refuseBuiltInType()`.
   * - Notes whether its type is a VALUE kind, e.g. `the "color" of a suit is: ...` -- see `value_kind`.
   * - With its subject left out, in a type's outline body (`- score is its rank * 2`), it's a declaration:
   *   it outranks setting a variable, `score is ...` (epic page `outline-spell`, P9).
   * - In an outline body, a body that's just a value warns -- see `warnIfAlwaysTheSame()`.
   * - A super-type's property it gives a value, e.g. a tableau's `- its layout is vertical` for a pile's `layout`:
   *   the getter has that property's type, so TypeScript takes it as the same property (epic `outline-spell` P27).
   */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    // a possessive with no article, its owner singular:  not ours (epic `language` T26)
    if (!match || !PossessiveProperty.warnIfNoArticle(match)) return undefined
    if (getKnownType(match.groups.type).valueKind) match.data.valueKind = true
    // ... once its body parsed:  `- color is red if ... otherwise it is black` is `property_value_either`'s
    const bodyParsed = !!this.getBody(match) || match.length === tokens.length
    if (!match.groups.type.length && bodyParsed) match.priority = Priority.declaration
    // with a list of its own, `- its "color" is one of red, black:`, it's a declaration too:  it outranks the
    // stored property's line, `define_property_has`, which would read the line all but its colon (epic `elemental-spell` P5)
    // -- with no colon, only when value lines are indented under it (T93);  else it's that stored property
    if (match.groups.specifier) {
      const colon = PropertyValueGetter.endsWithColon(match)
      if (!colon && !PropertyValueGetter.hasValueLinesBelow(match)) return undefined
      // no colon:  the same words as the stored property's, and it says more
      match.priority = colon ? Priority.declaration : Priority.aboveDeclaration
    }
    // a draft kept in a property, `- its "draft" is a draft of its recipe`:  the stored property's line would read
    // `a draft` as a type named `Draft`, which there's none of (epic `data` T135)
    if (this.getBody(match)?.datatype === DRAFT_DATATYPE) match.priority = Priority.aboveDeclaration
    match.data.inheritedType = PropertyValueGetter.inheritedTypeOf(
      getKnownType(match.groups.type),
      `${match.groups.property.value}`,
      scope
    )
    PropertyValueGetter.noteInheritedMember(match, this.getBody(match))
    // a quoted value that isn't one of its values:  `- its lock is "banana"` (epic `language` P39)
    const member = getKnownType(match.groups.type).inheritedMember(`${match.groups.property.value}`)
    const wrongValue = SpellConstant.wrongValueMessage(scope, member, this.getBody(match))
    if (wrongValue) return SpellStatement.refuse(match, wrongValue)
    this.warnIfAlwaysTheSame(match)
    this.warnIfReadsAfterWait(match)
    // a possessive misspelled, `a card' value is ...` (epic `language` T24)
    PossessiveProperty.refuseIfDeclarationMisspelled(match)
    return SpellStatement.refuseBuiltInType(match, match.groups.type, match.groups.property)
  }

  /** Does `match`'s line say its body follows, with a colon after its list of values? */
  private static endsWithColon(match: P.Match): boolean {
    const body = (match.data as { body?: P.Match }).body
    const head = body ? match.tokens.filter((token) => !body.tokens.includes(token)) : match.tokens
    return `${head.at(-1)?.value}` === ":"
  }

  /**
   * Are value lines indented under the line being read (epic `language` T93), e.g. `red if it is a heart`?
   * - A line of code starting with one of `match`'s values:  `red`, `black` (or `"red"`, quoted).
   * - Anything else is a member's line, its alias (`it "is (color)"`, Spanish's `"está mostrando (mostrando)"`),
   *   or comments alone, its description:  then it's a stored property.
   */
  private static hasValueLinesBelow(match: P.Match): boolean {
    const block = SpellStatement.blockBelow()
    const specifier = (match.groups as { specifier?: P.Match }).specifier
    if (!block || !specifier) return false
    const unquoted = (token: P.Token | undefined) => `${token?.value ?? ""}`.replace(/^["']|["']$/g, "")
    const values = new Set(specifier.tokens.map(unquoted))
    return SpellStatement.codeLinesOf(block).some(({ tokens }) => values.has(unquoted(tokens[0])))
  }

  /**
   * Warn when a getter reads a member of something else after its first wait, e.g. `the rank of the kitchen`:
   * what's read after a wait isn't followed, so its value won't change when that does (epic `language` P8).
   * - Its own members are:  see `core.waitedValue()`'s `follows`.
   * - A wait said in its own body:  a slow action it calls isn't known until the whole project is.
   */
  private warnIfReadsAfterWait(match: P.MatchFor<this>): void {
    const message = SP.Language.of(match.scope).parserMessage("reads-after-wait")
    SP.SpellWarnings.noteIf(match, message, () => PropertyValueGetter.readsAfterWait(match))
  }

  /** Does `match`'s getter read a member of something else after a wait in its own body? */
  private static readsAfterWait(match: P.Match): boolean {
    let hasWaited = false
    let found = false
    P.forEachNode(match.AST, (node) => {
      if (node instanceof P.ASTAwaitExpression) hasWaited = true
      // a read of a place runs again whenever its rows change, so what's read off them is followed
      else if (node instanceof P.ASTScopedMethodInvocation && P.CORE_CALLS_THAT_WAIT.has(node.methodName))
        hasWaited = !FOLLOWED_READS.has(node.methodName) || hasWaited
      else if (hasWaited && node instanceof P.ASTPropertyExpression && !(node.object instanceof P.ASTSelfLiteral)) {
        found = true
      }
    })
    return found
  }

  /**
   * SIDE EFFECT:  an inherited member given a value in the language's own words compiles by the member's name,
   * in the member's values (epic `notebook` I1), e.g. `- su candado es "bloqueado"` => `get lock() { return "locked" }`.
   */
  private static noteInheritedMember(match: P.MatchFor<PropertyValueGetter>, body: P.Match | undefined): void {
    const member = getKnownType(match.groups.type).inheritedMember(`${match.groups.property.value}`)
    if (member?.output) match.data.inheritedOutput = member.output
    SpellConstant.sayForMember(member, body)
  }

  /**
   * The datatype of the super-type's property we give a value -- `undefined` if none declares it.
   * - Its own, e.g. `number`;  else, for one of a list (`- its "layout" is one of stacked or vertical`),
   *   the kind of its values, e.g. `PileLayout` -- see `DefinePropertyHas.declareKind()`.
   */
  static inheritedTypeOf(typeScope: P.TypeScope, words: string, scope: P.Scope): string | undefined {
    const { superType } = typeScope
    const owner = superType
      ? scope
          .getType(superType)
          ?.chain()
          .find((type) => type.variables.get(words, "LOCAL_ONLY"))
      : undefined
    const member = owner?.variables.get(words, "LOCAL_ONLY")
    if (!owner || !member) return undefined
    if (typeof member.datatype === "string") return member.datatype
    const kind = SP.Language.of(scope).propertyKindType(owner.name, `${member.name}`)
    return scope.getType(kind)?.valueKind?.property ? kind : undefined
  }

  /**
   * SIDE EFFECT:  warns when an outline body's getter is just a value, e.g. `- score is 0`:
   * always 0, never the score of the thing -- most likely meant as a type, `- score is a number`.
   * - Only in an outline body (`it` / `its` / no subject), where a property's line looks the same either way.
   * - Not when a super-type declares it already:  `- droppable is no` in a stock pile's body is a stock pile's
   *   value for a pile's `droppable` (epic page `outline-spell`, P26).
   */
  private warnIfAlwaysTheSame(match: P.MatchFor<this>): void {
    const body = this.getBody(match)
    const literalType = LITERAL_TYPES[`${body?.rule.name}`]
    if (!body || !literalType || !SpellStatement.subjectWords(match)) return
    const name = match.groups.property.raw
    const { superType } = getKnownType(match.groups.type)
    if (superType && match.scope.getType(superType)?.getMember(`${match.groups.property.value}`)) return
    const language = SP.Language.of(match.scope)
    const type = language.parserMessage(literalType)
    SP.SpellWarnings.note(
      match,
      language.parserMessage("always-the-same", { name: `${name}`, value: body.inputText.trim(), type })
    )
  }

  /**
   * SIDE EFFECT:  records the property on its type -- see `P.TypeScope.declareProperty()`.
   * - Later lines read it, e.g. `the value of the card`'s datatype:
   *   so editing a getter's line re-parses what follows (epic page D9).
   * - An edit to its indented body does only if what it returns changes -- see `mutateScopeFromBody()`.
   * - A value kind's property reads as a call of its static method, e.g. `Suit.color({it})`:  its `readAs`.
   */
  mutateScope(match: P.MatchFor<this>) {
    const { type, property, specifier } = match.groups
    const typeScope = getKnownType(type)
    // a value kind's is its static method, which `readAs` reads;  anything else's, a getter
    const readAs = match.data.valueKind ? `${typeScope.name}.${property.value}({it})` : undefined
    const member = typeScope.inheritedMember(`${property.value}`)
    typeScope.declareProperty(`${property.value}`, match, {
      asWritten: property.raw,
      readAs,
      output: member?.output,
      valueOutputs: member?.valueOutputs,
      listedValues: member?.listedValues
    })
    // its own list of values, `one of red, black`:  as a stored property's
    const values = specifier?.AST
    if (values instanceof P.ASTEnumeration) {
      const written = `${property.raw ?? property.value}`
      DefinePropertyHas.declareEnumeration(match, typeScope, { name: `${property.value}`, written }, values.values)
    }
  }

  /**
   * Parse `nestedBlock`, our indented body:  its value lines as our body, its BULLETED lines (`- it "is (color)"`)
   * as our members (epic `elemental-spell` P5).
   * - The members parse as the type's outline body does, in a `P.SubjectScope` of our type, AFTER our body:
   *   so each is committed (an alias's rules land in the file), and its blanks find our list of values.
   * - A bulleted line's own indented block goes with it.
   * - SIDE EFFECT:  records them as `match.data.members`, and in our groups as `members`.
   */
  parseNestedBlock(statement: P.Match, nestedBlock: P.BlockToken): P.Match | undefined {
    const { values, members } = PropertyValueGetter.splitMembers(nestedBlock)
    if (!members) return super.parseNestedBlock(statement, nestedBlock)
    const body = values ? super.parseNestedBlock(statement, values) : undefined
    const { type } = (statement as P.MatchFor<this>).groups
    const scope = new P.SubjectScope({ parentScope: statement.scope, subject: `${type.value}`, declaredBy: statement })
    const parsed = scope.parser?.parse([members], "block", scope)
    if (parsed) {
      statement.addMatch(parsed, "members")
      statement.data.members = parsed
    }
    return body
  }

  /**
   * `block` split into its value lines and its bulleted lines, each a `P.BlockToken` of its own -- `undefined` for
   * a part it hasn't.  A line's indented block goes with the line above it.
   */
  private static splitMembers(block: P.BlockToken): { values?: P.BlockToken; members?: P.BlockToken } {
    const values: Array<P.LineToken | P.BlockToken> = []
    const members: Array<P.LineToken | P.BlockToken> = []
    let into = values
    for (const token of block.tokens) {
      if (token instanceof P.LineToken) into = BlockLine.isBullet(token.tokens) ? members : values
      into.push(token)
    }
    const blockOf = (tokens: Array<P.LineToken | P.BlockToken>) => {
      const [first] = tokens
      if (!first) return undefined
      return new P.BlockToken({ ...block.record, start: first.start, line: first.line, ch: first.ch, tokens })
    }
    return { values: blockOf(values), members: blockOf(members) }
  }

  /**
   * SIDE EFFECT:  now our body has parsed, what it returns is the property's `datatype` --
   * if we declared it, and nothing gave it one first, e.g. `a card has a value as number`.
   * - See `getReturnedDatatype()`.
   * - Journaled.  Returns it, so `BlockLine.reparseBody()` can tell when an edit changes it.
   */
  mutateScopeFromBody(match: P.MatchFor<this>): string | undefined {
    const { type, property } = match.groups
    const datatype = this.getReturnedDatatype(match)
    const variable = getKnownType(type).variables.get(`${property.value}`, "LOCAL_ONLY")
    // ours:  noted on our match, or the match we're a re-bodied clone of -- see `P.ScopeList.noteDeclared()`
    const declared = (match.data as { declared?: unknown[] }).declared
    const isOurs =
      !!declared && (variable?.declaredBy?.data as { declared?: unknown[] } | undefined)?.declared === declared
    if (datatype && variable && isOurs && !variable.datatype) {
      P.ParseJournal.assign(match.scope.parser?.journal, variable, { datatype })
    }
    // what an inline value measures, too:  `its "time left" is the next weekend - now` is a duration (epic `language` P63)
    const body = this.getBody(match)
    const measure = body && !body.is(Block) ? SP.measureOf(body) : undefined
    if (measure && variable && isOurs && !variable.measure) {
      P.ParseJournal.assign(match.scope.parser?.journal, variable, { measure })
    }
    return datatype
  }
  /**
   * Nested scope for the getter body -- maps `its`/`it` to `this` so the body can say `its name`.
   * - A value kind's:  `it` / `the suit` are its argument, the value, e.g. `static color(suit)`.
   */
  getNestedScopeForMatch(match: P.MatchFor<this>): P.MethodScope {
    const { type } = match.groups
    const typeScope = getKnownType(type)
    const datatype = SP.typeName(typeScope.name)
    if (match.data.valueKind) {
      return new P.MethodScope({
        parentScope: match.scope,
        args: [{ name: typeScope.instanceName, datatype }],
        mapItTo: typeScope.instanceName,
        itDatatype: datatype,
        declaredBy: match
      })
    }
    return new P.MethodScope({
      parentScope: match.scope,
      thisVar: typeScope.instanceName,
      mapItTo: "this",
      itDatatype: SP.typeName(typeScope.name),
      declaredBy: match
    })
  }
  getAST(match: P.MatchFor<this>): P.ASTPropertyDefinition | P.ASTStaticMethod | P.ASTStatementGroup {
    const getter = this.getterAST(match)
    const values = match.groups.specifier?.AST
    const members = match.data.members?.AST
    if (!(values instanceof P.ASTEnumeration) && !members) return getter
    // its list of values first, e.g. `static Colors = ["red", "black"]`, then the getter, then its members
    const statements: NonNullable<P.ASTStatementGroup["statements"]> = []
    if (values instanceof P.ASTEnumeration) {
      const name = P.pluralize(upperFirst(`${match.groups.property.value}`))
      const type = P.matchAST<P.ASTTypeExpression>(match.groups.type)
      statements.push(new P.ASTStaticDefinition(match, { type, name, value: values }))
    }
    statements.push(getter)
    if (members) statements.push(members as P.ASTStatement)
    return new P.ASTStatementGroup(match, { statements })
  }

  /** The getter itself, or a value kind's static method -- see `getAST()`. */
  private getterAST(match: P.MatchFor<this>): P.ASTPropertyDefinition | P.ASTStaticMethod {
    const { type, property } = match.groups
    if (match.data.valueKind) {
      const typeAST = P.matchAST<P.ASTTypeExpression>(type)
      const value = new P.ASTVariableExpression(match, { name: P.instanceCase(typeAST.name) })
      return new P.ASTStaticMethod(match, {
        type: typeAST,
        name: `${property.value}`,
        method: new P.ASTMethodDefinition(match, { args: [value], body: P.matchAST<MethodBody>(this.getBody(match)) })
      })
    }
    return new P.ASTPropertyDefinition(match, {
      type: P.matchAST<P.ASTTypeExpression>(type),
      property: match.data.inheritedOutput
        ? new P.ASTPropertyLiteral(property, match.data.inheritedOutput)
        : P.matchAST<P.ASTPropertyLiteral>(property),
      get: new P.ASTMethodDefinition(match, {
        body: P.matchAST<MethodBody>(this.getBody(match)),
        datatype: match.data.inheritedType
      })
    })
  }
}
