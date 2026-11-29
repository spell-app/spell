import { createRequire } from "node:module"
import type { AxeResults } from "axe-core"
import { chromium, type Browser, type Page } from "playwright"
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test"

import { A11y } from "spell/test-helpers/A11y"
import { CodeEditor, EDITOR, SERVING } from "./runningEditor"

/**
 * The editor's accessibility (epic `solid-2-final` P29):  axe over the whole editor, on Solitaire, in Edit.
 * - Every rule axe has, at every impact, open shadow roots included:  an editor change that breaks accessibility
 *   fails here, as a Spell UI element's example fails its own family's test (`A11y.check()`).
 * - Light and dark:  a colour too faint shows in one scheme only.
 * - The code pane:  named, and ringed when Tab brings the focus in (never on a click).
 * - Forced colours (Windows High Contrast):  what a fill or a shadow marked is drawn as an outline instead.
 * - axe's own browser build, put in the page:  `A11y.check()` runs inside a test's page with its `expect`, so this
 *   asks axe in the editor's page and fails with `A11y.format()`'s list.
 * - Needs this checkout's editor running:  `spell server start all`.
 *   Skips itself when it isn't, as in CI, where nothing serves the editor.
 * - Headless Playwright, never a real browser window.
 */
describe.skipIf(!SERVING)("the editor's accessibility", { timeout: 240_000 }, () => {
  let browser: Browser

  beforeAll(async () => {
    browser = await chromium.launch()
  })

  afterAll(async () => {
    await browser?.close()
  })

  /** Solitaire in Edit, in `scheme`, (`forcedColors`:  Windows High Contrast) drawn and settled. */
  async function solitaireInEdit(options: { scheme: "light" | "dark"; forcedColors?: "active" }): Promise<Page> {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: options.scheme,
      forcedColors: options.forcedColors ?? "none"
    })
    const page = await context.newPage()
    await page.goto(`${EDITOR}edit/@spell/examples/Solitaire`, { timeout: 120_000 })
    await new CodeEditor(page).shown(120_000)
    await page.waitForSelector("solitaire-card", { timeout: 60_000 })
    await page.waitForSelector(".ModeTools ui-item:state(ready)", { state: "attached", timeout: 30_000 })
    // the panes' last fonts, icons and fades
    await page.waitForTimeout(SETTLE_MS)
    return page
  }

  /** axe's violations on `page`, every rule:  axe's browser build put in the page first. */
  async function violationsOn(page: Page): Promise<AxeResults["violations"]> {
    await page.addScriptTag({ path: AXE() })
    return page.evaluate(async () => {
      const axe = (window as unknown as { axe: typeof import("axe-core") }).axe
      const results = await axe.run(document, { resultTypes: ["violations"] })
      // what `A11y.format()` reads, as plain data out of the page
      return results.violations.map(({ id, impact, help, helpUrl, nodes }) => ({
        id,
        impact,
        help,
        helpUrl,
        nodes: nodes.map(({ target, failureSummary, html }) => ({ target, failureSummary, html }))
      })) as unknown as AxeResults["violations"]
    })
  }

  test.each(["light", "dark"] as const)("axe finds nothing wrong in the editor (%s)", async (scheme) => {
    const page = await solitaireInEdit({ scheme })
    try {
      const violations = await violationsOn(page)
      expect(violations.length, A11y.format(violations)).toBe(0)
    } finally {
      await page.context().close()
    }
  })

  test("the code pane is named, and ringed when Tab brings the focus in, never on a click", async () => {
    const page = await solitaireInEdit({ scheme: "light" })
    try {
      const content = page.locator(".InputEditor .cm-content").first()
      expect(await content.getAttribute("aria-label")).toBe("Code")
      const ring = () =>
        page.evaluate(() => {
          const editor = document.querySelector<HTMLElement>(".InputEditor .cm-editor")!
          return {
            focused: editor.contains(document.activeElement),
            ringed: editor.classList.contains("cm-keyboard-focus"),
            outline: getComputedStyle(editor).outlineStyle
          }
        })
      // a click:  focused, no ring (CodeMirror's own faint dotted edge, as before)
      await page.locator(".InputEditor .cm-line").nth(2).click()
      expect(await ring()).toEqual({ focused: true, ringed: false, outline: "dotted" })
      // out, then Tab back in:  the ring
      await page.keyboard.press("Escape")
      await content.evaluate((element) => {
        // the last stop before the code, so one Tab lands in it
        const before = document.createElement("button")
        before.className = "TabProbe"
        element.closest(".cm-editor")!.before(before)
        before.focus()
      })
      await page.keyboard.press("Tab")
      expect(await ring()).toEqual({ focused: true, ringed: true, outline: "solid" })
      // a click inside takes it off
      await page.locator(".InputEditor .cm-line").nth(3).click()
      expect((await ring()).ringed).toBe(false)
    } finally {
      await page.context().close()
    }
  })

  test("forced colours:  a pressed toggle, the chosen mode and the code's bands are outlined", async () => {
    const page = await solitaireInEdit({ scheme: "light", forcedColors: "active" })
    try {
      const outlines = await page.evaluate(() => {
        const box = (selector: string) =>
          document.querySelector(selector)!.shadowRoot!.querySelector<HTMLElement>("[part~=item]")!
        const outlineOf = (element: Element) => getComputedStyle(element).outlineStyle
        return {
          codeToggle: outlineOf(box("ui-menu.ModeTools .CodeToggle")),
          chosenMode: outlineOf(box("ui-menu.ModeTabs ui-item[selected]")),
          band: outlineOf(document.querySelector(".InputEditor .cmb-band")!)
        }
      })
      expect(outlines).toEqual({ codeToggle: "solid", chosenMode: "solid", band: "solid" })
    } finally {
      await page.context().close()
    }
  })
})

/** How long the editor gets to settle once Solitaire is drawn:  the panes' last fonts, icons and fades. */
const SETTLE_MS = 3000

/** axe-core's browser build, from the kit's install:  looked up when it's needed. */
const AXE = () => createRequire(import.meta.url).resolve("axe-core/axe.min.js")
