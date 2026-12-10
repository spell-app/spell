import type { JSX } from "@solidjs/web"

import { E } from "spell/ui/core"
import { cellVocabulary } from "./UICell.en"
import { TableRows } from "./TableRows"
import type { CellPlace } from "spell/util/tableItemPlaces"

/****************
 * ### `UICell`
 * The component behind `<ui-cell>`:  one cell of a `<ui-row>` in a `<ui-table>` (epic `ui-gaps` P7).
 *
 * - The shadow root is a bare slot:  the DOM element IS the cell box, an item of its row's grid.
 * - Its look is the table's PAGE sheet's (`UITable.css`, "Rows and cells"), from the table's class words.
 * - ARIA, from where it sits:
 *   - `columnheader`:  a `header` cell in a `header` row
 *   - `rowheader`:  a `header` cell in a body row
 *   - `cell`:  any other cell of a table;  nothing outside one
 *   - `columns` sets `aria-colspan` too, `rows` `aria-rowspan`;  a later row's cell in an item of several rows says
 *     its column's place, `aria-colindex`, so a cell after a covered column is read under the right head
 * - Its own layout (`columns`, `rows`, `align`, `vertical-align`) is a `:host` rule of its own (`hostLayout`),
 *   so the page's own `style` stays the author's.
 *   - In an item of several rows (a row of rows), its place there, as its table works it out (`UITable.itemPlaceOf()`):
 *     its row and column, and the rows it covers among those drawn.
 * - Which table it's in:  its OWNER (`PartContext`), climbing through its row (a part too).
 * - A header cell's `search` names the property its column's box looks in, in a table with a `search`
 *   (`TableSearchValue`;  epic `data-explorer` P3).  The TABLE draws the box, in a search row of its own under the
 *   headings, so every box lines up (`UITable.searchRow()`, epic `data-explorer` T7):  the cell draws nothing for it.
 ****************/
export class UICell extends E.UIComponent<typeof cellVocabulary> {
  @E.proto static vocabulary = cellVocabulary
  @E.protoMerged static elementSetup = {
    isAPart: true,
    delegatesFocus: false,
    cssStates: ["header"]
  } satisfies Partial<E.ElementSetup>

  /** The table it's a cell of, if any:  `:state(in-table)` follows it. */
  readonly context = new E.PartContext({ domElement: this.domElement, noun: this.vocabulary.noun })

  /** In a `<ui-table>`. */
  get isInTable(): boolean {
    return this.context.owner?.ownerNoun === TABLE
  }

  /** Columns it covers:  `columns`, a whole number, at least 1, as its table counts it (`TableRows.spanOf()`). */
  get columnSpan(): number {
    return TableRows.spanOf(this.columns)
  }

  /**
   * Where it goes in its item's grid, in an item of several rows;  `undefined` in a row of its own.
   * - Follows its table's rows and cells, by its `tableRevision`;  worked out once a change, for its layout and ARIA.
   */
  @E.derived
  get itemPlace(): CellPlace | undefined {
    if (!this.isInTable) return undefined
    const table = this.context.ownerComponent<E.UIComponent & ItemPlacing>()
    void table?.tableRevision
    return table?.itemPlaceOf?.(this.domElement)
  }

  /**
   * ARIA role, from where it sits (the class docstring).
   * - Reads its row once per owner change:  a row turning into a header row later keeps its cells' roles
   *   until they move.
   */
  @E.aria("role")
  get ariaRole(): string | undefined {
    if (!this.isInTable) return undefined
    if (!this.header) return "cell"
    const row = this.domElement.parentElement as E.DOMElement | null
    return row?.valueNamed?.(HEADER) ? "columnheader" : "rowheader"
  }

  /**
   * `:state(inner-column)`:  in an item of several rows, a cell that doesn't start in the first column, wherever it's
   * written in its row (a later row's first cell, beside a cell covering rows above):  the table's sheet draws the
   * line before it (`celled`) and its edge padding by it, as `+ ui-cell` and `:first-child` do in a row of its own.
   */
  @E.cssState("inner-column")
  get isInnerColumn(): boolean {
    const place = this.itemPlace
    return !!place && place.column > 1
  }

  /** `aria-colspan`, while it spans. */
  @E.aria("colSpan")
  get ariaColumnSpan(): string | undefined {
    const columns = this.itemPlace?.columns ?? this.columnSpan
    return this.isInTable && columns > 1 ? String(columns) : undefined
  }

  /** `aria-rowspan`, while it covers more than its own row of its item's. */
  @E.aria("rowSpan")
  get ariaRowSpan(): string | undefined {
    const rows = this.itemPlace?.rows ?? 1
    return rows > 1 ? String(rows) : undefined
  }

  /** `aria-colindex`, in a later row of an item:  its column's place. */
  @E.aria("colIndex")
  get ariaColumnIndex(): string | undefined {
    const place = this.itemPlace
    return place && place.row > 1 ? String(place.column) : undefined
  }

  /**
   * Its own `:host` layout:  the columns it spans, its alignment;  in an item of several rows, its place there (cut
   * past the last column:  not drawn).
   */
  @E.derived
  protected get hostLayout(): string {
    const place = this.itemPlace
    // important:  so it wins over the table's page sheet, which draws every cell a block
    if (place?.cut) return "display: none !important"
    const rules = place
      ? [`grid-row: ${place.row} / span ${place.rows}`, `grid-column: ${place.column} / span ${place.columns}`]
      : [`grid-column: span ${this.columnSpan}`]
    const align = this.align === "justified" ? "justify" : this.align
    if (align) rules.push(`text-align: ${align}`)
    // its box always fills its rows, its fill and lines too:  `vertical-align` moves its CONTENT there.  A cell covering
    // several of its item's rows:  its content at the top unless it says, whatever the table says.  Important:  so it
    // wins over the table's page sheet (`middle aligned`), as `display` does above.
    const vertical = VERTICAL[this.verticalAlign as keyof typeof VERTICAL] ?? ((place?.rows ?? 1) > 1 ? "start" : "")
    if (vertical) rules.push(`align-content: ${vertical} !important`)
    return rules.join(";  ")
  }

  render(): JSX.Element {
    return <slot />
  }
}

/** The vocabulary's attribute getters, typed (see "Attributes" in `UIComponent`). */
export interface UICell extends E.AttributeValues<typeof cellVocabulary> {}

/** What a cell's table answers:  where a cell of an item of several rows goes (`UITable.itemPlaceOf()`), and when it moves. */
type ItemPlacing = { itemPlaceOf?(cell: Element): CellPlace | undefined; tableRevision?: number }

/** The owner noun of a table cell:  `<ui-table>`'s. */
const TABLE = "table"

/** A row's `header` attribute, by its canonical name. */
const HEADER = "header"

/** `vertical-align` => the cell box's `align-self` in its row. */
const VERTICAL = { top: "start", middle: "center", bottom: "end" } as const
