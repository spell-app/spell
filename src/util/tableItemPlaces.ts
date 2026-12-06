/**
 * Where each cell of a table's item goes, when the item has several rows sharing the table's columns:  the ONE layout
 * of an item's rows, which Spell UI's table draws by (`TableRows`) and the parser checks a page by (`PageTwin`).
 * - An item's first row names the columns;  each later row's cells go under them:  a named cell under its column,
 *   the rest filling the free columns left to right, skipping any a cell above covers.
 * - A cell covers `columns` columns and `rows` of its item's rows, its own and those under it:  never into the next
 *   item, whose rows are its own.
 * - Standalone:  no imports, no DOM;  taken by file, in no barrel (`spell/util/tableItemPlaces`).
 */

/** A cell, as written in one of an item's rows. */
export type ItemCell = {
  /** the column it goes under, by name, in a later row:  `undefined` fills the next free one */
  name?: string
  /** the columns it covers:  at least 1 */
  columns: number
  /** the item's rows it covers, its own and those under it:  at least 1 */
  rows: number
}

/** One of an item's rows. */
export type ItemRow = {
  /** its cells, in order */
  cells: readonly ItemCell[]
  /**
   * Its place among the rows written, the first 1:  a row that isn't drawn (an `<if>` that doesn't hold) leaves a
   * gap, still counted by a cell above that covers it.  The rows of an `<if>`'s branches share theirs, only one
   * drawn.  Default:  the one after the row before.
   */
  written?: number
}

/** A table's column, as its head names it. */
export type ItemColumn = {
  /** its name, which a later row's cell goes under */
  name?: string
  /** the columns its heading covers:  at least 1 */
  columns: number
}

/** Where one cell goes, in the grid of its item. */
export type CellPlace = {
  /** the row it starts in, among the rows drawn:  1 first */
  row: number
  /** the column it starts in:  1 first */
  column: number
  /** the columns it covers, cut at the table's last */
  columns: number
  /** the rows it covers, among those drawn */
  rows: number
  /** past the table's last column:  not drawn */
  cut?: true
}

/** What's wrong with how an item's rows are written:  the parser says so, on the line it's about. */
export type ItemProblem =
  /** a later row's cell names a column the table doesn't have */
  | { kind: "no-column"; row: number; cell: number; name: string; names: readonly string[] }
  /** a later row's named cell goes under a column a cell above covers, with `rows` */
  | { kind: "covered"; row: number; cell: number; name: string; rows: number }
  /** a later row's cells, with the columns covered from above, add up to `columns`, more than the table's `of` */
  | { kind: "too-wide"; row: number; columns: number; of: number }
  /** a cell covers `rows` rows, and its item has only `left` from there down */
  | { kind: "too-tall"; row: number; cell: number; rows: number; left: number }

/** Where an item's cells go:  a place for each cell, row by row, as written;  and what's wrong. */
export type ItemPlaces = { places: CellPlace[][]; problems: ItemProblem[] }

/**
 * Where the cells of an item's `rows` go, under `heads`, the table's columns as its head names them.
 * - `heads` `undefined`:  the first row's cells name the columns.
 * - `count`:  how many columns the table has, when its heads don't say:  as the page draws it.
 * - `open`:  its columns can't be counted from what's written (an inner `<for>` makes some, as the page runs):  nothing
 *   is cut, and no width is checked.
 * - `rows` are the rows DRAWN, each with its place among those written (`ItemRow.written`):  a cell covers the
 *   written rows under it, so a row that isn't drawn shortens it, and the rows after are placed as written.
 * - A cell that can't go where it's written (a name the table doesn't have, a column covered from above) fills the
 *   next free column instead, and the problem says so;  a row too wide is cut at the last column.
 */
export function tableItemPlaces(
  rows: readonly ItemRow[],
  { heads, count, open = false }: { heads?: readonly ItemColumn[]; count?: number; open?: boolean } = {}
): ItemPlaces {
  const columns = heads ?? rows[0]?.cells ?? []
  const width = open ? undefined : (count ?? sumOf(columns))
  const starts = columnStarts(columns)
  const names = [...starts.keys()]
  const problems: ItemProblem[] = []
  const written = writtenPlaces(rows)
  // the last row written:  the branches of one `<if>` share a place, so not always the last given
  const last = Math.max(0, ...written)
  // the columns a cell above covers, by written row:  each with the cell's `rows`, for the message
  const covered = new Map<number, Map<number, number>>()
  const places = rows.map((row, at) => {
    const place = written[at]!
    // the columns taken in this row:  those covered from above, then its named cells'
    const taken = new Map(covered.get(place))
    const placed: (CellPlace | undefined)[] = row.cells.map(() => undefined)
    // a later row's named cells first:  under their columns, wherever they're written
    if (at > 0)
      row.cells.forEach((cell, index) => {
        if (cell.name === undefined) return
        const start = starts.get(cell.name)
        if (start === undefined)
          return void problems.push({ kind: "no-column", row: at, cell: index, name: cell.name, names })
        const above = taken.get(start)
        if (above !== undefined)
          return void problems.push({ kind: "covered", row: at, cell: index, name: cell.name, rows: above })
        placed[index] = { row: at + 1, column: start, columns: cell.columns, rows: 1 }
        for (let column = start; column < start + cell.columns; column++) taken.set(column, 0)
      })
    // the rest, left to right in the columns left free
    let cursor = 1
    row.cells.forEach((cell, index) => {
      if (placed[index]) return
      while (taken.has(cursor)) cursor++
      placed[index] = { row: at + 1, column: cursor, columns: cell.columns, rows: 1 }
      cursor += cell.columns
    })
    const wide = row.cells.reduce((sum, cell) => sum + cell.columns, 0) + coveredFromAbove(covered.get(place))
    if (at > 0 && width !== undefined && wide > width)
      problems.push({ kind: "too-wide", row: at, columns: wide, of: width })
    // what each cell covers below it:  the written rows under it, those drawn counted
    row.cells.forEach((cell, index) => {
      const cellPlace = placed[index]!
      const reach = place + Math.max(1, cell.rows) - 1
      if (reach > last)
        problems.push({ kind: "too-tall", row: at, cell: index, rows: cell.rows, left: last - place + 1 })
      cellPlace.rows = written.filter((each) => each >= place && each <= reach).length
      for (let below = place + 1; below <= reach; below++) {
        const under = covered.get(below) ?? new Map<number, number>()
        for (let column = cellPlace.column; column < cellPlace.column + cell.columns; column++)
          under.set(column, cell.rows)
        covered.set(below, under)
      }
      if (width === undefined) return
      if (cellPlace.column > width) cellPlace.cut = true
      else cellPlace.columns = Math.min(cellPlace.columns, width - cellPlace.column + 1)
    })
    return placed as CellPlace[]
  })
  return { places, problems }
}

/** How many columns `cells` cover. */
function sumOf(cells: readonly ItemColumn[]): number {
  return cells.reduce((sum, cell) => sum + Math.max(1, cell.columns), 0)
}

/** Where each named column starts, 1 first:  the first of a name, if two share it. */
function columnStarts(columns: readonly ItemColumn[]): Map<string, number> {
  const starts = new Map<string, number>()
  let start = 1
  for (const column of columns) {
    if (column.name !== undefined && !starts.has(column.name)) starts.set(column.name, start)
    start += Math.max(1, column.columns)
  }
  return starts
}

/** Each row's place among the rows written:  its own, else the one after the row before's. */
function writtenPlaces(rows: readonly ItemRow[]): number[] {
  const places: number[] = []
  for (const row of rows) places.push(row.written ?? (places.at(-1) ?? 0) + 1)
  return places
}

/** How many columns a row's cells above cover in it. */
function coveredFromAbove(covered: Map<number, number> | undefined): number {
  return covered?.size ?? 0
}
