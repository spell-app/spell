import { chromium, type Browser, type BrowserContext, type Page } from "playwright"
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test"

import { EDITOR, SERVING } from "./runningEditor"

/**
 * Every `/run/` address is the editor in Run, however it's opened (epic `spell-main` P3:  one address, one page):
 * its menu bar (File, Edit, View, Run, Help) and its Run / Edit / Design / Site buttons, never a slim-bar run page.
 * - Each test opens its tab in a NEW browser context, its storage empty:  as a new tab, a typed or pasted address, a
 *   bookmark, a link from elsewhere, or a private window opens it, with nothing remembered of an editor before.
 * - Then again after a reload, after Back across a reload, and in a duplicated tab.
 * - Needs this checkout's editor running:  `spell server start all`.
 *   Skips itself when it isn't, as in CI, where nothing serves the editor.
 * - Headless Playwright, never a real browser window.
 */

/** A project, opened at its own address. */
const SOLITAIRE = "@spell/examples/Solitaire"

/** A site, opened at a page deep inside it. */
const STAR_WARS = "@spell/examples/StarWarsSite"

/** The editor's menu bar's menus, in order. */
const MENUS = ["FileBarMenu", "EditBarMenu", "ViewBarMenu", "RunBarMenu", "HelpBarMenu"]

/** Every link's `href` in the running site of `tab`, through its views' shadow roots, as written. */
function siteHrefs(tab: Page): Promise<string[]> {
  return tab.evaluate(() => {
    const hrefs: string[] = []
    const walk = (root: ParentNode) => {
      for (const element of root.querySelectorAll("*")) {
        if (element.localName === "a" && element.getAttribute("href")) hrefs.push(element.getAttribute("href")!)
        if (element.shadowRoot) walk(element.shadowRoot)
      }
    }
    for (const site of document.querySelectorAll(".spell-site-frame")) walk(site)
    return hrefs
  })
}

describe.skipIf(!SERVING)("a /run/ address is the editor in Run", { timeout: 300_000 }, () => {
  let browser: Browser

  beforeAll(async () => {
    browser = await chromium.launch()
  })
  afterAll(async () => {
    await browser?.close()
  })

  /** A new context, its storage empty, and a tab in it. */
  const freshTab = async (): Promise<{ context: BrowserContext; tab: Page }> => {
    const context = await browser.newContext({ viewport: { width: 1400, height: 860 } })
    return { context, tab: await context.newPage() }
  }

  /** Wait for `tab` to show the editor in Run, then check it's the editor, menus and modes, and no slim bar. */
  const expectEditorInRun = async (tab: Page, { site = false } = {}): Promise<void> => {
    await tab.waitForFunction(() => !!(window as { editor?: unknown }).editor, undefined, { timeout: 90_000 })
    await tab.waitForSelector("#RunBarMenu", { timeout: 90_000 })
    for (const menu of MENUS) expect(await tab.locator(`#${menu}`).count(), menu).toBe(1)
    await tab.waitForSelector(".ModeTabs ui-item[data-tour=run][selected]", { timeout: 30_000 })
    // Design and Site show once the project is read:  Design for a project with a view, Site for one with a site
    await tab.waitForSelector(`.ModeTabs ui-item[data-tour=${site ? "site" : "design"}]`, { timeout: 90_000 })
    const shown = await tab
      .locator(".ModeTabs ui-item[data-tour]")
      .evaluateAll((items) => items.map((item) => item.getAttribute("data-tour")))
    expect(shown).toEqual(site ? ["run", "edit", "design", "site"] : ["run", "edit", "design"])
    expect(await tab.locator(".RunBar, .RunModes").count()).toBe(0)
    expect(new URL(tab.url()).pathname.startsWith("/run/")).toBe(true)
  }

  test("a project's /run/ address in a new context:  the editor;  again after a reload", async () => {
    const { context, tab } = await freshTab()
    await tab.goto(`${EDITOR}run/${SOLITAIRE}`, { timeout: 60_000 })
    await expectEditorInRun(tab)
    await tab.reload({ timeout: 60_000 })
    await expectEditorInRun(tab)
    // the editor may name the file it opened (`/run/<project>/Card.spell`):  still the project's Run
    expect(new URL(tab.url()).pathname.startsWith(`/run/${SOLITAIRE}`)).toBe(true)
    await context.close()
  })

  test("a site's page deep inside it, in a new context:  the editor;  after Back across a reload;  in a duplicated tab", async () => {
    const { context, tab } = await freshTab()
    await tab.goto(`${EDITOR}run/${STAR_WARS}/films`, { timeout: 60_000 })
    await expectEditorInRun(tab, { site: true })
    await tab.waitForSelector(".AppPane .spell-site-page", { timeout: 90_000 })
    // a step into the site by its own link (a step in the tab's history, no load), a reload there, then Back to the
    // page before it:  the browser loads that address afresh, as it was before the reload
    await tab.waitForTimeout(2000)
    await tab.locator(".AppPane").getByText("The Empire Strikes Back").first().click()
    await tab.waitForURL(`**/run/${STAR_WARS}/films/2`, { timeout: 30_000 })
    await tab.reload({ timeout: 60_000 })
    await expectEditorInRun(tab, { site: true })
    await tab.goBack({ timeout: 60_000 })
    await expectEditorInRun(tab, { site: true })
    expect(new URL(tab.url()).pathname).toBe(`/run/${STAR_WARS}/films`)
    // a duplicated tab:  the same address in another tab of the same window
    const copy = await context.newPage()
    await copy.goto(tab.url(), { timeout: 60_000 })
    await expectEditorInRun(copy, { site: true })
    await context.close()
  })

  test("a site link's href in Run is the page's whole Run address;  opened in a new context, it's that page in the editor (I9)", async () => {
    const { context, tab } = await freshTab()
    await tab.goto(`${EDITOR}run/${STAR_WARS}/films`, { timeout: 60_000 })
    await expectEditorInRun(tab, { site: true })
    await tab.waitForSelector(".AppPane .spell-site-page", { timeout: 90_000 })
    await tab.waitForTimeout(2000)
    const hrefs = await siteHrefs(tab)
    // the films' links, and the site's own navigation:  each under `/run/<project>`, never a bare `/films/2`
    expect(hrefs).toContain(`/run/${STAR_WARS}/films/2`)
    expect(hrefs.filter((href) => /^\/(films|people|planets)\b/.test(href))).toEqual([])
    // what a new window, a middle-click or a copied link opens
    const elsewhere = await browser.newContext({ viewport: { width: 1400, height: 860 } })
    const opened = await elsewhere.newPage()
    await opened.goto(new URL(`/run/${STAR_WARS}/films/2`, EDITOR).href, { timeout: 60_000 })
    await expectEditorInRun(opened, { site: true })
    expect(new URL(opened.url()).pathname).toBe(`/run/${STAR_WARS}/films/2`)
    await elsewhere.close()
    // a plain click still goes there in place
    await tab.locator(".AppPane").getByText("The Empire Strikes Back").first().click()
    await tab.waitForURL(`**/run/${STAR_WARS}/films/2`, { timeout: 30_000 })
    await context.close()
  })

  test("`?editor`, from an old reload, is taken off the address:  the editor still", async () => {
    const { context, tab } = await freshTab()
    await tab.goto(`${EDITOR}run/${SOLITAIRE}?editor`, { timeout: 60_000 })
    await expectEditorInRun(tab)
    expect(new URL(tab.url()).search).toBe("")
    await context.close()
  })
})
