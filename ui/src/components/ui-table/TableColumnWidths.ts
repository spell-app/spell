import { TableRows } from "./TableRows"
import { TableSort } from "./TableSort"

/****************
 * ### `TableColumnWidths`
 * What a `<ui-table resizable-columns>` measures of a rows-and-cells table's column as its head's handle moves it:
 * its cells, the least it narrows to (its head's words) and the width that fits them all.
 * - Plain DOM, no state:  static, as `TableRows` and `TableSort` are.
 * - A cell's content is measured as wide as it would be on one line, uncut (`max-content`):  every cell of the column
 *   set so at once, read, and put back, in one layout, before anything is painted.
 ****************/
export class TableColumnWidths {
  /**
   * The cells of `table` (a `<ui-table>` DOM element in rows mode) in `column`, every row's that covers it alone:  a
   * cell covering several columns is left out, as its width isn't its column's.
   */
  static cellsIn(table: Element, column: number): Element[] {
    const cells: Element[] = []
    for (const row of TableRows.rows(table)) {
      const cell = TableSort.cellAt(table, row, column)
      if (cell && TableRows.span(cell) === 1) cells.push(cell)
    }
    return cells
  }

  /** The least `head`, a column's header cell, narrows to:  its words on one line, and its padding, in whole px. */
  static leastOf(head: Element): number {
    return TableColumnWidths.widest([head])
  }

  /**
   * The width that fits every cell of `head`'s column of `table` (the rows drawn), its head's words too, in whole px:
   * what a double-click on its handle sets.
   */
  static fitOf(table: Element, head: Element): number {
    return TableColumnWidths.widest(TableColumnWidths.cellsIn(table, TableSort.column(table, head)))
  }

  /** `cell`'s width as drawn, in whole px. */
  static widthOf(cell: Element): number {
    return Math.round(cell.getBoundingClientRect().width)
  }

  /**
   * The widest of `cells`' contents, each on one line and uncut, with its padding:  in whole px, rounded up so nothing
   * is cut by a fraction.
   * - SIDE EFFECT, undone at once:  each cell's `inline-size` set to `max-content` while they're read.
   */
  private static widest(cells: readonly Element[]): number {
    const styled = cells.filter((cell): cell is HTMLElement => "style" in cell)
    const before = styled.map((cell) => ({
      value: cell.style.getPropertyValue(SIZE),
      priority: cell.style.getPropertyPriority(SIZE)
    }))
    for (const cell of styled) cell.style.setProperty(SIZE, MAX_CONTENT, "important")
    const widths = styled.map((cell) => cell.getBoundingClientRect().width)
    styled.forEach((cell, at) => {
      const { value, priority } = before[at]!
      if (value) cell.style.setProperty(SIZE, value, priority)
      else cell.style.removeProperty(SIZE)
    })
    return Math.ceil(Math.max(0, ...widths))
  }
}

/** The property set while a cell is measured. */
const SIZE = "inline-size"

/** A box as wide as its content on one line. */
const MAX_CONTENT = "max-content"
