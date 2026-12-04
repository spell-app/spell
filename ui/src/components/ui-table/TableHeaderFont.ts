import type { UIT } from "spell/ui/core"

/** The custom properties a table's header cells read for their letters (`UITable.css`, "Headers"). */
const WEIGHT = "--_table-header-font-weight"
const STYLE = "--_table-header-font-style"
const FAMILY = "--_table-header-font-family"
const CASE = "--_table-header-text-transform"
const LINE = "--_table-header-text-decoration"
const SIZE = "--_table-header-font-size"
const LINE_HEIGHT = "--_table-header-line-height"

/** A size in the shared `font`, in pixels:  `11`, or with its line height, `11/16`. */
const FONT_SIZE = /^(\d+(?:\.\d+)?)(?:\/(\d+(?:\.\d+)?))?$/

/** The words that name a family, in the order the first written wins (as `reset.css` has them), and what each is. */
const FAMILIES: ReadonlyArray<readonly [UIT.FontWord, string]> = [
  ["code", "var(--ui-font-family-mono)"],
  ["headline", "var(--ui-font-family-heading)"],
  ["subhead", "var(--ui-font-family-subhead)"],
  ["serif", "var(--ui-font-family-serif)"],
  ["sans-serif", "var(--ui-font-family-sans)"],
  ["typewriter", "var(--ui-font-family-typewriter)"]
]

/****************
 * ### `TableHeaderFont`
 * A table's `header-font` (`<ui-table header-font="typewriter all-caps 11">`):  the shared `font`'s words, for its
 * header cells' letters alone, as the custom properties its sheet reads on them (`UITable.css`, "Headers").
 * - Every header cell reads them:  a native table's `th`s in its `thead`, a header row's `<ui-cell>`s, and so a
 *   list's head.  The body keeps its own letters.
 * - Written on the table's DOM element, where its cells inherit them.
 * - The words as the shared `font` takes them (`UIComponent.fontStates`, `reset.css`):  a weight, `italic`, a family
 *   (one at a time:  `code`, then `headline`, `subhead`, `serif`, `sans-serif`, `typewriter`), a case, a line;  and a
 *   size in pixels, `11`, or with its line height, `11/16`.  `highlight`, `subscript` and `superscript` draw nothing
 *   on a header.
 * - STATIC and instance-free:  pure work on the words.
 ****************/
export class TableHeaderFont {
  /** Every custom property `tokensOf()` may set:  what a change of words clears first. */
  static readonly TOKENS: readonly string[] = [WEIGHT, STYLE, FAMILY, CASE, LINE, SIZE, LINE_HEIGHT]

  /** The custom properties `words` set, by name;  none for no words. */
  static tokensOf(words: string | undefined): Record<string, string> {
    const written = new Set((words ?? "").split(/\s+/).filter(Boolean))
    const tokens: Record<string, string> = {}
    if (written.has("heavy")) tokens[WEIGHT] = "var(--ui-font-weight-heavy)"
    else if (written.has("bold")) tokens[WEIGHT] = "var(--ui-font-weight-bold)"
    if (written.has("italic")) tokens[STYLE] = "italic"
    const family = FAMILIES.find(([word]) => written.has(word))
    if (family) tokens[FAMILY] = family[1]
    if (written.has("all-caps")) tokens[CASE] = "uppercase"
    else if (written.has("title-caps")) tokens[CASE] = "capitalize"
    if (written.has("strikethrough")) tokens[LINE] = "line-through"
    else if (written.has("underline")) tokens[LINE] = "underline 0.06em"
    const size = [...written].map((word) => FONT_SIZE.exec(word)).find(Boolean)
    if (size) {
      tokens[SIZE] = `${size[1]}px`
      if (size[2]) tokens[LINE_HEIGHT] = `${size[2]}px`
    }
    return tokens
  }
}
