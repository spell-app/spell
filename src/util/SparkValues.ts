/****************
 * ### `SparkValues`
 * The numbers a sparkline draws, and what's true of them:  read from what a page or a program gives, their range,
 * their facts (first, last, highest, lowest), and their plain-text twin in block characters (`▁▂▃▅▇`).
 * - ONE place for this, so `<ui-sparkline>` (Spell UI's), the `spell` command's output and the language server's hover
 *   read the same numbers the same way.
 * - Standalone:  no imports, so plain `node` loads it too (`spell/util/SparkValues.ts`), and Spell UI's chunk takes
 *   only this file.
 * - STATIC:  pure work on lists of numbers, no state.
 * - A missing value is `undefined`:  a GAP, never zero (a calm call of epic `ui-chart` P3:  a gap is more honest).
 ****************/
export class SparkValues {
  /**
   * The numbers in `given`, a gap (`undefined`) for each value that isn't one.
   * - Text:  numbers split by commas or spaces (`"12 18 15"`, `"12, 18, 15"`);  a word that isn't a number (`-`,
   *   `none`) is a gap.
   * - A list (or any iterable, a program's list of things):  each number as it is;  with `key`, each thing's `key`
   *   (one number taken from each of many things:  epic `ui-chart` Q12).
   * - Anything else:  `[]`.
   * - NEVER throws.
   */
  static of(given: unknown, key?: string): (number | undefined)[] {
    if (given === null || given === undefined) return []
    if (typeof given === "string") return SparkValues.wordsOf(given).map(SparkValues.numberOf)
    if (typeof given === "number") return [SparkValues.numberOf(given)]
    if (typeof given !== "object" || !(Symbol.iterator in given)) return []
    return [...(given as Iterable<unknown>)].map((item) =>
      SparkValues.numberOf(key && item && typeof item === "object" ? (item as Record<string, unknown>)[key] : item)
    )
  }

  /** The words of `text`, split by commas or spaces:  `"highest, lowest"` => `["highest", "lowest"]`. */
  static wordsOf(text: string | null | undefined): string[] {
    return text ? text.split(SEPARATORS).filter(Boolean) : []
  }

  /** `value` as a finite number, else `undefined`:  a number, or text that reads as one. */
  static numberOf(value: unknown): number | undefined {
    const number = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN
    return Number.isFinite(number) ? number : undefined
  }

  /**
   * The range a sparkline of `values` is drawn in, `[low, high]`:
   * - `"own"` (or nothing):  its own lowest to its highest
   * - `"zero"`:  from zero (or its lowest, when that's below zero) to its highest (or zero)
   * - `"bars"`:  bars' own:  a little under its lowest to its highest, so the bars' differences show, not a block of
   *   nearly equal bars;  from zero when a value is zero or below, where zero means something
   * - two numbers, `"20 60"` or `[20, 60]`:  that range, written out (a table column's shared one, epic `ui-chart` Q13)
   * - With no numbers at all:  `[0, 0]`.
   */
  static rangeOf(values: readonly (number | undefined)[], range?: string | readonly number[]): SparkRange {
    const written = typeof range === "string" ? SparkValues.of(range) : range
    if (written && written.length >= 2 && written[0] !== undefined && written[1] !== undefined) {
      return [Math.min(written[0], written[1]), Math.max(written[0], written[1])]
    }
    const numbers = values.filter((value): value is number => value !== undefined)
    if (!numbers.length) return [0, 0]
    const low = Math.min(...numbers)
    const high = Math.max(...numbers)
    if (range === ZERO || (range === BARS && low <= 0)) return [Math.min(0, low), Math.max(0, high)]
    if (range === BARS) return [Math.max(0, low - (high - low) * BAR_FOOT), high]
    return [low, high]
  }

  /** One range covering every list in `lists`:  a table column's sparklines share it (epic `ui-chart` Q13). */
  static sharedRangeOf(lists: Iterable<readonly (number | undefined)[]>, range?: string): SparkRange {
    return SparkValues.rangeOf([...lists].flat(), range)
  }

  /**
   * What's true of `values`, for the spoken label and the marks:  how many, how many missing, the first and last,
   * the highest and lowest and EVERY place each is at (ties all count, as Excel marks them).
   * - `undefined` for each with no numbers at all.
   */
  static factsOf(values: readonly (number | undefined)[]): SparkFacts {
    const placed = values.flatMap((value, at) => (value === undefined ? [] : [{ value, at }]))
    const highest = placed.length ? Math.max(...placed.map((each) => each.value)) : undefined
    const lowest = placed.length ? Math.min(...placed.map((each) => each.value)) : undefined
    return {
      count: values.length,
      missing: values.length - placed.length,
      first: placed[0],
      last: placed.at(-1),
      highest,
      lowest,
      highestAt: placed.filter((each) => each.value === highest).map((each) => each.at),
      lowestAt: placed.filter((each) => each.value === lowest).map((each) => each.at),
      wins: placed.filter((each) => each.value > 0).length,
      losses: placed.filter((each) => each.value < 0).length
    }
  }

  /**
   * `values` as block characters, lowest to highest (`▁▂▂▃▄▃▆▆▅▇█▇`):  the plain-text twin, for terminals, hovers and
   * copying as text.
   * - In `range` (`rangeOf()`'s), else its own;  a gap is a space;  all the same:  the middle block each.
   * - Eight levels only:  for text, never a page (a page draws `<ui-sparkline>`).
   */
  static blocksOf(values: readonly (number | undefined)[], range?: string | readonly number[]): string {
    const [low, high] = SparkValues.rangeOf(values, range)
    const span = high - low
    return values
      .map((value) => {
        if (value === undefined) return GAP
        if (!span) return BLOCKS[MIDDLE]
        const level = Math.round(((value - low) / span) * (BLOCKS.length - 1))
        return BLOCKS[Math.min(BLOCKS.length - 1, Math.max(0, level))]
      })
      .join("")
  }

  /**
   * `values` to copy as text:  the blocks, then the real numbers (`▁▂▅ 12, 18, 30`);  a gap's number is `-`.
   * - `format`:  how each number is written;  default its plain text.
   */
  static copyTextOf(
    values: readonly (number | undefined)[],
    format: (value: number) => string = String,
    range?: string | readonly number[]
  ): string {
    const numbers = values.map((value) => (value === undefined ? GAP_NUMBER : format(value))).join(LIST_JOIN)
    return values.length ? `${SparkValues.blocksOf(values, range)} ${numbers}` : ""
  }
}

/** A sparkline's range, `[low, high]`. */
export type SparkRange = [low: number, high: number]

/** One value of a sparkline, and its place in the list. */
export type SparkPoint = { value: number; at: number }

/** What's true of a sparkline's values (`SparkValues.factsOf()`). */
export type SparkFacts = {
  /** how many values, gaps included */
  count: number
  /** how many are gaps */
  missing: number
  /** the first and last values that aren't gaps */
  first: SparkPoint | undefined
  last: SparkPoint | undefined
  /** the highest and lowest values */
  highest: number | undefined
  lowest: number | undefined
  /** every place the highest and lowest are at:  ties all count */
  highestAt: number[]
  lowestAt: number[]
  /** how many are above zero (wins) and below it (losses):  a win and loss sparkline's */
  wins: number
  losses: number
}

/** What splits the numbers in text:  commas, spaces, or both. */
const SEPARATORS = /[\s,]+/

/** `rangeOf()`'s word for a range from zero. */
const ZERO = "zero"

/** `rangeOf()`'s word for bars' own range, and how far under the lowest it starts, as a share of the range. */
const BARS = "bars"
const BAR_FOOT = 0.25

/** The eight blocks, lowest to highest (U+2581 to U+2588). */
const BLOCKS = ["▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"]

/** The block for a list whose values are all the same. */
const MIDDLE = 3

/** A gap, in the blocks. */
const GAP = " "

/** A gap, in the copied numbers. */
const GAP_NUMBER = "-"

/** Between the copied numbers. */
const LIST_JOIN = ", "
