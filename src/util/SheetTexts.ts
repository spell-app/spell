/**
 * The CSS text each constructed sheet on a page was made from, kept beside it (epic `solid-2-final` P36):
 * so a page drawn on the server can link a file of it in the sheet's stead (`siteCapture.ts`, the app's).
 * - Why not read the sheet back:  its `cssRules` don't give it whole (a shorthand of `var()`s, `border: var(--x)`,
 *   reads as empty longhands).
 * - ONE table per page, on `globalThis` (`SHEET_TEXTS_KEY`), shared by every bundle that makes sheets:
 *   Spell UI's styles (`Styles.register()`) and the app's runner sheets (`shadowStyles()`).
 * - A `WeakMap`:  a sheet let go takes its text with it.
 * - Plain DOM types, no imports:  any bundle may take it.
 */
export const SheetTexts = {
  /** Keep `text` as what `sheet` was made from:  after `sheet.replaceSync(text)`. */
  remember(sheet: CSSStyleSheet, text: string): void {
    table().set(sheet, text)
  },

  /** What `sheet` was made from:  `undefined` for a sheet no one told it of. */
  of(sheet: CSSStyleSheet): string | undefined {
    return table().get(sheet)
  }
}

/** Where the page's table is, on `globalThis`:  the same key in every bundle, and in a headless page's own script. */
export const SHEET_TEXTS_KEY = Symbol.for("spell:sheet-texts")

/** The page's one table, made on first use. */
function table(): WeakMap<CSSStyleSheet, string> {
  const page = globalThis as { [SHEET_TEXTS_KEY]?: WeakMap<CSSStyleSheet, string> }
  return (page[SHEET_TEXTS_KEY] ??= new WeakMap())
}
