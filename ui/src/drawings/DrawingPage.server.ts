import { fileURLToPath } from "node:url"

import type { Browser, Page } from "playwright"

import { SRV } from "spell/server"
import { BrowserPage } from "spell/element-tools/BrowserPage"
import type { ChartColors, ChartRow } from "spell/ui/components/ui-chart/UIChart.types"

/****************
 * ### `DrawingPage`
 * The ONE headless page the page server draws in, for every drawer that needs a real page to measure its text:
 * Mermaid's diagrams (`MermaidOnServer`), Plotly's charts (`PlotlyOnServer`;  epic `ui-chart` P5).
 * - The page:  Spell UI's site sheet and the site bundle's `drawings.js` entry, nothing else (`site/_src/drawings.ts`,
 *   at `PAGE`);  it offers each drawer's call (`SpellDrawingsPage`), each loading its library the first time.
 * - ONE Chromium, ONE page, opened by the first drawing that needs it:  never a second browser.
 * - COLD START:  the first drawing starts Chromium and the page, a few seconds;  every one after, a tenth of a second
 *   or so.  Pages draw for themselves meanwhile (`SRV.Drawings.waitMs`).
 * - Opened again after it crashed or closed, and once `version` changes:  a rebuilt site bundle (the page server
 *   rebuilds it as its sources change) never draws with the code the page loaded before.
 * - Node only:  Spell UI's route module makes it (`drawingRoutes.server.ts`), and hands it to its drawers.
 ****************/
export class DrawingPage {
  /** Where the page is:  Spell UI's route module answers it. */
  static readonly PAGE = "/api/ui/drawings/page.html"

  /** Where the page server is, asked when the first drawing opens the page (it's listening by then). */
  private readonly serverUrl: () => string

  /** The headless browser and its page, once opened;  the promise, so two first drawings open one. */
  private opened?: Promise<{ browser: Browser; page: Page }>

  /** The `version` the open page was opened at. */
  private openedAt?: string

  constructor({ serverUrl }: { serverUrl: () => string }) {
    this.serverUrl = serverUrl
  }

  /**
   * The page's code:  its entry and the site bundle's last build.  A drawer's own `version` takes it in, so a change
   * draws its drawings again.
   */
  get version(): string {
    return this.codeVersion()
  }

  /** `version`'s hash of the files, read again only when one changes (`SRV.codeVersion()`). */
  private readonly codeVersion = SRV.codeVersion([
    fileURLToPath(new URL("../../site/_src/drawings.ts", import.meta.url)),
    fileURLToPath(new URL(`../../site/_assets/${SRV.BUNDLE_RECORD}`, import.meta.url)),
    fileURLToPath(import.meta.url)
  ])

  /**
   * The page's call `name` (`spellDrawings.mermaid()` ...), run with `args`:  its result.
   * - throws what the page threw (a diagram Mermaid can't read), or when the page can't open
   */
  async run<Name extends DrawingCall>(
    name: Name,
    ...args: Parameters<SpellDrawingsPage[Name]>
  ): Promise<Awaited<ReturnType<SpellDrawingsPage[Name]>>> {
    const { page } = await this.page()
    return page.evaluate(
      ({ name, args }) => {
        const drawings = (globalThis as unknown as { spellDrawings: Record<string, (...args: unknown[]) => unknown> })
          .spellDrawings
        return drawings[name]!(...args)
      },
      { name, args: args as unknown[] }
    ) as Promise<Awaited<ReturnType<SpellDrawingsPage[Name]>>>
  }

  /** Close the headless browser.  NEVER throws. */
  async stop(): Promise<void> {
    const opened = this.opened
    this.opened = undefined
    await opened?.then(({ browser }) => browser.close()).catch(() => undefined)
  }

  /** The page, opened once and ready to draw;  opened again after it crashed or closed, or once `version` changed. */
  private page(): Promise<{ browser: Browser; page: Page }> {
    if (this.opened && this.openedAt !== this.version) void this.stop()
    this.openedAt = this.version
    this.opened ??= this.open().catch((error: unknown) => {
      this.opened = undefined
      throw error
    })
    return this.opened
  }

  /** Start Chromium, open `PAGE`, and wait until it says it's ready (`spellDrawings.isReady`). */
  private async open(): Promise<{ browser: Browser; page: Page }> {
    const browser = await BrowserPage.launch()
    const page = await BrowserPage.newPage(browser)
    const reopen = () => void this.stop()
    page.on("crash", reopen)
    page.on("close", reopen)
    await page.goto(`${this.serverUrl()}${DrawingPage.PAGE}`)
    await page.waitForFunction(() => (globalThis as { spellDrawings?: { isReady?: boolean } }).spellDrawings?.isReady)
    return { browser, page }
  }
}

/** What the page offers its drawers (`site/_src/drawings.ts`). */
export type SpellDrawingsPage = {
  /** the runtime, the reader's theme and the fonts are in */
  isReady: boolean
  /** a Mermaid diagram:  `MermaidOnServer` */
  mermaid(
    text: string,
    settings: Record<string, unknown>,
    config?: Record<string, unknown>,
    bodyText?: Record<string, string>
  ): Promise<{ svg: string; diagramType: string; look: string }>
  /** a Plotly chart, its stand-in colours left in:  `PlotlyOnServer` */
  plotly(request: PlotlyPageRequest): Promise<{ svg: string }>
}

/** The page's calls, by name. */
export type DrawingCall = Exclude<keyof SpellDrawingsPage, "isReady">

/** What `plotly()` draws:  a chart's request, without the document (the page's own). */
export type PlotlyPageRequest = {
  /** the figure */
  spec: Record<string, unknown>
  /** its rows */
  rows: ChartRow[]
  /** its size */
  width: number
  height?: number
  /** the stand-in colours */
  colors: ChartColors
}
