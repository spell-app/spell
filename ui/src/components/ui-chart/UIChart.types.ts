/**
 * The types `<ui-chart>`'s files share:  the element, and the ENGINE SEAM every chart engine meets.
 * - PURE DATA, types only:  an engine's lazy chunk, and later the page server's drawer (epic `ui-chart` P5), read it
 *   without loading the element.
 *
 * ## The engine seam
 *
 * A chart ENGINE is a chart language:  Observable Plot today (`PlotEngine`);  Plotly and d3 next (epic `ui-chart` P3).
 * - Engines are an open list by name (`engine="plot"`):  `UIChart.engines`, each a loader of its lazy chunk.
 * - Every engine meets ONE shape, `ChartEngine`:  it's handed a `ChartDrawRequest` and gives back a `DrawnChart`.
 *   - In:  the description (the engine's own JSON), the rows, the size, a document to draw in, the stand-in colours.
 *   - Out:  an `<svg>` whose marks carry their row numbers (`data-row`), so the element's own hover layer, arrow keys
 *     and table work the same for every engine.
 * - The document is the page's here;  on the server (P5) it's a server-side one (linkedom), so the same engine code
 *   draws a chart ahead.
 * - The colours:  an engine draws with `ChartStandIns` (the kit's `spell/util/diagram/MermaidThemes`), colours no
 *   chart would pick;  the element then swaps each for its token, so one drawing follows any theme.
 *   An engine must pass them through untouched.
 * - Plotly (P3, looked at for this shape):  `Plotly.newPlot()` draws into a node, `react()` updates in place,
 *   `extendTraces()` adds points;  its rows are the figure's own, so `rows` is a hint it may ignore.
 *   It needs a real page to measure text:  on the server it draws in the headless page Mermaid's drawer keeps open.
 * - d3 (P3):  the page's own module (`draw="./chart.ts"`), a function taking this same request and giving back an
 *   `<svg>`:  the request IS its API, so its marks carry `data-row` as Plot's do.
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
  /** the height to draw at, in CSS pixels */
  height: number
  /** the document to make the `<svg>` in:  the page's, or a server-side one */
  document: Document
  /** the stand-in colours to draw with, swapped for tokens after (`ChartStandIns`) */
  colors: ChartColors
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
}

/** What an engine gives back. */
export type DrawnChart = {
  /**
   * the drawing:  an `<svg>`, or a `<figure>` round one with its legend or title;
   * each mark a person can point at carries `data-row` (its row's index in `rows`) and `data-mark`
   */
  drawing: Element
}

/** A chart engine:  one chart language. */
export type ChartEngine = {
  /**
   * Draw `request`.
   * - throws a `SourceError` (`render`) for a description it can't read, its message saying why
   */
  draw(request: ChartDrawRequest): DrawnChart | Promise<DrawnChart>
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
