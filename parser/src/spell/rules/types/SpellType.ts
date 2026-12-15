import { NONE, proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { isWordIn, longestNameIn, namesWithGrammarWords } from "spell/parser/spell/rules/rules.types"

/**
 * Base pattern rule for matching a type name, singular or plural, known or unknown:
 * - one word (alpha-numeric, dashes / underscores), e.g. `card`, `bank-account`
 * - or SEVERAL words, if they're a name someone declared, e.g. `bank account(s)` after `a bank account is a thing`
 *   - only declared names, the longest first:  `a big card` stays a card, unless a `big card` was declared
 * - A type's short name names it too, compiled as the type's own name:
 *   `account` => `BankAccount`, after `a bank account aka account is a thing` -- see `P.TypeScope.aka`.
 * - Sets `match.data.scopeType` to the existing `TypeScope` looked up by `scope.types`,
 *   `NONE` if scope doesn't know it.
 * - Other rules read it as `if (match.is(SpellType)) match.data.scopeType`.
 */
export class SpellType extends P.Pattern<never, TypeMatchData> {
  /** Editors colour every type name as a type. */
  @proto static highlightAs?: P.HighlightKind = "type"

  /** Most words a type's name may have, e.g. 2 for `bank account`. */
  static MAX_NAME_WORDS = 4

  /**
   * Every type rule matches the same thing:
   * an alpha-numeric word (dashes / underscores OK), not the language's own (`test()`).
   */
  constructor(props?: Partial<P.PatternProps>) {
    super({
      pattern: P.ALPHANUMERIC_WORD_WITH_DASHES,
      datatype: "type",
      ...props
    })
  }

  /** Matches our `pattern`, and isn't one of the language's own words (its `blacklist`, `SP.LanguageWords`). */
  test(scope: P.Scope, tokens: P.Token[], start = 0) {
    return super.test(scope, tokens, start) && !SP.Language.of(scope).words.blacklist[`${tokens[start]!.value}`]
  }

  /**
   * Is `typeName` one of the built-in VALUE types (`number`, `text`, `choice` ...), as opposed to a class?
   * - So a method on one can't be an instance method -- see `P.isValueType()`.
   */
  static isSimpleType(typeName: string): boolean {
    return P.isValueType(SP.typeName(typeName))
  }

  /**
   * Name compiled code uses for the type written as `value`:
   *   its datatype (`SP.typeName()`), but a class in PascalCase.
   * - a value type in spell's words, e.g. `string` => `text`, `boolean` => `choice`, `numbers` => `number`
   * - a class, singular, e.g. `Thing`, `List` for `array`, `BankAccount`, `View` for `view`
   *   -- see `P.classCase()`
   */
  mapValue<T = string>(value: string): T {
    const datatype = SP.typeName(value)
    return (P.isValueType(datatype) ? datatype : P.classCase(datatype)) as T
  }

  /**
   * Match a declared name of several words, else one word;
   * then look up `match.data.scopeType` from `scope.types` by canonical, singular type name.
   */
  parse(scope: P.Scope, tokens: P.Token[]) {
    const declared = this.parseDeclaredWords(scope, tokens) ?? this.parseUIView(scope, tokens)
    if (declared) return declared
    // `super.parse()` is typed for any rule -- we know it's ours.
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    // Pick up `type` scope based on canonical, singular type name
    const scopeType =
      SpellType.ownTypeIn(scope, match) ?? scope.types?.get(match.value) ?? this.inItsOwnLanguage(scope, match)
    // NOTE: `scopeType.name` is the class name
    //       `scopeType.instanceName` is the instance case name
    if (scopeType && SpellType.isShortName(scopeType, match.value))
      return this.typeMatch(scope, [tokens[0]!], scopeType)
    match.data.scopeType = scopeType ?? NONE
    return match
  }

  /**
   * A Spell UI element's view, from the first token, e.g. `ui tree view`:
   * the type `SP.UIViews` makes for it, `UiTreeView`.
   * - Only when the first word is the language's first for one (`ui`, Spanish's `vista`):  most names aren't.
   */
  private parseUIView(scope: P.Scope, tokens: P.Token[]): P.MatchFor<this> | undefined {
    const first = tokens[0]
    if (!(first instanceof P.WordToken)) return undefined
    const lead = SP.Language.of(scope).words.uiViewName.split(" ")[0]!
    if (`${first.value}`.toLowerCase() !== lead) return undefined
    const found = SP.UIViews.typeFor(scope, SpellType.lowerWords(tokens, UI_VIEW_MOST_WORDS))
    if (!found) return undefined
    return this.typeMatch(scope, tokens.slice(0, found.count), found.type, found.type.name)
  }

  ////////////////
  // ## Retired words
  ////////////////

  /**
   * `match`, noting a retired word its RULE spells literally:  its `data.retired` and `data.retiredTokens`.
   * - One of spell's own words, one or two at a time, e.g. `parts` in `it has parts "front" and "back"`
   *   (`has_slots`), `wait for`:  the language's `retiredWords`, and its `retiredRuleWords` for this rule.
   * - A replacement of nothing, `""`:  the word is simply gone (epic `language` P13).
   * - Looks only at the words the rule matched itself (its syntax's literal words), never inside its named groups.
   * - NOT a type's words:  the old words for views are gone, free for a program's own names (epic `language` T25).
   */
  static noteRetiredLiterals<M extends P.Match>(match: M): M {
    const { retiredWords = {}, retiredRuleWords = {} } = SP.Language.of(match.scope).words
    const own = { ...retiredWords, ...retiredRuleWords[match.rule.name ?? ""] }
    // a syntax's literal words are its tokens, or an unnamed match's:  `create animation`
    const literal = match.matched.flatMap((item) => (item instanceof P.Match && !item.rule?.name ? item.matched : item))
    const words = literal.filter((item): item is P.WordToken => item instanceof P.WordToken)
    const note = (tokens: P.WordToken[], replacement: string) => {
      const data = match.data as RetiredData
      data.retired = replacement
      data.retiredTokens = tokens
      return match
    }
    for (let index = 0; index < words.length - 1; index++) {
      const pair = words.slice(index, index + 2)
      const said = pair.map((token) => `${token.value}`.toLowerCase()).join(" ")
      const replacement = own[said]
      if (replacement !== undefined) return note(pair, replacement)
    }
    // one of spell's own old words, e.g. `parts` in `it has parts "front" and "back"` (epic `elemental-spell` P27)
    for (const word of words) {
      const replacement = own[`${word.value}`.toLowerCase()]
      if (replacement !== undefined) return note([word], replacement)
    }
    return match
  }

  /**
   * Report each retired word in `statement`, e.g. `it has parts "front" and "back"`:
   * `"parts" is now "slots"`, over just those words -- one of Spell's old forms (`SP.OldForms`, epic `language` P68).
   * - A warning noted on `statement` until its form's drop version;  from then on an error, returned for the line to
   *   report, as JSX errors are.
   * - Either way the problem's `data.replacement` is the words to put in their place, for a fix;  `""` if they just go.
   * - The statement still compiles, its words read as the new ones.
   */
  static reportRetiredWords(statement: P.Match): P.Match[] {
    const errors: P.Match[] = []
    visit(statement)
    return errors

    /** Report `match`'s retired word, if it has one, then look below it. */
    function visit(match: P.Match) {
      if (match.rule.name === "block") return
      const { retired: replacement, retiredTokens } = match.data as RetiredData
      if (replacement !== undefined && retiredTokens) {
        const language = SP.Language.of(match.scope)
        const words = retiredTokens.map((token) => token.value).join(" ")
        const message = replacement
          ? language.parserMessage("retired-word", { words, replacement })
          : language.parserMessage("retired-word-gone", { words })
        const id = language.words.oldForms?.[words.toLowerCase()] ?? "parts"
        const error = SP.OldForms.report(statement, [...retiredTokens], { id, message, replacement })
        if (error) errors.push(error)
      }
      for (const item of match.matched) if (item instanceof P.Match) visit(item)
    }
  }

  /**
   * The project's own type `match` names, where its word is also a built-in's a project may name its own after
   * (`P.PROJECT_NAMEABLE_TYPES`):  `property` after `a "property" is a thing` (epic `data-explorer` I19).
   * - SIDE EFFECT:  sets `match.value` to its name, `Property`, so it compiles as the project's class.
   * - `undefined` for any other word, or when the project has no type of its own by it:  the built-in, then.
   * - A lookup:  call it WHILE PARSING.
   */
  static ownTypeIn(scope: P.Scope, match: P.Match): P.TypeScope | undefined {
    if (!P.PROJECT_NAMEABLE_TYPES.has(`${match.value}`)) return undefined
    const own = scope.types?.get(P.ownTypeName(`${match.raw ?? match.value}`.replace(/\s+/g, "-"), `${match.value}`))
    if (!own) return undefined
    match.value = own.name
    return own
  }

  /**
   * The type `match` names in ANOTHER language's grammar:  `cards` in a Spanish file names `Card`, declared in English.
   * - See `SP.typeInItsOwnLanguage()` (epic `spanish` J89).
   * - SIDE EFFECT:  sets `match.value` to the type's name, so what reads it (`NewList`, `CreateListType` ...)
   *   names that type;  and `data.readIn`, the language, for `inflectingAsRead()`.
   * - `undefined` if no other language's singular names one.
   */
  private inItsOwnLanguage(scope: P.Scope, match: P.MatchFor<this>): P.TypeScope | undefined {
    const found = SP.typeInItsOwnLanguage(scope, `${match.raw ?? match.value}`)
    if (!found) return undefined
    match.value = found.type.name
    ;(match.data as TypeMatchData).readIn = found.language
    return found.type
  }

  /**
   * The LONGEST run of 2 or more words from the first token which names a type in `scope`, if any,
   * e.g. `bank accounts`.
   * - A name someone declared, or a short name:  never just any run of words -- see class docs.
   */
  private parseDeclaredWords(scope: P.Scope, tokens: P.Token[]): P.MatchFor<this> | undefined {
    const { types } = scope
    if (!types) return undefined
    let count = 0
    while (count < SpellType.MAX_NAME_WORDS && count < tokens.length && this.test(scope, tokens, count)) count++
    if (count && count < tokens.length) {
      const withGrammarWords =
        this.declaredWithGrammarWords(scope, types, tokens) ?? this.builtInWithGrammarWords(scope, types, tokens)
      if (withGrammarWords) return withGrammarWords
    }
    for (; count > 1; count--) {
      const words = tokens.slice(0, count)
      const scopeType = types.get(this.mapValue(SpellType.joined(words)))
      if (scopeType) return this.typeMatch(scope, words, scopeType)
    }
    return undefined
  }

  /**
   * A declared name holding a grammar word, from the first token,
   * e.g. `card in play`, `carta de juego` (epic `spanish` P14).
   * - Only a name declared whole, longest first:  `namesWithGrammarWords()`.
   * - Its first word passes `test()`;  the others may be on the blacklist.
   */
  private declaredWithGrammarWords(
    scope: P.Scope,
    types: NonNullable<P.Scope["types"]>,
    tokens: P.Token[]
  ): P.MatchFor<this> | undefined {
    const { blacklist } = SP.Language.of(scope).words
    const names = namesWithGrammarWords(types, "type", SpellType.wordsOfTypeName, isWordIn(blacklist))
    if (!names.length) return undefined
    const written = SpellType.lowerWords(tokens, SpellType.MAX_NAME_WORDS)
    // plural by its first word, as a person writes it:  `cards in play`, `cartas de juego`
    const singular = written.length ? [P.singularize(written[0]!), ...written.slice(1)] : written
    const count = longestNameIn(written, names) || longestNameIn(singular, names)
    if (!count) return undefined
    const words = tokens.slice(0, count)
    const scopeType = types.get(this.mapValue(singular.slice(0, count).join("-")))
    if (!scopeType || SpellType.isOneOfAKindNamedAsAList(scope, scopeType, words)) return undefined
    const match = this.typeMatch(scope, words, scopeType, scopeType.name)
    match.data.numberWord = `${words[0]!.value}`
    return match
  }

  /**
   * A built-in type the language says in words holding a grammar word, from the first token:
   * Spanish's `gráfico de barras` (`bar chart`;  epic `ui-chart` P2), which `de` would otherwise end at `gráfico`.
   * - Only the language's own type words (`SP.Language.typeWords`), longest first.
   */
  private builtInWithGrammarWords(
    scope: P.Scope,
    types: NonNullable<P.Scope["types"]>,
    tokens: P.Token[]
  ): P.MatchFor<this> | undefined {
    const names = typeWordsWithGrammarWords(SP.Language.of(scope))
    if (!names.length) return undefined
    const count = longestNameIn(SpellType.lowerWords(tokens, SpellType.MAX_NAME_WORDS), names)
    if (!count) return undefined
    const words = tokens.slice(0, count)
    const scopeType = types.get(this.mapValue(SpellType.joined(words)))
    return scopeType ? this.typeMatch(scope, words, scopeType) : undefined
  }

  /**
   * Do `words` name a one of a kind's own type (an app, a page) whose name says a list of a known type,
   * Spanish's app `lista de tareas`?
   * - Then they're the list, as they'd be with no app of that name:  `sus "tareas guardadas" es una lista de tareas`
   *   holds tasks, never the app, which is one of a kind (epic `language` T63).
   * - A one of a kind's type:  the type of the variable its words name, `kind: "only"` --
   *   known ahead of its declaration, from any file (`SP.SpellParser.stubDeclaredVariables()`).
   * - Its own line still names it, by its words:  `lista de tareas es una aplicación` doesn't come here.
   */
  private static isOneOfAKindNamedAsAList(scope: P.Scope, type: P.TypeScope, words: P.Token[]): boolean {
    const written = words.map((word) => word.value).join(" ")
    const oneOfAKind = scope.variables?.get(SP.SpellParser.oneOfAKindVariableName(written))
    if (oneOfAKind?.kind !== "only" || oneOfAKind.datatype !== type.name) return false
    const item = P.itemTypeOf(SP.typeName(written))
    return !!item && !!scope.types?.get(item)
  }

  /**
   * The words of a type's name, e.g. `CardInPlay` => `["Card", "In", "Play"]`:
   * split where each word was capitalized.
   */
  static wordsOfTypeName(type: P.TypeScope): string[] {
    return `${type.name}`.split(/(?=\p{Lu})/u)
  }

  /** The first words of `tokens`, at most `max`, lowercase:  up to the first token which isn't a word. */
  static lowerWords(tokens: P.Token[], max: number): string[] {
    const words: string[] = []
    for (const token of tokens) {
      if (words.length >= max || !(token instanceof P.WordToken)) break
      words.push(`${token.value}`.toLowerCase())
    }
    return words
  }

  /**
   * Match of `words` naming `scopeType`.
   * - `value`:  how its words compile, e.g. `BankAccount` for `bank accounts`;
   *   for a short name, the type's own name.
   * - `raw`:  its words as written, e.g. `bank accounts`.
   * - `written`:  how its words compile, if not as `mapValue()` has them.
   */
  private typeMatch(
    scope: P.Scope,
    words: P.Token[],
    scopeType: P.TypeScope,
    written = this.mapValue<string>(SpellType.joined(words))
  ): P.MatchFor<this> {
    const match = new P.Match({
      rule: this,
      matched: words,
      raw: words.map((token) => token.value).join(" "),
      value: SpellType.isShortName(scopeType, written) ? scopeType.name : written,
      tokens: words,
      scope
    }) as P.MatchFor<this>
    match.data.scopeType = scopeType
    return match
  }

  /**
   * The word saying whether `match` names one or several, e.g. `cards` for `cards in play`:
   * its first word, for a name holding a grammar word, else all of it (`bank accounts`).
   */
  static numberWordOf(match: P.Match): string {
    return (match.data as TypeMatchData).numberWord ?? `${match.raw}`
  }

  /**
   * Run `work` with the inflector of the language `match` was read in:  its type's own, for `cards` in Spanish
   * (`inItsOwnLanguage()`), else the one in play.  So `singular_type` and `plural_type` count it as written.
   */
  static inflectingAsRead<T>(match: P.Match, work: () => T): T {
    return P.Inflector.using((match.data as TypeMatchData).readIn?.inflector, work)
  }

  /** `words` as one dashed name, e.g. `bank-accounts`:  how `typeCase()` reads a name of several words. */
  static joined(words: P.Token[]): string {
    return words.map((token) => token.value).join("-")
  }

  /** Is `value` (PascalCase) `scopeType`'s short name, not its own name? */
  static isShortName(scopeType: P.TypeScope, value: string): boolean {
    return scopeType.aka === value && scopeType.name !== value
  }

  /** Build `P.ASTTypeExpression` from `match.value` -- throws if the match somehow produced a non-string. */
  getAST(match: P.MatchFor<this>): P.ASTTypeExpression {
    const { value, raw } = match
    if (typeof value !== "string") throw new TypeError(`Expected a string value, got ${typeof value}`)
    return new P.ASTTypeExpression(match, { raw, name: value })
  }
}

/** Most words a Spell UI element's view may take, e.g. 6 for `vista ui de editor de propiedades`. */
const UI_VIEW_MOST_WORDS = 6

/** What type rules stash on their matches. */
type TypeMatchData = {
  /** Existing `TypeScope` looked up in `scope.types` while parsing, or `NONE` if scope doesn't know it. */
  scopeType?: P.TypeScope | typeof NONE
  /** The word saying whether it names one or several, when not all of it:  see `SpellType.numberWordOf()`. */
  numberWord?: string
  /** The language whose grammar it was read in, when not the file's:  see `SpellType.inItsOwnLanguage()`. */
  readIn?: SP.Language
}

/** What a match holding a retired word notes -- see `SpellType.noteRetiredLiterals()`. */
type RetiredData = {
  /** The words that replaced it, e.g. `slots` for `parts`;  `""` if they just go. */
  retired?: string
  /** Its retired words, e.g. `parts` in `it has parts "front" and "back"`. */
  retiredTokens?: P.Token[]
}

/**
 * `TypeScope` found by a `known_type` (or other `SpellType`) `match`.
 * - Use where syntax guarantees it, e.g. `{type:known_type}`.
 * - Throws otherwise, which means grammar and code disagree -- better than a confusing `undefined` later.
 */
export function getKnownType(match: P.Match): P.TypeScope {
  const scopeType = match.is(SpellType) ? match.data.scopeType : undefined
  if (!scopeType || scopeType === NONE) throw new TypeError(`Expected match for a known type, got '${match.raw}'.`)
  return scopeType
}

/** Each language's type words of several words holding a grammar word:  `gráfico de barras`.  By language, once. */
const TYPE_WORDS_WITH_GRAMMAR_WORDS = new WeakMap<object, string[]>()

/** `language`'s type words of several words, one of them on its blacklist (`de`):  see `builtInWithGrammarWords()`. */
function typeWordsWithGrammarWords(language: SP.Language): string[] {
  let names = TYPE_WORDS_WITH_GRAMMAR_WORDS.get(language)
  if (!names) {
    const { typeWords } = language
    const { blacklist } = language.words
    names = Object.keys(typeWords).filter((words) => {
      const each = words.split(" ")
      return each.length > 1 && each.slice(1, -1).some((word) => !!blacklist[word])
    })
    TYPE_WORDS_WITH_GRAMMAR_WORDS.set(language, names)
  }
  return names
}
