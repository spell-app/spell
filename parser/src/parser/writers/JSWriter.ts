import { P } from "spell/parser/parser"
// Import directly to avoid circular import
import { ProgramWriter } from "./ProgramWriter"
import * as jsText from "./jsText"
import {
  CORE_IMPORT,
  EVENTS,
  IMPORTED_HELPERS,
  LOOSE_CORE_CALL,
  PROJECT_IMPORT,
  TEMPLATE_TAGS,
  attributeName,
  isCoreCall,
  isTight,
  loopBody,
  placeReadOf,
  PRESS_ATTRIBUTES,
  topLevelOf,
  unwrapped,
  withElementName,
  withUsedCoreClasses
} from "./jsShapes"
import { Naming } from "./Naming"
import { loopsOverAList } from "./WriterProject"

/** The parameter a getter that's a read of a place takes, how it's read:  see `JSWriter.waitedGetter()`. */
const HOW = "how"

/** In a class whose drawing reads what waits with no spot for a "…":  see `core`'s `drawInBoundary()`. */
export const DRAWS_WAITING = "static drawsWaiting = true"

/****************
 * ### `JSWriter`
 * Writes a spell tree as JavaScript:  the `js/solid` target's writer, what `ASTNode.compile()` calls.
 * - It's also the base of `TSWriter`, which writes TypeScript on the same runtime.
 * - ONE method per kind of node, named for its class -- see `P.Writer`.
 *   Write children with `this.write()`.
 * - Writes what a person writing javascript would, where spell's tree says enough (epic `output-targets`, P19):
 *   - every member's name as javascript writes it, `card.turnFaceUp()`, `deck.isSetUp` -- see `nameOf()`
 *   - a spell `List`'s own methods, `stock.lastItem`, `deck.filter(...)`;  a loop that waits as `for...of`
 *   - `===` where both sides are known and alike, `=== undefined` for nothing, a yes / no tested bare
 *   - `@spell/core`'s `on()`, `trigger()`, `positionOf()` imported by name;  text built with `+` as template text
 *   - each element drawn with Solid's own `h()` (P20):  `h("span", { class: "suit" }, () => this.shortSuit)`
 *   - Plain javascript only:  it runs as is, no build step -- so no JSX, decorators or types, which are TypeScript's
 *   - Those need to know what a value is:
 *     `kindOf()`, from what the whole project says (`forProject()`, a `WriterProject`).
 *     It's `P.ProgramWriter`'s, shared with the TypeScript and Python writers,
 *     so each says the same things the same way.
 * - Tidy, as a person writes it, and as the TypeScript writer writes it too (P22):
 *   - `const` unless it's set again
 *   - parentheses only where javascript needs them, or a reader would want them -- see `operand()`
 *   - braces only around more than one statement, e.g. `if (this.isEmpty) return 0`
 *   - an inline function as an arrow, its body an expression when it only returns one, no unused parameters
 *   - double quotes
 *   - one class body per type:  members written anywhere in the project go inside their class
 * - `JSWriter.instance` is the one `ASTNode.compile()` uses:  it knows no project.
 ****************/
/** Core's method for each kind of `P.ASTTypeDescription`. */
/** The static saying where a type is saved. */
const SAVED_IN = "savedIn"
/** A view class's static naming its element's tag:  `static elementTag = core.defineElement(this, "Solitaire")`. */
const ELEMENT_TAG = "elementTag"

/** A `where`'s `core` helper, and its twin that asks each item in turn when its condition waits. */
const WAITING_TWINS: Record<string, string> = {
  filter: "filterInTurn",
  itemWhere: "itemWhereInTurn",
  sortedBy: "sortedByInTurn"
}

/** A line's description comment, `-- ...`:  written as a plain `//` (`ASTLineComment()`). */
const DESCRIPTION_SYMBOL = "--"

const DESCRIBERS = {
  action: "describeAction",
  event: "describeEvent",
  menu: "describeMenu",
  after: "addAfterHook",
  hook: "addActionHook",
  timer: "addTimer"
} as const

export class JSWriter extends ProgramWriter {
  /** The writer `ASTNode.compile()` uses:  it knows no project -- see `forProject()`. */
  static readonly instance = new JSWriter()

  /** How we write each kind of name, e.g. a type in PascalCase -- see `Naming`. */
  naming = new Naming(Naming.JAVASCRIPT, Naming.JAVASCRIPT_CLASHES)

  /** `@spell/core`'s helpers the code calls by name, e.g. `on`, `trigger`, `positionOf`:  imported by `module()`. */
  protected coreImports = new Set<string>()
  /** The nodes written as statements, not values:  `core.map()` there is a `forEach()`. */
  protected statements = new WeakSet<P.ASTNode>()
  /** While writing a loop's body:  a bare `return` in it is `continue` -- see `loop()`. */
  protected returnContinues = false
  /**
   * While writing the body of a function written as STEPS (`core.steps()`, epic `solid-2-final` P27):
   * each wait is `(yield x)`, not `await x` -- see `waited()`.
   */
  protected inSteps = false
  /**
   * While writing a getter that waits (`waitedGetter()`):  its own waits are steps (`core.waitedSteps()`), but a
   * function inside it that waits is plain `async`, never an action's `core.steps()`, which would hold the page.
   */
  protected inWaitedValue = false
  /** While writing a person's press, `core.pressed(...)`:  its own function, if it waits, is steps too. */
  protected inPressed = false
  /**
   * The finished module (`writeModule()`), its `@spell/core` import naming only the spell classes it uses
   * (`withUsedCoreClasses()`):  last, so what a writer adds at the end still counts.
   */
  module(code: string): string {
    return withUsedCoreClasses(this.writeModule(code))
  }

  /**
   * The finished module, before `module()` leaves out the spell classes it doesn't use:
   * - `@spell/core`'s helpers the code calls by name, added to its import (see `coreImportNames()`)
   * - what it imports from another project, by our names, e.g. `playFromTheStockPile`:
   *   that project exports them so
   * - a class keeps its name, e.g. `StockPile`
   */
  protected writeModule(code: string): string {
    const names = this.coreImportNames(code)
    if (names.length) {
      const replaced = code.replace(CORE_IMPORT, (_line, imported: string) => {
        return `import { ${[...imported.split(/,\s*/), ...names].join(", ")} } from "@spell/core"`
      })
      code = replaced !== code ? replaced : `import { ${names.join(", ")} } from "@spell/core"\n${code}`
    }
    return code.replace(PROJECT_IMPORT, (_line, imported: string, from: string) => {
      const renamed = imported.split(/,\s*/).map((name) => {
        const [there, here = there] = name.split(/\s+as\s+/) as [string, string?]
        const isClass = /^\p{Lu}/u.test(there)
        const [thereName, hereName] = isClass ? [there, here] : [this.nameOf(there), this.nameOf(here)]
        return thereName === hereName ? thereName : `${thereName} as ${hereName}`
      })
      return `import { ${renamed.join(", ")} } from "${from}"`
    })
  }

  /** What `module()` adds to `code`'s `@spell/core` import:  the helpers it calls by name, e.g. `trigger`. */
  coreImportNames(code: string): string[] {
    // `h` first, beside the classes:  what draws, then the helpers
    return [...this.coreImports].sort((a, b) => Number(b === "h") - Number(a === "h"))
  }

  ////////////////
  // ## Names
  ////////////////

  /**
   * Member `property`'s name, by our name (`nameOf()`) -- spell's as is when it isn't a legal identifier,
   * for whoever writes it to quote:  `["$type"]`;  a key read as written too (`asWritten`):  `meta.run_by`.
   */
  propertyName(property: P.ASTPropertyLiteral): string {
    return property.isLegalIdentifier && !property.asWritten ? this.nameOf(property.value) : property.value
  }

  /** Between each source file's code in a project's module:  a comment line -- see `ProgramWriter.fileSeparator`. */
  static FILE_SEPARATOR = "\n// -----------\n"
  readonly fileSeparator = JSWriter.FILE_SEPARATOR

  /** One `import { a, b } from "module"` line per module, then a blank line -- see `ProgramWriter.importsHeader()`. */
  importsHeader(imports: P.ModuleImport[]): string {
    const lines = imports
      .filter(({ names }) => names.length)
      .map(({ module, names }) => `import { ${names.join(", ")} } from "${module}"`)
    return `${lines.join("\n")}\n\n`
  }

  /** Text in our quotes:  `"name"`. */
  quoted(text: string): string {
    return jsText.inQuotes(text, '"')
  }

  ////////////////
  // ## Lists
  ////////////////

  /** `items` written and joined by `delimiter`;  a missing item writes as `""`;  no items:  `""`. */
  list(items: Array<P.ASTNode | null | undefined> | undefined, delimiter = jsText.SPACED_COMMA): string {
    if (!items || !items.length) return ""
    // an item that's a wait needs no parentheses of its own:  `core.answered(yield card.play())`
    return items.map((item) => (item ? jsText.withoutWaitParens(String(this.write(item))) : "")).join(delimiter)
  }

  /**
   * `(args)`, comma-delimited;  `wrap`:  one per line, default once there are more than 3.
   * - When wrapped and the args themselves span lines, indents the whole list one more `INDENT`
   *   (a wrapped object literal arg).
   */
  args(args: Array<P.ASTNode | null | undefined> | undefined, wrap = (args?.length ?? 0) > 3): string {
    if (!args || args.length === 0) return jsText.EMPTY_PARENS
    let children = this.list(args, wrap ? jsText.INDENTED_COMMA : jsText.SPACED_COMMA)
    if (wrap && children.includes(jsText.NEWLINE)) children = `${jsText.INDENT}${children}`
    return jsText.InParens({ wrap, children })
  }

  /** `[items]`, comma-delimited;  `wrap`:  one per line (no auto-wrap, unlike `args()`). */
  array(items: Array<P.ASTNode | null | undefined> | undefined, wrap = false): string {
    if (!items || items.length === 0) return jsText.EMPTY_ARRAY
    const delimiter = wrap ? jsText.INDENTED_COMMA : jsText.SPACED_COMMA
    return jsText.InSquareBrackets({ wrap, children: this.list(items, delimiter) })
  }

  ////////////////
  // ## Literals
  ////////////////

  ASTBlankLine(node: P.ASTBlankLine): string {
    return "" // "\n"
  }

  ASTExpressionWithComment(node: P.ASTExpressionWithComment): string {
    if (this.leavesOut(node.comment)) return String(this.write(node.expression))
    return `${this.write(node.expression)} ${this.write(node.comment)}`
  }

  /** The literal's own value, as is:  NOTE: not always a string (`ASTNumericLiteral`, `ASTRegExpLiteral`). */
  ASTLiteral(node: P.ASTLiteral): string {
    return node.value as string
  }

  /**
   * A text value in its `quote` (its `raw` spelling, if the spell source gave one), else a fragment, as is.
   * - In double quotes, unless it's single-quoted with a `"` in it.
   */
  ASTStringLiteral(node: P.ASTStringLiteral): string {
    if (!node.quote) return node.value
    return doubleQuoted(
      node.raw === undefined ? jsText.inQuotes(node.value, node.quote) : jsText.lineBreaksEscaped(node.raw)
    )
  }

  /**
   * A type's name as text, e.g. `"Pile"` in `new List({ instanceType: "Pile" })`.
   * - One of the project's own types:  as we write a type's name (`typeNameOf()`).
   * - Any other:  as written, e.g. `"List"`.
   * - So a language writing types in its own case, e.g. `pile`, says the same name in its class and its text.
   */
  ASTTypeNameLiteral(node: P.ASTTypeNameLiteral): string {
    return this.project.isClass(node.value) ? this.quoted(this.typeNameOf(node.value)) : this.ASTStringLiteral(node)
  }

  /** `` `images/${this.rank}-of-${this.suit}.png` ``:  its text as written, with a backtick and `${` escaped. */
  ASTTemplateString(node: P.ASTTemplateString): string {
    const body = node.parts
      .map((part) =>
        typeof part === "string" ? part.replace(/`/g, "\\`").replace(/\$\{/g, "\\${") : `\${${this.write(part)}}`
      )
      .join("")
    return `\`${body}\``
  }

  /**
   * `` css`.red { color: crimson }` ``:  its template, handed to its tag.
   * - A tag of `@spell/core`'s, e.g. `css`, is imported by name.
   */
  ASTTaggedTemplate(node: P.ASTTaggedTemplate): string {
    if (TEMPLATE_TAGS.has(node.tag)) this.coreImports.add(node.tag)
    return `${node.tag}${this.ASTTemplateString(node)}`
  }

  ASTBooleanLiteral(node: P.ASTBooleanLiteral): string {
    return node.value ? "true" : "false"
  }

  ASTMissingExpression(node: P.ASTMissingExpression): string {
    return "null"
  }

  ASTNothingLiteral(node: P.ASTNothingLiteral): string {
    return "undefined"
  }

  ASTSelfLiteral(node: P.ASTSelfLiteral): string {
    return "this"
  }

  ASTArrayLiteral(node: P.ASTArrayLiteral): string {
    return this.array(node.items, node.wrap)
  }

  ASTEnumeration(node: P.ASTEnumeration): string {
    return this.array(node.enumeration)
  }

  ////////////////
  // ## Quoting / templating expressions
  ////////////////

  /** A quoted word, e.g. an enumeration's value:  `"clubs"`. */
  ASTQuotedExpression(node: P.ASTQuotedExpression): string {
    return doubleQuoted(jsText.InSingleQuotes({ children: String(this.write(node.expression)) }))
  }

  ASTBackTickExpression(node: P.ASTBackTickExpression): string {
    return jsText.InBackTicks({ children: String(this.write(node.expression)) })
  }

  ASTBacktickSubstitution(node: P.ASTBacktickSubstitution): string {
    return "${" + this.write(node.expression) + "}"
  }

  ASTTripleBackTickExpression(node: P.ASTTripleBackTickExpression): string {
    return jsText.InTripleBackTicks({ children: String(this.write(node.expression)) })
  }

  ////////////////
  // ## Properties & variables
  ////////////////

  /** A property's name (`propertyName()`), bare when a legal identifier, else spell's, quoted. */
  ASTPropertyLiteral(node: P.ASTPropertyLiteral): string {
    const name = this.propertyName(node)
    return node.isLegalIdentifier ? name : this.quoted(name)
  }

  /**
   * `object.property` when a legal identifier, else `object["property"]`, by our name:  `card.isFaceUp`.
   * - `?.` off what may be nothing (see `mayBeNothing()`), never when it's being set -- see `memberDot()`.
   */
  ASTPropertyExpression(node: P.ASTPropertyExpression): string {
    const object = this.memberObject(node.object)
    const dot = this.memberDot(node)
    const name = this.propertyName(node.property)
    if (this.project.awaited.has(node) && !this.isSetTarget(node)) return this.answerOf(node, object, name)
    if (node.property.isLegalIdentifier) return `${object}${dot}${name}`
    return `${object}${dot === "." ? "" : dot}[${this.quoted(name)}]`
  }

  /** `object`'s member `name`, which waits, read in a function that waits. */
  protected answerOf(_node: P.ASTPropertyExpression, object: string, name: string): string {
    return this.waited(`core.answerOf(${object}, ${this.quoted(name)})`)
  }

  /** What `node`'s property is read off with:  `?.` off what may be nothing, never when it's being set. */
  memberDot(node: P.ASTPropertyExpression): string {
    return !this.isSetting(node) && this.mayBeNothing(node.object) ? "?." : "."
  }

  /** `name` alone, by our name (`allPiles`), or `name = default` when it has a default value. */
  ASTVariableExpression(node: P.ASTVariableExpression): string {
    const name = this.variableName(node)
    if (node.default) return `${name} = ${this.bare(node.default)}`
    return name
  }

  /** `node`'s name, as we write a variable's (`nameOf()`):  `start_pile` => `startPile`;  `core` as is. */
  variableName(node: P.ASTVariableExpression): string {
    return node.type === "global" ? node.name : this.nameOf(node.name, "variable")
  }

  /** `await x`:  what the program said to wait for.  Anything else that waits, its call says:  see `writesAwait()`. */
  ASTAwaitExpression(node: P.ASTAwaitExpression): string {
    return this.inSteps ? this.waited(this.bare(node.expression)) : `await ${this.tight(node.expression)}`
  }

  /**
   * `text`, something to wait for, waited for:  `await text`;  in a function written as steps, `(yield text)`.
   * - `yield` binds more loosely than anything, so it's in parentheses wherever it's a value;
   *   a line that's only a wait drops them (`jsText.withoutWaitParens()`).
   */
  protected waited(text: string): string {
    return this.inSteps ? `(yield ${text})` : `await ${text}`
  }

  /** Is `method`, a function that waits, written as steps (`core.steps()`)?  Every one but a getter's value. */
  protected writesAsSteps(method: P.ASTMethodDefinition): boolean {
    return method.isAsync && !this.project.waitedGetters.has(method)
  }

  /** What `write()` gives, written inside a function that's steps or not, as `asSteps` says. */
  protected inFunction<T>(asSteps: boolean, write: () => T): T {
    const outer = this.inSteps
    this.inSteps = asSteps
    try {
      return write()
    } finally {
      this.inSteps = outer
    }
  }

  /**
   * A function's steps, as its body:  `{ return core.steps(this, function* name() {...}) }`.
   * - `name`:  the generator's, so a stack trace still says it;  `""` for none.
   * - Its `this` is the function's, handed in.
   */
  protected stepsBlock(method: P.ASTMethodDefinition, name: string): string {
    const body = this.inFunction(true, () => String(this.write(method.body)))
    return jsText.Block({ wrap: true, children: `return ${this.stepsOf(name, body)}` })
  }

  /** `core.steps(this, function* name() body)`:  `body` the generator's, written already. */
  protected stepsOf(name: string, body: string): string {
    return `core.steps(this, function* ${name ? `${name}` : ""}${this.stepsParams()} ${body})`
  }

  /** What a method written as steps says it gives back:  nothing in javascript;  a typed target's type. */
  protected stepsReturnType(_method: P.ASTMethodDefinition, _thisType?: string): string {
    return ""
  }

  /** The steps' generator's parameters:  none in javascript;  a typed target types its `this`. */
  protected stepsParams(): string {
    return "()"
  }

  /**
   * Is `node`, a call, written `await`?
   * - As the project's pass says (`P.WriterProject.findWaiting()`).
   * - With no project, e.g. this writer alone on one node:  when it's `core`'s, which always waits.
   */
  protected writesAwait(node: P.ASTNode): boolean {
    if (this.project.hasFoundWaiting) return this.project.awaited.has(node)
    return isCoreCall(node) && P.CORE_CALLS_THAT_WAIT.has((node as P.ASTMethodInvocation).methodName)
  }

  /** May a function of `name` wait?  Not one that must answer at once:  a drawing, `create()`, a `to test`. */
  protected canWait(name: string | undefined, _isGetter: boolean): boolean {
    return !P.DRAWING_NAME.test(name ?? "") && !/^(?:create$|test_)/.test(name ?? "")
  }

  /** On Solid:  see `P.ProgramWriter`'s. */
  protected readsThroughSolid = true

  /** As `ProgramWriter`'s;  a `send` waits only if a handler of its event does (epic `language`, J4). */
  protected coreCallWaits(call: P.ASTScopedMethodInvocation): boolean {
    return call.methodName === "send" ? this.sendWaits(call) : super.coreCallWaits(call)
  }

  ////////////////
  // ## Comments
  ////////////////

  /**
   * Prefixes `commentSymbol` with `//` unless it already IS exactly `//`.
   * - A description's `--` is `//` alone:  `a card -- ...` writes `// ...`, not `//-- ...` (epic `language` P55).
   */
  ASTLineComment(node: P.ASTLineComment): string {
    const { initialWhitespace = " ", value } = node
    let { commentSymbol = "" } = node
    if (commentSymbol === DESCRIPTION_SYMBOL) commentSymbol = "//"
    else if (commentSymbol !== "//") commentSymbol = `//${commentSymbol}`
    return `${commentSymbol}${initialWhitespace}${value}`
  }

  ASTBlockComment(node: P.ASTBlockComment): string {
    return `/* ${node.value} */`
  }

  /** `/** text *\/` for one line;  one ` * ` line each for several. */
  ASTDocComment(node: P.ASTDocComment): string {
    const lines = node.lines.map((line) => line.replace(/\*\//g, "*\\/"))
    if (lines.length === 1) return `/** ${lines[0]} */`
    return ["/**", ...lines.map((line) => ` * ${line}`), " */"].join("\n")
  }

  /** `/*! first line`, then the rest, the last ending ` *\/`. */
  ASTPreservedComment(node: P.ASTPreservedComment): string {
    const lines = node.lines.map((line) => line.replace(/\*\//g, "*\\/"))
    return `/*! ${lines.join("\n")} */`
  }

  ASTBannerComment(node: P.ASTBannerComment): string {
    const heading = `// ## ${node.value}`
    const rule = "/".repeat(heading.length)
    return [rule, heading, rule].join("\n")
  }

  ASTParserAnnotation(node: P.ASTParserAnnotation): string {
    return `/* ${node.annotation} ${node.value} */`
  }

  ////////////////
  // ## Operators & expressions
  ////////////////

  /** `(expression)` -- but text built with `+`, written as template text, needs none:  see `templateText()`. */
  ASTParenthesizedExpression(node: P.ASTParenthesizedExpression): string {
    const inner = node.expression
    const template = inner instanceof P.ASTInfixExpression && inner.operator === "plus" && this.templateText(inner)
    return template || jsText.InParens({ children: String(this.write(inner)) })
  }

  /**
   * `!x`, or `!(a && b)` when what it negates is an operator.
   * - `is not defined`:  `x === undefined`.
   * - `is not empty` on text:  `!!x`, not `!(!x)`.
   */
  ASTNotExpression(node: P.ASTNotExpression): string {
    const inner = unwrapped(node.expression)
    if (isCoreCall(inner) && (inner as P.ASTScopedMethodInvocation).methodName === "isDefined") {
      const [value] = (inner as P.ASTScopedMethodInvocation).args.args ?? []
      if (value) return `${this.tight(value)} === undefined`
    }
    const text = this.nonEmptyText(node)
    if (text) return `!!${this.tight(text)}`
    return `!${this.tight(node.expression)}`
  }

  /**
   * `lhs op rhs`, `op` the javascript for its `operator`'s meaning -- see `OPERATORS`.
   * - `+` building text as template text:  `` `${this.rank}-of-${this.suit}` `` -- see `templateText()`.
   * - `is` / `is not` as a person writes it:  see `comparison()`.
   */
  ASTInfixExpression(node: P.ASTInfixExpression): string {
    const template = node.operator === "plus" && this.templateText(node)
    if (template) return template
    const comparison = this.comparison(node)
    if (comparison) return comparison
    const operator = JSWriter.OPERATORS[node.operator]
    if (node.operator === "and") this.noteChecked(node.lhs, node.rhs)
    return `${this.operand(node.lhs, node.operator, "lhs")} ${operator} ${this.operand(node.rhs, node.operator, "rhs")}`
  }

  /**
   * `node`, a chain of `+` with text in it, as template text:
   * `"Score: " + this.score` => `` `Score: ${this.score}` ``.
   * - `undefined` when it isn't:  no text in the chain,
   *   or text only after two values (`a + b + "!"` adds `a` and `b` first), or text with escapes in it.
   */
  templateText(node: P.ASTInfixExpression): string | undefined {
    const parts: P.ASTExpression[] = []
    let rest: P.ASTExpression = node
    // `+` is left-associative:  only the LEFT side is the same chain
    while (rest instanceof P.ASTInfixExpression && rest.operator === "plus") {
      parts.unshift(rest.rhs)
      rest = unwrapped(rest.lhs)
    }
    parts.unshift(rest)
    const firstText = parts.findIndex((part) => this.textOf(part) !== undefined)
    if (firstText < 0 || firstText > 1) return undefined
    const body = parts.map((part) => this.textOf(part) ?? `\${${this.bare(part)}}`)
    if (body.some((text) => text === JSWriter.ESCAPED)) return undefined
    return `\`${body.join("")}\``
  }

  /**
   * Spell's `is` / `is not` as a person writes it in javascript -- `undefined` to write it by `OPERATORS`:
   * - a choice compared to yes or no:  bare, `pile.droppable`, `!pile.droppable` (Q39)
   * - else `===` / `!==`, by `OPERATORS`:  spell knows what each side is, so `is` means the same thing exactly
   *   (Owen, 2026-10-23, epic `spanish` P28:  "I think we can move to `===` for is now that we have types");
   *   it was a forgiving `==` where the two sides' kinds weren't known alike, `"2"` was `2`
   *   - one that can be nothing (`yes, no or nothing`) compared to no:  `=== false` / `!== false`, as nothing isn't no
   * - nothing is `undefined`:  `=== undefined` / `!== undefined`
   */
  comparison(node: P.ASTInfixExpression): string | undefined {
    const { operator, lhs, rhs } = node
    if (operator !== "equals" && operator !== "not equals") return undefined
    const isNot = operator === "not equals"
    const [value, boolean] = unwrapped(rhs) instanceof P.ASTBooleanLiteral ? [lhs, rhs] : [rhs, lhs]
    const yesOrNo = unwrapped(boolean)
    if (yesOrNo instanceof P.ASTBooleanLiteral && this.kindOf(value) === "choice") {
      if (!yesOrNo.value && this.canBeNothing(value)) return `${this.tight(value)} ${isNot ? "!==" : "==="} false`
      return yesOrNo.value !== isNot ? this.bare(value) : `!${this.tight(value)}`
    }
    return undefined
  }

  /**
   * `operand` of an `operator`, in parentheses only where javascript needs them, or where a reader would want them:
   * `&&` inside `||`, a comparison in a comparison.
   */
  operand(operand: P.ASTExpression, operator: P.ASTOperator, side: "lhs" | "rhs"): string {
    const inner = unwrapped(operand)
    if (inner instanceof P.ASTTernaryExpression) return `(${this.write(inner)})`
    // `!x`, `await x` and `new X()` bind tighter than any operator
    const isUnary =
      inner instanceof P.ASTNotExpression ||
      inner instanceof P.ASTAwaitExpression ||
      inner instanceof P.ASTNewInstanceExpression
    if (isUnary) return String(this.write(inner))
    // a helper written as a comparison (`x instanceof Tableau`) binds tighter than `&&` / `||`
    if (isCoreCall(inner) && PRECEDENCE[operator] <= PRECEDENCE.and) return String(this.write(inner))
    if (!(inner instanceof P.ASTInfixExpression)) return this.tight(inner)
    const mine = PRECEDENCE[inner.operator]
    const theirs = PRECEDENCE[operator]
    const isLogical = (level: number) => level <= PRECEDENCE.and
    const needsParens =
      mine < theirs ||
      (mine === theirs && side === "rhs") ||
      (mine === theirs && mine >= PRECEDENCE.equals && mine <= PRECEDENCE["less than"]) ||
      (isLogical(mine) && isLogical(theirs) && mine !== theirs)
    return needsParens ? `(${this.write(inner)})` : String(this.write(inner))
  }

  /** The text `node` says isn't empty (`!core.isEmpty(text)`), else `undefined`. */
  nonEmptyText(node: P.ASTExpression): P.ASTExpression | undefined {
    const not = unwrapped(node)
    if (!(not instanceof P.ASTNotExpression)) return undefined
    const inner = unwrapped(not.expression)
    if (!isCoreCall(inner) || (inner as P.ASTScopedMethodInvocation).methodName !== "isEmpty") return undefined
    const [value] = (inner as P.ASTScopedMethodInvocation).args.args ?? []
    return value && this.kindOf(value) === "text" ? value : undefined
  }

  /** An `if`'s condition, without its parentheses:  text that isn't empty is tested bare, `if (this.right)`. */
  condition(node: P.ASTExpression): string {
    const text = this.nonEmptyText(node)
    return text ? this.bare(text) : this.bare(node)
  }

  /** `node` written without the parentheses around it:  where nothing binds tighter, e.g. an argument. */
  bare(node: P.ASTExpression): string {
    return String(this.write(unwrapped(node)))
  }

  /** `node`, in parentheses unless it binds at least as tightly as `.` -- e.g. before `.` or after `!`. */
  tight(node: P.ASTExpression): string {
    const inner = unwrapped(node)
    const text = String(this.write(inner))
    // a wait in steps is in its own parentheses already:  `(yield send(this, "closing")).canceled`
    if (text.startsWith("(yield") && jsText.withoutWaitParens(text) !== text) return text
    if (!this.bindsTightly(inner)) return `(${text})`
    if (text.startsWith("await ")) return `(${text})`
    // a `core` helper said with an operator:  `x !== undefined`, `x instanceof Tableau`, `!x`
    return isCoreCall(inner) && LOOSE_CORE_CALL.test(topLevelOf(text)) ? `(${text})` : text
  }

  /** Does `node` bind at least as tightly as `.`?  An element too:  javascript draws it with a call, `h(...)`. */
  protected bindsTightly(node: P.ASTExpression): boolean {
    return isTight(node) || node instanceof P.ASTJSXElement
  }

  ////////////////
  // ## Method invocations
  ////////////////

  ASTInvocationArgs(node: P.ASTInvocationArgs): string {
    return this.args(node.args, node.wrap)
  }

  /** `name(args)`, by our name:  `playFromTheStockPile()`. */
  ASTMethodInvocation(node: P.ASTMethodInvocation): string {
    const written = `${this.nameOf(node.methodName)}${this.argsOf(node)}`
    return this.writesAwait(node) ? this.waited(written) : written
  }

  /**
   * `name(args)`, a function from one of the project's code files, by its own name:  `await copyText(text)`.
   * - Awaited when it gives back a promise, inside a function that waits -- see `P.ASTNativeCall`.
   */
  ASTNativeCall(node: P.ASTNativeCall): string {
    const waits = this.project.hasFoundWaiting ? this.project.awaited.has(node) : !!node.waitsIn.js
    const written = `${node.methodName}${this.argsOf(node)}`
    return waits ? this.waited(written) : written
  }

  /** A call's `(args)`, for a method or function of the program's own. */
  argsOf(node: P.ASTMethodInvocation): string {
    return String(this.write(node.args))
  }

  /**
   * `thing.method(args)`, by our name:  `card.moveToPile(endPile)`.
   * - `?.` off what may be nothing, see `mayBeNothing()`.
   * - A `core` helper is written as javascript says it where it can:  see `coreCall()`.
   */
  ASTScopedMethodInvocation(node: P.ASTScopedMethodInvocation): string {
    if (this.statements.has(node) && returnsFromLoop(node)) {
      const loop = this.loop(node, true)
      if (loop) return loop
    }
    const waits = this.writesAwait(node)
    if (waits && this.project.waitsInTurn(node)) return this.inTurn(node)
    if (waits && this.project.readsNamedProperty(node)) return this.namedAnswerOf(node)
    const drawn = this.drawnRead(node)
    if (drawn) return this.write(drawn)
    const written = this.call(node)
    return waits ? this.waited(written) : written
  }

  /**
   * `node`, a loop or a `where` whose function waits, one by one:
   * - a loop alone on its line, as a plain loop:  see `loop()`
   * - else `core`'s own:  `await core.forEachSequential(...)`, `await core.filterInTurn(...)`, `await core.itemWhereInTurn(...)`
   */
  protected inTurn(node: P.ASTScopedMethodInvocation): string {
    const loop = this.statements.has(node) ? this.loop(node) : undefined
    if (loop) return loop
    const methodName = WAITING_TWINS[node.methodName] ?? "forEachSequential"
    const args = node.args.args ?? []
    return this.waited(this.call(new P.ASTCoreMethodInvocation(node.match, { methodName, args })))
  }

  /**
   * `row's (prop) property` in a function that waits:  `await core.answerNamed(row, prop)`, the answer of what may wait,
   * a link (`P.WriterProject.readsNamedProperty()`).
   */
  protected namedAnswerOf(node: P.ASTScopedMethodInvocation): string {
    const args = node.args.args ?? []
    return this.waited(this.call(new P.ASTCoreMethodInvocation(node.match, { methodName: "answerNamed", args })))
  }

  /** `ASTScopedMethodInvocation()`'s call, before any `await`. */
  protected call(node: P.ASTScopedMethodInvocation): string {
    if (node.thing instanceof P.ASTCoreExpression) {
      this.noteLoopItems(node)
      const cleared = this.clearedValue(node)
      if (cleared) return this.ASTAssignmentStatement(cleared)
      const written = this.coreCall(node)
      if (written !== undefined) return written
      return this.positionOut(
        `${this.memberObject(node.thing)}.${this.nameOf(node.methodName)}${this.helperArgs(node)}`,
        node
      )
    }
    return `${this.memberObject(node.thing)}${this.callDot(node)}${this.nameOf(node.methodName)}${this.argsOf(node)}`
  }

  /** The dot a method call is read with:  `?.` off what may be nothing, `startPile.lastItem?.flip()`. */
  callDot(node: P.ASTScopedMethodInvocation): string {
    return !this.isSetting(node) && this.mayBeNothing(node.thing) ? "?." : "."
  }

  /**
   * A `core` helper's `(args)`, its positions as indexes (`positionArgs()`):  `(deck, 3)` for `item 4 of deck`.
   * - One that takes no positions:  as `argsOf()` writes them.
   */
  helperArgs(node: P.ASTScopedMethodInvocation): string {
    const name = node.methodName
    if (!(name in JSWriter.POSITION_ARGS) && !JSWriter.POSITION_LOOPS.has(name)) return this.argsOf(node)
    return `(${this.positionArgs(name, node.args.args ?? []).join(", ")})`
  }

  /** `written`, a helper's call, as spell's position when what it gives is one (`positionOf`);  else as it is. */
  positionOut(written: string, node?: P.ASTScopedMethodInvocation): string {
    if (node && !JSWriter.POSITION_RESULTS.has(node.methodName)) return written
    return super.positionOut(written)
  }

  /** Does `written`, an arrow, still take the position?  Not when it dropped it, unused:  `(card) => ...`. */
  protected takesPositionAsWritten(written: string): boolean {
    const params = /^(?:async )?\(([^)]*)\)/.exec(written)?.[1]
    return params === undefined || params.split(",").length >= 2
  }

  /** The core's position helper `name`, imported by name:  `import { position } from "@spell/core"`. */
  protected positionHelper(name: string): string {
    this.coreImports.add(name)
    return name
  }

  /** What a member is read from, ready for a `.` or `?.` after it:  in parentheses unless it binds as tightly. */
  memberObject(object: P.ASTExpression): string {
    return this.tight(object)
  }

  ////////////////
  // ## `core`'s helpers, as javascript says them
  ////////////////

  /**
   * A `core` helper as javascript says it, where it can:
   * `undefined` where it can't, for `core.<name>()`.
   * - `is defined`:  `x !== undefined`
   * - text spell knows is text:  `!this.right`, `this.input.includes(".")`, `x.toLocaleUpperCase()`
   *   - `includes` only where capitals can't matter:  `includes exactly`, or text with no letters to look for
   * - a list written out:  `["diamonds", "hearts"].includes(this.suit)`
   * - a type test:  `x instanceof Tableau`, `typeof x === "number"`
   * - one of spell's `List`s:  its own method, see `listCall()`
   * - a loop over a plain array, as a statement:  `Card.Ranks.forEach(...)`
   * - a position in a list written out, or another helper used often:  imported by name, `positionOf(Card.Ranks, rank)`
   * - events:  `trigger()`, `on()`, see `eventCall()`
   */
  coreCall(node: P.ASTScopedMethodInvocation): string | undefined {
    const args = node.args.args ?? []
    const [first, ...rest] = args
    const name = node.methodName
    if (name === "isDefined" && first) return `${this.tight(first)} !== undefined`
    // javascript's own rounding (Owen, on Q29):  `Math.round()`, `Math.ceil()`, `Math.floor()`
    if (first && name in ROUNDING) return `Math.${ROUNDING[name]}(${this.bare(first)})`
    if (EVENTS.has(name)) return this.eventCall(name, args)
    if (!first) return undefined
    const kind = this.kindOf(first)
    if (kind === "text") {
      // text that may be nothing, e.g. the first character of an empty name:  `?.`, as spell reads off nothing
      const text = `${this.tight(first)}${this.mayBeNothing(first) ? "?." : "."}`
      if (name === "isEmpty") return `!${this.tight(first)}`
      if (this.isExactSearch(name, rest)) return `${text}includes(${this.bare(rest[0]!)})`
      if (name === "upperCase") return `${text}toLocaleUpperCase()`
      if (name === "lowerCase") return `${text}toLocaleLowerCase()`
    }
    // `tight()`:  javascript refuses `a || b ?? ""`, so an `or` it can't tell is text goes in parentheses
    if (name === "upperCase") return `\`\${${this.tight(first)} ?? ${this.quoted("")}}\`.toLocaleUpperCase()`
    if (
      (name === "includes" || name === "includesExactly") &&
      rest.length === 1 &&
      unwrapped(first) instanceof P.ASTArrayLiteral
    ) {
      return `${this.write(unwrapped(first))}.includes(${this.bare(rest[0]!)})`
    }
    if (name === "isOfType" && rest.length === 1) {
      const typeTest = this.typeTest(first, rest[0]!)
      if (typeTest) return typeTest
    }
    if (this.isList(first)) {
      const written = this.listCall(name, first, rest, this.statements.has(node))
      if (written !== undefined) return written
    }
    if (kind === "array" && (name === "map" || name === "forEach") && this.statements.has(node)) {
      return this.forEachOf(first, rest[0])
    }
    if (IMPORTED_HELPERS.has(name)) {
      this.coreImports.add(name)
      return this.positionOut(`${name}${this.helperArgs(node)}`, node)
    }
    return undefined
  }

  /**
   * `core.isOfType(x, "Tableau")`, as javascript tests a type -- `undefined` to leave it to `core`:
   * - a class:  `x instanceof Tableau`
   * - a number:  `typeof x === "number"`, text:  `typeof x === "string"`
   * - spell's other kinds, on one of spell's things:  its own `x.isOfType("integer")`
   */
  typeTest(thing: P.ASTExpression, type: P.ASTExpression): string | undefined {
    const inner = unwrapped(type)
    const name =
      inner instanceof P.ASTStringLiteral || inner instanceof P.ASTQuotedExpression ? this.textOf(inner) : undefined
    if (!name) return undefined
    const text = this.tight(thing)
    if (name === "number") return `typeof ${text} === ${this.quoted("number")}`
    if (name === "text") return `typeof ${text} === ${this.quoted("string")}`
    if (this.project.isClass(name)) return `${text} instanceof ${this.typeNameOf(name)}`
    const kind = this.kindOf(thing)
    return kind && this.project.isClass(kind) ? `${text}.isOfType(${this.quoted(name)})` : undefined
  }

  /**
   * One of spell's `List`s doing it itself, as its own method:
   * `allPiles.filter((pile) => ...)`, `droppablePiles.firstItem`, `startPile.startingWith(this)` ...
   * - `undefined` for a helper it has no method for.
   * - Every position an index, from 0:  see `index()`.
   * - Epic `output-targets` P14:  Q33, Q35, Q36;  in javascript too since P19.
   */
  listCall(name: string, list: P.ASTExpression, rest: P.ASTExpression[], isStatement: boolean): string | undefined {
    // `?.` off a list that may be nothing, e.g. `pile?.filter(...)` for `a random pile in ...`
    const self = `${this.tight(list)}${this.mayBeNothing(list) ? "?" : ""}`
    const [second, third] = rest
    const callback = () => this.callback(second)
    const found = (arg: P.ASTExpression) => this.foundArg(arg)
    switch (name) {
      case "filter":
      case "all":
      case "any":
      case "removeWhere":
        return second ? `${self}.${name}(${callback()})` : undefined
      case "map":
      case "forEach":
        return second
          ? `${self}.${isStatement ? "forEach" : name}(${this.positionedCallback(second, callback())})`
          : undefined
      case "forEachSequential":
        return second ? `${self}.forEachSequential(${this.positionedCallback(second, callback())})` : undefined
      case "getItemAt": {
        if (rest.length !== 1) return undefined
        const index = this.literalIndex(second)
        if (index === 0) return `${self}.firstItem`
        if (index === -1) return `${self}.lastItem`
        return `${self}.getItem(${this.index(second!)})`
      }
      case "randomItemOf":
        return `${self}.randomItem()`
      case "randomItemsOf":
        return second ? `${self}.randomItems(${this.bare(second)})` : undefined
      case "isEmpty":
        return `${self}.isEmpty`
      case "itemCountOf":
        return `${self}.length`
      case "largestOf":
        return `${self}.max`
      case "smallestOf":
        return `${self}.min`
      case "positionOf":
        return rest.length === 1 ? super.positionOut(`${self}.positionOf(${found(second!)})`) : undefined
      case "remove":
        return rest.length === 1 ? `${self}.remove(${found(second!)})` : undefined
      case "includesExactly":
        return rest.length === 1 ? `${self}.includes(${found(second!)})` : undefined
      case "includes":
      case "includesAny":
      case "append":
      case "prepend":
      case "addBefore":
      case "addAfter":
        return `${self}.${name}(${rest.map(found).join(", ")})`
      case "reverse":
      case "randomize":
        return `${self}.${name}()`
      case "rangeStartingAt":
        if (rest.length !== 1) return undefined
        if (
          isCoreCall(unwrapped(second!)) &&
          (unwrapped(second!) as P.ASTScopedMethodInvocation).methodName === "positionOf"
        ) {
          const [ofList, item] = (unwrapped(second!) as P.ASTScopedMethodInvocation).args.args ?? []
          if (ofList && item && this.write(ofList) === this.write(list))
            return `${self}.startingWith(${this.bare(item)})`
        }
        return `${self}.startingFrom(${this.index(second!)})`
      case "rangeBetween": {
        // a slice, as an array's:  `items 2 to 4` is `slice(1, 4)`;  to the last, no end
        if (rest.length !== 2) return undefined
        const end = this.endIndex(third!)
        return `${self}.slice(${this.index(second!)}${end === undefined ? "" : `, ${end}`})`
      }
      case "duplicateList": {
        if (!(second instanceof P.ASTTypeExpression)) return `${self}.clone()`
        // already that class, e.g. a `DiscardPile` is a `Pile`:  a copy of its own class (Q36)
        const own = this.kindOf(list)
        const isAlready = !!own && this.project.isSubclassOf(own, second.name)
        return isAlready ? `${self}.clone()` : `${self}.cloneAs(${this.typeNameOf(second.name)})`
      }
      case "mergeLists":
        return second instanceof P.ASTTypeExpression ? `${self}.merged(${this.typeNameOf(second.name)})` : undefined
    }
    return undefined
  }

  /** `callback`, the function a list's own method takes -- see `listCall()`. */
  callback(callback: P.ASTExpression | undefined): string {
    return callback ? this.bare(callback) : ""
  }

  /** An item a list's own method takes, e.g. the card in `pile.remove(card)` -- see `listCall()`. */
  foundArg(arg: P.ASTExpression): string {
    return this.bare(arg)
  }

  /** `array.forEach((item) => ...)` for a loop over a plain array, when it takes the item only. */
  forEachOf(array: P.ASTExpression, callback: P.ASTExpression | undefined): string | undefined {
    const method = callback && unwrapped(callback)
    if (!(method instanceof P.ASTMethodDefinition) || (method.args?.length ?? 0) > 1) return undefined
    return `${this.tight(array)}.forEach(${this.bare(callback!)})`
  }

  /**
   * An event, through `@spell/core`'s own `trigger()` / `on()`, imported:
   * `trigger("card-click", { card: this })`, `on("card-click", (event) => {...})`.
   */
  eventCall(name: string, args: P.ASTExpression[]): string {
    this.coreImports.add(name)
    return `${name}(${args.map((arg) => this.bare(arg)).join(", ")})`
  }

  /**
   * A loop whose body waits, as a plain loop:
   * `for (const card of cards) {...}`, so the waits happen in turn -- `undefined` if it isn't one.
   * - Over a spell `List` (iterable) or a plain array, when the body takes the item only.
   * - A bare `return` in the body ends that turn only:  `continue`.
   * - A one-line body that's a value, `play each card in the pile`, is that value as a statement (`loopBody()`).
   * - `returns`:  its body returns a value (`returnsFromLoop()`), so it MUST be a plain loop for that to leave the
   *   function it's in;  then spell's list datatype is enough, as a `List` and a plain array both loop.
   */
  loop(node: P.ASTExpression, returns = false): string | undefined {
    const call = unwrapped(node)
    if (!isCoreCall(call) || !P.CORE_LOOPS.has((call as P.ASTScopedMethodInvocation).methodName)) return undefined
    const [collection, callback] = (call as P.ASTScopedMethodInvocation).args.args ?? []
    const method = callback && unwrapped(callback)
    if (!collection || !(method instanceof P.ASTMethodDefinition) || method.args?.length !== 1) return undefined
    const datatype = unwrapped(collection).datatype ?? collection.match?.datatype
    const isAList = typeof datatype === "string" && datatype.startsWith("list")
    if (!this.isList(collection) && this.kindOf(collection) !== "array" && !(returns && isAList)) return undefined
    const [item] = method.args
    const previous = this.returnContinues
    this.returnContinues = true
    this.noteLoopItems(call as P.ASTScopedMethodInvocation)
    try {
      const body = this.inBlock(() => {
        this.noteParams(method)
        const each = loopBody(method)
        return this.write(
          each === method.body
            ? each
            : new P.ASTStatementBlock(method.match, { statements: [each], wrap: method.body.wrap })
        )
      })
      return `for (const ${this.variableName(item!)} of ${this.tight(collection)}) ${body}`
    } finally {
      this.returnContinues = previous
    }
  }

  /**
   * `part`'s text, if it's text written out:  escaped for back ticks.
   * - `ESCAPED` if it has escapes of its own, which would change meaning.
   */
  textOf(part: P.ASTExpression): string | undefined {
    const inner = unwrapped(part)
    let text: string | undefined
    if (inner instanceof P.ASTStringLiteral && inner.quote) {
      if (inner.raw?.includes("\\")) return JSWriter.ESCAPED
      text = inner.value
    } else if (inner instanceof P.ASTQuotedExpression) {
      text = String(this.write(inner.expression))
    }
    return text?.replace(/`/g, "\\`").replace(/\$\{/g, "\\${")
  }

  /** `textOf()`'s answer for text with escapes of its own. */
  static ESCAPED = "\u0000escaped"

  ////////////////
  // ## Types & constants
  ////////////////

  ASTTypeExpression(node: P.ASTTypeExpression): string {
    return this.typeNameOf(node.name)
  }

  ASTPrototypeExpression(node: P.ASTPrototypeExpression): string {
    return `${this.write(node.type)}.prototype`
  }

  /** Its spell `value`, as javascript says it:  text in double quotes, `"up"`, a number as is, `2`. */
  ASTConstantExpression(node: P.ASTConstantExpression): string {
    return typeof node.value === "number" ? String(node.value) : this.quoted(node.value)
  }

  ////////////////
  // ## Method definition
  ////////////////

  /**
   * `function name(args) {...}`, or as an object property `name(args) {...}`.
   * - `async` when it awaits, `export` when `exported`.
   * - Inline, as an arrow:  `(card) => card.play()`, or `name: (card) => ...` as an object property -- see `arrow()`.
   * - A bare `return` in it is its own, even in a loop's body.
   * - SIDE EFFECT:  `console.warn`s if `asProperty` is set but `methodName` is missing.
   */
  ASTMethodDefinition(node: P.ASTMethodDefinition): string {
    const error = node.error ? ` ${this.write(node.error)}` : ""
    if (node.inline)
      return node.asProperty ? `${this.methodNameOf(node)}: ${this.arrow(node)}${error}` : `${this.arrow(node)}${error}`
    const previous = this.returnContinues
    this.returnContinues = false
    try {
      return this.inBlock(() => `${this.methodDefinition(node)}${error}`)
    } finally {
      this.returnContinues = previous
    }
  }

  /** `ASTMethodDefinition()`'s work, for one that isn't inline. */
  private methodDefinition(node: P.ASTMethodDefinition): string {
    if (node.action) return this.actionDefinition(node, node.action)
    const asSteps = this.writesAsSteps(node)
    const async = node.isAsync && !asSteps ? "async " : ""
    const args = this.params(node)
    const methodName = this.methodNameOf(node)
    const body = asSteps ? this.stepsBlock(node, methodName ?? "") : this.inFunction(false, () => this.write(node.body))
    if (node.asProperty) {
      if (!methodName) console.warn("MethodDef: property missing methodName", node)
      return `${async}${methodName}${args} ${body}`
    }
    const export_ = node.exported ? "export " : ""
    return `${export_}${async}function ${methodName}${args} ${body}`
  }

  /**
   * A top-level ACTION (`to deal the cards` outside any type, epic `language` J149):
   * its body run through the core, as ONE undo step, or none for one that `can't be undone`.
   *
   * ```js
   * export function dealTheCards() {
   *   return core.asAction({ undoneAs: "Deal The Cards" }, () => {
   *     solitaire.deal()
   *   })
   * }
   * ```
   *
   * - Its body as an arrow's (`actionBody()`):  both `async` when it waits.
   * - Still a function of its own, its parameters as they were:  so it's hoisted, and takes as many arguments.
   */
  private actionDefinition(node: P.ASTMethodDefinition, action: P.ASTActionUndo): string {
    const params = this.params(node)
    const asSteps = this.writesAsSteps(node)
    const async = node.isAsync && !asSteps ? "async " : ""
    const act = asSteps
      ? `function* ${this.stepsParams()} ${this.inFunction(true, () => String(this.write(node.body)))}`
      : `${async}() => ${this.inFunction(false, () => this.actionBody(node))}`
    const info = Object.entries(action).map(([key, value]) => `${key}: ${value === true ? "true" : this.quoted(value)}`)
    const run = `core.asAction({ ${info.join(", ")} }, ${act})`
    const export_ = node.exported ? "export " : ""
    return `${export_}${async}function ${this.methodNameOf(node)}${params} {\n${jsText.indented(`return ${run}`)}\n}`
  }

  /**
   * A top-level action's body, as its arrow's:  what it gives back alone, `() => total * 2`;  else its block.
   * - NEVER a step alone as the arrow's value, as `arrowBody()` writes one:
   *   what it gives back (`core.meanwhile()`'s) would keep the action's step open while it runs.
   */
  private actionBody(node: P.ASTMethodDefinition): string {
    const statements = (node.body.statements ?? []).filter((it) => !(it instanceof P.ASTBlankLine))
    const [only] = statements
    if (statements.length !== 1 || !(only instanceof P.ASTReturnStatement) || !only.value) return this.write(node.body)
    const value = unwrapped(only.value)
    return value instanceof P.ASTObjectLiteral ? `(${this.write(value)})` : this.bare(only.value)
  }

  /**
   * `method` as an arrow, tidy:  `(pile) => pile.droppable` -- its body an expression when it only returns one,
   * and trailing parameters it never uses left out, e.g. a handler's `event`.
   * - Its parameters are its body's own, so what they are is known (`kindOf()`).
   * - A bare `return` in it is its own, even in a loop's body.
   */
  arrow(method: P.ASTMethodDefinition): string {
    const previous = this.returnContinues
    this.returnContinues = false
    try {
      const statements = (method.body.statements ?? []).filter((it) => !(it instanceof P.ASTBlankLine))
      const payload = this.payloadType(method, statements)
      // inside steps, or a person's press:  steps too.  Anywhere else (a drawing's read) as the core asks:  `async`
      const asSteps = this.writesAsSteps(method) && ((this.inSteps && !this.inWaitedValue) || this.inPressed)
      this.inPressed = false
      const body = this.inBlock(() => {
        this.noteParams(method)
        if (asSteps)
          return this.stepsOf(
            "",
            this.inFunction(true, () => this.stepsArrowBody(method, statements))
          )
        return this.inFunction(false, () => this.arrowBody(method, statements))
      })
      const args = [...(method.args ?? [])]
      // by its written name:  a parameter that steps aside is `position_`
      while (args.length && !jsText.mentions(body, this.variableName(args.at(-1)!))) args.pop()
      const params = args.map((arg, index) =>
        index === 0 && payload ? `${this.variableName(arg)}: ${payload}` : this.arrowParam(arg)
      )
      return `${method.isAsync && !asSteps ? "async " : ""}(${params.join(", ")}) => ${body}`
    } finally {
      this.returnContinues = previous
    }
  }

  /**
   * `arrow()`'s body, `statements` being `method`'s, less blank lines:
   * - one that only returns something:  that, `(pile) => pile.droppable`;  an object in parens, `() => ({ ... })`
   * - one that only sets something:  `() => (this.operator = "+")`;  in a block when it's set only if what it's set off
   *   is there, `(walk) => { if (walk.trail?.list != null) walk.trail.list.asked = "yes" }` -- see `assigned()`
   * - one that only calls something:  `(card) => card.play()`
   * - anything else:  its block
   */
  protected arrowBody(method: P.ASTMethodDefinition, statements: P.ASTNode[]): string {
    const [only] = statements
    if (statements.length !== 1) return String(this.write(method.body))
    if (only instanceof P.ASTReturnStatement && only.value) {
      const value = unwrapped(only.value)
      return value instanceof P.ASTObjectLiteral ? `(${this.write(value)})` : this.bare(only.value)
    }
    if (only instanceof P.ASTAssignmentStatement && !only.isNewVariable) return setBody(String(this.write(only)))
    if (only instanceof P.ASTScopedMethodInvocation) {
      // `clear the square's mark`, text:  a set, `(square) => (square.mark = "")` -- see `clearedValue()`
      const cleared = this.clearedValue(only)
      if (cleared) return setBody(String(this.write(cleared)))
      this.statements.add(only)
      return String(this.write(only))
    }
    return String(this.write(method.body))
  }

  /** An arrow's steps' body:  on one line when it's one simple line, `{ yield this.deal() }`;  else its block. */
  protected stepsArrowBody(method: P.ASTMethodDefinition, statements: P.ASTNode[]): string {
    const [only] = statements
    // a debugging build's steps go in its block
    if (statements.length === 1 && isSimpleStatement(only!) && !this.debugSteps?.frameOf(method)) {
      this.statements.add(only!)
      const text = jsText.withoutWaitParens(String(this.write(only!)))
      if (!text.includes(jsText.NEWLINE)) return `{ ${text} }`
    }
    return String(this.write(method.body))
  }

  /**
   * The type of an arrow's first parameter, when its body takes it apart first, e.g. an event's payload:
   * javascript has none -- see `TSWriter`.
   */
  protected payloadType(method: P.ASTMethodDefinition, statements: P.ASTNode[]): string | undefined {
    return undefined
  }

  /** An arrow's parameter, by our name:  `card`, or `pile = stock` with a default. */
  arrowParam(arg: P.ASTVariableExpression): string {
    const name = this.variableName(arg)
    return arg.default ? `${name} = ${this.bare(arg.default)}` : name
  }

  /**
   * `method` as method shorthand under `name`, whatever its own `methodName`, e.g. in a class body.
   * - `name` is ready to print:  quoted if need be, and may lead with `get `, e.g. `get title` => `get title() {...}`.
   */
  methodNamed(method: P.ASTMethodDefinition, name: string, thisType?: string): string {
    if (this.project.waitedGetters.has(method)) return this.waitedGetter(method, name, thisType)
    const error = method.error ? ` ${this.write(method.error)}` : ""
    if (this.writesAsSteps(method)) {
      const stepsName = /^(?:static )?([A-Za-z_$][\w$]*)$/.exec(name)?.[1] ?? ""
      const returned = this.stepsReturnType(method, thisType)
      return `${name}${this.params(method, thisType)}${returned} ${this.stepsBlock(method, stepsName)}${error}`
    }
    const async = method.isAsync ? "async " : ""
    return `${async}${name}${this.params(method, thisType)} ${this.inFunction(false, () => this.write(method.body))}${error}`
  }

  /**
   * `method`, a getter that waits, as `name`:
   * `get total() { return core.waitedValue(this, "total", () => core.waitedSteps(this, function* () {...}), () => [this.score]) }`
   * - Its work written as steps, each wait a `yield` (`core.waitedSteps()`):  after a wait it goes on under its value's
   *   computation, so a read of a place it starts then is held by its value, its later pages read as they're drawn.
   *   Not an action's steps:  a function inside it that waits is plain `async` (`inWaitedValue`).
   * - One that's a read of a place, alone, `its "rows" is every recipe`, is told how it's read (epic `data-explorer`
   *   I18):  `(how) => core.waitedSteps(this, function* () { return (yield core.savedThings(Recipe, {}, how)) })`.
   *   Read whole, as ever;  a drawing reads it a page at a time (`drawnRead()`, `core.drawnValue()`).
   */
  waitedGetter(method: P.ASTMethodDefinition, name: string, thisType?: string): string {
    const key = this.nameOf(this.project.waitedGetters.get(method)!)
    const reads = this.project.ownReadsOf(method).map((read) => this.write(read))
    const follows = reads.length ? `, () => [${reads.join(", ")}]` : ""
    const outer = this.inWaitedValue
    this.inWaitedValue = true
    try {
      const body = this.inFunction(true, () => this.write(this.toldHow(method) ?? method.body))
      const compute = `(${this.toldHow(method) ? HOW : ""}) => core.waitedSteps(this, function* ${this.stepsParams()} ${body})`
      const value = `core.waitedValue(this, ${this.quoted(key)}, ${compute}${follows})`
      return `${name}${this.params(method, thisType)} ${jsText.Block({ children: `return ${value}` })}`
    } finally {
      this.inWaitedValue = outer
    }
  }

  /**
   * The body of `method`, a getter that waits, told how it's read, if it's a read of a place alone
   * (`P.jsShapes.placeReadOf()`):  `{ return await core.savedThings(Recipe, {}, how) }` -- see `waitedGetter()`.
   */
  private toldHow(method: P.ASTMethodDefinition): P.ASTStatementBlock | undefined {
    const read = placeReadOf(method)
    if (!read || !method.body) return undefined
    const { match } = read
    const told = P.jsShapes.readSaying(read, new P.ASTVariableExpression(match, { name: HOW }))
    const value = new P.ASTAwaitExpression(match, { expression: told })
    return new P.ASTStatementBlock(method.body.match, {
      statements: [new P.ASTReturnStatement(match, { value })],
      wrap: method.body.wrap
    })
  }

  /**
   * `node`, a drawing's read of a list, `core.drawRead(() => this.rows, ...)`, reading a property that holds a read
   * of a place (`WriterProject.placeReadGetters`) as drawn:  `core.drawRead(() => core.drawnValue(this, "rows",
   * () => this.rows), ...)`, so its later pages wait until they're near the view (epic `data-explorer` I18).
   * - `undefined` for any other call:  written as it is.
   */
  protected drawnRead(node: P.ASTScopedMethodInvocation): P.ASTScopedMethodInvocation | undefined {
    if (!isCoreCall(node) || node.methodName !== "drawRead") return undefined
    const [read, ...rest] = (node.args?.args ?? []) as P.ASTExpression[]
    if (!(read instanceof P.ASTMethodDefinition)) return undefined
    const [line] = read.body?.statements ?? []
    const value = line instanceof P.ASTReturnStatement && line.value ? unwrapped(line.value) : undefined
    if (!(value instanceof P.ASTPropertyExpression) || !this.project.placeReadGetters.has(value.property.value))
      return undefined
    const { match } = node
    const drawn = new P.ASTCoreMethodInvocation(match, {
      methodName: "drawnValue",
      args: [
        value.object,
        new P.ASTMemberNameLiteral(match, { name: value.property.value }),
        new P.ASTMethodDefinition(match, { inline: true, body: new P.ASTReturnStatement(match, { value }) })
      ]
    })
    const asDrawn = new P.ASTMethodDefinition(read.match, {
      inline: true,
      methodName: read.methodName,
      body: new P.ASTReturnStatement(match, { value: drawn })
    })
    return new P.ASTCoreMethodInvocation(match, { methodName: "drawRead", args: [asDrawn, ...rest] })
  }

  /** `method` as an anonymous `function (args) {...}` -- NOT an arrow, so `this` is whatever it's called on. */
  anonymousFunction(method: P.ASTMethodDefinition, thisType?: string): string {
    const error = method.error ? ` ${this.write(method.error)}` : ""
    if (this.writesAsSteps(method))
      return `function ${this.params(method, thisType)} ${this.stepsBlock(method, "")}${error}`
    const async = method.isAsync ? "async " : ""
    return `${async}function ${this.params(method, thisType)} ${this.inFunction(false, () => this.write(method.body))}${error}`
  }

  /**
   * `method`'s parameters, in parens:  `(card, pile = stock)`.
   * - `thisType`:  the class `this` is, when it's written outside it,
   *   e.g. `Card` for `Card.prototype.play = function () {...}`.
   *   Javascript has nothing to say about it;  a typed target does -- see `TSWriter`.
   */
  params(method: P.ASTMethodDefinition, thisType?: string): string {
    return this.args(method.args)
  }

  /** `method`'s name, by our name (`testCardSetup`), quoted when it isn't a legal identifier;  `""` if unset. */
  methodNameOf(method: P.ASTMethodDefinition): string {
    const { methodName } = method
    if (!methodName) return ""
    const name = this.nameOf(methodName)
    if (method.asProperty && !jsText.isLegalIdentifier(name)) return this.quoted(name)
    return name
  }

  ////////////////
  // ## Object literals
  ////////////////

  ASTObjectLiteral(node: P.ASTObjectLiteral): string {
    const { wrap } = node
    const delimiter = wrap ? jsText.INDENTED_COMMA : jsText.SPACED_COMMA
    return jsText.Block({ wrap, space: !wrap, children: this.list(node.properties, delimiter) })
  }

  /**
   * `prop: value`, bare;  with no `value`, the variable of its name:
   * shorthand `{ card }` when we name the variable as the key, as we do unless it isn't a legal identifier.
   */
  ASTObjectLiteralProperty(node: P.ASTObjectLiteralProperty): string {
    const error = node.error ? ` ${this.write(node.error)}` : ""
    const prop = this.write(node.property)
    if (node.value) return `${prop}: ${this.bare(node.value)}${error}`
    const variable = this.nameOf(node.property.value)
    return variable === prop ? `${prop}${error}` : `${prop}: ${variable}${error}`
  }

  ////////////////
  // ## Statements
  ////////////////

  /**
   * Its statements, and those of the groups in it, in order, less those moved into a class (`WriterProject.moved`).
   * - One blank line at most between them, none at the start.
   * - What goes above a class goes above its docstring:  see `classPrefix()`.
   */
  ASTStatementGroup(node: P.ASTStatementGroup): string {
    const lines: string[] = []
    const owner = this.debugSteps?.ownerOf(node)
    const frame = owner && this.debugSteps!.frameOf(owner)
    let stepLine: number | undefined
    // where the doc comment right above the next statement starts, in `lines`
    let docStart = 0
    for (const statement of flattened(node)) {
      if (this.project.moved.has(statement) || this.leavesOut(statement)) continue
      // one blank line at most, none at the start:  where a member moved out, two would meet
      if (statement instanceof P.ASTBlankLine) {
        if (lines.length && lines.at(-1) !== "") lines.push("")
        docStart = lines.length
        continue
      }
      // a docstring, and a declaration's marker below it, go with the statement below them
      if (statement instanceof P.ASTDocComment || statement instanceof P.ASTPreservedComment) {
        lines.push(String(this.write(statement)))
        continue
      }
      if (statement instanceof P.ASTClassDeclaration) {
        const prefix = this.classPrefix(statement)
        if (prefix) lines.splice(docStart, 0, prefix)
      }
      this.statements.add(statement)
      // a debugging build's step, a line of a function that stops:  see `P.DebugSteps`
      const line = frame && this.debugLineOf(statement)
      const step = line !== undefined && line !== stepLine ? this.debugStepBefore(statement, frame!) : ""
      if (step) {
        stepLine = line
        lines.push(step)
      }
      const written = String(this.write(statement))
      const code = this.project.heldSteps.has(statement) ? `core.holdWhile(() => ${written})` : written
      // a line above it could run into it -- see `jsText.statement()`
      lines.push(lines.length ? jsText.statement(code) : code)
      docStart = lines.length
    }
    return elseOnItsLine(lines.join(jsText.NEWLINE))
  }

  /**
   * Does a built site's code leave `statement` out (`isBuilt`)?
   * - Its comments, docstrings and banners, and a heading's `core.heading()`:  text for the editor alone.
   * - Never a `/*! ... *\/` comment (a declaration's marker, data) or a parse error's annotation.
   */
  leavesOut(statement: P.ASTNode): boolean {
    if (!this.isBuilt) return false
    if (statement instanceof P.ASTHeadingInvocation) return true
    return (
      statement instanceof P.ASTComment &&
      !(statement instanceof P.ASTPreservedComment) &&
      !(statement instanceof P.ASTParserAnnotation)
    )
  }

  /** What goes above class `node`, above its docstring:  javascript has nothing -- see `TSWriter`. */
  classPrefix(node: P.ASTClassDeclaration): string {
    return ""
  }

  /**
   * `{ statements }`:  braces around a block, its blank lines left unindented, none at either end.
   * - On its line when it's one line and the tree says so (`wrap`), else one statement a line.
   * - Its new variables are its own, see `inBlock()`.
   */
  ASTStatementBlock(node: P.ASTStatementBlock): string {
    const statements = (node.statements ?? []).filter((statement) => !this.leavesOut(statement))
    while (statements[0] instanceof P.ASTBlankLine) statements.shift()
    while (statements.at(-1) instanceof P.ASTBlankLine) statements.pop()
    for (const statement of statements) this.statements.add(statement)
    this.noteCheckedElses(statements)
    // a debugging build's:  the function these lines are of, when they stop -- see `P.DebugSteps`
    const owner = this.debugSteps?.ownerOf(node)
    const frame = owner && this.debugSteps!.frameOf(owner)
    const children = this.inBlock(() => {
      // the line the last step was on:  two statements of one line are one step
      let stepLine: number | undefined
      const lines = statements
        // the first starts the block;  each after it could run into the one above -- see `jsText.statement()`
        .map((statement, index) => {
          // before it's written:  the values set so far, not its own
          const line = frame && this.debugLineOf(statement)
          const step = line !== undefined && line !== stepLine ? this.debugStepBefore(statement, frame!) : ""
          if (step) stepLine = line
          const written = jsText.withoutWaitParens(String(this.write(statement)))
          // a step that waits, in a `create()` that can't:  see `WriterProject.heldSteps`
          const code = this.project.heldSteps.has(statement) ? `core.holdWhile(() => ${written})` : written
          if (step) return `${step}${jsText.NEWLINE}${jsText.statement(code)}`
          return index ? jsText.statement(code) : code
        })
      const body = elseOnItsLine(lines.join(jsText.NEWLINE))
      // a function's own frame:  opened as it starts, and done however it ends -- see `P.DebugSteps`
      if (frame && frame === owner && node === owner.body && this.debugSteps!.opensFrame(owner)) {
        const done = `${P.DebugSteps.FRAME}.done()`
        return [
          this.debugFrameOpening(owner),
          `try {\n${jsText.indented(body)}\n} finally {\n${jsText.indented(done)}\n}`
        ].join(jsText.NEWLINE)
      }
      return body
    })
    if (!children) return jsText.EMPTY_BLOCK
    // a comment last, on one line, would swallow the closing brace
    const endsInComment =
      statements.at(-1) instanceof P.ASTComment || statements.at(-1) instanceof P.ASTExpressionWithComment
    if (!node.wrap && !endsInComment && !children.includes(jsText.NEWLINE)) return `{ ${children} }`
    return `{\n${jsText.indented(children)}\n}`
  }

  /**
   * A debugging build's step before `statement`, a line of a function whose frame is `frame`'s:
   * `if (frame$.at(12, () => ({ "end pile": endPile }))) await frame$.held()`;  `""` for a line it doesn't stop on.
   * - Its line, from 0;  the values its function has set so far, by spell's names, read only if it's looked at.
   * - See `P.DebugSteps`.
   */
  protected debugStepBefore(statement: P.ASTNode, frame: P.ASTMethodDefinition): string {
    const line = this.debugLineOf(statement)
    if (line === undefined) return ""
    const inputs = new Set((frame.args ?? []).map((arg) => arg.name))
    const values = new Map<string, string>()
    for (const locals of this.locals.slice(1)) {
      for (const name of locals.keys()) {
        if (!name.startsWith("\0") && !inputs.has(name)) values.set(name, this.nameOf(name, "variable"))
      }
    }
    const frameName = P.DebugSteps.FRAME
    const read = values.size ? `, () => (${this.debugValues(values)})` : ""
    return `if (${frameName}.at(${line}${read})) ${this.inSteps ? "yield" : "await"} ${frameName}.held()`
  }

  /** The line a debugging build steps on before `statement`, from 0:  none, it isn't one to step on. */
  protected debugLineOf(statement: P.ASTNode): number | undefined {
    const steps = this.debugSteps
    return steps?.stepsOn(statement) ? steps.placeOf(statement)!.line : undefined
  }

  /**
   * A debugging build's opening line of `method`, a function that waits:  its frame, from where it's declared,
   * with its thing and its inputs -- `const frame$ = core._stepper.frame("/Pile.spell", 21, this, () => ({ pile }))`.
   */
  protected debugFrameOpening(method: P.ASTMethodDefinition): string {
    const place = this.debugSteps!.placeOf(method) ?? this.debugSteps!.placeOf(method.body)
    const inputs = new Map((method.args ?? []).map((arg) => [arg.name, this.variableName(arg)] as const))
    const read = inputs.size ? `, () => (${this.debugValues(inputs)})` : ""
    const where = `${this.quoted(place?.path ?? "")}, ${place?.line ?? -1}`
    return `const ${P.DebugSteps.FRAME} = core._stepper.frame(${where}, this${read})`
  }

  /** `{ "end pile": endPile }`:  each of `values`, its spell name to the variable that holds it. */
  private debugValues(values: Map<string, string>): string {
    const entries = [...values].map(([name, variable]) => `${this.quoted(name)}: ${variable}`)
    return `{ ${entries.join(", ")} }`
  }

  ASTTryCatchBlock(node: P.ASTTryCatchBlock): string {
    const { body, errorArg, catchBlock, finallyBlock } = node
    const output = [`try ${this.write(body)}`]
    if (catchBlock) output.push(`catch (${errorArg ? this.write(errorArg) : ""}) ${this.write(catchBlock)}`)
    if (finallyBlock) output.push(`finally ${this.write(finallyBlock)}`)
    return output.join("\n")
  }

  ////////////////
  // ## Assignment
  ////////////////

  /** `thing = value`;  a new variable, `const thing = value` -- see `declarator()`. */
  ASTAssignmentStatement(node: P.ASTAssignmentStatement): string {
    this.noteLocal(node)
    // a wait set straight to it needs no parentheses:  `const card = yield core.choose(...)`
    const value = jsText.withoutWaitParens(this.bare(node.value))
    if (!node.isNewVariable) return this.assigned(node.thing, value)
    return `${this.declarator(node)} = ${value}`
  }

  /**
   * A new variable, as it's declared:  `const thing`, `let` if it's set again (`isReassigned()`);
   * `export`ed when `isExported()`.
   */
  declarator(node: P.ASTAssignmentStatement): string {
    const export_ = this.isExported(node) ? "export " : ""
    const { thing } = node
    const declarator = thing instanceof P.ASTVariableExpression && this.isReassigned([thing]) ? "let" : "const"
    return `${export_}${declarator} ${this.write(thing)}`
  }

  /** Is any of `variables` set again after it's declared?  Then it's `let`. */
  isReassigned(variables: P.ASTVariableExpression[]): boolean {
    return variables.some((variable) => this.project.reassigned.has(variable.name))
  }

  /**
   * `true` only for a new variable at `ProjectScope` / `FileScope` whose name isn't in `EXPORT_BLACKLIST`.
   * - By spell's own name:  `it_2` is never exported, whatever we call it.
   */
  isExported(node: P.ASTAssignmentStatement): boolean {
    if (!JSWriter.EXPORT_VARS || !node.isNewVariable) return false
    const { scope } = node.match
    if (!(scope instanceof P.ProjectScope || scope instanceof P.FileScope)) return false
    const name = node.thing instanceof P.ASTVariableExpression ? node.thing.name : String(this.write(node.thing))
    return !JSWriter.EXPORT_BLACKLIST.test(name)
  }

  /**
   * `{ variables } = thing` -- see `destructured()`.
   * - New ones:  `const { variables } = thing`, or `let` if any is set again.
   */
  ASTDestructuredAssignment(node: P.ASTDestructuredAssignment): string {
    const declarator = !node.isNewVariable ? "" : this.isReassigned(node.variables) ? "let " : "const "
    const variables = this.destructured(node).join(", ")
    return `${declarator}{ ${variables} }${this.destructuredType(node)} = ${this.bare(node.thing)}`
  }

  /** What `node` takes apart, each by its key, our name for it:  `{ card, startPile }`. */
  destructured(node: P.ASTDestructuredAssignment): string[] {
    return node.variables.map((variable) => {
      const written = this.write(variable)
      const key = this.nameOf(variable.name)
      return key === this.variableName(variable) ? written : `${key}: ${written}`
    })
  }

  /** `: type` after what `node` takes apart:  javascript has none -- see `TSWriter`. */
  destructuredType(node: P.ASTDestructuredAssignment): string {
    return ""
  }

  /**
   * Bare `return` when it has no `value` (in a loop's body, `continue`), else `return value`.
   * - A call of the program's own method that gives nothing is the call alone -- see `givesNothing()`:
   *   then a `return` of its own, when the person wrote one with more to run after it (`returnAfter()`).
   */
  ASTReturnStatement(node: P.ASTReturnStatement): string {
    if (!node.value) return this.returnContinues ? "continue" : "return"
    // a `create()`'s last line, a call that waits:  held, as `create()` answers nothing -- see `WriterProject.heldSteps`
    if (this.project.heldSteps.has(node.value)) {
      this.statements.add(node.value)
      return `core.holdWhile(() => ${this.bare(node.value)})`
    }
    // calling a method that gives nothing:  just the call, as at a body's last line (I47)
    if (this.givesNothing(node.value)) {
      this.statements.add(node.value)
      return `${jsText.withoutWaitParens(this.bare(node.value))}${this.returnAfter(node)}`
    }
    return `return ${jsText.withoutWaitParens(this.bare(node.value))}`
  }

  ////////////////
  // ## Classes & instances
  ////////////////

  /** `export class Card extends Thing {...}`, with every member the project gives it -- see `withProjectMembers()`. */
  ASTClassDeclaration(node: P.ASTClassDeclaration): string {
    return this.classDeclaration(this.withProjectMembers(node))
  }

  /**
   * `export class Card extends Thing {...}`, with `node`'s members as they are.
   * - NOTE: indents its members' non-blank lines only -- `jsText.Block()` would leave a tab on blank ones.
   */
  protected classDeclaration(node: P.ASTClassDeclaration): string {
    const { type, superType } = node
    const members = this.keptMembers(node.members)
    const superDeclarator = superType ? `extends ${this.superTypeOf(node)} ` : ""
    const declaration = `export class ${this.typeNameOf(type.name)} ${superDeclarator}`
    // our own class of an imported one is the one its library makes, from the start (`core.classToMake()`)
    const registers = this.project.importedBases.has(type.name) ? ["static { core.registerClass(this) }"] : []
    if (!members?.length && !registers.length) return `${declaration}${jsText.EMPTY_BLOCK}`
    const body = this.inClass(type.name, () => [
      ...registers,
      ...(members ?? []).map((member) =>
        member instanceof P.ASTClassMember ? this.writeAsMember(member) : this.write(member)
      )
    ])
      .join(jsText.NEWLINE)
      .split(jsText.NEWLINE)
      .map((line) => (line ? `${jsText.INDENT}${line}` : line))
      .join(jsText.NEWLINE)
    return `${declaration}${jsText.LEFT_CURLY}${jsText.NEWLINE}${body}${jsText.NEWLINE}${jsText.RIGHT_CURLY}`
  }

  /** `members`, less what a built site leaves out (`leavesOut()`), and a blank line left after another. */
  private keptMembers(members: P.ASTNode[] | undefined): P.ASTNode[] | undefined {
    if (!members || !this.isBuilt) return members
    return members
      .filter((member) => !this.leavesOut(member))
      .filter((member, index, kept) => !(member instanceof P.ASTBlankLine && kept[index - 1] instanceof P.ASTBlankLine))
  }

  /**
   * What `node` extends, after `extends`, e.g. `Thing`.  A typed target may say more:  see `TSWriter`.
   * - Our own class of an imported one, by its name:
   *   the imported one, as it's imported here, `CardsCard` (`P.WriterProject.importedBases`).
   */
  superTypeOf(node: P.ASTClassDeclaration): string {
    return this.project.importedBases.get(node.type.name) ?? this.typeNameOf(node.superType!.name)
  }

  /** What's made, with the marks saying where it's written (`P.SourceMarks`). */
  ASTNewInstanceExpression(node: P.ASTNewInstanceExpression): string {
    return P.SourceMarks.markMade(this.newInstance(node), node)
  }

  /**
   * `new Type()` (empty parens) when it has no `props`, else `new Type(props)`.
   * - One of a library's own types:  `new (core.classToMake(Card))()`, the running program's card -- see `makesByName()`.
   */
  protected newInstance(node: P.ASTNewInstanceExpression): string {
    const props = jsText.InParens({ children: node.props ? this.write(node.props) : undefined })
    const type = String(this.write(node.type))
    return this.makesByName(node.type.name) ? `new (core.classToMake(${type}))${props}` : `new ${type}${props}`
  }

  ASTListExpression(node: P.ASTListExpression): string {
    return jsText.InSquareBrackets({ children: this.list(node.items) })
  }

  ////////////////
  // ## Class members
  ////////////////

  /** A member's name as its class declares it, by our name (`propertyName()`);  quoted when it isn't a legal identifier. */
  memberKey(property: P.ASTPropertyLiteral): string {
    const name = this.propertyName(property)
    return property.isLegalIdentifier ? name : this.quoted(name)
  }

  /**
   * In its class's body, by our name:  `turnFaceUp(args) {...}` or `get isFaceUp() {...}`.
   * - A getter that loops over a list is remembered after it (`remembersGetter()`):
   *   `static { core.rememberGetter(this.prototype, "typeCount") }`.
   */
  ASTPropertyDefinitionAsMember(node: P.ASTPropertyDefinition): string {
    const name = this.memberKey(node.property)
    if (node.get)
      return [
        this.workedOutDeclaration(node, "this"),
        this.methodNamed(node.get, `get ${name}`),
        this.remembersGetter(node) ? `static { ${this.rememberCall(node, "this.prototype")} }` : undefined
      ]
        .filter(Boolean)
        .join(jsText.NEWLINE)
    if (this.project.heldDrawings.has(node) && name !== "draw") return this.partDrawingThatWaits(node.method!, name)
    const method = this.methodNamed(node.method!, name)
    return this.project.heldDrawings.has(node) ? `${DRAWS_WAITING}${jsText.NEWLINE}${method}` : method
  }

  /**
   * Is getter `node` remembered until what it read changes (`core.rememberGetter()`, as TypeScript's `@derived`)?
   * - When it loops over a list, e.g. `for part in its parts`:  worth it, and a drawing that shows it follows the
   *   getter alone, never each part it read (netlists J172:  a count over 7,447 parts ran again in full each time).
   * - Never one that waits, which is remembered its own way, nor one that writes as steps:  it'd stay wrong for good
   *   (epic `language` P8).
   */
  protected remembersGetter(node: P.ASTPropertyDefinition): boolean {
    const getter = node.get
    if (!getter || getter.isAsync || this.project.waitedGetters.has(getter)) return false
    return loopsOverAList(getter) && !this.project.waitingValues.has(node.property.value)
  }

  /** `core.rememberGetter(prototype, "name")` for getter `node`:  see `remembersGetter()`. */
  private rememberCall(node: P.ASTPropertyDefinition, prototype: string): string {
    return `core.rememberGetter(${prototype}, ${this.quoted(this.propertyName(node.property))})`
  }

  /**
   * `method`, a drawing of a part of its thing (`to draw its devices`) that reads what waits with no spot of its own
   * (an `if`), as `name`:  drawn in a spot of its own, `core.drawWaiting()`, so only that part waits, a spinner in its
   * place, never its whole thing (the whole page was once held, `drawsWaiting`).
   * - `drawDevices() { return core.drawWaiting(() => {...}) }`
   */
  partDrawingThatWaits(method: P.ASTMethodDefinition, name: string, thisType?: string): string {
    const error = method.error ? ` ${this.write(method.error)}` : ""
    const drawing = `core.drawWaiting(() => ${this.write(method.body)})`
    return `${name}${this.params(method, thisType)} ${jsText.Block({ children: `return ${drawing}` })}${error}`
  }

  /**
   * From outside its class, by our name:  `Type.prototype.name = function (args) {...}`, or for a getter
   * `Object.defineProperty(Type.prototype, "name", { get() {...}, configurable: true })`.
   */
  ASTPropertyDefinition(node: P.ASTPropertyDefinition): string {
    const name = this.propertyName(node.property)
    const prototype = this.write(node.prototypeExpression)
    return this.inClass(node.typeName, () => {
      if (node.get) {
        const descriptor = [`${this.methodNamed(node.get, "get", node.typeName)},`, "configurable: true"].join(
          jsText.NEWLINE
        )
        const defined = `Object.defineProperty(${prototype}, ${this.quoted(name)}, ${jsText.Block({ wrap: true, children: descriptor })})`
        const remembered = this.remembersGetter(node) ? this.rememberCall(node, prototype as string) : undefined
        return [this.workedOutDeclaration(node, this.write(node.type) as string), defined, remembered]
          .filter(Boolean)
          .join(jsText.NEWLINE)
      }
      return `${prototype}${propertyAccess(name)} = ${this.anonymousFunction(node.method!, node.typeName)}`
    })
  }

  /**
   * A comment saying the spell that made `node` (`spellOf()`):  a `//` line for each of its lines.
   * - e.g. `// - its "friend-lists" is a list of friend-lists`
   * - `undefined` when there's none.
   */
  spellComment(node: P.ASTNode): string | undefined {
    if (this.isBuilt) return undefined
    const spell = this.spellOf(node)
    return (
      spell &&
      spell
        .split("\n")
        .map((line) => `// ${line}`)
        .join(jsText.NEWLINE)
    )
  }

  /**
   * In its class's body:  the spell that made it as a comment, `static { this.declareProp(...) }` (if it declares
   * anything), its getter and setter.
   */
  ASTReactivePropertyAsMember(node: P.ASTReactiveProperty): string {
    const name = this.memberKey(node.property)
    const declare = this.declareCall(node, "this")
    return [
      this.spellComment(node),
      declare && `static { ${declare} }`,
      `get ${name}()${this.valueType(node)} ${this.getterBody(node)}`,
      `set ${name}(${this.setterParams(node)}) ${this.setterBody(node)}`
    ]
      .filter(Boolean)
      .join(jsText.NEWLINE)
  }

  /**
   * From outside its class:  `Type.declareProp(...)` (if it declares anything), then
   * `Object.defineProperty(Type.prototype, "name", { get() {...}, set(value) {...}, configurable: true })`.
   */
  ASTReactiveProperty(node: P.ASTReactiveProperty): string {
    return this.inClass(node.typeName, () => {
      const descriptor = [
        `get(${this.thisParam(node.typeName)})${this.valueType(node)} ${this.getterBody(node)},`,
        `set(${this.setterParams(node, node.typeName)}) ${this.setterBody(node)},`,
        "configurable: true"
      ]
      const block = jsText.Block({ wrap: true, children: descriptor.join(jsText.NEWLINE) })
      const define = `Object.defineProperty(${this.write(node.prototypeExpression)}, ${this.propertyKey(node)}, ${block})`
      const declare = this.declareCall(node, this.write(node.type))
      return [this.spellComment(node), declare, define].filter(Boolean).join(jsText.NEWLINE)
    })
  }

  /** Property `node`'s name in quotes, as its getter, setter and class's schema say it:  `"isSetUp"`. */
  propertyKey(node: P.ASTReactiveProperty): string {
    return this.quoted(this.propertyName(node.property))
  }

  /** `{ return this.getProp("name") }`:  its default, if any, is in its class's schema -- see `declaration()`. */
  getterBody(node: P.ASTReactiveProperty): string {
    return `{ return ${this.propertyRead(node)} }`
  }

  /**
   * How `node` reads:  its stored value, or what its address names (`core.linked()`);
   * a link loaded by an id, what the id its `loadedBy` property holds names:  `core.linked(this, "job", Job, "jobId")`.
   */
  propertyRead(node: P.ASTReactiveProperty): string {
    const key = this.propertyKey(node)
    if (!node.linksTo) return `this.getProp(${key})`
    const loadedBy = node.loadedBy ? `, ${this.quoted(this.propertyName(node.loadedBy))}` : ""
    return `core.linked(this, ${key}, ${this.write(node.linksTo)}${loadedBy})`
  }

  /** `: type` after its getter's parens:  javascript has none -- see `TSWriter`. */
  valueType(node: P.ASTReactiveProperty): string {
    return ""
  }

  /** Its setter's parameters:  `value`.  `thisType`:  as `params()`'s. */
  setterParams(node: P.ASTReactiveProperty, thisType?: string): string {
    return "value"
  }

  /** A `this` parameter typed `thisType`, for a function written outside its class:  javascript has none. */
  thisParam(thisType?: string): string {
    return ""
  }

  /**
   * `{ this.setProp("name", value) }`:  its `check`, if any, is in its class's schema -- see `declaration()`.
   * - A link loaded by an id sets that id:  `{ core.setLinkedId(this, "jobId", value) }` (epic `data-explorer` P7).
   */
  setterBody(node: P.ASTReactiveProperty): string {
    if (node.linksTo && node.loadedBy)
      return `{ core.setLinkedId(this, ${this.quoted(this.propertyName(node.loadedBy))}, value) }`
    return `{ this.setProp(${this.propertyKey(node)}, value) }`
  }

  /**
   * What its class's schema declares about `node`:
   * its `check`'s keys, plus `init` for its `initializer`, and `early` for a thing made with it (`madeEarly()`).
   * - E.g. `{ type: "text" }`, `{ init: () => new List() }`.
   * - `undefined` if nothing:  then it's undeclared.
   */
  declaration(node: P.ASTReactiveProperty): string | undefined {
    const parts = (node.check?.properties ?? []).map((property) => this.write(property))
    const loadedBy = this.loadedByOf(node)
    if (loadedBy) parts.push(loadedBy)
    if (node.initializer) parts.push(`init: () => ${this.bare(node.initializer)}`)
    if (this.madeEarly(node)) parts.push("early: true")
    const declaredAt = this.declaredAtOf(node)
    if (declaredAt) parts.push(declaredAt)
    return parts.length ? `{ ${parts.join(", ")} }` : undefined
  }

  /**
   * `loadedBy: "jobId"`, the property a link loaded by an id reads its id from, for its class's schema:
   * a table's column of it shows that id (`core`'s `nameTableColumns()`).  `undefined` for any other property.
   */
  loadedByOf(node: P.ASTReactiveProperty): string | undefined {
    return node.linksTo && node.loadedBy ? `loadedBy: ${this.quoted(this.propertyName(node.loadedBy))}` : undefined
  }

  /**
   * `declaredAt: {...}`, where `node`, a saved type's property, is declared:  for the editor's side bar (epic `data` P12, J3).
   * - Worked out each time it's written:  a memoized tree keeps a line's old offsets when an edit above it moves it.
   * - `undefined` for a type that isn't saved, a line from no file, or a built site's code (`isBuilt`).
   */
  declaredAtOf(node: P.ASTClassMember): string | undefined {
    if (!this.reads?.savedTypeFor(node.typeName)) return undefined
    return this.lineOf(node)
  }

  /** `declaredAt: {...}` for `node`'s line:  `undefined` for one from no file. */
  private lineOf(node: P.ASTNode): string | undefined {
    // for the editor's side bar alone
    if (this.isBuilt) return undefined
    const { match } = node
    const path = match?.getScopeOfType(P.FileScope)?.path
    const { start, end } = match ?? {}
    if (!path || start === undefined || end === undefined) return undefined
    return `declaredAt: { path: ${this.quoted(path)}, start: ${start}, end: ${end} }`
  }

  /**
   * `declareProp("name", { declaredAt, readsFrom })` for a getter a saved type has, or one that reads a place:
   * it still counts as worked out (`PlaceThings.describeValue()`).
   * - `readsFrom`:  every place it can read, which one run of it can't say.
   * - `undefined` for any other getter, so a program with no place compiles as it did.
   */
  workedOutDeclaration(node: P.ASTPropertyDefinition, owner: string): string | undefined {
    if (!this.reads || !node.typeName) return undefined
    const places = this.reads.placesReadBy(node.typeName, node.property.value)
    if (!places.length && !this.reads.savedTypeFor(node.typeName)) return undefined
    const parts = [
      this.lineOf(node),
      places.length ? `readsFrom: [${places.map((place) => this.quoted(place)).join(", ")}]` : undefined
    ].filter(Boolean)
    if (!parts.length) return undefined
    const call = `${owner}.declareProp(${this.quoted(this.propertyName(node.property))}, { ${parts.join(", ")} })`
    return owner === "this" ? `static { ${call} }` : call
  }

  /** `declareProp("name", {...})` with `declaration()`, called on `owner`, e.g. `this` in its class's body. */
  declareCall(node: P.ASTReactiveProperty, owner: string): string | undefined {
    const declaration = this.declaration(node)
    return declaration && `${owner}.declareProp(${this.propertyKey(node)}, ${declaration})`
  }

  /** In its class's body, by our name:  `static name(args) {...}`, or `static get name() {...}`. */
  ASTStaticMethodAsMember(node: P.ASTStaticMethod): string {
    const name = this.nameOf(node.name)
    return this.methodNamed(node.method, node.getter ? `static get ${name}` : `static ${name}`)
  }

  /**
   * From outside its class, by our name:  `Type.name = function (args) {...}`, or for a getter
   * `Object.defineProperty(Type, "name", { get() {...}, configurable: true })`.
   */
  ASTStaticMethod(node: P.ASTStaticMethod): string {
    const type = this.write(node.type)
    const name = this.nameOf(node.name)
    if (node.getter) {
      const descriptor = [`${this.methodNamed(node.method, "get")},`, "configurable: true"].join(jsText.NEWLINE)
      return `Object.defineProperty(${type}, ${this.quoted(name)}, ${jsText.Block({ wrap: true, children: descriptor })})`
    }
    return `${type}.${name} = ${this.anonymousFunction(node.method)}`
  }

  /** `static Name = value`, by our name;  a list of values below the spell that made it (`spellOf()`). */
  ASTStaticDefinitionAsMember(node: P.ASTStaticDefinition): string {
    return this.withSpell(node, `static ${this.nameOf(node.name)} = ${this.staticValue(node)}`)
  }

  ASTStaticDefinition(node: P.ASTStaticDefinition): string {
    return this.withSpell(node, `${this.write(node.type)}.${this.nameOf(node.name)} = ${this.staticValue(node)}`)
  }

  /**
   * What a `static` holds:  for a saved type's `savedIn`, the fields anything reads, too (`P.ReadGathering.selectFor()`).
   * - Only when some are left out, so a type that reads all of them says what it said.
   */
  private staticValue(node: P.ASTStaticDefinition): string {
    const written = this.bare(node.value)
    // a view class written under another name (`STOCK_PILE`):  its tag still the type's, as a drawing names it
    if (node.name === ELEMENT_TAG && node.typeName && this.typeNameOf(node.typeName) !== node.typeName)
      return withElementName(written, node.typeName)
    if (node.name !== SAVED_IN) return written
    const select = this.reads?.selectFor(node.typeName)
    const closing = /\s*\}$/.exec(written)
    if (!select || !closing) return written
    return `${written.slice(0, closing.index)}, select: [${select.map((field) => this.quoted(this.nameOf(field))).join(", ")}] }`
  }

  /** `code`, below the spell that made `node`, if any (`spellComment()`). */
  withSpell(node: P.ASTNode, code: string): string {
    return [this.spellComment(node), code].filter(Boolean).join(jsText.NEWLINE)
  }

  /** Its `member`, patched onto its class from outside, wherever that class is written. */
  ASTPatchedMember(node: P.ASTPatchedMember): string {
    return this.write(node.member)
  }

  /** A property's rules, from outside its class:  `Card.declareRules("title", [{ type: "empty" }])`. */
  ASTPropertyRules(node: P.ASTPropertyRules): string {
    const name = this.quoted(this.propertyName(node.property))
    return this.withSpell(node, `${this.write(node.type)}.declareRules(${name}, ${this.bare(node.rules)})`)
  }

  /**
   * What a template says about an action or event, from outside its class (epic `elemental-spell` P5):
   * `core.describeAction(Card, "turnOver", { title: "turn it over", shortcuts: ["meta+T"] })`,
   * `core.describeEvent(Card, "flipped", { params: { side: "direction" } })`.
   * - Fields and members by our names:  `enabledWhen: "turnOverIsEnabled"`.
   */
  /** A member's name as text, as this writer names it:  `"moveToQueue"`. */
  ASTMemberNameLiteral(node: P.ASTMemberNameLiteral): string {
    return this.quoted(this.nameOf(node.name))
  }

  ASTTypeDescription(node: P.ASTTypeDescription): string {
    const method = DESCRIBERS[node.describes]
    const name = this.quoted(node.describes === "event" ? node.name : this.nameOf(node.name))
    const fields = Object.entries(node.description).map(([key, value]) => {
      return `${this.nameOf(key, "property")}: ${this.descriptionValue(value)}`
    })
    const description = fields.length ? `{ ${fields.join(", ")} }` : "{}"
    const code = `core.${method}(${this.write(node.type)}, ${name}, ${description})`
    // an event's and a menu's one line says it;  an action's spell, an after hook's, a hook's and a timer's, is the method above
    return node.describes === "event" || node.describes === "menu" ? this.withSpell(node, code) : code
  }

  /** One field of a type's description as javascript -- see `P.ASTDescriptionValue`. */
  protected descriptionValue(value: P.ASTDescriptionValue): string {
    if (value === true) return "true"
    if (typeof value === "number") return String(value)
    if (typeof value === "string") return this.quoted(value)
    if (Array.isArray(value)) return `[${value.map((item) => this.quoted(item)).join(", ")}]`
    if ("members" in value && Array.isArray(value.members)) {
      return `[${value.members.map((item) => this.quoted(item === "-" ? item : this.nameOf(item))).join(", ")}]`
    }
    if ("member" in value && typeof value.member === "string") return this.quoted(this.nameOf(value.member))
    if ("type" in value && typeof value.type === "string") return `() => ${this.typeNameOf(value.type)}`
    const entries = Object.entries(value as Record<string, string>).map(([key, text]) => {
      const written = jsText.isLegalIdentifier(key) ? key : this.quoted(key)
      return `${written}: ${this.quoted(text)}`
    })
    return `{ ${entries.join(", ")} }`
  }

  ////////////////
  // ## Conditionals
  ////////////////

  /** `if (condition) statement` -- braces only around more than one statement. */
  ASTIfStatement(node: P.ASTIfStatement): string {
    this.noteChecked(node.condition, node.statements)
    const written = `if (${this.condition(node.condition)}) ${this.body(node.statements)}`
    this.noteGuard(node)
    return written
  }

  ASTElseIfStatement(node: P.ASTElseIfStatement): string {
    return `else if (${this.condition(node.condition)}) ${this.body(node.statements)}`
  }

  ASTElseStatement(node: P.ASTElseStatement): string {
    return `else ${this.body(node.statements)}`
  }

  /**
   * An `if`'s statements:  bare when it's one simple statement on one line, e.g. `return "?"`;  else a block.
   * - A set only if what it's set off is there (`assigned()`) is an `if` of its own:  a block, or an `else` after
   *   would be its.
   */
  body(block: P.ASTStatementBlock): string {
    const statements = (block.statements ?? []).filter((it) => !(it instanceof P.ASTBlankLine))
    const [only] = statements
    if (statements.length === 1 && isSimpleStatement(only!)) {
      const mark = this.notesMark()
      // a statement of its own, written bare:  a loop alone here is a plain loop (`loop()`), so a block
      this.statements.add(only!)
      const text = jsText.withoutWaitParens(String(this.write(only!)))
      if (!text.includes(jsText.NEWLINE) && !text.startsWith("if (")) return text
      // written again, as a block:  what the first try noted of itself is the block's to say
      this.dropNotesSince(mark)
    }
    return this.write(block)
  }

  /** Where a writer's notes of what it couldn't write stand now:  see `dropNotesSince()`.  None here. */
  protected notesMark(): number {
    return 0
  }

  /** Forget the notes made since `mark`, of a try whose text was thrown away:  none here. */
  protected dropNotesSince(_mark: number): void {}

  /** `condition ? yes : no`:  in parentheses only where its reader puts it (an operand -- see `operand()`). */
  ASTTernaryExpression(node: P.ASTTernaryExpression): string {
    const { condition, trueValue, falseValue } = node
    this.noteChecked(condition, trueValue)
    this.noteChecked(condition, falseValue, "when false")
    const test = unwrapped(condition)
    const conditionText = test instanceof P.ASTTernaryExpression ? `(${this.write(test)})` : this.write(test)
    return `${conditionText} ? ${this.bare(trueValue)} : ${this.bare(falseValue)}`
  }

  ////////////////
  // ## JSX
  ////////////////

  /**
   * A call to Solid's own `h()`, as a person drawing without JSX writes it (epic `output-targets`, P20):
   * `h("span", { class: "suit" }, () => this.shortSuit)`.
   * - `h` is imported from `@spell/core`, in a module that draws:  see `module()`.
   * - Its props by the page's names, `class` first;  none, no `{}` -- see `jsxProps()`.
   * - Its children after them:  on its line when they fit, else one a line.
   * - A dotted tag, `<UI.Form>`, is a compile error (`P.ASTJSXElement.tagError()`):
   *   written where the element would be, as a broken `{...}` is.
   *   Spell's `jsxElement` rule reports it with the program's parse errors.
   * - One drawn apart (`drawnApart`, an example on a page) is a part of its own, which an edit can draw again alone:
   *   `core.drawPart(this, () => h(...))` (epic `notebook` P4).
   *   - So is whatever holds one (a section around its examples), so a move elsewhere leaves it in place (epic
   *     `notebook` I6).
   * - One inside another whose attributes read what waits is a live value, drawn by `core.drawWaiting()`:
   *   `() => core.drawWaiting(() => h(...))`.
   */
  ASTJSXElement(node: P.ASTJSXElement): string {
    const element = isDrawnApart(node) ? `core.drawPart(this, () => ${this.jsxElement(node)})` : this.jsxElement(node)
    // its attributes wait:  a spot of its own, a spinner there meanwhile (`WriterProject.elementsThatWait`)
    const waits = this.project.elementsThatWait.has(node)
    const drawn = waits ? this.drawnWaiting(node, element) : element
    // its `loading="..."`:  how what waits in it looks, around it all
    if (node.looking) return `() => ${this.drawnLooking(node, drawn)}`
    return waits ? `() => ${drawn}` : element
  }

  /**
   * `element`, `node` written, in a spot of its own while its attributes wait:  `core.drawWaiting(() => ..., "ui-table")`;
   * a tag with a loading state of its own, whose `loading` is Spell's, stands in for itself in that state (`, true`).
   */
  drawnWaiting(node: P.ASTJSXElement, element: string): string {
    const owns = node.looking?.ownsState ? ", true" : ""
    return `core.drawWaiting(() => ${element}, ${this.quoted(node.tagName)}${owns})`
  }

  /**
   * `drawn`, with what waits in `node` looking as its `loading="..."` says:  `core.drawLooking("skeleton", () => ...)`.
   * - Its own loading state stands in for what waits inside it (`, true`), unless its attributes wait:  then it
   *   stands in for itself (`drawnWaiting()`).
   * - Its `<loading>` and `<failed>`, after:  `{ waiting: () => [...], failed: (error) => [...], slots: true }`.
   */
  drawnLooking(node: P.ASTJSXElement, drawn: string): string {
    const { said, ownsState, waiting, failed, slots } = node.looking!
    const owns = ownsState && !this.project.elementsThatWait.has(node)
    // its `<loading>` and `<failed>`:  `the error`, inside `<failed>`, is the failure's words
    const riders = [
      waiting && `waiting: () => ${this.write(waiting)}`,
      failed && `failed: (error) => ${this.write(failed)}`,
      slots && "slots: true"
    ].filter(Boolean)
    const rest = riders.length ? `, ${owns}, { ${riders.join(", ")} }` : owns ? ", true" : ""
    return `core.drawLooking(${this.quoted(said)}, () => ${drawn}${rest})`
  }

  /**
   * `node` as Solid's `h()` call -- see `ASTJSXElement()`.
   * - A button for one of the program's actions (`action`, `<action "auto play"/>`) asks the core for it:
   *   `core.drawAction(this, "autoPlay", { class: "Play" })`, its props and children as an element's.
   * - So does a right-click menu (`contextMenu`, `<context-menu>`):  `core.drawContextMenu(this, ["autoPlay", "-", "undo"])`.
   */
  private jsxElement(node: P.ASTJSXElement): string {
    const tag = node.tagName
    const tagError = P.ASTJSXElement.tagError(tag)
    if (tagError) return `null ${this.write(new P.ASTParseError(node.match, { value: tagError }))}`
    if (node.contextMenu) return `core.drawContextMenu(this, ${this.menuItemNames(node.contextMenu)})`
    const props = this.jsxProps(node)
    let head: string
    if (node.action) {
      const name = this.quoted(this.nameOf(node.action, "method"))
      // its children come after its props:  none, `{}`
      const given = props || (node.childValues.length ? "{}" : "")
      head = `core.drawAction(this, ${name}${P.SourceMarks.markDrawn(node)}${given ? `, ${given}` : ""}`
    } else {
      this.coreImports.add("h")
      head = `h(${JSON.stringify(tag)}${P.SourceMarks.markDrawn(node)}${props ? `, ${props}` : ""}`
    }
    const children = node.childValues.map((child) => String(this.write(child)))
    if (!children.length) return `${head})`
    const inline = children.join(", ")
    const lastLine = head.slice(head.lastIndexOf("\n") + 1)
    const fits = !inline.includes("\n") && P.SourceMarks.widthOf(lastLine + inline) < JSWriter.DRAWING_LINE
    // more than one child, with an element among them:  one a line, as JSX reads
    const isFlat = children.length === 1 || !node.childValues.some((child) => child instanceof P.ASTJSXElement)
    if (fits && isFlat) return `${head}, ${inline})`
    return `${head},\n${jsText.indented(children.join(",\n"))}\n)`
  }

  /**
   * A context menu's items, by the names this target gives them:  `["autoPlay", "-", "undo"]`.
   * - An item with attributes is its name and them:  `["undo", { "icon-only": true }]`.
   * - Another menu's items, by its name:  `{ menu: "game menu" }` (epic `language` T156).
   * - On one line when it fits, else one a line.
   */
  protected menuItemNames(items: readonly P.ASTContextMenuItem[]): string {
    const written = items.map((item) => {
      if (typeof item === "string") return this.quoted(item === "-" ? item : this.nameOf(item, "method"))
      // a menu's items, by its name as written:  the page finds it, drawn or a template's
      if ("menu" in item) return `{ menu: ${this.quoted(item.menu)} }`
      const props = Object.entries(item.props).map(
        ([key, value]) => `${jsText.isLegalIdentifier(key) ? key : JSON.stringify(key)}: ${JSON.stringify(value)}`
      )
      return `[${this.quoted(this.nameOf(item.action, "method"))}, { ${props.join(", ")} }]`
    })
    const inline = `[${written.join(", ")}]`
    if (P.SourceMarks.widthOf(inline) < JSWriter.DRAWING_LINE) return inline
    return `[\n${jsText.indented(written.join(",\n"))}\n]`
  }

  /**
   * A fragment, `<>...</>`, as Solid's `h()` takes one:  a list of its children, `[h("a"), h("b")]`.
   * - On one line when they fit and none is an element among others, else one a line, as `ASTJSXElement()`.
   * - Its live values stay functions in the list:  Solid calls them, as it does an element's.
   */
  ASTJSXFragment(node: P.ASTJSXFragment): string {
    const children = node.childValues.map((child) => String(this.write(child)))
    const inline = children.join(", ")
    const isFlat = children.length === 1 || !node.childValues.some((child) => child instanceof P.ASTJSXElement)
    if (isFlat && !inline.includes("\n") && P.SourceMarks.widthOf(inline) < JSWriter.DRAWING_LINE) return `[${inline}]`
    return `[\n${jsText.indented(children.join(",\n"))}\n]`
  }

  /**
   * `node`'s props, `{ class: "suit", onClick: (event) => {...} }`, by the page's names (`attributeName()`):
   * - `class` first, as the TypeScript writer writes it, so both targets draw the same (the core contract)
   * - on one line when it fits, else one a line
   * - `""` for none
   */
  protected jsxProps(node: P.ASTJSXElement): string {
    const props = (node.attrs ?? [])
      .map((attribute) => {
        const value = attribute.propValue
        const key = attributeName(node.tagName, attribute.name, this.mayHoldObject(value))
        const error = attribute.error ? ` ${this.write(attribute.error)}` : ""
        const written =
          this.pressedHandler(key, value) ?? this.elementListener(node.tagName, key, value) ?? this.write(value)
        return `${jsText.isLegalIdentifier(key) ? key : JSON.stringify(key)}: ${written}${error}`
      })
      .sort((a, b) => Number(b.startsWith("class:")) - Number(a.startsWith("class:")))
    if (!props.length) return ""
    const inline = props.join(", ")
    if (!inline.includes("\n") && P.SourceMarks.widthOf(inline) < JSWriter.DRAWING_LINE) return `{ ${inline} }`
    return `{\n${jsText.indented(props.join(",\n"))}\n}`
  }

  /**
   * `value`, the handler of attribute `key`, if it's a press:
   * a person's action, which waits its turn (`ActionQueue`, epic `language`, Q6).
   * - e.g. `core.pressed(this, () => this.deal())`
   * - `undefined` for any other.
   * - `onInput`, `onMouseEnter` ... aren't:  they keep up with the person.
   */
  protected pressedHandler(key: string, value: P.ASTNode | undefined): string | undefined {
    if (!PRESS_ATTRIBUTES.test(key) || !(value instanceof P.ASTMethodDefinition)) return undefined
    return `core.pressed(this, ${this.pressedArrow(value)})`
  }

  /** `method`, a person's press, as its arrow:  steps, if it waits, so its action is held (`ActionQueue`). */
  protected pressedArrow(method: P.ASTMethodDefinition): string {
    const outer = this.inPressed
    this.inPressed = true
    try {
      return String(this.write(method))
    } finally {
      this.inPressed = outer
    }
  }

  /**
   * `value`, the listener of an element's own event, `on-ui-closed`, as a live value holding it:  `() => () => this.end()`.
   * - `h()` calls a function it's handed for any attribute but `onXxx`, to find the value:
   *   so a listener written plainly ran as the drawing drew, and the element never got it.
   * - `undefined` for any other.
   */
  protected elementListener(tag: string, key: string, value: P.ASTNode | undefined): string | undefined {
    if (!tag.includes("-") || !key.startsWith("on-") || !(value instanceof P.ASTMethodDefinition)) return undefined
    return `() => ${this.write(value)}`
  }

  /** A function the drawing calls for the value:  `() => this.shortSuit`;  an object literal in parens. */
  ASTJSXLiveValue(node: P.ASTJSXLiveValue): string {
    const looped = this.loopDrawn(node.expression, this.bare(node.expression))
    const value = node.isChild ? this.listChildDrawn(node.expression, looped) : looped
    if (this.project.spotsThatWait.has(node)) return `() => core.whileWaiting(() => ${value})`
    // an if-chain whose conditions wait:  a spot of its own, ONE spinner there meanwhile (`WriterProject.ifsThatWait`)
    if (this.project.ifsThatWait.has(node)) return `() => core.drawWaiting(() => ${value})`
    return unwrapped(node.expression) instanceof P.ASTObjectLiteral ? `() => (${value})` : `() => ${value}`
  }

  /** What's being set, while it's written. */
  private settingNow: P.ASTNode | undefined

  /**
   * What's being set, and each read it's set off, `a`, `a.b` for `a.b.c = ...`, while it's written:
   * never read off with `?.`, which can't go on the left of `=`.
   */
  private settingChain = new Set<P.ASTNode>()

  /**
   * `thing = value`;  set off what may be nothing, `this.trail?.list`, only when that's there:
   * `if (this.trail?.list != null) this.trail.list.asked = value` -- see `setGuard()`.
   */
  protected assigned(thing: P.ASTExpression, value: string): string {
    const written = this.setting(thing)
    const guard = this.setGuard(thing, written)
    return guard === undefined ? `${written} = ${value}` : `if (${guard} != null) ${written} = ${value}`
  }

  /**
   * What `thing` is set off, read, when that read has a `?.` its set can't:  `this.trail?.list`;  else `undefined`.
   * - `written` is `thing` as it's set, its chain read with plain dots (`setting()`):  a read written differently
   *   read through what may be nothing.
   */
  protected setGuard(thing: P.ASTExpression, written: string): string | undefined {
    const target = unwrapped(thing)
    if (!(target instanceof P.ASTPropertyExpression)) return undefined
    const object = unwrapped(target.object)
    if (!(object instanceof P.ASTPropertyExpression || object instanceof P.ASTScopedMethodInvocation)) return undefined
    const read = this.memberObject(target.object)
    return written.startsWith(read) ? undefined : read
  }

  /** `thing`, written as what an assignment sets:  `a.b.c = ...`, never `a?.b.c = ...`. */
  protected setting(thing: P.ASTExpression): string {
    const [previous, previousChain] = [this.settingNow, this.settingChain]
    this.settingNow = thing
    this.settingChain = setChain(thing)
    try {
      return String(this.write(thing))
    } finally {
      this.settingNow = previous
      this.settingChain = previousChain
    }
  }

  /** Is `node` what an assignment sets, or a read it's set off, being written now? */
  protected isSetting(node: P.ASTNode): boolean {
    return this.settingChain.has(node)
  }

  /** Is `node` what an assignment sets itself, being written now? */
  protected isSetTarget(node: P.ASTNode): boolean {
    return this.settingNow === node
  }

  ////////////////
  // ## Settings
  ////////////////

  /**
   * Javascript for each infix operator's meaning (`P.ASTOperator`).
   * - `equals` is `===`:  spell's `is` means the same thing exactly (epic `spanish` P28;  `==` before).
   *   A choice compared to yes or no is bare:  see `comparison()`.
   */
  static OPERATORS: Record<P.ASTOperator, string> = {
    and: "&&",
    or: "||",
    equals: "===",
    "not equals": "!==",
    "exactly equals": "===",
    "not exactly equals": "!==",
    "less than": "<",
    "greater than": ">",
    "at most": "<=",
    "at least": ">=",
    plus: "+",
    minus: "-",
    times: "*",
    "divided by": "/"
  }

  /** Longest `h()` call written on one line, its children included:  see `ASTJSXElement()`. */
  static DRAWING_LINE = 100

  /** Should we `export` top-level vars?  Global toggle -- flip to `false` to disable entirely. */
  static EXPORT_VARS = true
  /**
   * Names of top-level vars that we NEVER export:  `it`, e.g. Mocha's implicit `it`, and spell's numbered `it`s,
   * `it_2`, `it_3`... -- temporaries, not something another file should use.
   */
  static EXPORT_BLACKLIST = /^it(_\d+)?$/
}

/** `group`'s statements, and those of the groups in it, in order. */
function flattened(group: P.ASTStatementGroup): P.ASTNode[] {
  return (group.statements ?? []).flatMap((statement) =>
    statement instanceof P.ASTStatementGroup && !(statement instanceof P.ASTTryCatchBlock)
      ? flattened(statement)
      : [statement]
  )
}

/**
 * Does `node`, a loop (`core.map(list, (item) => {...})`), return a VALUE from inside its body?
 * - Then it's written as a plain loop (`JSWriter.loop()`), so the `return` leaves the function the loop is in:
 *   in a callback it left only the callback, and the getter went on (epic `atmosphere` I6).
 * - A loop inside it counts too, as it's written as a plain loop the same way;  any other function doesn't.
 * - A bare `return` in a loop's body ends that turn only (`continue`):  not this.
 * - Nor the return an inline body is made into (`ASTMethodDefinition`), `for each card: play it`.
 */
function returnsFromLoop(node: P.ASTScopedMethodInvocation): boolean {
  if (!isCoreCall(node) || !P.CORE_LOOPS.has(node.methodName)) return false
  const [, second] = node.args.args ?? []
  const callback = second && unwrapped(second)
  if (!(callback instanceof P.ASTMethodDefinition)) return false
  const visit = (each: unknown): boolean => {
    if (Array.isArray(each)) return each.some(visit)
    if (!(each instanceof P.ASTNode)) return false
    // an inline body, `(card) => card.play()`, is a return its function made:  its own match
    if (each instanceof P.ASTReturnStatement) return !!each.value && each.match !== callback.match
    if (each instanceof P.ASTMethodDefinition) return false
    if (each instanceof P.ASTScopedMethodInvocation && isCoreCall(each) && P.CORE_LOOPS.has(each.methodName)) {
      return returnsFromLoop(each)
    }
    return Object.entries(each).some(([key, value]) => key !== "match" && visit(value))
  }
  return visit(callback.body)
}

/** `text` with each `else` after a block's `}` on the same line, `} else {`, as a person writes it. */
export function elseOnItsLine(text: string): string {
  return text.replace(/\}\n[ \t]*else\b/g, "} else")
}

/**
 * Is `node` one simple statement an `if` may hold without braces?  A return, a set, a call.
 * - Not a new variable:  `if (a) const b = 1` isn't javascript.
 */
function isSimpleStatement(node: P.ASTNode): boolean {
  if (node instanceof P.ASTAssignmentStatement) return !node.isNewVariable
  return node instanceof P.ASTReturnStatement || node instanceof P.ASTExpression
}

/**
 * How tightly each operator binds, javascript's levels:  higher binds tighter.
 * - SEE:  https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Operator_precedence
 */
const PRECEDENCE: Record<P.ASTOperator, number> = {
  or: 3,
  and: 4,
  equals: 8,
  "not equals": 8,
  "exactly equals": 8,
  "not exactly equals": 8,
  "less than": 9,
  "greater than": 9,
  "at most": 9,
  "at least": 9,
  plus: 11,
  minus: 11,
  times: 12,
  "divided by": 12
}

/** `.name`, or `["name"]` if `name` isn't a legal identifier. */
function propertyAccess(name: string): string {
  return jsText.isLegalIdentifier(name) ? `.${name}` : `[${jsText.inQuotes(name, '"')}]`
}

/** `'text'` as `"text"`, when it has no `"` or `\` in it;  anything else as is. */
function doubleQuoted(text: string): string {
  return /^'[^'"\\]*'$/.test(text) ? `"${text.slice(1, -1)}"` : text
}

/** spell's rounding, `round price up`, as javascript says it:  `Math.ceil(price)` -- see `coreCall()`. */
const ROUNDING: Record<string, string> = { round: "round", roundUp: "ceil", roundDown: "floor" }

/** Is `node` drawn as a part of its own (`drawnApart`), or does it hold one? */
function isDrawnApart(node: P.ASTJSXElement): boolean {
  return (
    node.drawnApart === true ||
    (node.children ?? []).some((child) => child instanceof P.ASTJSXElement && isDrawnApart(child))
  )
}

/** `thing` and each read it's set off, as written:  `a.b.c`, `a.b` and `a` (each in its parentheses too). */
function setChain(thing: P.ASTExpression): Set<P.ASTNode> {
  const chain = new Set<P.ASTNode>()
  for (let node: P.ASTExpression | undefined = thing; node;) {
    chain.add(node)
    const inner = unwrapped(node)
    chain.add(inner)
    if (inner instanceof P.ASTPropertyExpression) node = inner.object
    else if (inner instanceof P.ASTScopedMethodInvocation) node = inner.thing
    else node = undefined
  }
  return chain
}

/** An arrow's body that only sets something:  `(a.b = c)`;  a guarded set (`if (...) a.b = c`) in its block. */
function setBody(set: string): string {
  return set.startsWith("if (") ? `{\n${jsText.indented(set)}\n}` : `(${set})`
}
