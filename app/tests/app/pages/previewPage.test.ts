import { chromium, type Browser, type Page } from "playwright"
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test"

import { EDITOR, SERVING } from "./runningEditor"

/**
 * Preview's page, `/preview/<project>[/<site address>]` (epic `spell-main` P3;  was the run page at `/run/`, epic
 * `solid-2-final` P12):  the project's app alone, with no editor in the page.
 * - The page is `preview.html`, not the editor's `index.html`:  no `window.editor`, no code pane, no menu bar, no slim
 *   Run / Edit bar, no runner toolbar.
 * - Opened in a NEW browser context, its storage empty:  the address alone says it's Preview.
 * - The site's own links keep the address under `/preview/`;  a reload is Preview still.
 * - An old Preview link, `/run/...?preview`, lands on `/preview/...`.
 * - A phone opening `/edit/<project>` goes to Preview before the editor downloads.
 * - It shows in one step:  its loading screen until the app is drawn and styled (epic `editor` I364).
 * - Needs this checkout's editor running:  `spell server start all`.
 *   Skips itself when it isn't, as in CI, where nothing serves the editor.
 */

/** A project to run. */
const SOLITAIRE = "@spell/examples/Solitaire"

/** Solitaire's drawing:  its cards. */
const CARDS = "solitaire-card"

/** A site, its pages by address. */
const STAR_WARS = "@spell/examples/StarWarsSite"

/** A site's page, drawn. */
const SITE_PAGE = ".SpellAppApp .spell-site-page"

describe.skipIf(!SERVING)("Preview's page", { timeout: 240_000 }, () => {
  let browser: Browser

  beforeAll(async () => {
    browser = await chromium.launch()
  })
  afterAll(async () => {
    await browser?.close()
  })

  /** Is `selector` drawn in `tab`? */
  const isDrawn = (tab: Page, selector: string) =>
    tab.evaluate((selector) => {
      const box = document.querySelector(selector)?.getBoundingClientRect()
      return !!box && box.width > 0 && box.height > 0
    }, selector)

  /** Check `tab` is the bare app:  no editor, menu bar, slim bar or runner toolbar. */
  const expectBare = async (tab: Page): Promise<void> => {
    expect(await tab.evaluate(() => "editor" in window)).toBe(false)
    expect(await tab.locator(".cm-editor, #RunBarMenu, .ModeTabs, .RunBar, .RunModes").count()).toBe(0)
    expect(await isDrawn(tab, ".SpellAppToolbar")).toBe(false)
  }

  test("runs Solitaire alone in a new context:  no editor, no menus, no slim bar, no runner toolbar", async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const page = await context.newPage()
    const problems: string[] = []
    page.on("pageerror", (error) => problems.push(error.message))
    await page.goto(`${EDITOR}preview/${SOLITAIRE}`, { timeout: 60_000 })
    await page.waitForSelector(CARDS, { timeout: 60_000 })
    await expectBare(page)
    expect(problems).toEqual([])
    await context.close()
  })

  test("a site's links keep the address under /preview/;  Back steps through them;  a reload is Preview still", async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const tab = await context.newPage()
    await tab.goto(`${EDITOR}preview/${STAR_WARS}/films`, { timeout: 60_000 })
    await tab.waitForSelector(SITE_PAGE, { timeout: 60_000 })
    await tab.waitForTimeout(1500)
    await expectBare(tab)
    // its links' hrefs are Preview's whole addresses, for a new tab or a copied link (epic `spell-main` I9)
    const hrefs = await tab.evaluate(() => {
      const found: string[] = []
      const walk = (root: ParentNode) => {
        for (const element of root.querySelectorAll("*")) {
          if (element.localName === "a" && element.getAttribute("href")) found.push(element.getAttribute("href")!)
          if (element.shadowRoot) walk(element.shadowRoot)
        }
      }
      walk(document)
      return found
    })
    expect(hrefs).toContain(`/preview/${STAR_WARS}/films/2`)
    await tab.getByText("The Empire Strikes Back").first().click()
    await tab.waitForURL(`**/preview/${STAR_WARS}/films/2`, { timeout: 30_000 })
    await tab.reload({ timeout: 60_000 })
    await tab.waitForSelector(SITE_PAGE, { timeout: 60_000 })
    await expectBare(tab)
    await tab.goBack({ timeout: 60_000 })
    await tab.waitForSelector(SITE_PAGE, { timeout: 60_000 })
    expect(new URL(tab.url()).pathname).toBe(`/preview/${STAR_WARS}/films`)
    await expectBare(tab)
    await context.close()
  })

  test("an old Preview link, /run/...?preview, lands on /preview/", async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const tab = await context.newPage()
    await tab.goto(`${EDITOR}run/${STAR_WARS}/films?preview`, { timeout: 60_000 })
    await tab.waitForURL(`**/preview/${STAR_WARS}/films`, { timeout: 30_000 })
    await tab.waitForSelector(SITE_PAGE, { timeout: 60_000 })
    await expectBare(tab)
    await context.close()
  })

  test("it shows in one step:  its loading screen until the app is drawn and styled (I364)", async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    await page.goto(`${EDITOR}preview/${SOLITAIRE}`, { timeout: 60_000 })
    await page.waitForFunction(() => document.documentElement.classList.contains("run-shown"), undefined, {
      timeout: 60_000,
      polling: "raf"
    })
    // shown:  the cards are there, and every Spell UI element of the page is drawn with its styles
    expect(await page.locator(CARDS).count()).toBeGreaterThan(0)
    expect(await page.locator("ui-menu:not(:state(ready))").count()).toBe(0)
    await page.close()
  })

  test("a phone opening /edit/ goes to /preview/, the app alone", async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true })
    await page.goto(`${EDITOR}edit/${SOLITAIRE}`, { timeout: 60_000 })
    await page.waitForURL(`**/preview/${SOLITAIRE}`, { timeout: 30_000 })
    await page.waitForSelector(CARDS, { timeout: 60_000 })
    await expectBare(page)
    await page.close()
  })
})
