import type { ChartDescription, ChartMark, ChartRow } from "./UIChart.types"

/****************
 * ### `PlotlyFigure`
 * A Plotly figure as `<ui-chart engine="plotly">` reads it, WITHOUT Plotly:  its rows, the rows a page hands it put
 * into its traces, and what the hover layer and the table need (epic `ui-chart` P5).
 * - The figure is Python's `fig.to_json()`, as it writes it:  `{ "data": [traces], "layout": {...} }`.
 *   - Plotly.py's packed number lists (`{ "dtype": "f8", "bdata": "<base64>" }`) are read as numbers.
 * - Its ROWS are its traces' points, one a row, in trace order:
 *   - a scatter's or a bar's:  `{ series, x, y }`
 *   - a pie's slices:  `{ series, label, value }`
 *   - `series` is the trace's `name`, else Plotly's own (`trace 0`)
 * - Rows from elsewhere (`data`, `source`) are put into the traces by their `series`:  a trace's points become its
 *   rows';  a series no trace has gets a trace of its own, like the first;  a row with no `series` goes to the first.
 * - STATIC and pure data:  no DOM, no Plotly.  The element's chunk, the engine (`PlotlyEngine`) and the page
 *   server (`ChartsOnServer`) share it, so the tips, the table and the drawing agree on every row.
 ****************/
export class PlotlyFigure {
  /** The engine's name, `engine="plotly"`. */
  static readonly ENGINE = "plotly"

  /** The kinds of trace Plotly's smaller build draws. */
  static readonly KINDS: ReadonlySet<string> = new Set(["scatter", "bar", "pie"])

  /**
   * The rows `spec`'s traces carry, one a point (the class's header);  `[]` for no figure.
   * - The same list for the same `spec` object, so `drawnWith()` knows its own rows from a page's.
   */
  static rowsOf(spec: Record<string, unknown> | undefined): ChartRow[] {
    return PlotlyFigure.ownOf(spec).rows
  }

  /**
   * `figure` with `rows` as its points, and what the element reads off its drawing:
   * - `traces`:  each the rows of its series (the class's header);  the figure's own when `rows` are (`rowsOf()`)
   * - `spec`:  each trace as a mark of a `ChartDescription` (`dot`, `lineY`, `areaY`, `barY`, `barX`, `pie`), naming
   *   the columns its tips say, a trace's `name` its `label`;  the figure's title as `title`
   * - `markRows`:  each trace's rows, which its points' `data-row` index
   */
  static drawnWith(spec: Record<string, unknown>, figure: Figure, rows: ChartRow[]): PlotlyDrawn {
    const own = PlotlyFigure.ownOf(spec)
    const isOwn = rows === own.rows
    const { traces: grouped, rowsByTrace } = isOwn
      ? { traces: figure.data, rowsByTrace: own.byTrace }
      : PlotlyFigure.grouped(figure.data, rows)
    const traces = isOwn ? grouped : grouped.map((trace, index) => PlotlyFigure.withPoints(trace, rowsByTrace[index]!))
    const isSeveral = traces.length > 1
    const marks = traces.map((trace, index): ChartMark => {
      const type = PlotlyFigure.markTypeOf(trace)
      const columns = type === "pie" ? { x: LABEL, y: VALUE } : { x: X, y: Y }
      const isNamed = typeof trace.name === "string" || isSeveral
      return { type, ...columns, ...(isNamed && { label: PlotlyFigure.nameOf(trace, index) }) }
    })
    const title = PlotlyFigure.titleOf(figure.layout)
    return { traces, spec: { marks, ...(title && { title }) }, markRows: rowsByTrace }
  }

  /** `trace`'s kind:  its `type`, `scatter` when it says none, as Plotly reads it. */
  static typeOf(trace: Trace): string {
    return typeof trace.type === "string" ? trace.type : DEFAULT_KIND
  }

  ////////////////
  // ## Points and series
  ////////////////

  /** `spec`'s own rows, and each trace's:  read once per `spec` object. */
  private static ownOf(spec: Record<string, unknown> | undefined): OwnRows {
    if (!spec || !Array.isArray(spec.data)) return NO_ROWS
    let own = OWN_ROWS.get(spec)
    if (!own) {
      const byTrace = (spec.data as unknown[]).map((trace, index) =>
        trace && typeof trace === "object" ? PlotlyFigure.pointsOf(trace as Trace, index) : []
      )
      own = { rows: byTrace.flat(), byTrace }
      OWN_ROWS.set(spec, own)
    }
    return own
  }

  /** `trace` with `rows` as its points, in place of its own:  a pie's labels and values, else its x and y. */
  private static withPoints(trace: Trace, rows: ChartRow[]): Trace {
    const { x: _x, y: _y, labels: _labels, values: _values, x0: _x0, y0: _y0, dx: _dx, dy: _dy, ...rest } = trace
    return PlotlyFigure.typeOf(trace) === "pie"
      ? { ...rest, labels: rows.map((row) => row[LABEL]), values: rows.map((row) => row[VALUE]) }
      : { ...rest, x: rows.map((row) => row[X]), y: rows.map((row) => row[Y]) }
  }

  /** `trace`'s points as rows:  `{ series, x, y }`, or a pie's `{ series, label, value }`. */
  private static pointsOf(trace: Trace, index: number): ChartRow[] {
    const series = PlotlyFigure.nameOf(trace, index)
    if (PlotlyFigure.typeOf(trace) === "pie") {
      const labels = PlotlyFigure.listOf(trace.labels)
      const values = PlotlyFigure.listOf(trace.values)
      return labels.map((label, at) => ({ [SERIES]: series, [LABEL]: label, [VALUE]: values[at] ?? null }))
    }
    const xs = PlotlyFigure.listOf(trace.x)
    const ys = PlotlyFigure.listOf(trace.y)
    const count = Math.max(xs.length, ys.length)
    const stepped = (start: unknown, step: unknown, at: number) =>
      (typeof start === "number" ? start : 0) + at * (typeof step === "number" ? step : 1)
    return Array.from({ length: count }, (_none, at) => ({
      [SERIES]: series,
      [X]: at < xs.length ? xs[at] : stepped(trace.x0, trace.dx, at),
      [Y]: at < ys.length ? ys[at] : stepped(trace.y0, trace.dy, at)
    }))
  }

  /**
   * `rows` sorted into `traces` by their series:  each trace's rows in order, and `traces` with a trace added for each
   * series none has (like the first trace, named for it).
   */
  private static grouped(traces: Trace[], rows: ChartRow[]): { traces: Trace[]; rowsByTrace: ChartRow[][] } {
    const all = [...traces]
    const indexOf = new Map(all.map((trace, index) => [PlotlyFigure.nameOf(trace, index), index]))
    const rowsByTrace: ChartRow[][] = all.map(() => [])
    for (const row of rows) {
      const series = row[SERIES]
      let index = series === undefined || series === null ? 0 : indexOf.get(String(series as string))
      if (index === undefined) {
        const { name: _name, ...like } = all[0] ?? {}
        index = all.push({ ...like, name: String(series as string) }) - 1
        indexOf.set(String(series as string), index)
        rowsByTrace.push([])
      }
      rowsByTrace[index]!.push(row)
    }
    return { traces: all, rowsByTrace }
  }

  /** `trace`'s series:  its `name`, else Plotly's own name for it (`trace 0`). */
  private static nameOf(trace: Trace, index: number): string {
    return typeof trace.name === "string" ? trace.name : `trace ${index}`
  }

  /** The mark a trace draws, in Plot's words, for the element's tips and description. */
  private static markTypeOf(trace: Trace): string {
    const type = PlotlyFigure.typeOf(trace)
    if (type === "pie") return "pie"
    if (type === "bar") return trace.orientation === "h" ? "barX" : "barY"
    const mode = typeof trace.mode === "string" ? trace.mode : "lines+markers"
    if (typeof trace.fill === "string" && trace.fill !== "none") return "areaY"
    return mode.includes("lines") ? "lineY" : "dot"
  }

  /** The figure's title, as text:  `layout.title`, or its `text`. */
  static titleOf(layout: Record<string, unknown>): string | undefined {
    const title = layout.title
    if (typeof title === "string") return title || undefined
    const text = (title as { text?: unknown } | undefined)?.text
    return typeof text === "string" && text ? text : undefined
  }

  /** A trace's list of values:  a list, or Plotly.py's packed numbers (`{ dtype, bdata }`);  `[]` for none. */
  private static listOf(value: unknown): unknown[] {
    if (Array.isArray(value)) return value
    if (ArrayBuffer.isView(value)) return Array.from(value as unknown as ArrayLike<number>)
    const packed = value as { dtype?: unknown; bdata?: unknown } | undefined
    if (packed && typeof packed.bdata === "string" && typeof packed.dtype === "string") {
      const Typed = PACKED[packed.dtype]
      if (!Typed) return []
      const bytes = Uint8Array.from(atob(packed.bdata), (letter) => letter.charCodeAt(0))
      return [...new Typed(bytes.buffer, 0, Math.floor(bytes.byteLength / Typed.BYTES_PER_ELEMENT))]
    }
    return []
  }
}

/** A Plotly figure:  its traces and settings, checked (`PlotlyEngine.figureOf()`). */
export type Figure = {
  /** its traces */
  data: Trace[]
  /** its settings */
  layout: Record<string, unknown>
}

/** One of a figure's traces:  Plotly's own settings. */
export type Trace = Record<string, unknown>

/** What `drawnWith()` gives back. */
export type PlotlyDrawn = {
  /** the traces to draw, with the rows as their points */
  traces: Trace[]
  /** each trace as a mark, the title as `title` */
  spec: ChartDescription
  /** each trace's rows, by trace */
  markRows: ChartRow[][]
}

/** A figure's own rows:  all of them, and each trace's. */
type OwnRows = { rows: ChartRow[]; byTrace: ChartRow[][] }

/** The rows `ownOf()` read from each figure. */
const OWN_ROWS = new WeakMap<object, OwnRows>()

/** No figure's rows. */
const NO_ROWS: OwnRows = { rows: [], byTrace: [] }

/** A trace's kind when it says none. */
const DEFAULT_KIND = "scatter"

/** The rows' columns. */
const SERIES = "series"
const X = "x"
const Y = "y"
const LABEL = "label"
const VALUE = "value"

/** Plotly.py's packed number kinds, each its typed list. */
const PACKED: Record<
  string,
  {
    new (buffer: ArrayBuffer, offset: number, length: number): ArrayLike<number> & Iterable<number>
    BYTES_PER_ELEMENT: number
  }
> = {
  i1: Int8Array,
  u1: Uint8Array,
  u1c: Uint8ClampedArray,
  i2: Int16Array,
  u2: Uint16Array,
  i4: Int32Array,
  u4: Uint32Array,
  f4: Float32Array,
  f8: Float64Array
}
