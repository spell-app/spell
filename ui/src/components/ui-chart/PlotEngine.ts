import * as Plot from "@observablehq/plot"

// Import directly:  the lazy chunk takes the one error class it throws from `core`'s own file (see `MermaidEngine`)
import { SourceError } from "spell/ui/runtime/runtime.types"
import { ChartSteps } from "./ChartSteps"
import type {
  ChartAxis,
  ChartColors,
  ChartDrawRequest,
  ChartEngine,
  ChartMark,
  ChartRow,
  DrawnChart
} from "./UIChart.types"

/****************
 * ### `PlotEngine`
 * Observable Plot, in `<ui-chart>`'s LAZY chunk:  the ONLY file that imports Plot, loaded on the first draw of a
 * chart in Plot's language (`UIChart.engines.plot`), so a page with no chart pays nothing.
 * - A `ChartEngine` (`UIChart.types.ts`, the engine seam):  a request in, an `<svg>` out, each mark's row on it.
 * - The description is Plot's, as JSON:  each mark a function call NAMED, `{ "type": "barY", "x": "month" }` is
 *   `Plot.barY(rows, { x: "month" })`;  `marksFor()` makes the calls.
 *   - a mark's own `data` wins over the chart's rows (`{ "type": "ruleY", "data": [0] }`)
 *   - a transform by name, its outputs then:  `"transform": { "groupX": { "y": "sum" } }` is
 *     `Plot.groupX({ y: "sum" }, options)`
 *   - only Plot's marks and transforms are called (`MARKS`, `TRANSFORMS`):  never another of its functions
 *   - a setting that is itself a function can't be JSON:  a chart needing one is a module of its own (`d3`, P6)
 * - Its colours are the stand-ins (`ChartColors`):  the series' range, the ink, the grid and the background;
 *   a mark with no colour of its own is the first series'.  The element swaps them for tokens.
 * - Lines and areas draw one shape for all their rows:  each gets dots no one sees (`HOVER_DOTS`), one a row, so a
 *   person can point at, and step to, each point on them.
 * - The document is the request's:  the page's, or linkedom's on the page server (`ChartsOnServer`).
 * - Spell's steps first (`ChartSteps.prepare()`:  the magic pick, totals, running values), then Spell's look
 *   (`withLook()`), then the right-hand axis Plot hasn't (`rightAxis()`).
 * - Panels of their own dates (`one chart for each year`) each show their own months (`inPanels()`):  Plot's panels
 *   share one scale, so 2024's panel would hold 2025's months too, empty.
 * - Drawn twice when the first drawing doesn't fit (`fitted()`):  margins wide enough for the axes' labels and names,
 *   and labels across thinned until they don't print over each other.  Plot sizes neither by itself.
 * - With no height asked for, a chart of bars lying down is as tall as its bars need (`heightFor()`).
 * - Its legend names the lines and rules that have a label, beside the colours' series (`withLabelledSwatches()`).
 * - Knows nothing of the element:  a request in, a drawing out.
 * - The docs pages' bundle and the built editor bundle no Plot:  their builds send `@observablehq/plot` to Spell UI's
 *   one build of the engines, `/_ui/engines/plot.js` (`DiagramEngines`), beside Mermaid, with which it shares d3.
 ****************/
export class PlotEngine implements ChartEngine {
  /** The one engine:  static, as it keeps nothing between draws. */
  static readonly instance = new PlotEngine()

  /**
   * `request` drawn with Plot.
   * - throws a `SourceError` (`render`) when Plot can't draw the description, its message Plot's
   */
  draw({ spec, rows, width, height, document, colors }: ChartDrawRequest): DrawnChart {
    const prepared = ChartSteps.prepare(spec, rows)
    const {
      marks: _marks,
      data: _data,
      color,
      style: _style,
      yRight,
      description: _description,
      ...own
    } = prepared.spec
    const described = (prepared.spec.marks ?? []) as ChartMark[]
    try {
      const settings = PlotEngine.withLook(own, described, prepared.rows, width)
      const panelled = PlotEngine.inPanels(described, prepared.rows, settings)
      const marks = PlotEngine.withWrittenValues(panelled.marks, own)
      const isOverSeries = PlotEngine.isByColumn(marks)
      const base = {
        ...panelled.settings,
        width,
        height: height ?? PlotEngine.heightFor(marks, prepared.rows),
        document,
        color: PlotEngine.colorScale(color, colors, marks),
        style: PlotEngine.styleFor(colors)
      }
      const plotted = (settings: PlotSettings) => {
        const right = PlotEngine.rightAxis({ base: settings, marks, rows: prepared.rows, yRight, colors })
        return Plot.plot({
          ...settings,
          ...right.settings,
          marks: [
            ...PlotEngine.marksFor(right.marks, prepared.rows, colors, prepared.markRows, isOverSeries),
            ...right.axis
          ]
        }) as PlottedChart
      }
      let drawing = plotted(base)
      const fitted = PlotEngine.fitted(drawing, base, width)
      if (fitted) drawing = plotted(fitted)
      PlotEngine.colorGrid(drawing, colors)
      PlotEngine.withLabelledSwatches(drawing, marks, colors, isOverSeries)
      return { drawing, drawn: prepared.spec, markRows: prepared.markRows }
    } catch (error) {
      if (error instanceof SourceError) throw error
      throw new SourceError((error as Error)?.message ?? String(error), { cause: { kind: "render", error } })
    }
  }

  ////////////////
  // ## Spell's look
  ////////////////

  /**
   * `settings` with Spell's look wherever the description says nothing (epic `ui-chart` Q22, Nivo's layout):
   * - grid lines along the value axis only, round numbers from 0 on it (not on a log scale, nor a domain of its own)
   * - no arrows on the axes' names
   * - each axis' format word as its `tickFormat` (`ChartSteps.axisFormatFor()`), unless it has one
   * - an axis of bars' dates (`barY` by month) is a band scale, said outright:  Plot would warn, with a ⚠ on the chart,
   *   that dates usually want a time scale
   * - a time axis across `width` gets a tick every `TIME_TICK_SPACING` or so, not Plot's 80px:  on a wide chart those
   *   fall on weeks, each a label of two lines
   * - the name of the axis across centred under it:  Plot writes a number axis' name past its right end
   * - panels by a column (`fx`) unnamed:  their own labels ("2024") say it
   * - The value axis is `y`, or `x` when every bar lies down.
   */
  static withLook(
    settings: Record<string, unknown>,
    marks: ChartMark[],
    rows: ChartRow[] = [],
    width?: number
  ): Record<string, unknown> {
    const bars = marks.filter((mark) => mark && BARS.has(mark.type))
    const valueAxis = bars.length && bars.every((mark) => LYING.has(mark.type)) ? "x" : "y"
    const looked = { ...settings }
    for (const axis of ["x", "y"] as const) {
      const own = (settings[axis] && typeof settings[axis] === "object" ? settings[axis] : {}) as ChartAxis
      const { format, ...plotOwn } = own
      // the name across under the middle of its axis, not past its end
      const look: Record<string, unknown> = { labelArrow: "none", ...(axis === "x" && { labelAnchor: "center" }) }
      const tickFormat = ChartSteps.axisFormatFor(format)
      if (tickFormat) look.tickFormat = tickFormat
      if (axis === valueAxis) {
        const isFixed = plotOwn.domain !== undefined || plotOwn.type === "log" || plotOwn.type === "symlog"
        look.grid = true
        if (!isFixed) Object.assign(look, { nice: true, zero: true })
      }
      const isOwnScale = plotOwn.type !== undefined || plotOwn.domain !== undefined || plotOwn.interval !== undefined
      const isBanded = PlotEngine.hasDates(marks, rows, axis, "in bands")
      if (axis !== valueAxis && !isOwnScale && isBanded) look.type = "band"
      const isTime = !isBanded && !plotOwn.ticks && PlotEngine.hasDates(marks, rows, axis, "in time")
      if (axis === "x" && width && isTime) look.ticks = Math.max(2, Math.round(width / TIME_TICK_SPACING))
      looked[axis] = { ...look, ...plotOwn }
    }
    // the panels' own names ("2024", "2025") say what they split by:  no name over them
    for (const panel of ["fx", "fy"] as const) {
      if (!marks.some((mark) => mark && typeof mark[panel] === "string")) continue
      looked[panel] = { label: null, ...(settings[panel] as Record<string, unknown> | undefined) }
    }
    return looked
  }

  /**
   * Does a mark put dates along `axis`:  a bar or cell (`in bands`, a band for each), or any other (`in time`)?
   */
  private static hasDates(marks: ChartMark[], rows: ChartRow[], axis: "x" | "y", where: "in bands" | "in time") {
    return marks.some((mark) => {
      if (!mark || BANDED.has(mark.type) !== (where === "in bands") || typeof mark[axis] !== "string") return false
      const column = mark[axis]
      const data = Array.isArray(mark.data) ? (mark.data as ChartRow[]) : rows
      return data.some((row) => !!row && row[column] instanceof Date)
    })
  }

  ////////////////
  // ## Panels of their own dates
  ////////////////

  /**
   * `marks` drawn so that panels of their own dates each show their own:  `one chart for each year` shows January to
   * December in each, where Plot's one scale for every panel would show 2024's months in 2025's too, empty.
   * - Only when every panel's dates along `x` lie in one year, and no two panels share a date:  each date is then
   *   put at its day of a shared year, and the axis writes only months (and days), never that year.
   * - The rows keep their real dates:  the tips say "Mar 2025".
   * - Panels of one date range each (by region, say) share their dates:  left as they are.
   */
  static inPanels(
    marks: ChartMark[],
    rows: ChartRow[],
    settings: Record<string, unknown>
  ): { marks: ChartMark[]; settings: Record<string, unknown> } {
    const columnOf = (mark: ChartMark) => (typeof mark?.x === "string" ? mark.x : undefined)
    const panelOf = (mark: ChartMark) =>
      typeof mark?.fx === "string" ? mark.fx : typeof mark?.fy === "string" ? mark.fy : undefined
    const panelled = marks.filter((mark) => columnOf(mark) && panelOf(mark))
    const column = panelled.length ? columnOf(panelled[0]!) : undefined
    if (!column || panelled.some((mark) => columnOf(mark) !== column)) return { marks, settings }
    const yearOf = new Map<unknown, number>()
    const panelOfTime = new Map<number, unknown>()
    let isEveryDayFirst = true
    for (const mark of panelled) {
      const panel = panelOf(mark)!
      for (const row of Array.isArray(mark.data) ? (mark.data as ChartRow[]) : rows) {
        const date = row?.[column]
        if (!(date instanceof Date)) return { marks, settings }
        const key = row[panel]
        const year = yearOf.get(key) ?? date.getUTCFullYear()
        if (year !== date.getUTCFullYear()) return { marks, settings }
        yearOf.set(key, year)
        if ((panelOfTime.get(date.getTime()) ?? key) !== key) return { marks, settings }
        panelOfTime.set(date.getTime(), key)
        if (date.getUTCDate() !== 1) isEveryDayFirst = false
      }
    }
    if (yearOf.size < 2) return { marks, settings }
    const shared = (row: ChartRow) => {
      const date = row[column] as Date
      return new Date(Date.UTC(SHARED_YEAR, date.getUTCMonth(), date.getUTCDate()))
    }
    const x = (settings.x ?? {}) as Record<string, unknown>
    const tickFormat = x.tickFormat ?? (isEveryDayFirst ? MONTHS_FORMAT : DAYS_FORMAT)
    return {
      marks: marks.map((mark) => (panelled.includes(mark) ? { ...mark, x: shared } : mark)),
      settings: { ...settings, x: { ...x, tickFormat } }
    }
  }

  ////////////////
  // ## Fitting the axes
  ////////////////

  /**
   * The height for `marks` when none is asked for:  a chart of bars lying down as tall as its bars need, a band each
   * (`BAND_HEIGHT`);  any other chart `DEFAULT_HEIGHT`.
   */
  static heightFor(marks: ChartMark[], rows: ChartRow[]): number {
    const bars = marks.filter((mark) => mark && BARS.has(mark.type))
    if (!bars.length || !bars.every((mark) => LYING.has(mark.type))) return DEFAULT_HEIGHT
    const categories = new Set<unknown>()
    for (const mark of bars) {
      if (typeof mark.y !== "string") return DEFAULT_HEIGHT
      for (const row of Array.isArray(mark.data) ? (mark.data as ChartRow[]) : rows) categories.add(row?.[mark.y])
    }
    return Math.min(DEFAULT_HEIGHT * 2, categories.size * BAND_HEIGHT + AXIS_ROOM)
  }

  /**
   * `settings` changed so the axes fit, when `drawing` (drawn with them) shows they don't;  `undefined` when they do.
   * - The left margin as wide as the widest label up (`150,000`), and the axis' name beside them when it's written
   *   up the side (a category axis').
   * - Labels across thinned to every 2nd, 3rd ... where they'd print over each other (`JanFebMar`).
   * - The bottom margin as tall as the labels across (`Jan` over `2024`) and, apart from them, the axis' name under.
   * - The top margin just room for the top label's half, when nothing's written over the plot:  no axis' name, no
   *   panels' names, no values over bars.  Plot keeps 20px there either way, a gap under the legend.
   * - The right margin wide enough for values written after the ends of bars lying down (`shows the values`), and a
   *   reference line's name after its end.
   * - Widths are guessed from the labels' letters, Plot's 10px text:  no page is needed to measure them.
   * - Margins and ticks the description sets are left as they are.
   */
  static fitted(drawing: PlottedChart, settings: PlotSettings, width: number): PlotSettings | undefined {
    const next: PlotSettings = { ...settings }
    let isChanged = false
    const scale = (name: "x" | "y") => {
      try {
        return drawing.scale?.(name)
      } catch {
        return undefined
      }
    }
    const isSet = (...names: string[]) => names.some((name) => settings[name] !== undefined)
    const yLabels = PlotEngine.labelsOf(drawing, "y-axis tick label")
    if (yLabels.widest && !isSet("margin", "marginLeft")) {
      const isNamedBeside = ORDINAL.has(scale("y")?.type ?? "") && PlotEngine.hasAxisName(drawing, "y")
      const left = PlotEngine.round(yLabels.widest * LETTER_WIDTH + TICK_ROOM + (isNamedBeside ? NAME_ROOM : 0))
      if (left > PLOT_MARGIN_LEFT) {
        next.marginLeft = left
        isChanged = true
      }
    }
    const x = scale("x")
    const xLabels = PlotEngine.labelsOf(drawing, "x-axis tick label")
    const xSettings = (settings.x ?? {}) as Record<string, unknown>
    if (x?.step && xLabels.widest && xSettings.ticks === undefined) {
      const every = Math.ceil((xLabels.widest * LETTER_WIDTH + LABEL_GAP) / x.step)
      if (every > 1) {
        next.x = { ...xSettings, ticks: x.domain.filter((_value: unknown, at: number) => at % every === 0) }
        isChanged = true
      }
    }
    if (xLabels.lines && PlotEngine.hasAxisName(drawing, "x") && !isSet("margin", "marginBottom")) {
      const bottom = PlotEngine.round(TICK_ROOM + xLabels.lines * LINE_HEIGHT + NAME_ROOM)
      if (bottom > PLOT_MARGIN_BOTTOM) {
        next.marginBottom = bottom
        isChanged = true
      }
    }
    // a category axis' name is written up its side, a number axis' over its top
    const isYNamedOnTop = PlotEngine.hasAxisName(drawing, "y") && !ORDINAL.has(scale("y")?.type ?? "")
    const isTopEmpty =
      !isYNamedOnTop &&
      !drawing.querySelector('[aria-label="fx-axis tick label"], [aria-label="fx-axis label"]') &&
      !PlotEngine.textsOf(drawing).some((text) => !PlotEngine.isWrittenOnwards(text))
    if (isTopEmpty && yLabels.widest && !isSet("margin", "marginTop")) {
      next.marginTop = TOP_ROOM
      isChanged = true
    }
    const overflow = PlotEngine.rightOverflow(drawing, width)
    if (overflow > 0 && !isSet("margin", "marginRight")) {
      next.marginRight = PlotEngine.round(PLOT_MARGIN_RIGHT + overflow)
      isChanged = true
    }
    return isChanged ? next : undefined
  }

  /**
   * How far past the right edge, about, the texts written from a point onwards reach:  a value after its bar, a
   * reference line's name after its end.
   * - Each text's place across is its own `x` and every `translate()` above it, a panel's too.
   */
  private static rightOverflow(drawing: Element, width: number): number {
    let furthest = 0
    for (const text of PlotEngine.textsOf(drawing)) {
      if (!PlotEngine.isWrittenOnwards(text)) continue
      let x = Number(text.getAttribute("x") ?? 0)
      for (let at: Element | null = text; at && at !== drawing; at = at.parentElement) x += PlotEngine.shiftOf(at)
      furthest = Math.max(furthest, x + (text.textContent ?? "").length * LETTER_WIDTH)
    }
    return furthest ? furthest - width + LABEL_GAP : 0
  }

  /** The texts `drawing`'s text marks write:  values, a reference line's name. */
  private static textsOf(drawing: Element): Element[] {
    return [...drawing.querySelectorAll('g[aria-label="text"] text')]
  }

  /** Is `text` written from its point onwards (a value after a bar lying down), not centred on it (one over a bar)? */
  private static isWrittenOnwards(text: Element): boolean {
    return text.closest("[text-anchor]")?.getAttribute("text-anchor") === "start"
  }

  /** How far `element`'s `translate()` moves it across;  0 without one. */
  private static shiftOf(element: Element): number {
    const moved = TRANSLATE.exec(element.getAttribute("transform") ?? "")
    return moved ? Number(moved[1]) : 0
  }

  /** The longest of `drawing`'s labels in the group Plot names `label` (its letters), and the most lines one has. */
  private static labelsOf(drawing: Element, label: string): { widest: number; lines: number } {
    let widest = 0
    let lines = 0
    for (const text of drawing.querySelectorAll(`[aria-label="${label}"] text`)) {
      const parts = text.querySelectorAll("tspan")
      const texts = parts.length ? [...parts].map((part) => part.textContent ?? "") : [text.textContent ?? ""]
      lines = Math.max(lines, texts.length)
      for (const line of texts) widest = Math.max(widest, line.length)
    }
    return { widest, lines }
  }

  /** Does `drawing` write `axis`' name? */
  private static hasAxisName(drawing: Element, axis: "x" | "y"): boolean {
    return !!drawing.querySelector(`[aria-label="${axis}-axis label"]`)
  }

  /** `size` rounded up to the 4px grid. */
  private static round(size: number): number {
    return Math.ceil(size / GRID) * GRID
  }

  /**
   * `marks` with each text that writes its value (`shows the values`) writing it in its axis' format word:  `$214,200`,
   * as its tip says it, rather than `214,200`.
   */
  static withWrittenValues(marks: ChartMark[], settings: Record<string, unknown>): ChartMark[] {
    return marks.map((mark) => {
      if (!mark || !TEXTS.has(mark.type) || typeof mark.text !== "string") return mark
      const axis = mark.text === mark.x ? "x" : mark.text === mark.y ? "y" : undefined
      const word = axis ? ((settings[axis] ?? {}) as ChartAxis).format : undefined
      if (!ChartSteps.isFormatWord(word)) return mark
      const column = mark.text
      return { ...mark, text: (row: ChartRow) => ChartSteps.textFor(row[column], word) ?? row[column] }
    })
  }

  ////////////////
  // ## The legend's lines
  ////////////////

  /**
   * The lines and rules with a `label` and no column colouring them ("Average", "Goal") added to the legend of the
   * colours' series, a short line each, drawn as the mark is (dashed for a dashed rule).
   * - Only where Plot drew a legend:  a chart of one series names its line in its tip alone.
   */
  private static withLabelledSwatches(
    drawing: Element,
    marks: ChartMark[],
    colors: ChartColors,
    isOverSeries: boolean
  ) {
    const swatches = drawing.querySelector("[class*='-swatches']")
    const first = swatches?.querySelector("[class*='-swatch']:not([class*='-swatches'])")
    if (!swatches || !first) return
    const document = drawing.ownerDocument
    for (const mark of marks) {
      if (!mark || typeof mark.label !== "string" || !SWATCHED.has(mark.type)) continue
      const stroke = typeof mark.stroke === "string" ? mark.stroke : undefined
      if (stroke && !PlotEngine.isColor(stroke)) continue
      const swatch = document.createElement("span")
      swatch.className = first.className
      const svg = document.createElementNS(SVG_NS, "svg")
      svg.setAttribute("width", "15")
      svg.setAttribute("height", "15")
      const line = document.createElementNS(SVG_NS, "line")
      for (const [name, value] of Object.entries({ x1: 0, x2: 15, y1: 7.5, y2: 7.5, "stroke-width": 2 })) {
        line.setAttribute(name, String(value))
      }
      line.setAttribute("stroke", stroke ?? (mark.type.startsWith("rule") || isOverSeries ? colors.ink : colors.single))
      if (typeof mark.strokeDasharray === "string") line.setAttribute("stroke-dasharray", mark.strokeDasharray)
      svg.append(line)
      swatch.append(svg, mark.label)
      swatches.append(swatch)
    }
  }

  ////////////////
  // ## The right axis
  ////////////////

  /**
   * The marks with `"axis": "right"` drawn against a second axis on the right, which Plot hasn't (epic `ui-chart` Q21).
   * - The left scale is Plot's, from a first drawing of the other marks;  the right one runs over the right marks'
   *   values (round numbers, from 0), or `yRight.domain`.
   * - Each right mark's values are mapped onto the left scale, and an axis on the right shows what they stand for.
   * - Every mark on the right:  Plot's own axis, moved to the right.
   * - Only for marks whose values are in their rows (Spell's steps put them there):  a Plot transform's are not.
   */
  private static rightAxis({ base, marks, rows, yRight, colors }: RightAxisRequest): RightAxis {
    const isRight = (mark: ChartMark) => !!mark && mark.axis === "right"
    const rightOnes = marks.filter(isRight)
    const own = (yRight && typeof yRight === "object" ? yRight : {}) as ChartAxis
    if (!rightOnes.length) return { marks, axis: [], settings: {} }
    const y = (base.y ?? {}) as Record<string, unknown>
    const rightFormat = ChartSteps.axisFormatFor(own.format)
    if (rightOnes.length === marks.length) {
      const label = own.label ?? y.label
      return {
        marks,
        axis: [],
        settings: { y: { ...y, axis: "right", label, tickFormat: rightFormat ?? y.tickFormat } }
      }
    }
    const leftOnes = marks.filter((mark) => !isRight(mark))
    const left = Plot.plot({ ...base, marks: PlotEngine.marksFor(leftOnes, rows, colors, []) })
    const [low, high] = (left.scale("y")?.domain ?? [0, 1]) as number[]
    const values = rightOnes.flatMap((mark) => {
      const column = typeof mark.y === "string" ? mark.y : undefined
      const data = Array.isArray(mark.data) ? (mark.data as Record<string, unknown>[]) : rows
      return column ? data.map((row) => row[column]).filter((value): value is number => typeof value === "number") : []
    })
    const [from, to] = Array.isArray(own.domain)
      ? (own.domain as number[])
      : PlotEngine.niceDomain(Math.min(0, ...values), Math.max(0, ...values))
    const span = to - from || 1
    const toLeft = (value: number) => low! + ((value - from) / span) * (high! - low!)
    const mapped = marks.map((mark) => {
      if (!isRight(mark) || typeof mark.y !== "string") return mark
      const column = mark.y
      const data = Array.isArray(mark.data) ? (mark.data as Record<string, unknown>[]) : rows
      const onLeft = data.map((row) =>
        typeof row[column] === "number" ? { ...row, [column]: toLeft(row[column] as number) } : row
      )
      return { ...mark, data: onLeft }
    })
    // the ticks are the right scale's values, put where they stand on the left one, and written as themselves
    const axis = Plot.axisY(PlotEngine.niceTicks(from, to), {
      anchor: "right",
      y: toLeft,
      label: own.label ?? null,
      labelArrow: "none",
      tickFormat: rightFormat
    } as Plot.AxisYOptions)
    return {
      marks: mapped,
      axis: [axis],
      settings: { y: { ...y, axis: "left", domain: [low, high], nice: false, zero: false } }
    }
  }

  /** `[from, to]` widened to round numbers. */
  static niceDomain(from: number, to: number): [number, number] {
    if (from === to) return [from, from + 1]
    const step = PlotEngine.tickStep(from, to)
    return [Math.floor(from / step) * step, Math.ceil(to / step) * step]
  }

  /** About five round ticks from `from` to `to`. */
  static niceTicks(from: number, to: number): number[] {
    const step = PlotEngine.tickStep(from, to)
    const ticks: number[] = []
    for (let tick = Math.ceil(from / step) * step; tick <= to + step / 1e6; tick += step) {
      ticks.push(Number(tick.toPrecision(12)))
    }
    return ticks
  }

  /** A round step (1, 2 or 5 times a power of 10) giving about five ticks from `from` to `to`. */
  private static tickStep(from: number, to: number): number {
    const rough = Math.abs(to - from) / TICK_COUNT
    const power = 10 ** Math.floor(Math.log10(rough))
    const scaled = rough / power
    return (scaled > 5 ? 10 : scaled > 2 ? 5 : scaled > 1 ? 2 : 1) * power
  }

  /**
   * Plot's marks for `marks`, each a call to Plot named by its `type`, on its own `data` or `rows`.
   * - Each mark drawn on `rows`, or on rows of its own (`markRows`, Spell's steps' totals), with no transform, tags its
   *   shapes with their rows (`tagged()`):  a transform draws a shape per group, not per row.
   *   A line or an area gets hover dots.
   * - The element's own keys (`axis`, `label`, Spell's steps' `reduce`, `running`, `interval`) are taken out:
   *   Plot never sees them (its own `interval` means something else).
   * - throws a `SourceError` naming a mark Plot hasn't, or a transform
   */
  static marksFor(
    marks: unknown,
    rows: ChartRow[],
    colors: ChartColors,
    markRows: (ChartRow[] | undefined)[] = [],
    isOverSeries = false
  ): Plot.Markish[] {
    if (marks === undefined) return []
    if (!Array.isArray(marks)) throw PlotEngine.problem('"marks" must be a list:  [{ "type": "barY", ... }]')
    return marks.flatMap((mark: unknown, markIndex) => {
      if (!mark || typeof mark !== "object") throw PlotEngine.problem(`mark ${markIndex + 1} isn't an object`)
      const {
        type,
        data,
        transform,
        axis: _axis,
        label: _label,
        reduce: _reduce,
        running: _running,
        interval: _interval,
        ...options
      } = mark as Record<string, unknown>
      if (typeof type !== "string" || !MARKS.has(type)) {
        throw PlotEngine.problem(
          `The chart asks for a "${String(type)}" shape, which Plot (Spell's chart library) can't draw.  ` +
            `It draws bars (barY), lines (lineY), dots (dot) and areas (areaY).`
        )
      }
      const markData = (data as Plot.Data | undefined) ?? rows
      // a right-axis mark's rows are the chart's, moved onto the left scale:  in the same order
      const isOnRows = data === undefined || markRows[markIndex] !== undefined || _axis === "right"
      const colored = PlotEngine.withColor(type, options, colors, isOverSeries)
      const made = (more: Record<string, unknown>) => {
        const all = PlotEngine.transformed(transform, { ...colored, ...more })
        return (Plot as unknown as Record<string, MarkMaker>)[type](markData, all)
      }
      const isTagged = isOnRows && transform === undefined
      const shown = made(isTagged ? { render: PlotEngine.tagged(markIndex) } : {})
      if (!isTagged || !HOVER_DOTS.has(type)) return [shown]
      const { x, y, stroke } = colored
      const dots = Plot.dot(markData as Plot.Data, {
        x: x as Plot.ChannelValue,
        y: y as Plot.ChannelValue,
        stroke: stroke as Plot.ChannelValue,
        r: HOVER_DOT_RADIUS,
        fill: "currentColor",
        fillOpacity: 0,
        strokeOpacity: 0,
        render: PlotEngine.tagged(markIndex)
      })
      return [shown, dots]
    })
  }

  /**
   * `options` with the single colour, for a mark that names none:  a bar's fill, a line's or a dot's stroke.
   * - Not the first series' colour:  one chart's lone bars would look like the first series of the chart beside it,
   *   and an average line like one of the series under it.
   * - A line or dots over series (`isOverSeries`, an average over bars coloured by region) take the ink instead:
   *   the single grey is as dark as the bars under it.
   * - Text gets a halo in the page's background, so a label over bars stays readable.
   */
  private static withColor(type: string, options: Record<string, unknown>, colors: ChartColors, isOverSeries = false) {
    if (FILLED.has(type) && options.fill === undefined) return { ...options, fill: colors.single }
    if (STROKED.has(type) && options.stroke === undefined && options.fill === undefined)
      return { ...options, stroke: isOverSeries ? colors.ink : colors.single }
    if (TEXTS.has(type) && options.stroke === undefined) return { ...options, stroke: HALO, paintOrder: "stroke" }
    return options
  }

  /** `options` through the transform `transform` names (`{ "groupX": { "y": "sum" } }`);  none:  as they are. */
  private static transformed(transform: unknown, options: Record<string, unknown>): Record<string, unknown> {
    if (transform === undefined) return options
    const entries = transform && typeof transform === "object" ? Object.entries(transform) : []
    const [name, outputs] = entries[0] ?? []
    if (entries.length !== 1 || !name || !TRANSFORMS.has(name)) {
      throw PlotEngine.problem(`"transform" names one of Plot's transforms:  { "groupX": { "y": "sum" } }`)
    }
    const call = (Plot as unknown as Record<string, TransformMaker>)[name]
    return outputs && typeof outputs === "object" ? call(outputs, options) : call(options)
  }

  /**
   * A mark's `render` that tags each shape it draws with its row (`data-row`) and its mark (`data-mark`):
   * what the element's hover layer reads.
   * - Only where Plot drew one shape a row, in the rows' order:  bars, dots, cells;  never a line's one path.
   */
  private static tagged(markIndex: number): Plot.RenderFunction {
    return (index, scales, values, dimensions, context, next) => {
      const drawn = next?.(index, scales, values, dimensions, context) ?? null
      const shapes = drawn ? [...drawn.children] : []
      if (shapes.length === index.length) {
        shapes.forEach((shape, at) => {
          shape.setAttribute(ROW_ATTRIBUTE, String(index[at]))
          shape.setAttribute(MARK_ATTRIBUTE, String(markIndex))
        })
      }
      return drawn
    }
  }

  /**
   * The colour scale:  the description's, its range the stand-ins unless it names its own colours.
   * - A legend, on top, when a mark's colour stands for a column (`"fill": "region"`) and the description says nothing.
   */
  private static colorScale(color: unknown, colors: ChartColors, marks: ChartMark[] = []): Plot.ScaleOptions {
    const own = (color && typeof color === "object" ? color : {}) as Plot.ScaleOptions
    const isByColumn = PlotEngine.isByColumn(marks)
    const legend = own.legend === undefined && isByColumn ? { legend: true } : {}
    return own.range || own.scheme || own.interpolate
      ? { ...legend, ...own }
      : { ...legend, ...own, range: [...colors.series] }
  }

  /** Does a mark's colour stand for a column (`"fill": "region"`)? */
  private static isByColumn(marks: ChartMark[]): boolean {
    return marks.some((mark) =>
      COLOR_CHANNELS.some(
        (channel) => typeof mark?.[channel] === "string" && !PlotEngine.isColor(mark[channel] as string)
      )
    )
  }

  /** Is `text` a colour, not a column's name?  Spell's stand-ins, a CSS colour word or code. */
  private static isColor(text: string): boolean {
    return COLOR_TEXT.test(text) || (typeof CSS !== "undefined" && CSS.supports?.("color", text))
  }

  /**
   * The `<svg>`'s own style:  the ink and background, Plot's background behind its labels, the page's font.
   * - Plot's own text size, 10px:  it sets its margins for it, so a bigger one runs an axis' name into its ticks.
   */
  private static styleFor({ ink, background }: ChartColors): string {
    return `color: ${ink}; background: ${background}; --plot-background: ${background}; font-family: inherit`
  }

  /** Grid lines in the grid's colour:  Plot draws them in the ink, faded. */
  private static colorGrid(drawing: Element, { grid }: ChartColors) {
    for (const lines of drawing.querySelectorAll(GRID_SELECTOR)) {
      lines.setAttribute("stroke", grid)
      lines.removeAttribute("stroke-opacity")
    }
  }

  /** The error for a description Plot can't take, saying why. */
  private static problem(message: string): SourceError {
    return new SourceError(message, { cause: { kind: "render" } })
  }
}

/** What `rightAxis()` is handed. */
type RightAxisRequest = {
  /** Plot's settings, but the marks */
  base: PlotSettings
  /** the marks, after Spell's steps */
  marks: ChartMark[]
  /** the chart's rows */
  rows: ChartRow[]
  /** the right axis' settings */
  yRight: unknown
  /** the stand-in colours */
  colors: ChartColors
}

/** Plot's settings, but the marks. */
type PlotSettings = Plot.PlotOptions & Record<string, unknown>

/** A drawing Plot made:  its scales, as Plot drew them. */
type PlottedChart = Element & {
  scale?: (name: string) => { type: string; domain: unknown[]; step?: number } | undefined
}

/** What `rightAxis()` gives back. */
type RightAxis = {
  /** the marks, the right ones' values put on the left scale */
  marks: ChartMark[]
  /** the right-hand axis, when there's one to add */
  axis: Plot.Markish[]
  /** Plot's settings to change:  the left scale held still */
  settings: Record<string, unknown>
}

/** Any of Plot's mark functions, called as the description names it. */
type MarkMaker = (data: unknown, options: Record<string, unknown>) => Plot.Markish

/** Any of Plot's transforms:  outputs, then options;  or options alone. */
type TransformMaker = (outputsOrOptions: unknown, options?: Record<string, unknown>) => Record<string, unknown>

/** The marks a description may name:  Plot's own. */
const MARKS = new Set([
  "area",
  "areaX",
  "areaY",
  "arrow",
  "axisFx",
  "axisFy",
  "axisX",
  "axisY",
  "barX",
  "barY",
  "boxX",
  "boxY",
  "cell",
  "cellX",
  "cellY",
  "dot",
  "dotX",
  "dotY",
  "frame",
  "gridFx",
  "gridFy",
  "gridX",
  "gridY",
  "hexagon",
  "line",
  "lineX",
  "lineY",
  "link",
  "rect",
  "rectX",
  "rectY",
  "ruleX",
  "ruleY",
  "text",
  "textX",
  "textY",
  "tickX",
  "tickY",
  "waffleX",
  "waffleY"
])

/** The transforms a description may name:  Plot's own. */
const TRANSFORMS = new Set([
  "bin",
  "binX",
  "binY",
  "group",
  "groupX",
  "groupY",
  "groupZ",
  "hexbin",
  "map",
  "mapX",
  "mapY",
  "normalizeX",
  "normalizeY",
  "sort",
  "stackX",
  "stackY",
  "windowX",
  "windowY"
])

/** Marks Plot fills with the ink unless told:  they take the first series' colour instead. */
const FILLED = new Set(["area", "areaX", "areaY", "barX", "barY", "cell", "cellX", "cellY", "rect", "rectX", "rectY"])

/** Marks Plot strokes with the ink unless told:  they take the first series' colour instead. */
const STROKED = new Set(["dot", "dotX", "dotY", "line", "lineX", "lineY", "tickX", "tickY"])

/** Marks drawn as one shape for many rows:  hover dots go over their points. */
const HOVER_DOTS = new Set(["line", "lineX", "lineY", "area", "areaX", "areaY"])

/** A hover dot's radius:  big enough to point at. */
const HOVER_DOT_RADIUS = 6

/** The attribute naming a shape's row. */
const ROW_ATTRIBUTE = "data-row"

/** The attribute naming a shape's mark. */
const MARK_ATTRIBUTE = "data-mark"

/** Bars:  their value axis gets the grid and starts at 0. */
const BARS = new Set(["barX", "barY", "rectX", "rectY"])

/** Marks lying down:  their value axis is `x`. */
const LYING = new Set(["barX", "rectX"])

/** About how many ticks the right axis has. */
const TICK_COUNT = 5

/** A mark's channels that may colour it by a column. */
const COLOR_CHANNELS = ["fill", "stroke"] as const

/** Colour text that's no column:  a hex code, `rgb()`, `hsl()`, `currentColor`, `none`. */
const COLOR_TEXT = /^(#[0-9a-f]{3,8}|(rgb|hsl|oklch|lab)a?\(.*\)|currentColor|none)$/i

/** Marks with one band per category, where dates would make Plot warn. */
const BANDED = new Set(["barX", "barY", "cell", "cellX", "cellY"])

/** Text marks:  they get a halo. */
const TEXTS = new Set(["text", "textX", "textY"])

/** A text's halo:  the page's background, so it reads over bars. */
const HALO = "var(--ui-background-color, Canvas)"

/** Marks the legend names by their `label`, as a short line. */
const SWATCHED = new Set(["line", "lineX", "lineY", "ruleX", "ruleY"])

/** SVG's namespace, for the legend's lines. */
const SVG_NS = "http://www.w3.org/2000/svg"

/** The year panels' dates share (`inPanels()`):  a leap year, so 29 February has its place. */
const SHARED_YEAR = 2000

/** How the panels' shared dates are written:  months, or months and days. */
const MONTHS_FORMAT = "%b"
const DAYS_FORMAT = "%b %-d"

/** A chart's height when none is asked for, and it isn't bars lying down. */
const DEFAULT_HEIGHT = 400

/** Each lying bar's band, and the room for the axis across and the chart's top. */
const BAND_HEIGHT = 36
const AXIS_ROOM = 60

/** Scales of categories, not numbers. */
const ORDINAL = new Set(["band", "point", "ordinal"])

/** About how far apart a time axis' ticks are, across. */
const TIME_TICK_SPACING = 120

/** Plot's own left margin for an axis on the left:  wider labels are cut off.  Its bottom one, for the axis across. */
const PLOT_MARGIN_LEFT = 40
const PLOT_MARGIN_BOTTOM = 30
const PLOT_MARGIN_RIGHT = 20

/** A `transform`'s move across. */
const TRANSLATE = /translate\(\s*(-?[\d.]+)/

/** About how wide a letter of Plot's 10px labels is;  a digit is a little less. */
const LETTER_WIDTH = 6.2

/** The top margin when nothing's written over the plot:  half a label, and a little. */
const TOP_ROOM = 8

/** Room for a tick and the gap to its label;  for an axis' name written beside its labels;  between two labels. */
const TICK_ROOM = 12
const NAME_ROOM = 16
const LABEL_GAP = 8

/** A line of a two-line label. */
const LINE_HEIGHT = 12

/** The spacing grid every margin lands on. */
const GRID = 4

/** Plot's grid lines' groups. */
const GRID_SELECTOR = '[aria-label$="-grid"]'
