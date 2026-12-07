import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
// Through the folder:  read only when called, once the folder has loaded
import { NewThing, type PropsRead } from "spell/parser/spell/rules/classes"
// Import directly to avoid circular import
import { ParseError } from "spell/parser/spell/rules/ParseError"
import { SpellStatement } from "spell/parser/spell/rules/Statement"

/**
 * `dashed_list` rule:  a list written one item to a line, each starting `- `, indented under the line it ends with
 * its `:` -- Spell's way to write a list one item to a line:
 *
 *   its "sizes" is a list of numbers:
 *   	- 25
 *   	- 50
 *   its "columns" is a list of table columns:
 *   	- property = "name", title = "Name"
 *
 * - The `:` is the line's last word, right after the words that say a list, and the line takes no body of its own:
 *   `a list of ...` / `a new list of ...` (`new_list`, `outline_specifier_list`), or `set X to:` where X is a list
 *   already (`assignment`).  Each of those takes it as its last group, and reads its items as its type says:
 *   `DashedList.read()`.
 * - Its items are the lines indented under that line:  it reads what's under the line (`SpellStatement.blockBelow()`),
 *   so the line's statement takes no body there (`commitStatement()`, `endingIn()`), and the line is read again whole
 *   when they change (`readsBelow`).
 * - Each line:  `name = value` pairs make a new item of the list's type, checked as `a new <type> with ...` is;
 *   else one value, which must be one of the list's items.  A blank line or a comment doesn't end it.
 * - Compiles to the list `[...]` does, one item a line:  `[25, 50]`, `[new TableColumn({ ... }), ...]`.
 * - What's wrong is said on the line it's about (`DashedReading.errors`), gathered by `BlockLine` (`errorsIn()`).
 */
export class DashedList extends P.Sequence<never, { block?: P.BlockToken; reading?: DashedReading }> {
  @proto static datatype = "list"

  /** Only as the line's last word:  the `:` its items follow. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match || match.length !== tokens.length) return undefined
    const block = SpellStatement.blockBelow()
    if (block) match.data.block = block
    return match
  }

  /** A `list of` what its items say, when they all say the same:  as `[...]`'s, or as its owner read it. */
  getDatatype(match: P.MatchFor<this>): P.Datatype | undefined {
    return DashedList.readingOf(match).datatype
  }

  getAST(match: P.MatchFor<this>): P.ASTListExpression {
    return new P.ASTListExpression(match, { items: DashedList.itemsAST(match, DashedList.readingOf(match)) })
  }

  ////////////////
  // ## Reading its items
  ////////////////

  /** How `match` reads:  as its owner read it (`read()`, kept by `keep()`), else with no type to go by. */
  static readingOf(match: P.Match): DashedReading {
    const data = match.data as { reading?: DashedReading }
    data.reading ??= DashedList.read(match, undefined)
    return data.reading
  }

  /** Keep `reading` as how `match` reads:  its owner's, once that's the line's statement (its `mutateScope()`). */
  static keep(match: P.Match, reading: DashedReading): void {
    ;(match.data as { reading?: DashedReading }).reading = reading
  }

  /**
   * `match`'s items, read as items of `itemType` (`number`, `TableColumn`):  each one, and what's wrong, on its line.
   * - `itemType` undefined:  plain values, its datatype what they all are;  a line of pairs has no type to make, so
   *   it's wrong, as `untyped` says (`Say what "columns" holds ...`).
   * - A lookup:  call it WHILE PARSING, from the owner's `parse()`.
   */
  static read(match: P.Match, itemType: P.Datatype | undefined, untyped?: string): DashedReading {
    const { scope } = match
    const language = SP.Language.of(scope)
    const items: DashedItem[] = []
    const errors: P.Match[] = []
    const wrong = (tokens: P.Token[], message: string) =>
      errors.push(SP.spellParser.createParseError(scope, tokens, message))
    const block = (match.data as { block?: P.BlockToken }).block
    const lines = block ? SpellStatement.codeLinesOf(block) : []
    const names = itemType ? DashedList.namesOf(scope, itemType) : undefined
    if (!lines.length) {
      const example = DashedList.exampleOf(scope, itemType)
      wrong(match.tokens, language.parserMessage("dashed-list-nothing-under", { example }))
      return { items, errors, datatype: itemType ? P.listOf(itemType) : "list" }
    }
    for (const item of block!.tokens) {
      // something indented under an item:  one item to a line
      if (item instanceof P.BlockToken) {
        const [first] = SpellStatement.codeLinesOf(item)
        if (first) wrong(first.tokens, language.parserMessage("dashed-list-nested"))
        continue
      }
      if (!(item instanceof P.LineToken)) continue
      const tokens = item.tokens.filter((token) => !(token instanceof P.CommentToken))
      if (!tokens.length) continue
      if (!DashedList.isBullet(tokens)) {
        wrong(tokens, language.parserMessage("dashed-list-needs-dash"))
        continue
      }
      const words = tokens.slice(1)
      // a rule about the list:  it goes on the list's line (`- it must not be empty`)
      const rule = itemType ? DashedList.ruleIn(scope, words) : undefined
      if (rule) {
        wrong(tokens, language.parserMessage("dashed-list-rule-under-colon", { rule: rule.inputText.trim() }))
        continue
      }
      // pairs:  a new item of the list's type
      if (words.some((token) => token instanceof P.SymbolToken && token.value === "=")) {
        if (!itemType || !names) {
          wrong(tokens, untyped ?? language.parserMessage("dashed-list-needs-dash"))
          continue
        }
        if (DashedList.isPlainValue(scope, itemType)) {
          const props = DashedList.fullParse(scope, words, "object_literal_properties")
          const first = (props?.items[0]?.groups.value as P.Match | undefined)?.inputText.trim()
          const example = first ?? DashedList.exampleOf(scope, itemType)
          wrong(tokens, language.parserMessage("dashed-list-pairs-in-values", { type: names.type, example }))
          continue
        }
        const props = DashedList.fullParse(scope, words, "object_literal_properties")
        if (!props) {
          const error = scope.parser?.parse(words, "parse_error", scope)
          if (error) errors.push(error)
          continue
        }
        const type = scope.types?.get(itemType)
        items.push({ props, typeName: itemType, read: type ? NewThing.propsRead(match, type, props) : {} })
        continue
      }
      // one value:  one of the list's items
      const value = DashedList.fullParse(scope, words, "expression")
      if (!value || value.is(ParseError)) {
        const error = value ?? scope.parser?.parse(words, "parse_error", scope)
        if (error) errors.push(error)
        continue
      }
      if (itemType && names && !DashedList.fits(scope, value.datatype, itemType)) {
        const aKind = DashedList.aNounOf(scope, value.datatype)
        const said = { types: names.types, type: names.type, value: value.inputText.trim(), aKind }
        wrong(tokens, language.parserMessage("dashed-list-not-an-item", said))
        continue
      }
      items.push({ value })
    }
    return { items, errors, datatype: itemType ? P.listOf(itemType) : DashedList.datatypeOf(items) }
  }

  /** Each item's AST:  a value's own, or a new thing of the list's type from its pairs. */
  static itemsAST(at: P.Match, reading: DashedReading): P.ASTExpression[] {
    return reading.items.map((item) => {
      if (item.value) return P.matchAST<P.ASTExpression>(item.value)
      return new P.ASTNewInstanceExpression(item.props!, {
        type: new P.ASTTypeExpression(at, { name: item.typeName! }),
        props: NewThing.propsASTOf(item.props, item.read ?? {})
      })
    })
  }

  /**
   * The dashed list ending `statement`, the line's statement, if it ends in one, and its reading:  as its owner read
   * it, the match on the way down that kept one (`ownerOf`), else its own.
   * - The owner keeps its reading in its `data.dashedReading`:  `new_list`, `assignment`.
   * - Never inside its body:  a list ending the body's last line is that line's.
   */
  static endingIn(statement: P.Match): { list: P.Match; reading: DashedReading } | undefined {
    let reading: DashedReading | undefined
    for (let at: P.Match | undefined = statement; at; ) {
      reading ??= (at.data as { dashedReading?: DashedReading }).dashedReading
      if (at.is(DashedList)) return { list: at, reading: reading ?? DashedList.readingOf(at) }
      const last = at.matched.at(-1)
      // never into a body:  a list ending its last line is that line's
      at = last instanceof P.Match && !last.is(SP.Block) && !last.is(SP.BlockLine) ? last : undefined
    }
    return undefined
  }

  /** What's wrong in the dashed list ending `statement`, on the lines it's about. */
  static errorsIn(statement: P.Match): P.Match[] {
    return DashedList.endingIn(statement)?.reading.errors ?? []
  }

  ////////////////
  // ## The old way:  a bracketed list of things
  ////////////////

  /**
   * Report `statement`'s bracketed list of things ending its line, `[(a new box with name = "top"), ...]`, as one of
   * Spell's old forms (`bracketed-things`, `SP.OldForms`):  a list of things goes one to a line, so its fix writes it
   * `a new list of boxes:`, then `- name = "top"` ... under it.
   * - Only where a list one item to a line may go:  a `set`, a new name, what a step gives back, the last pair of a
   *   `new ... with`.  Not a property worked out, `its "counts" is [...]`:  written one to a line it'd be stored.
   * - Only when each item is a new thing of one type, in parentheses or not:  plain values keep `[25, 50]`.
   * - A warning, or once Spell drops it an error, returned for the line to report.
   */
  static reportBracketedThings(statement: P.Match): P.Match | undefined {
    const chain: P.Match[] = []
    for (let at: P.Match | undefined = statement; at; ) {
      chain.push(at)
      if (at.rule.name === "bracketed_list") break
      const last = at.matched.at(-1)
      at = last instanceof P.Match && !last.is(SP.Block) && !last.is(SP.BlockLine) ? last : undefined
    }
    const list = chain.at(-1)
    if (list?.rule.name !== "bracketed_list") return undefined
    // a pair's value, or the value of a statement that sets or gives back
    const owner = chain.at(-2)
    const owned = owner?.rule.name === "object_literal_property" || BRACKETS_GO_IN.has(`${statement.rule.name}`)
    if (!owned) return undefined
    const things = ((list.groups.list as P.Match | undefined)?.items ?? []).map(DashedList.newThingIn)
    const [first] = things
    const typeOf = (thing: P.Match | undefined) => `${(thing?.groups.type as P.Match | undefined)?.value}`
    if (!first || things.some((thing) => !thing || typeOf(thing) !== typeOf(first))) return undefined
    const { scope } = statement
    const language = SP.Language.of(scope)
    const typeWords = (first.groups.type as P.Match).inputText.trim()
    const listWords = language.parserMessage("new-list-of", { items: language.inflector.pluralize(typeWords) })
    const items = things.map((thing) => ((thing!.groups.props as P.Match | undefined) ?? thing!).inputText.trim())
    const message = language.parserMessage("old-form-bracketed-things", { list: listWords, item: items[0]! })
    return SP.OldForms.report(statement, list.tokens, {
      id: "bracketed-things",
      message,
      replacement: listWords,
      dashed: { list: listWords, items }
    })
  }

  /** The new thing `item` makes, `a new box with ...`, in parentheses or not:  else `undefined`. */
  private static newThingIn(item: P.Match): P.Match | undefined {
    let at: P.Match | undefined = item
    while (at?.rule.name === "parenthesized_expression") at = at.groups.expression as P.Match | undefined
    return at?.rule.name === "new_thing" ? at : undefined
  }

  ////////////////
  // ## Dashed items where no list's words are
  ////////////////

  /**
   * What to say of `block`, plain values one to a line (`- 25`), under a line its words read no list on:
   * - `words`, the line's words, ending in `:`, that read as nothing (`for each size in:`):  its steps go there
   * - `statement`, the line's, whose body couldn't read them (`to show the sizes:`):  the same
   * - a property's line (`its "sizes" is:`, a value worked out line by line):  say what it holds
   * - `undefined`:  not every line under it a dash and a value, so what's wrong is said line by line, as ever.
   * - A lookup:  call it WHILE PARSING.
   */
  static misplacedUnder(
    scope: P.Scope,
    block: P.Token | undefined,
    { words, statement }: { words?: P.Token[]; statement?: P.Match }
  ): string | undefined {
    if (!(block instanceof P.BlockToken)) return undefined
    const said = (words ?? statement?.tokens ?? []).filter((token) => !(token instanceof P.BlockToken))
    const last = said.at(-1)
    if (!(last instanceof P.SymbolToken) || last.value !== ":") return undefined
    // an outline's body, `a card is a thing where:`:  its lines are about it, said wrong line by line
    if (statement?.rule instanceof SpellStatement && statement.rule.bodySpec?.leadIn) return undefined
    const lines = SpellStatement.codeLinesOf(block)
    if (!lines.length || block.tokens.some((item) => item instanceof P.BlockToken)) return undefined
    const values: P.Match[] = []
    for (const line of lines) {
      const tokens = line.tokens.filter((token) => !(token instanceof P.CommentToken))
      const value = DashedList.isBullet(tokens) ? DashedList.fullParse(scope, tokens.slice(1), "expression") : undefined
      // a question, `its lock is "banana"`:  a line that means more than a value
      if (!value || value.is(ParseError) || value.datatype === "choice") return undefined
      values.push(value)
    }
    const language = SP.Language.of(scope)
    const datatype = values[0]!.datatype
    const items = (datatype && DashedList.namesOf(scope, datatype)?.types) ?? language.parserMessage("example-text")
    const property = statement?.groups.property as P.Match | undefined
    if (!property) return language.parserMessage("dashed-list-under-steps", { items })
    const name = `${property.value}`
    const line = said
      .slice(0, -1)
      .map((token) => `${token.raw ?? token.value ?? ""}`)
      .join(" ")
    return language.parserMessage("untyped-dashed-list-property", { name, line, items })
  }

  ////////////////
  // ## Helpers
  ////////////////

  /** `tokens` read whole as `rule`:  else `undefined`. */
  private static fullParse(scope: P.Scope, tokens: P.Token[], rule: string): P.Match | undefined {
    const match = scope.parser?.parse(tokens, rule, scope)
    return match?.length === tokens.length ? match : undefined
  }

  /**
   * The rule `words` say about a list's items, as a property's line under it says one:  `not be empty` in
   * `it must not be empty`, Spanish's `no debe estar vacía`;  else `undefined`.
   * - Its `must_rule`, after up to two words that say whose (`it must`).
   */
  private static ruleIn(scope: P.Scope, words: P.Token[]): P.Match | undefined {
    for (let skip = 0; skip <= 2 && skip < words.length; skip++) {
      if (skip && !(words[skip - 1] instanceof P.WordToken)) return undefined
      const rule = DashedList.fullParse(scope, words.slice(skip), "must_rule")
      if (rule) return rule
    }
    return undefined
  }

  /** Do `tokens` start with a dash and a space, and more after it:  `- 25`?  NOT `-5`. */
  private static isBullet(tokens: P.Token[]): boolean {
    const [first] = tokens
    return tokens.length > 1 && first instanceof P.SymbolToken && first.value === "-" && !!first.whitespace
  }

  /**
   * Is `itemType` a plain value, with no properties to set:  a number, text, a date ...?
   * - Not when it's a thing, or a type spell can't tell.
   */
  private static isPlainValue(scope: P.Scope, itemType: P.Datatype): boolean {
    const type = scope.getType(itemType)
    const thing = scope.getType("Thing")
    const object = scope.getType("Object")
    if (!type || !thing || type.stub) return false
    return !type.isA(thing) && !(object && type.isA(object))
  }

  /** Could a `datatype` value be an item of `itemType`:  `false` only when sure it can't (`P.Scope.couldBeA()`). */
  private static fits(scope: P.Scope, datatype: P.Datatype | undefined, itemType: P.Datatype): boolean {
    if (scope.couldBeA(datatype, itemType)) return true
    return !scope.getType(datatype) || !scope.getType(itemType)
  }

  /** `itemType` in words, as a message says it:  `number` and `numbers`, `table column` and `table columns`. */
  private static namesOf(scope: P.Scope, itemType: P.Datatype): { type: string; types: string } | undefined {
    if (!scope.getType(itemType)) return undefined
    const word = DashedList.wordsOf(scope, itemType)
    return { type: word, types: SP.Language.of(scope).inflector.pluralize(word) }
  }

  /** `datatype`'s words in `scope`'s language:  `number`, Spanish's `número`;  a type's, `TableColumn` => `table column`. */
  private static wordsOf(scope: P.Scope, datatype: P.Datatype): string {
    const said = SP.Language.of(scope).wordFor(datatype)
    if (said !== datatype) return said
    return `${datatype}`.replace(P.CAMEL_WORD_BOUNDARY, " ").replace(/_/g, " ").toLowerCase()
  }

  /** `datatype` with its article, as a message says what a line gave:  `a text`, Spanish's `un texto`. */
  private static aNounOf(scope: P.Scope, datatype: P.Datatype | undefined): string {
    if (!datatype) return ""
    return SP.Language.of(scope).withArticle("indefinite", DashedList.wordsOf(scope, datatype), scope.getType(datatype))
  }

  /** An item of `itemType` as a line writes it, for a message:  `25`, `"Active"`, `name = ...`. */
  private static exampleOf(scope: P.Scope, itemType: P.Datatype | undefined): string {
    if (itemType === "number" || itemType === "integer") return "25"
    const type = itemType ? scope.getType(itemType) : undefined
    if (!type || DashedList.isPlainValue(scope, itemType!)) return `"${SP.Language.of(scope).parserMessage("example-text")}"`
    const [first] = type.variables.scan((variable: P.ScopeVariable) => !variable.isAlias && variable.kind !== "only")
    return first ? `${first.name} = ...` : "..."
  }

  /** What a list of `items` holds, as `[...]` says:  a `list of` what they all are, else just a `list`. */
  private static datatypeOf(items: readonly DashedItem[]): P.Datatype {
    const types = new Set(items.map((item) => item.value?.datatype))
    const [itemType] = types
    return types.size === 1 && itemType ? P.listOf(itemType) : "list"
  }
}

/** The statements whose bracketed list of things ending the line is an old form:  `set`, a new name, `return`. */
const BRACKETS_GO_IN = new Set(["assignment", "words_assignment", "return_statement"])

/** How a dashed list reads:  its items, what's wrong on its lines, and what it is. */
export type DashedReading = {
  /** Each item, in order. */
  items: DashedItem[]
  /** What's wrong, each on the line it's about. */
  errors: P.Match[]
  /** A `list of` its items' type, or a `list`. */
  datatype: P.Datatype
}

/** One item of a dashed list:  a value, or the pairs making a new thing of the list's type. */
type DashedItem = {
  /** Its value, `25`. */
  value?: P.Match
  /** Its pairs, `property = "name", title = "Name"`. */
  props?: P.Match
  /** The type they make, `TableColumn`. */
  typeName?: P.Datatype
  /** How its pairs read (`NewThing.propsRead()`). */
  read?: PropsRead
}
