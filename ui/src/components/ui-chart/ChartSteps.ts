import type {
  ChartColumn,
  ChartColumnKind,
  ChartDescription,
  ChartFormatWord,
  ChartInterval,
  ChartMark,
  ChartReduce,
  ChartRow
} from "./UIChart.types"

/****************
 * ### `ChartSteps`
 * Spell's steps on a chart's description, before any engine draws it:
 * the element's own keys (`ChartDescription`, in `UIChart.types.ts`) worked out into plain marks and rows.
 * - The magic chart:  marks picked from the kinds of the columns (`pick()`), as Tableau's "Show Me" does.
 * - For each mark:  its dates taken back to their `interval`, its rows added up (`reduce`),
 *   then its running average or total (`running`), within each panel and series.
 *   The result is the mark's own `data`.
 * - Dates in ONE time zone, world time (UTC), throughout:
 *   ISO date text in the rows becomes a `Date` read as UTC (`dateOf()`),
 *   so "2025-01-01" never lands in December, wherever the page is.
 * - The format words (`money` ...):  d3's format for an axis (`d3FormatFor()`),
 *   and the same look for a tip (`textFor()`), through the page's `Intl`.
 * - STATIC and pure data:  no DOM, no Plot, no d3,
 *   so the element, every engine and the page server's drawer (`ChartsOnServer`) share it.
 * - The element's chunk holds it, as it's small.
 ****************/
export class ChartSteps {
  /**
   * `spec` and `rows` worked out:  the description to draw, every Spell key resolved, and each mark's rows.
   * - Each mark Spell's steps changed gets its own `data`;  `markRows` names it, by mark, for the hover layer.
   * - Plot's own keys are left as they are, and so are the element's, but `magic`:
   *   the screen-reader description and the tips read them, and the engine takes them out (`PlotEngine.marksFor()`).
   * - `picked`, after a magic pick:  `"marks"`, or `"table"` when it found nothing to draw.
   * - NEVER throws:  a key it can't read is left for the engine to refuse.
   */
  static prepare(spec: ChartDescription, rows: ChartRow[]): PreparedChart {
    const datedRows = ChartSteps.withDates(rows)
    const { magic, ...rest } = spec
    const marks = Array.isArray(spec.marks)
      ? (spec.marks as ChartMark[])
      : magic !== undefined
        ? ChartSteps.pick(datedRows, magic.columns, { each: magic.each, type: magic.type })
        : []
    const markRows: (ChartRow[] | undefined)[] = []
    const drawnMarks = marks.map((mark, at) => {
      if (!mark || typeof mark !== "object") return mark
      const { reduce, running, interval } = mark
      const ownData = Array.isArray(mark.data) ? (mark.data as unknown[]) : undefined
      if (reduce === undefined && running === undefined && interval === undefined) {
        markRows[at] = ownData && ChartSteps.isRows(ownData) ? (ownData as ChartRow[]) : undefined
        return mark
      }
      const source = ownData && ChartSteps.isRows(ownData) ? ChartSteps.withDates(ownData as ChartRow[]) : datedRows
      const worked = ChartSteps.workedOut(mark, source)
      markRows[at] = worked.rows
      return { ...mark, ...worked.channels, data: worked.rows }
    })
    const drawn: ChartDescription = { ...rest, marks: drawnMarks }
    if (magic !== undefined && !Array.isArray(spec.marks)) drawn.picked = drawnMarks.length ? "marks" : "table"
    return { spec: drawn, rows: datedRows, markRows }
  }

  ////////////////
  // ## The magic chart
  ////////////////

  /**
   * The marks the magic chart draws for `rows`, from the kinds of their columns, by this table:
   * - a category and a number:  a bar for each category, its total;  a second category:  stacked, a colour each
   * - a date and a number:  a line, its total for each date;  a category:  a line for each
   * - two numbers:  a dot for each row (a scatter plot);  a third:  dots sized by it
   * - one number:  a histogram, how many rows fall in each range
   * - two categories:  a grid shaded by how many rows (a heatmap)
   * - one category:  a bar for each value, counting its rows
   * - nothing it can draw:  no marks, so the element shows the rows as a table
   * - Which columns count:  the first category or date, and the first number,
   *   in `columns`' order (the order the kind of thing declares them), else the rows'.
   * - `each`:  one dot a row, never added up.
   * - `type`:  that mark instead of the table's, on the columns the table picked (`ChartMagic.type`).
   */
  static pick(
    rows: ChartRow[],
    columns?: ChartColumn[],
    { each = false, type }: { each?: boolean; type?: string } = {}
  ): ChartMark[] {
    const picked = ChartSteps.pickFromTable(rows, columns, each)
    return type ? picked.slice(0, 1).map((mark) => ChartSteps.asType(mark, type)) : picked
  }

  /**
   * `mark` drawn as `type`:
   * its columns turned round for a mark lying down, its series' colour where `type` has it.
   */
  private static asType(mark: ChartMark, type: string): ChartMark {
    const { fill, stroke, transform: _transform, ...rest } = mark
    const series = fill ?? stroke
    const turned = LYING_DOWN.has(type) && !LYING_DOWN.has(mark.type) ? { ...rest, x: rest.y, y: rest.x } : rest
    const colour = series === undefined ? {} : STROKED.has(type) ? { stroke: series } : { fill: series }
    const counted = mark.transform !== undefined ? { y: COUNT_COLUMN, reduce: "count" as const } : {}
    return { ...turned, ...counted, ...colour, type }
  }

  /** The marks the table picks:  see `pick()`. */
  private static pickFromTable(rows: ChartRow[], columns: ChartColumn[] | undefined, each: boolean): ChartMark[] {
    const known = columns ?? ChartSteps.columnsOf(rows)
    const named = (kind: ChartColumnKind) => known.filter((column) => column.kind === kind).map(({ name }) => name)
    const numbers = named("number")
    const categories = named("category")
    const first = known.find((column) => column.kind !== "number")
    const value = numbers[0]
    const other = categories.find((name) => name !== first?.name)
    if (first && value && each) {
      return [{ type: "dot", x: first.name, y: value, ...(other ? { stroke: other } : {}) }]
    }
    if (first?.kind === "date" && value) {
      return [{ type: "lineY", x: first.name, y: value, reduce: "sum", ...(other ? { stroke: other } : {}) }]
    }
    if (first && value) {
      return [{ type: "barY", x: first.name, y: value, reduce: "sum", ...(other ? { fill: other } : {}) }]
    }
    if (numbers.length >= 2) {
      const [x, y, size] = numbers
      return [{ type: "dot", x, y, ...(size ? { r: size } : {}) }]
    }
    if (value) return [{ type: "rectY", x: value, transform: { binX: { y: "count" } } }]
    if (first && other) return [{ type: "cell", x: first.name, y: other, fill: COUNT_COLUMN, reduce: "count" }]
    if (first) return [{ type: "barY", x: first.name, y: COUNT_COLUMN, reduce: "count" }]
    return []
  }

  /** The columns of `rows`, in the order they first come, each with the kind of its first value. */
  static columnsOf(rows: ChartRow[]): ChartColumn[] {
    const kinds = new Map<string, ChartColumnKind | undefined>()
    for (const row of rows.slice(0, KINDS_FROM_ROWS)) {
      for (const [name, value] of Object.entries(row)) {
        if (kinds.get(name) !== undefined) continue
        kinds.set(name, ChartSteps.kindOf(value))
      }
    }
    return [...kinds].map(([name, kind]) => ({ name, kind: kind ?? "category" }))
  }

  /** What `value` is to the magic chart;  `undefined` for nothing. */
  private static kindOf(value: unknown): ChartColumnKind | undefined {
    if (value === null || value === undefined || value === "") return undefined
    if (typeof value === "number") return "number"
    if (value instanceof Date || (typeof value === "string" && ISO_DATE.test(value))) return "date"
    return "category"
  }

  ////////////////
  // ## Each mark's steps
  ////////////////

  /** `mark`'s rows after its interval, its totals and its running values;  and the channels that now name them. */
  private static workedOut(mark: ChartMark, rows: ChartRow[]): { rows: ChartRow[]; channels: Partial<ChartMark> } {
    const { across, value } = ChartSteps.channelsOf(mark, rows)
    const valueColumn = ChartSteps.columnIn(mark[value]) ?? (mark.reduce === "count" ? COUNT_COLUMN : undefined)
    const acrossColumn = ChartSteps.columnIn(mark[across])
    let worked = rows
    if (mark.interval && acrossColumn) worked = ChartSteps.floored(worked, acrossColumn, mark.interval)
    const groupBy = ChartSteps.groupColumns(mark, value, rows)
    if (mark.reduce && valueColumn) worked = ChartSteps.reduced(worked, groupBy, valueColumn, mark.reduce)
    if (mark.running && valueColumn) {
      const within = groupBy.filter((column) => column !== acrossColumn)
      worked = ChartSteps.running(worked, { within, along: acrossColumn, column: valueColumn, ...mark.running })
    }
    return { rows: worked, channels: valueColumn ? { [value]: valueColumn } : {} }
  }

  /**
   * Which of a mark's channels runs along its categories, and which holds its value.
   * - A mark with no way up of its own (a text, a dot) lies down when its `x` holds the numbers and its `y` doesn't:
   *   the values written beside bars lying down (`shows the values`).
   */
  private static channelsOf(mark: ChartMark, rows: ChartRow[]): { across: "x" | "y"; value: "x" | "y" | "fill" } {
    if (CELLS.has(mark.type)) return { across: "x", value: "fill" }
    if (LYING_DOWN.has(mark.type)) return { across: "y", value: "x" }
    const first = rows[0] ?? {}
    const isNumbers = (channel: unknown) => typeof channel === "string" && typeof first[channel] === "number"
    const isLying = EITHER_WAY.has(mark.type) && isNumbers(mark.x) && !isNumbers(mark.y)
    return isLying ? { across: "y", value: "x" } : { across: "x", value: "y" }
  }

  /** The columns `mark` groups its rows by:  each channel naming a column of the rows, but its value. */
  private static groupColumns(mark: ChartMark, value: string, rows: ChartRow[]): string[] {
    const first = rows[0] ?? {}
    return GROUP_CHANNELS.filter((channel) => channel !== value)
      .map((channel) => ChartSteps.columnIn(mark[channel]))
      .filter((column): column is string => !!column && column in first)
      .filter((column, at, all) => all.indexOf(column) === at)
  }

  /** A channel's column name, when it names one;  a colour or a list names none. */
  private static columnIn(channel: unknown): string | undefined {
    return typeof channel === "string" ? channel : undefined
  }

  /** `rows` with `column`'s dates taken back to the start of their `interval`, in world time. */
  private static floored(rows: ChartRow[], column: string, interval: ChartInterval): ChartRow[] {
    return rows.map((row) => {
      const date = row[column]
      return date instanceof Date ? { ...row, [column]: ChartSteps.startOf(date, interval) } : row
    })
  }

  /** The start of `interval` that holds `date`, in world time (UTC);  weeks start on Sunday, as d3's. */
  static startOf(date: Date, interval: ChartInterval): Date {
    const year = date.getUTCFullYear()
    const month = date.getUTCMonth()
    const day = date.getUTCDate()
    if (interval === "year") return new Date(Date.UTC(year, 0, 1))
    if (interval === "quarter") return new Date(Date.UTC(year, month - (month % 3), 1))
    if (interval === "month") return new Date(Date.UTC(year, month, 1))
    if (interval === "week") return new Date(Date.UTC(year, month, day - date.getUTCDay()))
    else /* if (interval === "day") */ return new Date(Date.UTC(year, month, day))
  }

  /** One row per group of `groupBy`'s values, in the order each group first comes, its `column` worked out. */
  private static reduced(rows: ChartRow[], groupBy: string[], column: string, reduce: ChartReduce): ChartRow[] {
    const groups = new Map<string, ChartRow[]>()
    for (const row of rows) {
      const key = JSON.stringify(groupBy.map((name) => ChartSteps.keyOf(row[name])))
      const group = groups.get(key)
      if (group) group.push(row)
      else groups.set(key, [row])
    }
    return [...groups.values()].map((group) => {
      const shared = Object.fromEntries(groupBy.map((name) => [name, group[0]![name]]))
      return { ...shared, [column]: ChartSteps.reduce(group, column, reduce) }
    })
  }

  /** `column` worked out over `rows`:  a count, or the sum, mean, biggest or smallest of its numbers. */
  private static reduce(rows: ChartRow[], column: string, reduce: ChartReduce | "mean" | "sum"): number | null {
    if (reduce === "count") return rows.length
    const numbers = rows.map((row) => row[column]).filter((value): value is number => typeof value === "number")
    if (!numbers.length) return reduce === "sum" ? 0 : null
    if (reduce === "sum") return numbers.reduce((total, number) => total + number, 0)
    if (reduce === "mean") return numbers.reduce((total, number) => total + number, 0) / numbers.length
    if (reduce === "max") return Math.max(...numbers)
    else /* if (reduce === "min") */ return Math.min(...numbers)
  }

  /**
   * `rows` with `column` made a running mean or sum of the last `k` rows (all before, without `k`),
   * along `along` within each group of `within`'s values:  each panel and series starts again.
   * - Each group in order along `along`, when its values are dates or numbers;  else in the rows' order.
   */
  private static running(rows: ChartRow[], { within, along, column, reduce, k }: RunningOptions): ChartRow[] {
    const groups = new Map<string, number[]>()
    rows.forEach((row, at) => {
      const key = JSON.stringify(within.map((name) => ChartSteps.keyOf(row[name])))
      groups.set(key, [...(groups.get(key) ?? []), at])
    })
    const result = [...rows]
    for (const indexes of groups.values()) {
      const ordered = along ? ChartSteps.inOrder(indexes, rows, along) : indexes
      ordered.forEach((index, at) => {
        const window = ordered.slice(k ? Math.max(0, at - k + 1) : 0, at + 1).map((each) => rows[each]!)
        result[index] = { ...rows[index], [column]: ChartSteps.reduce(window, column, reduce) }
      })
    }
    return result
  }

  /** `indexes` sorted by their rows' `along`, when every one is a date or a number;  else as they are. */
  private static inOrder(indexes: number[], rows: ChartRow[], along: string): number[] {
    const valueAt = (index: number) => rows[index]![along]
    const isOrdered = indexes.every((index) => {
      const value = valueAt(index)
      return typeof value === "number" || value instanceof Date
    })
    if (!isOrdered) return indexes
    return [...indexes].sort((a, b) => Number(valueAt(a)) - Number(valueAt(b)))
  }

  /** A value as a group's key:  a date by its time, so two equal dates are one group. */
  private static keyOf(value: unknown): unknown {
    return value instanceof Date ? value.getTime() : value
  }

  /** Is `data` a list of rows, not of plain values (a rule's `[0]`)? */
  private static isRows(data: unknown[]): boolean {
    return data.length > 0 && data.every((row) => !!row && typeof row === "object" && !(row instanceof Date))
  }

  ////////////////
  // ## Dates in one time zone
  ////////////////

  /** `rows` with each ISO date text a `Date`, read in world time;  the same list when it holds none. */
  static withDates(rows: ChartRow[]): ChartRow[] {
    const hasText = rows
      .slice(0, KINDS_FROM_ROWS)
      .some((row) => Object.values(row).some((value) => typeof value === "string" && ISO_DATE.test(value)))
    if (!hasText) return rows
    return rows.map((row) => {
      let dated: ChartRow | undefined
      for (const [name, value] of Object.entries(row)) {
        if (typeof value !== "string" || !ISO_DATE.test(value)) continue
        dated ??= { ...row }
        dated[name] = ChartSteps.dateOf(value)
      }
      return dated ?? row
    })
  }

  /**
   * The `Date` ISO text `text` names, in world time (UTC) when it names no zone of its own.
   * - The browser reads "2025-01-01" as UTC but "2025-01-01T09:00" as the page's own time:  this reads both in UTC.
   */
  static dateOf(text: string): Date {
    return new Date(TIME_WITHOUT_ZONE.test(text) ? `${text}Z` : text)
  }

  ////////////////
  // ## Format words
  ////////////////

  /** d3's format for a format word, which Plot reads (`money` => `$~s`);  `undefined` for a word it doesn't know. */
  static d3FormatFor(word: unknown): string | undefined {
    if (typeof word !== "string") return undefined
    const decimals = DECIMALS.exec(word)
    if (decimals) return `,.${decimals[1]}f`
    return FORMATS[word as keyof typeof FORMATS]?.d3
  }

  /**
   * What an axis is handed for a format word:
   * d3's format, but for money and thousands, a function writing them short in the page's language ("$500", "$1.5K").
   * - Why:  Plot writes every tick of d3's `$~s` in the biggest one's unit, so "$0k" and "$0.5k".
   */
  static axisFormatFor(word: unknown, locale?: string): string | ((value: number) => string) | undefined {
    const short = typeof word === "string" ? SHORT_NUMBERS[word as keyof typeof SHORT_NUMBERS] : undefined
    if (!short) return ChartSteps.d3FormatFor(word)
    const format = new Intl.NumberFormat(locale, { ...short, notation: "compact" })
    return (value: number) => format.format(value)
  }

  /**
   * `value` as a tip says it with the format word `word`:
   * in full, in the page's language (`locale`), dates in world time.
   * - A word it doesn't know, or a value of another kind:  `undefined`.
   */
  static textFor(value: unknown, word: unknown, locale?: string): string | undefined {
    if (typeof word !== "string") return undefined
    const decimals = DECIMALS.exec(word)
    if (decimals && typeof value === "number") {
      const digits = Number(decimals[1])
      return value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })
    }
    const format = FORMATS[word as keyof typeof FORMATS]
    if (!format) return undefined
    if (typeof value === "number" && "number" in format) return value.toLocaleString(locale, format.number)
    if (value instanceof Date && "date" in format) {
      if (word === "quarters") return `Q${Math.floor(value.getUTCMonth() / 3) + 1} ${value.getUTCFullYear()}`
      return value.toLocaleDateString(locale, { ...format.date, timeZone: "UTC" })
    }
    return undefined
  }

  /** Is `word` a format word? */
  static isFormatWord(word: unknown): word is ChartFormatWord {
    return typeof word === "string" && (word in FORMATS || DECIMALS.test(word))
  }
}

/** What `ChartSteps.prepare()` gives back. */
export type PreparedChart = {
  /** the description to draw:  each Spell step worked out into its marks' own `data` */
  spec: ChartDescription
  /** the chart's rows, their ISO date text made dates */
  rows: ChartRow[]
  /** each mark's rows, by mark, when it has its own:  what its shapes' `data-row` index */
  markRows: (ChartRow[] | undefined)[]
}

/** How a running value is worked out. */
type RunningOptions = {
  /** the columns whose values make a group that starts again:  panels and series */
  within: string[]
  /** the column it runs along;  `undefined`:  the rows' order */
  along: string | undefined
  /** the value column */
  column: string
  /** a running mean or sum */
  reduce: "mean" | "sum"
  /** how many rows back, this one included;  `undefined`:  all */
  k?: number
}

/** The format words, each as d3's format for an axis, and the `Intl` options a tip says it with. */
const FORMATS = {
  money: {
    d3: "$~s",
    number: { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 2 }
  },
  thousands: { d3: "~s", number: {} },
  percents: { d3: ".0%", number: { style: "percent", maximumFractionDigits: 1 } },
  "abbreviated months": { d3: "%b", date: { month: "short", year: "numeric" } },
  "months and years": { d3: "%B %Y", date: { month: "long", year: "numeric" } },
  quarters: { d3: "Q%q", date: {} }
} as const satisfies Record<
  string,
  { d3: string; number?: Intl.NumberFormatOptions; date?: Intl.DateTimeFormatOptions }
>

/** The format words an axis writes short, as `Intl` options. */
const SHORT_NUMBERS = {
  money: { style: "currency", currency: "USD" },
  thousands: {}
} as const satisfies Record<string, Intl.NumberFormatOptions>

/** `1 decimal`, `2 decimals` ...:  the digits after the point. */
const DECIMALS = /^(\d{1,2}) decimals?$/

/** ISO date text:  a day, or a day and a time, with or without its zone. */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/

/** ISO date text with a time and no zone:  the browser would read it in the page's own time. */
const TIME_WITHOUT_ZONE = /T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/

/** How many rows the kinds of the columns are read from. */
const KINDS_FROM_ROWS = 50

/** The column a count goes in when the mark names none. */
const COUNT_COLUMN = "count"

/** The channels a mark's rows may be grouped by. */
const GROUP_CHANNELS = ["x", "y", "fill", "stroke", "z", "fx", "fy"] as const

/** Marks lying down:  their categories go up, their values across. */
const LYING_DOWN = new Set(["barX", "rectX", "areaX", "lineX", "tickX"])

/** Marks that colour their series by `stroke`:  lines and dots. */
const STROKED = new Set(["line", "lineX", "lineY", "dot", "dotX", "dotY", "tickX", "tickY"])

/** Marks with no way up of their own:  they lie down when their numbers run across. */
const EITHER_WAY = new Set(["text", "dot"])

/** Marks whose value is their colour. */
const CELLS = new Set(["cell", "cellX", "cellY"])
