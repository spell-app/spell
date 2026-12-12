import { fileURLToPath } from "node:url"

import { parseHTML } from "linkedom"

import { textHash } from "spell/util/hash"
import { ChartStandIns } from "spell/util/diagram/MermaidThemes"
import { SRV } from "spell/server"
// Import directly:  the places barrel brings node-only types this program doesn't have
import { SharedAnswers } from "spell/server/places/SharedAnswers"
import { ChartRows } from "spell/ui/components/ui-chart/ChartRows"
import { PlotlyFigure } from "spell/ui/components/ui-chart/PlotlyFigure"
import { ServerCharts, type ServerChartSettings } from "spell/ui/components/ui-chart/ServerCharts"
import type { ChartEngine, ChartRow } from "spell/ui/components/ui-chart/UIChart.types"
// Import directly:  node-safe and import-free, the JSON `<ui-chart>` itself reads
import { JsonChild } from "spell/ui/components/ui-json/JsonChild"
import type { DrawingPage } from "./DrawingPage.server"
import { DrawnItems } from "./DrawnItems.server"

/****************
 * ### `ChartsOnServer`
 * `<ui-chart>`s drawn ahead, on the page server (`SRV.Drawings`, kind `chart`;  epic `ui-chart` P4):
 * the SAME engine code the page uses (`ChartEngine`), handed a server-side document (linkedom):
 * - Plot's in the server's own process:  no browser, a few milliseconds a chart
 * - Plotly's in the ONE headless page Mermaid draws in too (`PlotlyOnServer`, `DrawingPage`;  epic `ui-chart` P5),
 *   as it can't draw without a real page:  the first one waits for that page to start, the page drawing it meanwhile
 * - d3's in the server's own process, as Plot's (`D3OnServer`;  epic `ui-chart` P6):  the page's own module (`draw`),
 *   read through the server like its rows, and run only when it's a JavaScript file the server serves
 * - ONLY a chart marked for it, `render="server"` (`ServerCharts.isMarked()`):  nothing is drawn ahead unmarked.
 * - Its rows:  written in its description, or from its `source`, a file or a web address the server reads.
 *   - a chart whose rows only a script has (`data`) is never found:  nothing here could read them
 *   - an address on this server is read through the server itself, so its own routes answer it (an authenticated
 *     place's secret, its shared answers);  a web address elsewhere is fetched as it is
 *   - read once per `rowsSeconds` (30) however many pages ask (`SharedAnswers`);  the drawing is kept under the rows'
 *     hash as well (`dataKey()`), so new rows draw again, and a page meanwhile gets the drawing of the rows before
 *   - the rows' text goes in the drawing (`data.rowsText`):  the element's tips, table and CSV read the same rows,
 *     with no second fetch
 * - The colours are the stand-ins:  the element swaps them for its tokens, so ONE drawing serves light, dark and an
 *   edited theme.
 * - The engines it draws with:  `engines`, each an engine's SERVER HALF by name, Plot's, Plotly's and d3's.  An engine
 *   with none, Plotly's with no headless page, or a d3 module from elsewhere, is left to the page (`takes()`).
 * - Not sparklines (`<ui-sparkline>`):  they draw their own small SVG in the page, no library (epic `ui-chart` Q28).
 * - Node only:  the page server loads it through Spell UI's route module (`drawingRoutes.server.ts`).
 ****************/
export class ChartsOnServer implements SRV.Drawer {
  readonly kind = ServerCharts.KIND
  readonly name = "charts"

  /**
   * Each engine's server half, by its name in `engine`:  a loader, as the element's `UIChart.engines` are.
   * - `isInPage`:  it draws in the headless page (`DrawingPage`), so only a server with one takes it.
   * - d3's (in this process) reads its module with the drawer's own read (`read`).
   */
  static engines: Record<string, ServerChartEngine> = {
    plot: {
      load: () => import("spell/ui/components/ui-chart/PlotEngine").then((module) => module.PlotEngine.instance)
    },
    [PlotlyFigure.ENGINE]: {
      isInPage: true,
      load: ({ page }) => import("./PlotlyOnServer.server").then((module) => new module.PlotlyOnServer(page))
    },
    [ServerCharts.D3_ENGINE]: {
      load: ({ read }) => import("./D3OnServer.server").then((module) => module.D3OnServer.engineFor(read))
    }
  }

  /**
   * The engines' code, Spell's steps, the stand-in colours, the headless page's entry and this file:  a change to any
   * draws everything again.
   * - Not the site bundle's every build, which Mermaid's drawings follow:  the headless page opens again for that by
   *   itself (`DrawingPage`), and a Plot chart has no need to draw again.
   */
  readonly version = SRV.codeVersion([
    fileURLToPath(new URL("../components/ui-chart/PlotEngine.ts", import.meta.url)),
    fileURLToPath(new URL("../components/ui-chart/PlotlyEngine.ts", import.meta.url)),
    fileURLToPath(new URL("../components/ui-chart/PlotlyFigure.ts", import.meta.url)),
    fileURLToPath(new URL("../../site/_src/drawings.ts", import.meta.url)),
    fileURLToPath(new URL("./PlotlyOnServer.server.ts", import.meta.url)),
    fileURLToPath(new URL("../components/ui-chart/D3Engine.ts", import.meta.url)),
    fileURLToPath(new URL("./D3OnServer.server.ts", import.meta.url)),
    fileURLToPath(new URL("../components/ui-chart/ChartSteps.ts", import.meta.url)),
    fileURLToPath(new URL("../components/ui-chart/ChartRows.ts", import.meta.url)),
    fileURLToPath(new URL("../components/ui-chart/ServerCharts.ts", import.meta.url)),
    fileURLToPath(new URL("../../../src/util/diagram/MermaidThemes.ts", import.meta.url)),
    fileURLToPath(import.meta.url),
    fileURLToPath(import.meta.resolve("@observablehq/plot")),
    fileURLToPath(import.meta.resolve("plotly.js-basic-dist-min")),
    fileURLToPath(import.meta.resolve("d3"))
  ])()

  /** Where the page server is:  an address on it is read through it. */
  private readonly serverUrl: () => string

  /** How long an address' rows (or a d3 module) are kept before they're read again, in seconds. */
  readonly rowsSeconds: number

  /** Each address' text (rows, a d3 module), read at most once per `rowsSeconds`, however many ask. */
  private readonly rowsAnswers: SharedAnswers<string>

  /** The text each address gave last:  the text, its hash and when. */
  private readonly lastRows = new Map<string, LastRows>()

  /** The headless page an engine that needs one draws in (`ServerChartEngine.isInPage`);  none:  the page draws them. */
  private readonly page?: DrawingPage

  constructor({ serverUrl, page, rowsSeconds = ROWS_SECONDS }: ChartsOnServerProps) {
    this.serverUrl = serverUrl
    this.page = page
    this.rowsSeconds = rowsSeconds
    this.rowsAnswers = new SharedAnswers<string>({ seconds: rowsSeconds })
  }

  /**
   * A chart in an engine with a server half here, its rows written in it or at an address the server can read;
   * a d3 chart's module a JavaScript file the server serves.
   */
  takes(item: SRV.DrawingItem): boolean {
    const { engine, source, draw } = item.settings as ServerChartSettings
    if (engine === ServerCharts.D3_ENGINE && (draw === undefined || !ServerCharts.isRunnable(draw))) return false
    return !!this.engineFor(engine) && (source === undefined || ServerCharts.isReadable(source))
  }

  /** The server half of engine `name`, when it has one here:  one that draws in the headless page needs it. */
  private engineFor(name: string): ServerChartEngine | undefined {
    const engine = Object.hasOwn(ChartsOnServer.engines, name) ? ChartsOnServer.engines[name] : undefined
    return engine && (!engine.isInPage || this.page) ? engine : undefined
  }

  /**
   * The `<ui-chart render="server">`s in `page` with a description written in them, as the element reads them;
   * a d3 chart with its module (`draw`), its description optional.
   */
  find(page: string, path?: string): SRV.DrawingItem[] {
    return DrawnItems.elementsIn(page, ServerCharts.TAG).flatMap((element) => {
      if (!ServerCharts.isMarked(element.getAttribute("render"))) return []
      const engine = element.getAttribute("engine")
      const isD3 = engine === ServerCharts.D3_ENGINE
      const child = JsonChild.of(element)
      if (child?.hasAttribute("source") || (!child && !isD3)) return []
      const source = element.getAttribute("source") ?? undefined
      const address = source === undefined ? undefined : ServerCharts.addressOf(source, path)
      if (source !== undefined && address === undefined) return []
      const draw = element.getAttribute("draw")
      const module = isD3 && draw ? ServerCharts.addressOf(draw, path) : undefined
      if (isD3 && module === undefined) return []
      return [
        ServerCharts.itemFor({
          engine,
          width: numberOf(element.getAttribute("width")),
          height: numberOf(element.getAttribute("height")),
          source: address,
          draw: module,
          text: child?.textContent ?? ""
        })
      ]
    })
  }

  /**
   * The hash of the rows its `source` gave last, `""` for a chart with none;  `undefined` before they're read.
   * - A d3 chart's module's hash after it (`<rows>:<module>`):  a changed module draws again, as new rows do.
   * - Text older than `rowsSeconds` is read again meanwhile:  the next view gets the new one.
   */
  dataKey(item: SRV.DrawingItem): string | undefined {
    const { source, draw } = item.settings as ServerChartSettings
    const rows = source === undefined ? "" : this.hashOf(source)
    if (draw === undefined || rows === undefined) return rows
    const module = this.hashOf(draw)
    return module === undefined ? undefined : `${rows}:${module}`
  }

  /** The hash of what `address` gave last;  `undefined` before it's read.  Read again meanwhile, when old. */
  private hashOf(address: string): string | undefined {
    const last = this.lastRows.get(address)
    if (!last || Date.now() - last.at >= this.rowsSeconds * 1000) void this.rowsText(address).catch(() => undefined)
    return last?.hash
  }

  /**
   * The chart drawn, its stand-in colours left for the element to swap;  `undefined` with no rows to draw.
   * - throws when its description isn't JSON, its rows don't read, or the engine can't draw it (`SRV.Drawings` logs
   *   it, and the page draws it itself, saying what's wrong)
   */
  async draw(item: SRV.DrawingItem): Promise<SRV.Drawing | undefined> {
    const { engine: engineName, width, height, source, draw } = item.settings as ServerChartSettings
    const server = this.engineFor(engineName)
    if (!server) return undefined
    // a d3 chart may have no description:  its module draws it
    const spec = (item.text.trim() || engineName !== ServerCharts.D3_ENGINE ? JSON.parse(item.text) : {}) as unknown
    if (!spec || typeof spec !== "object" || Array.isArray(spec))
      throw new TypeError("ChartsOnServer.draw():  a chart's description isn't a JSON object")
    const rowsText = source === undefined ? undefined : await this.rowsText(source)
    const rows: ChartRow[] =
      rowsText === undefined
        ? ChartRows.ownOf(spec as Record<string, unknown>, engineName)
        : ChartRows.of(rowsText, source)
    if (!rows.length && !ServerCharts.hasOwnRows(spec as Record<string, unknown>)) return undefined
    const engine = await server.load({ page: this.page!, read: (address) => this.rowsText(address) })
    const { drawing } = await engine.draw({
      spec: spec as Record<string, unknown>,
      rows,
      width,
      height,
      document: ChartsOnServer.document(),
      colors: ChartStandIns,
      ...(draw !== undefined && { draw })
    })
    return { markup: drawing.outerHTML, ...(rowsText !== undefined && { data: { rowsText } }) }
  }

  /** Close the headless page, when it has one.  NEVER throws. */
  async stop(): Promise<void> {
    await this.page?.stop()
  }

  ////////////////
  // ## Rows
  ////////////////

  /**
   * `address`' text (rows, or a d3 module):  read through the page server, or fetched;  shared, and remembered for
   * `dataKey()`.
   */
  private async rowsText(address: string): Promise<string> {
    const text = await this.rowsAnswers.answer(address, address, () => this.read(address))
    const last = this.lastRows.get(address)
    if (last?.text !== text) this.lastRows.set(address, { text, hash: textHash(text), at: Date.now() })
    else last.at = Date.now()
    return text
  }

  /** Read `address`:  a path on this server through it, a web address as it is.  Throws on a failure or a big file. */
  private async read(address: string): Promise<string> {
    const url = address.startsWith("/") ? `${this.serverUrl()}${address}` : address
    const response = await fetch(url, { signal: AbortSignal.timeout(READ_LIMIT_MS) })
    if (!response.ok) throw new Error(`ChartsOnServer:  ${address} answered ${response.status}`)
    const text = await response.text()
    if (text.length > ROWS_SIZE_LIMIT)
      throw new Error(`ChartsOnServer:  ${address} is too big to draw ahead;  the page draws it itself`)
    return text
  }

  ////////////////
  // ## The server-side document
  ////////////////

  /**
   * A server-side document to draw in (linkedom), which Plot writes as it would a page's.
   * - Plot sets an element's `style` property to text;  linkedom's has no setter, so one is added once, writing the
   *   `style` attribute, as a browser's does.
   */
  static document(): Document {
    const { document } = parseHTML("<!doctype html><html><body></body></html>")
    if (!ChartsOnServer.isStyleSettable) {
      // an HTML element's prototypes and an SVG one's:  Plot draws both (a legend's `<div>`, the `<svg>`)
      for (const element of [document.createElement("div"), document.createElementNS(SVG, "svg")]) {
        let proto = Object.getPrototypeOf(element) as object | null
        while (proto && !Object.getOwnPropertyDescriptor(proto, "style")) proto = Object.getPrototypeOf(proto) as object
        const style = proto && Object.getOwnPropertyDescriptor(proto, "style")
        if (!proto || !style?.get || style.set) continue
        Object.defineProperty(proto, "style", {
          ...style,
          set(this: Element, value: unknown) {
            this.setAttribute("style", String(value))
          }
        })
      }
      ChartsOnServer.isStyleSettable = true
    }
    return document as unknown as Document
  }

  /** Has `document()` given linkedom's elements a `style` setter? */
  private static isStyleSettable = false
}

/** An engine's server half (`ChartsOnServer.engines`). */
export type ServerChartEngine = {
  /**
   * its engine, loaded each time it draws;  handed the headless page, for one that draws in it, and the drawer's read
   * of an address (a d3 module's), shared and remembered as rows are
   */
  load(context: { page: DrawingPage; read: (address: string) => Promise<string> }): Promise<ChartEngine>
  /** it draws in the headless page (`DrawingPage`):  a server with none leaves it to the page */
  isInPage?: boolean
}

/** `new ChartsOnServer()` props. */
export type ChartsOnServerProps = {
  /** where the page server is, asked when a chart's rows are read (it's listening by then) */
  serverUrl: () => string
  /** the headless page Plotly's charts draw in;  none:  the page draws them */
  page?: DrawingPage
  /** how long an address' rows are kept before they're read again;  default 30s */
  rowsSeconds?: number
}

/** What an address gave last. */
type LastRows = { text: string; hash: string; at: number }

/** `value` as a number, `undefined` for none or not one. */
function numberOf(value: string | null): number | undefined {
  if (value === null || !value.trim()) return undefined
  const number = Number(value)
  return Number.isFinite(number) ? number : undefined
}

/** SVG's namespace. */
const SVG = "http://www.w3.org/2000/svg"

/** How long an address' rows are kept before they're read again, in seconds:  as the places' shared answers. */
const ROWS_SECONDS = 30

/** The longest a read of rows may take, in ms. */
const READ_LIMIT_MS = 10_000

/** The most text of rows drawn ahead:  past it, the page draws the chart itself. */
const ROWS_SIZE_LIMIT = 5 * 1024 * 1024
