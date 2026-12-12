/**
 * The types `<ui-chart>`'s files share:  the element, and the ENGINE SEAM every chart engine meets.
 * - PURE DATA, types only:  an engine's lazy chunk, and the page server's drawer (`ChartsOnServer`), read it
 *   without loading the element.
 *
 * ## The engine seam
 *
 * A chart ENGINE is a chart language:
 * Observable Plot (`PlotEngine`), Plotly (`PlotlyEngine`), or d3 with your own module (`D3Engine`).
 * - Engines are an open list by name (`engine="plot"`):  `UIChart.engines`, each a loader of its lazy chunk.
 * - Every engine meets ONE shape, `ChartEngine`:  it's handed a `ChartDrawRequest` and gives back a `DrawnChart`.
 *   - In:  the description (the engine's own JSON), the rows, the size, a document to draw in, the stand-in colours.
 *   - Out:  an `<svg>` whose marks carry their row numbers (`data-row`), so the element's own hover layer, arrow keys
 *     and table work the same for every engine.
 * - The document is the page's here;  on the server it's a server-side one (linkedom),
 *   so the same engine code draws a chart ahead.
 * - The colours:  an engine draws with `ChartStandIns` (the kit's `spell/util/diagram/MermaidThemes`),
 *   colours no chart would pick;  the element then swaps each for its token, so one drawing follows any theme.
 *   An engine must pass them through untouched.
 * - Plotly (`PlotlyEngine`):  `Plotly.newPlot()` draws into a node of the page, `extendTraces()` adds points
 *   (`ChartEngine.add()`);  its rows are its traces' points, one a row (`PlotlyFigure`).
 *   It needs a real page to measure text:
 *   on the server it draws in the ONE headless page Mermaid draws in too (`DrawingPage`, `PlotlyOnServer`).
 * - d3 (`D3Engine`):  the page's own module (`draw="./bars.js"`), a function giving back the `<svg>`.
 *   - It's handed this same request, plus d3 and an empty `<svg>` to draw in (`D3DrawRequest`).
 *   - The request IS its API, so its marks carry `data-row` as Plot's do.
 *   - On the server it runs in the server's own process (`D3OnServer`), only a module the page server serves.
 */

/** One row of a chart's data:  a column's name to its value. */
export type ChartRow = Record<string, unknown>

/** What the element hands an engine to draw. */
export type ChartDrawRequest = {
  /** the description, in the engine's own JSON (Plot's:  `{ marks: [{ type: "barY", x, y }], y: { grid: true } }`) */
  spec: Record<string, unknown>
  /** the rows:  the `data` property's, a `source` file's, or the description's own `data` */
  rows: ChartRow[]
  /** the width to draw at, in CSS pixels;  the drawing then scales to fit its box */
  width: number
  /** the height to draw at, in CSS pixels;  left out:  the engine picks one for what it draws (a bar a category) */
  height?: number
  /** the document to make the `<svg>` in:  the page's, or a server-side one */
  document: Document
  /** the stand-in colours to draw with, swapped for tokens after (`ChartStandIns`) */
  colors: ChartColors
  /** with d3:  the module that draws, its address as the chart's `draw` names it (`./bars.js`) */
  draw?: string
}

/**
 * What a d3 module's function is handed (`D3Engine`):
 * the request, its height always given, d3, and an empty `<svg>` to draw in.
 */
export type D3DrawRequest = ChartDrawRequest & {
  /** the height to draw at:  the chart's `height`, else 400 */
  height: number
  /** an empty `<svg>` of `document`, `width` by `height`, its `viewBox` set:  draw in it, and return it */
  svg: SVGSVGElement
  /** d3 itself:  a page's module can't import it by name, and the server runs the same module */
  d3: typeof import("d3")
}

/** A d3 chart's module, `<ui-chart engine="d3" draw="./bars.js">`:  its default export draws (or its `draw`). */
export type D3ChartModule = {
  /**
   * Draw the chart, and return the `<svg>` drawn (or nothing:  the one handed in).
   * - each mark a person can point at carries `data-row` (its row's index) and `data-mark` (`0`)
   * - colours as handed (`colors.series[0]`), untouched:  the element swaps them for the theme's
   */
  default: (request: D3DrawRequest) => Element | void | Promise<Element | void>
}

/** The stand-in colours an engine draws with. */
export type ChartColors = {
  /** one per series, in order */
  series: readonly string[]
  /** text, axes, tick marks */
  ink: string
  /** grid lines */
  grid: string
  /** behind the drawing */
  background: string
  /** a mark no column colours:  one series alone, or a line over series (an average, a goal) */
  single: string
}

/** What an engine gives back. */
export type DrawnChart = {
  /**
   * the drawing:  an `<svg>`, or a `<figure>` round one with its legend or title;
   * each mark a person can point at carries `data-row` (its row's index in its mark's rows) and `data-mark`
   */
  drawing: Element
  /**
   * the description as drawn, after Spell's steps (`ChartSteps.prepare()`)
   * - the magic chart's marks picked, totals and running averages worked out into each mark's own `data`
   * - the element's tips and screen-reader description read it
   * - left out:  the description as it was
   */
  drawn?: ChartDescription
  /** each mark's rows, by mark:  what its shapes' `data-row` index;  a mark left out:  the chart's `rows` */
  markRows?: (ChartRow[] | undefined)[]
}

/** A chart engine:  one chart language. */
export type ChartEngine = {
  /**
   * Draw `request`.
   * - throws a `SourceError` (`render`) for a description it can't read, its message saying why
   */
  draw(request: ChartDrawRequest): DrawnChart | Promise<DrawnChart>
  /**
   * Add `added`, the rows that came after `previous`'s, to it in place, rather than drawing it again whole:
   * for a list of rows that keeps coming.
   * - `request` is the whole chart's, every row in it.
   * - Left out, or `undefined` back (a drawing it no longer holds, a new series):  the element calls `draw()`.
   * - Plotly's (`extendTraces()`);  Plot draws again whole, quick under about 10,000 points.
   */
  add?(previous: DrawnChart, request: ChartDrawRequest, added: ChartRow[]): Promise<DrawnChart | undefined>
}

/** A mark of a description, as the hover layer reads it:  which columns its tip names. */
export type ChartMarkColumns = {
  /** the column across, when it's named */
  x?: string
  /** the column up, when it's named */
  y?: string
  /** the column that picks the series' colour, when it's named */
  series?: string
}

/** An action a page adds to a chart's `...` menu (`addAction()`). */
export type ChartAction = {
  /** what the menu says */
  label: string
  /** its icon, a `<ui-icon>` name */
  icon?: string
  /** what it does, handed the chart's element */
  run: (chart: HTMLElement) => void
}

/** What `ui-hovered` and `ui-selecting` say:  the mark and its row. */
export type ChartHit = {
  /** the row's index in the chart's rows */
  index: number
  /** the row itself */
  row: ChartRow
  /** the mark's index in the description */
  mark: number
}

////////////////
// ## The description Spell writes
////////////////

/**
 * A chart's description:  Observable Plot's own JSON, plus a few keys of the element's own.
 * - What a Spell program compiles to, and what a page may write by hand:
 *   every key below works in a `<script type="application/json">` inside `<ui-chart>` too.
 * - Plot's keys pass through untouched (`x`, `y`, `color`, `fx`, `title`, `subtitle`, `caption` ...);
 *   the element's own are read, then taken out before Plot sees them.
 * - Spell's steps run first, on every engine (`ChartSteps.prepare()`):  the magic pick, then for each mark its
 *   time steps, its totals, then its running averages, within each panel.
 * - A chart with no settings gets Spell's look (`PlotEngine`):  grid lines across only, no arrows on the axes'
 *   names, the value axis on round numbers from 0, a legend on top when a colour stands for a column.
 *   Any of Plot's own settings for these wins.
 *
 * E.g. `draw a stacked bar chart of the sales with the total of amount for each month and a colour for each region`,
 * then `a line with the 3-month average of orders for each month, on the right axis`:
 *
 * ```json
 * {
 *   "marks": [
 *     { "type": "barY", "x": "date", "interval": "month", "y": "amount", "reduce": "sum", "fill": "region" },
 *     { "type": "lineY", "x": "date", "interval": "month", "y": "orders", "reduce": "sum",
 *       "running": { "reduce": "mean", "k": 3 }, "axis": "right", "label": "Average" }
 *   ],
 *   "x": { "format": "abbreviated months" },
 *   "y": { "format": "money" },
 *   "yRight": { "label": "Orders", "format": "thousands" }
 * }
 * ```
 */
export type ChartDescription = Record<string, unknown> & {
  /** the layers, Plot's marks by name, each with the element's own keys too (`ChartMark`) */
  marks?: ChartMark[]
  /** the rows, when the description carries its own:  the `data` property and `source` win over them */
  data?: ChartRow[]
  /** NO `marks`:  Spell picks them from the kinds of the columns (`ChartMagic`) */
  magic?: ChartMagic
  /** the axis across:  Plot's scale options, plus `format` */
  x?: ChartAxis
  /** the axis up:  Plot's scale options, plus `format` */
  y?: ChartAxis
  /**
   * the second axis up, on the right, for the marks with `"axis": "right"`:  `label`, `format`, `domain`.
   * - Plot has none of its own:  the right marks' values are mapped onto the left scale, and the right-hand axis
   *   drawn with the values they stand for.
   */
  yRight?: ChartAxis
  /**
   * what a screen reader says the chart shows
   * - left out:  written from the layers ("A bar chart of the total of amount for each month")
   * - the element's `description` attribute wins over both
   */
  description?: string
}

/** One layer of a description:  a Plot mark, with the element's own keys. */
export type ChartMark = Record<string, unknown> & {
  /** Plot's mark function:  `barY`, `barX`, `lineY`, `dot`, `areaY`, `ruleY`, `cell`, `text` ... */
  type: string
  /**
   * add rows up first:  the rows grouped by each of the mark's columns but its value,
   * and its value column worked out for each group.
   * - grouped by:  `x` across, the series' `fill`, `stroke` or `z`, the panels' `fx` and `fy`
   * - the value column:  `y`;  `x` for a mark lying down (`barX`);  `fill` for a `cell`
   * - `"sum"`:  the total of;  `"count"`:  the number of rows (into `y`'s name, else `count`);
   *   `"mean"`:  the average of;  `"max"`:  the biggest of;  `"min"`:  the smallest of
   */
  reduce?: ChartReduce
  /**
   * a running average or total of the value, after `reduce`:  worked out along `x`, within each panel and series,
   * so a chart split into one for each year starts again each January.
   * - `k`:  how many steps back, this one included ("the 3-month average":  `k: 3`);  the first ones average fewer.
   *   Left out:  from the first one on (a running total).
   */
  running?: { reduce: "mean" | "sum"; k?: number }
  /** dates along `x` (`y` for a mark lying down) taken back to the start of their `interval`, in world time (UTC) */
  interval?: ChartInterval
  /** `"right"`:  on the second axis, `yRight` */
  axis?: "left" | "right"
  /** the layer's name:  its tip says it, and the screen-reader description ("titled "Average"") */
  label?: string
}

/** What the magic chart is told, when only its rows are named (`draw a chart of the sales`). */
export type ChartMagic = {
  /**
   * the columns in the order their kind of thing declares them, with their kinds
   * - left out:  read from the rows (a number, a date or ISO date text, else a category)
   */
  columns?: ChartColumn[]
  /** `true`:  one dot a row, never added up (`... with a dot for each sale`) */
  each?: boolean
  /**
   * the mark to draw, its columns still picked from their kinds
   * - `draw a bar chart of the sales` is `{ "type": "barY" }`
   * - a mark lying down (`barX`) takes them the other way round
   * - a line or dots colour their series by `stroke`, the rest by `fill`
   * - left out:  the table picks the mark too
   */
  type?: string
}

/** A column the magic chart may pick, and its kind. */
export type ChartColumn = {
  /** the column's name in each row */
  name: string
  /** what its values are */
  kind: ChartColumnKind
}

/** What a column's values are, to the magic chart. */
export type ChartColumnKind = "number" | "date" | "category"

/** An axis' settings:  Plot's scale options, plus a format word. */
export type ChartAxis = Record<string, unknown> & {
  /**
   * how its values are written, as a word (`ChartFormatWord`):  the detailed chart page's words
   * - numbers:  `money`, `thousands`, `percents`, `1 decimal` (`2 decimals` ...)
   * - dates:  `abbreviated months`, `months and years`, `quarters`
   * - Turned into d3's format for Plot (`money` => `$~s`);  the tips say the full value the same way.
   * - Plot's own `tickFormat` wins over it.
   */
  format?: ChartFormatWord
  /** the axis' name */
  label?: string
}

/** How totals are worked out:  see `ChartMark.reduce`. */
export type ChartReduce = "sum" | "count" | "mean" | "max" | "min"

/** The steps dates are taken back to:  see `ChartMark.interval`. */
export type ChartInterval = "day" | "week" | "month" | "quarter" | "year"

/** The format words an axis takes:  a closed list, plus `<n> decimals`. */
export type ChartFormatWord =
  | "money"
  | "thousands"
  | "percents"
  | `${number} decimal`
  | `${number} decimals`
  | "abbreviated months"
  | "months and years"
  | "quarters"
