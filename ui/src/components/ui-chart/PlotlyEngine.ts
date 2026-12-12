import Plotly, { type PlotlyGraph } from "plotly.js-basic-dist-min"

// Import directly:  the lazy chunk takes the one error class it throws from `core`'s own file (see `MermaidEngine`)
import { SourceError } from "spell/ui/runtime/runtime.types"
import { PlotlyFigure, type Figure, type PlotlyDrawn, type Trace } from "./PlotlyFigure"
import type { ChartColors, ChartDrawRequest, ChartEngine, ChartRow, DrawnChart } from "./UIChart.types"

/****************
 * ### `PlotlyEngine`
 * Plotly, in `<ui-chart engine="plotly">`'s LAZY chunk:  the ONLY file that imports Plotly,
 * loaded on the first draw of a Plotly chart (`UIChart.engines.plotly`), so a page with no Plotly chart pays nothing.
 * - Plotly's SMALLER build (`plotly.js-basic-dist-min`):  scatter, bar and pie, about 330 KB.
 *   A figure of another kind is a `SourceError` saying so.
 * - A `ChartEngine` (`UIChart.types.ts`, the engine seam):  a request in, an `<svg>` out, each point's row on it.
 * - The description is a figure as Python's `fig.to_json()` writes it, its rows its traces' points (`PlotlyFigure`).
 * - Plotly draws into a node of the request's document, out of sight:  it needs a real page, to measure its text.
 *   The drawing handed back is a copy of what it drew, as ONE `<svg>`:
 *   - Plotly's own layers for hovering, dragging and zooming left out:
 *     the chart's hover layer and keys are Spell UI's, the same for every engine, so Plotly's hover is off
 *   - each point (a dot, a bar, a slice) carries `data-row`, its index in its trace's rows, and `data-mark`, its trace
 *   - a trace drawn as a line alone gets dots no one sees, one a point, so a person can point at each, as Plot's do
 * - Its colours are the stand-ins (`ChartColors`):  the series' colours as Plotly's `colorway`,
 *   the ink, grid and background as the layout's;  the element swaps them for tokens.
 *   - An edge drawn 0 wide loses its colour:  Plotly gives it its own grey, which paints nothing.
 *   - The template Python adds to every figure (`layout.template`, its own colours) is left out,
 *     and its colours, where a trace names one, stand for the series' (`themed()`):
 *     so a figure from Python follows the page's theme.
 *   - A colour the figure sets itself, anywhere else, is kept.
 * - A list of rows that keeps coming adds its points in place, with Plotly's own call (`add()`, `extendTraces()`):
 *   the graph Plotly drew is kept for that, beside its drawing (`LIVE`), and let go with it.
 * - Knows nothing of the element:  a request in, a drawing out.
 * - The docs pages' bundle and the built editor bundle no Plotly:
 *   their builds send `plotly.js-basic-dist-min` to Spell UI's one build of the engines, `/_ui/engines/plotly.js` (`DiagramEngines`).
 * - On the page server:  drawn in the ONE headless page Mermaid draws in too (`PlotlyOnServer`, `DrawingPage`).
 ****************/
export class PlotlyEngine implements ChartEngine {
  /** The one engine:  static, as what it keeps is kept by drawing. */
  static readonly instance = new PlotlyEngine()

  /**
   * `request` drawn with Plotly.
   * - throws a `SourceError` (`render`) for a figure it can't draw, its message saying why
   */
  async draw(request: ChartDrawRequest): Promise<DrawnChart> {
    const figure = PlotlyEngine.figureOf(request.spec)
    const drawnWith = PlotlyFigure.drawnWith(request.spec, figure, request.rows)
    const host = PlotlyEngine.hostIn(request.document, request)
    try {
      const traces = PlotlyEngine.themed(drawnWith.traces, figure.layout, request.colors)
      await Plotly.newPlot(host, traces, PlotlyEngine.layoutFor(figure.layout, request, traces), CONFIG)
      return PlotlyEngine.drawn(host as PlotlyGraph, drawnWith, request)
    } catch (error) {
      Plotly.purge(host)
      if (error instanceof SourceError) throw error
      throw new SourceError((error as Error)?.message ?? String(error), { cause: { kind: "render", error } })
    } finally {
      host.remove()
    }
  }

  /**
   * `added`'s points put into `previous`'s graph with Plotly's own call (`extendTraces()`), not drawn again whole.
   * - `undefined` when `previous` isn't one of its drawings, or a row starts a series no trace has:  draw again.
   */
  async add(previous: DrawnChart, request: ChartDrawRequest, added: ChartRow[]): Promise<DrawnChart | undefined> {
    const graph = LIVE.get(previous.drawing)
    if (!graph || !added.length) return undefined
    const figure = PlotlyEngine.figureOf(request.spec)
    const drawnWith = PlotlyFigure.drawnWith(request.spec, figure, request.rows)
    const counts = (previous.markRows ?? []).map((rows) => rows?.length ?? 0)
    if (drawnWith.traces.length !== counts.length) return undefined
    // each trace's new points, by the kind of list they go in:  a pie's labels and values, else x and y
    const updates = new Map<string, { update: Record<string, unknown[][]>; indices: number[] }>()
    drawnWith.markRows.forEach((rows, index) => {
      const fresh = rows.slice(counts[index])
      if (!fresh.length) return
      const isPie = PlotlyFigure.typeOf(drawnWith.traces[index]!) === "pie"
      const [first, second] = isPie ? (["labels", "values"] as const) : (["x", "y"] as const)
      const [firstColumn, secondColumn] = isPie ? ["label", "value"] : ["x", "y"]
      const group = updates.get(first) ?? { update: { [first]: [], [second]: [] }, indices: [] }
      group.update[first]!.push(fresh.map((row) => row[firstColumn]))
      group.update[second]!.push(fresh.map((row) => row[secondColumn]))
      group.indices.push(index)
      updates.set(first, group)
    })
    request.document.body.append(graph)
    try {
      for (const { update, indices } of updates.values()) await Plotly.extendTraces(graph, update, indices)
      LIVE.delete(previous.drawing)
      return PlotlyEngine.drawn(graph, drawnWith, request)
    } finally {
      graph.remove()
    }
  }

  ////////////////
  // ## The figure
  ////////////////

  /**
   * `spec` as a figure.
   * - throws a `SourceError` (`render`) when it isn't one Plotly's smaller build draws:
   *   no list of traces, or a trace of a kind it hasn't (`heatmap`, `scatter3d` ...)
   */
  static figureOf(spec: Record<string, unknown>): Figure {
    const { data, layout } = spec
    if (!Array.isArray(data) || data.some((trace) => !trace || typeof trace !== "object" || Array.isArray(trace)))
      throw PlotlyEngine.problem('A Plotly figure needs its traces in a list, "data":  [{ "type": "bar", ... }]')
    for (const trace of data as Trace[]) {
      const type = PlotlyFigure.typeOf(trace)
      if (!PlotlyFigure.KINDS.has(type))
        throw PlotlyEngine.problem(
          `Plotly's smaller build draws scatter, bar and pie charts:  a "${type}" trace isn't one of them`
        )
    }
    if (layout !== undefined && (!layout || typeof layout !== "object" || Array.isArray(layout)))
      throw PlotlyEngine.problem('A Plotly figure\'s "layout" is an object of settings')
    return { data: data as Trace[], layout: (layout ?? {}) as Record<string, unknown> }
  }

  /**
   * The layout drawn:  the figure's, with the request's size and stand-in colours wherever it sets none,
   * and Plotly's own hover, dragging and zooming off.
   * - Its template left out:  Python adds one to every figure, and its colours would win over the theme's.
   * - Margins Spell's, smaller than Plotly's:  each axis grows its own as its labels need (`automargin`).
   */
  static layoutFor(
    own: Record<string, unknown>,
    { width, height, colors }: ChartDrawRequest,
    traces: Trace[] = []
  ): Record<string, unknown> {
    const { template: _template, width: _width, height: _height, autosize: _autosize, ...layout } = own
    const objectOf = (value: unknown) =>
      (value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Record<string, unknown>
    const types = new Set(traces.map((trace) => PlotlyFigure.typeOf(trace)))
    // bars:  lines across only, as Plot's;  a line down each category would cut between its bars
    const hasBars = types.has("bar")
    const axes: Record<string, unknown> = {}
    for (const key of new Set(["xaxis", "yaxis", ...Object.keys(layout).filter((name) => AXIS.test(name))]))
      axes[key] = {
        ...(hasBars && key.startsWith("x") && { showgrid: false }),
        color: colors.ink,
        gridcolor: colors.grid,
        linecolor: colors.grid,
        zerolinecolor: colors.grid,
        tickcolor: colors.grid,
        automargin: true,
        ...objectOf(layout[key])
      }
    const hasTitle = PlotlyFigure.titleOf(own) !== undefined
    // pies alone:  no axis under them, so no room kept for one
    const margin = {
      ...(hasTitle ? MARGIN_UNDER_TITLE : MARGIN),
      ...(types.size === 1 && types.has("pie") && PIE_MARGIN)
    }
    return {
      colorway: colors.series,
      ...layout,
      paper_bgcolor: layout.paper_bgcolor ?? colors.background,
      plot_bgcolor: layout.plot_bgcolor ?? colors.background,
      font: { family: FONT, size: FONT_SIZE, color: colors.ink, ...objectOf(layout.font) },
      margin: { ...margin, ...objectOf(layout.margin) },
      legend: { ...LEGEND, bgcolor: colors.background, bordercolor: colors.grid, ...objectOf(layout.legend) },
      ...axes,
      width,
      height: height ?? DEFAULT_HEIGHT,
      autosize: false,
      hovermode: false,
      dragmode: false
    }
  }

  /**
   * `traces` in the theme's colours:
   * - each colour of the figure's template (or Plotly's own when it has none) a trace names
   *   stands for the series' at the same place:  `#636efa`, the template's first, is the first series' stand-in
   * - a bar's or a slice's text over it in white, beside it in the ink:
   *   Plotly would pick black or white for each,
   *   and the background's colour is often `transparent`, which would hide it
   * - a slice's edge in the background's colour
   */
  static themed(traces: Trace[], layout: Record<string, unknown>, colors: ChartColors): Trace[] {
    const template = (layout.template as { layout?: { colorway?: unknown } } | undefined)?.layout?.colorway
    const theirs = (Array.isArray(template) ? template : [...PLOTLY_PY_COLORWAY, ...PLOTLY_JS_COLORWAY]).map((color) =>
      String(color).toLowerCase()
    )
    const seriesFor = (color: string) => {
      const at = theirs.indexOf(color.toLowerCase())
      return at < 0 ? color : colors.series[(at % SERIES_STEP) % colors.series.length]!
    }
    // a colour setting's value:  a colour, or a list of them (a slice each)
    const swapped = (value: unknown): unknown =>
      typeof value === "string" ? seriesFor(value) : Array.isArray(value) ? value.map(swapped) : withColors(value)
    const withColors = (value: unknown): unknown =>
      value && typeof value === "object" && !Array.isArray(value)
        ? Object.fromEntries(
            Object.entries(value).map(([key, inner]) => [key, COLOR_KEY.test(key) ? swapped(inner) : withColors(inner)])
          )
        : value
    return traces.map((trace) => {
      const themed = withColors(trace) as Trace
      const type = PlotlyFigure.typeOf(trace)
      if (type === "scatter") return themed
      const marker = (themed.marker ?? {}) as Record<string, unknown>
      const line = (marker.line ?? {}) as Record<string, unknown>
      return {
        ...themed,
        insidetextfont: { color: TEXT_ON_A_MARK, ...(themed.insidetextfont as object | undefined) },
        outsidetextfont: { color: colors.ink, ...(themed.outsidetextfont as object | undefined) },
        ...(type === "pie" && { marker: { ...marker, line: { color: colors.background, ...line } } })
      }
    })
  }

  ////////////////
  // ## The drawing
  ////////////////

  /** A node of `document` out of sight, the request's size, for Plotly to draw in:  in the page while it draws. */
  private static hostIn(document: Document, { width, height }: ChartDrawRequest): HTMLElement {
    const host = document.createElement("div")
    host.setAttribute("aria-hidden", "true")
    host.style.cssText = `position: absolute; inset-inline-start: -100000px; inset-block-start: 0; visibility: hidden; width: ${width}px; height: ${height ?? DEFAULT_HEIGHT}px`
    document.body.append(host)
    return host
  }

  /**
   * What `graph` drew, as the element's drawing:
   * its points marked with their rows, copied into ONE `<svg>`,
   * without Plotly's layers for hovering, dragging and zooming.
   * - `graph` is kept beside it, for `add()`.
   */
  private static drawn(graph: PlotlyGraph, drawnWith: PlotlyDrawn, request: ChartDrawRequest): DrawnChart {
    PlotlyEngine.markPoints(graph)
    const dots = PlotlyEngine.hoverDots(graph, request.document)
    const { width } = request
    const height = request.height ?? DEFAULT_HEIGHT
    const drawing = request.document.createElementNS(SVG, "svg")
    drawing.setAttribute("xmlns", SVG)
    drawing.setAttribute("width", String(width))
    drawing.setAttribute("height", String(height))
    drawing.setAttribute("viewBox", `0 0 ${width} ${height}`)
    for (const paper of graph.querySelectorAll(":scope svg.main-svg"))
      for (const child of paper.children) drawing.append(child.cloneNode(true))
    if (dots.childElementCount) drawing.append(dots)
    for (const left of drawing.querySelectorAll(LEFT_OUT)) left.remove()
    // an edge drawn 0 wide keeps Plotly's own colour (a slice's, with no width set):
    // it paints nothing, so it goes
    for (const edge of drawing.querySelectorAll<SVGElement>('[style*="stroke-width: 0"]'))
      if (Number.parseFloat(edge.style.strokeWidth) === 0) edge.style.removeProperty("stroke")
    // Plotly's still picture lets a pointer through its slices:  the element's tips need it to stop on them
    for (const point of drawing.querySelectorAll<SVGElement>(`[${ROW_ATTRIBUTE}]`))
      point.style.removeProperty("pointer-events")
    // never drawn bigger than it was drawn:  its text would grow with the box
    drawing.style.width = `${width}px`
    LIVE.set(drawing, graph)
    return { drawing, drawn: drawnWith.spec, markRows: drawnWith.markRows }
  }

  /**
   * Each point Plotly drew, marked with its row (`data-row`, its index in its trace) and trace (`data-mark`):
   * a dot, a bar's shape, a slice's.
   */
  private static markPoints(graph: PlotlyGraph) {
    for (const trace of graph.querySelectorAll<Element & { __data__?: unknown }>("g.trace")) {
      const index = (trace.__data__ as { trace?: { index?: number } }[] | undefined)?.[0]?.trace?.index
      if (index === undefined) continue
      for (const point of trace.querySelectorAll<Element & { __data__?: { i?: number } }>(POINTS)) {
        const row = point.__data__?.i
        if (row === undefined) continue
        const shape = point.localName === "g" ? (point.querySelector("path") ?? point) : point
        shape.setAttribute(ROW_ATTRIBUTE, String(row))
        shape.setAttribute(MARK_ATTRIBUTE, String(index))
      }
    }
  }

  /**
   * Dots no one sees over each point of a trace drawn as a line alone, one a point, marked as a point is:
   * so a person can point at, and step to, each point on it.
   * - Placed by the graph's own axes (`c2p()`).
   */
  private static hoverDots(graph: PlotlyGraph, document: Document): Element {
    const group = document.createElementNS(SVG, "g")
    group.setAttribute("class", HOVER_DOTS_CLASS)
    const layout = graph._fullLayout
    for (const points of graph.calcdata ?? []) {
      const trace = (points[0] as { trace?: PlottedTrace } | undefined)?.trace
      if (!trace || trace.type !== "scatter" || trace.mode?.includes("markers") || trace.visible !== true) continue
      const xAxis = layout[axisKey(trace.xaxis)] as PlottedAxis | undefined
      const yAxis = layout[axisKey(trace.yaxis)] as PlottedAxis | undefined
      if (!xAxis || !yAxis) continue
      points.forEach((point, at) => {
        const { x, y } = point as { x?: number; y?: number }
        const cx = xAxis._offset + xAxis.c2p(x)
        const cy = yAxis._offset + yAxis.c2p(y)
        if (!Number.isFinite(cx) || !Number.isFinite(cy)) return
        const dot = document.createElementNS(SVG, "circle")
        for (const [name, value] of Object.entries({
          cx: cx.toFixed(2),
          cy: cy.toFixed(2),
          r: String(HOVER_DOT_RADIUS),
          fill: "currentColor",
          "fill-opacity": "0",
          [ROW_ATTRIBUTE]: String((point as { i?: number }).i ?? at),
          [MARK_ATTRIBUTE]: String(trace.index)
        }))
          dot.setAttribute(name, value)
        group.append(dot)
      })
    }
    return group
  }

  /** A `SourceError` for a figure that can't be drawn, saying why. */
  private static problem(message: string): SourceError {
    return new SourceError(message, { cause: { kind: "render" } })
  }
}

/** A trace as Plotly drew it:  the settings `hoverDots()` reads. */
type PlottedTrace = { index: number; type: string; mode?: string; visible: unknown; xaxis?: string; yaxis?: string }

/** An axis as Plotly drew it:  where it starts, and a value along it in pixels. */
type PlottedAxis = { _offset: number; c2p(value: unknown): number }

/** The layout's key of a trace's axis:  `x` is `xaxis`, `x2` is `xaxis2`. */
function axisKey(id = "x"): string {
  return `${id.charAt(0)}axis${id.slice(1)}`
}

/** Each drawing's graph, kept for `add()`:  let go with the drawing. */
const LIVE = new WeakMap<Element, PlotlyGraph>()

/** Plotly's settings:  a still picture, no buttons, no messages in the console. */
const CONFIG = { staticPlot: true, displayModeBar: false, responsive: false, logging: 0 }

/** A layout's axis keys:  `xaxis`, `yaxis2` ... */
const AXIS = /^[xy]axis\d*$/

/** A trace's settings that hold colours:  `color`, `colors`, `fillcolor`, `bgcolor` ... */
const COLOR_KEY = /colou?rs?$/i

/** How many colours Plotly.py's template and Plotly's own colorway have each:  10. */
const SERIES_STEP = 10

/** Plotly.py's default template's colours, in order. */
const PLOTLY_PY_COLORWAY = [
  "#636efa",
  "#EF553B",
  "#00cc96",
  "#ab63fa",
  "#FFA15A",
  "#19d3f3",
  "#FF6692",
  "#B6E880",
  "#FF97FF",
  "#FECB52"
]

/** Plotly's own colours, with no template:  d3's ten. */
const PLOTLY_JS_COLORWAY = [
  "#1f77b4",
  "#ff7f0e",
  "#2ca02c",
  "#d62728",
  "#9467bd",
  "#8c564b",
  "#e377c2",
  "#7f7f7f",
  "#bcbd22",
  "#17becf"
]

/** The text it's drawn in:  the page's, as Plot's. */
const FONT = "inherit"

/** Its text's size, in pixels:  Plot's. */
const FONT_SIZE = 10

/** Text over a bar or a slice. */
const TEXT_ON_A_MARK = "#ffffff"

/** The legend:  in a row above the plot, at its start, as Plot's. */
const LEGEND = { orientation: "h", x: 0, xanchor: "left", y: 1, yanchor: "bottom" }

/** Margins of a figure of pies alone:  the same above and below. */
const PIE_MARGIN = { b: 16 }

/** Margins, in pixels:  Plotly's own (80 a side, 100 on top) leave the plot small. */
const MARGIN = { t: 16, r: 16, b: 40, l: 48, pad: 0 }

/** Margins under a title. */
const MARGIN_UNDER_TITLE = { ...MARGIN, t: 48 }

/** The height when none is asked for:  Plotly's own. */
const DEFAULT_HEIGHT = 400

/** SVG's namespace. */
const SVG = "http://www.w3.org/2000/svg"

/** Plotly's points:  a dot, a bar, a slice. */
const POINTS = "path.point, g.point, g.slice"

/** What's left out of the drawing:  Plotly's layers for hovering, dragging, zooming and its legend's buttons. */
const LEFT_OUT = ".draglayer, .zoomlayer, .menulayer, .selectionlayer, .hoverlayer, .legendtoggle, .scrollbar"

/** The group of hover dots. */
const HOVER_DOTS_CLASS = "hover-dots"

/** A hover dot's radius:  big enough to point at, as Plot's. */
const HOVER_DOT_RADIUS = 6

/** The attributes naming a point's row and trace (`UIChart.types.ts`). */
const ROW_ATTRIBUTE = "data-row"
const MARK_ATTRIBUTE = "data-mark"
