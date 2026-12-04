import { P } from "spell/parser/parser"

/**
 * What the javascript writers (`P.JSWriter`, `TSWriter`) read off a spell tree:  pure helpers, nothing written.
 * - What a node is (`isCoreCall()`, `isTight()` ...)
 * - What a datatype is, as `JSWriter.kindOf()` says it
 * - The `core` helpers both writers say their own way
 * - How an element's attribute is named on the page (`attributeName()`)
 * - Not in the barrel:  the writers' own.
 */

/** `node` without the parentheses around it. */
export function unwrapped(node: P.ASTExpression): P.ASTExpression {
  while (node instanceof P.ASTParenthesizedExpression) node = node.expression
  return node
}

/** Spell's name for an event, as `core.send()` keys it:  `Card Flipped` => `card-flipped`. */
export function eventKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
}

/** The text `node` says, written out (`"integer"`) -- `undefined` if it isn't text written out. */
export function textValue(node: P.ASTExpression | undefined): string | undefined {
  const inner = node && unwrapped(node)
  if (inner instanceof P.ASTStringLiteral) return inner.value
  if (inner instanceof P.ASTConstantExpression) return String(inner.value)
  if (!(inner instanceof P.ASTQuotedExpression)) return undefined
  const quoted = inner.expression
  return quoted instanceof P.ASTLiteral ? String(quoted.value) : undefined
}

/** Does `node` bind at least as tightly as `.`, so nothing needs parentheses around it?  A name, a read, a call ... */
export function isTight(node: P.ASTExpression): boolean {
  return !(
    node instanceof P.ASTInfixExpression ||
    node instanceof P.ASTTernaryExpression ||
    node instanceof P.ASTNotExpression ||
    node instanceof P.ASTAwaitExpression ||
    node instanceof P.ASTMethodDefinition ||
    node instanceof P.ASTNewInstanceExpression ||
    node instanceof P.ASTJSXElement
  )
}

/** Is `node` a `core` method's result, maybe in parens?  `@spell/core` types those `unknown`. */
export function isCoreCall(node: P.ASTNode): boolean {
  while (node instanceof P.ASTParenthesizedExpression) node = node.expression
  return node instanceof P.ASTScopedMethodInvocation && node.thing instanceof P.ASTCoreExpression
}

/**
 * A read of a place's things, each `core` call it compiles to by where its type comes in:  `every recipe` is
 * `core.savedThings(Recipe)`, `, sorted by the order` `core.savedThingsSortedBy(this.order, Recipe)`,
 * `, matching its searches` `core.savedThingsMatching(this.searches, this.order, Recipe)`.
 * - Its query comes next, then how it's read (`"as drawn"`, `"looks through"`):  `core.savedThings()`'s `how`.
 */
const PLACE_READ_TYPE_AT: Readonly<Record<string, number>> = {
  savedThings: 0,
  savedThingsSortedBy: 1,
  savedThingsMatching: 2
}

/**
 * `node`, maybe awaited or in parens, if it's a read of a place's things that says nothing of how it's read --
 * `core.savedThings(Recipe)`, sorted or matching too:  what a drawing may read a page at a time (`readSaying()`).
 * - `undefined` for anything else, or one that says how (`"looks through"`, `the first 8 jobs where ...`).
 */
export function plainPlaceRead(node: P.ASTNode | undefined): P.ASTCoreMethodInvocation | undefined {
  while (node instanceof P.ASTParenthesizedExpression || node instanceof P.ASTAwaitExpression) node = node.expression
  if (!(node instanceof P.ASTCoreMethodInvocation)) return undefined
  const typeAt = PLACE_READ_TYPE_AT[node.methodName]
  if (typeAt === undefined) return undefined
  return (node.args?.args?.length ?? 0) > typeAt + 2 ? undefined : node
}

/**
 * The read `method` answers with, if all it does is a `plainPlaceRead()`:  a getter `its "rows" is every recipe`,
 * `{ return core.savedThings(Recipe) }`, which a drawing may read a page at a time (`JSWriter.waitedGetter()`).
 */
export function placeReadOf(method: P.ASTMethodDefinition): P.ASTCoreMethodInvocation | undefined {
  const lines = (method.body?.statements ?? []).filter(
    (line) => !(line instanceof P.ASTComment) && !(line instanceof P.ASTBlankLine)
  )
  const [only] = lines
  return lines.length === 1 && only instanceof P.ASTReturnStatement ? plainPlaceRead(only.value) : undefined
}

/**
 * `read`, one `plainPlaceRead()` gave, saying how it's read:  `how`, its query `{}` if it had none --
 * `core.savedThings(Recipe, {}, "as drawn")`.
 * - A new call:  `read` stays as it was.
 */
export function readSaying(read: P.ASTCoreMethodInvocation, how: P.ASTExpression): P.ASTCoreMethodInvocation {
  const { match, methodName } = read
  const typeAt = PLACE_READ_TYPE_AT[methodName]!
  const args = [...((read.args?.args ?? []) as P.ASTExpression[])]
  if (args.length < typeAt + 2) args[typeAt + 1] = new P.ASTObjectLiteral(match, { properties: [] })
  return new P.ASTCoreMethodInvocation(match, { methodName, args: [...args, how] })
}

/**
 * What a loop's function does each turn, written as a plain loop (`for (const card of ...)`, `for card in ...`):
 * its body -- but an inline one that's a lone `return x` is `x`, a statement.
 * - `play each card in the discard pile` is `(card) => card.play()`:  in a loop, that `return` would end the
 *   whole method after the first card (epic `language` I193).
 */
export function loopBody(method: P.ASTMethodDefinition): P.ASTStatementBlock | P.ASTNode {
  const [only, ...rest] = method.body.statements ?? []
  if (!method.inline || rest.length || !(only instanceof P.ASTReturnStatement) || !only.value) return method.body
  return only.value
}

/** Is `node` a loop's answer, `core.map(...)`, maybe in parens? */
export function isLoopCall(node: P.ASTNode): boolean {
  while (node instanceof P.ASTParenthesizedExpression) node = node.expression
  return isCoreCall(node) && (node as P.ASTScopedMethodInvocation).methodName === "map"
}

/** The text object literal `object` holds under `name`:  `{ name: "x" }`, a string it wrote out or one written as code. */
export function objectText(object: P.ASTObjectLiteral, name: string): string | undefined {
  for (const property of object.properties ?? []) {
    if (!(property instanceof P.ASTObjectLiteralProperty) || property.property.value !== name) continue
    if (!(property.value instanceof P.ASTStringLiteral)) return undefined
    const { value, quote } = property.value
    return quote ? value : (JSON.parse(value) as string)
  }
  return undefined
}

/** Is `node` the number `value` written out, e.g. `-1`? */
export function isNumber(node: P.ASTExpression | undefined, value: number): boolean {
  const inner = node && unwrapped(node)
  return inner instanceof P.ASTNumericLiteral && Number(inner.value) === value
}

/** Is `value` member `name` read off something, e.g. `the name of the pile` for `name`? */
export function readsMember(value: P.ASTExpression, name: string): boolean {
  const inner = unwrapped(value)
  return inner instanceof P.ASTPropertyExpression && inner.property.value === name
}

/** The one kind in `kinds`, e.g. `"text"` -- `undefined` if there's more than one, or one can't be told. */
export function alike(kinds: Set<string | undefined>): string | undefined {
  const [kind] = kinds
  return kinds.size === 1 ? kind : undefined
}

/**
 * What a new list says it holds:  `a new list of piles` => `new List({ instanceType: "Pile" })` => `"Pile"`.
 * - `undefined` for a list that doesn't say, or anything else made.
 */
export function newListItemName(node: P.ASTNewInstanceExpression): string | undefined {
  if (node.type.name !== "List") return undefined
  const itemType = node.props?.properties.find(
    (property): property is P.ASTObjectLiteralProperty =>
      property instanceof P.ASTObjectLiteralProperty && property.property.value === "instanceType"
  )?.value
  return itemType instanceof P.ASTStringLiteral && itemType.quote ? itemType.value : undefined
}

////////////////
// ## Kinds of value
////////////////

/**
 * What a value of spell's `datatype` is, as `JSWriter.kindOf()` says it, e.g. a variable's, a method's.
 * - `undefined` for a list:  it may be a `List` or an array.
 */
export function kindFromDatatype(datatype: P.Datatype | RegExpConstructor | undefined): string | undefined {
  if (typeof datatype !== "string" || !datatype || datatype.startsWith("list")) return undefined
  if (datatype === "text" || datatype === "letter") return "text"
  if (datatype === "number" || datatype === "integer") return "number"
  if (datatype === "choice") return "choice"
  return /^\p{Lu}/u.test(datatype) ? datatype : undefined
}

/**
 * What a PROPERTY declared as spell's `datatype` holds, as `JSWriter.kindOf()` says it:
 * as `kindFromDatatype()`, plus the class spell's own `thing`, `app` and `date` are (`Thing`, `App`, `Date`).
 * - `undefined` for nothing, a list, or a name that isn't a class's.
 */
export function kindOfType(datatype: P.Datatype | RegExpConstructor | undefined): string | undefined {
  if (typeof datatype !== "string" || !datatype || datatype.startsWith("list")) return undefined
  if (Object.hasOwn(BUILT_IN_KINDS, datatype)) return BUILT_IN_KINDS[datatype as P.Datatype]
  return /^\p{Lu}[\p{L}\p{M}\d_]*$/u.test(datatype) ? datatype : undefined
}

/** Is `datatype` one spell knows:  built in, a list, or a type in PascalCase?  See `kindOfType()`. */
export function isKnownType(datatype: P.Datatype | RegExpConstructor | undefined): boolean {
  if (typeof datatype !== "string" || !datatype) return false
  return (
    datatype.startsWith("list") ||
    Object.hasOwn(BUILT_IN_KINDS, datatype) ||
    /^\p{Lu}[\p{L}\p{M}\d_$]*$/u.test(datatype)
  )
}

/** What each of spell's built-in datatypes holds, as `kindOfType()` says it. */
const BUILT_IN_KINDS: Record<P.Datatype, string | undefined> = {
  text: "text",
  letter: "text",
  number: "number",
  integer: "number",
  choice: "choice",
  date: "Date",
  nothing: undefined,
  thing: "Thing",
  app: "App",
  list: undefined
}

////////////////
// ## `core` helpers
////////////////

/**
 * A `core` helper written with an operator, which needs parentheses as an operand:  see `JSWriter.tight()`.
 * - Test it on `topLevelOf()` the text:  an `===` inside a callback, `core.filter(xs, (x) => x === y)`, isn't one.
 */
export const LOOSE_CORE_CALL = /^!|^typeof |\s(?:===|!==|instanceof)\s/

/** A drawing's attributes that are a person's press, a handler written `core.pressed(...)`:  `JSWriter.pressedHandler()`. */
export const PRESS_ATTRIBUTES = /^on(?:Click|DoubleClick|Dblclick|ContextMenu|Auxclick)$/i

/**
 * `text`, a piece of code, without what's inside its brackets:  its top level,
 * e.g. `core.filter` for `core.filter(xs, (x) => x === y)`.
 * - Brackets inside quotes count too:  only for a quick look, as `LOOSE_CORE_CALL`'s.
 */
export function topLevelOf(text: string): string {
  let depth = 0
  let top = ""
  for (const char of text) {
    if (OPENERS.includes(char)) depth++
    if (depth === 0) top += char
    if (CLOSERS.includes(char)) depth = Math.max(0, depth - 1)
  }
  return top
}

/** Brackets that open and close a nested piece of code -- see `topLevelOf()`. */
const OPENERS = "([{"
const CLOSERS = ")]}"

/** Spell's events, through `@spell/core`'s own `on()`, `trigger()` ... -- see `JSWriter.eventCall()`. */
export const EVENTS = new Set(["on", "off", "once", "trigger", "send"])

/** `core` helpers worth importing by name, e.g. `positionOf(Card.Ranks, this.rank)`. */
export const IMPORTED_HELPERS = new Set(["positionOf"])

/** `@spell/core`'s template tags, imported by name, e.g. `css` for a view type's style sheet. */
export const TEMPLATE_TAGS = new Set(["css"])

////////////////
// ## Drawing
////////////////

/**
 * The page's name for attribute `name` of element `tag`, as both writers write it.
 * - `holdsObject`:  may its value hold an object (`ProgramWriter.mayHoldObject()`)?
 * - `className` => `class`, `htmlFor` => `for`
 * - a camelCase attribute of an HTML tag, lowercased:  `colSpan` => `colspan`
 * - on a tag with a dash (`<ui-form>`), a value that may hold an object is a PROPERTY,
 *   `prop:value`:  an attribute holds only text, and `prop:` keeps it out of server-rendered HTML.
 *   - Text, a number or yes / no that can change stays a plain name, `selected={...}`:
 *     our elements take it as their attribute, and a server render shows it (epic `solid-17`, J12 B).
 *   - A handler (`onClick`), a dashed name (`aria-label`) and `ATTRIBUTES_ONLY` stay attributes.
 * - Decided when it compiles.
 *   Before epic `output-targets` P20, compiled javascript drew with `@spell/core`'s `element()` (now deprecated),
 *   which decided it as it drew.
 */
export function attributeName(tag: string, name: string, holdsObject: boolean): string {
  if (name === "className") return "class"
  if (name === "htmlFor") return "for"
  if (tag.includes("-")) {
    const isProperty = !name.startsWith("on") && !name.includes("-") && !ATTRIBUTES_ONLY.has(name)
    return isProperty && holdsObject ? `prop:${name}` : name
  }
  if (!name.startsWith("on") && /\p{Ll}\p{Lu}/u.test(name)) return name.toLowerCase()
  return name
}

/** The kinds of value an attribute holds as it is, as `ProgramWriter.kindOf()` says them:  see `attributeName()`. */
export const PLAIN_KINDS: ReadonlySet<string> = new Set(["text", "number", "choice"])

/** What stays an attribute on a tag with a dash, whatever its value:  see `attributeName()`. */
export const ATTRIBUTES_ONLY = new Set(["class", "className", "style", "id", "slot", "part"])

////////////////
// ## Modules
////////////////

/** An import from another project:  `import { Card, play_it as play } from "@spell/project/..."`. */
export const PROJECT_IMPORT = /^import \{ ([^}]*) \} from "(@spell\/project\/[^"]*)"$/gm

/** The import from `@spell/core`:  `import { core, Thing, List, App, h } from "@spell/core"`. */
export const CORE_IMPORT = /^import \{ ([^}]*) \} from "@spell\/core"$/m

/**
 * `code` with its `@spell/core` import naming only the spell classes the rest of it uses,
 * e.g. no `Page` in a program with no page (epic `elemental-spell` I2).
 * - Every program's header names them all (`SP.SpellProject.importsOf()`):  it's written before the code is.
 * - A class is used when its name is a word of the rest of `code`:  one a comment names is kept, harmlessly.
 * - `core` and the helpers stay:  `JSWriter.module()` adds a helper only when the code calls it.
 */
export function withUsedCoreClasses(code: string): string {
  const classes = new Set(Object.values(P.BUILT_IN_CLASS_NAMES))
  return code.replace(CORE_IMPORT, (_line, imported: string) => {
    const rest = code.replace(CORE_IMPORT, "")
    const used = imported.split(/,\s*/).filter((name) => !classes.has(name) || new RegExp(`\\b${name}\\b`).test(rest))
    return `import { ${used.join(", ")} } from "@spell/core"`
  })
}

/**
 * Each class `code` imports from another project, by its name here => [its module, its name there],
 * e.g. `Card` => `["@spell/project/owen@spell/cards", "Card"]`.
 */
export function importedClasses(code: string): Map<string, [string, string]> {
  const imported = new Map<string, [string, string]>()
  for (const [, names, from] of code.matchAll(PROJECT_IMPORT)) {
    for (const name of names!.split(/,\s*/)) {
      const [there, here = there] = name.split(/\s+as\s+/) as [string, string?]
      if (/^\p{Lu}/u.test(there)) imported.set(here, [from!, there])
    }
  }
  return imported
}

/**
 * The project view class `node` is in, as its `static elementTag = core.defineElement(this, "Solitaire")`
 * names it, e.g. `Solitaire` -- `undefined` for a class that isn't drawable (epic `drawable-thing` P10).
 */
export function elementProjectOf(node: P.ASTClassDeclaration): string | undefined {
  for (const member of node.members ?? []) {
    const project = elementTagProject(member)
    if (project !== undefined) return project
  }
  return undefined
}

/**
 * The project `member` names, when it's a view class's `static elementTag = core.defineElement(this, "...")`:
 * the line the page defines the type's element from -- `undefined` for any other member.
 * - Javascript's own, written as it is:  a target with no page of its own leaves it out (Python's program side).
 */
export function elementTagProject(member: P.ASTNode): string | undefined {
  const found = defineElementOf(member)
  return found ? (JSON.parse(found[1]!) as string) : undefined
}

/**
 * The tag's own word view class `node` names, when it isn't the class's:  `App` for an app's
 * `core.defineElement(this, "Solitaire", "App")`, its tag `<solitaire-app>` -- `undefined` for any other class.
 */
export function elementNameOf(node: P.ASTClassDeclaration): string | undefined {
  for (const member of node.members ?? []) {
    if (defineElementOf(member)) return elementTagName(member)
  }
  return undefined
}

/**
 * The tag's own word `member` names, when it's a view class's `static elementTag = core.defineElement(...)` naming
 * one:  `App` for `core.defineElement(this, "Solitaire", "App")` -- `undefined` for any other member.
 */
export function elementTagName(member: P.ASTNode): string | undefined {
  const name = defineElementOf(member)?.[2]
  return name === undefined ? undefined : (JSON.parse(name) as string)
}

/**
 * A view class's `core.defineElement(this, "<project>")` call `written`, naming its tag's own word `name`:
 * `core.defineElement(this, "Solitaire", "StockPile")` -- as written, when it names one already, or isn't one.
 * - For a class written under another name (`STOCK_PILE`, a naming map's):  its tag stays the type's,
 *   `<solitaire-stock-pile>`, as a drawing's bare `<stock-pile>` names it.
 */
export function withElementName(written: string, name: string): string {
  const found = DEFINE_ELEMENT.exec(written)
  if (!found || found[2] !== undefined) return written
  return `core.defineElement(this, ${found[1]}, ${JSON.stringify(name)})`
}

/** `member`'s `core.defineElement(...)`, matched by `DEFINE_ELEMENT` -- `undefined` for any other member. */
function defineElementOf(member: P.ASTNode): RegExpExecArray | undefined {
  if (!(member instanceof P.ASTStaticDefinition) || member.name !== "elementTag") return undefined
  return (member.value instanceof P.ASTStringLiteral && DEFINE_ELEMENT.exec(member.value.value)) || undefined
}

/** What a view class's `elementTag` is:  `core.defineElement(this, "<project>")`, or `(this, "<project>", "<name>")`. */
const DEFINE_ELEMENT = /^core\.defineElement\(this, ("(?:[^"\\]|\\.)*")(?:, ("(?:[^"\\]|\\.)*"))?\)$/
