import * as Plot from "@observablehq/plot"

// Import directly:  the lazy chunk takes the one error class it throws from `core`'s own file (see `MermaidEngine`)
import { SourceError } from "spell/ui/runtime/runtime.types"
import type { ChartColors, ChartDrawRequest, ChartEngine, ChartRow, DrawnChart } from "./UIChart.types"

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
    const { marks, data: _data, color, style: _style, ...settings } = spec
    try {
      const drawing = Plot.plot({
        ...settings,
        width,
        height,
        document,
        color: PlotEngine.colorScale(color, colors),
        style: PlotEngine.styleFor(colors),
        marks: PlotEngine.marksFor(marks, rows, colors)
      }) as Element
      PlotEngine.colorGrid(drawing, colors)
      return { drawing }
    } catch (error) {
      if (error instanceof SourceError) throw error
      throw new SourceError((error as Error)?.message ?? String(error), { cause: { kind: "render", error } })
    }
  }

  /**
   * Plot's marks for `marks`, each a call to Plot named by its `type`, on its own `data` or `rows`.
   * - Each mark drawn on `rows`, with no transform, tags its shapes with their rows (`tagged()`):
   *   a transform draws a shape per group, not per row.  A line or an area gets hover dots.
   * - throws a `SourceError` naming a mark Plot hasn't, or a transform
   */
  static marksFor(marks: unknown, rows: ChartRow[], colors: ChartColors): Plot.Markish[] {
    if (marks === undefined) return []
    if (!Array.isArray(marks)) throw PlotEngine.problem('"marks" must be a list:  [{ "type": "barY", ... }]')
    return marks.flatMap((mark: unknown, markIndex) => {
      if (!mark || typeof mark !== "object") throw PlotEngine.problem(`mark ${markIndex + 1} isn't an object`)
      const { type, data, transform, ...options } = mark as Record<string, unknown>
      if (typeof type !== "string" || !MARKS.has(type)) {
        throw PlotEngine.problem(
          `The chart asks for a "${String(type)}" shape, which Plot (Spell's chart library) can't draw.  ` +
            `It draws bars (barY), lines (lineY), dots (dot) and areas (areaY).`
        )
      }
      const markData = (data as Plot.Data | undefined) ?? rows
      const isOnRows = data === undefined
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

  /** The colour scale:  the description's, its range the stand-ins unless it names its own colours. */
  private static colorScale(color: unknown, colors: ChartColors): Plot.ScaleOptions {
    const own = (color && typeof color === "object" ? color : {}) as Plot.ScaleOptions
    return own.range || own.scheme || own.interpolate ? own : { ...own, range: [...colors.series] }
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

/** Plot's grid lines' groups. */
const GRID_SELECTOR = '[aria-label$="-grid"]'
