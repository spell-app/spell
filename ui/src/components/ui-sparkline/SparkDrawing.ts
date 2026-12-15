import type { SparkRange } from "spell/util/SparkValues"

/****************
 * ### `SparkDrawing`
 * Where everything in a sparkline goes:  its line or bars, its marks, its shaded range and its line at zero,
 * worked out from the numbers alone, as plain data (`SparkShape`).
 * - No DOM and no Solid:  `<ui-sparkline>` draws the shape as SVG,
 *   in a page and in Spell UI's static server render alike, and tests check it in node.
 * - Sizes are in the drawing's own units, 16 to an `em` (the text's size at 16px):
 *   the `<svg>` is sized in `em`, so it scales with the text around it.
 * - STATIC:  pure arithmetic.
 ****************/
export class SparkDrawing {
  /**
   * The shape of a sparkline of `values`.
   * - `range`:  `SparkValues.rangeOf()`'s, the numbers' low and high, drawn bottom to top.
   * - Gaps (`undefined`) break the line, and leave a bar out.
   */
  static shapeOf(values: readonly (number | undefined)[], settings: SparkSettings): SparkShape {
    const width = settings.width * UNITS_PER_EM
    const height = settings.height * UNITS_PER_EM
    const [low, high] = settings.kind === "win-loss" ? WIN_LOSS_RANGE : settings.range
    const isBars = settings.kind !== "line"
    const isWinLoss = settings.kind === "win-loss"
    // A line's ends keep room for a whole dot and its ring
    const edge = isBars ? PAD : DOT_ROOM
    const top = edge
    // Bars stand on the text's baseline;  a line dips under it, as a letter's descender
    const bottom = settings.kind === "bars" ? height - BASELINE * UNITS_PER_EM : height - edge
    const yOf = (value: number) =>
      high === low ? (top + bottom) / 2 : bottom - ((value - low) / (high - low)) * (bottom - top)
    const count = values.length
    const slot = count ? width / count : width
    const xOf = (at: number) =>
      isBars ? slot * (at + 0.5) : count > 1 ? edge + (at * (width - 2 * edge)) / (count - 1) : width / 2
    const points = values.flatMap((value, at) =>
      value === undefined ? [] : [{ x: xOf(at), y: yOf(SparkDrawing.winLoss(value, settings.kind)), at, value }]
    )
    // Win and loss blocks need no line at zero:  the gap between them is one
    const zero = !isWinLoss && low < 0 && high > 0 ? SparkDrawing.round(yOf(0)) : undefined
    const shape: SparkShape = {
      width,
      height,
      points,
      zero,
      hits: values.map((_value, at) => SparkDrawing.hitOf(at, count, xOf, width)),
      marks: SparkDrawing.marksOf(points, settings.marks)
    }
    if (settings.normalRange) {
      const [from, to] = settings.normalRange
      const bandTop = Math.max(0, Math.min(height, yOf(Math.max(from, to))))
      const bandBottom = Math.max(0, Math.min(height, yOf(Math.min(from, to))))
      if (bandBottom > bandTop)
        shape.band = { y: SparkDrawing.round(bandTop), height: SparkDrawing.round(bandBottom - bandTop) }
    }
    if (isBars) {
      const base = isWinLoss ? yOf(0) : yOf(Math.min(high, Math.max(low, 0)))
      // A win and a loss keep apart, either side of zero
      const gap = isWinLoss ? WIN_LOSS_GAP : 0
      const barWidth = Math.max(1, slot * (isWinLoss ? WIN_LOSS_SHARE : BAR_SHARE))
      shape.bars = points.map((point) => {
        const isUp = point.y <= base
        const barHeight = Math.max(MIN_BAR, Math.abs(base - point.y) - gap)
        return {
          x: SparkDrawing.round(point.x - barWidth / 2),
          y: SparkDrawing.round(isUp ? base - gap - barHeight : base + gap),
          width: SparkDrawing.round(barWidth),
          height: SparkDrawing.round(barHeight),
          at: point.at,
          isNegative: point.value < 0
        }
      })
    } else {
      shape.line = SparkDrawing.pathOf(points)
    }
    return shape
  }

  /** A win and loss sparkline draws only which side of zero a value is on:  `1`, `-1` or `0`. */
  private static winLoss(value: number, kind: SparkKind): number {
    return kind === "win-loss" ? Math.sign(value) : value
  }

  /**
   * The line through `points`, broken at each gap:  one `M` per run.
   * - A run of one point is a dot:  a zero-length line (`h0`), drawn by the line's round cap.
   */
  private static pathOf(points: readonly SparkPointShape[]): string {
    const runs: SparkPointShape[][] = []
    for (const point of points) {
      const run = runs.at(-1)
      if (run && run.at(-1)!.at === point.at - 1) run.push(point)
      else runs.push([point])
    }
    return runs
      .map((run) => {
        const [first, ...rest] = run.map((point) => `${SparkDrawing.round(point.x)},${SparkDrawing.round(point.y)}`)
        return rest.length ? `${MOVE}${first}${LINE_TO}${rest.join(LINE_TO)}` : `${MOVE}${first}${DOT}`
      })
      .join("")
  }

  /** `value`, to a tenth:  the drawing's text stays short. */
  static round(value: number): number {
    return Math.round(value * 10) / 10
  }

  /** The box a person points at for value `at`:  halfway to each neighbour, so the nearest point along is the one. */
  private static hitOf(at: number, count: number, xOf: (at: number) => number, width: number): SparkHit {
    const left = at === 0 ? 0 : (xOf(at - 1) + xOf(at)) / 2
    const right = at === count - 1 ? width : (xOf(at) + xOf(at + 1)) / 2
    return { at, x: left, width: right - left }
  }

  /** The points `marks` names, each once, with every word that marks it (`last`, `highest` ...). */
  private static marksOf(points: readonly SparkPointShape[], marks: readonly SparkMark[]): SparkMarkShape[] {
    if (!points.length) return []
    const values = points.map((point) => point.value)
    const highest = Math.max(...values)
    const lowest = Math.min(...values)
    const which: Record<SparkMark, (point: SparkPointShape, index: number) => boolean> = {
      first: (_point, index) => index === 0,
      last: (_point, index) => index === points.length - 1,
      highest: (point) => point.value === highest,
      lowest: (point) => point.value === lowest
    }
    return points.flatMap((point, index) => {
      const kinds = marks.filter((mark) => which[mark](point, index))
      return kinds.length ? [{ ...point, kinds }] : []
    })
  }
}

/** What a sparkline is drawn as. */
export type SparkKind = "line" | "bars" | "win-loss"

/** A point a sparkline can mark. */
export type SparkMark = "first" | "last" | "highest" | "lowest"

/** The marks, in the order they're listed in `marks`. */
export const SPARK_MARKS: readonly SparkMark[] = ["first", "last", "highest", "lowest"]

/** What `SparkDrawing.shapeOf()` needs besides the numbers. */
export type SparkSettings = {
  kind: SparkKind
  /** the numbers' low and high, bottom to top (`SparkValues.rangeOf()`) */
  range: SparkRange
  /** the points to mark */
  marks: readonly SparkMark[]
  /** a shaded band, `[from, to]` */
  normalRange?: SparkRange
  /** its size, in `em` */
  width: number
  height: number
}

/** One drawn point:  where it is, its place in the values, and its number. */
export type SparkPointShape = { x: number; y: number; at: number; value: number }

/** A marked point, and the marks it is (`["last", "highest"]`). */
export type SparkMarkShape = SparkPointShape & { kinds: SparkMark[] }

/** One bar. */
export type SparkBarShape = { x: number; y: number; width: number; height: number; at: number; isNegative: boolean }

/** The box a person points at for one value, across its whole height. */
export type SparkHit = { at: number; x: number; width: number }

/** Where everything in a sparkline goes, in its own units (`SparkDrawing`). */
export type SparkShape = {
  /** its size, 16 units to an `em` */
  width: number
  height: number
  /** every value that isn't a gap */
  points: SparkPointShape[]
  /** the line, an SVG path;  none for bars */
  line?: string
  /** the bars;  none for a line */
  bars?: SparkBarShape[]
  /** the marked points */
  marks: SparkMarkShape[]
  /** the shaded normal range */
  band?: { y: number; height: number }
  /** where zero is, when it's inside the range:  a hairline there */
  zero?: number
  /** a box for each value, gaps too, for pointing at it */
  hits: SparkHit[]
}

/** Units to an `em`:  the drawing's units are pixels at 16px text. */
const UNITS_PER_EM = 16

/** Room over the bars. */
const PAD = 2

/**
 * Room at a line's edges:  its dots whole, rings and all, inside the drawing,
 * so a box that clips (a table's cell) never cuts one.
 * - The dot a person points at is the biggest:  2.75 from its middle, and a ring of 0.5 (`UISparkline`).
 */
const DOT_ROOM = 3.25

/** How much of its slot a bar fills. */
const BAR_SHARE = 0.7

/** How much of its slot a win or loss block fills:  less than a bar's, so a block stands taller than it's wide. */
const WIN_LOSS_SHARE = 0.55

/** The space between a win or loss block and zero, each side. */
const WIN_LOSS_GAP = 0.75

/** How far under the drawing's foot the text's baseline is, in `em`:  the sheet's `vertical-align: -0.2em`. */
const BASELINE = 0.2

/** The least a bar is drawn, so the lowest one still shows. */
const MIN_BAR = 1

/** A win and loss sparkline's range:  a loss at the bottom, a win at the top. */
const WIN_LOSS_RANGE: SparkRange = [-1, 1]

/** Path commands. */
const MOVE = "M"
const LINE_TO = "L"
const DOT = "h0"
