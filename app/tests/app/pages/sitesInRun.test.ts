import { chromium, type Browser, type BrowserContext, type Page } from "playwright"
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test"

import { EDITOR, SERVING } from "./runningEditor"

/**
 * A SITE in the editor's Run (epic `mockup` P2):  the page its address names, a button going to another page, the
 * browser's back button, and an address with no page, which offers nothing to make it (epic `spell-main` I21).
 * - The Star Wars site's file is answered here with a small site of its own:  nothing reaches the disk.
 * - Needs this checkout's editor running:  `spell server start all`.
 *   Skips itself when it isn't, as in CI, where nothing serves the editor.
 * - Headless Playwright, never a real browser window.
 */

/** The project, and the file answered in its place. */
const PROJECT = "@spell/examples/StarWarsSite"
const FILE = "StarWarsSite.spell"

/** A small site:  a home page with a button to the about page, and an about page with a link back. */
const SITE = `home page is a page
\tto draw it
\t\t<header size="large">Home</header>
\t\t<button class="go-about" onClick={go to the about page}>About</button>

about page is a page
\tto draw it
\t\t<header size="large">About</header>
\t\t<link class="go-home" link="/">Home</link>

galaxy guide is a site
\tit has a home page at "/"
\tit has an about page at "/about"
\tit has a not found page
\tit has an error page
`

/** What a compile and redraw takes, at most. */
const SETTLE_MS = 3000

describe.skipIf(!SERVING)("a site in Run", { timeout: 180_000 }, () => {
  let browser: Browser
  let context: BrowserContext
  let page: Page

  /** What the site draws now. */
  const shown = () =>
    page.evaluate(() => {
      // through each page's own element, whose drawing is in its shadow root
      const textIn = (node: Node): string =>
        node.nodeType === Node.TEXT_NODE
          ? (node.textContent ?? "")
          : [...((node as Element).shadowRoot?.childNodes ?? []), ...node.childNodes].map(textIn).join(" ")
      const site = document.querySelector(".spell-site")
      return site ? textIn(site).replace(/\s+/g, " ").trim() : "(no site)"
    })

  /** Open the site at `address`, and wait for it to draw. */
  async function open(address: string): Promise<void> {
    await page.goto(`${EDITOR}run/${PROJECT}${address}`)
    await page.locator(".spell-site").waitFor({ timeout: 30_000 })
    await page.waitForTimeout(SETTLE_MS)
  }

  /** The site's address, as the URL names it. */
  const address = () => new URL(page.url()).pathname.replace(`/run/${PROJECT}`, "") || "/"

  beforeAll(async () => {
    browser = await chromium.launch()
    context = await browser.newContext({ viewport: { width: 1300, height: 800 } })
    await context.route(/\/api\/projects\/file\/|\.(spell)(\?.*)?$/, (route) => {
      const request = route.request()
      if (request.isNavigationRequest()) return route.continue()
      // a save goes nowhere, and every load is the small site afresh:  the editor holds what was changed
      if (request.method() !== "GET") return route.fulfill({ status: 200, contentType: "application/json", body: "{}" })
      return request.url().includes(FILE) ? route.fulfill({ contentType: "text/plain", body: SITE }) : route.continue()
    })
    page = await context.newPage()
  })

  afterAll(async () => {
    await browser?.close()
  })

  test("shows the page its address names", async () => {
    await open("/about")
    expect(await shown()).toContain("About")
    expect(address()).toBe("/about")
  })

  test("a link to one of its addresses goes there, and back goes back", async () => {
    await page.locator(".spell-site .go-home").click()
    await page.waitForTimeout(SETTLE_MS)
    expect(await shown()).toContain("Home")
    await page.locator(".spell-site .go-about").click()
    await page.waitForTimeout(SETTLE_MS)
    expect(await shown()).toContain("About")
    expect(address()).toBe("/about")
    await page.goBack()
    await page.waitForTimeout(SETTLE_MS)
    expect(await shown()).toContain("Home")
  })

  test("an address with no page says so, and offers nothing to make it", async () => {
    await open("/tatooine")
    expect(await shown()).toBe("No such page")
    expect(await page.locator(".spell-site-missing ui-button").count()).toBe(0)
    expect(address()).toBe("/tatooine")
  })
})
