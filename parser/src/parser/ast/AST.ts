/**
 * AST classes.  These do not necessarily correspond do anyone else's AST.
 * - They hold what was parsed;  a target's WRITER turns them into code:
 *   `P.JSWriter` for javascript, which `compile()` calls, and `TSWriter` for TypeScript.
 * - NEVER write output here.
 */

import { Assertable, OPTIONAL } from "spell/util"
import { P } from "spell/parser/parser"

////////////////
// ## Helpers
////////////////

/**
 * Normalize `statements` (single `ASTStatement`, already-built `ASTStatementBlock`, or array) into one
 * `ASTStatementBlock`.
 * - Used by anything that accepts a loose statement/array of statements for its body, e.g.
 *   `ASTIfStatement`, `ASTTryCatchBlock`.
 */
function convertStatementsToBlock(
  match: P.AnyMatch,
  statements: ASTStatement | ASTStatementBlock | ASTStatement[] | undefined
): ASTStatementBlock {
  if (!statements) return new ASTStatementBlock(match)
  if (statements instanceof ASTStatementBlock) return statements
  if (Array.isArray(statements)) return new ASTStatementBlock(match, { statements })
  return new ASTStatementBlock(match, { statements: [statements] })
}

////////////////
// ## Base Node
////////////////

/**
 * Abstract root of all AST node types.
 * - TODO: original doc had dangling "`type` is" bullet -- unclear what it referred to.
 */
export class ASTNode<Props extends object = object> extends Assertable {
  /** Match passed to `getAST()` method which produced this node. */
  declare match: P.AnyMatch

  /** Backing field for the overridable `datatype` accessor. */
  declare private _datatype: string | RegExpConstructor | undefined

  /**
   * On construction, pass:
   * - `match` passed to `getAST()` method
   * - `props` as arbitrary properties to be assigned to instance
   *
   * Use `this.assert()` or `this.assertType()` to validate input as much as you can.
   *
   * TODO: `datatype` as a function which turns into a getter?
   */
  constructor(match: P.AnyMatch, props?: Props) {
    super()
    if (props) Object.assign(this, props)
    this.match = match
    this.assertType("match", P.Match)
  }

  /** Our node type, which is name of our constructor function. */
  get nodeType() {
    return this.constructor.name || (this.constructor as { displayName?: string }).displayName
  }

  /** Scope of top-level match. */
  get parentScope(): P.Scope {
    return this.match.scope
  }

  ////////////////
  // ## Writing as JS text
  ////////////////

  /**
   * This node as Javascript, written by `P.JSWriter` -- see its method for our class.
   * - Most nodes write a `string` of Javascript source, but `ASTLiteral`s (e.g. `ASTNumericLiteral`) write their
   *   raw value instead.
   * - throws if no `JSWriter` method writes our class, or any class we extend
   */
  compile(): unknown {
    return P.JSWriter.instance.write(this)
  }

  /**
   * Datatype this node represents, in spell's words, e.g. `text`, `number`, `Card` -- see `P.Datatype`.
   * - Many subclasses override just `get datatype()` to return a fixed/derived value.
   * - Some subclasses also override `set datatype()` to allow overriding via `this.override()`.
   */
  get datatype(): string | RegExpConstructor | undefined {
    return this._datatype
  }
  set datatype(datatype: string | RegExpConstructor | undefined) {
    this._datatype = datatype
  }

  ////////////////
  // ## Debug
  ////////////////

  /** Debug string, deliberately not including properties. */
  toString(): string {
    return `${this.constructor.name} {...}`
  }
}

////////////////
// ## Literals
////////////////

/** Blank line. */
export class ASTBlankLine extends ASTNode {}

/** Base of all Expression types.  Useful for `instanceof`.
 *  - Try to figure out `datatype` if you can, either as a value or as a getter.
 */
export class ASTExpression extends ASTNode {}

/** Expression with attached comment.
 *  - `expression` is the wrapped Expression.
 *  - `comment` is comment attached after it, e.g. an `ASTParseError` explaining why it's suspect.
 */
export type ASTExpressionWithCommentProps = Prettify<{
  expression: ASTExpression
  comment: ASTBlockComment
}>

export class ASTExpressionWithComment extends ASTExpression {
  declare expression: ASTExpression
  declare comment: ASTBlockComment
  constructor(match: P.AnyMatch, props: ASTExpressionWithCommentProps) {
    super(match, props)
    this.assertType("expression", ASTExpression)
    this.assertType("comment", ASTBlockComment)
  }
}

/** Generic Literal type.  Useful for `instanceof`.
 *  - `value` is actual JS value, which by default we assume we can just output.
 *  - `raw` (optional) is raw input value.
 */
export class ASTLiteral extends ASTExpression {
  declare value: unknown
  declare raw: string | undefined
}

/** NumericLiteral type.
 *  - `value` is the number.
 *  - `raw` (optional) is original input string.
 */
export type ASTNumericLiteralProps = Prettify<{ value: number; raw?: string }>

export class ASTNumericLiteral extends ASTLiteral {
  declare value: number
  /*@readonly*/ /*@proto*/ get datatype(): string {
    return "number"
  }
  /** Constructor also accepts a bare `number` as shorthand for `{ value }`. */
  constructor(match: P.AnyMatch, props: number | ASTNumericLiteralProps) {
    if (typeof props === "number") props = { value: props }
    super(match, props)
    this.assertType("value", "number")
  }
}

/**
 * A position said with an ordinal word, e.g. `the first card` => `1`, `the last card` => `-1`.
 * - Always counted from 1, whatever the project's lists start at:  "the first card" is the first either way.
 *   A writer for a project counting from 0 writes it as such, e.g. `first` => `0` (epic `python-target` P2).
 * - Otherwise a plain number:  writers with nothing to say about it write it as `ASTNumericLiteral`.
 */
export class ASTOrdinalLiteral extends ASTNumericLiteral {}

/**
 * A number written in hex, e.g. spell's `hex 1F0A0` => `0x1F0A0`.
 * - `raw` is its hex digits as written, `1F0A0`;  `value` the number, `127136`.
 * - Javascript, TypeScript and Python all write it `0x<digits>`;
 *   a writer with nothing to say of it writes it as `ASTNumericLiteral`.
 */
export class ASTHexLiteral extends ASTNumericLiteral {
  declare raw: string
}

/** A quote a text literal is written in:  double, single or a back tick. */
export type ASTQuote = '"' | "'" | "`"

/** StringLiteral type -- text.
 *  - `quote` set:  a text VALUE.
 *    `value` is the text itself, plain;  a writer quotes it in `quote`,
 *    or, given `raw` (how the spell source spelled it, e.g. `"a \"b\""`), may write that.
 *  - `quote` unset:  a FRAGMENT of output, `value` written as is,
 *    e.g. inside an `ASTQuotedExpression`, which adds the quotes itself.
 *  - `raw` (optional) is original input string.
 */
export type ASTStringLiteralProps = Prettify<{ value: string; quote?: ASTQuote; raw?: string }>

export class ASTStringLiteral extends ASTLiteral {
  declare value: string
  declare quote: ASTQuote | undefined
  /*@readonly*/ /*@proto*/ get datatype(): string {
    return "text"
  }
  /** Constructor also accepts a bare `string` as shorthand for `{ value }`:  a fragment. */
  constructor(match: P.AnyMatch, props: string | ASTStringLiteralProps) {
    if (typeof props === "string") props = { value: props }
    super(match, props)
    this.assertType("value", "string")
    this.assert(
      this.quote === undefined || ['"', "'", "`"].includes(this.quote),
      `ASTStringLiteral: unknown quote '${this.quote}'`
    )
  }
}

/**
 * TypeNameLiteral -- a type's name as TEXT in the compiled code, e.g. `"Pile"` in:
 *   - a new list's item type:  `new List({ instanceType: "Pile" })`
 *   - a declared property's type:  `declareProp('pile', { type: "Pile" })`
 *   - a type check left to the runtime:  `core.isOfType(x, "List")`
 * - `value` is spell's name for the type;  each writer writes it as it writes a type's name,
 *   e.g. `"bank_account"` for a language naming types in snake_case.
 * - Why a node of its own:  the rules that write a type's name as text mark it,
 *   so no writer has to guess which text is a type's name (epic `drawable-thing`, J29).
 * - A text value like any other otherwise:  `instanceof ASTStringLiteral` holds.
 */
export class ASTTypeNameLiteral extends ASTStringLiteral {}

/**
 * TemplateString -- text with values inside, e.g. spell's `"images/[rank]-of-[suit].png"`:
 * `` `images/${this.rank}-of-${this.suit}.png` ``.
 * - `parts` (required):  in order, each plain text (as written between the quotes, its escapes kept) or an
 *   Expression whose value goes there.
 * - Escapes what a javascript template would read:  a backtick, and `${`.
 */
export type ASTTemplateStringProps = Prettify<{ parts: Array<string | ASTExpression> }>

export class ASTTemplateString extends ASTExpression {
  declare parts: Array<string | ASTExpression>
  /*@readonly*/ /*@proto*/ get datatype(): string {
    return "text"
  }
  constructor(match: P.AnyMatch, props: ASTTemplateStringProps) {
    super(match, props)
    this.assertArrayType("parts", ["string", ASTExpression])
  }
}

/**
 * TaggedTemplate -- a template handed to a function, its `tag`, e.g. a view type's style sheet:
 * `` css`.red { color: crimson }` `` (epic `drawable-thing`, P10).
 * - `tag` (required):  the function's name, e.g. `css`.
 * - `parts`:  as `ASTTemplateString`'s.
 * - What it is is up to its tag, e.g. `css` hands back text.
 */
export type ASTTaggedTemplateProps = Prettify<ASTTemplateStringProps & { tag: string }>

export class ASTTaggedTemplate extends ASTTemplateString {
  declare tag: string
  constructor(match: P.AnyMatch, props: ASTTaggedTemplateProps) {
    super(match, props)
    this.assertType("tag", "string")
  }
}

/** BooleanLiteral type.
 *  - `value` is the boolean.
 *  - `raw` (optional) is original input string.
 */
export type ASTBooleanLiteralProps = Prettify<{ value: boolean; raw?: string }>

export class ASTBooleanLiteral extends ASTLiteral {
  declare value: boolean
  /*@readonly*/ /*@proto*/ get datatype(): string {
    return "choice"
  }
  /** Constructor also accepts a bare `boolean` as shorthand for `{ value }`. */
  constructor(match: P.AnyMatch, props: boolean | ASTBooleanLiteralProps) {
    if (typeof props === "boolean") props = { value: props }
    super(match, props)
    this.assertType("value", "boolean")
  }
}

/** RegExpLiteral type.
 *  - `value` is the `RegExp`.
 */
export type ASTRegExpLiteralProps = Prettify<{ value: RegExp }>

export class ASTRegExpLiteral extends ASTLiteral {
  declare value: RegExp
  /*@readonly*/ /*@proto*/ get datatype(): RegExpConstructor {
    return RegExp
  }
  constructor(match: P.AnyMatch, props: ASTRegExpLiteralProps) {
    super(match, props)
    this.assertType("value", RegExp)
  }
}

/**
 * MissingExpression -- stands in for an expression that didn't parse, beside the error saying why,
 * e.g. a JSX `{...}` with nothing usable in it.
 * - `JSWriter` writes `null`.
 */
export class ASTMissingExpression extends ASTLiteral {
  /*@readonly*/ /*@proto*/ get datatype(): string {
    return "nothing"
  }
  constructor(match: P.AnyMatch, props?: object) {
    super(match, props)
    this.assertType("value", undefined)
  }
}

/** NothingLiteral -- spell's `nothing`:  no value.  `JSWriter` writes `undefined`, a Python writer would `None`. */
export class ASTNothingLiteral extends ASTLiteral {
  /*@readonly*/ /*@proto*/ get datatype(): string {
    return "nothing"
  }
  constructor(match: P.AnyMatch, props?: object) {
    super(match, props)
    this.assertType("value", undefined)
  }
}

/**
 * MemberNameLiteral -- a member's name as text, named as the writer names members (epic `data` P50):
 * spell's `move_to_$queue` is javascript's `"moveToQueue"`, Python's `"move_to_queue"`.
 * - What `core.callPlace()` is told, to find the operation `core.place()`'s `operations` names the same way.
 */
export type ASTMemberNameLiteralProps = Prettify<{ name: string }>

export class ASTMemberNameLiteral extends ASTLiteral {
  declare name: string
  /*@readonly*/ /*@proto*/ get datatype(): string {
    return "text"
  }
  constructor(match: P.AnyMatch, props: ASTMemberNameLiteralProps) {
    super(match, props)
    this.assertType("name", "string")
  }
}

/** SelfLiteral -- the thing a method runs on, e.g. the card in a card's `turn over`.  `JSWriter` writes `this`. */
export class ASTSelfLiteral extends ASTLiteral {}

/** KeywordLiteral type.
 *  - `value` is raw input converted into a JS-legal keyword.
 *  - `raw` (optional) is raw input string.
 */
export type ASTKeywordLiteralProps = Prettify<{ value: string; raw?: string }>

export class ASTKeywordLiteral extends ASTLiteral {
  declare value: string
  /*@readonly*/ /*@proto*/ get datatype(): string {
    return "text"
  }
  /** SIDE EFFECT: routes through `this.override()` so a subclass instance can force a specific datatype. */
  set datatype(datatype: string) {
    this.override("datatype", datatype)
  }
  constructor(match: P.AnyMatch, props: ASTKeywordLiteralProps) {
    super(match, props)
    this.assertType("value", "string")
    this.assertType("raw", "string", OPTIONAL)
  }
}

/** ArrayLiteral.
 *  - `items` (optional) is array of Expressions.
 *  - `wrap` (optional) is `true` if we should wrap children -- defaults to wrapping past 2 items.
 */
export type ASTArrayLiteralProps = Prettify<{ items?: ASTExpression[]; wrap?: boolean }>

export class ASTArrayLiteral extends ASTLiteral {
  declare items: ASTExpression[] | undefined
  constructor(match: P.AnyMatch, props: ASTArrayLiteralProps) {
    super(match, props)
    this.assertArrayType("items", ASTExpression, OPTIONAL)
    this.assertType("wrap", "boolean", OPTIONAL)
  }
  /** Default: wrap once there are more than 2 items.  Override via constructor or setter. */
  /*@overridable*/
  get wrap(): boolean {
    return (this.items?.length ?? 0) > 2
  }
  set wrap(wrap: boolean) {
    this.override("wrap", wrap)
  }
}

/** Enumeration -- literal array where each item also has a plain string/number `value`.
 *  - `enumeration` is array of Expressions (the AST for each item, for rendering/compiling).
 *  - `values` is parallel array of raw strings or numbers.
 */
export type ASTEnumerationProps = Prettify<{
  enumeration: ASTExpression[]
  values: Array<string | number>
  /** Its list ended `or nothing`:  that's no value of it, but the property may be nothing (`PropInfo.orNothing`). */
  orNothing?: boolean
}>

export class ASTEnumeration extends ASTLiteral {
  declare enumeration: ASTExpression[]
  declare values: Array<string | number>
  declare orNothing?: boolean
  constructor(match: P.AnyMatch, props: ASTEnumerationProps) {
    super(match, props)
    this.assertArrayType("enumeration", ASTExpression)
    this.assertArrayType("values", ["string", "number"])
  }
}

////////////////
// ## Quoting / templating expressions
////////////////

/**
 * QuotedExpression -- use to wrap `expression` in single quotes.
 */
export type ASTQuotedExpressionProps = Prettify<{ expression: ASTExpression }>

export class ASTQuotedExpression extends ASTExpression {
  declare expression: ASTExpression
  /*@readonly*/ /*@proto*/ get datatype(): string {
    return "text"
  }
  set datatype(datatype: string) {
    this.override("datatype", datatype)
  }
  /** Constructor also accepts a bare `string` as shorthand for `{ expression: new ASTStringLiteral(value) }`. */
  constructor(match: P.AnyMatch, props: string | ASTQuotedExpressionProps) {
    if (typeof props === "string") props = { expression: new ASTStringLiteral(match, { value: props }) }
    super(match, props)
    this.assertType("expression", ASTExpression)
  }
}

/**
 * BackTickExpression -- use to wrap `expression` AST in back-ticks.
 */
export type ASTBackTickExpressionProps = Prettify<{ expression: ASTExpression }>

export class ASTBackTickExpression extends ASTExpression {
  declare expression: ASTExpression
  /*@readonly*/ /*@proto*/ get datatype(): string {
    return "text"
  }
  set datatype(datatype: string) {
    this.override("datatype", datatype)
  }
  /** Constructor also accepts a bare `string` as shorthand for `{ expression: new ASTStringLiteral(value) }`. */
  constructor(match: P.AnyMatch, props: string | ASTBackTickExpressionProps) {
    if (typeof props === "string") props = { expression: new ASTStringLiteral(match, { value: props }) }
    super(match, props)
    this.assertType("expression", ASTExpression)
  }
}

/**
 * BacktickSubstitutionExpression -- use to wrap an `${expression}` for use in a backtick string.
 */
export type ASTBacktickSubstitutionProps = Prettify<{ expression: ASTExpression }>

export class ASTBacktickSubstitution extends ASTExpression {
  declare expression: ASTExpression
  /*@readonly*/ /*@proto*/ get datatype(): string {
    return "text"
  }
  set datatype(datatype: string) {
    this.override("datatype", datatype)
  }
  /** Constructor also accepts a bare `string` as shorthand for `{ expression: new ASTStringLiteral(value) }`. */
  constructor(match: P.AnyMatch, props: string | ASTBacktickSubstitutionProps) {
    if (typeof props === "string") props = { expression: new ASTStringLiteral(match, { value: props }) }
    super(match, props)
    this.assertType("expression", ASTExpression)
  }
}

/**
 * TripleBackTickExpression -- use to wrap `expression` AST in triple-back-ticks.
 */
export type ASTTripleBackTickExpressionProps = Prettify<{ expression: ASTExpression }>

export class ASTTripleBackTickExpression extends ASTExpression {
  declare expression: ASTExpression
  /*@readonly*/ /*@proto*/ get datatype(): string {
    return "text"
  }
  set datatype(datatype: string) {
    this.override("datatype", datatype)
  }
  /** Constructor also accepts a bare `string` as shorthand for `{ expression: new ASTStringLiteral(value) }`. */
  constructor(match: P.AnyMatch, props: string | ASTTripleBackTickExpressionProps) {
    if (typeof props === "string") props = { expression: new ASTStringLiteral(match, { value: props }) }
    super(match, props)
    this.assertType("expression", ASTExpression)
  }
}

////////////////
// ## Properties & variables
////////////////

/** PropertyLiteral -- identifier which refers to some property of an object.
 *  - `value` is normalized property name.  Inferred from `match` if not given.
 *  - `raw` (optional) is input property name.
 */
/**
 * - `asWritten`:  the key as the program wrote it, never renamed to the output language's name for it:  `run_by`,
 *   read off an object by its key in quotes (`quoted_key_read`).
 */
export type ASTPropertyLiteralProps = Prettify<{ value?: string; raw?: string; asWritten?: boolean }>

export class ASTPropertyLiteral extends ASTLiteral {
  declare value: string
  declare asWritten?: boolean
  /** Constructor also accepts a bare `string` as shorthand for `{ value }`. */
  constructor(match: P.AnyMatch, props?: string | ASTPropertyLiteralProps) {
    if (typeof props === "string") props = { value: props }
    super(match, props)
    if (this.value === undefined) this.value = this.match.value
    this.assertType("value", "string")
    this.assertType("raw", "string", OPTIONAL)
  }
  /** `true` if `value` can be output bare, `false` if it needs quoting/bracket access. */
  get isLegalIdentifier(): boolean {
    return P.jsText.isLegalIdentifier(this.value)
  }
}

/** PropertyExpression -- named property of some object.
 *  - `object` is thing to get property from, as an Expression.
 *  - `property` is normalized property name or PropertyLiteral.
 *  TODO: datatype???
 */
export type ASTPropertyExpressionProps = Prettify<{ object: ASTExpression; property: string | ASTPropertyLiteral }>

export class ASTPropertyExpression extends ASTExpression {
  declare object: ASTExpression
  declare property: ASTPropertyLiteral
  constructor(match: P.AnyMatch, props: ASTPropertyExpressionProps) {
    super(match, props)
    this.assertType("object", ASTExpression)
    if (typeof this.property === "string") this.property = new ASTPropertyLiteral(this.match, this.property)
    this.assertType("property", ASTPropertyLiteral)
  }
}

/** VariableExpression -- pointer to a Variable object.
 *  - `name` is normalized type name: dashes and spaces converted to underscores.
 *  - `default` (optional) is AST for default value.  See `ASTDestructuredAssignment`.
 *  - `type` (optional) is `"argument"` or `"this"` etc.
 *
 *    CURRENTLY UNUSED
 *  - `raw` (optional) is original input string, unnormalized.
 *  - `variable` (optional) is pointer to scope Variable, if there is one.
 *  - `plurality` (optional) is `"singular"`, `"plural"` or `undefined`.  TODO: derive?
 */
export type ASTVariableExpressionProps = Prettify<{
  name?: string
  default?: ASTExpression
  type?: string
  datatype?: string
  raw?: string
  variable?: P.ScopeVariable
  plurality?: "singular" | "plural"
  handles?: HandledEvent
}>

/**
 * The event a template's handler hears, on its `event` parameter:  what its type comes from (epic `rust` P2).
 * - An explicit property, as a handler's method name changes with the language:  names aren't identifiers.
 */
export type HandledEvent = {
  /** The event's name, spell's, as `core.send()` keys it:  `score-change`, `key-down`. */
  event: string
  /** The property whose change it is, by spell's name, for `- when its score changes:`. */
  changedProperty?: string
}

export class ASTVariableExpression extends ASTExpression {
  declare name: string
  declare default: ASTExpression | undefined
  declare type: string | undefined
  declare raw: string | undefined
  declare variable: P.ScopeVariable | undefined
  declare plurality: "singular" | "plural" | undefined
  /** On a template's handler's `event` parameter:  the event it hears. */
  declare handles: HandledEvent | undefined
  /** `name` defaults to `match.value` when not passed. */
  constructor(match: P.AnyMatch, props?: ASTVariableExpressionProps) {
    super(match, props)
    if (!this.name) this.name = this.match.value
    this.assertType("name", "string")
    this.assertType("default", ASTExpression, OPTIONAL)
    this.assertType("raw", "string", OPTIONAL)
  }
}

/** AwaitExpression:  `await {expression}`.
 *  - `expression` is Expression to await.
 *  - NOTE: this marks `parentScope` as asynchronous!!!
 */
export type ASTAwaitExpressionProps = Prettify<{ expression: ASTExpression }>

export class ASTAwaitExpression extends ASTExpression {
  declare expression: ASTExpression
  /** NOTE: the method we're in becomes `async` because its body contains us -- see `ASTMethodDefinition.isAsync`. */
  constructor(match: P.AnyMatch, props: ASTAwaitExpressionProps) {
    super(match, props)
    this.assertType("expression", ASTExpression)
  }
}

////////////////
// ## Comments
////////////////

/** Abstract comment type.  Useful for `instanceof`. */
export class ASTComment extends ASTNode {}

/** LineComment type.
 *  - `value` is text of comment (may be empty string).
 *  - `commentSymbol` is comment symbol used -- e.g. `""` for a plain `//`, or a header marker.
 *  - `initialWhitespace` is whitespace between `commentSymbol` and `value`.
 */
export type ASTLineCommentProps = Prettify<{ value: string; commentSymbol?: string; initialWhitespace?: string }>

export class ASTLineComment extends ASTComment {
  declare value: string
  declare commentSymbol: string | undefined
  declare initialWhitespace: string | undefined
  constructor(match: P.AnyMatch, props: ASTLineCommentProps) {
    super(match, props)
    this.assertType("value", "string")
    this.assertType("commentSymbol", "string", OPTIONAL)
    this.assertType("initialWhitespace", "string", OPTIONAL)
  }
}

/** BlockComment type.
 *  - `value` is entire contents of original comment, including initial space and newlines.
 */
export type ASTBlockCommentProps = Prettify<{ value: string }>

export class ASTBlockComment extends ASTComment {
  declare value: string
  constructor(match: P.AnyMatch, props: ASTBlockCommentProps) {
    super(match, props)
    this.assertType("value", "string")
  }
}

/** DocComment type -- a JSDoc comment documenting what follows it, e.g. `/** A card. *\/`.
 *  - `lines` are its lines of text, without comment symbols.
 *  - `*\/` in the text is escaped, so it can't end the comment early.
 */
export type ASTDocCommentProps = Prettify<{ lines: string[] }>

export class ASTDocComment extends ASTComment {
  declare lines: string[]
  constructor(match: P.AnyMatch, props: ASTDocCommentProps) {
    super(match, props)
    this.assertArrayType("lines", "string")
  }
}

/** PreservedComment type -- a `/*! ... *\/` comment, which minifiers keep:  data for tools reading compiled output.
 *  - `lines` are its lines of text, without comment symbols.
 *    `*\/` in them is escaped, so it can't end the comment early.
 *  - Closes on its last line, to stay short.
 */
export type ASTPreservedCommentProps = Prettify<{ lines: string[] }>

export class ASTPreservedComment extends ASTComment {
  declare lines: string[]
  constructor(match: P.AnyMatch, props: ASTPreservedCommentProps) {
    super(match, props)
    this.assertArrayType("lines", "string")
  }
}

/** BannerComment type -- a section heading, boxed in rows of slashes as wide as its text line:
 *    ```
 *    /////////////
 *    // ## Setup
 *    /////////////
 *    ```
 *  - `value` is the heading's text.
 */
export type ASTBannerCommentProps = Prettify<{ value: string }>

export class ASTBannerComment extends ASTComment {
  declare value: string
  constructor(match: P.AnyMatch, props: ASTBannerCommentProps) {
    super(match, props)
    this.assertType("value", "string")
  }
}

/** ParserAnnotation type, used for parser annotations injected into output.
 *  - `value` is text of annotation.
 *  - `annotation` (overridable getter) is the leading tag, `"SPELL:"` by default -- `ASTParseError` overrides it.
 */
export class ASTParserAnnotation extends ASTBlockComment {
  /*@proto*/ get annotation(): string {
    return "SPELL:"
  }
  set annotation(annotation: string) {
    this.override("annotation", annotation)
  }
}

/** ParseError type -- an `ASTParserAnnotation` tagged `"PARSE ERROR:"` instead of `"SPELL:"`.
 *  - `value` is text of error.
 */
export class ASTParseError extends ASTParserAnnotation {
  /*@proto*/ get annotation(): string {
    return "PARSE ERROR:"
  }
  set annotation(annotation: string) {
    this.override("annotation", annotation)
  }
}

////////////////
// ## Operators & expressions
////////////////

/** Parenthesized expression.
 *  - `expression` is contained AST Expression.
 */
export type ASTParenthesizedExpressionProps = Prettify<{ expression: ASTExpression }>

export class ASTParenthesizedExpression extends ASTExpression {
  declare expression: ASTExpression
  /** SIDE EFFECT: unwinds nested `ASTParenthesizedExpression`s so we never double-wrap, e.g. `((x))` ~== `(x)`. */
  constructor(match: P.AnyMatch, props: ASTParenthesizedExpressionProps) {
    super(match, props)
    this.assertType("expression", ASTExpression)
    // Unwind nested parenthesis
    while (this.expression instanceof ASTParenthesizedExpression) {
      this.expression = this.expression.expression
    }
  }
  /** Passes through to wrapped `expression`'s datatype -- parens don't change type. */
  get datatype(): string | RegExpConstructor | undefined {
    return this.expression.datatype
  }
}

/** Not expression.
 *  - `expression` is contained AST Expression.
 *  - `datatype` is ALWAYS `choice`.
 */
export type ASTNotExpressionProps = Prettify<{ expression: ASTExpression }>

export class ASTNotExpression extends ASTExpression {
  declare expression: ASTExpression
  /*@readonly*/ /*@proto*/ get datatype(): string {
    return "choice"
  }
  constructor(match: P.AnyMatch, props: ASTNotExpressionProps) {
    super(match, props)
    this.assertType("expression", ASTExpression)
  }
}

/**
 * What an infix operator MEANS, in spell's words -- a writer spells it in its language, e.g. `JSWriter`:
 * `equals` => `===`, `and` => `&&`.
 * - `equals` is spell's `is`;  `exactly equals` is `is exactly`.
 *   Javascript writes both `===` (epic `spanish` P28):  `is` was a forgiving `==` before, `"2"` was `2`.
 * - `plus` adds numbers or joins text:  which, a writer can tell from the sides' datatypes.
 */
export const AST_OPERATORS = [
  "and",
  "or",
  "equals",
  "not equals",
  "exactly equals",
  "not exactly equals",
  "less than",
  "greater than",
  "at most",
  "at least",
  "plus",
  "minus",
  "times",
  "divided by"
] as const

/** One of `AST_OPERATORS`, e.g. `exactly equals`. */
export type ASTOperator = (typeof AST_OPERATORS)[number]

/** InfixExpression:  `<lhs> <operator> <rhs>`, `operator` an `ASTOperator`, e.g. `equals`. */
export type ASTInfixExpressionProps = Prettify<{ lhs: ASTExpression; operator: ASTOperator; rhs: ASTExpression }>

export class ASTInfixExpression extends ASTExpression {
  declare lhs: ASTExpression
  declare operator: ASTOperator
  declare rhs: ASTExpression
  constructor(match: P.AnyMatch, props: ASTInfixExpressionProps) {
    super(match, props)
    this.assertType("lhs", ASTExpression)
    this.assert(AST_OPERATORS.includes(this.operator), `ASTInfixExpression: unknown operator '${this.operator}'`)
    this.assertType("rhs", ASTExpression)
  }
}

/** `node`, with any parentheses around it taken off. */
export function unparenthesized<Node extends ASTNode>(node: Node): ASTNode {
  let inner: ASTNode = node
  while (inner instanceof ASTParenthesizedExpression) inner = inner.expression
  return inner
}

/**
 * Given an array of Expressions, join them all together with same `operator`.
 * - Right-associates: repeatedly pops off the right end and nests it as `rhs` of a new
 *   `ASTInfixExpression`, so `[a, b, c]` with `+` becomes `a + (b + c)` in tree shape
 *   (though `compile()` output has no visible parens since `ASTInfixExpression` doesn't add them).
 * - Returns single expression unchanged (no `ASTInfixExpression` wrapper) when `expressions.length < 2`.
 * - TODO: convert to class?
 */
export function ASTMultiInfixExpression(
  match: P.AnyMatch,
  { expressions, operator }: { expressions: ASTExpression[]; operator: ASTOperator }
): ASTExpression | undefined {
  if (expressions.length < 2) return expressions[0]
  const remaining = [...expressions]
  let rhs = remaining.pop() as ASTExpression
  while (remaining.length) {
    const lhs = remaining.pop() as ASTExpression
    rhs = new ASTInfixExpression(match, { lhs, operator, rhs })
  }
  return rhs
}

////////////////
// ## Method invocations
////////////////

/** InvocationArgs:  parenthesized, comma-separated argument list for a method call.
 *  - `args` (optional) is a possibly empty list of Expressions.
 *  - `wrap` (optional) is `true` to force-wrap args one-per-line -- defaults to wrapping past 3 args.
 *  - NOTE: this does not ensure that named method is actually defined in scope!!!!
 */
export type ASTInvocationArgsProps = Prettify<{ args?: ASTExpression[]; wrap?: boolean }>

export class ASTInvocationArgs extends ASTNode {
  declare args: ASTExpression[] | undefined
  /** SIDE EFFECT: unwinds any `ASTParenthesizedExpression` args, e.g. `foo((x))` ~== `foo(x)`. */
  constructor(match: P.AnyMatch, { wrap, ...props }: ASTInvocationArgsProps) {
    super(match, props)
    if (typeof wrap === "boolean") this.wrap = wrap
    this.assertArrayType("args", ASTExpression, OPTIONAL)
    if (this.args) {
      // unwind parenthesized expressions in args
      this.args = this.args.map((arg) => {
        while (arg instanceof ASTParenthesizedExpression) arg = arg.expression
        return arg
      })
    }
  }
  /** Default: wrap once there are more than 3 args.  Override via constructor or setter. */
  /*@overridable*/
  get wrap(): boolean {
    return (this.args?.length ?? 0) > 3
  }
  set wrap(wrap: boolean) {
    this.override("wrap", wrap)
  }
}

/** MethodInvocation:  generic named method invocation, e.g. `methodName(args)`.
 *  - `methodName` is method name.
 *  - `args` (optional) is a possibly empty list of Expressions.
 *  - `datatype` (optional) is return datatype as string, try to set if you can.
 *  - `wrap` (optional) set to control arg wrapping explicitly.
 *  - NOTE: this does not ensure that named method is actually defined in scope!!!!
 */
export type ASTMethodInvocationProps = Prettify<{
  methodName: string
  args?: ASTExpression[]
  wrap?: boolean
  datatype?: string
}>

export class ASTMethodInvocation extends ASTExpression {
  declare args: ASTInvocationArgs

  /** Backing field for overridable `methodName` accessor. */
  declare private _methodName: string
  /** `methodName` is a plain get/set pair here -- subclasses (e.g. `ASTConsoleMethodInvocation`) redefine it
   *  as an overridable `@proto` getter with a fixed default. */
  get methodName(): string {
    return this._methodName
  }
  set methodName(methodName: string) {
    this._methodName = methodName
  }

  constructor(match: P.AnyMatch, { args, wrap, ...props }: ASTMethodInvocationProps) {
    super(match, props)
    this.assertType("methodName", "string")
    this.assertType("datatype", "string", OPTIONAL)
    this.args = new ASTInvocationArgs(match, { args, wrap })
  }
}

/** Call a `method` on some `thing` with `args`, e.g. `thing.methodName(args)`.
 *  - `thing` is what we'll call method on.
 *  - `methodName` is method name.
 *  - `args` (optional) is a possibly empty list of Expressions.
 *  - Try to set `datatype` as string or getter if you can.
 */
export type ASTScopedMethodInvocationProps = Prettify<ASTMethodInvocationProps & { thing: ASTExpression }>

export class ASTScopedMethodInvocation extends ASTMethodInvocation {
  declare thing: ASTExpression
  constructor(match: P.AnyMatch, props: ASTScopedMethodInvocationProps) {
    super(match, props)
    // `methodName`, `args`, wrap` and `datatype` are handled by MethodInvocation
    this.assertType("thing", ASTExpression)
  }
}

/** ConsoleMethodInvocation:  `core.console.methodName(args)`.
 * - `methodName` is method name, e.g. `log` or `warn` -- defaults to `log`.
 * - `args` is array of expressions.
 * - `echoInTests` (overridable getter) is always `false`:
 *   test-mode echo injection (see `rules/methods/MethodDefinition.ts`) skips console calls,
 *   since they already print something.
 */
export type ASTConsoleMethodInvocationProps = Prettify<{
  methodName?: string
  args?: ASTExpression[]
  wrap?: boolean
  datatype?: string
}>

export class ASTConsoleMethodInvocation extends ASTScopedMethodInvocation {
  /*@proto*/ get methodName(): string {
    return "log"
  }
  set methodName(methodName: string) {
    this.override("methodName", methodName)
  }
  /*@proto*/ get echoInTests(): boolean {
    return false
  }
  set echoInTests(echoInTests: boolean) {
    this.override("echoInTests", echoInTests)
  }
  /** Builds `thing` as `core.console` -- caller only supplies `methodName`/`args`. */
  constructor(match: P.AnyMatch, props: ASTConsoleMethodInvocationProps) {
    const thing = new ASTPropertyExpression(match, {
      object: new ASTCoreExpression(match),
      property: "console"
    })
    super(match, { ...props, methodName: props.methodName as string, thing })
  }
}

/** Create an `ASTExpression` that refers to `core`. */
export class ASTCoreExpression extends ASTVariableExpression {
  constructor(match: P.AnyMatch) {
    super(match, { name: "core", type: "global" })
  }
}

/**
 * CoreMethodInvocation:  calls a `core` `method`.  Used for output language independence.
 *  - `methodName` is spellcore method name.
 *  - `args` (optional) is a possibly empty list of Expressions.
 *  - `datatype` (optional) is return datatype as string, try to set if you can.
 */
export type ASTCoreMethodInvocationProps = ASTMethodInvocationProps

export class ASTCoreMethodInvocation extends ASTScopedMethodInvocation {
  /** Builds `thing` as `core` -- caller only supplies `methodName`/`args`. */
  constructor(match: P.AnyMatch, props: ASTCoreMethodInvocationProps) {
    super(match, { ...props, thing: new ASTCoreExpression(match) })
  }
}

/**
 * A language a project's code files are written in, for `ASTNativeCall`:
 * - `js`:  javascript or TypeScript, `clipboard.ts`, for every javascript-family target
 * - `py`:  Python, `clipboard.py`
 */
export type NativeLanguage = "js" | "py"

/**
 * NativeCall:  a call of a function from one of the project's code files, `call native copyText with text`.
 * - `methodName`:  the function's name as its code file says it, `copyText`.
 *   Python's writer writes it in Python's case, `copy_text`.
 * - `modules`:  the module each language imports it from;  none for a language the project has no code file in.
 *   - javascript:  `@spell/native/<project>/clipboard.ts`, which a runner points at the file
 *   - Python:  `clipboard`, the `.py` file beside the program
 * - `waitsIn`:  does it give back a promise (javascript) or is it `async def` (Python)?  Then it's awaited.
 * - `browserOnly`:  its code file is marked as one only a browser can run (`only: "browser"`).
 * - `words`:  the action whose steps call it, as its line says it, for an error:  `to copy (text) to the clipboard`.
 * - `codeFile`:  its code file's name without its ending, `clipboard`, for an error.
 * - Which targets can't write one is worked out before writing:  `SP.NativeCode.refusalFor()`.
 */
export type ASTNativeCallProps = Prettify<
  ASTMethodInvocationProps & {
    modules: Partial<Record<NativeLanguage, string>>
    waitsIn: Partial<Record<NativeLanguage, boolean>>
    browserOnly?: boolean
    words?: string
    codeFile: string
  }
>

export class ASTNativeCall extends ASTMethodInvocation {
  declare modules: Partial<Record<NativeLanguage, string>>
  declare waitsIn: Partial<Record<NativeLanguage, boolean>>
  declare browserOnly?: boolean
  declare words?: string
  declare codeFile: string
  constructor(match: P.AnyMatch, props: ASTNativeCallProps) {
    super(match, props)
    this.assertType("codeFile", "string")
  }
}

/** ExpectMethodInvocation:  `core.expect(...)` -- used to assert a value in generated test output.
 *  - `expression` is expression AST being tested.
 *  - `expressionString` is string for spell code used to generate `expression`, shown in assertion output.
 *  - `value` (optional) is expected value AST to match against.
 *  - `valueString` (optional) is string for spell code used to generate `value`, shown in assertion output.
 *  - `echoInTests` (overridable getter) is always `false`:
 *    test-mode echo injection (see `rules/methods/MethodDefinition.ts`) skips `expect(...)` calls,
 *    since they already print an assertion result.
 */
export type ASTExpectMethodInvocationProps = Prettify<{
  expression: ASTExpression
  expressionString: string
  value?: ASTExpression
  valueString?: string
}>

export class ASTExpectMethodInvocation extends ASTCoreMethodInvocation {
  /*@proto*/ get methodName(): string {
    return "expect"
  }
  set methodName(methodName: string) {
    this.override("methodName", methodName)
  }
  /*@proto*/ get echoInTests(): boolean {
    return false
  }
  set echoInTests(echoInTests: boolean) {
    this.override("echoInTests", echoInTests)
  }
  /** Wraps `expressionString`/`valueString` as backtick `ASTStringLiteral`s and never wraps args. */
  constructor(match: P.AnyMatch, props: ASTExpectMethodInvocationProps) {
    const { expression, expressionString, value, valueString } = props
    const args = [expression, new ASTStringLiteral(match, { value: expressionString, quote: "`" })]
    if (value) args.push(value, new ASTStringLiteral(match, { value: String(valueString), quote: "`" }))
    super(match, { methodName: "expect", args, wrap: false })
  }
}

/** EchoInvocation:  `core.echo(...)` (or another named core method) for test-mode logging.
 *  - `expression` is expression to output -- a bare `string` is wrapped as a backtick `ASTStringLiteral`.
 *  - `methodName` (optional) overrides which core method to call, defaults to `"echo"`.
 *  - `echoInTests` (overridable getter) is always `false`:
 *    test-mode echo injection (see `rules/methods/MethodDefinition.ts`) skips echo calls,
 *    since they already print something.
 */
export type ASTEchoInvocationProps = Prettify<{ expression: string | ASTExpression; methodName?: string }>

export class ASTEchoInvocation extends ASTCoreMethodInvocation {
  /*@proto*/ get echoInTests(): boolean {
    return false
  }
  set echoInTests(echoInTests: boolean) {
    this.override("echoInTests", echoInTests)
  }
  constructor(match: P.AnyMatch, props: ASTEchoInvocationProps) {
    const { methodName = "echo" } = props
    let { expression } = props
    if (typeof expression === "string") expression = new ASTStringLiteral(match, { value: expression, quote: "`" })
    super(match, { methodName, args: [expression] })
  }
}

/**
 * HeadingInvocation:  `core.heading("set up all piles")` -- a heading at a file's top level, said as the
 * program runs, so the Thing Explorer knows which heading's code made each thing.  See `SP.Block.getAST()`.
 * - `heading` is the heading's text, without its `#`s.
 * - `SP.hoistClassMembers()` leaves it where it is -- but comments on either side of it still go with the member
 *   below, e.g. a `## actions` banner.
 */
export type ASTHeadingInvocationProps = { heading: string }

export class ASTHeadingInvocation extends ASTCoreMethodInvocation {
  constructor(match: P.AnyMatch, { heading }: ASTHeadingInvocationProps) {
    super(match, { methodName: "heading", args: [new ASTStringLiteral(match, { value: heading, quote: '"' })] })
  }
}

////////////////
// ## Types & constants
////////////////

/** TypeExpression -- pointer to a Type object/scope.
 *  - `name` is normalized type name: Typecase, singular and dashes to underscores.
 *  - `raw` (optional) is original input string, unnormalized.
 *  - `plurality` (optional) is `"singular"`, `"plural"` or `undefined`.
 *    TODO: ^^^ ???
 */
export type ASTTypeExpressionProps = Prettify<{ name: string; raw?: string; plurality?: "singular" | "plural" }>

export class ASTTypeExpression extends ASTExpression {
  declare name: string
  declare raw: string | undefined
  declare plurality: "singular" | "plural" | undefined
  /*@readonly*/ /*@proto*/ get datatype(): string {
    return "type"
  }
  set datatype(datatype: string) {
    this.override("datatype", datatype)
  }
  constructor(match: P.AnyMatch, props: ASTTypeExpressionProps) {
    super(match, props)
    this.assertType("name", "string")
    this.assertType("raw", "string", OPTIONAL)
  }

  /**
   * Name our type's class has when the code runs -- for a runtime type check, e.g. `core.isOfType()`.
   * - Differs from `name` for a type imported renamed, e.g. `Card` for `Playingcard` -- see `P.TypeScope.runtimeName`.
   */
  get runtimeName(): string {
    return this.scope?.runtimeName ?? this.name
  }

  /** Pointer to known Scope for this type, if available. ??? */
  get scope(): P.TypeScope | undefined {
    // Language's type rule stashes what it found as `match.data.scopeType` (e.g. spell's `SpellType`).
    // NOTE: `instanceof` rather than `match.is()`, as we can't know language's rule classes here --
    // also weeds out its "looked, not found" marker.
    const { scopeType } = this.match.data
    return scopeType instanceof P.TypeScope ? scopeType : undefined
  }
}

/** PrototypeExpression:  `type.prototype`.
 *  - `type` is a TypeExpression.
 */
export type ASTPrototypeExpressionProps = Prettify<{ type: string | ASTTypeExpression }>

export class ASTPrototypeExpression extends ASTExpression {
  declare type: ASTTypeExpression
  /** Constructor also accepts a bare `string` `type` as shorthand for `new ASTTypeExpression({ name: type })`. */
  constructor(match: P.AnyMatch, props: ASTPrototypeExpressionProps) {
    super(match, props)
    if (typeof this.type === "string") this.type = new ASTTypeExpression(match, { name: this.type })
    this.assertType("type", ASTTypeExpression)
  }
}

/** ConstantExpression -- pointer to a Constant object.
 *  - `name` is constant name (not normalized ???).
 *  - `output` is constant string to output, including quotes.
 *  - `constant` is pointer to scope Constant, if there is one.
 */
export type ASTConstantExpressionProps = Prettify<{
  name: string
  /** Its value as spell says it, e.g. `up`, `2` -- default:  `output` unquoted (see `P.spellValueOf()`). */
  value?: string | number
  /** Its javascript, e.g. `'up'`:  only for older code and declarations -- writers read `value`. */
  output?: string
  constant?: P.ScopeConstant
}>

/**
 * A constant, e.g. `up` in `set the direction of the card to up`.
 * - `value` is spell's, with no quotes:  each writer quotes it its own way, e.g. javascript's `"up"`
 *   (epic `python-target` P3, output-targets' T4).
 */
export class ASTConstantExpression extends ASTExpression {
  declare name: string
  declare value: string | number
  declare output: string
  declare constant: P.ScopeConstant | undefined
  /*@readonly*/ /*@proto*/ get datatype(): string {
    return "text"
  }
  set datatype(datatype: string) {
    this.override("datatype", datatype)
  }
  constructor(match: P.AnyMatch, props: ASTConstantExpressionProps) {
    super(match, props)
    this.assertType("name", "string")
    if (this.value === undefined) this.value = this.output === undefined ? this.name : P.spellValueOf(this.output)
    if (this.output === undefined) this.output = `'${this.value}'`
    this.assertType("output", "string")
  }
}

////////////////
// ## Method definition
////////////////

/**
 * Method Definition -- a function/method declaration, optionally as an inline arrow fn or object property.
 * - `args` (optional) is array of VariableExpressions.
 * - `body` (optional) is:
 *   - a single Statement or StatementGroup
 *   - a StatementBlock
 *   - an Expression
 *
 *   NOTE: `body` is ALWAYS converted to a StatementBlock on construction, so you can change it by
 *   manipulating `body.statements`, e.g. `methodBody.body.statements.push(...)`.
 * - `inline` (optional) set to `true` to make a fat arrow function.
 * - `asProperty` (optional) set to `true` to use object literal property syntax.
 *   NOTE: this is done automatically by `ASTObjectLiteral.addMethod()`.
 * - `methodName` (optional) is the method's name -- required when `asProperty` or non-`inline`.
 * - `error` (optional) is an `ASTParseError` rendered/compiled right after the method body.
 * - `datatype` (optional) is return datatype as string, try to set if you can.
 * - `async` (optional) set to `true` / `false` to force method to be async or not; if not set, we're async
 *   if our `body` contains an `await` -- see `isAsync`.
 */
export type ASTMethodDefinitionProps = Prettify<{
  args?: ASTVariableExpression[]
  body?: ASTStatementBlock | ASTStatement | ASTExpression
  inline?: boolean
  asProperty?: boolean
  methodName?: string
  error?: ASTParseError
  datatype?: string
  async?: boolean
  /** `true` to `export` it:  a top-level function another project can import -- see `exported`. */
  exported?: boolean
  /** How it meets undo, as a top-level ACTION -- see `action`. */
  action?: ASTActionUndo
}>

/**
 * How a top-level action meets undo (epic `language` J149):  one of the two, as the core's `ActionInfo` says it.
 * - `undoneAs`:  ONE undo step, under this title, e.g. `"Deal The Cards"`
 * - `cantBeUndone`:  `"keeps history"`, for `can't be undone`:  nothing it changes is a step
 * - `cancels`:  it may `cancel`, so it answers yes or no (epic `language` P56)
 */
export type ASTActionUndo = ({ undoneAs: string } | { cantBeUndone: "keeps history" }) & { cancels?: true }

export class ASTMethodDefinition extends ASTExpression {
  declare args: ASTVariableExpression[] | undefined
  declare body: ASTStatementBlock
  declare inline: boolean | undefined
  declare asProperty: boolean | undefined
  declare methodName: string | undefined
  declare error: ASTParseError | undefined
  declare async: boolean | undefined
  /**
   * `true` to compile as `export function ...`:  a top-level function, which another project may import.
   * - Only for a plain named function -- NEVER a property, an arrow, or one nested in another function.
   */
  declare exported: boolean | undefined
  /**
   * Set for a top-level ACTION (`to deal the cards` outside any type):  how it meets undo.
   * - Its writer runs its body through the core, as one undo step or none:
   *   `return core.asAction({ undoneAs: "Deal The Cards" }, () => ...)`, Python's `@core.as_action({...})`.
   * - An action on a type has none:  `core.describeAction()`, after its class, declares it (`P.ASTTypeDescription`).
   */
  declare action: ASTActionUndo | undefined
  /** Normalizes `body` (Statement / StatementGroup / Expression / missing) into a wrapped `ASTStatementBlock`. */
  constructor(match: P.AnyMatch, props: ASTMethodDefinitionProps) {
    super(match, props)
    this.assertArrayType("args", ASTVariableExpression, OPTIONAL)
    this.assertType("body", [ASTStatementBlock, ASTStatement, ASTExpression], OPTIONAL)
    this.assertType("inline", "boolean", OPTIONAL)
    this.assertType("asProperty", "boolean", OPTIONAL)
    this.assertType("methodName", "string", OPTIONAL)
    this.assertType("error", ASTParseError, OPTIONAL)
    this.assertType("datatype", "string", OPTIONAL)
    this.assertType("async", "boolean", OPTIONAL)
    this.assertType("exported", "boolean", OPTIONAL)

    // Default `body` to empty StatementBlock
    if (!this.body) {
      this.body = new ASTStatementBlock(match)
    }
    // convert Statement/StatementGroup to StatementBlock
    else if (this.body instanceof ASTStatement) {
      this.body = new ASTStatementBlock(match, {
        statements: [this.body]
      })
    }
    // convert non-inline Expression to `return <expression>` StatementBlock
    else if (this.body instanceof ASTExpression) {
      this.body = new ASTStatementBlock(match, {
        statements: [new ASTReturnStatement(match, { value: this.body })]
      })
    }
    // Make sure we body ends up as a StatementBlock
    this.assertType("body", ASTStatementBlock)
    // ALWAYS wrap the body
    this.body.wrap = true
  }
  /**
   * The project's answer:  does it call something that waits?
   * - Set on every compile -- see `WriterProject.findWaiting()`:
   *   a file can keep its tree while a file it calls changes.
   */
  waiting?: boolean

  /**
   * Explicit `async` prop wins;  otherwise `true` if the project's pass says it waits (`waiting`),
   * or our own `body` waits (`waitsItself`).
   */
  get isAsync(): boolean {
    if (typeof this.async === "boolean") return this.async
    return !!this.waiting || this.waitsItself
  }

  /**
   * Does our own `body` wait, whatever it calls of the program's?  An `await`, or a call of `core`'s that waits.
   * - Not counting a method nested in our body:  that one's its own.
   * - But counting a loop's body, which runs right here.
   */
  get waitsItself(): boolean {
    return containsAwait(this.body)
  }
}

////////////////
// ## Object literals
////////////////

/** ObjectLiteral -- bag of properties.
 *  - `properties` is an array of PropertyValues.
 *  - `wrap` (optional) is `true` to force one-property-per-line -- defaults to wrapping past 2 properties
 *    or when any property is a method.
 *  TODO: datatype???
 */
export type ASTObjectLiteralProps = Prettify<{
  properties?: Array<ASTObjectLiteralProperty | ASTMethodDefinition>
  wrap?: boolean
}>

export class ASTObjectLiteral extends ASTExpression {
  declare properties: Array<ASTObjectLiteralProperty | ASTMethodDefinition>
  /*@readonly*/ /*@proto*/ get datatype(): string {
    return "Object"
  }
  set datatype(datatype: string) {
    this.override("datatype", datatype)
  }
  /** SIDE EFFECT: sets `asProperty = true` on any `ASTMethodDefinition` passed in via `properties`. */
  constructor(match: P.AnyMatch, { properties, ...props }: ASTObjectLiteralProps = {}) {
    super(match, props)
    this.properties = []
    this.assertType("wrap", "boolean", OPTIONAL)

    // validate any properties passed in
    if (properties)
      properties.forEach((property) => {
        if (property instanceof ASTObjectLiteralProperty) {
          this.properties.push(property)
        } else if (property instanceof ASTMethodDefinition) {
          this.assert(
            property.methodName,
            "new ASTObjectLiteral(): ASTMethodDefinition must specify methodName",
            property
          )
          property.asProperty = true
          this.properties.push(property)
        } else {
          this.assert(false, `new ASTObjectLiteral(): invalid property`, property)
        }
      })
  }
  // Should we wrap properties block?
  /** Default: wrap past 2 properties, or if any property is a method.  Override via constructor or setter. */
  /*@overridable*/
  get wrap(): boolean {
    return this.properties.length > 2 || this.properties.some((item) => item instanceof ASTMethodDefinition)
  }
  set wrap(wrap: boolean) {
    this.override("wrap", wrap)
  }
  /** Append a plain `property: value` pair.  SIDE EFFECT: mutates `this.properties`. */
  addProp(property: string | ASTPropertyLiteral, value: string | ASTExpression): void {
    // convert string value to StringLiteral
    const propertyValue = typeof value === "string" ? new ASTStringLiteral(this.match, { value }) : value
    this.assert(
      propertyValue instanceof ASTExpression,
      `ASTObjectLiteral.addProp(${property}): value must be an ASTExpression`,
      propertyValue
    )
    this.properties.push(new ASTObjectLiteralProperty(this.match, { property, value: propertyValue }))
  }
  /**
   * Append `method` as a named method property.
   * SIDE EFFECT: mutates `this.properties`, and sets `method.methodName`/`method.asProperty` on `method`
   * itself (overwriting whatever was there).
   */
  addMethod(property: string, method: ASTMethodDefinition): void {
    this.assert(
      method instanceof ASTMethodDefinition,
      `ASTObjectLiteral.addMethod(${property}): method must be an ASTMethodDefinition`,
      method
    )
    method.methodName = property
    method.asProperty = true
    this.properties.push(method)
  }
}

/** ObjectLiteralProperty type.
 *  - `property` is normalized property name.
 *  - `value` (optional) is property value.  If omitted, compiles as JS shorthand property
 *    (`{ prop }` ~== `{ prop: prop }`), assuming a same-named local variable is in scope.
 *  - `error` (optional) is a parse error associated with this property.
 */
export type ASTObjectLiteralPropertyProps = Prettify<{
  property: string | ASTPropertyLiteral
  value?: ASTExpression
  error?: ASTParseError
}>

export class ASTObjectLiteralProperty extends ASTNode {
  declare property: ASTPropertyLiteral
  declare value: ASTExpression | undefined
  declare error: ASTParseError | undefined
  /** Constructor also accepts a bare `string` `property` as shorthand for `new ASTPropertyLiteral(property)`. */
  constructor(match: P.AnyMatch, props: ASTObjectLiteralPropertyProps) {
    super(match, props)
    if (typeof this.property === "string") this.property = new ASTPropertyLiteral(this.match, this.property)
    this.assertType("property", ASTPropertyLiteral)
    this.assertType("value", ASTExpression, OPTIONAL)
    this.assertType("error", ASTParseError, OPTIONAL)
    // this.assert(this.property.isLegalIdentifier || !!this.value, "Non-legal identifiers must specify a value!")
  }
}

////////////////
// ## Statements
////////////////

/** Statement abstract type. */
export class ASTStatement extends ASTNode {}

/** StatementGroup -- set of random statements which does NOT get indented with curly braces!
 *  - NOTE: you can use this interchangeably whenever something takes a single `ASTStatement`.
 *  - `statements` is a list of Statements.
 *  - `echoInTests` (overridable getter) is always `false`:
 *    test-mode echo injection (see `rules/methods/MethodDefinition.ts`) skips groups,
 *    since each inner statement is echoed individually.
 */
export type ASTStatementGroupProps = Prettify<{
  statements?: Array<ASTStatement | ASTExpression | ASTComment | ASTBlankLine>
}>

export class ASTStatementGroup extends ASTStatement {
  declare statements: Array<ASTStatement | ASTExpression | ASTComment | ASTBlankLine> | undefined
  /*@proto*/ get echoInTests(): boolean {
    return false
  }
  set echoInTests(echoInTests: boolean) {
    this.override("echoInTests", echoInTests)
  }
  constructor(match: P.AnyMatch, props?: ASTStatementGroupProps) {
    super(match, props)
    this.assertArrayType("statements", [ASTStatement, ASTExpression, ASTComment, ASTBlankLine], OPTIONAL)
  }
}

/** StatementBlock -- set of statements which outputs with curly braces around.
 *  - `statements` (optional) is a list of Statements etc.
 *  - `wrap` (optional) set to explicitly control block wrapping -- defaults to wrapping past 1 statement.
 */
export type ASTStatementBlockProps = Prettify<{
  statements?: Array<ASTStatement | ASTExpression | ASTComment | ASTBlankLine>
  wrap?: boolean
}>

export class ASTStatementBlock extends ASTNode {
  declare statements: Array<ASTStatement | ASTExpression | ASTComment | ASTBlankLine> | undefined
  /** SIDE EFFECT: unwinds a single nested `ASTStatementGroup` into this block's own `statements`. */
  constructor(match: P.AnyMatch, props?: ASTStatementBlockProps) {
    super(match, props)
    this.assertArrayType("statements", [ASTStatement, ASTExpression, ASTComment, ASTBlankLine], OPTIONAL)
    // Unwind any single nested StatementGroups:  a plain one, never a `try` (a group of its own kind, with no
    // `statements`), which unwound to nothing (epic `data` I102)
    while (this.statements?.length === 1 && this.statements[0]?.constructor === ASTStatementGroup) {
      this.statements = (this.statements[0] as ASTStatementGroup).statements
    }
  }
  /** Default: wrap once there's more than 1 statement.  Override via constructor or setter. */
  /*@overridable*/
  get wrap(): boolean {
    return (this.statements?.length ?? 0) > 1
  }
  set wrap(wrap: boolean) {
    this.override("wrap", wrap)
  }
}

/**
 * try...catch...finally.
 * - `body` is the `try` body.
 * - `errorArg` (optional) is caught error's variable name, used in `catch (errorArg)`.
 * - `catchBlock` (optional) is the `catch` body.
 * - `finallyBlock` (optional) is the `finally` body.
 * - MUST provide at least one of `catchBlock`/`finallyBlock`.
 */
export type ASTTryCatchBlockProps = Prettify<{
  body: ASTStatementBlock | ASTStatement | ASTExpression
  errorArg?: string | ASTVariableExpression
  catchBlock?: ASTStatementBlock | ASTStatement | ASTExpression
  finallyBlock?: ASTStatementBlock | ASTStatement | ASTExpression
}>

export class ASTTryCatchBlock extends ASTStatementGroup {
  declare body: ASTStatementBlock
  declare errorArg: ASTVariableExpression | undefined
  declare catchBlock: ASTStatementBlock | undefined
  declare finallyBlock: ASTStatementBlock | undefined
  /** Normalizes `body`/`catchBlock`/`finallyBlock` into wrapped `ASTStatementBlock`s, `errorArg` into a
   *  `ASTVariableExpression`.
   */
  constructor(match: P.AnyMatch, props: ASTTryCatchBlockProps) {
    super(match, props as unknown as ASTStatementGroupProps)
    this.assertType("body", [ASTStatementBlock, ASTStatement, ASTExpression])
    this.assertType("errorArg", ["string", ASTVariableExpression], OPTIONAL)
    this.assertType("catchBlock", [ASTStatementBlock, ASTStatement, ASTExpression], OPTIONAL)
    this.assertType("finallyBlock", [ASTStatementBlock, ASTStatement, ASTExpression], OPTIONAL)
    this.assert(this.catchBlock || this.finallyBlock, "You must provide at least one catchBlock or finallyBlock")

    if (typeof this.errorArg === "string") this.errorArg = new ASTVariableExpression(match, { name: this.errorArg })
    this.body = convertStatementsToBlock(this.match, this.body as unknown as ASTStatement)
    this.body.wrap = true
    if (this.catchBlock) {
      this.catchBlock = convertStatementsToBlock(this.catchBlock.match, this.catchBlock as unknown as ASTStatement)
      this.catchBlock.wrap = true
    }
    if (this.finallyBlock) {
      this.finallyBlock = convertStatementsToBlock(
        this.finallyBlock.match,
        this.finallyBlock as unknown as ASTStatement
      )
      this.finallyBlock.wrap = true
    }
  }
}

////////////////
// ## Assignment
////////////////

/** AssignmentStatement -- assign value to thing.
 *  - `thing` is an Expression.
 *  - `value` is an Expression.
 *  - `isNewVariable` (optional) if true and `thing` is an Expression, we'll declare the var.
 */
export type ASTAssignmentStatementProps = Prettify<{
  thing: ASTExpression
  value: ASTExpression
  isNewVariable?: boolean
}>

export class ASTAssignmentStatement extends ASTStatement {
  declare thing: ASTExpression
  declare value: ASTExpression
  declare isNewVariable: boolean | undefined
  constructor(match: P.AnyMatch, props: ASTAssignmentStatementProps) {
    super(match, props)
    this.assertType("thing", ASTExpression)
    this.assertType("value", ASTExpression)
    this.assertType("isNewVariable", "boolean", OPTIONAL)
  }
}

/** DestructuredAssignment -- pull multiple variables with defaults out of a `thing`.
 *  - `thing` is an Expression.
 *  - `variables` are VariableExpressions, possibly with defaults.
 *  - `isNewVariable` (optional) if true and `thing` is an Expression, we'll declare the var.
 */
export type ASTDestructuredAssignmentProps = Prettify<{
  thing: ASTExpression
  variables: ASTVariableExpression[]
  isNewVariable?: boolean
}>

export class ASTDestructuredAssignment extends ASTStatement {
  declare thing: ASTExpression
  declare variables: ASTVariableExpression[]
  declare isNewVariable: boolean | undefined
  constructor(match: P.AnyMatch, props: ASTDestructuredAssignmentProps) {
    super(match, props)
    this.assertType("thing", ASTExpression)
    this.assertArrayType("variables", ASTVariableExpression)
    this.assertType("isNewVariable", "boolean", OPTIONAL)
  }
}

/** ReturnStatement -- return a value.
 *  - `value` (optional) is an Expression to be returned.
 *  - `explicit`:  `true` when the person wrote the `return`, e.g. `return auto play` -- see `ASTReturnStatement`.
 */
export type ASTReturnStatementProps = Prettify<{ value?: ASTExpression; explicit?: boolean }>

export class ASTReturnStatement extends ASTStatement {
  declare value: ASTExpression | undefined
  /**
   * `true` when the person wrote the `return` (`return auto play`):
   * it leaves its action right there, even from inside a loop.
   * - Not one a body's last line or an inline body is made into:  that one is already at its function's end.
   * - So a call that gives nothing keeps a `return` after it, unless nothing runs after it anyway
   *   (`P.WriterProject.endingReturns`;  epic `language` I156).
   */
  declare explicit: boolean | undefined
  constructor(match: P.AnyMatch, props?: ASTReturnStatementProps) {
    super(match, props)
    this.assertType("value", ASTExpression, OPTIONAL)
    this.assertType("explicit", "boolean", OPTIONAL)
  }
}

////////////////
// ## Classes & instances
////////////////

/** ClassDeclaration -- `export class Type extends SuperType { ...members }`.
 *  - `type` is a TypeExpression.
 *  - `superType` (optional) is a TypeExpression.
 *  - `members` (optional) are what goes in its body:  `ASTClassMember`s, each with the comments above it,
 *    and blank lines between.  None => `{}`.
 *  - A rule declaring a class makes it with just the members IT declares, e.g. `static instanceType = Card`
 *    -- `SP.hoistClassMembers()` gathers the rest into a NEW declaration, never this one.
 */
export type ASTClassDeclarationProps = Prettify<{
  type: ASTTypeExpression
  superType?: ASTTypeExpression
  members?: Array<ASTClassMember | ASTComment | ASTBlankLine>
}>

export class ASTClassDeclaration extends ASTStatement {
  declare type: ASTTypeExpression
  declare superType: ASTTypeExpression | undefined
  declare members: Array<ASTClassMember | ASTComment | ASTBlankLine> | undefined
  constructor(match: P.AnyMatch, props: ASTClassDeclarationProps) {
    super(match, props)
    this.assertType("type", ASTTypeExpression)
    this.assertType("superType", ASTTypeExpression, OPTIONAL)
    this.assertArrayType("members", [ASTClassMember, ASTComment, ASTBlankLine], OPTIONAL)
  }
  /** Same class, with `members` added after its own -- see `SP.hoistClassMembers()`. */
  withMembers(members: Array<ASTClassMember | ASTComment | ASTBlankLine>): ASTClassDeclaration {
    const { match, type, superType } = this
    return new ASTClassDeclaration(match, { type, superType, members: [...(this.members ?? []), ...members] })
  }
}

/** NewInstanceExpression -- `new Type(props)`.
 * - `type` is a TypeExpression.
 * - `props` (optional) is an ObjectLiteral.
 */
export type ASTNewInstanceExpressionProps = Prettify<{ type: ASTTypeExpression; props?: ASTObjectLiteral }>

export class ASTNewInstanceExpression extends ASTExpression {
  declare type: ASTTypeExpression
  declare props: ASTObjectLiteral | undefined
  constructor(match: P.AnyMatch, props: ASTNewInstanceExpressionProps) {
    super(match, props)
    this.assertType("type", ASTTypeExpression)
    this.assertType("props", ASTObjectLiteral, OPTIONAL)
  }
}

/** ListExpression -- `[items]`.
 * - `items` (optional) is a list of Expressions.
 */
export type ASTListExpressionProps = Prettify<{ items?: ASTExpression[] }>

export class ASTListExpression extends ASTExpression {
  declare items: ASTExpression[] | undefined
  constructor(match: P.AnyMatch, props: ASTListExpressionProps) {
    super(match, props)
    this.assertArrayType("items", ASTExpression, OPTIONAL)
  }
}

////////////////
// ## Class members
////////////////

/**
 * ClassMember -- something a class declares:  a method, a getter, a property or a static.
 * - Written two ways (see `P.Writer`):
 *   - `writer.writeAsMember()`:  in its class's body, e.g. `get title() {...}` -- see `ASTClassDeclaration.members`
 *   - `writer.write()` (and `compile()`):  patched onto its class from outside, e.g.
 *     `Card.prototype.play = function () {...}` -- when its class isn't compiled with it, e.g. it's from another
 *     project, or a rule test compiles it alone
 * - `typeName` is its class, so `SP.hoistClassMembers()` can move it into that class's body.
 */
export abstract class ASTClassMember extends ASTStatement {
  declare type: ASTTypeExpression
  /** Normalizes a bare `string` `type` to a `TypeExpression`, e.g. `"Card"`. */
  constructor(match: P.AnyMatch, props: { type: string | ASTTypeExpression }) {
    super(match, props)
    if (typeof this.type === "string") this.type = new ASTTypeExpression(match, { name: this.type })
    this.assertType("type", ASTTypeExpression)
  }
  /** Name of the class it's a member of, e.g. `Card`. */
  get typeName(): string {
    return this.type.name
  }
  /** `Card.prototype`, for patching onto its class from outside. */
  get prototypeExpression(): ASTPrototypeExpression {
    return new ASTPrototypeExpression(this.match, { type: this.type })
  }
}

/**
 * PropertyDefinition -- a method or computed getter on instances of `type`.
 * - `type` (required) is its class, as a TypeExpression or bare name.
 * - `property` (required) is PropertyLiteral or string -- quoted in output if it isn't a legal identifier.
 * - EXACTLY one of:
 *   - `method` is a MethodDefinition:  `name(args) {...}` / `Type.prototype.name = function (args) {...}`
 *   - `get` is a MethodDefinition for a getter:  `get name() {...}` / `Object.defineProperty(...)`
 * - NOTE: never touches `method`'s own `methodName` -- it's compiled under `property` here.
 */
export type ASTPropertyDefinitionProps = Prettify<{
  type: string | ASTTypeExpression
  property: string | ASTPropertyLiteral
  method?: ASTMethodDefinition
  get?: ASTMethodDefinition
}>

export class ASTPropertyDefinition extends ASTClassMember {
  declare property: ASTPropertyLiteral
  declare method: ASTMethodDefinition | undefined
  declare get: ASTMethodDefinition | undefined
  constructor(match: P.AnyMatch, props: ASTPropertyDefinitionProps) {
    super(match, props)
    if (typeof this.property === "string") this.property = new ASTPropertyLiteral(this.match, this.property)
    this.assertType("property", ASTPropertyLiteral)
    this.assertType("method", ASTMethodDefinition, OPTIONAL)
    this.assertType("get", ASTMethodDefinition, OPTIONAL)
    this.assert(!this.method !== !this.get, "ASTPropertyDefinition: pass exactly one of `method` or `get`", props)
  }
}

/**
 * ReactiveProperty -- a property stored in its instance's trackers, so drawing it redraws when it changes.
 * - `type` (required) is its class, as a TypeExpression or bare name.
 * - `property` (required) is PropertyLiteral or string.
 * - `check` (optional) is what its setter warns about, e.g. `{ type: 'text' }` -- see `SC.PropCheck`.
 * - `initializer` (optional) is its default, made once per instance, e.g. `new List()`.
 * - `early` (optional):  its default is made as its instance is, not on first read (`early: true` in its schema):
 *   a new thing it holds always is;  a page's named sound too, so it's found by its name at once (epic `language` P65).
 * - A getter / setter pair over `getProp()` / `setProp()`, as a plain class field would shadow it:
 *   `get title() { return this.getProp('title') }` + `set title(value) { this.setProp('title', value) }`.
 * - `check` and `initializer` go in its class's SCHEMA, declared once, NOT passed on every get / set:
 *   `static { this.declareProp('title', { type: 'text' }) }`, or `Todo.declareProp(...)` from outside the class.
 * - The same runtime shape as a hand-written class's `@prop({ type: 'text' }) accessor title`:
 *   compiled spell runs from a `blob:` URL, untranspiled, so it can't use decorators.
 *   See `agents/solid/solid-2.md`.
 */
export type ASTReactivePropertyProps = Prettify<{
  type: string | ASTTypeExpression
  property: string | ASTPropertyLiteral
  check?: ASTObjectLiteral
  initializer?: ASTExpression
  linksTo?: ASTTypeExpression
  loadedBy?: ASTPropertyLiteral
  early?: boolean
}>

export class ASTReactiveProperty extends ASTClassMember {
  declare property: ASTPropertyLiteral
  declare check: ASTObjectLiteral | undefined
  declare initializer: ASTExpression | undefined
  /** The saved type whose thing it holds the address of:  so reading it follows the address, `core.linked()` (epic `data` I33). */
  declare linksTo: ASTTypeExpression | undefined
  /**
   * The property holding the id it's loaded by, with `linksTo`:  `jobId` for `its "job" is a job, loaded by job id`
   * (epic `data-explorer` P7).  It holds nothing itself:  reading it follows that id, `core.linked()`.
   */
  declare loadedBy: ASTPropertyLiteral | undefined
  /** Is its default made as its instance is, not on first read? */
  declare early: boolean | undefined
  constructor(match: P.AnyMatch, props: ASTReactivePropertyProps) {
    super(match, props)
    if (typeof this.property === "string") this.property = new ASTPropertyLiteral(this.match, this.property)
    this.assertType("property", ASTPropertyLiteral)
    this.assertType("check", ASTObjectLiteral, OPTIONAL)
    this.assertType("initializer", ASTExpression, OPTIONAL)
    this.assertType("loadedBy", ASTPropertyLiteral, OPTIONAL)
  }
}

/**
 * StaticDefinition -- a value on the class itself, e.g. an enumeration's values `Card.Suits`.
 * - `type` (required) is its class, as a TypeExpression or bare name.
 * - `name` (required) is its name -- MUST be a legal identifier.
 * - `value` (required) is an Expression.
 * - `static Suits = [...]` in its class, else `Card.Suits = [...]`.
 */
export type ASTStaticDefinitionProps = Prettify<{
  type: string | ASTTypeExpression
  name: string
  value: ASTExpression
}>

export class ASTStaticDefinition extends ASTClassMember {
  declare name: string
  declare value: ASTExpression
  constructor(match: P.AnyMatch, props: ASTStaticDefinitionProps) {
    super(match, props)
    this.assertType("name", "string")
    this.assert(P.jsText.isLegalIdentifier(this.name), `ASTStaticDefinition: illegal name '${this.name}'`)
    this.assertType("value", ASTExpression)
  }
}

/**
 * StaticMethod -- a method of the class itself, e.g. a property of a VALUE kind, which works on a value it's
 * given:  `static color(suit) {...}`, read as `Suit.color(card.suit)`.
 * - `type` (required) is its class, as a TypeExpression or bare name.
 * - `name` (required) is its name, a legal identifier.
 * - `method` (required) is its MethodDefinition:  its args and body.
 * - `getter` (optional):  a static GETTER, read when used, e.g. `static get instanceType() { return Card }` for a
 *   class defined below its list's.
 * - `static color(suit) {...}` in its class, else `Suit.color = function (suit) {...}`;
 *   for a getter, `Object.defineProperty(Deck, 'instanceType', { get() {...}, configurable: true })`.
 */
export type ASTStaticMethodProps = Prettify<{
  type: string | ASTTypeExpression
  name: string
  method: ASTMethodDefinition
  getter?: boolean
}>

export class ASTStaticMethod extends ASTClassMember {
  declare name: string
  declare method: ASTMethodDefinition
  declare getter: boolean | undefined
  constructor(match: P.AnyMatch, props: ASTStaticMethodProps) {
    super(match, props)
    this.assertType("name", "string")
    this.assert(P.jsText.isLegalIdentifier(this.name), `ASTStaticMethod: illegal name '${this.name}'`)
    this.assertType("method", ASTMethodDefinition)
    this.assertType("getter", "boolean", OPTIONAL)
  }
}

/**
 * PatchedMember -- a class member ALWAYS patched onto its class from outside, wherever that class is compiled,
 * e.g. `Card.declareProp('pile', ...)` + `Object.defineProperty(Card.prototype, 'pile', ...)`.
 * - `member` (required) is the ClassMember, compiled with its `compile()`.
 * - NOT a ClassMember itself, so `SP.hoistClassMembers()` leaves it where it is.
 *   - Why:  spell declares a property at its first `set` in the file which sets it,
 *     and that must never change another file's output -- see spell's `AssignmentStatement`.
 */
export type ASTPatchedMemberProps = Prettify<{ member: ASTClassMember }>

export class ASTPatchedMember extends ASTStatement {
  declare member: ASTClassMember
  constructor(match: P.AnyMatch, props: ASTPatchedMemberProps) {
    super(match, props)
    this.assertType("member", ASTClassMember)
  }
}

/**
 * PropertyRules -- RULES for a property, said on a line of their own:
 * what its value must be, beyond its type (epic `property-editor` P9).
 * - e.g. `- its title must not be empty` => `Card.declareRules("title", [{ type: "empty" }])`.
 * - `type` (required) is its class, as a TypeExpression or bare name.
 * - `property` (required) is PropertyLiteral or string:  named as its `declareProp()` names it.
 * - `rules` (required) is an ArrayLiteral of rules, each an ObjectLiteral in `PropRule`'s shape.
 * - Always written from outside its class, after it, wherever the line is.
 *   - NOT a ClassMember, so `SP.hoistClassMembers()` leaves it where it is.
 *   - Its class's schema takes rules before or after the property's own declaration (`declareRules()`).
 * - A rule on the property's own line goes in its `ASTReactiveProperty.check` instead:  `rules: [...]`.
 */
export type ASTPropertyRulesProps = Prettify<{
  type: string | ASTTypeExpression
  property: string | ASTPropertyLiteral
  rules: ASTArrayLiteral
}>

export class ASTPropertyRules extends ASTStatement {
  declare type: ASTTypeExpression
  declare property: ASTPropertyLiteral
  declare rules: ASTArrayLiteral
  constructor(match: P.AnyMatch, props: ASTPropertyRulesProps) {
    super(match, props)
    if (typeof this.type === "string") this.type = new ASTTypeExpression(match, { name: this.type })
    if (typeof this.property === "string") this.property = new ASTPropertyLiteral(this.match, this.property)
    this.assertType("type", ASTTypeExpression)
    this.assertType("property", ASTPropertyLiteral)
    this.assertType("rules", ASTArrayLiteral)
  }
}

/**
 * TypeDescription -- what a template SAYS about one of its actions or events, beyond their code
 * (epic `elemental-spell` P5):  data the runtime keeps, which nothing runs yet.
 * - e.g. `- to turn it over:` with `- shortcut meta+T` =>
 *   `core.describeAction(Card, "turnOver", { title: "turn it over", shortcuts: ["meta+T"] })`
 * - e.g. `- it sends "flipped" with a side as a direction` =>
 *   `core.describeEvent(Card, "flipped", { params: { side: "direction" } })`
 * - `type` (required) is its class, as a TypeExpression or bare name.
 * - `describes` (required):  `"action"`, `"event"` or `"menu"` (epic `elemental-spell` P10:
 *   `core.describeMenu(Game, "gameMenu", { items: ["deal", "-", "undo"] })`);
 *   or `"after"`, an after hook of an action (epic `language` P56):
 *   `core.addAfterHook(Card, "putOnPile", { hook: "afterPutOnPile" })`;
 *   or `"hook"`, any other of an action's hooks (epic `data` P50):
 *   `core.addActionHook(Job, "complete", { moment: "before", hook: "beforeComplete", level: "api" })`.
 *   or `"timer"`, steps its things run every so often (epic `language` T159):
 *   `core.addTimer(Clock, "everySecond", { seconds: 1, until: "everySecondUntil", times: 10 })`.
 * - `name` (required):  an action's (or a timer's) METHOD, by spell's name (`turn_over`), which each writer names its own way;
 *   an event's name as text (`flipped`).
 * - `description` (required):  its fields by spell's names (`enabled_when`), each writer naming them its own way:
 *   - text, or a list of text, e.g. `title`, `shortcuts`
 *   - a number, e.g. a timer's `seconds`
 *   - a MEMBER of the class (`{ member: "turn_over_is_enabled" }`), named as the writer names members
 *   - a map of text to text, e.g. an event's `params`
 *   - a list of MEMBERS (`{ members: ["deal", "-", "undo"] }`), each named as the writer names members, `-` kept:
 *     a menu's items
 *   - a TYPE, by spell's name (`{ type: "JobsPage" }`), written as a function giving the class (`() => JobsPage`), as it may be declared after the line:  a page hook's page
 * - Always written from outside its class, after it, as `ASTPropertyRules` is:  NOT a ClassMember.
 */
export type ASTTypeDescriptionProps = Prettify<{
  type: string | ASTTypeExpression
  describes: "action" | "event" | "menu" | "after" | "hook" | "timer"
  name: string
  description: Record<string, ASTDescriptionValue>
  /** An action's title as written (`- titled "Turn Over"`), fill-ins as typed:  for its declaration, never written. */
  title?: string
}>

/** One field of an `ASTTypeDescription`'s description:  text, a number, a list of text, a member, or a map of text. */
export type ASTDescriptionValue =
  | true
  | number
  | string
  | string[]
  | { member: string }
  | { members: string[] }
  | { type: string }
  | Record<string, string>

export class ASTTypeDescription extends ASTStatement {
  declare type: ASTTypeExpression
  declare describes: "action" | "event" | "menu" | "after" | "hook" | "timer"
  declare name: string
  declare description: Record<string, ASTDescriptionValue>
  declare title?: string
  constructor(match: P.AnyMatch, props: ASTTypeDescriptionProps) {
    super(match, props)
    if (typeof this.type === "string") this.type = new ASTTypeExpression(match, { name: this.type })
    this.assertType("type", ASTTypeExpression)
    this.assertType("name", "string")
    this.assert(
      ["action", "event", "menu", "after", "hook", "timer"].includes(this.describes),
      `ASTTypeDescription: unknown kind '${this.describes}'`
    )
  }
}

////////////////
// ## Conditionals
////////////////

/** IfStatement.
 * - `condition` is an Expression.
 * - `statements` is a Statement or Expression.
 */
export type ASTIfStatementProps = Prettify<{
  condition: ASTExpression
  statements?: ASTStatement | ASTStatementBlock | ASTStatement[]
}>

export class ASTIfStatement extends ASTStatement {
  declare condition: ASTParenthesizedExpression
  declare statements: ASTStatementBlock
  /** SIDE EFFECT: wraps `condition` in parens (unless already parenthesized),
   *  and normalizes `statements` into an `ASTStatementBlock`. */
  constructor(match: P.AnyMatch, props: ASTIfStatementProps) {
    super(match, props)
    this.assertType("condition", ASTExpression)
    // wrap condition in parens if necessary
    if (!(this.condition instanceof ASTParenthesizedExpression)) {
      this.condition = new ASTParenthesizedExpression((this.condition as ASTExpression).match, {
        expression: this.condition as ASTExpression
      })
    }
    this.statements = convertStatementsToBlock(this.match, this.statements)
  }
}

/** ElseIfStatement.
 * - `condition` is an Expression.
 * - `statements` is a Statement or Expression.
 */
export type ASTElseIfStatementProps = Prettify<{
  condition: ASTExpression
  statements?: ASTStatement | ASTStatementBlock | ASTStatement[]
}>

export class ASTElseIfStatement extends ASTStatement {
  declare condition: ASTParenthesizedExpression
  declare statements: ASTStatementBlock
  /** SIDE EFFECT: wraps `condition` in parens (unless already parenthesized),
   *  and normalizes `statements` into an `ASTStatementBlock`. */
  constructor(match: P.AnyMatch, props: ASTElseIfStatementProps) {
    super(match, props)
    this.assertType("condition", ASTExpression)
    // wrap condition in parens if necessary
    if (!(this.condition instanceof ASTParenthesizedExpression)) {
      this.condition = new ASTParenthesizedExpression((this.condition as ASTExpression).match, {
        expression: this.condition as ASTExpression
      })
    }
    this.statements = convertStatementsToBlock(this.match, this.statements)
  }
}

/** ElseStatement.
 * - `statements` is a Statement or Expression.
 */
export type ASTElseStatementProps = Prettify<{ statements?: ASTStatement | ASTStatementBlock | ASTStatement[] }>

export class ASTElseStatement extends ASTStatement {
  declare statements: ASTStatementBlock
  constructor(match: P.AnyMatch, props?: ASTElseStatementProps) {
    super(match, props)
    this.statements = convertStatementsToBlock(this.match, this.statements)
  }
}

/**
 * ProgramStart:  a line of a program's START, which runs only when the program starts afresh:
 * `if (!core.isCarryingOver) game.start()`.
 * - Its lines, at a file's top level (epic `drawable-thing` P17, Q26):
 *   - a call of one of the file's tests:  `test card setup`
 *   - starting its app:  `start the game`
 *   - `SP.Block` wraps them.
 * - Skipped when an edit keeps the last run's things (`core.isCarryingOver`):
 *   the tests don't print again, and the game in progress isn't started again.
 *   - Every other line still runs.
 * - It IS an `if`, so every writer writes it as one.
 * - `statement`:  the line's own code, e.g. `game.start()`.
 */
export type ASTProgramStartProps = { statement: ASTStatement | ASTExpression }

export class ASTProgramStart extends ASTIfStatement {
  constructor(match: P.AnyMatch, { statement }: ASTProgramStartProps) {
    const carryingOver = new ASTPropertyExpression(match, {
      object: new ASTCoreExpression(match),
      property: "isCarryingOver"
    })
    super(match, {
      condition: new ASTNotExpression(match, { expression: carryingOver }),
      // a call is an expression:  a block holds either
      statements: new ASTStatementBlock(match, { statements: [statement] })
    })
  }
}

/** TernaryExpression:  `(condition ? trueValue : falseValue)`.
 * - `condition` is an Expression.
 * - `trueValue` is an Expression.
 * - `falseValue` is an Expression.
 */
export type ASTTernaryExpressionProps = Prettify<{
  condition: ASTExpression
  trueValue: ASTExpression
  falseValue: ASTExpression
}>

export class ASTTernaryExpression extends ASTExpression {
  declare condition: ASTExpression
  declare trueValue: ASTExpression
  declare falseValue: ASTExpression
  constructor(match: P.AnyMatch, props: ASTTernaryExpressionProps) {
    super(match, props)
    this.assertType("condition", ASTExpression)
    this.assertType("trueValue", ASTExpression)
    this.assertType("falseValue", ASTExpression)
  }
}

////////////////
// ## Processes
////////////////

/**
 * Start a `name`d process (or animation).
 * - `name` (string) is the process name.
 * - `exclusive` (boolean, optional) if `true`, process can only be run once at a time.
 */
export type ASTStartProcessInvocationProps = Prettify<{ name: string; exclusive?: boolean }>

export class ASTStartProcessInvocation extends ASTStatementGroup {
  /** When `exclusive`, prepends a guard statement that `return`s early if process is already running. */
  constructor(match: P.AnyMatch, { name, exclusive = false, ...props }: ASTStartProcessInvocationProps) {
    super(match, props)
    this.statements = []
    const nameArg = new ASTQuotedExpression(match, name)
    const args = [nameArg]
    if (exclusive) args.push(new ASTQuotedExpression(match, "EXCLUSIVE"))

    if (exclusive) {
      this.statements.push(
        new ASTIfStatement(match, {
          condition: new ASTCoreMethodInvocation(match, {
            methodName: "processIsRunning",
            args: [nameArg]
          }),
          statements: new ASTReturnStatement(match)
        })
      )
    }
    this.statements.push(
      new ASTCoreMethodInvocation(match, {
        methodName: "startProcess",
        args
      })
    )
  }
}

/**
 * Stop a `name`d process (or animation).
 * - `name` (string) is the process name
 */
export type ASTStopProcessInvocationProps = Prettify<{ name: string }>

export class ASTStopProcessInvocation extends ASTCoreMethodInvocation {
  constructor(match: P.AnyMatch, { name }: ASTStopProcessInvocationProps) {
    super(match, {
      methodName: "stopProcess",
      args: [new ASTQuotedExpression(match, name)]
    })
  }
}

////////////////
// ## JSX
////////////////

/** JSXElement -- e.g. `<div a={1}>text</div>`, drawn in javascript as `h("div", { a: 1 }, "text")`.
 * - `tagName` is element tag name, e.g. `"div"`.
 * - `attrs` (optional) is array of JSXAttributes.
 * - `children` is array of child nodes -- JSXElement/JSXEndTag/JSXText/JSXExpression.
 */
export type ASTJSXElementProps = Prettify<{
  tagName: string
  attrs?: ASTJSXAttribute[]
  children: Array<ASTJSXElement | ASTJSXEndTag | ASTJSXText | ASTJSXExpression>
  /**
   * Drawn as a part of its own, which an edit can draw again alone, e.g. an example on a page:
   * javascript's `core.drawPart(this, () => h(...))` (epic `notebook` P4).
   */
  drawnApart?: boolean
  /**
   * The program's action it draws a button for, its method's name as spell says it (`auto_play`):
   * `<action "auto play"/>`, javascript's `core.drawAction(this, "autoPlay", { ... })` -- see spell's `action_button`.
   * - Its `tagName` is the button's, `ui-button`, so its attributes are named as a button's are.
   */
  action?: string
  /**
   * The right-click menu it marks, its items as spell names them (`auto_play`, `-` a divider):
   * `<context-menu>` inside an element, javascript's `core.drawContextMenu(this, ["autoPlay", "-", "undo"])`
   * -- see spell's `context_menu_block`.
   * - An item whose tag gave attributes carries them:  `<action "undo" icon-only />` is
   *   `{ action: "undo", props: { "icon-only": true } }`, javascript's `["undo", { "icon-only": true }]`.
   */
  contextMenu?: ASTContextMenuItem[]
  /**
   * How what waits inside it looks, its `loading="skeleton"`:  javascript's
   * `core.drawLooking("skeleton", () => h(...), ownsState)`.
   * - `said`:  the look's word, or a spinner's words, as written.
   * - `ownsState`:  its tag has a loading state of its own, which a spinner turns on.
   */
  looking?: ASTLooking
  /**
   * An element's rider, `<loading>` or `<failed>` written inside it:  what shows while what's in it waits, or once it
   * failed.  Its parent takes it into its `looking` (`riders`).
   */
  rider?: "waiting" | "failed"
}>

/**
 * How what waits inside an element looks, and what shows meanwhile (`ASTJSXElement.looking`).
 * - `said`:  its `loading="..."`, the look's word or a spinner's words;  `""`, none of its own.
 * - `ownsState`:  its tag has a loading state of its own, which a spinner turns on.
 * - `waiting`, `failed`:  its `<loading>` and `<failed>`, as fragments;  `<failed>`'s reads `the error`, `error`.
 * - `slots`:  its tag has `loading` and `error` slots (Spell UI's panes), which they fill.
 */
export type ASTLooking = {
  said: string
  ownsState: boolean
  waiting?: ASTJSXFragment
  failed?: ASTJSXFragment
  slots?: boolean
}

/**
 * One item of a right-click menu (`ASTJSXElement.contextMenu`):  an action's name as spell names it, `-` a divider;
 * or an action whose tag gave attributes, each a literal (`icon-only`, `title="Restart"`, `icon="refresh"`);
 * or every item of the menu of that name, drawn or a template's, `{ menu: "game menu" }`, as written
 * (`<context-menu "game menu">`, epic `language` T156).
 */
export type ASTContextMenuItem = string | { action: string; props: Record<string, string | boolean> } | { menu: string }

export class ASTJSXElement extends ASTExpression {
  declare tagName: string
  declare attrs: ASTJSXAttribute[] | undefined
  declare children: Array<ASTJSXElement | ASTJSXEndTag | ASTJSXText | ASTJSXExpression>
  declare drawnApart: boolean | undefined
  declare action: string | undefined
  declare contextMenu: ASTContextMenuItem[] | undefined
  declare looking: ASTLooking | undefined
  declare rider: "waiting" | "failed" | undefined
  constructor(match: P.AnyMatch, props: ASTJSXElementProps) {
    super(match, props)
    this.assertType("tagName", "string")
    this.assertArrayType("attrs", ASTJSXAttribute, OPTIONAL)
    this.assertArrayType("children", [ASTJSXElement, ASTJSXEndTag, ASTJSXText, ASTJSXExpression])
  }
  /**
   * Why `tag` can't be an element's -- `undefined` if it can.
   * - An element's tag is a name, with dashes for a custom element (`div`, `ui-form`), no dots.
   * - A dotted tag, `UI.Form`, is a compile error:  Solid's `h()` would draw it as a `<UI>` with class `Form`.
   *   The React kits spell programs once named that way are gone (epic `output-targets` P11).
   */
  static tagError(tag: string): string | undefined {
    if (/^[a-zA-Z][\w-]*$/.test(tag)) return undefined
    return `<${tag}> isn't an element:  write Spell UI's own tag, e.g. <ui-form>`
  }

  /**
   * Its children as the drawing takes them, in order -- memoized:
   * - text as text (`"BBB"`), an element as is
   * - `{expression}` as a live value when it can change (`ASTJSXLiveValue`), as is when it can't
   * - nothing for its closing tag, or an empty `{}`
   */
  /*@memoize*/
  get childValues(): ASTExpression[] {
    return this.derived("childValues", () => {
      return (this.children ?? [])
        .map((child) => {
          if (child instanceof ASTJSXExpression) return liveValueOf(child.output, "a child")
          return child instanceof ASTJSXElement ? child : child?.output
        })
        .filter((child): child is ASTExpression => !!child)
    })
  }
}

/** JSXFragment -- several elements side by side, with no element around them:  `<><a/><b/></>`.
 * - Drawn in javascript as a list of them, `[h("a"), h("b")]`, as Solid's `h()` takes a fragment;
 *   TypeScript writes `<>...</>` as is.
 * - Also elements written one after another, `return <a/>` then `<b/>` on the next line:  an implicit fragment.
 * - An element with no tag and no attributes, so whatever takes an element takes it:  `tagName` is `""`.
 * - `children` is array of child nodes -- JSXElement/JSXEndTag/JSXText/JSXExpression.
 */
export type ASTJSXFragmentProps = Prettify<Omit<ASTJSXElementProps, "tagName" | "attrs">>

export class ASTJSXFragment extends ASTJSXElement {
  constructor(match: P.AnyMatch, props: ASTJSXFragmentProps) {
    super(match, { tagName: "", ...props })
  }
}

/** JSXAttribute -- e.g. `a={1}` or bare `d` (boolean shorthand).
 * - `name` is attribute name.
 * - `value` (optional) is attribute value Expression -- missing means boolean-shorthand attr, e.g. bare `d`.
 * - `error` (optional) is parse error associated with this attribute.
 */
export type ASTJSXAttributeProps = Prettify<{ name: string; value?: ASTExpression; error?: ASTParseError }>

export class ASTJSXAttribute extends ASTExpression {
  declare name: string
  declare value: ASTExpression | undefined
  declare error: ASTParseError | undefined
  constructor(match: P.AnyMatch, props: ASTJSXAttributeProps) {
    super(match, props)
    this.assertType("name", "string")
    this.assertType("value", ASTExpression, OPTIONAL)
    this.assertType("error", ASTParseError, OPTIONAL)
  }
  /**
   * Its value as the drawing takes it -- memoized:
   * - a handler (`onClick={...}`) as is:  it's a function already, never a live value
   * - a value that can change as a live value (`ASTJSXLiveValue`);  one that can't as is
   * - no value:  `true`, as JSX reads a bare attribute (`hidden`) -- or nothing, when it didn't parse (`error`)
   */
  /*@memoize*/
  get propValue(): ASTExpression {
    return this.derived("propValue", () => {
      const value: ASTExpression =
        this.value || (this.error ? new ASTNothingLiteral(this.match) : new ASTBooleanLiteral(this.match, true))
      if (value instanceof ASTMethodDefinition || this.name.startsWith("on")) return value
      return liveValueOf(value)
    })
  }
}

/** JSXEndTag -- a closing tag, e.g. `</div>`.  Parsed only to be discarded.
 * - `tagName` is closed tag's name.
 */
export type ASTJSXEndTagProps = Prettify<{ tagName: string }>

export class ASTJSXEndTag extends ASTExpression {
  declare tagName: string
  constructor(match: P.AnyMatch, props: ASTJSXEndTagProps) {
    super(match, props)
    this.assertType("tagName", "string")
  }
  /** Nothing:  a closing tag draws nothing, so `ASTJSXElement.childValues` leaves it out. */
  get output(): undefined {
    return undefined
  }
}

/** JSXText -- plain text content between tags.
 * - `value` is text content, trimmed:  plain, NOT quoted -- its `output` is a text value a writer quotes.
 * - `raw` (optional) is original unnormalized input string.
 */
export type ASTJSXTextProps = Prettify<{ value: string; raw?: string }>

export class ASTJSXText extends ASTExpression {
  declare value: string
  declare raw: string | undefined
  constructor(match: P.AnyMatch, props: ASTJSXTextProps) {
    super(match, props)
    this.assertType("value", "string")
    this.assertType("raw", "string", OPTIONAL)
  }
  /** Wraps `value` as a plain `ASTStringLiteral` -- memoized, but trivial enough it barely matters. */
  /*@memoize*/
  get output(): ASTStringLiteral {
    return this.derived("output", () => {
      return new ASTStringLiteral(this.match, { value: this.value, quote: '"' })
    })
  }
}

/** JSXExpression -- e.g. `{someExpression}` inside JSX children.
 * - `expression` (optional) is contained Expression -- missing paired with `error` for a broken `{}`.
 * - `error` (optional) is parse error associated with this expression.
 */
export type ASTJSXExpressionProps = Prettify<{ expression?: ASTExpression; error?: ASTParseError }>

export class ASTJSXExpression extends ASTExpression {
  declare expression: ASTExpression | undefined
  declare error: ASTParseError | undefined
  constructor(match: P.AnyMatch, props: ASTJSXExpressionProps) {
    super(match, props)
    this.assertType("expression", ASTExpression, OPTIONAL)
    this.assertType("error", ASTParseError, OPTIONAL)
  }
  /**
   * `expression` as is -- or, with an `error`, an `ASTExpressionWithComment`, so the error shows in compiled output.
   * - It wraps `expression`, or an `ASTMissingExpression` placeholder when that's missing too.
   */
  /*@memoize*/
  get output(): ASTExpression | ASTExpressionWithComment | undefined {
    return this.derived("output", () => {
      if (this.error) {
        const expression = this.expression || new ASTMissingExpression(this.match)
        return new ASTExpressionWithComment(this.match, {
          expression,
          comment: this.error
        })
      }
      return this.expression
    })
  }
}

/** JSXLiveValue -- a JSX prop or child that can change, written as a function:  `() => this.shortSuit`.
 * - The drawing (Solid, through its `h()`) calls it to read the value,
 *   and again when what it read changes, updating only its own node.
 * - A literal (`"suit"`, `1`) never changes, so it stays a plain value:  see `liveValueOf()`.
 * - `expression` is the value's expression.
 */
export type ASTJSXLiveValueProps = Prettify<{
  expression: ASTExpression
  /** Is it what an element holds, `{its names}`, not an attribute's value?  A list in braces shows its items there. */
  isChild?: boolean
}>

export class ASTJSXLiveValue extends ASTExpression {
  declare expression: ASTExpression
  declare isChild: boolean | undefined
  constructor(match: P.AnyMatch, props: ASTJSXLiveValueProps) {
    super(match, props)
    this.assertType("expression", ASTExpression)
  }
}

/**
 * `expression` as a JSX prop or child's value:
 * wrapped in an `ASTJSXLiveValue` when it can change, as is when it can't (a literal, an element, an inline function).
 * - `undefined` stays `undefined`:  a broken `{}` with no expression.
 * - `place`:  `"a child"` for what an element holds.
 */
function liveValueOf<T extends ASTExpression | undefined>(expression: T, place?: "a child"): T | ASTJSXLiveValue {
  if (!expression || isFixedJSXValue(expression)) return expression
  return new ASTJSXLiveValue(expression.match, { expression, ...(place && { isChild: true }) })
}

/** Can't JSX value `expression` change?  A literal (not a list, which holds expressions), an element, a function. */
function isFixedJSXValue(expression: ASTExpression): boolean {
  if (expression instanceof ASTArrayLiteral) return false
  if (expression instanceof ASTExpressionWithComment) return isFixedJSXValue(expression.expression)
  return (
    expression instanceof ASTLiteral || expression instanceof ASTMethodDefinition || expression instanceof ASTJSXElement
  )
}

/** `core`'s calls that always wait, by name:  where the pass starts (`WriterProject.findWaiting()`). */
export const CORE_CALLS_THAT_WAIT = new Set([
  "pauseFor",
  "alert",
  "warn",
  "confirm",
  "prompt",
  "choose",
  "chooseColor",
  "recordFromMicrophone",
  "savedThings",
  "savedThingsSortedBy",
  "savedThingsMatching",
  "collectionsIn",
  "savedCount",
  "savedThingAt",
  "savedThingWithId",
  "savedThingsWithIds",
  "savedThingOrMissing",
  "inOneGo",
  "callPlace"
])

/** `core`'s loops, which call their function for each item right there. */
export const CORE_LOOPS = new Set(["map", "forEach", "forEachSequential"])

/** `core`'s calls that run functions together, right there:  `at the same time:`. */
export const CORE_TOGETHER = new Set(["together", "eachTogether"])

/**
 * Does AST `node` wait by itself, not counting a nested `ASTMethodDefinition`:
 * an `ASTAwaitExpression`, or a call in `CORE_CALLS_THAT_WAIT`?
 * - A loop's function runs right here, so it's looked in.
 * - Walks every AST node found in `node`'s own fields, and in arrays of them.  Skips `match`, which isn't AST.
 */
function containsAwait(node: unknown): boolean {
  if (node instanceof ASTAwaitExpression) return true
  if (!(node instanceof ASTNode) || node instanceof ASTMethodDefinition) return false
  if (node instanceof ASTScopedMethodInvocation && node.thing instanceof ASTCoreExpression) {
    if (CORE_CALLS_THAT_WAIT.has(node.methodName)) return true
    if (CORE_LOOPS.has(node.methodName)) {
      const callback = node.args.args?.[1]
      if (callback instanceof ASTMethodDefinition && callback.waitsItself) return true
    }
    if (CORE_TOGETHER.has(node.methodName)) {
      if (node.args.args?.some((run) => run instanceof ASTMethodDefinition && run.waitsItself)) return true
    }
  }
  return Object.entries(node).some(([key, value]) => {
    if (key === "match") return false
    if (Array.isArray(value)) return value.some(containsAwait)
    return containsAwait(value)
  })
}
