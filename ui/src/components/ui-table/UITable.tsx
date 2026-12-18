// oxlint-disable-next-line spell-ui/no-solid-effect -- the class mirror's RENDER effect:  a throw must reach the error boundary
import { For, Show, createProjection, createRenderEffect } from "solid-js"
import { Portal, isServer, type JSX } from "@solidjs/web"

import { MOST_KEPT, drawnInWindow } from "spell/element/drawnWindow"
import { E, UI, UIT } from "spell/ui/core"
import { tableVocabulary } from "./UITable.en"
import { TableClassMirror } from "./TableClassMirror"
import { TableColumnWidths } from "./TableColumnWidths"
import { TableEditing } from "./TableEditing"
import { ATTACH, TableGrammar } from "./TableGrammar"
import { TableHeaderFont } from "./TableHeaderFont"
import { TableRows } from "./TableRows"
import type { CellPlace } from "spell/util/tableItemPlaces"
import { SparkValues } from "spell/util/SparkValues"
import { TableSort } from "./TableSort"

import tableCSS from "./UITable.css?inline"
import heightsCSS from "spell/ui/elements/SharedHeights.css?inline"

/****************
 * ### `UITable`
 * The component behind `<ui-table>`:
 * a native `<table>` in Fomantic's table look, `<ui-table celled appearance="striped"><table>...</table></ui-table>`.
 *
 * - The table stays NATIVE and in the LIGHT DOM (table semantics, find-in-page, copy, the page's CSS);
 *   the shadow root is only `<div class="... scroller" part="scroller"><slot></slot></div>`.
 *
 * - Styling:  the component mirrors its class string (`ui celled striped table`, from `ClassBuilder`)
 *   onto the slotted table (`TableClassMirror`), and registers `UITable.css` as a PAGE sheet too,
 *   whose class-grammar rules then style it.
 *   - The mirror writes only its own words and keeps the author's classes,
 *     and writes them again when a framework rewrites `className`.
 *   - Why classes, not attribute selectors on the DOM element:
 *     one mechanical port of `table.less` serves the element and static markup
 *     (a server writes `class="ui celled table"` and paints before any JS),
 *     and translated names, `yes` / `no` and `medium` resolve through the vocabulary like every other component's.
 *
 * - Row and cell looks are the author's classes on native `tr` / `td` / `th`
 *   (`positive`, `red marked left`, `collapsing` ...):  no JS.
 *
 * - Scrolling:  `scrolling` and `overflowing` cap the scroller's height.
 *   It then scrolls, and is a focusable, named region
 *   (the DOM element's `aria-label`, else the `<caption>`, else the translated `label`).
 *   - A table that doesn't stack (not `stackable`, or wider than its stacking breakpoint)
 *     and is wider than its box scrolls SIDEWAYS in the scroller, its height uncapped:
 *     the same focusable, named region, never the page (`isTooWide`, measured).
 *   - A stacked table always fits its box, so it never does.
 *
 * - Sorting (`sortable`):  every `thead` header sorts, except `th[data-sortable="false"]` and `th.disabled`.
 *   - A header's `<button>` is its control (APG's sortable table:  authors SHOULD put one in each sortable header);
 *     a header without one is made focusable (`tabindex="0"`) and answers Enter and Space.
 *     The component never moves or wraps the author's nodes.
 *   - The sorted header gets `aria-sort` (removed from the others);  `UITable.css` draws the caret from it.
 *   - `sort-column` and `sort-direction` are auto-controlled.
 *     Each activation first sends the cancelable `ui-sorting` (`TableSortDetail`):
 *     the sorted column flips, another starts `ascending`.
 *   - `sort`, the page's sort (`TableSortValue`, `{ by, descending }`):  the header whose `sort` is its `by` is the
 *     sorted one, so `sort-column` and `sort-direction` follow it.
 *     - A header click asks for the next sort, in `ui-sorting`'s `sort`:  the sorted header's flips it, another's
 *       starts it `ascending`.  Not cancelled, the table holds it;  a Spell page cancels it and sets its own sort,
 *       which the table then follows (the read follows it too).
 *     - With a `sort`, only a header with a `sort` of its own sorts.
 *   - Reordering:  data mode shows its rows sorted.
 *     A slotted table reorders its `tbody` rows by cell text only with `client-sort` (simple static tables);
 *     otherwise the app sorts:  frameworks own their rows.
 *
 * - Data mode:  `rows` (and optional `columnDefs`), with NO slotted `<table>`, draws one into the LIGHT DOM:
 *   header cells `scope="col"`, a sort `<button>` each when sortable, keyed rows, text only (never HTML).
 *   It's removed when `rows` is unset or an author table appears:  the author's table always wins.
 *   - Why the light DOM:  the same page sheet and class grammar as a slotted table,
 *     native semantics in the document,
 *     and a server draws the same `<table>` itself (first paint never needs the property).
 *   - A long one is drawn as every long list is (`drawnInWindow()`):  the first rows, more as they scroll near,
 *     and past a few hundred, only the rows near the view (see "Long tables").
 *
 * - NOTE: `sort-column` counts `colspan`s but not `rowspan`s (see `TableSort`).
 *
 * - Editing (`editable`, data mode only;  epic `mockup` P9):  a spreadsheet over `rows`.
 *   - The table is an ARIA `grid`:  one cell is the CURSOR, the only one in the tab order (a roving `tabindex`);
 *     arrows, Tab, Enter, Home / End move it.
 *   - Typing, F2 or Enter opens the cell's editor, by its column's `type` (`TableEditing.typeOf()`);
 *     Enter or Tab keeps it, Escape puts it back.  A `yes-no` cell is a tick box, toggled in place.
 *   - The empty last row adds a row;  Delete clears a cell, ⌘ / Ctrl + Delete (or the row's button) removes its row;
 *     a pasted block of cells fills from the cursor, adding rows past the end.
 *   - Each change goes out as ONE `ui-editing` (`TableEditDetail`), whatever it touched:
 *     not cancelled, the table shows it in new `rows` of its own (`TableEditing.applied()`);
 *     a page that writes its own things (a Spell program, through its core) cancels it, and its rows follow.
 *   - It NEVER changes a row object in place.
 *   - Its look is the sheet's `editable` class word:  square cells on a hairline grid, the cursor outlined.
 *   - A long one is drawn as in data mode, the cursor's row always drawn.
 *
 * - Rows mode (epic `ui-gaps` P7):  `<ui-row>`s of `<ui-cell>`s, with no native table, for a drawing,
 *   which holds no native HTML.
 *   - The DOM element is then the table box:  the class mirror writes its class words onto the DOM element itself,
 *     so the same class-grammar page rules style it ("Rows and cells" in `UITable.css`).
 *   - The scroller is a CSS grid of `--_table-columns` columns (`TableRows.columnCount()`), each row a subgrid.
 *   - An item of several rows is a row of rows, one body row to the table:  a subgrid of the columns, with rows of its
 *     own, each cell placed in it (`itemPlaceOf()`, read by each `UICell`);  a cell covers `columns` and `rows` there.
 *   - ARIA `table`, its rows `row` (an item's `rowgroup`), its cells `cell` / `columnheader` / `rowheader`, named by
 *     its `caption`.
 *   - Sorting works the same (`TableRows`):  header cells sort, and `client-sort` moves the row elements.
 *   - NOTE: not in a static server render, which draws a rows-mode table unstyled.
 *
 * - Resizable columns (`resizable-columns`, rows mode):  each header cell draws a handle on its right edge (`UICell`);
 *   dragged, stepped with Left / Right or double-clicked (fit to its widest value), its column takes the new width, the
 *   grid's track for it, and the table says so (`ui-column-resized`) for the page to keep and hand back.
 *   See "Resizing columns".
 *
 * - `caption`:  drawn above the scroller (attribute, or the `caption` slot);  a native table's `<caption>` wins.
 *
 * - Static server render (`spell/ui/static`):  no observers, effects or listeners.
 *   `decorateStatic()` writes the author table's classes, marker and `aria-sort` once,
 *   and data mode draws its table inside the scroller (the page's static style sheet styles it there).
 ****************/
export class UITable extends E.UIComponent<typeof tableVocabulary> {
  @E.proto static vocabulary = tableVocabulary
  @E.protoMerged static elementSetup = {
    styleSheets: { heights: heightsCSS, table: tableCSS },
    // the scroller and the light-DOM headers take focus themselves
    delegatesFocus: false,
    // a bare `resizable` drags its height (the scroller's:  `resizeBox`)
    resizable: "vertically"
  } satisfies Partial<E.ElementSetup>

  ////////////////
  // ## Rendering
  ////////////////

  /**
   * Base `onMount()`, plus the light-DOM work:
   * - the render effect that mirrors classes onto the managed table
   *   (undone when the DOM element is released:  it survives moves)
   * - the `@onChange` methods watch the table, decorate headers and (with `client-sort`) reorder rows
   */
  override onMount(): JSX.Element {
    const content = super.onMount()
    if (isServer) {
      this.decorateStatic()
      return content
    }
    this.domElement.addReleaseCallback(() => this.classMirror.detach())
    this.domElement.addReleaseCallback(() => this.placeHead(undefined))
    // stays explicit, a RENDER effect:  the class mirror is the element's main DOM binding,
    // and a throw in its compute (the classes) must reach the element's error boundary --
    // a plain effect's error is only logged
    createRenderEffect(
      () => [this.mirrorTarget, this.rootClass] as const,
      ([table, classes]) => this.classMirror.apply(table, classes)
    )
    return content
  }

  render(): JSX.Element {
    this.registerPageSheets()
    return (
      <>
        <Show when={this.hasOwnCaption}>
          <div class={CAPTION} part={this.partForName("caption")}>
            <slot name="caption">{this.caption}</slot>
          </div>
        </Show>
        <div
          ref={(box: HTMLDivElement) => (this.scroller = box)}
          class={[this.scrollerClasses, { [SIDEWAYS]: this.isTooWide }]}
          style={this.isInRowsMode ? this.gridColumns : undefined}
          part={this.partForName("scroller")}
          tabindex={this.isScrollRegion ? 0 : undefined}
          role={this.isScrollRegion ? "region" : undefined}
          aria-label={this.isScrollRegion ? this.regionLabel : undefined}
        >
          <slot name={HEAD_SLOT} />
          <Show when={this.searchColumns}>{this.searchRow()}</Show>
          <slot />
          {isServer ? <Show when={this.isInDataMode}>{this.staticTable()}</Show> : undefined}
        </div>
        {isServer ? undefined : (
          <Portal mount={this.domElement}>
            <Show when={this.isInDataMode}>{this.generatedTable()}</Show>
          </Portal>
        )}
      </>
    )
  }

  /**
   * Register the family's sheets as PAGE sheets too:  their class-grammar rules style the light-DOM table.
   * - A copy of each, without its `:host` rules (`lightRulesOf()`), as `<name>:page`:  a page sheet is adopted into
   *   the shadow root of every Spell view that draws `ui-*` elements (`UI.styles.adoptPageSheetsInto()`), where
   *   `:host` is that VIEW, which took the table's own box:  a size container, so a view in a row shrank to nothing.
   * - Idempotent (`UI.styles.register`);  re-registering new text (hot reload) updates them in place.
   */
  private registerPageSheets() {
    if (isServer) return
    for (const [name, css] of Object.entries(this.elementSetup.styleSheets))
      UI.styles.register(`${name}${PAGE_COPY}`, lightRulesOf(css), { page: true })
  }

  /**
   * `stack-by` as a class on the table before the noun (`ui stackable stack-by-container table`):
   * a private word the sheet keys on, from the CANONICAL value, so a translated attribute still works.
   * - A class, not a state of the DOM element:
   *   `:state()` rules in the page sheet left WebKit with stale viewport media queries on a later table.
   */
  protected get extraClass(): string | undefined {
    return this.stackBy ? `${STACK_BY_CLASS}${this.stackBy}` : undefined
  }

  ////////////////
  // ## The managed table
  ////////////////

  /** First author `<table>` child (never the generated one);  follows the DOM element's children. */
  @E.watches({ childList: true })
  get authorTable(): HTMLTableElement | undefined {
    return this.scanAuthorTable()
  }

  /** The generated data-mode table, once rendered (set a microtask after its `ref`). */
  @E.state accessor dataTable: HTMLTableElement | undefined = undefined

  /** Bumped when the managed table's content changes (header rows, caption text ...). */
  @E.state accessor tableRevision = 0

  /** The table this element styles and sorts:  the author's, else the generated one. */
  get managedTable(): HTMLTableElement | undefined {
    return this.authorTable ?? (this.isInDataMode ? this.dataTable : undefined)
  }

  /** Where the class words go:  the managed table, else (rows mode) the DOM element itself. */
  get mirrorTarget(): Element | undefined {
    return this.managedTable ?? (this.isInRowsMode ? this.domElement : undefined)
  }

  /** What's sorted, and watched for changes:  the managed table, else (rows mode) the DOM element and its rows. */
  get sortTarget(): Element | undefined {
    return this.mirrorTarget
  }

  /** Mirrors `rootClass` onto `managedTable`. */
  private readonly classMirror = new TableClassMirror()

  /**
   * First `<table>` child that the element didn't render.
   * - By `localName`, not `instanceof HTMLTableElement`:  a static server render's children are linkedom elements.
   */
  private scanAuthorTable(): HTMLTableElement | undefined {
    for (const child of this.domElement.children) {
      if (child.localName === "table" && !GENERATED.has(child as HTMLTableElement)) return child as HTMLTableElement
    }
    return undefined
  }

  /**
   * Watch the managed table's content (rows, header cells, caption text, its `aria-label`)
   * and bump `tableRevision` when it changes.
   * - Returns the cleanup (run when the table changes).
   */
  @E.onChange("sortTarget")
  protected onManagedTableChanged(table: Element | undefined): (() => void) | undefined {
    if (!table) return undefined
    // oxlint-disable-next-line spell-ui/no-mutation-observer -- watches the managed TABLE, swapped with it
    const observer = new MutationObserver(() => this.tableRevision++)
    // rows mode:  the rows' `header` / `footer` and the cells' `columns` and `rows` move columns, headers and cells too
    const attributeFilter = this.isInRowsMode ? ["aria-label", ...ROW_ATTRIBUTES] : ["aria-label"]
    observer.observe(table, { childList: true, subtree: true, characterData: true, attributeFilter })
    return () => observer.disconnect()
  }

  /**
   * The author table in a static server render, once:  what the browser's effects keep up to date.
   * - its classes mirrored in (`TableClassMirror.mirrored()`)
   * - `data-ui="table"`:  a root of the static stylesheet's `@scope` too, so the table sheet reaches its cells
   *   (a slotted element's insides are out of its owner's scope, but this sheet is a PAGE sheet in the browser)
   * - `aria-sort` on the sorted header, while `sortable` (the caret)
   * - SIDE EFFECT:  writes the page's (linkedom) table;  no focusable headers:  nothing on a static page sorts.
   */
  @E.untracked
  private decorateStatic() {
    const table = this.authorTable
    if (!table) return
    table.setAttribute("class", TableClassMirror.mirrored(table.getAttribute("class"), this.rootClass))
    table.setAttribute(UIT.STATIC_ROOT, this.vocabulary.noun)
    const column = this.sortColumn
    const direction = this.effectiveSortDirection
    if (!this.sortable || column === undefined || !direction) return
    TableSort.headerAt(table, column)?.setAttribute("aria-sort", direction)
  }

  ////////////////
  // ## Rows mode
  ////////////////

  /** The DOM element's `<ui-row>` children;  follows them. */
  @E.watches({ childList: true, equals: E.isSameList })
  get rowElements(): readonly Element[] {
    return TableRows.rows(this.domElement)
  }

  /** Rows mode:  `<ui-row>`s, and neither an author table nor data mode. */
  @E.cssState("rows")
  get isInRowsMode(): boolean {
    return this.rowElements.length > 0 && !this.authorTable && this.dataRows === undefined
  }

  /** Columns of the rows-mode grid;  follows the rows and their cells' `columns` (`tableRevision`). */
  get columnCount(): number {
    void this.tableRevision
    return TableRows.columnCount(this.domElement)
  }

  /**
   * Where `cell` goes in its item's grid, a cell of an item of several rows (`TableRows.itemPlaces()`):  `undefined`
   * for a cell of a row of its own.  Each `UICell` reads its own.
   * - A method, so untracked:  a caller that follows it reads `tableRevision` too, which every change to the rows and
   *   their cells bumps.
   */
  itemPlaceOf(cell: Element): CellPlace | undefined {
    const revision = this.tableRevision
    const item = this.isInRowsMode ? TableRows.itemOf(this.domElement, cell) : undefined
    if (!item) return undefined
    return this.itemPlacesOf(item, revision).get(cell)
  }

  /** Each item's places, worked out once a change to the rows (`tableRevision`), not once a cell. */
  private placesOfItems = { revision: -1, items: new WeakMap<Element, Map<Element, CellPlace>>() }

  /** Where the cells of `item`, a row of rows, go (`TableRows.itemPlaces()`), at `revision`:  kept till it changes. */
  private itemPlacesOf(item: Element, revision: number): Map<Element, CellPlace> {
    if (this.placesOfItems.revision !== revision) this.placesOfItems = { revision, items: new WeakMap() }
    let places = this.placesOfItems.items.get(item)
    if (!places)
      this.placesOfItems.items.set(item, (places = TableRows.itemPlaces(this.domElement, item, this.columnCount)))
    return places
  }

  /** How many cells of its items are cut, past the last column (`TableRows.itemPlaces()`);  follows them. */
  get cutCells(): number {
    void this.tableRevision
    if (!this.isInRowsMode) return 0
    let cut = 0
    for (const item of this.rowElements) {
      if (!TableRows.itemRows(item).length) continue
      for (const place of this.itemPlacesOf(item, this.tableRevision).values()) if (place.cut) cut++
    }
    return cut
  }

  /** The console said an item's row was cut (`onCutCellsChanged()`). */
  private saidCut = false

  /**
   * An item's row too wide for the table, its columns made as the page runs (so nothing checked it as it was written):
   * cut at the last column, and the browser's console says so, once a table.
   */
  @E.onChange("cutCells")
  protected onCutCellsChanged(cut: number) {
    if (!cut || this.saidCut) return
    this.saidCut = true
    console.warn(
      `<ui-table>:  an item's row covers more columns than the table has (${this.columnCount}):  cut at the last`
    )
  }

  /**
   * The rows-mode grid's columns, on the scroller:  how many (`--_table-columns`);  and in a `fixed` table, or one with
   * a column resized, each one's width (`--_table-tracks`, `TableRows.columnTracks()`):  a `fixed` one is never wider
   * than its box, a resized column the width it was dragged to.
   */
  get gridColumns(): Record<string, string> {
    void this.tableRevision
    const columns = { [COLUMNS_TOKEN]: String(this.columnCount) }
    const resized = this.resizableColumns ? this.resizedColumns : undefined
    const tracks = TableRows.columnTracks(
      this.domElement,
      !!this.fixed,
      resized?.size ? (head) => this.resizedWidthOf(head, resized) : undefined
    )
    return tracks ? { ...columns, [TRACKS_TOKEN]: tracks } : columns
  }

  /** ARIA:  `table` in rows mode (a native table is its own). */
  @E.aria("role")
  get ariaRole(): string | undefined {
    return this.isInRowsMode ? "table" : undefined
  }

  /** ARIA name in rows mode:  the `caption` text, unless the DOM element has an `aria-label`. */
  @E.aria("label")
  get ariaName(): string | undefined {
    return this.isInRowsMode ? this.caption || undefined : undefined
  }

  ////////////////
  // ## Header cells' letters
  ////////////////

  /**
   * `header-font`'s words, canonical:  a translated tag's words as its shared `font` reads them
   * (`<es-tabla letra-encabezado="negrita máquina">` => `bold typewriter`).
   */
  get headerFontWords(): string | undefined {
    const words = this.headerFont
    if (!words) return undefined
    const tag = this.domElement.localName
    const font = tag === this.vocabulary.tag ? undefined : UI.vocabulary.localize(tag, FONT)?.attribute
    return (font && UI.vocabulary.canonicalize(tag, font, words)?.value) || words
  }

  /**
   * `header-font` changed:  its header cells' custom properties on the DOM element (`TableHeaderFont`), which they
   * inherit;  taken off again first.
   * - SIDE EFFECT:  writes them in the element's `style`.
   */
  @E.onChange("headerFontWords", { writesDOMElement: true })
  protected onHeaderFontChanged(words: string | undefined) {
    const { style } = this.domElement
    const tokens = TableHeaderFont.tokensOf(words)
    for (const [name, value] of Object.entries(tokens)) style.setProperty(name, value)
    return () => {
      for (const name of Object.keys(tokens)) style.removeProperty(name)
    }
  }

  ////////////////
  // ## Caption
  ////////////////

  /** Draws its own caption:  `caption` or the slot, and no native `<caption>` of the managed table's. */
  @E.cssState("captioned")
  get hasOwnCaption(): boolean {
    void this.tableRevision
    if (this.managedTable?.caption) return false
    return !!this.caption || this.slots.hasContent(this.slotForName("caption"))
  }

  /** Which named slots have content (the `caption` slot). */
  readonly slots = new E.SlotContent(this.domElement)

  /** Name the native managed table by `caption`, while it has no name of its own:  the one this element set. */
  @E.onChange("managedTable", "caption", { writesDOMElement: true })
  protected onCaptionChanged(table: HTMLTableElement | undefined, caption: string | undefined) {
    if (!table || !caption || table.caption || table.hasAttribute("aria-label")) return undefined
    table.setAttribute("aria-label", caption)
    return () => {
      if (table.getAttribute("aria-label") === caption) table.removeAttribute("aria-label")
    }
  }

  ////////////////
  // ## Data mode
  ////////////////

  /**
   * `rows`, when it's an array, or any other list of rows (an iterable, e.g. a program's list of things).
   * - Read again on each read:  a program's list follows its own changes, which a cache here wouldn't hear.
   */
  get dataRows(): readonly UIT.TableRow[] | undefined {
    const rows = this.rows as unknown
    if (Array.isArray(rows)) return rows as readonly UIT.TableRow[]
    if (rows && typeof rows === "object" && Symbol.iterator in rows) return Array.from(rows as Iterable<UIT.TableRow>)
    return undefined
  }

  /** Data mode:  `rows` set and no author table. */
  get isInDataMode(): boolean {
    return this.dataRows !== undefined && !this.authorTable
  }

  /**
   * Data-mode columns:  `columnDefs`;  else the ones its list of rows names, its `tableColumns`
   * (a program's list of things names its own, so an empty one still has them);  else the first row's keys.
   */
  @E.derived
  get dataColumns(): readonly UIT.TableColumn[] {
    const defs = this.columnDefs
    if (Array.isArray(defs)) return (defs as UIT.TableColumn[]).filter((column) => typeof column?.key === "string")
    const named = (this.rows as { tableColumns?: unknown } | undefined)?.tableColumns
    if (Array.isArray(named)) return named as UIT.TableColumn[]
    return TableEditing.columnsOf(this.dataRows ?? [])
  }

  /**
   * Data-mode rows in the current sort order;  unsorted when the column can't sort.
   * - A plain getter, not `@derived`:  a program's list of rows changes where a cache can't see it.
   */
  get sortedRows(): readonly UIT.TableRow[] {
    const rows = this.dataRows ?? []
    const index = this.sortColumn
    const column = index === undefined ? undefined : this.dataColumns[index]
    if (!column || column.sortable === false) return rows
    const sign = this.effectiveSortDirection === "descending" ? -1 : 1
    const valueIn = (row: UIT.TableRow) => TableEditing.valueIn(row, column)
    return [...rows].sort((a, b) => TableSort.compare(valueIn(a), valueIn(b), sign))
  }

  /**
   * The data-mode table, into the DOM element's LIGHT DOM (through the `Portal`).
   * - No classes here:  `classMirror` writes them like on an author table.
   */
  private generatedTable(): JSX.Element {
    return (
      <table
        ref={(table: HTMLTableElement) => this.adoptDataTable(table)}
        role={this.isEditable ? "grid" : undefined}
        aria-rowcount={this.isLong ? this.sortedRows.length + 1 : undefined}
      >
        {this.headAndBody()}
      </table>
    )
  }

  /**
   * The data-mode table in a static server render:  inside the scroller (no light DOM to portal into),
   * with the classes the mirror would write, and `aria-sort` on the sorted header.
   */
  private staticTable(): JSX.Element {
    return <table class={this.rootClass}>{this.headAndBody(this.effectiveSortDirection)}</table>
  }

  /**
   * The data-mode table's head and body.
   * - `direction`:  the static render's `aria-sort` for the sorted column's header
   *   (the browser's comes from `decorateHeaders()`).
   */
  private headAndBody(direction?: UIT.TableSortDirection): JSX.Element {
    const sorted = direction && this.sortable ? this.sortColumn : undefined
    return (
      <>
        <thead>
          <tr>
            <For each={this.dataColumns}>
              {(column, index) =>
                this.columnHeader(
                  column,
                  () => this.columnTypes[index()],
                  () => (index() === sorted ? direction : undefined)
                )
              }
            </For>
          </tr>
        </thead>
        <tbody>
          <Show
            when={this.isEditable}
            fallback={this.bodyRows((row, position) => (
              <tr aria-rowindex={this.isLong ? position() + 2 : undefined}>
                <For each={this.dataColumns}>
                  {(column, index) => (
                    <td class={TableGrammar.cell(column, this.columnTypes[index()]) || undefined}>
                      {this.cellShown(row, column)}
                    </td>
                  )}
                </For>
              </tr>
            ))}
          >
            {this.editableBody()}
          </Show>
        </tbody>
      </>
    )
  }

  ////////////////
  // ## Long tables:  drawn as every long list is (epic `mockup` P14, J34 B;  epic `solid-2-final` P17)
  //
  // A data-mode body is drawn by `drawnInWindow()`, `spell/element`'s, as every long list Spell draws:
  // - the first `ROWS_AT_ONCE` rows at once, then more as they scroll near
  // - past `MOST_KEPT` rows, only the rows within a few screens of the view, a spacer row standing in for each run of
  //   the rest, as tall as they were (or the average, for rows never drawn), so the scroll bar stays steady
  // - the cursor's row is never taken down, nor the row with the focus or one being edited
  // - The cursor is in the data's places (`sortedRows`), drawn or not:  moving it to an undrawn row draws that row
  //   first (it's the window's `through`), and keys, edits and paste act on the data, so a paste fills rows past the
  //   drawn ones too.
  // - Each row is found by its place through `drawnRows` (and back, `placeOf()`), never by its place among the body's.
  // - Screen readers:  past `MOST_KEPT`, the table says how many rows it has (`aria-rowcount`), each row which it is
  //   (`aria-rowindex`).
  // - A server render draws every row:  nothing scrolls there.
  ////////////////

  /** Is the table long enough that only the rows near the view are drawn, so it says each row's place? */
  get isLong(): boolean {
    return !isServer && this.isInDataMode && this.sortedRows.length > MOST_KEPT
  }

  /**
   * The body's rows, in `sortedRows`' order, each drawn by `drawRow`, as a long list is drawn.
   * - Each row is remembered by its element, and its element by its place, while it's drawn.
   */
  private bodyRows(drawRow: (row: UIT.TableRow, position: () => number) => JSX.Element): JSX.Element {
    return drawnInWindow({
      items: () => this.sortedRows,
      atOnce: ROWS_AT_ONCE,
      through: () => this.cursor?.row,
      standIn: () => {
        const spacer = document.createElement("tr")
        spacer.className = SPACER
        spacer.setAttribute("aria-hidden", "true")
        const cell = spacer.insertCell()
        cell.colSpan = Math.max(1, this.dataColumns.length)
        return spacer
      },
      drawItem: (row, position) => {
        const drawn = drawRow(row, position) as HTMLTableRowElement
        this.drawnRows.set(drawn, position)
        return drawn
      }
    })
  }

  /**
   * A cell of a sparkline column (`TableColumn.sparkline`):  its list drawn as a `<ui-sparkline>`, in the range every
   * row of the column shares, unless the column says otherwise (epic `ui-chart` Q13).
   */
  private sparklineCell(row: UIT.TableRow, column: UIT.TableColumn): JSX.Element {
    const settings: UIT.TableSparkline = column.sparkline === true ? {} : column.sparkline || {}
    const range = settings.range ?? SHARED_RANGE
    return (
      <ui-sparkline
        values={TableEditing.valueIn(row, column) as string}
        key={settings.key}
        kind={settings.kind}
        marks={settings.marks}
        normal-range={settings.normalRange}
        range={range === SHARED_RANGE ? this.sharedSparkRanges.get(column.key) : range}
        label={column.header ?? column.key}
      ></ui-sparkline>
    )
  }

  /** The rows the shared ranges were worked out for, and the ranges:  worked out once per list of rows. */
  private sparkRangesFor: { rows: unknown; columns: unknown; ranges: Map<string, string> } | undefined

  /**
   * Each sparkline column's shared range, `"low high"`, by its key:  one range over every row's list.
   * - Kept for the rows and columns it was worked out for (by identity):
   *   a table of n rows works it out once, not n times.
   * - A plain getter over that:  a program's list of rows changes where a cache of `@derived` can't see it.
   */
  private get sharedSparkRanges(): Map<string, string> {
    const rows = this.rows
    const columns = this.dataColumns
    const kept = this.sparkRangesFor
    if (kept && kept.rows === rows && kept.columns === columns) return kept.ranges
    const ranges = new Map<string, string>()
    for (const column of columns) {
      if (!column.sparkline) continue
      const settings: UIT.TableSparkline = column.sparkline === true ? {} : column.sparkline
      const lists = (this.dataRows ?? []).map((each) =>
        SparkValues.of(TableEditing.valueIn(each, column), settings.key)
      )
      const range = settings.kind === "bars" || settings.kind === "win-loss" ? ZERO_RANGE : undefined
      ranges.set(column.key, SparkValues.sharedRangeOf(lists, range).join(" "))
    }
    this.sparkRangesFor = { rows, columns, ranges }
    return ranges
  }

  /** Each drawn body row's place in `sortedRows`, by its element. */
  private readonly drawnRows = new WeakMap<Element, () => number>()

  /**
   * Remember the generated `table`:  marked at once (the author-table scan must skip it),
   * stored a microtask later (a `ref` runs inside the render, an owned scope).
   */
  private adoptDataTable(table: HTMLTableElement) {
    GENERATED.add(table)
    E.afterSolidUpdate(() => (this.dataTable = table))
  }

  /**
   * What a cell of a table that isn't `editable` shows:  its value as text;  a `link` column's id (`idKey`) drawn as
   * a link, a `<ui-link>` (epic `data-explorer` P7).
   */
  private cellShown(row: UIT.TableRow, column: UIT.TableColumn): JSX.Element {
    if (column.sparkline) return this.sparklineCell(row, column)
    const text = TableSort.text(TableEditing.valueIn(row, column))
    if (column.type !== "link" || column.idKey === undefined || !text) return text
    return <ui-link>{text}</ui-link>
  }

  /**
   * One data-mode header:  `th scope="col"`, a `<button>` inside while it can sort.
   * - `type`:  its column's kind of value, so a number column's header lines up with its figures.
   * - `sort`:  its `aria-sort`, in a static server render only.
   */
  private columnHeader(
    column: UIT.TableColumn,
    type: () => UIT.TableCellType | undefined,
    sort: () => UIT.TableSortDirection | undefined
  ): JSX.Element {
    const text = column.header ?? column.key
    const optOut = column.sortable === false
    return (
      <th
        scope="col"
        aria-sort={sort()}
        class={TableGrammar.cell(column, type()) || undefined}
        {...{
          [UIT.TABLE_SORT_KEY]: column.idKey ?? column.key,
          [UIT.TABLE_SORT_OPT_OUT.attribute]: optOut ? UIT.TABLE_SORT_OPT_OUT.value : undefined
        }}
      >
        <Show when={this.sortable && !optOut} fallback={text}>
          <button type="button">{text}</button>
        </Show>
      </th>
    )
  }

  ////////////////
  // ## Sorting
  ////////////////

  /** `sort-column`:  page-controlled, or set by clicks. */
  @E.controlled("sort-column") accessor sortColumn: number | undefined = undefined

  /** `sort-direction`:  page-controlled, or set by clicks. */
  @E.controlled("sort-direction") accessor sortDirection: UIT.TableSortDirection | undefined = undefined

  /** `sort`:  the page's sort, which `sort-column` and `sort-direction` follow;  set by clicks unless the page holds it. */
  @E.controlled("sort") accessor sort: UIT.TableSortValue | undefined = undefined

  /**
   * `sort` set, or the table changed under it:  `sort-column` and `sort-direction` follow it.
   * - The column whose header's `sort` is its `by`;  none, when no header asks for it.
   */
  @E.onChange("sort", "sortTarget", "tableRevision")
  protected onPageSortChanged(sort: UIT.TableSortValue | undefined, table: Element | undefined) {
    if (!sort || !table) return
    const column = TableSort.columnSortedBy(table, sort.by)
    const direction: UIT.TableSortDirection = sort.descending ? "descending" : "ascending"
    if (this.sortColumn !== column) this.sortColumn = column
    if (this.sortDirection !== direction) this.sortDirection = direction
  }

  /** Direction in effect:  `sortDirection`, `ascending` when only a column is set. */
  get effectiveSortDirection(): UIT.TableSortDirection | undefined {
    return this.sortColumn === undefined ? undefined : (this.sortDirection ?? "ascending")
  }

  /** Headers this element made focusable (`tabindex="0"`). */
  private readonly headersMadeFocusable = new Set<Element>()

  /** Header this element set `aria-sort` on. */
  private sortedHeader: Element | undefined

  /** The table, its content, `sortable` or the sort changed:  decorate the headers again. */
  @E.onChange("tableRevision", "sortTarget", "sortable", "sortColumn", "effectiveSortDirection")
  protected onSortChanged(
    _revision: number,
    table: Element | undefined,
    isSortable: boolean,
    column: number | undefined,
    direction: UIT.TableSortDirection | undefined
  ) {
    this.decorateHeaders({ table, isSortable, column, direction })
  }

  /**
   * Header ARIA and focus for the current sort:
   * - while `sortable`, every sortable header without a `<button>` gets `tabindex="0"`;
   *   headers that stop qualifying lose the ones THIS element set
   * - the sorted column's header gets `aria-sort`;  every other header in the `thead` loses it
   */
  private decorateHeaders({ table, isSortable, column, direction }: HeaderSort) {
    const headers = table && isSortable ? TableSort.headers(table) : []
    const focusable = new Set(headers.filter((header) => this.canSortBy(header) && !header.querySelector("button")))
    for (const header of this.headersMadeFocusable) {
      if (!focusable.has(header)) {
        header.removeAttribute("tabindex")
        this.headersMadeFocusable.delete(header)
      }
    }
    for (const header of focusable) {
      if (header.hasAttribute("tabindex")) continue
      header.setAttribute("tabindex", "0")
      this.headersMadeFocusable.add(header)
    }
    const sorted = table && isSortable && column !== undefined ? TableSort.headerAt(table, column) : undefined
    if (this.sortedHeader && this.sortedHeader !== sorted) this.sortedHeader.removeAttribute("aria-sort")
    for (const header of headers) if (header !== sorted) header.removeAttribute("aria-sort")
    if (sorted && direction) sorted.setAttribute("aria-sort", direction)
    this.sortedHeader = sorted
  }

  /** `client-sort`:  reorder the body rows (the author table's, or rows mode's) by the sorted column's cell text. */
  @E.onChange("authorTable", "isInRowsMode", "clientSort", "sortColumn", "effectiveSortDirection")
  protected onClientSortChanged(
    table: HTMLTableElement | undefined,
    isInRowsMode: boolean,
    clientSort: boolean,
    column: number | undefined,
    direction: UIT.TableSortDirection | undefined
  ) {
    const sorted = table ?? (isInRowsMode ? this.domElement : undefined)
    if (clientSort && sorted && column !== undefined && direction) TableSort.sortRows(sorted, column, direction)
  }

  /** A click on (or inside) a sortable header sorts by it;  on an editable cell, puts the cursor there. */
  @E.on("click")
  protected onClick(event: MouseEvent) {
    if (UITable.isInSearchBox(event)) return
    const header = this.sortableHeader(event)
    if (header) this.requestSort(header, event)
    else this.clickedCell(event)
  }

  /** Enter / Space on a focusable header (not its button:  that one clicks);  an editable table's keys. */
  @E.on("keydown")
  protected onKeyDown(event: KeyboardEvent) {
    if (UITable.isInSearchBox(event)) return
    if (this.isEditable && this.editingKey(event)) return
    if (event.key !== UIT.Key.enter && event.key !== UIT.Key.space) return
    const header = this.sortableHeader(event)
    if (!header || event.target !== header) return
    event.preventDefault()
    this.requestSort(header, event)
  }

  /** The sortable header `event` happened in, while the table is `sortable`. */
  @E.untracked
  private sortableHeader(event: Event): Element | undefined {
    const table = this.sortTarget
    if (!table || !this.sortable) return undefined
    const header = TableSort.header(table, event.target)
    return header && this.canSortBy(header) ? header : undefined
  }

  /** Does `header` sort:  `TableSort.isSortable()`, and, while the table has a `sort`, a `sort` of its own. */
  @E.untracked
  private canSortBy(header: Element): boolean {
    return TableSort.isSortable(header) && (this.sort === undefined || TableRows.sortOf(header) !== undefined)
  }

  /**
   * Sort by `header`'s column:  `ui-sorting` first (cancelable), then `sort-column` / `sort-direction`.
   * - The sorted column flips direction;  another column starts `ascending`.
   * - Nothing changes when the event is cancelled, or when a handler set either property itself.
   */
  @E.untracked
  private requestSort(header: Element, originalEvent: Event) {
    const table = this.sortTarget
    if (!table) return
    if (this.sort !== undefined) return this.requestPageSort(table, header, originalEvent)
    const column = TableSort.column(table, header)
    const current = this.sortColumn
    const direction: UIT.TableSortDirection =
      column === current && this.effectiveSortDirection === "ascending" ? "descending" : "ascending"
    const detail: UIT.TableSortDetail = { column, key: TableSort.key(header), direction, originalEvent }
    this.requestChange("sortDirection", direction, () =>
      this.requestChange("sortColumn", column, () => this.send("ui-sorting", detail))
    )
  }

  /**
   * With a `sort`:  ask for `header`'s sort, `ui-sorting` first (cancelable, with the `sort` it's about to hold), then
   * `sort`, which `sort-column` and `sort-direction` follow.
   * - The sorted header's flips it;  another's starts `ascending`.
   * - Nothing changes when the event is cancelled (a Spell page sets its own sort), or a handler set `sort` itself.
   */
  @E.untracked
  private requestPageSort(table: Element, header: Element, originalEvent: Event) {
    const by = TableRows.sortOf(header)
    if (by === undefined) return
    const current = this.sort
    const descending = current?.by === by ? !current.descending : false
    const sort: UIT.TableSortValue = { by, ...(descending && { descending }) }
    const direction: UIT.TableSortDirection = descending ? "descending" : "ascending"
    const column = TableSort.column(table, header)
    const detail: UIT.TableSortDetail = { column, key: by, direction, sort, originalEvent }
    this.requestChange("sort", sort, () => this.send("ui-sorting", detail))
  }

  ////////////////
  // ## Searching
  ////////////////

  /**
   * `search`:  the page's search, each header's box's text by its `search` (`TableSearchValue`);  set by the boxes
   * unless the page holds it (epic `data-explorer` P3).
   */
  @E.controlled("search") accessor search: UIT.TableSearchValue | undefined = undefined

  /**
   * The head's leading header rows, top first:  the search row goes under the last of them.
   * - Follows the rows and their `header` (`tableRevision`).
   */
  get headingRows(): readonly Element[] {
    void this.tableRevision
    const rows = this.rowElements
    const first = rows.findIndex((row) => !TableRows.isHeaderRow(row))
    return first === -1 ? rows : rows.slice(0, first)
  }

  /**
   * The search row's cells, one per header cell of the last heading row:  the columns it covers, and its `search`
   * (`undefined`:  an empty cell).
   * - `undefined` while there's no search row:  not in rows mode, no `search` on the table, or no header with one.
   */
  get searchColumns(): readonly SearchColumn[] | undefined {
    void this.tableRevision
    const head = this.isInRowsMode && this.search !== undefined ? this.headingRows.at(-1) : undefined
    if (!head) return undefined
    const columns = TableRows.cells(head).map((cell) => ({ span: TableRows.span(cell), key: TableRows.searchOf(cell) }))
    return columns.some((column) => column.key !== undefined) ? columns : undefined
  }

  /** A search row under the headings:  `:state(search-row)`. */
  @E.cssState("search-row")
  get hasSearchRow(): boolean {
    return this.searchColumns !== undefined
  }

  /**
   * The search row:  a row of the grid under the headings, a cell per heading, each holding its column's box (part
   * `search`), so every box lines up whatever the headings' heights (epic `data-explorer` T7).
   * - Its text is the table's for the column's `search`;  typing in it asks for the next search (`searchTyped()`).
   * - Matched on this page, not by the rows' server (the search's `onPage`):  part `on-page` too, a dashed frame,
   *   and its title says so (epic `data-explorer` I10).
   * - In the shadow root, between the heading rows' slot and the rest's (`placeHead()`):  read and tabbed through in
   *   the order it's seen in.
   */
  private searchRow(): JSX.Element {
    const label = this.translationForKey("search")
    const text = (key: string) => this.search?.texts?.[key] ?? ""
    const isOnPage = (key: string) => !!this.search?.texts?.[key] && !!this.search.onPage?.includes(key)
    const part = (key: string) =>
      isOnPage(key) ? `${this.partForName("search")} ${this.partForName(ON_PAGE)}` : this.partForName("search")
    return (
      <div class={SEARCH_ROW} part={this.partForName("search-row")} role="row">
        <For each={this.searchColumns ?? []} keyed={false}>
          {(column) => (
            <div class={SEARCH_CELL} role="cell" style={{ "grid-column": `span ${column().span}` }}>
              <Show when={column().key}>
                {(key) => (
                  <input
                    class={[SEARCH_BOX, { [ON_PAGE]: isOnPage(key()) }]}
                    part={part(key())}
                    type="search"
                    placeholder={label}
                    aria-label={label}
                    title={isOnPage(key()) ? this.translationForKey("search-on-page") : undefined}
                    value={text(key())}
                    onInput={(event: Event) => this.searchTyped(key(), event)}
                  />
                )}
              </Show>
            </div>
          )}
        </For>
      </div>
    )
  }

  /** Rows this element put in the heading rows' slot (`slot`). */
  private readonly rowsInHead = new Set<Element>()

  /** The search row, or the heading rows, changed:  the heading rows go in their slot, above it, while it's drawn. */
  @E.onChange("hasSearchRow", "headingRows")
  protected onSearchRowChanged(hasSearchRow: boolean, rows: readonly Element[]) {
    this.placeHead(hasSearchRow ? rows : undefined)
  }

  /**
   * Put `rows` in the heading rows' slot, and take every other row this element put there out of it.
   * - SIDE EFFECT:  writes the rows' `slot`;  `undefined` takes every one out (the DOM element released).
   */
  private placeHead(rows: readonly Element[] | undefined) {
    const wanted = new Set(rows)
    for (const row of this.rowsInHead) {
      if (wanted.has(row)) continue
      if (row.getAttribute("slot") === HEAD_SLOT) row.removeAttribute("slot")
      this.rowsInHead.delete(row)
    }
    for (const row of wanted) {
      if (row.getAttribute("slot") !== HEAD_SLOT) row.setAttribute("slot", HEAD_SLOT)
      this.rowsInHead.add(row)
    }
  }

  /**
   * Typing in a column's box asks for the next search:  `ui-searching` first (cancelable, with the search it's about
   * to hold), then `search`.
   * - Nothing changes when the event is cancelled (a Spell page sets its own search), or a handler set `search`.
   */
  @E.untracked
  private searchTyped(key: string, event: Event) {
    const box = event.currentTarget as HTMLInputElement
    if (this.search === undefined) return
    const text = box.value
    const texts = Object.fromEntries(
      Object.entries({ ...this.search.texts, [key]: text }).filter(([, each]) => each.trim() !== "")
    )
    const search: UIT.TableSearchValue = { texts }
    const detail: UIT.TableSearchDetail = { key, text, search, originalEvent: event }
    this.requestChange("search", search, () => this.send("ui-searching", detail))
  }

  /** Did `event` happen in a column's box:  a click or a key there is the box's, never a sort. */
  private static isInSearchBox(event: Event): boolean {
    const origin = event.composedPath()[0] as Element | undefined
    return origin?.localName === "input" && !!origin.classList?.contains(SEARCH_BOX)
  }

  ////////////////
  // ## Editing
  ////////////////

  /** `editable`, in data mode:  a spreadsheet over `rows`. */
  get isEditable(): boolean {
    return !!this.editable && this.isInDataMode
  }

  /** Each column's kind of value (`TableEditing.typeOf()`), in column order. */
  get columnTypes(): readonly UIT.TableCellType[] {
    const rows = this.dataRows ?? []
    return this.dataColumns.map((column) => TableEditing.typeOf(column, rows))
  }

  /** The cursor:  the cell keys act on;  its `row` is `sortedRows.length` in the empty last row. */
  @E.state accessor cursor: CellAt | undefined = undefined

  /** The cell being edited, and what its editor holds now;  always the cursor's. */
  @E.state accessor editing: CellDraft | undefined = undefined

  /** The cell at `at` in the generated table's body, if it's drawn. */
  @E.untracked
  private cellAt(at: CellAt): HTMLTableCellElement | undefined {
    const body = this.dataTable?.tBodies[0]
    if (!body) return undefined
    // the empty last row is the body's last, after a spacer below
    if (at.row === this.sortedRows.length && this.isEditable) return body.rows[body.rows.length - 1]?.cells[at.column]
    for (const row of body.rows) if (this.drawnRows.get(row)?.() === at.row) return row.cells[at.column]
    return undefined
  }

  /** The body cell `target` is in, as a place, if it's the generated table's. */
  @E.untracked
  private placeOf(target: EventTarget | null): CellAt | undefined {
    const cell = (target as Element | null)?.closest?.("td")
    const table = this.dataTable
    if (!cell || !table || cell.closest("table") !== table || cell.parentElement?.parentElement !== table.tBodies[0])
      return undefined
    const row = cell.parentElement as HTMLTableRowElement
    if (row.classList.contains(NEW_ROW)) return { row: this.sortedRows.length, column: cell.cellIndex }
    const position = this.drawnRows.get(row)
    return position ? { row: position(), column: cell.cellIndex } : undefined
  }

  /** An editable table's body rows, then its empty last row, each cell reading its own mark (`cellMarks()`). */
  private editableBody(): JSX.Element {
    const marks = this.cellMarks()
    return (
      <>
        {this.bodyRows((row, position) => (
          <tr aria-rowindex={this.isLong ? position() + 2 : undefined}>
            <For each={this.dataColumns}>
              {(column, columnIndex) => this.editableCell({ row, rowIndex: position, column, columnIndex, marks })}
            </For>
          </tr>
        ))}
        <tr class={NEW_ROW} aria-label={this.translationForKey("new-row")}>
          <For each={this.dataColumns}>
            {(column, columnIndex) =>
              this.editableCell({ row: undefined, rowIndex: () => this.sortedRows.length, column, columnIndex, marks })
            }
          </For>
        </tr>
      </>
    )
  }

  /**
   * Which cell holds the tab stop, the cursor or the editor, by its place (`cellKey()`):
   * ONE check per move, not one per cell (epic `solid-2-final` P30).
   * - A Solid projection:  a cell reads its own place's mark, so a move runs again only the two cells it changed;
   *   reading `cursor` in every cell ran every drawn cell again.
   * - Before any cursor, the first cell holds the tab stop.
   */
  private cellMarks(): CellMarks {
    return createProjection<CellMarks>((draft) => {
      const cursor = this.cursor
      const key = cursor ? cellKey(cursor.row, cursor.column) : cellKey(0, 0)
      const mark: CellMark = !cursor ? "tab stop" : this.editing === undefined ? "cursor" : "editing"
      for (const old of Object.keys(draft)) if (old !== key) delete draft[old]
      if (draft[key] !== mark) draft[key] = mark
    }, {})
  }

  /**
   * One cell of an editable table:  its value shown, or its editor while it's edited.
   * - In the tab order only while it's the cursor (the first cell, before there is one).
   */
  private editableCell({ row, rowIndex, column, columnIndex, marks }: EditableCell): JSX.Element {
    const type = () => this.columnTypes[columnIndex()] ?? "text"
    const mark = () => marks[cellKey(rowIndex(), columnIndex())]
    const isCursor = () => mark() !== undefined
    const isEditing = () => mark() === "editing"
    const value = () => TableEditing.valueIn(row, column)
    return (
      <td
        class={[TableGrammar.cell(column, type()) || undefined, { [CURSOR]: isCursor() && mark() !== "tab stop" }]}
        tabindex={isCursor() ? 0 : -1}
        aria-readonly={column.readOnly ? "true" : undefined}
      >
        <Show
          when={isEditing()}
          fallback={
            <Show when={type() === "yes-no"} fallback={<>{TableEditing.textFor(column, type(), value())}</>}>
              <input
                type="checkbox"
                class={TICK}
                tabindex="-1"
                checked={!!value()}
                disabled={!!column.readOnly}
                aria-label={column.header ?? column.key}
                onClick={(event) => {
                  event.preventDefault()
                  this.toggle({ row: rowIndex(), column: columnIndex() }, event)
                }}
              />
            </Show>
          }
        >
          {this.editor(column, type())}
        </Show>
        <Show when={row && columnIndex() === this.dataColumns.length - 1}>
          <button
            type="button"
            class={DELETE_ROW}
            tabindex="-1"
            aria-label={this.translationForKey("delete-row")}
            onClick={(event) => this.removeRow(rowIndex(), event)}
          >
            ×
          </button>
        </Show>
      </td>
    )
  }

  /** The editor of the cell being edited:  a field of its column's kind, or a list of its choices. */
  private editor(column: UIT.TableColumn, type: UIT.TableCellType): JSX.Element {
    const focus = (field: HTMLInputElement | HTMLSelectElement) =>
      E.afterSolidUpdate(() => {
        field.focus()
        if (field instanceof HTMLInputElement && field.type === "text") field.setSelectionRange(9999, 9999)
      })
    const draft = (event: Event) => {
      const editing = this.editing
      if (editing) this.editing = { ...editing, draft: (event.target as HTMLInputElement).value }
    }
    if (type === "choice" || type === "link") {
      return (
        <select
          ref={focus}
          class={EDITOR}
          aria-label={column.header ?? column.key}
          onChange={draft}
          onFocusOut={() => this.commitEdit()}
        >
          <option value="" selected={this.editing?.draft === ""} />
          <For each={column.choices ?? []}>
            {(choice, index) => (
              <option value={String(index())} selected={this.editing?.draft === String(index())}>
                {choice.text ?? TableSort.text(choice.value)}
              </option>
            )}
          </For>
        </select>
      )
    }
    return (
      <input
        ref={focus}
        class={EDITOR}
        type={type === "number" ? "number" : type === "date" ? "date" : "text"}
        value={this.editing?.draft ?? ""}
        aria-label={column.header ?? column.key}
        onInput={draft}
        onFocusOut={() => this.commitEdit()}
      />
    )
  }

  /** A click on an editable body cell (not its tick box or button):  the cursor goes there. */
  @E.untracked
  private clickedCell(event: MouseEvent) {
    if (!this.isEditable) return
    const at = this.placeOf(event.target)
    if (!at || (event.target as Element).closest(`.${EDITOR}`)) return
    if (this.editing) this.commitEdit()
    this.cursor = at
  }

  /** A double click on an editable cell opens its editor. */
  @E.on("dblclick")
  protected onDoubleClick(event: MouseEvent) {
    if (!this.isEditable) return
    const at = this.placeOf(event.target)
    if (at) this.startEdit(at)
  }

  /**
   * An editable table's key, if it's one:  true when it took it.
   * - In an editor:  Enter keeps it and goes down (Shift up), Tab keeps it and goes on, Escape puts it back.
   * - On a cell:  arrows, Tab, Home / End move;  Enter or F2 edit (Enter toggles a tick box, as Space does);
   *   Delete or Backspace clears it, with ⌘ / Ctrl its row goes;  any letter starts its editor with that letter.
   */
  @E.untracked
  private editingKey(event: KeyboardEvent): boolean {
    const target = event.target as Element
    if (target.closest?.(`.${EDITOR}`)) return this.editorKey(event)
    const at = this.placeOf(target)
    if (!at) return false
    const type = this.columnTypes[at.column] ?? "text"
    const isMod = event.metaKey || event.ctrlKey
    const move = MOVES[event.key]
    const take = () => {
      event.preventDefault()
      return true
    }
    if (move) {
      this.moveCursor(at, isMod ? { rows: move.rows * 9999, columns: move.columns * 9999 } : move)
      return take()
    }
    if (event.key === UIT.Key.tab) {
      this.moveCursor(at, { rows: 0, columns: event.shiftKey ? -1 : 1 }, "wrap")
      return take()
    }
    if (event.key === UIT.Key.home || event.key === UIT.Key.end) {
      const last = this.dataColumns.length - 1
      const column = event.key === UIT.Key.home ? 0 : last
      this.setCursor({ row: isMod ? (event.key === UIT.Key.home ? 0 : this.sortedRows.length) : at.row, column })
      return take()
    }
    if (type === "yes-no" && (event.key === UIT.Key.enter || event.key === UIT.Key.space)) {
      this.toggle(at, event)
      return take()
    }
    if (event.key === UIT.Key.enter || event.key === "F2") {
      this.startEdit(at)
      return take()
    }
    if (event.key === UIT.Key.delete || event.key === UIT.Key.backspace) {
      if (isMod) this.removeRow(at.row, event)
      else this.clearCell(at, event)
      return take()
    }
    if (event.key.length === 1 && !isMod && !event.altKey && type !== "yes-no") {
      this.startEdit(at, event.key)
      return take()
    }
    return false
  }

  /** A key in the open editor:  see `editingKey()`. */
  private editorKey(event: KeyboardEvent): boolean {
    const at = this.editing?.at
    if (!at) return false
    if (event.key === UIT.Key.escape) {
      this.editing = undefined
      this.focusCursor()
    } else if (event.key === UIT.Key.enter) {
      this.commitEdit(event, { rows: event.shiftKey ? -1 : 1, columns: 0 })
    } else if (event.key === UIT.Key.tab) {
      this.commitEdit(event, { rows: 0, columns: event.shiftKey ? -1 : 1 }, "wrap")
    } else return false
    event.preventDefault()
    event.stopPropagation()
    return true
  }

  /** Open the editor of the cell at `at`, holding `typed` (a key pressed), else what the cell holds. */
  @E.untracked
  private startEdit(at: CellAt, typed?: string) {
    const column = this.dataColumns[at.column]
    if (!column || column.readOnly) return
    const type = this.columnTypes[at.column] ?? "text"
    if (type === "yes-no") return
    const draft = typed ?? TableEditing.draftFor(column, type, this.sortedRows[at.row]?.[column.key])
    this.cursor = at
    this.editing = { at, draft }
  }

  /**
   * Keep what the editor holds:  a `set` of its row, or an `add` from the empty last row, if it changed anything.
   * - Then the cursor moves by `move`, or stays, focused.
   */
  @E.untracked
  private commitEdit(originalEvent?: Event, move?: CursorMove, wrap?: "wrap") {
    const editing = this.editing
    if (!editing) return
    this.editing = undefined
    const { at, draft } = editing
    const column = this.dataColumns[at.column]
    if (column) {
      const type = this.columnTypes[at.column] ?? "text"
      const row = this.sortedRows[at.row]
      const was = row?.[column.key]
      const value = TableEditing.valueFrom(column, type, draft, was)
      if (row && !TableEditing.isSame(value, was))
        this.sendEdits([{ kind: "set", row, key: column.key, value, was }], originalEvent)
      else if (!row && !TableEditing.isSame(value, undefined))
        this.sendEdits([{ kind: "add", values: { [column.key]: value } }], originalEvent)
    }
    if (move) this.moveCursor(at, move, wrap)
    else this.focusCursor()
  }

  /** Turn the tick box at `at` over. */
  @E.untracked
  private toggle(at: CellAt, originalEvent: Event) {
    const column = this.dataColumns[at.column]
    this.setCursor(at)
    if (!column || column.readOnly) return
    const row = this.sortedRows[at.row]
    if (row)
      this.sendEdits(
        [{ kind: "set", row, key: column.key, value: !row[column.key], was: row[column.key] }],
        originalEvent
      )
    else this.sendEdits([{ kind: "add", values: { [column.key]: true } }], originalEvent)
  }

  /** Empty the cell at `at`:  a tick box unticked. */
  @E.untracked
  private clearCell(at: CellAt, originalEvent: Event) {
    const column = this.dataColumns[at.column]
    const row = this.sortedRows[at.row]
    if (!column || column.readOnly || !row) return
    const value = this.columnTypes[at.column] === "yes-no" ? false : undefined
    if (!TableEditing.isSame(value, row[column.key]))
      this.sendEdits([{ kind: "set", row, key: column.key, value, was: row[column.key] }], originalEvent)
  }

  /** Remove the row at `index` (as shown). */
  @E.untracked
  private removeRow(index: number, originalEvent: Event) {
    const row = this.sortedRows[index]
    if (row) this.sendEdits([{ kind: "remove", row }], originalEvent)
  }

  /** A pasted block of cells fills from the cursor, as one `ui-editing`. */
  @E.on("paste")
  protected onPaste(event: ClipboardEvent) {
    if (!this.isEditable || this.editing) return
    const at = this.placeOf(event.target)
    const text = event.clipboardData?.getData("text/plain")
    if (!at || !text) return
    event.preventDefault()
    const edits = TableEditing.pasteEdits({
      rows: this.sortedRows,
      columns: this.dataColumns,
      types: this.columnTypes,
      row: at.row,
      column: at.column,
      cells: TableEditing.cellsOf(text)
    })
    this.sendEdits(edits, event)
  }

  /**
   * Ask for `edits`:  `ui-editing` first;  not cancelled, the table shows them in new `rows`.
   * - Nothing to ask for:  nothing sent.
   */
  @E.untracked
  private sendEdits(edits: readonly UIT.TableEdit[], originalEvent?: Event) {
    if (!edits.length) return
    const detail: UIT.TableEditDetail = { edits, originalEvent }
    if (this.send("ui-editing", detail)) this.rows = TableEditing.applied(this.dataRows ?? [], edits)
  }

  /** Move the cursor from `at` by `move`, kept inside the table (the empty last row counts);  `wrap`:  Tab's way. */
  @E.untracked
  private moveCursor(at: CellAt, move: CursorMove, wrap?: "wrap") {
    const lastRow = this.sortedRows.length
    const lastColumn = this.dataColumns.length - 1
    let row = at.row + move.rows
    let column = at.column + move.columns
    if (wrap && column > lastColumn && row < lastRow) [row, column] = [row + 1, 0]
    if (wrap && column < 0 && row > 0) [row, column] = [row - 1, lastColumn]
    this.setCursor({ row: clamp(row, 0, lastRow), column: clamp(column, 0, lastColumn) })
  }

  /** Put the cursor at `at`, and focus its cell. */
  @E.untracked
  private setCursor(at: CellAt) {
    // the window draws the cursor's row, wherever it is
    this.cursor = at
    this.focusCursor()
  }

  /** Focus the cursor's cell, once it's drawn. */
  @E.untracked
  private focusCursor() {
    E.afterSolidUpdate(() => {
      const at = this.cursor
      if (at) this.cellAt(at)?.focus()
    })
  }

  ////////////////
  // ## Resizing columns (`resizable-columns`)
  //
  // A rows-and-cells table's header cells each draw a handle on their right edge (`UICell`), which asks the table:
  // - dragged, the column follows the pointer, never narrower than its head's words (`TableColumnWidths.leastOf()`);
  //   Escape puts it back
  // - Left / Right on the focused handle step it (Shift:  ten steps);  a double-click fits it to its widest value,
  //   among the rows drawn (`TableColumnWidths.fitOf()`)
  // - each let go, step or fit sends `ui-column-resized` (`TableColumnResizeDetail`), for the page to keep
  // - the width is the table's own, by its head (`resizedColumns`):  the grid's track for that column
  //   (`TableRows.columnTracks()`);  every other column keeps its own, so a column sharing what's left gives up room,
  //   and past the least it narrows to, the table scrolls sideways
  // - it stands while its head's own `width` and `min-width` stay as they were:  a page that hands back the width it
  //   kept, or any other, has the last word
  ////////////////

  /**
   * `:state(resizable-columns)`:  a rows-and-cells table whose columns people resize.  Its cells' boxes fill their
   * columns, never their own `width` (`UITable.css`):  a resized column's track is wider or narrower than that.
   */
  @E.cssState("resizable-columns")
  get resizesColumns(): boolean {
    return !!this.resizableColumns && this.isInRowsMode
  }

  /** Each column resized, by its header cell:  the width it was given, and its head's own widths then. */
  @E.state accessor resizedColumns: ReadonlyMap<Element, ResizedColumn> = new Map()

  /** The width `head`'s column was resized to, in `resized`, while its head's own widths are as they were then. */
  private resizedWidthOf(head: Element, resized: ReadonlyMap<Element, ResizedColumn>): number | undefined {
    const kept = resized.get(head)
    return kept && kept.written === TableRows.writtenWidths(head) ? kept.width : undefined
  }

  /**
   * Where a resize of `head`'s column starts:  its width (the one it was given, else as drawn), and the least it
   * narrows to.
   */
  @E.untracked
  columnSizeOf(head: Element): ColumnSize {
    const least = TableColumnWidths.leastOf(head)
    const width = this.resizedWidthOf(head, this.resizedColumns) ?? TableColumnWidths.widthOf(head)
    return { width: Math.max(width, least), least }
  }

  /** As wide as the table's box:  the most a handle says its column may be (`aria-valuemax`), unless it's wider. */
  @E.untracked
  get boxWidth(): number {
    return Math.round(this.scroller?.clientWidth ?? 0)
  }

  /**
   * Give `head`'s column `width` px (whole, never under `least`);  `undefined` takes the resize back, as Escape does.
   * - `send`, the event that did it:  then says so (`ui-column-resized`).
   */
  @E.untracked
  resizeColumn(head: Element, width: number | undefined, send?: Event) {
    const resized = new Map(this.resizedColumns)
    if (width === undefined) resized.delete(head)
    else resized.set(head, { width: Math.round(width), written: TableRows.writtenWidths(head) })
    this.resizedColumns = resized
    if (send && width !== undefined) this.sendColumnResized(head, Math.round(width), send)
  }

  /** Fit `head`'s column to its widest value among the rows drawn, its head's words too, and say so. */
  @E.untracked
  fitColumn(head: Element, originalEvent: Event) {
    this.resizeColumn(head, TableColumnWidths.fitOf(this.domElement, head), originalEvent)
  }

  /** `ui-column-resized`:  `head`'s column is `width` px now. */
  private sendColumnResized(head: Element, width: number, originalEvent: Event) {
    const detail: UIT.TableColumnResizeDetail = {
      column: TableSort.column(this.domElement, head),
      key: TableSort.key(head),
      width,
      flexible: !!this.fixed && TableRows.isFlexible(head),
      originalEvent
    }
    this.send("ui-column-resized", detail)
  }

  ////////////////
  // ## The scroller
  ////////////////

  /** Shadow scroller's classes, e.g. `top attached short scrolling scroller`. */
  @E.derived
  get scrollerClasses(): string {
    return TableGrammar.scroller((name) => this.scrollerValue(name))
  }

  /** Scrolling or overflowing:  the scroller's height is capped, and it scrolls. */
  get scrollerScrolls(): boolean {
    return TableGrammar.scrolls((name) => this.scrollerValue(name))
  }

  /** The scroller scrolls, either way:  a focusable, named region. */
  get isScrollRegion(): boolean {
    return this.scrollerScrolls || this.isTooWide
  }

  /** The shadow scroller, once drawn (from its `ref`). */
  private scroller: HTMLDivElement | undefined

  /** The shared `resizable` resizes the scroller, which holds the cap and scrolls. */
  protected override resizeBox(drawsNoBox: boolean): HTMLElement {
    return this.scroller ?? super.resizeBox(drawsNoBox)
  }

  /**
   * The table is wider than the scroller:  it doesn't stack, and the scroller scrolls it sideways (`SIDEWAYS`).
   * - Measured (`onReadyToMeasure()`):  whether a table stacks is the sheet's call
   *   (viewport, its own width, tokens), so the width it ends up is the one fact to go on.
   */
  @E.state accessor isTooWide = false

  /**
   * Rows mode's first row, which spans every column:  as wide as the grid's columns, so it grows past the scroller as
   * they do (a column resized, a width handed in), while the scroller stays its size.
   */
  get firstRow(): Element | undefined {
    return this.isInRowsMode ? this.rowElements[0] : undefined
  }

  /**
   * SIDE EFFECT:  follows the sizes of the scroller and the managed table (rows mode:  its first row), once drawn;  the
   * cleanup stops.
   * - Never on a server (an effect's apply):  a static page's wide table spills, as before.
   */
  @E.onChange("isReady", "managedTable", "firstRow")
  protected onReadyToMeasure(isReady: boolean, table: HTMLTableElement | undefined, row: Element | undefined) {
    const box = this.scroller
    if (!isReady || !box) return
    const resizes = new ResizeObserver(() => this.measureWidth())
    resizes.observe(box)
    if (table) resizes.observe(table)
    if (row) resizes.observe(row)
    this.measureWidth()
    return () => resizes.disconnect()
  }

  /** Is the table wider than the scroller?  A pixel of slack:  fractional widths round either way. */
  private measureWidth() {
    const box = this.scroller
    if (box) this.isTooWide = box.scrollWidth > box.clientWidth + 1
  }

  /**
   * Name of the scroller region:  the DOM element's `aria-label`, else the table's `<caption>` text,
   * else the table's own `aria-label`, else the `label` text.
   * - Read in `render()`:  the translated text needs the loaded runtime;
   *   follows `tableRevision` (a new caption or `aria-label`).
   * - The table's own name before `label`:  several tables on a page, each its own region, need names apart.
   */
  private get regionLabel(): string {
    void this.tableRevision
    const table = this.managedTable
    const caption = table?.caption?.textContent?.trim()
    return this.attributes["aria-label"] ?? (caption || table?.ariaLabel || this.translationForKey("label"))
  }

  // `attached` (any edge), `attached-top`, `attached-bottom`, from `attach-to`:
  // the DOM element carries the table's outer margin, so it mirrors the attached scroller's
  // (`UITable.css`:  inside a size container a margin never collapses with the content above).

  /** Attached on any edge:  `:state(attached)`. */
  @E.cssState("attached")
  get isAttached(): boolean {
    return !!this.scrollerValue(ATTACH)
  }

  /** Attached at the top:  `:state(attached-top)`. */
  @E.cssState("attached-top")
  get isAttachedTop(): boolean {
    return this.scrollerValue(ATTACH) === UIT.TOP
  }

  /** Attached at the bottom:  `:state(attached-bottom)`. */
  @E.cssState("attached-bottom")
  get isAttachedBottom(): boolean {
    return this.scrollerValue(ATTACH) === UIT.BOTTOM
  }

  /** Converted value of scroller attribute `name` (`TableGrammar.scroller()`'s). */
  private scrollerValue(name: string): unknown {
    return this.classValue(name as E.AttributeName<typeof tableVocabulary>)
  }
}

/** The vocabulary's attribute getters, typed (see "Attributes" in `UIComponent`). */
export interface UITable extends E.AttributeValues<typeof tableVocabulary> {}

/** What `decorateHeaders()` decorates for. */
type HeaderSort = {
  /** the managed table (or, in rows mode, the DOM element), if any */
  table: Element | undefined
  /** `sortable` */
  isSortable: boolean
  /** sorted column, if any */
  column: number | undefined
  /** its direction, if any */
  direction: UIT.TableSortDirection | undefined
}

/** A column resized (`resizedColumns`). */
type ResizedColumn = {
  /** its width, whole px */
  width: number
  /** its head's own `width` and `min-width` then (`TableRows.writtenWidths()`):  the resize stands while they do */
  written: string
}

/** Where a column's resize starts (`columnSizeOf()`), whole px. */
export type ColumnSize = {
  /** its width now */
  width: number
  /** the least it narrows to:  its head's words */
  least: number
}

/** Tables the element rendered itself (data mode):  never mistaken for an author's. */
const GENERATED = new WeakSet<HTMLTableElement>()

/** Prefix of the class `stack-by` adds to the table:  `stack-by-container`, `stack-by-viewport`. */
const STACK_BY_CLASS = "stack-by-"

/** The scroller's class while the table is too wide for it (`isTooWide`):  `UITable.css` scrolls it sideways. */
const SIDEWAYS = "sideways"

/** The caption box's class. */
const CAPTION = "caption"

/** The shared `font`, whose words `header-font` takes, translated as it is. */
const FONT = "font"

/** The rows-mode grid's column count, on the scroller. */
const COLUMNS_TOKEN = "--_table-columns"

/** A `fixed` rows-mode grid's columns, each one's width, on the scroller. */
const TRACKS_TOKEN = "--_table-tracks"

/**
 * Rows-mode attributes that move columns, headers or an item's cells:  a row's `header` / `footer` and its place among
 * its item's rows (`data-row`), a cell's `columns` and `rows`, widths, `sort` and `search`.
 */
const ROW_ATTRIBUTES = ["header", "footer", "columns", "rows", "data-row", "sort", "search", "width", "min-width"]

/** A cell of an editable table, by its row (as shown;  `sortedRows.length` is the empty last row) and column. */
type CellAt = {
  /** row, as shown */
  row: number
  /** column */
  column: number
}

/** The cell being edited, and its editor's text. */
type CellDraft = {
  /** where */
  at: CellAt
  /** what the editor holds:  a choice's place in `choices` for a `choice` or `link` */
  draft: string
}

/** How far the cursor moves. */
type CursorMove = {
  /** rows down (negative:  up) */
  rows: number
  /** columns on (negative:  back) */
  columns: number
}

/** What `editableCell()` draws. */
type EditableCell = {
  /** the row;  none in the empty last row */
  row: UIT.TableRow | undefined
  /** its place, as shown */
  rowIndex: () => number
  /** the column */
  column: UIT.TableColumn
  /** its place */
  columnIndex: () => number
  /** which cell holds the tab stop, the cursor or the editor (`UITable.cellMarks()`) */
  marks: CellMarks
}

/** What a cell is, when it's more than a cell:  the tab stop before any cursor, the cursor, or the cell edited. */
type CellMark = "tab stop" | "cursor" | "editing"

/** The marked cell's mark, by its place (`cellKey()`);  every other cell has none. */
type CellMarks = Record<string, CellMark>

/** A cell's key in `CellMarks`:  its row and column, as shown. */
function cellKey(row: number, column: number): string {
  return `${row}:${column}`
}

/** The arrow keys' moves. */
const MOVES: Record<string, CursorMove | undefined> = {
  [UIT.Key.arrowUp]: { rows: -1, columns: 0 },
  [UIT.Key.arrowDown]: { rows: 1, columns: 0 },
  [UIT.Key.arrowLeft]: { rows: 0, columns: -1 },
  [UIT.Key.arrowRight]: { rows: 0, columns: 1 }
}

/** `n`, kept between `low` and `high`. */
function clamp(n: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, n))
}

/** An editable table's empty last row's class. */
const NEW_ROW = "new-row"
/** A long table's spacer rows' class:  standing in for the rows not drawn. */
const SPACER = "spacer"

/** A sparkline column's `range` that shares one range across its rows:  the default. */
const SHARED_RANGE = "shared"

/** `<ui-sparkline>`'s range from zero:  bars' and win and loss's. */
const ZERO_RANGE = "zero"

/** How many rows a long body draws at a time:  a table up to that is drawn whole, at once. */
const ROWS_AT_ONCE = 200

/** The cursor cell's class. */
const CURSOR = "cursor"

/** A cell's editor's class. */
const EDITOR = "cell-editor"

/** A `yes-no` cell's tick box's class. */
const TICK = "cell-tick"

/** A row's delete button's class. */
const DELETE_ROW = "delete-row"

/** What a table sheet's page copy is registered as, after its own name:  `table` => `table:page`. */
export const PAGE_COPY = ":page"

/** `lightRulesOf()`'s answers, by the text it was given. */
const lightRules = new Map<string, string>()

/**
 * `css` without its `:host` rules, at any depth (in `@layer`, `@media`, a nested rule):  what styles the light DOM.
 * - For the page copy of a table sheet (`registerPageSheets()`):  `:host` there would match whatever shadow root
 *   adopts it, a Spell view's.
 * - Each text worked out once.
 * - Where there's no `CSSStyleSheet` to read it with, `css` as it is.
 */
export function lightRulesOf(css: string): string {
  const known = lightRules.get(css)
  if (known !== undefined) return known
  if (typeof CSSStyleSheet === "undefined") return css
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(css)
  const prune = (owner: CSSStyleSheet | CSSGroupingRule | CSSStyleRule) => {
    const rules = owner.cssRules
    for (let at = rules.length - 1; at >= 0; at--) {
      const rule = rules[at]!
      if (rule instanceof CSSStyleRule && rule.selectorText.includes(":host")) owner.deleteRule(at)
      else if (rule instanceof CSSGroupingRule || rule instanceof CSSStyleRule) prune(rule)
    }
  }
  prune(sheet)
  const light = Array.from(sheet.cssRules, (rule) => rule.cssText).join("\n")
  lightRules.set(css, light)
  return light
}

/** The heading rows' slot, above the search row (`placeHead()`). */
const HEAD_SLOT = "heading-rows"

/** The search row's class, its cells' and their boxes'. */
const SEARCH_ROW = "search-row"
const SEARCH_CELL = "search-cell"
const SEARCH_BOX = "search"

/** A box's class, and its part beside `search`, while its text is matched on the page. */
const ON_PAGE = "on-page"

/** A cell of the search row:  the columns it covers, and the `search` its box looks in (none:  an empty cell). */
type SearchColumn = {
  /** columns it covers, its heading's `columns` */
  span: number
  /** its heading's `search`, if any */
  key: string | undefined
}
