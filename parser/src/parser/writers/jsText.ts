/**
 * JavaScript's punctuation and wrappers, as plain strings:
 * what `P.JSWriter` (and `TSWriter`) build their output from.
 * - Text only, no AST:  writing a node is `JSWriter`'s job (`list()`, `args()`, `array()` write each item).
 * - Its names are generic (`SPACE`, `COMMA`, `InParens`, `Block` ...):
 *   so the barrel exports it as a namespace, `P.jsText`, never flattened.
 * - Usage:  `P.jsText.InParens({ children })`, `P.jsText.NEWLINE`.
 */

import { escapeRegExp, indented as indentedBy } from "spell/util"

////////////////
// ## Waits
////////////////

/** A wait in parentheses, javascript's or TypeScript's:  `(yield x)`, `(yield* core.waitFor(x))`. */
const WAIT_IN_PARENS = /^\(yield\*? /

/**
 * `text`, a line or a value given back, without the parentheses around a wait that's all of it:
 * `(yield core.pauseFor(20, "msec"))` => `yield core.pauseFor(20, "msec")` -- see `JSWriter.waited()`.
 */
export function withoutWaitParens(text: string): string {
  if (!WAIT_IN_PARENS.test(text) || !text.endsWith(")")) return text
  // only when the first `(` closes at the very end
  let depth = 0
  for (let at = 0; at < text.length; at++) {
    const char = text[at]
    if (char === "(") depth++
    else if (char === ")" && --depth === 0) return at === text.length - 1 ? text.slice(1, -1) : text
    else if (char === '"' || char === "'" || char === "`") at = closingQuote(text, at)
  }
  return text
}

/** Where the quote opened at `at` in `text` closes:  its last character, if it never does. */
function closingQuote(text: string, at: number): number {
  const quote = text[at]
  for (let next = at + 1; next < text.length; next++) {
    if (text[next] === "\\") next++
    else if (text[next] === quote) return next
  }
  return text.length - 1
}

////////////////
// ## Identifiers
////////////////

/** A string legal as a bare (unquoted) JS property name or identifier:  a letter in any script, then letters, digits, `_` or `$`. */
const LEGAL_IDENTIFIER = /^\p{L}[\p{L}\p{M}\d_$]*$/u

/** `true` if `value` can be used as a bare JS property / identifier name, without quoting. */
export function isLegalIdentifier(value: string): boolean {
  return LEGAL_IDENTIFIER.test(value)
}

/**
 * Does `code` use the identifier `name`, as a whole name:  `índice` in `position(índice)`, not in `índices`?
 * - NOT `\b`:  javascript's is ASCII only, so it finds no edge beside `í` or `á`,
 *   and a Spanish name (`índice`, `está`) would never be found (epic `spanish` P28).
 */
export function mentions(code: string, name: string): boolean {
  return new RegExp(`(?<![\\p{L}\\p{M}\\d_$])${escapeRegExp(name)}(?![\\p{L}\\p{M}\\d_$])`, "u").test(code)
}

/** `'name'`:  `name` as a single-quoted JS string, backslashes and quotes escaped. */
export function quoted(name: string): string {
  return `'${name.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`
}

/**
 * `text` as a JS string in `quote`, escaped for it:
 * - `"`:  as `JSON.stringify()` writes it
 * - `'`:  `quoted()`
 * - `` ` ``:  backslashes, back ticks and `${` escaped
 */
export function inQuotes(text: string, quote: '"' | "'" | "`"): string {
  if (quote === '"') return JSON.stringify(text)
  if (quote === "'") return quoted(text)
  return `\`${text.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${")}\``
}

/**
 * `written`, a text as its source spelled it, quotes included, on one line:  each line break is a `\n`.
 * - An attribute may run over several lines, and a line break inside `"..."` isn't javascript.
 * - An escape it already has stays whole, and a backtick-quoted text as is:  line breaks are legal there.
 */
export function lineBreaksEscaped(written: string): string {
  if (written.startsWith("`")) return written
  return written.replace(/\\[^]|\r?\n/g, (found) => (found.startsWith("\\") ? found : "\\n"))
}

////////////////
// ## Whitespace & Delimiters
////////////////

/** A single space. */
export const SPACE = " "
/**
 * A single indent -- 2 spaces, NEVER a tab:  compiled spell should read as hand-written javascript.
 * - Combined with `NEWLINE` below to build `INDENTED_NEWLINE`.
 */
export const INDENT = "  "
/** A newline, as a list delimiter. */
export const NEWLINE = "\n"
/** A newline followed by an indent -- delimiter for wrapped / indented lists. */
export const INDENTED_NEWLINE = `${NEWLINE}${INDENT}`

/** A statement's first character that javascript would read as going on from the line above:  `(`, `[` or a backtick. */
const CONTINUES_LINE_ABOVE = /^[([`]/

/**
 * `code`, a statement on a line of its own, safe with no semicolon on the line above:
 * one starting with `(`, `[` or a backtick gets a `;` first.
 * - Why:  with no semicolons, javascript reads `core.clear(tasks)` then `[a, b].forEach(...)` as ONE call,
 *   `core.clear(tasks)[a, b]...` -- "is not a function" as it runs (epic `language` T61).
 * - The usual javascript style without semicolons does the same.
 * - A line that's only a wait drops its parentheses (`withoutWaitParens()`).
 */
export function statement(_code: string): string {
  // a line that's only a wait needs no parentheses:  `yield core.pauseFor(1, "seconds")`
  const code = withoutWaitParens(_code)
  return CONTINUES_LINE_ABOVE.test(code) ? `;${code}` : code
}

/** `text` with every non-blank line indented once. */
export function indented(text: string): string {
  return indentedBy(text, INDENT)
}

/** A comma, as a list delimiter. */
export const COMMA = ","
/** A comma and then a space, as a list delimiter. */
export const SPACED_COMMA = `${COMMA}${SPACE}`
/** A comma and then a newline, as a list delimiter. */
export const INDENTED_COMMA = `${COMMA}${NEWLINE}`

////////////////
// ## Parens
////////////////

/** Opening paren. */
export const LEFT_PAREN = "("
/** Closing paren. */
export const RIGHT_PAREN = ")"
/** `()` -- returned by `InParens` when there's nothing to wrap. */
export const EMPTY_PARENS = `${LEFT_PAREN}${RIGHT_PAREN}`
/**
 * Surround `children` in parens.
 * - `wrap`:  newline-delimited, and indents every line of `children` by one `INDENT`.
 * - `space`:  single-space delimiter instead -- ignored if `wrap`.
 * - Returns `EMPTY_PARENS` if `children` is `null` / empty, so a zero-arg call needs no special case.
 */
export const InParens = ({
  children = "",
  wrap = false,
  space = false
}: {
  children?: string
  wrap?: boolean
  space?: boolean
}): string => {
  if (children == null || children === "") return EMPTY_PARENS
  const delimiter = (wrap && NEWLINE) || (space && SPACE) || ""
  if (wrap) children = children.split(NEWLINE).join(INDENTED_NEWLINE)
  return `${LEFT_PAREN}${delimiter}${children}${delimiter}${RIGHT_PAREN}`
}

////////////////
// ## Quotes
////////////////

/** Double quote. */
export const DOUBLE_QUOTE = '"'
/**
 * Surround `children` in double quotes.
 * - NOTE: unlike `InParens` / `InCurlies` / `InSquareBrackets`, doesn't special-case empty `children` --
 *   always writes both quotes.
 */
export const InDoubleQuotes = ({ children = "" }: { children?: string }): string => {
  return `${DOUBLE_QUOTE}${children}${DOUBLE_QUOTE}`
}

/** Single quote. */
export const SINGLE_QUOTE = "'"
/** Surround `children` in single quotes.  See `InDoubleQuotes` NOTE re: empty `children`. */
export const InSingleQuotes = ({ children = "" }: { children?: string }): string => {
  return `${SINGLE_QUOTE}${children}${SINGLE_QUOTE}`
}

/** Back tick. */
export const BACK_TICK = "`"
/** Surround `children` in back ticks.  See `InDoubleQuotes` NOTE re: empty `children`. */
export const InBackTicks = ({ children = "" }: { children?: string }): string => {
  return `${BACK_TICK}${children}${BACK_TICK}`
}
/** Surround `children` in triple back ticks, e.g. for a fenced code block. */
export const InTripleBackTicks = ({ children = "" }: { children?: string }): string => {
  return `${BACK_TICK}${BACK_TICK}${BACK_TICK}${children}${BACK_TICK}${BACK_TICK}${BACK_TICK}`
}

////////////////
// ## Curly Brackets & Blocks
////////////////

/** Opening curly brace. */
export const LEFT_CURLY = "{"
/** Closing curly brace. */
export const RIGHT_CURLY = "}"
/** `{}` -- returned by `InCurlies` when there's nothing to wrap. */
export const EMPTY_BLOCK = `${LEFT_CURLY}${RIGHT_CURLY}`
/**
 * Surround `children` in curly brackets.
 * - `wrap`:  newline-delimited, and indents every line of `children` by one `INDENT`.
 * - `space`:  single-space delimiter instead -- ignored if `wrap`.
 * - Returns `EMPTY_BLOCK` if `children` is `null` / empty.
 */
export const InCurlies = ({
  children = "",
  wrap = false,
  space = false
}: {
  children?: string
  wrap?: boolean
  space?: boolean
}): string => {
  if (children == null || children === "") return EMPTY_BLOCK
  const delimiter = (wrap && NEWLINE) || (space && SPACE) || ""
  if (wrap) children = `${INDENT}${children.split(NEWLINE).join(INDENTED_NEWLINE)}`
  return `${LEFT_CURLY}${delimiter}${children}${delimiter}${RIGHT_CURLY}`
}

/**
 * A block surrounded by curlies -- thin wrapper over `InCurlies` for statement / object bodies.
 * - `space` defaults to `!wrap`:  a single-line block gets spaced curlies.
 *   A wrapped one doesn't need them, since the newlines already separate content from the braces.
 */
export const Block = ({
  children = "",
  wrap = false,
  space = !wrap
}: {
  children?: string
  wrap?: boolean
  space?: boolean
}): string => {
  return InCurlies({ wrap, space, children })
}

////////////////
// ## Square Brackets
////////////////

/** Opening square bracket. */
export const LEFT_SQUARE_BRACKET = "["
/** Closing square bracket. */
export const RIGHT_SQUARE_BRACKET = "]"
/** `[]` -- returned by `InSquareBrackets` when there's nothing to wrap. */
export const EMPTY_ARRAY = `${LEFT_SQUARE_BRACKET}${RIGHT_SQUARE_BRACKET}`
/**
 * Surround `children` in square brackets.
 * - `wrap`:  newline-delimited, and indents every line of `children` by one `INDENT`.
 * - `space`:  single-space delimiter instead -- ignored if `wrap`.
 * - Returns `EMPTY_ARRAY` if `children` is `null` / empty.
 */
export const InSquareBrackets = ({
  children = "",
  wrap = false,
  space = false
}: {
  children?: string
  wrap?: boolean
  space?: boolean
}): string => {
  if (children == null || children === "") return EMPTY_ARRAY
  const delimiter = (wrap && NEWLINE) || (space && SPACE) || ""
  if (wrap) children = `${INDENT}${children.split(NEWLINE).join(INDENTED_NEWLINE)}`
  return `${LEFT_SQUARE_BRACKET}${delimiter}${children}${delimiter}${RIGHT_SQUARE_BRACKET}`
}
