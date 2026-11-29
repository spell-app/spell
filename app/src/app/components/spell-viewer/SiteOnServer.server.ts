import { setTimeout as pause } from "node:timers/promises"
import { fileURLToPath } from "node:url"

import type { Browser, Page } from "playwright"

import { SRV } from "spell/server"
import { BrowserPage } from "spell/element-tools/BrowserPage"
import { captureSite, whenSiteSettles, type CapturedSite } from "./siteCapture"

/****************
 * ### `SiteOnServer`
 * A page of a Spell site drawn ahead, on the server (`SRV.Drawings`, kind `site-page`;  epic `solid-2-final` P36):
 * the site's `<spell-viewer>` run in ONE headless page this keeps open, at the page's address, and written down as
 * markup that paints before any script (`captureSite()`).
 * - An item:  its `text` is the site's address (`/films/1`), its `settings` the project and the address the site
 *   is under (`{ project: "@spell/examples/StarWarsSite", base: "/" }`);  `picture: true` takes a picture of it too,
 *   for a link shared elsewhere (`og:image`).
 * - Two moments of a page (`drawInStages()`):
 *   - FIRST:  as soon as the program has drawn and paused, its places perhaps still reading (spinners, skeletons)
 *   - SETTLED:  once nothing in it has changed for a while, its places answered
 *   - a page streamed as it's asked for sends the first, then the settled one (`siteRoutes.server.ts`);
 *     a site written out keeps the settled one (`SiteWriter`)
 * - Where its headless page goes for an item is its owner's (`pageUrl`):  the page server's streamed site route
 *   (`?shell`, the page with nothing drawn), or a written-out site's own server.
 * - ONE drawing at a time:  each waits for the last, as they share the page.
 * - COLD START:  the first starts Chromium, a few seconds;  each after, a page load and the program's start.
 * - Node only:  the app's site route module adds it (`siteRoutes.server.ts`);  `SiteWriter` makes its own.
 ****************/
export class SiteOnServer implements SRV.Drawer {
  readonly kind = SITE_PAGE_KIND
  readonly name = "site-page"

  /** The capture's code and this file:  a change to either draws every page again. */
  get version(): string {
    return this.codeVersion()
  }

  /** `version`'s hash of the files, read again only when one changes. */
  private readonly codeVersion = SRV.codeVersion([
    fileURLToPath(new URL("./siteCapture.ts", import.meta.url)),
    fileURLToPath(import.meta.url)
  ])

  /** Where the headless page goes for `item`:  the page that runs its site, at its address. */
  private readonly pageUrl: (item: SRV.DrawingItem) => string

  /** Its headless page's size:  a desktop's, unless told. */
  private readonly viewport: { width: number; height: number }

  /** The headless browser and its page, once opened;  the promise, so two first drawings open one. */
  private opened?: Promise<{ browser: Browser; page: Page }>

  /** The last drawing asked for, done or not:  the next waits for it. */
  private turn: Promise<unknown> = Promise.resolve()

  constructor({ pageUrl, viewport = DESKTOP }: SiteOnServerProps) {
    this.pageUrl = pageUrl
    this.viewport = viewport
  }

  /** The page's settled drawing (`drawInStages()`);  throws when the page won't load (`SRV.Drawings` logs it). */
  async draw(item: SRV.DrawingItem): Promise<SRV.Drawing | undefined> {
    return this.drawInStages(item)
  }

  /**
   * The page `item` names, drawn:  `onFirst` hears its FIRST moment (see the class), and the SETTLED one is returned.
   * - its `data`:  the `CapturedSite` but its markup, and `picture`, a PNG as base64, when `item.settings.picture`
   * - throws when the page won't load, or has no `<spell-viewer>`
   */
  drawInStages(item: SRV.DrawingItem, { onFirst }: { onFirst?: (first: SRV.Drawing) => void } = {}) {
    const drawn = this.turn.then(() => this.drawNow(item, onFirst))
    this.turn = drawn.catch(() => undefined)
    return drawn
  }

  /** Close the headless browser.  NEVER throws. */
  async stop(): Promise<void> {
    const opened = this.opened
    this.opened = undefined
    await opened?.then(({ browser }) => browser.close()).catch(() => undefined)
  }

  /** `drawInStages()`'s work, its turn come. */
  private async drawNow(item: SRV.DrawingItem, onFirst?: (first: SRV.Drawing) => void): Promise<SRV.Drawing> {
    const { page } = await this.page()
    this.asking.clear()
    await page.goto(this.pageUrl(item), { waitUntil: "domcontentloaded" })
    const sheetsHref = SiteOnServer.sheetsHref(item)
    if (onFirst) {
      await page.evaluate(whenSiteSettles, FIRST)
      onFirst(SiteOnServer.drawingOf(await page.evaluate(captureSite, { sheetsHref })))
    }
    await this.settled(page)
    const drawing = SiteOnServer.drawingOf(await page.evaluate(captureSite, { sheetsHref }))
    if (item.settings.picture === true) {
      const picture = await page.screenshot({ type: "png", clip: { x: 0, y: 0, ...PICTURE } })
      drawing.data = { ...drawing.data, picture: picture.toString("base64") }
    }
    return drawing
  }

  /**
   * Wait until `page`'s site has SETTLED:  nothing in it changed for a while, and nothing it asked for still on the
   * way (a place still reading shows a spinner, which changes nothing);  `SETTLED.maxMs` at most.
   */
  private async settled(page: Page): Promise<void> {
    const start = Date.now()
    while (Date.now() - start < SETTLED.maxMs) {
      await page.evaluate(whenSiteSettles, SETTLED)
      if (!this.asking.size) return
      await pause(SETTLED.quietMs)
    }
  }

  /** The requests its page has asked, not answered yet. */
  private readonly asking = new Set<unknown>()

  /** Where a drawing of `item` links its sheets:  `settings.sheets`, else the site's `__sheets/` under its base. */
  static sheetsHref(item: SRV.DrawingItem): string {
    if (typeof item.settings.sheets === "string") return item.settings.sheets
    const base = typeof item.settings.base === "string" ? item.settings.base.replace(/\/+$/, "") : ""
    return `${base}/${SHEETS_FOLDER}/`
  }

  /** `captured` as a drawing:  its viewer the markup, the rest its data. */
  private static drawingOf({ viewer, ...rest }: CapturedSite): SRV.Drawing {
    return { markup: viewer, data: rest }
  }

  /** The headless page, opened once;  opened again after it crashed or closed. */
  private page(): Promise<{ browser: Browser; page: Page }> {
    this.opened ??= this.open().catch((error: unknown) => {
      this.opened = undefined
      throw error
    })
    return this.opened
  }

  /** Start Chromium and open a page, the page server's own certificate taken as it is. */
  private async open(): Promise<{ browser: Browser; page: Page }> {
    const browser = await BrowserPage.launch()
    const page = await BrowserPage.newPage(browser, {
      viewport: this.viewport,
      context: { ignoreHTTPSErrors: true }
    })
    page.on("request", (request) => this.asking.add(request))
    page.on("requestfinished", (request) => this.asking.delete(request))
    page.on("requestfailed", (request) => this.asking.delete(request))
    const reopen = () => void this.stop()
    page.on("crash", reopen)
    page.on("close", reopen)
    return { browser, page }
  }
}

/** `new SiteOnServer()`'s props:  SEE its fields. */
export type SiteOnServerProps = {
  pageUrl: (item: SRV.DrawingItem) => string
  viewport?: { width: number; height: number }
}

/** What `CapturedSite` a drawing's `data` holds, its markup aside;  `picture` too, when asked. */
export type SitePageData = Omit<CapturedSite, "viewer"> & { picture?: string }

/** The kind of drawing a site's page is. */
export const SITE_PAGE_KIND = "site-page"

/** The folder, under a site's base, its pages' sheets are in:  `/__sheets/<file>.css`. */
export const SHEETS_FOLDER = "__sheets"

/** The headless page's size:  a desktop's. */
const DESKTOP = { width: 1280, height: 800 }

/** A shared link's picture:  Open Graph's 1200 by 630. */
const PICTURE = { width: 1200, height: 630 }

/** The FIRST moment:  drawn, and still for a moment. */
const FIRST = { quietMs: 150, maxMs: 15_000 }

/** The SETTLED moment:  nothing changed for most of a second, nothing asked for still on the way. */
const SETTLED = { quietMs: 800, maxMs: 20_000 }
