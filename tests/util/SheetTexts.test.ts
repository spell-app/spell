import { describe, expect, test } from "vite-plus/test"

import { SHEET_TEXTS_KEY, SheetTexts } from "spell/util/SheetTexts"

/** The text each constructed sheet was made from, in ONE table per page (epic `solid-2-final` P36). */
describe("SheetTexts", () => {
  test("keeps each sheet's text, in the page's one table a headless page's own script reads too", () => {
    const sheet = {} as CSSStyleSheet
    expect(SheetTexts.of(sheet)).toBeUndefined()
    SheetTexts.remember(sheet, ".a { border: var(--x) }")
    expect(SheetTexts.of(sheet)).toBe(".a { border: var(--x) }")
    const table = (globalThis as { [SHEET_TEXTS_KEY]?: WeakMap<CSSStyleSheet, string> })[SHEET_TEXTS_KEY]
    expect(table?.get(sheet)).toBe(".a { border: var(--x) }")
    expect(SHEET_TEXTS_KEY).toBe(Symbol.for("spell:sheet-texts"))
  })
})
