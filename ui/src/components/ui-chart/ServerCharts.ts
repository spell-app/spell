/****************
 * ### `ServerCharts`
 * What `<ui-chart>` and the page server's chart drawer (`ChartsOnServer`, epic `ui-chart` P4) agree on, so a chart
 * drawn ahead is found by the same key in the page and on the server (`GivenDrawings`, `SRV.Drawings.keyFor()`).
 * - `isMarked()`:  drawn ahead only when the chart says so, `render="server"`
 * - `itemFor()`:  the drawing item, the same from the page's attributes and from the served HTML
 * - `addressOf()`:  its `source` as one address, wherever the page is:  `sales.csv` on `/reports/q1.html` is
 *   `/reports/sales.csv`;  a d3 chart's module (`draw`) the same way
 * - `isRunnable()`:  a d3 module the server may run:  a JavaScript file the page server itself serves
 * - STATIC and pure data:  no DOM, no engine, so the element's chunk and node share it.
 ****************/
export class ServerCharts {
  /** The kind of drawing a chart is (`SRV.DrawingItem.kind`). */
  static readonly KIND = "chart"

  /** The tag the drawer finds. */
  static readonly TAG = "ui-chart"

  /** `render`'s value for a chart drawn ahead on the page server. */
  static readonly SERVER = "server"

  /** The engine when none is named. */
  static readonly DEFAULT_ENGINE = "plot"

  /** d3's engine name:  a module of the page's own draws the chart (`draw`;  `D3Engine`). */
  static readonly D3_ENGINE = "d3"

  /** The width a chart is drawn at ahead, with no `width`:  the server can't measure its box. */
  static readonly DEFAULT_WIDTH = 640

  /** Is a chart whose `render` is `render` drawn ahead? */
  static isMarked(render: string | null | undefined): boolean {
    return render === ServerCharts.SERVER
  }

  /** The drawing item of a chart:  its engine, size and rows' address as settings, its description as the text. */
  static itemFor({ engine, width, height, source, draw, text }: ServerChartAttributes): ServerChartItem {
    const settings: ServerChartSettings = {
      engine: engine || ServerCharts.DEFAULT_ENGINE,
      width: width ?? ServerCharts.DEFAULT_WIDTH,
      ...(height !== undefined && { height }),
      ...(source !== undefined && { source }),
      ...(draw !== undefined && { draw })
    }
    return { kind: ServerCharts.KIND, settings, text }
  }

  /**
   * `source` as an address the server can read, from a page at `path`:  a path on the page's own server
   * (`/reports/sales.csv`), or a web address (`https://...`);  `undefined` for any other kind.
   */
  static addressOf(source: string, path = "/"): string | undefined {
    let url: URL
    try {
      url = new URL(source, `${HERE}${path.startsWith("/") ? path : `/${path}`}`)
    } catch {
      return undefined
    }
    if (url.origin === HERE) return url.pathname + url.search
    return WEB.test(url.protocol) ? url.href : undefined
  }

  /** Can the server read `address` (`addressOf()`'s)? */
  static isReadable(address: string): boolean {
    return (address.startsWith("/") && !address.startsWith("//")) || /^https?:\/\//i.test(address)
  }

  /**
   * May the server run the d3 module at `address` (`addressOf()`'s)?  Only a JavaScript file on the page server
   * itself (`/charts/bars.js`):  never one from elsewhere on the web.
   */
  static isRunnable(address: string): boolean {
    return address.startsWith("/") && !address.startsWith("//") && JS_MODULE.test(address)
  }

  /** Does a mark of `spec` carry rows of its own (`{ "type": "ruleY", "data": [0] }`)? */
  static hasOwnRows(spec: Record<string, unknown>): boolean {
    const marks = spec.marks
    return Array.isArray(marks) && marks.some((mark) => !!mark && typeof mark === "object" && "data" in mark)
  }
}

/** What `itemFor()` reads off a chart. */
export type ServerChartAttributes = {
  /** `engine`;  none:  Plot */
  engine?: string | null
  /** `width`;  none:  `DEFAULT_WIDTH` */
  width?: number
  /** `height`;  none:  the engine picks one */
  height?: number
  /** `source` as one address (`addressOf()`);  none:  the rows are in the description */
  source?: string
  /** a d3 chart's module (`draw`), as one address (`addressOf()`);  none:  not a d3 chart */
  draw?: string
  /** the description, as the JSON child's text;  `""` for a d3 chart with none */
  text: string
}

/** A chart's drawing settings:  what it's drawn from besides its description. */
export type ServerChartSettings = {
  /** the engine's name */
  engine: string
  /** the width it's drawn at */
  width: number
  /** the height it's drawn at, when given */
  height?: number
  /** where its rows are, when not in the description */
  source?: string
  /** a d3 chart's module, the address the server reads it from */
  draw?: string
}

/** A chart's drawing item:  the kit's `SRV.DrawingItem`. */
export type ServerChartItem = { kind: string; settings: ServerChartSettings; text: string }

/** A stand-in origin for the page's own server:  an address on it is kept as its path. */
const HERE = "http://page.invalid"

/** A JavaScript module's address:  `.js` or `.mjs`. */
const JS_MODULE = /\.m?js([?#]|$)/i

/** The web's protocols. */
const WEB = /^https?:$/i
