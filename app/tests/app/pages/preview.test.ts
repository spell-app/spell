import { chromium, type Browser, type BrowserContext, type Page } from "playwright"
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test"

import { EDITOR, SERVING } from "./runningEditor"

/**
 * Preview (epic `editor` I327):  the app alone in a NEW TAB, the run page with none of Spell's bars, to try it and
 * its routing.
 * - ⌥⌘Enter, or Run › Preview, opens it;  the editor's own tab stays as it was.
 * - At the page the site shows now:  in Run, the editor's own address.
 * - The same address opened straight in a tab of its own is the run page with its bars.
 * - The site's own addresses show in the new tab's URL as it moves about, `?preview` taken off.
 * - Needs this checkout's editor running:  `spell server start all`.
 *   Skips itself when it isn't, as in CI, where nothing serves the editor.
 * - Headless Playwright, never a real browser window.
 */

/** A site, its pages by address. */
const STAR_WARS = "@spell/examples/StarWarsSite"

/** The key. */
const PREVIEW_KEY = "Alt+Meta+Enter"

describe.skipIf(!SERVING)("Preview, over the Star Wars site", { timeout: 240_000 }, () => {
  let browser: Browser
  let context: BrowserContext
  let page: Page

  beforeAll(async () => {
    browser = await chromium.launch()
    context = await browser.newContext({ viewport: { width: 1400, height: 860 } })
    page = await context.newPage()
    // the editor, then its Run:  a `/run/` address opened straight is the run page, not the editor
    await page.goto(`${EDITOR}edit/${STAR_WARS}`, { timeout: 60_000 })
    await page.waitForSelector(".AppPane .spell-site-page", { timeout: 120_000 })
    await page.waitForTimeout(3000)
    await page.locator(".ModeTabs ui-item[data-tour=run]").click()
    await page.waitForURL(/\/run\//, { timeout: 30_000 })
    await page.waitForTimeout(2000)
  }, 120_000)
  afterAll(async () => {
    await browser?.close()
  })

  /** Do `open`, and answer the tab it opened, once its app has drawn. */
  const opened = async (open: () => Promise<void>): Promise<Page> => {
    const [tab] = await Promise.all([context.waitForEvent("page"), open()])
    await tab.waitForLoadState()
    await tab.waitForSelector(".SpellAppApp .spell-site-page", { timeout: 60_000 })
    await tab.waitForTimeout(1500)
    return tab
  }

  /** Is `selector` drawn in `tab`? */
  const isDrawn = (tab: Page, selector: string) =>
    tab.evaluate((selector) => {
      const box = document.querySelector(selector)?.getBoundingClientRect()
      return !!box && box.width > 0 && box.height > 0
    }, selector)

  test("⌥⌘Enter opens the run page in a new tab, the app alone;  the editor's tab stays", async () => {
    // a page of the site's, in the editor's Run:  Preview opens there
    await page.locator(".AppPane").getByText("People", { exact: true }).first().click()
    await page.waitForURL(/\/people$/, { timeout: 30_000 })
    const editorPath = new URL(page.url()).pathname
    const tab = await opened(() => page.keyboard.press(PREVIEW_KEY))
    const url = new URL(tab.url())
    expect(url.pathname).toBe(editorPath)
    expect(url.search).toBe("")
    expect(await isDrawn(tab, ".RunBar")).toBe(false)
    expect(await isDrawn(tab, ".SpellAppToolbar")).toBe(false)
    expect(await isDrawn(page, ".EditorBarPlace")).toBe(true)
    expect(new URL(page.url()).pathname).toBe(editorPath)

    // the site's own links:  its addresses in the tab's URL, still no bars;  Back steps through them
    await tab.getByText("Films", { exact: true }).first().click()
    await tab.waitForTimeout(1500)
    await tab.getByText("The Empire Strikes Back").first().click()
    await tab.waitForTimeout(1500)
    expect(new URL(tab.url()).pathname).toBe(`/run/${STAR_WARS}/films/2`)
    expect(await isDrawn(tab, ".RunBar")).toBe(false)
    await tab.goBack()
    await tab.waitForTimeout(1500)
    expect(new URL(tab.url()).pathname).toBe(`/run/${STAR_WARS}/films`)

    // a reload is a preview still
    await tab.reload()
    await tab.waitForSelector(".SpellAppApp .spell-site-page", { timeout: 60_000 })
    expect(await isDrawn(tab, ".RunBar")).toBe(false)
    await tab.close()
  })

  test("Run › Preview opens it too", async () => {
    await page.locator("#RunBarMenu [part~=item]").first().click()
    const tab = await opened(() => page.getByText("Preview", { exact: true }).first().click())
    expect(new URL(tab.url()).pathname.startsWith(`/run/${STAR_WARS}`)).toBe(true)
    expect(await isDrawn(tab, ".RunBar")).toBe(false)
    await tab.close()
  })

  test("the run page opened straight keeps its bars", async () => {
    const tab = await context.newPage()
    await tab.goto(`${EDITOR}run/${STAR_WARS}/films`, { timeout: 60_000 })
    await tab.waitForSelector(".SpellAppApp .spell-site-page", { timeout: 60_000 })
    // the loading screen gone
    await tab.waitForSelector("html.run-shown", { timeout: 60_000 })
    expect(await isDrawn(tab, ".RunBar")).toBe(true)
    await tab.waitForSelector(".SpellAppToolbar", { state: "visible", timeout: 10_000 })
    await tab.close()
  })
})
