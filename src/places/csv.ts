/** Where a field with no quotes ends. */
const FIELD_END = /[,\r\n]/g

/** What some programs start a text file with. */
const BYTE_ORDER_MARK = "﻿"

/** What needs quotes in a CSV file. */
const NEEDS_QUOTES = /[",\r\n]/

/** One field of a line of a CSV file. */
export type CsvCell = {
  /** Its text, unquoted. */
  value: string
  /** Exactly as the file holds it:  what's written back while it hasn't changed. */
  raw: string
}

/** One line of a CSV file, which a quoted line end makes longer than one line of text. */
export type CsvLine = {
  /** Its fields:  one with nothing in it, for a line with nothing on it. */
  cells: CsvCell[]
  /** What ends it, as the file holds it:  `""` only on the last line. */
  ending: string
}

/** A CSV file's text, in pieces which put back together are that text, byte for byte. */
export type CsvLines = {
  /** The byte order mark it starts with:  `""` for none. */
  byteOrderMark: string
  /** Every line, those with nothing on them too. */
  lines: CsvLine[]
}

/**
 * The rows of a CSV file, as text:  commas between fields, double quotes around any field that needs them.
 * - As RFC 4180 says, and as spreadsheets write it:
 *   - a quoted field can hold commas and line ends;  `""` inside it is one `"`
 *   - lines end in `\n`, `\r\n` or `\r`;  the last line needn't end at all
 * - As spreadsheets read what's a little off:  a `"` inside an unquoted field is just a `"`, and text after a field's
 *   closing quote stays on the end of it.
 * - A line with nothing on it is no row, wherever it is.
 * - Every value is text:  what a column means is its reader's to say (`SheetTable`).
 * - A small copy of "A new syntax" in the coherence catalog, on purpose:  util sits under the parser, so it can't reach
 *   its tokenizer, and this is the one format it needs.
 * - `linesBefore`:  how many lines of the file came before `csv`, so an error names the file's own line.
 * - throws `SyntaxError` for a quoted field that never closes, as in a file half saved
 */
export function parseCsv(csv: string, linesBefore = 0): string[][] {
  return csvLinesIn(csv, linesBefore)
    .lines.filter(isCsvRow)
    .map(({ cells }) => cells.map(({ value }) => value))
}

/** Does `line` hold a row?  One with nothing on it doesn't. */
export function isCsvRow({ cells }: CsvLine): boolean {
  return cells.length > 1 || !!cells[0]?.value
}

/**
 * The lines of a CSV file, keeping what `parseCsv()` throws away:  how each field was written, each line's end, the blank lines.
 * - What lets a save change one line and leave the rest alone (`CsvFile`).
 * - `linesBefore`:  as `parseCsv()`'s.
 * - throws `SyntaxError` for a quoted field that never closes, as in a file half saved
 */
export function csvLinesIn(csv: string, linesBefore = 0): CsvLines {
  const byteOrderMark = csv.startsWith(BYTE_ORDER_MARK) ? BYTE_ORDER_MARK : ""
  const lines: CsvLine[] = []
  let cells: CsvCell[] = []
  let at = byteOrderMark.length
  if (at >= csv.length) return { byteOrderMark, lines }
  for (;;) {
    const { value, end } = csv[at] === '"' ? quotedField(csv, at, linesBefore + lines.length + 1) : plainField(csv, at)
    cells.push({ value, raw: csv.slice(at, end) })
    if (csv[end] === ",") {
      at = end + 1
      continue
    }
    const ending = csv.startsWith("\r\n", end) ? "\r\n" : (csv[end] ?? "")
    lines.push({ cells, ending })
    cells = []
    at = end + ending.length
    if (at >= csv.length) return { byteOrderMark, lines }
  }
}

/**
 * A CSV file's rows as its text arrives, a piece at a time:  each batch the rows of the whole lines that came, as
 * `parseCsv()` reads them (epic `data` P61).
 * - A line is read only once it's whole:  a line end inside quotes, or a piece ending inside a line, waits for the rest.
 * - So the rows of a big file's first lines are there long before its last arrive.
 * - What's left when the text ends is read as the file's last line.
 * - throws `SyntaxError` for a quoted field that never closes, as `parseCsv()` does;  what `texts` throws
 */
export async function* csvRowsAsTheyArrive(texts: AsyncIterable<string>): AsyncGenerator<string[][], void> {
  let waiting = ""
  let linesBefore = 0
  for await (const text of texts) {
    waiting += text
    const end = wholeLinesEnd(waiting)
    if (!end) continue
    const { lines } = csvLinesIn(waiting.slice(0, end), linesBefore)
    waiting = waiting.slice(end)
    linesBefore += lines.length
    const rows = lines.filter(isCsvRow).map(({ cells }) => cells.map(({ value }) => value))
    if (rows.length) yield rows
  }
  const rows = parseCsv(waiting, linesBefore)
  if (rows.length) yield rows
}

/**
 * Where the whole lines at the start of `csv` end:  just after the last line end outside quotes, `0` for none.
 * - Read as `csvLinesIn()` reads:  a `"` opens quotes only at a field's start.
 * - A piece ending in a `\r`, or in a quote that may be half of a `""`, can't tell yet:  that line waits.
 */
function wholeLinesEnd(csv: string): number {
  const special = /[",\r\n]/g
  let end = 0
  let at = 0
  for (;;) {
    special.lastIndex = at
    const found = special.exec(csv)
    if (!found) return end
    const { index } = found
    const char = csv[index]
    if (char === '"') {
      // a quote inside a plain field is just a quote
      if (index > 0 && !FIELD_STARTS_AFTER.includes(csv[index - 1]!)) {
        at = index + 1
        continue
      }
      let from = index + 1
      for (;;) {
        const close = csv.indexOf('"', from)
        if (close < 0 || close + 1 >= csv.length) return end
        if (csv[close + 1] !== '"') {
          at = close + 1
          break
        }
        from = close + 2
      }
    } else if (char === ",") at = index + 1
    else if (char === "\n") end = at = index + 1
    else /* if (char === "\r") */ {
      if (index + 1 >= csv.length) return end
      end = at = csv[index + 1] === "\n" ? index + 2 : index + 1
    }
  }
}

/** What a field can start after:  a comma, a line end, or the byte order mark a file starts with. */
const FIELD_STARTS_AFTER = [",", "\r", "\n", BYTE_ORDER_MARK]

/** `value`, as a CSV file holds it:  in quotes if it needs them, or if `quoted`. */
export function csvCellFor(value: string, quoted = false): string {
  return quoted || NEEDS_QUOTES.test(value) ? `"${value.replaceAll('"', '""')}"` : value
}

/** The text of `line`, with no line end:  its fields as the file holds them. */
export function csvLineText({ cells }: CsvLine): string {
  return cells.map(({ raw }) => raw).join(",")
}

/** One field read from a CSV file. */
type CsvField = {
  /** Its text. */
  value: string
  /** Where the comma or line end after it is:  the file's length if it's the last. */
  end: number
}

/** The field with no quotes starting at `start`. */
function plainField(csv: string, start: number): CsvField {
  FIELD_END.lastIndex = start
  const end = FIELD_END.exec(csv)?.index ?? csv.length
  return { value: csv.slice(start, end), end }
}

/** The quoted field starting at `start`, on row `rowNumber`.  - throws `SyntaxError` if it never closes */
function quotedField(csv: string, start: number, rowNumber: number): CsvField {
  let value = ""
  let from = start + 1
  for (;;) {
    const close = csv.indexOf('"', from)
    if (close < 0)
      throw new SyntaxError(`parseCsv():  a quoted field on row ${rowNumber} never closes;  add its " at the end`)
    value += csv.slice(from, close)
    if (csv[close + 1] !== '"') {
      const rest = plainField(csv, close + 1)
      return { value: value + rest.value, end: rest.end }
    }
    value += '"'
    from = close + 2
  }
}
