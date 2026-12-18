import { Show } from "solid-js"
import type { JSX } from "@solidjs/web"

import { E, UIT } from "spell/ui/core"
import { cellVocabulary } from "./UICell.en"
import { TableRows } from "./TableRows"
import type { ColumnSize } from "./UITable"
import type { CellPlace } from "spell/util/tableItemPlaces"

import cellCSS from "./UICell.css?inline"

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
 * - In a `<ui-table resizable-columns>`, a header row's cell covering one column draws its column's resize handle on
 *   its right edge (`resize-handle`):  a focusable `separator` named "Resize <its heading>", for screen readers only.
 *   It asks its table for the widths and gives it the new one (`UITable`, "Resizing columns"):
 *   - dragged:  the column follows the pointer;  Escape puts it back
 *   - Left / Right:  a step (Shift:  ten);  a double-click:  its widest value
 *   - a click on it, or Enter or Space, never sorts the column
 ****************/
export class UICell extends E.UIComponent<typeof cellVocabulary> {
  @E.proto static vocabulary = cellVocabulary
  @E.protoMerged static elementSetup = {
    isAPart: true,
    delegatesFocus: false,
    cssStates: ["header"],
    styleSheets: { cell: cellCSS }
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
    return (
      <>
        <slot />
        <Show when={this.isResizable}>{this.resizeHandle()}</Show>
      </>
    )
  }

  ////////////////
  // ## Its column's resize handle (`<ui-table resizable-columns>`)
  ////////////////

  /** Its table, while it's in one that resizes its columns. */
  private get resizingTable(): ColumnResizing | undefined {
    if (!this.isInTable) return undefined
    const table = this.context.ownerComponent<E.UIComponent & Partial<ColumnResizing>>()
    return table?.resizableColumns ? (table as ColumnResizing) : undefined
  }

  /**
   * Draws its column's resize handle:  a header row's cell (a row of cells, not an item's) covering one column, in a
   * table with `resizable-columns`.
   */
  @E.cssState("resizable")
  get isResizable(): boolean {
    if (!this.resizingTable || this.columnSpan !== 1) return false
    const row = this.domElement.parentElement
    return !!row && TableRows.isHeaderRow(row) && row.parentElement === this.context.owner?.owner
  }

  /** Its heading's words:  the handle's name;  follows its content. */
  @E.watches({ childList: true, subtree: true, characterData: true })
  get headText(): string {
    return this.domElement.textContent?.replace(/\s+/g, " ").trim() ?? ""
  }

  /** Its column's width now, and the least and most it goes to (`aria-value*`):  measured as the handle's used. */
  @E.state accessor handleValues: HandleValues | undefined = undefined

  /** The drag going on, if any. */
  private drag: ColumnDrag | undefined

  /** `:state(resizing)`:  while its handle is dragged. */
  @E.cssState("resizing") @E.state accessor isResizing = false

  /** The handle:  a focusable `separator`, named for its heading. */
  private resizeHandle(): JSX.Element {
    return (
      <span
        class={HANDLE}
        part={this.partForName("resize-handle")}
        role="separator"
        tabindex={0}
        aria-orientation="vertical"
        aria-label={this.translationForKey("resize-column", { head: this.headText })}
        aria-valuenow={this.handleValues?.now ?? 0}
        aria-valuemin={this.handleValues?.least ?? 0}
        aria-valuemax={this.handleValues?.most ?? 0}
        onFocus={this.measureHandle}
        onPointerEnter={this.measureHandle}
        onPointerDown={this.startDrag}
        onPointerMove={this.moveDrag}
        onPointerUp={this.endDrag}
        onPointerCancel={this.cancelDrag}
        onLostPointerCapture={this.endDrag}
        onKeyDown={this.resizeByKey}
        onDblClick={this.fit}
        onClick={stopHere}
      />
    )
  }

  /** Measure its column for the handle's `aria-value*`. */
  @E.untracked private readonly measureHandle = () => {
    const table = this.resizingTable
    if (table) this.sayWidth(table, table.columnSizeOf(this.domElement))
  }

  /** The handle's `aria-value*`, from `size`. */
  private sayWidth(table: ColumnResizing, { width, least }: ColumnSize) {
    this.handleValues = { now: width, least, most: Math.max(width, table.boxWidth) }
  }

  /** `pointerdown` on the handle:  take the pointer till it's let go. */
  @E.untracked private readonly startDrag = (event: PointerEvent & { currentTarget: HTMLElement }) => {
    const table = this.resizingTable
    if (!table || event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    const size = table.columnSizeOf(this.domElement)
    this.drag = { ...size, from: event.clientX, way: this.inlineWay(), moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
    // Escape puts it back, wherever the focus is:  a press doesn't focus the handle (no ring after a drag)
    this.domElement.ownerDocument.addEventListener("keydown", this.escapeDrag, true)
    this.isResizing = true
    this.sayWidth(table, size)
  }

  /** Escape while dragged:  the column goes back, and the key goes no further. */
  @E.untracked private readonly escapeDrag = (event: KeyboardEvent) => {
    if (event.key !== UIT.Key.escape || !this.drag) return
    event.preventDefault()
    event.stopPropagation()
    this.cancelDrag()
  }

  /** `pointermove` while dragged:  the column's edge follows the pointer, never narrower than its heading's words. */
  @E.untracked private readonly moveDrag = (event: PointerEvent) => {
    const { drag, resizingTable: table } = this
    if (!drag || !table) return
    const width = Math.max(drag.least, Math.round(drag.width + (event.clientX - drag.from) * drag.way))
    drag.moved = true
    table.resizeColumn(this.domElement, width)
    this.sayWidth(table, { width, least: drag.least })
  }

  /** Let go:  say the width it ended at, if it moved. */
  @E.untracked private readonly endDrag = (event: PointerEvent) => {
    const { drag, resizingTable: table } = this
    if (!drag) return
    this.stopDrag()
    if (!table || !drag.moved) return
    table.resizeColumn(this.domElement, table.columnSizeOf(this.domElement).width, event)
  }

  /** The pointer was taken away (or Escape):  the column goes back to its width before the drag. */
  @E.untracked private readonly cancelDrag = () => {
    const { drag, resizingTable: table } = this
    if (!drag) return
    this.stopDrag()
    if (table && drag.moved) table.resizeColumn(this.domElement, drag.width)
  }

  /** The drag is over:  stop listening for Escape. */
  private stopDrag() {
    this.drag = undefined
    this.isResizing = false
    this.domElement.ownerDocument.removeEventListener("keydown", this.escapeDrag, true)
  }

  /**
   * A key on the focused handle:  Left / Right step its column (Shift:  ten steps);  Enter and Space go no further, so
   * its heading doesn't sort.
   */
  @E.untracked private readonly resizeByKey = (event: KeyboardEvent) => {
    const table = this.resizingTable
    if (!table) return
    if (event.key === UIT.Key.enter || event.key === UIT.Key.space) return event.stopPropagation()
    const step = STEP_KEYS[event.key]
    if (!step) return
    event.preventDefault()
    event.stopPropagation()
    const size = table.columnSizeOf(this.domElement)
    const moved = step * this.inlineWay() * STEP_PX * (event.shiftKey ? SHIFT_STEPS : 1)
    const width = Math.max(size.least, size.width + moved)
    table.resizeColumn(this.domElement, width, event)
    this.sayWidth(table, { width, least: size.least })
  }

  /** A double-click on the handle:  its column fits its widest value. */
  @E.untracked private readonly fit = (event: MouseEvent) => {
    const table = this.resizingTable
    if (!table) return
    event.preventDefault()
    event.stopPropagation()
    table.fitColumn(this.domElement, event)
    this.measureHandle()
  }

  /** Which way the pointer moves to widen its column:  1 left to right, -1 right to left. */
  private inlineWay(): number {
    return getComputedStyle(this.domElement).direction === "rtl" ? -1 : 1
  }
}

/** The vocabulary's attribute getters, typed (see "Attributes" in `UIComponent`). */
export interface UICell extends E.AttributeValues<typeof cellVocabulary> {}

/** What a cell's table answers:  where a cell of an item of several rows goes (`UITable.itemPlaceOf()`), and when it moves. */
type ItemPlacing = { itemPlaceOf?(cell: Element): CellPlace | undefined; tableRevision?: number }

/** What a table that resizes its columns answers (`UITable`, "Resizing columns"). */
type ColumnResizing = {
  resizableColumns: boolean
  boxWidth: number
  columnSizeOf(head: Element): ColumnSize
  resizeColumn(head: Element, width: number | undefined, send?: Event): void
  fitColumn(head: Element, originalEvent: Event): void
}

/** The handle's `aria-value*`, whole px. */
type HandleValues = {
  /** its column's width */
  now: number
  /** the least it narrows to */
  least: number
  /** the most it says it goes to:  the table's box, or the column, if it's wider */
  most: number
}

/** A drag of the handle going on. */
type ColumnDrag = ColumnSize & {
  /** where the pointer started, px */
  from: number
  /** which way widens it:  1 left to right, -1 right to left */
  way: number
  /** whether it moved yet:  a press that never moved says nothing */
  moved: boolean
}

/** Keep a click on the handle from reaching its heading, which would sort its column. */
function stopHere(event: Event) {
  event.stopPropagation()
}

/** The handle's class. */
const HANDLE = "resize-handle"

/** The arrow keys that step a column, and which way, left to right. */
const STEP_KEYS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 }

/** How far a key steps a column, px. */
const STEP_PX = 16

/** How many steps Shift makes it. */
const SHIFT_STEPS = 10

/** The owner noun of a table cell:  `<ui-table>`'s. */
const TABLE = "table"

/** A row's `header` attribute, by its canonical name. */
const HEADER = "header"

/** `vertical-align` => the cell box's `align-self` in its row. */
const VERTICAL = { top: "start", middle: "center", bottom: "end" } as const
