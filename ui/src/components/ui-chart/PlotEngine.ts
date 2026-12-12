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
 *   - a setting that is itself a function can't be JSON:  a chart needing one is a module of its own (`d3`, P3)
 * - Its colours are the stand-ins (`ChartColors`):  the series' range, the ink, the grid and the background;
 *   a mark with no colour of its own is the first series'.  The element swaps them for tokens.
 * - Lines and areas draw one shape for all their rows:  each gets dots no one sees (`HOVER_DOTS`), one a row, so a
 *   person can point at, and step to, each point on them.
 * - The document is the request's:  the page's, or a server-side one later (epic `ui-chart` P5).
 * - Spell's steps first (`ChartSteps.prepare()`:  the magic pick, totals, running values), then Spell's look
 *   (`withLook()`), then the right-hand axis Plot hasn't (`rightAxis()`).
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
    const marks = (prepared.spec.marks ?? []) as ChartMark[]
    try {
      const settings = PlotEngine.withLook(own, marks)
      const base = {
        ...settings,
        width,
        height,
        document,
        color: PlotEngine.colorScale(color, colors, marks),
        style: PlotEngine.styleFor(colors)
      }
      const right = PlotEngine.rightAxis({ base, marks, rows: prepared.rows, yRight, colors })
      const drawing = Plot.plot({
        ...base,
        ...right.settings,
        marks: [...PlotEngine.marksFor(right.marks, prepared.rows, colors, prepared.markRows), ...right.axis]
      }) as Element
      PlotEngine.colorGrid(drawing, colors)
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
   * - The value axis is `y`, or `x` when every bar lies down.
   */
  static withLook(settings: Record<string, unknown>, marks: ChartMark[]): Record<string, unknown> {
    const bars = marks.filter((mark) => mark && BARS.has(mark.type))
    const valueAxis = bars.length && bars.every((mark) => LYING.has(mark.type)) ? "x" : "y"
    const looked = { ...settings }
    for (const axis of ["x", "y"] as const) {
      const own = (settings[axis] && typeof settings[axis] === "object" ? settings[axis] : {}) as ChartAxis
      const { format, ...plotOwn } = own
      const look: Record<string, unknown> = { labelArrow: "none" }
      const tickFormat = ChartSteps.axisFormatFor(format)
      if (tickFormat) look.tickFormat = tickFormat
      if (axis === valueAxis) {
        const isFixed = plotOwn.domain !== undefined || plotOwn.type === "log" || plotOwn.type === "symlog"
        look.grid = true
        if (!isFixed) Object.assign(look, { nice: true, zero: true })
      }
      looked[axis] = { ...look, ...plotOwn }
    }
    return looked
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
    markRows: (ChartRow[] | undefined)[] = []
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
      const colored = PlotEngine.withColor(type, options, colors)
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

  /** `options` with the first series' colour, for a mark that names none:  a bar's fill, a line's or a dot's stroke. */
  private static withColor(type: string, options: Record<string, unknown>, colors: ChartColors) {
    const first = colors.series[0]
    if (FILLED.has(type) && options.fill === undefined) return { ...options, fill: first }
    if (STROKED.has(type) && options.stroke === undefined && options.fill === undefined)
      return { ...options, stroke: first }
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
    const isByColumn = marks.some((mark) =>
      COLOR_CHANNELS.some(
        (channel) => typeof mark?.[channel] === "string" && !PlotEngine.isColor(mark[channel] as string)
      )
    )
    const legend = own.legend === undefined && isByColumn ? { legend: true } : {}
    return own.range || own.scheme || own.interpolate
      ? { ...legend, ...own }
      : { ...legend, ...own, range: [...colors.series] }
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
  base: Plot.PlotOptions & Record<string, unknown>
  /** the marks, after Spell's steps */
  marks: ChartMark[]
  /** the chart's rows */
  rows: ChartRow[]
  /** the right axis' settings */
  yRight: unknown
  /** the stand-in colours */
  colors: ChartColors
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

/** Plot's grid lines' groups. */
const GRID_SELECTOR = '[aria-label$="-grid"]'
