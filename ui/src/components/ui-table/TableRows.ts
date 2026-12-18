import { E, UI } from "spell/ui/core"
import { tableItemPlaces, type CellPlace, type ItemRow } from "spell/util/tableItemPlaces"

/****************
 * ### `TableRows`
 * How a table made of `<ui-row>`s and `<ui-cell>`s is read (epic `ui-gaps` P7):  its shape for `TableSort`'s walk
 * (`TableShape`:  the class itself is it), and the rows-mode grid's own questions (its rows, its column count).
 * - Plain DOM, no state.
 * - Rows are the table's own children;  cells, each row's.
 *   Tags by their CANONICAL name (`UI.vocabulary.canonicalTagFor()`), so a translated page's `<es-fila>` counts.
 * - A row is a header row with `header`, a footer row with `footer`;  every other row is the body.
 * - Every cell of a header row is a header;  columns count each cell's `columns`, as a native table's count `colspan`s.
 * - An ITEM:  a row of rows, an item of a list drawn with several rows sharing the columns.  It's one body row to the
 *   table (sorted, striped, lit as one);  its first row's cells are its cells;  each cell is placed in it by
 *   `tableItemPlaces()`, covering `columns` and `rows` of its item's rows, never the next item's.
 * - STATIC and instance-free on purpose:  it holds no state, as `TableSort` doesn't.
 ****************/
export class TableRows {
  /** The rows of `table`, a `<ui-table>` DOM element, in order. */
  static rows(table: Element): Element[] {
    return [...table.children].filter((child) => TableRows.is(child, ROW))
  }

  /** The cells of `row`, in order;  an item's, its first row's. */
  static cells(row: Element): Element[] {
    const first = TableRows.itemRows(row)[0]
    return [...(first ?? row).children].filter((child) => TableRows.is(child, CELL))
  }

  /** The rows of `item`, a row of rows, in order;  none for a row of cells. */
  static itemRows(item: Element): Element[] {
    return [...item.children].filter((child) => TableRows.is(child, ROW))
  }

  /**
   * Where each cell of `item`, a row of rows in `table`, goes in its grid (`tableItemPlaces()`):  under the columns its
   * head names (`data-key`), the table `count` columns wide;  a place for each cell, row by row, as drawn.
   * - A place `cut`:  past the last column, not drawn;  a row too wide for columns made as the page runs.
   */
  static itemPlaces(table: Element, item: Element, count: number): Map<Element, CellPlace> {
    const head = TableRows.headerRows(table).at(-1)
    const heads = head
      ? TableRows.cells(head).map((cell) => ({
          name: cell.getAttribute(COLUMN_KEY) ?? undefined,
          columns: TableRows.span(cell)
        }))
      : undefined
    const rows = TableRows.itemRows(item)
    const cells = rows.map((row) => [...row.children].filter((child) => TableRows.is(child, CELL)))
    const written: ItemRow[] = rows.map((row, at) => ({
      cells: cells[at]!.map((cell) => ({
        name: at > 0 ? (cell.getAttribute(COLUMN_NAME) ?? undefined) : undefined,
        columns: TableRows.span(cell),
        rows: TableRows.rowSpan(cell)
      })),
      written: TableRows.writtenPlace(row)
    }))
    const placed = tableItemPlaces(written, { heads, count }).places
    return new Map(cells.flatMap((row, at) => row.map((cell, index) => [cell, placed[at]![index]!] as const)))
  }

  /** The item `cell` is in, a row of rows of `table`:  `undefined` for a cell of a row of its own. */
  static itemOf(table: Element, cell: Element): Element | undefined {
    const item = cell.parentElement?.parentElement
    return item?.parentElement === table && TableRows.is(item, ROW) ? item : undefined
  }

  /** Is `row` a header row? */
  static isHeaderRow(row: Element): boolean {
    return TableRows.isOn(row, HEADER)
  }

  /** Is `row` a footer row? */
  static isFooterRow(row: Element): boolean {
    return TableRows.isOn(row, FOOTER)
  }

  /** Columns `cell` covers:  its `columns`, a whole number, at least 1. */
  static span(cell: Element): number {
    return TableRows.spanOf(TableRows.value(cell, COLUMNS))
  }

  /** Its item's rows `cell` covers, its own and those under it:  its `rows`, a whole number, at least 1. */
  static rowSpan(cell: Element): number {
    return TableRows.spanOf(TableRows.value(cell, ROWS))
  }

  /** `row`'s place among its item's rows as written (`data-row`), when a row above may not be drawn. */
  private static writtenPlace(row: Element): number | undefined {
    const place = Math.floor(Number(row.getAttribute(WRITTEN_ROW)))
    return Number.isFinite(place) && place > 0 ? place : undefined
  }

  /** Columns of `table`:  the widest row's spans added up;  at least 1. */
  static columnCount(table: Element): number {
    let widest = 1
    for (const row of TableRows.rows(table)) {
      const width = TableRows.cells(row).reduce((sum, cell) => sum + TableRows.span(cell), 0)
      widest = Math.max(widest, width)
    }
    return widest
  }

  /**
   * The rows-mode grid's columns, as `grid-template-columns`:  in a `fixed` table, never wider than its box;  any
   * column `resized` (`resizable-columns`) the width it was dragged to.
   * - `fixed`:  each column is its cell's `width`, or an equal share of what's left (`1fr`), never narrower than its
   *   cell's `min-width`:  `14em minmax(8em, 1fr) minmax(0, 1fr)`.
   * - `resized(cell)`, a header's width in px it was resized to, if it was:  that width, its own (`240px`);  in a
   *   `fixed` table, a column with no `width` of its own still shares what's left, never narrower than it
   *   (`minmax(240px, 1fr)`), so the table still fills its box.  Every other column keeps its own:  a column that
   *   shares what's left gives up room as another grows, and past the least it narrows to, the table scrolls sideways.
   * - Read from its header row (a list's head, which carries its cells' widths), else its first row;  a cell that
   *   covers several columns gives each an equal share, and is never resized.
   * - `undefined` when the plain grid's columns stand:  no rows, or a table neither `fixed` nor resized.
   */
  static columnTracks(
    table: Element,
    fixed: boolean,
    resized?: (cell: Element) => number | undefined
  ): string | undefined {
    const rows = TableRows.rows(table)
    const row = rows.find((each) => TableRows.isHeaderRow(each)) ?? rows[0]
    if (!row) return undefined
    const tracks: string[] = []
    let anyResized = false
    for (const cell of TableRows.cells(row)) {
      const span = TableRows.span(cell)
      const width = TableRows.length(cell, WIDTH)
      const dragged = span === 1 ? resized?.(cell) : undefined
      if (dragged !== undefined) {
        anyResized = true
        tracks.push(fixed && !width ? `minmax(${dragged}px, 1fr)` : `${dragged}px`)
      } else if (!fixed) for (let column = 0; column < span; column++) tracks.push(AUTO)
      else if (width && span === 1) tracks.push(width)
      else {
        const least = TableRows.length(cell, MIN_WIDTH) ?? "0"
        for (let column = 0; column < span; column++) tracks.push(`minmax(${least}, 1fr)`)
      }
    }
    if (!fixed && !anyResized) return undefined
    for (let column = tracks.length; column < TableRows.columnCount(table); column++) tracks.push(fixed ? SHARE : AUTO)
    return tracks.join(" ")
  }

  /** Does header `cell` share what's left in a `fixed` table:  no `width` of its own? */
  static isFlexible(cell: Element): boolean {
    return !TableRows.length(cell, WIDTH)
  }

  /** What `cell`'s own widths say, its `width` and `min-width` together:  a resize stands while they don't change. */
  static writtenWidths(cell: Element): string {
    return `${TableRows.length(cell, WIDTH) ?? ""} ${TableRows.length(cell, MIN_WIDTH) ?? ""}`
  }

  ////////////////
  // ## Its shape, for `TableSort`
  ////////////////

  /** The header rows of `table`, top first. */
  static headerRows(table: Element): Element[] {
    return TableRows.rows(table).filter((row) => TableRows.isHeaderRow(row))
  }

  /** The body rows, one group:  every row but the header and footer rows. */
  static bodies(table: Element): Element[][] {
    return [TableRows.rows(table).filter((row) => !TableRows.isHeaderRow(row) && !TableRows.isFooterRow(row))]
  }

  /** Every cell of a header row is a header. */
  static isHeader(_cell: Element): boolean {
    return true
  }

  /** Put the body rows back, sorted:  before the first footer row, header rows staying first. */
  static place(table: Element, sorted: Element[]) {
    const footer = TableRows.rows(table).find((row) => TableRows.isFooterRow(row))
    for (const row of sorted) table.insertBefore(row, footer ?? null)
  }

  /**
   * A span from what a `columns`, `rows` or `colspan` attribute says (`"2"`, `2`):  a whole number, at least 1.
   * - Static:  a native table's `colspan` (`TableSort`) and `<ui-cell>`'s own read through it too.
   */
  static spanOf(value: unknown): number {
    const span = Math.floor(Number(value))
    return Number.isFinite(span) && span > 1 ? span : 1
  }

  /**
   * The sort a header cell asks for, its `sort`:  a sort name or a field, `completion`;  `undefined` with none.
   * - A native `<th sort="...">` reads the same, by its attribute.
   */
  static sortOf(cell: Element): string | undefined {
    const value = TableRows.value(cell, SORT)
    return typeof value === "string" && value.trim() ? value.trim() : undefined
  }

  /**
   * The property a header cell's box looks in, its `search`:  `title`;  `undefined` with none (epic `data-explorer`
   * P3).
   */
  static searchOf(cell: Element): string | undefined {
    const value = TableRows.value(cell, SEARCH)
    return typeof value === "string" && value.trim() ? value.trim() : undefined
  }

  ////////////////
  // ## Reading the elements
  ////////////////

  /**
   * Is `element` the canonical `tag` (or its translation on this page)?
   * - Before the runtime loads, the canonical tag only:  the translations are its.
   */
  private static is(element: Element, tag: string): boolean {
    const name = element.localName
    if (name === tag) return true
    return "vocabulary" in UI && UI.vocabulary.canonicalTagFor(name) === tag
  }

  /**
   * A row's or cell's attribute value, by its canonical name;  before its family loads, the attribute's text.
   * - NEVER throws:  a pending element has no definition yet (`valueNamed()` throws then).
   */
  private static value(element: Element, name: string): unknown {
    try {
      const value = (element as Element & { valueNamed?: (name: string) => unknown }).valueNamed?.(name)
      if (value !== undefined) return value
    } catch {
      // pending:  its text, below
    }
    return element.getAttribute(name) ?? undefined
  }

  /** A length attribute of `element` (the shared `width`, `min-width`):  its CSS length as written, or `undefined`. */
  private static length(element: Element, name: string): string | undefined {
    const value = TableRows.value(element, name)
    return typeof value === "string" && value.trim() ? value.trim() : undefined
  }

  /** Is boolean attribute `name` of `element` on:  its value, or its text before the element upgrades (`""`, `"true"`)? */
  private static isOn(element: Element, name: string): boolean {
    const value = TableRows.value(element, name)
    return E.Converters.boolean(typeof value === "boolean" || typeof value === "string" ? value : undefined, name)
  }
}

/** The row tag. */
const ROW = "ui-row"

/** The cell tag. */
const CELL = "ui-cell"

/** A row's `header`. */
const HEADER = "header"

/** A row's `footer`. */
const FOOTER = "footer"

/** A cell's `columns`:  how many it covers. */
const COLUMNS = "columns"

/** A cell's `rows`:  how many of its item's rows it covers. */
const ROWS = "rows"

/** An item's later row's place among its rows as written (a Spell list's table writes it). */
const WRITTEN_ROW = "data-row"

/** A later row's cell's column, by name (a Spell list's table writes it, `<cell "Owner">`). */
const COLUMN_NAME = "data-column"

/** A header cell's column name (a Spell list's table writes it). */
const COLUMN_KEY = "data-key"

/** A cell's shared `width` and `min-width`. */
const WIDTH = "width"
const MIN_WIDTH = "min-width"

/** A column's equal share of what's left, in a `fixed` table. */
const SHARE = "minmax(0, 1fr)"

/** A column as wide as its cells, in a table that isn't `fixed`. */
const AUTO = "auto"

/** A header cell's `sort`:  what its column asks to be sorted by. */
const SORT = "sort"

/** A header cell's `search`:  the property the box under its heading looks in. */
const SEARCH = "search"
