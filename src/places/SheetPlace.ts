import { csvRowsAsTheyArrive } from "./csv"
import { FieldNames } from "./FieldNames"
import { DEFAULT_CEILING } from "./PlaceQuery"
import {
  PlaceError,
  type ListAnswer,
  type ListQuery,
  type Place,
  type PlaceCapabilities,
  type PlaceCeiling,
  type PlaceContext,
  type PlaceLines,
  type PlaceRow
} from "./places.types"
import { numberOrText, SheetTable } from "./SheetTable"
import { WebPlace, type WebPlaceProps } from "./WebPlace"
import { Workbook } from "./Workbook"

/** How many lines of a CSV file a page holds, when the reader doesn't say. */
const CSV_PAGE_LINES = 500

/** How long a CSV file's download waits for its next page to be asked for, before it's closed. */
const DOWNLOAD_KEPT_FOR = 30_000

/** How many CSV downloads one place keeps open for their next pages:  past it, the one waiting longest closes. */
const MOST_DOWNLOADS_OPEN = 4

/****************
 * ### `SheetPlace`
 * A CSV file at a web address as a place, read only:  the hardest case the interface has, with no id, no filter and no write (epic `data` P7).
 * Or an Excel workbook (epic `data` P38), by its address's ending (`.xlsx`), or by `format`.
 *
 * ```ts
 * new SheetPlace({ url: "/data/recipes.csv", collection: "recipes", idColumn: "id", numbers: ["servings"] })
 * ```
 *
 * - A CSV file holds one table, so one place is one collection;  any other name is `"not found"`, not an empty list.
 * - A workbook holds a table on each sheet, each a collection named by its tab (`Workbook`):  one tab alone answers any name.
 *   Its cells say which are numbers;  SheetJS, which reads it, loads only when one is first read.
 * - Each column is a field, by the program's name for it (`FieldNames`):  a line's, else by its words,
 *   so `Hair Color` reads as `hairColor`.  The id column keeps its own name.
 * - Every cell is text unless `numbers` says otherwise.
 * - It can't filter or sort, so the engine does (`PlaceQuery`), and it can't be written:  `write: "none"`.
 * - A CSV file's rows come a page at a time AS THE FILE ARRIVES (epic `data` P61):  so a huge file's first rows show
 *   long before its last are read.
 *   - Its pages are one download:  each next page carries on reading it where the last stopped (`CsvDownload`), so
 *     reading every page is one request (`pagesInOneRequest`).
 *   - A page is at most `CSV_PAGE_LINES` lines of the file, or the size asked;  a page's `nextPage` is how many of its rows' lines are read so far.
 *   - A page asked for out of turn (a list read again later, a download closed after `DOWNLOAD_KEPT_FOR`) reads the
 *     file again from the top, and skips to it.
 *   - The first page is always a new download:  so asking again finds an edit.
 *   - A workbook is read whole:  a zip file can't be read a piece at a time.
 * - Identity:  the author's `idColumn`, or rows share no identity, and every answer says so (`SheetTable`, `ListAnswer.notes`).
 * - Works from a browser with no key and no server of ours, if the file's server allows it:
 *   the same origin, or one that answers CORS, as a Google Sheet does when it's shared with "anyone with the link".
 *   - That sheet's address is `https://docs.google.com/spreadsheets/d/<id>/export?format=csv&gid=<tab>`.
 *   - A sheet needing a key, or to be written:  `GoogleSheetPlace`, in `spell/server/places`.
 *   - A CSV file to be written:  `CsvPlace`, there too, with a server in front.
 * - The ceiling holds while it READS:  the engine only counts rows a place has already handed it, by when a 2 GB file is
 *   already in the browser.  A CSV file's bytes are counted as they come, and its lines.
 * - Live is polling, through whoever asks again (`pollWhileVisible()`):  each read asks the server whether the browser's
 *   copy is still good (`no-cache`), so an edit shows on the next one.
 ****************/
export class SheetPlace extends WebPlace implements Place {
  /** The one collection it holds. */
  private readonly collection: string
  /** The column holding each row's id. */
  private readonly idColumn: string | undefined
  /** The columns that hold numbers. */
  private readonly numbers: readonly string[] | undefined
  /** What a program's lines call its columns. */
  private readonly collections: PlaceLines["collections"]
  /** How much it will load. */
  private readonly ceiling: PlaceCeiling
  /** What the file is. */
  readonly format: SheetFormat
  /** A CSV file's downloads waiting for their next pages, by the line each one is at. */
  private readonly downloads = new Map<number, CsvDownload>()

  constructor({ collection, idColumn, numbers, collections, ceiling, format, ...web }: SheetPlaceProps) {
    super({ changeIdHeader: false, ...web })
    this.format = format ?? (Workbook.isWorkbookAddress(web.url) ? "excel" : "csv")
    this.collection = collection
    this.idColumn = idColumn
    this.numbers = numbers
    this.collections = collections
    this.ceiling = { ...DEFAULT_CEILING, ...ceiling }
  }

  /** What it can do:  be read by asking again;  a CSV file a page at a time, as it arrives, a workbook whole. */
  describe(): PlaceCapabilities {
    const isCsv = this.format === "csv"
    return {
      kind: "sheet",
      ...(this.idColumn !== undefined && { idOf: this.idColumn }),
      filter: "none",
      sort: "none",
      select: "none",
      page: isCsv ? "offset" : "none",
      ...(isCsv && { pagesInOneRequest: true }),
      write: "none",
      atomic: false,
      live: "poll",
      abort: "hard",
      ceiling: this.ceiling
    }
  }

  /**
   * A page of the file's rows:  a CSV file's as it arrives, a workbook's whole.
   * - throws `PlaceError`:  `"not found"` for another collection, a file that isn't there or an id column it hasn't got;
   *   `"over the ceiling"` for too much of it;  `SyntaxError` for a file half saved;  `TypeError` for a page that isn't
   *   a line of it;  anything else for no answer
   */
  async list(collection: string, query: ListQuery, context: PlaceContext): Promise<ListAnswer> {
    if (this.format === "excel") return this.listSheet(collection, context)
    if (collection !== this.collection) {
      throw new PlaceError(`SheetPlace.list():  this file holds "${this.collection}", not "${collection}"`, {
        cause: { kind: "not found" }
      })
    }
    context.signal?.throwIfAborted()
    const { at: asked, size = CSV_PAGE_LINES } = query.page ?? {}
    const at = asked === undefined ? 0 : Number(asked)
    if (!Number.isInteger(at) || at < 0) {
      throw new TypeError(`SheetPlace.list():  page "${asked}" isn't a line of the file;  use its \`nextPage\``)
    }
    // the file's own lines, the column names first
    const line = asked === undefined ? 0 : at + 1
    const download = (asked !== undefined && this.takeDownload(line)) || this.download()
    const stop = () => download.close()
    context.signal?.addEventListener("abort", stop, { once: true })
    try {
      // a page asked for out of turn:  read again from the top, and skip to it
      await download.skipTo(line)
      const { rows, notes } = await download.page(size)
      context.signal?.throwIfAborted()
      if (!download.isDone) this.keepDownload(download)
      return {
        rows: rows.map((row) => this.withNumbers(download.names!.fromServer(row))),
        ...(!download.isDone && { nextPage: String(download.at - 1) }),
        ...(notes.length && { notes }),
        handled: {}
      }
    } catch (error) {
      download.close()
      throw error
    } finally {
      context.signal?.removeEventListener("abort", stop)
    }
  }

  /** A new download of the CSV file, reading nothing until its first page is asked for. */
  private download(): CsvDownload {
    const { collection, idColumn, numbers, ceiling } = this
    const fields = this.collections?.[collection]?.fields
    return new CsvDownload({
      ceiling,
      response: (signal) => this.answerTo({ url: this.url, urlData: {}, cache: "no-cache" }, { signal }),
      table: (header) => {
        const table = new SheetTable({ name: collection, cells: [header], idColumn, numbers })
        return { table, names: FieldNames.ofColumns(table.columns, fields, [idColumn]) }
      },
      overCeiling: (limit) => this.overCeiling(limit)
    })
  }

  /** The download waiting at line `at`, taken off the list:  `undefined` if none is. */
  private takeDownload(at: number): CsvDownload | undefined {
    const download = this.downloads.get(at)
    if (!download) return undefined
    this.downloads.delete(at)
    download.stopTimer()
    return download
  }

  /** SIDE EFFECT:  `download` waits for its next page, `DOWNLOAD_KEPT_FOR` at most;  the one waiting longest closes past `MOST_DOWNLOADS_OPEN`. */
  private keepDownload(download: CsvDownload): void {
    const { at } = download
    this.downloads.get(at)?.close()
    this.downloads.set(at, download)
    download.startTimer(() => {
      if (this.downloads.get(at) === download) this.downloads.delete(at)
      download.close()
    })
    for (const [line, waiting] of this.downloads) {
      if (this.downloads.size <= MOST_DOWNLOADS_OPEN) break
      this.downloads.delete(line)
      waiting.close()
    }
  }

  /**
   * The rows of the sheet that holds `collection`, in a workbook.
   * - throws as `list()`;  what SheetJS throws for a file that isn't a workbook
   */
  private async listSheet(collection: string, context: PlaceContext): Promise<ListAnswer> {
    const response = await this.answerTo({ url: this.url, urlData: {}, cache: "no-cache" }, context)
    const bytes = await this.bytesUnderCeiling(response)
    const { idColumn, numbers } = this
    return this.answerFrom(
      collection,
      new Workbook(bytes, await Workbook.sheetJs(), { idColumn, numbers }).rowsOf(collection)
    )
  }

  /**
   * The answer `table` makes:  each column by the program's name for it.
   * - throws `PlaceError` `"over the ceiling"`
   */
  private answerFrom(collection: string, { rows, columns, notes }: SheetRows): ListAnswer {
    if (rows.length > this.ceiling.rows) this.overCeiling(`${this.ceiling.rows} rows`)
    const fields = this.collections?.[collection]?.fields
    const names = FieldNames.ofColumns(columns, fields, [this.idColumn])
    return {
      rows: rows.map((row) => this.withNumbers(names.fromServer(row))),
      ...(notes.length && { notes }),
      handled: {}
    }
  }

  /** `row`, with the number fields its name for them read as numbers:  `numbers` says them as the program does. */
  private withNumbers(row: PlaceRow): PlaceRow {
    for (const field of this.numbers ?? []) if (field in row) row[field] = numberOrText(row[field])
    return row
  }

  /** The file's bytes, stopping as soon as it's more than the ceiling's.  - throws `PlaceError` once it is */
  private async bytesUnderCeiling(response: Response): Promise<Uint8Array> {
    const { bytes } = this.ceiling
    if (Number(response.headers.get("Content-Length")) > bytes) this.overCeiling(`${bytes} bytes`)
    if (!response.body) return new Uint8Array(await response.arrayBuffer())
    const reader = response.body.getReader()
    const chunks: Uint8Array[] = []
    let read = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      read += value.length
      if (read > bytes) {
        void reader.cancel().catch(() => {})
        this.overCeiling(`${bytes} bytes`)
      }
      chunks.push(value)
    }
    const all = new Uint8Array(read)
    let at = 0
    for (const chunk of chunks) {
      all.set(chunk, at)
      at += chunk.length
    }
    return all
  }

  /** - throws `PlaceError` `"over the ceiling"` */
  private overCeiling(limit: string): never {
    throw new PlaceError(
      `SheetPlace:  "${this.collection}" is more than ${limit};  raise its \`ceiling\`, or split the file`,
      {
        cause: { kind: "over the ceiling" }
      }
    )
  }
}

/** What a sheet's rows are read from. */
type SheetRows = Pick<SheetTable, "rows" | "columns" | "notes">

/****************
 * ### `CsvDownload`
 * One download of a CSV file, read a page at a time as it arrives (epic `data` P61).
 * - Nothing is asked until its first page is;  each page after carries on where the last stopped.
 * - Holds only what's arrived and not been handed out yet:  never the whole file.
 * - Its bytes and lines are counted against the place's ceiling as they come.
 * - `close()` stops the download:  a page left, or nobody's asked for the next for a while.
 ****************/
class CsvDownload {
  /** How many lines of the file it's read past, the column names' too:  a blank line isn't one. */
  at = 0
  /** Has the whole file been read and handed out? */
  isDone = false
  /** The program's names for its columns, once it's read them. */
  names: FieldNames | undefined
  /** Its rows, by column, once it's read the column names. */
  private table: SheetTable | undefined
  /** The file's rows as they arrive, in batches. */
  private batches: AsyncGenerator<string[][], void> | undefined
  /** Rows of cells arrived and not handed out yet. */
  private waiting: string[][] = []
  /** Stops the request. */
  private readonly controller = new AbortController()
  /** Closes it, when nobody asks for its next page in time. */
  private timer: ReturnType<typeof setTimeout> | undefined

  constructor(private readonly props: CsvDownloadProps) {}

  /**
   * The rows of the next `size` lines of the file, and what's wrong with them:  fewer at its end.
   * - The first page's notes say what's wrong with the column names too.
   * - throws what the request threw;  `PlaceError` over the ceiling;  `SyntaxError` for a file half saved
   */
  async page(size: number): Promise<{ rows: PlaceRow[]; notes: string[] }> {
    const isFirst = this.at === 0
    const cells = await this.take(size + (isFirst ? 1 : 0))
    if (isFirst && cells.length) {
      const { table, names } = this.props.table(cells.shift()!)
      this.table = table
      this.names = names
    }
    this.names ??= FieldNames.ofColumns([], undefined, [])
    if (!this.table) return { rows: [], notes: [] }
    const { rows, notes } = this.table.moreRows(cells)
    return { rows, notes: isFirst ? [...this.table.notes, ...notes] : notes }
  }

  /** Read on to line `at`, handing out nothing:  a page asked for out of turn.  - throws as `page()` */
  async skipTo(at: number): Promise<void> {
    if (at > this.at) await this.page(at - this.at - (this.at === 0 ? 1 : 0))
  }

  /** The next `lines` lines' cells, a blank line being none:  fewer at the file's end.  - throws as `page()` */
  private async take(lines: number): Promise<string[][]> {
    this.batches ??= csvRowsAsTheyArrive(this.texts())
    const cells: string[][] = []
    while (cells.length < lines) {
      if (!this.waiting.length) {
        const { done, value } = await this.batches.next()
        if (done) break
        this.waiting = value
      }
      const taken = this.waiting.splice(0, lines - cells.length)
      for (const row of taken) cells.push(row)
    }
    this.at += cells.length
    const { rows } = this.props.ceiling
    if (this.at - 1 > rows) this.props.overCeiling(`${rows} rows`)
    if (!this.waiting.length) await this.findIfDone()
    return cells
  }

  /** SIDE EFFECT:  `isDone` once the file has nothing more, so the last page says it's the last. */
  private async findIfDone(): Promise<void> {
    const { done, value } = await this.batches!.next()
    if (done) this.isDone = true
    else this.waiting = value
  }

  /** The file's text as it arrives.  - throws `PlaceError` once it's more bytes than the ceiling's */
  private async *texts(): AsyncGenerator<string, void> {
    const { bytes } = this.props.ceiling
    const response = await this.props.response(this.controller.signal)
    if (Number(response.headers.get("Content-Length")) > bytes) this.props.overCeiling(`${bytes} bytes`)
    const decoder = new TextDecoder()
    if (!response.body) {
      yield decoder.decode(await response.arrayBuffer())
      return
    }
    const reader = response.body.getReader()
    let read = 0
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        read += value.length
        if (read > bytes) this.props.overCeiling(`${bytes} bytes`)
        yield decoder.decode(value, { stream: true })
      }
      yield decoder.decode()
    } finally {
      void reader.cancel().catch(() => {})
    }
  }

  /** SIDE EFFECT:  `close()` runs after `DOWNLOAD_KEPT_FOR`, unless its next page is asked for first. */
  startTimer(close: () => void): void {
    this.stopTimer()
    this.timer = setTimeout(close, DOWNLOAD_KEPT_FOR)
    // in node, a download waiting keeps nothing running
    ;(this.timer as { unref?: () => void }).unref?.()
  }

  /** Its next page is here:  no closing. */
  stopTimer(): void {
    clearTimeout(this.timer)
    this.timer = undefined
  }

  /** Stop the download.  - NEVER throws */
  close(): void {
    this.stopTimer()
    this.controller.abort(new DOMException("Nobody reads this file now", "AbortError"))
    void this.batches?.return().catch(() => {})
  }
}

/** What a `CsvDownload` is handed. */
type CsvDownloadProps = {
  /** How much it may read. */
  ceiling: PlaceCeiling
  /** Asks for the file.  - throws as `WebPlace.answerTo()` */
  response: (signal: AbortSignal) => Promise<Response>
  /** Its rows, and the program's names for its columns, from the file's column names. */
  table: (header: string[]) => { table: SheetTable; names: FieldNames }
  /** - throws `PlaceError` `"over the ceiling"`, saying `limit` */
  overCeiling: (limit: string) => never
}

/** What a sheet's file is:  CSV text, or an Excel workbook (`.xlsx`). */
export type SheetFormat = "csv" | "excel"

/** Constructor props of a `SheetPlace`. */
export type SheetPlaceProps = WebPlaceProps & {
  /** The name it's read by. */
  collection: string
  /** The column holding each row's id.  Left out:  rows share no identity, and it says so. */
  idColumn?: string
  /** The fields that hold numbers, by column or the program's name, so they filter and sort as numbers:  a CSV file's cells are all text. */
  numbers?: readonly string[]
  /** Each collection's fields' columns, where a program's line names one:  `{ recipes: { fields: { title: "Dish Name" } } }`. */
  collections?: PlaceLines["collections"]
  /** How much it will load, over `DEFAULT_CEILING`. */
  ceiling?: Partial<PlaceCeiling>
  /** What the file is.  Left out:  an Excel workbook if its address ends `.xlsx`, else CSV. */
  format?: SheetFormat
}
