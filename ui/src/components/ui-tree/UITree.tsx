import { isServer } from "@solidjs/web"
import { For, Show, createMemo, createProjection, type Accessor } from "solid-js"

import { Dragging } from "spell/util/Dragging"
import { PrefStore } from "spell/util/persist/PrefStore"
import { drawnInWindow } from "spell/element/drawnWindow"
import { E, UI } from "spell/ui/core"
import { JSON_CHANGED, JsonChild } from "spell/ui/components/ui-json/JsonChild"
import { treeVocabulary } from "./UITree.en"
import { DEFAULT_ROW_PARTS, type RowPart, type TreeItemData } from "./UITree.types"
import { UITreeItem } from "./UITreeItem"

import treeCSS from "./UITree.css?inline"
import heightsCSS from "spell/ui/elements/SharedHeights.css?inline"
import columnsCSS from "./UITreeColumns.css?inline"

/****************
 * ### `DOMTreeElement`
 * The `<ui-tree>` in the page:  its script API, over its component (`UITree`).
 ****************/
export class DOMTreeElement extends E.DOMElement<UITree> {
  /**
   * Open it so `levels` levels of rows show (`UITree.openTo()`):  in columns, that many columns.
   * - Settles once they show, rows a page adds as their row opens and promised `children` included.
   * - NEVER rejects.
   */
  openTo(levels: number): Promise<void> {
    return this.component?.openTo(levels) ?? Promise.resolve()
  }

  /** Close every row, so only the top rows show (`UITree.closeAll()`). */
  closeAll(): void {
    this.component?.closeAll()
  }

  /** Read the column widths and path kept under its `id` again, as it does as it connects (`UITree.readKept()`). */
  readKept(): void {
    this.component?.readKept()
  }
}

/****************
 * ### `UITree`
 * The component behind `<ui-tree>`:  rows nested in rows (`<ui-tree-item>`s), which open and close,
 * selected one or many at a time.
 * - Its rows are its children, and each row's rows are that row's:  the nesting IS the tree.
 * - Selecting:  a click on a row, or Enter or Space on it.
 *   - `choose="many"` follows the rule every list of ours does (`E.ListSelection`):  Shift takes a range, Command or
 *     Control adds or takes away, over the rows on screen, in their order.
 *   - It asks first, with a cancelable `ui-selecting`:  a page that decides what's selected itself cancels it,
 *     and sets each row's `selected`.
 * - Keys, the tree pattern:  up and down, Home and End (`UI.focus.roving()`);  right opens, then goes in;  left closes,
 *   then goes out.  One tab stop.
 * - `filter`:  only the rows whose words hold it, with the rows they're inside kept open.
 *   It changes no row's `open`.  Rows drawn only once their parent opens can't be found while that's closed.
 * - Plain walks over its light DOM, so 500 rows filter in a few milliseconds.
 * - `openTo(levels)` and `closeAll()`:  open it so that many levels of rows show, as a person would;  in columns,
 *   that many columns.  Rows still to come (`expandable`, promised `children`) are waited for, a level at a time.
 *   - `tools` draws a button for each, "Open 2 levels", "Open 3 levels", "Close all";
 *     `slot="tools"` goes at the end of their line (a filter field, say).
 * - `appearance="columns"`:  a column per level, side by side, as a Mac's Finder shows folders.
 *   - The same rows, nested the same way:  each open row draws the rows inside it as the next column
 *     (`UITreeColumns.css`).
 *   - Selecting a row opens it, and closes every other open row but the ones it's inside:
 *     the open rows are the chain of picks, one a column (a picked row with no rows is open too, drawing none).
 *   - The keys select as they move:  up and down within a column;  right and left to the next and previous column.
 *     Tab and Shift+Tab step down and up too, and out of the rows past the column's ends;  a row's link takes no Tab
 *     of its own.
 *   - `column-titles`:  a title over each column, by level.
 *   - `size`:  each column's width, by level (`E.PaneSizes`, as `<ui-split-panel>` reads its sizes):  px, `em`, a
 *     percent of the box of columns, `auto` to fit the rows it shows (measured, `fitWidths`), `*` for the token's.
 *   - `column-min-width` / `column-max-width`:  every full column stays between the two, however it got its width
 *     (`columnLeastPx`, `columnMostPx`);  the least is 80px without one.
 *   - The line after each column resizes it, as a Mac's Finder's does:  dragged, or its arrow keys;  with Option (Alt),
 *     every column together;  a double-click fits the column to its longest row, with Option every column.
 *     A width set so wins over `size`.  A tree with an `id` remembers them in this browser (the `ui-tree` store,
 *     `widths:<id>`);  one without, until the page reloads.
 *   - `path`:  the ids of each column's pick, from the top;  set it to open a path, read it as people pick.
 *     A tree with an `id` keeps it in the same store (`path:<id>`), and opens it again on a page that sets none.
 *   - Both are read as it connects;  `readKept()` reads them again, for a page that gives a tree on it a new `id`.
 *   - `slot="detail"`:  a pane after the last column, tight against it, showing what's picked (`detailPane()`).
 *     - Drawn only while something is slotted and something is picked;  the tree sets the slotted element's `item`.
 *     - As wide as its content, until its line is dragged (kept with the widths);  the columns make room for it.
 *     - `sticky-detail`:  it stays in view at the box's end while the columns scroll sideways.
 *   - `filter` filters one column:  the last one on screen as the filter starts, so moving about doesn't move it.
 *     After its rows, the matches elsewhere in the tree, at any depth (`otherMatches`):  a click on one opens the
 *     path to it, as do Enter and Space.
 *     - The keys go on into them:  down from the column's last row, up from the first match back to it.
 *     The column's kept pick, which may not match, is dimmed (`unmatched`).  From `items`, it runs the `children` functions to look, waiting for promised ones, but opens no
 *     column.
 *   - `sticky-path`:  the path line above the columns, naming each column's pick;  a click on one picks it again,
 *     keeping the columns after it, and scrolls its column into view.
 *     The selected row's name is in bold;  outer names that would show fewer than about 3 letters fold into one `…`.
 *   - Narrow columns, only with `narrow-before` set (none by default:  the columns keep their widths, and the box
 *     scrolls sideways):  while the columns don't fit the tree's width, the first ones narrow to a strip with their
 *     pick's icon and name, as few as it takes, never the last `narrow-before` nor the selected row's.
 *     On a tree under `SMALL_TREE_PX` (600px) wide, a phone's, while the full columns can't share the room even at
 *     `column-min-width`, more narrow, the selected row's too, down to the last alone:  so the column it opened shows
 *     whole rather than scrolled half out of view.
 *     The pointer or the focus on one draws it whole again, OVER the columns after it, which stay put.
 *     While even the strips don't make room, the full columns share what they leave (`fullColumnMostPx`).
 *   - The box scrolls sideways a column at a time (it snaps), and keeps the selected row's column in view.
 *     Each column scrolls up or down to its pick as the tree opens and as `path` changes, never the page nor the focus.
 *   - `show`:  which parts each row shows (`icon which count chevron`).
 *   - An `expandable` row picked before its rows come shows a spinner in its column (`<ui-loader>`).
 *   - Its rows can be DATA instead:  `items`, a `TreeItemData` list, drawn in its shadow root ("Columns from data").
 *     Or a `<ui-json>` child holding that list (`JsonChild`), as a page writes it, plain JSON (`itemData`);
 *     `items` set wins.  A `<ui-json>` in a named slot (`detail`) isn't read:  it's shown.
 *     For big trees:  a `children` function runs the first time its item opens, and only the open path is drawn.
 *     Each column draws its first rows, then more as its end scrolls near (`drawnInWindow()`, `itemRows()`):
 *     5,000 rows open as fast as 300;  past a few hundred, the rows far from the view are taken down again.
 *     Rows from markup draw themselves, as in every tree:  none builds a shadow root it doesn't show.
 *     - An item `kind: "header"` is the label line over the rows after it, its group (`headerRow()`):  never picked,
 *       selected, counted or a step of `path`;  the arrow keys skip it, and `filter` keeps it only while a row under
 *       it shows.  It sticks, at the column's top under the headers above it and at its bottom over the ones below.
 *     - `groups="accordion"`:  one group open a column (`openHeaderIn()`), kept by the column, its header's click
 *       (Enter, Space) opens another.
 *       Markup has no such row in columns (`band="group"` is `appearance="nav"`'s).
 * - `hide-root`:  the top row draws no row, only the rows inside it, which are the top rows (in columns, the first
 *   column):  a system's name over its parts, say.
 *   - From markup, that row is `display: contents` (`UITreeItem.isHiddenRoot`), always open, and every walk over the
 *     rows steps through it (`rowsIn()`):  never picked, selected, focused, nor a step of `path` or the path line;
 *     the rows inside it are a level less deep (`UITreeItem.depth`).
 *   - From `items`, the top items' `children`, run as a pick would (`topItems`);  with several top rows, each one's
 *     rows in turn.
 * - `ui-settled`:  `ui-changed`'s detail again, once what's selected has stayed put for a moment (the arrow keys stopped).
 * - For subclasses (a `<netlist-columns>` built on it):
 *   - `rowClass(item)`:  class names for a row drawn from `items`, which the subclass's own sheet styles
 *     (`elementSetup.styleSheets`, spread from this one's)
 *   - its tokens and parts:  `UITreeColumns.css`'s header
 * - `sticky-path`:  while it scrolls, one line pinned at its top names the open rows the first row in view is inside.
 *   - Read again on every scroll of whatever scrolls it, before the next paint:  rows know nothing of it.
 *   - Hidden from screen readers:  each row already says how deep it is (`aria-level`), and the keys walk the rows.
 *   - The same line as the columns' path line, drawn by one `renderPath()`.
 ****************/
export class UITree extends E.UIComponent<typeof treeVocabulary> {
  @E.proto static vocabulary = treeVocabulary
  @E.protoMerged static elementSetup: Partial<E.ElementSetup> = {
    styleSheets: { heights: heightsCSS, tree: treeCSS, columns: columnsCSS },
    delegatesFocus: false,
    aria: { role: "tree" },
    DOMElement: DOMTreeElement
  }

  /** The anchor of a Shift range. */
  private readonly selection = new E.ListSelection<UITreeItem>()

  /** Up, down, Home and End over the rows on screen, once it's connected. */
  private roving: ReturnType<typeof UI.focus.roving> | undefined

  /** Its `filter` matches no row. */
  @E.state @E.cssState("no-matches") accessor hasNoMatches = false

  /** It has a `filter`. */
  @E.cssState("filtering")
  get isFiltering(): boolean {
    return !!this.filter
  }

  /** The screen reader's `aria-multiselectable`. */
  @E.aria("multiSelectable")
  get ariaIsMany(): "true" | undefined {
    return this.choose === MANY ? "true" : undefined
  }

  /** The screen reader's `aria-label`. */
  @E.aria("label")
  get ariaName(): string | undefined {
    return this.label
  }

  /** `appearance="columns"`:  a column per level, side by side. */
  @E.cssState("columns")
  get isColumns(): boolean {
    return this.appearance === COLUMNS
  }

  /** `column-titles`, one a level:  none without it. */
  get columnTitleList(): string[] {
    return E.commaList(this.columnTitles)
  }

  /** The title over column `index`, 0 for the top rows':  the last title goes on for every deeper column. */
  titleForColumn(index: number): string | undefined {
    const titles = this.columnTitleList
    return titles[Math.min(index, titles.length - 1)]
  }

  render() {
    return (
      <>
        <Show when={this.tools || this.toolsElement}>{this.toolbar()}</Show>
        <Show when={!this.isColumns} fallback={this.renderColumns()}>
          {this.renderRows()}
        </Show>
      </>
    )
  }

  /** The rows, nested:  every appearance but `columns`. */
  private renderRows() {
    return (
      <>
        {this.renderPath(
          () => this.pathRows,
          (row) => this.scrollToRow(row)
        )}
        <slot />
        <Show when={this.hasNoMatches}>
          <div class="empty" part={this.partForName("empty")}>
            <slot name="empty">{this.translationForKey("noMatches")}</slot>
          </div>
        </Show>
      </>
    )
  }

  /**
   * The path line:  `rows`' names, outermost first, `›` between them, each a click handing `onPick` its row and place.
   * - The outline's `sticky-path`, pinned over the rows;  in columns, a line of its own above them.
   * - `current`:  the place of the row that reads as where you are, the last unless it says.
   *   It's in bold, and never shrinks;  in columns, it's the selected row's column (`.current`).
   * - The outer names give way first:  each shrinks a hundred times more than the one after it.
   *   Those that would show fewer than about 3 letters fold into one `…` (`pathFolded`), its tooltip naming them.
   * - Every name's tooltip is its whole name.
   * - Hidden from screen readers (the class docstring says why).
   */
  private renderPath<Row extends PathRow>(
    rows: () => readonly Row[],
    onPick: (row: Row, index: number, event: MouseEvent) => void,
    current: () => number = () => rows().length - 1
  ) {
    const folded = () => Math.max(0, Math.min(this.pathFolded, current(), rows().length - 1))
    return (
      <Show when={rows().length}>
        <div class="path" part={this.partForName("path")} aria-hidden="true">
          <Show when={folded()}>
            <span
              class="path-row folded"
              part={this.partForName("path-row")}
              title={rows()
                .slice(0, folded())
                .map((row) => row.label)
                .join(PATH_SEPARATOR)}
              onClick={(event: MouseEvent) => onPick(rows()[folded() - 1]!, folded() - 1, event)}
            >
              {FOLDED_NAMES}
            </span>
          </Show>
          <For each={rows().slice(folded())}>
            {(row, at) => {
              const index = () => at() + folded()
              return (
                <>
                  <Show when={index()}>
                    <span class="separator">›</span>
                  </Show>
                  <span
                    class={["path-row", { current: index() === current() }]}
                    part={this.partForName("path-row")}
                    title={row.label}
                    style={{
                      "flex-shrink": index() === current() ? 0 : 100 ** (rows().length - 1 - index()),
                      "min-width": index() === current() ? undefined : this.pathLeastCSS(index())
                    }}
                    onClick={(event: MouseEvent) => onPick(row, index(), event)}
                  >
                    {row.label}
                  </span>
                </>
              )
            }}
          </For>
        </div>
      </Show>
    )
  }

  /** How many of the path line's outer names fold into one `…`:  measured as its names or the tree's width change. */
  @E.state accessor pathFolded = 0

  /** Each of the path line's names' whole width, in px, by place:  measured with `pathFolded`. */
  @E.state({ equals: E.isSameList }) private accessor pathWidths: readonly number[] = []

  /**
   * The narrowest the path line's name at `index` shrinks to, as CSS:  `PATH_LEAST_EM`, or its whole width when it's
   * narrower, so a short name (`pdn`) takes no more room than it draws, and its `›` keeps the same gap as the others.
   */
  private pathLeastCSS(index: number): string | undefined {
    const width = this.pathWidths[index]
    return width === undefined ? undefined : `min(${PATH_LEAST_EM}em, ${Math.floor(width)}px)`
  }

  /** The tree's width, in px, while it has a `sticky-path`:  the path line is measured again as it changes. */
  @E.state accessor treeWidthPx = 0

  /** The path line's names, and the place of the one that reads as where you are:  as one text, empty for none. */
  protected get pathKey(): string {
    if (!this.stickyPath) return ""
    const rows: readonly PathRow[] = this.isColumns ? this.columnPicks : this.pathRows
    if (!rows.length) return ""
    const current = this.isColumns ? this.selectedColumn : rows.length - 1
    return JSON.stringify([rows.map((row) => row.label ?? ""), current])
  }

  /** While it's in the page with a `sticky-path`:  its width, measured as it changes. */
  @E.onChange("isConnected", "stickyPath")
  protected watchTreeWidth(isConnected: boolean, stickyPath: boolean | undefined) {
    if (!isConnected || !stickyPath || isServer) return undefined
    const observer = new ResizeObserver(([entry]) => {
      if (entry) this.treeWidthPx = Math.round(entry.contentRect.width)
    })
    observer.observe(this.domElement)
    return () => observer.disconnect()
  }

  /** The path line's names or the tree's width changed:  how many names fold, worked out before the next paint. */
  @E.onChange("pathKey", "treeWidthPx")
  protected onPathLineChanged(pathKey: string) {
    if (!pathKey || isServer) {
      this.pathFolded = 0
      this.pathWidths = []
      return undefined
    }
    return E.beforeNextPaint(() => this.measurePathFold(pathKey))
  }

  /**
   * How many of the path line's outer names fold into one `…`, so none shows fewer than about 3 letters
   * (`foldedNamesFor()`):  each name measured in the line's font, the current one in its own (bold).
   */
  private measurePathFold(pathKey: string) {
    const line = this.domElement.renderRoot.querySelector<HTMLElement>(".path")
    if (!line) return
    const [labels, current] = JSON.parse(pathKey) as [string[], number]
    const plain = line.querySelector(".path-row:not(.current)") ?? line
    const bold = line.querySelector(".path-row.current") ?? plain
    const plainFont = E.TextMeasure.fontOf(plain)
    const boldFont = E.TextMeasure.fontOf(bold)
    const widthOf = (text: string, font: string) => E.TextMeasure.widthOf(text, font) ?? 0
    const style = getComputedStyle(line)
    const em = parseFloat(style.fontSize) || DEFAULT_EM_PX
    const room =
      line.clientWidth - (parseFloat(style.paddingInlineStart) || 0) - (parseFloat(style.paddingInlineEnd) || 0)
    const widths = labels.map((label, index) => widthOf(label, index === current ? boldFont : plainFont))
    this.pathWidths = widths
    this.pathFolded = foldedNamesFor(widths, {
      current,
      room,
      separator: widthOf("›", plainFont) + 2 * (parseFloat(style.columnGap) || 0),
      folded: widthOf(FOLDED_NAMES, plainFont),
      least: PATH_LEAST_EM * em,
      fewest: PATH_FEWEST_EM * em
    })
  }

  /**
   * `appearance="columns"`:  the columns, in a box that scrolls sideways, with the line after each to size it.
   * - From markup:  the top rows are the first column, and each open row draws the rows inside it as the next,
   *   placed against this box (`UITreeColumns.css`).
   * - From `items`:  every column is drawn here (`itemColumns()`).
   */
  private renderColumns() {
    return (
      <>
        {this.renderPath(
          () => this.columnPicks,
          (_row, index, event) => this.pickFromPath(index, event),
          () => this.selectedColumn
        )}
        <div class="columns">
          <Show when={this.hasItemData} fallback={this.firstColumn()}>
            {this.itemColumns()}
          </Show>
          <Show when={this.hasDetail}>{this.detailPane()}</Show>
          <div class={["column-filler", { titled: this.columnTitleList.length > 0 }]} aria-hidden="true" />
          <For each={this.columnIndexes}>{(column) => this.columnEdge(column)}</For>
          <div class="column-probe" aria-hidden="true" />
          <div class="narrow-probe" aria-hidden="true" />
        </div>
      </>
    )
  }

  /** From markup:  the top rows, as the first column. */
  private firstColumn() {
    return (
      <div
        class={["column", { narrow: this.isNarrowColumn(0), peek: this.isPeekColumn(0) }]}
        part={this.isNarrowColumn(0) ? this.partForName("narrow-column") : undefined}
        style={{ width: this.columnWidthCSS(0), "margin-inline-end": this.peekMarginCSS(0) }}
      >
        <Show when={this.titleForColumn(0)}>
          {(title) => (
            <div class="column-title" part={this.partForName("column-title")} aria-hidden="true">
              {title()}
            </div>
          )}
        </Show>
        <slot />
        <Show when={this.hasNoMatches && !this.hasOtherMatches && this.filteredRowsParent === this.domElement}>
          <div class="empty" part={this.partForName("empty")}>
            <slot name="empty">{this.translationForKey("noMatches")}</slot>
          </div>
        </Show>
        <Show when={!!this.filter && this.filteredColumn === 0}>{this.matchList()}</Show>
      </div>
    )
  }

  ////////////////
  // ## Rows
  ////////////////

  /** The rows directly under `parent`:  with `hide-root`, a hidden top row's rows in its place (`isHiddenRoot`). */
  private rowsIn(parent: Element): UITreeItem[] {
    // one read of `hide-root`, not one a row:  a walk over every row tracks as few sources as it can
    const hidesRows = parent === this.domElement && !!this.hideRoot
    const rows: UITreeItem[] = []
    for (const child of parent.children) {
      const { component } = child as E.DOMElement
      if (!(component instanceof UITreeItem)) continue
      if (hidesRows) rows.push(...this.rowsIn(child))
      else rows.push(component)
    }
    return rows
  }

  /** Is `element` a hidden top row (`hide-root`, `UITreeItem.isHiddenRoot`)? */
  private isHiddenRow(element: Element | null): boolean {
    return !!element && element.parentElement === this.domElement && !!this.hideRoot
  }

  /** The element `row`'s column of rows hangs from:  its parent row's, or, for a top row, the tree. */
  private rowsParentOf(row: UITreeItem): Element | null {
    const parent = row.domElement.parentElement
    return this.isHiddenRow(parent) ? this.domElement : parent
  }

  /** The rows on screen, in their order. */
  private get rowsOnScreen(): UITreeItem[] {
    const walk = (parent: Element): UITreeItem[] =>
      this.rowsIn(parent).flatMap((row) =>
        row.isFilteredOut ? [] : [row, ...(row.showsRows ? walk(row.domElement) : [])]
      )
    return walk(this.domElement)
  }

  /** Every row, on screen or not, in its order. */
  private get allRows(): UITreeItem[] {
    const walk = (parent: Element): UITreeItem[] => this.rowsIn(parent).flatMap((row) => [row, ...walk(row.domElement)])
    return walk(this.domElement)
  }

  /** The row `event` happened on:  the innermost, whatever it went through. */
  private rowOf(event: Event): UITreeItem | undefined {
    for (const target of event.composedPath()) {
      if (target === this.domElement) return undefined
      const { component } = target as E.DOMElement
      if (component instanceof UITreeItem) return component
    }
    return undefined
  }

  ////////////////
  // ## Selecting
  ////////////////

  /**
   * A row was clicked.  A button in its `actions`, or a link, is that control's click.
   * - A link in a column view's row's words:  the focus goes to the row all the same, so Tab and the arrows go on
   *   from it, as from a row clicked anywhere else.
   */
  @E.on("click")
  protected onClicked(event: MouseEvent) {
    const row = this.rowOf(event)
    if (!row || isMatchClick(event)) return
    if (E.OwnControls.isClicked(event, { upTo: row.domElement })) {
      const target = event.composedPath()[0]
      if (this.isColumns && target instanceof Element && this.rowWordsHolding(target) === row) this.focusRow(row)
      return
    }
    this.roving?.focus(this.roving.items.indexOf(row.domElement))
    this.activate(row, event)
  }

  /**
   * `row` was clicked, or Enter or Space pressed on it;  in a column view, a key moved onto it too.
   * - `keepsInside`:  a column view keeps the columns after it open, as when a key goes back to it.
   */
  private activate(row: UITreeItem, event: MouseEvent | KeyboardEvent, { keepsInside = false } = {}) {
    if (row.group) {
      if (this.isColumns) this.openColumnOf(row, event, keepsInside)
      else row.disclosure.toggle(event)
      return
    }
    const value = row.valueOrLabel
    const path = this.isColumns ? [...this.rowsAround(row), row].map((each) => each.valueOrLabel) : undefined
    if (!this.send("ui-selecting", { item: row.domElement, value, path, originalEvent: event })) return
    if (this.isColumns) this.openColumnOf(row, event, keepsInside)
    const rows = this.rowsOnScreen.filter((each) => !each.group)
    const selected = this.allRows.filter((each) => each.selected)
    const next = new Set(
      this.choose === MANY ? this.selection.clicked(row, { items: rows, selected, keys: event }) : [row]
    )
    for (const each of this.allRows) {
      if (!!each.selected !== next.has(each)) each.selected = next.has(each)
    }
    const values = this.allRows.filter((each) => next.has(each)).map((each) => each.valueOrLabel)
    const detail = { value, values, item: row.domElement, path, originalEvent: event }
    this.send("ui-changed", detail)
    this.settleSoon(detail)
  }

  /** A `ui-settled` waiting for what's selected to stay put. */
  private settleTimer: ReturnType<typeof E.after> | undefined

  /** `ui-settled`, with `detail`, once nothing else is selected for `SETTLE_SECONDS`. */
  private settleSoon(detail: object) {
    this.settleTimer?.cancel()
    this.settleTimer = E.after(SETTLE_SECONDS, () => {
      this.settleTimer = undefined
      this.send("ui-settled", detail)
    })
  }

  ////////////////
  // ## Columns
  ////////////////

  /**
   * `appearance="columns"`:  `row` is picked, so the rows inside it become the next column.
   * - It opens, though it has no rows:  `open` marks each column's pick, the earlier ones drawn grey.
   * - Every other open row closes, but the ones it's inside, and with `keepsInside`, the ones inside it.
   * - Then the box scrolls to its end, so the newest column is in view.
   */
  private openColumnOf(row: UITreeItem, event?: Event, keepsInside = false) {
    const chain = new Set(this.rowsAround(row))
    chain.add(row)
    for (const each of this.allRows) {
      const isKept = chain.has(each) || (keepsInside && row.domElement.contains(each.domElement))
      if (each.isOpen && !isKept) each.disclosure.close(event)
    }
    row.disclosure.open(event)
    if (!keepsInside) this.showNewestColumn()
    this.openPath = this.openChain.map((each) => each.valueOrLabel)
    this.keepPath()
    if (this.filter) this.applyFilter()
  }

  /**
   * The ids of each column's pick, from the top:  the `path` property.
   * - From `items`, it's the one fact the columns are drawn from.
   * - From markup, the rows' `open` is:  a pick writes it here, and a page that sets it opens those rows.
   */
  get openPath(): readonly string[] {
    const given = this.pathGiven
    if (this.pathRead && this.pathRead.given === given) return this.pathRead.ids
    const ids = pathIds(given)
    this.pathRead = { given, ids }
    return ids
  }
  set openPath(next: readonly string[]) {
    this.pathGiven = next
  }

  /**
   * `path` as it was set:  an array, JSON text (read as one by the attribute), or any other list, e.g. a Spell list.
   * - Read through `openPath`, which turns a list that isn't an array into one (I20).
   */
  @E.controlled("path") accessor pathGiven: unknown = []

  /** `path` as last read, and its ids:  a list that isn't an array reads as the same array till it's set again. */
  private pathRead?: { given: unknown; ids: readonly string[] }

  /** From markup:  a page set `path`, so open its rows, and select the last, as a pick would, sending nothing. */
  @E.onChange("openPath", "isReady", "rowsVersion")
  protected onPathChanged(path: readonly string[]) {
    if (!this.isColumns || this.hasItemData || !this.isReady || !this.isControlledByPage("pathGiven")) return
    if (
      E.isSameList(
        path,
        this.openChain.map((each) => each.valueOrLabel)
      )
    )
      return
    const rows: UITreeItem[] = []
    for (const id of path) {
      const row = this.rowsIn(rows.at(-1)?.domElement ?? this.domElement).find((each) => each.valueOrLabel === id)
      if (!row) break
      rows.push(row)
    }
    const last = rows.at(-1)
    if (!last) return
    for (const each of this.allRows) {
      if (each.isOpen && !rows.includes(each)) each.disclosure.close()
      if (!!each.selected !== (each === last)) each.selected = each === last
    }
    for (const row of rows) row.disclosure.open()
    this.showNewestColumn()
    // its rows may come after `path`:  each pick in view once they open (I13)
    this.showRowPicks()
  }

  /** The open rows, outermost first, one a level:  each column's pick, the last one the newest. */
  private get openChain(): UITreeItem[] {
    void this.rowsVersion
    const chain: UITreeItem[] = []
    for (let level: Element = this.domElement; ;) {
      const open = this.rowsIn(level).find((row) => row.isOpen)
      if (!open) return chain
      chain.push(open)
      level = open.domElement
    }
  }

  /** The columns on screen, by level:  the top rows', then one for each pick with rows inside it. */
  get columnIndexes(): number[] {
    if (!this.isColumns) return []
    const count = this.hasItemData ? this.columnLists.length : 1 + this.openChain.filter((row) => row.canOpen).length
    return Array.from({ length: count }, (_, index) => index)
  }

  /** Bumped as rows come, go or connect:  the chain is read again. */
  @E.state private accessor rowsVersion = 0

  /** A row connected, maybe after the tree drew:  what's read from the rows is read again (`UITreeItem.onConnect()`). */
  rowConnected() {
    this.rowsVersion++
  }

  /** The rows `row` is inside, outermost first. */
  private rowsAround(row: UITreeItem): UITreeItem[] {
    const around: UITreeItem[] = []
    for (let at = row.domElement.parentElement; at && at !== this.domElement; at = at.parentElement) {
      const { component } = at as E.DOMElement
      if (component instanceof UITreeItem && !this.isHiddenRow(at)) around.unshift(component)
    }
    return around
  }

  /** The rows in the same column as `row`, on screen:  its parent's, or the top rows. */
  private rowsBeside(row: UITreeItem): UITreeItem[] {
    const parent = this.rowsParentOf(row)
    return parent ? this.rowsIn(parent).filter((each) => !each.isFilteredOut) : [row]
  }

  /** Scroll the columns' box to its end, once the newest column is drawn. */
  private showNewestColumn() {
    if (isServer) return
    E.beforeNextPaint(() => {
      const box = this.domElement.renderRoot.querySelector<HTMLElement>(".columns")
      if (!box) return
      const isRightToLeft = getComputedStyle(box).direction === "rtl"
      const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches
      box.scrollTo({
        left: isRightToLeft ? -box.scrollWidth : box.scrollWidth,
        behavior: isStill ? "instant" : "smooth"
      })
    })
  }

  ////////////////
  // ## Opening to a depth
  ////////////////

  /**
   * `tools`:  a line of buttons above the rows, "Open 2 levels", "Open 3 levels" and "Close all" (`openTo()`,
   * `closeAll()`), as the old netlist viewer's side bar has;  Spell UI's mini basic buttons.
   * - Then the `tools` slot, at the line's end:  a filter field, say.  Slotted alone, without `tools`, it draws the
   *   line too.
   * - The buttons scroll sideways rather than wrap;  the slot drops to a line of its own when there's no room.
   */
  private toolbar() {
    return (
      <div class="tools" part={this.partForName("tools")}>
        <Show when={this.tools}>
          <div class="tool-buttons">
            <For each={OPEN_LEVELS}>
              {(levels) => (
                <ui-button
                  part={this.partForName("tool")}
                  size="mini"
                  appearance="basic"
                  onClick={(event: MouseEvent) => this.startOpening(levels, event)}
                >
                  {this.translationForKey("openLevels", { levels })}
                </ui-button>
              )}
            </For>
            <ui-button
              part={this.partForName("tool")}
              size="mini"
              appearance="basic"
              onClick={(event: MouseEvent) => this.closeAll(event)}
            >
              {this.translationForKey("closeAll")}
            </ui-button>
          </div>
        </Show>
        <Show when={this.toolsElement}>
          <slot name={this.slotForName("tools")} />
        </Show>
      </div>
    )
  }

  /** The element slotted as `tools`:  the first child with that `slot`, followed as children come and go. */
  @E.watches({ childList: true })
  get toolsElement(): Element | undefined {
    return this.childInSlot("tools")
  }

  /** Its first child in slot `slot` (by its translated name), else `undefined`. */
  private childInSlot(slot: "detail" | "tools"): Element | undefined {
    if (isServer) return undefined
    const name = this.slotForName(slot)
    for (const child of this.domElement.children) if (child.getAttribute("slot") === name) return child
    return undefined
  }

  /** `openTo(levels)`, not waited for:  a failure only warned about. */
  private startOpening(levels: number, event?: Event) {
    void this.openTo(levels, event).catch((error) => E.Warnings.warn("<ui-tree>", "opening failed:", error))
  }

  /**
   * Open the tree so `levels` levels of rows show:  `openTo(2)`, the top rows and the rows inside them.
   * - In the outline, every row less deep than that opens, and every deeper one closes, as a person would
   *   (`ui-opening` / `ui-closing`, each cancelable).
   * - In columns, `levels` columns show:  each column's pick stays, and where a column has none, its first row that
   *   holds rows is picked;  the last of them is selected, as a click would (`ui-selecting`, `ui-changed`).
   * - A level at a time:  rows still to come are waited for, then opened in turn.
   *   - an `expandable` row's, which a page adds as it opens
   *   - from `items`, a promised `children` list:  meanwhile the path so far is picked, its column a spinner
   * - Settles once every level asked shows, or as deep as the tree goes;  a newer `openTo()` stops it.
   * - `openTo(1)`:  only the top rows, `closeAll()`.
   */
  openTo(levels: number, originalEvent?: Event): Promise<void> {
    const depth = Math.max(1, Math.floor(levels))
    const open = ++this.opens
    for (const stop of [...this.openWaits]) stop()
    if (this.isColumns) return this.openColumnsTo(depth, open, originalEvent)
    return this.openRowsTo(this.domElement, depth, open, originalEvent)
  }

  /**
   * Close every row, so only the top rows show.
   * - In columns:  back to the first column, nothing picked, with no `ui-changed` (nothing new is selected).
   */
  closeAll(originalEvent?: Event) {
    this.startOpening(1, originalEvent)
  }

  /** Counts each `openTo()`, so one waiting for rows stops once a newer one starts. */
  private opens = 0

  /** Each wait for rows to come (`whenRowsCome()`):  called, it stops waiting. */
  private readonly openWaits = new Set<() => void>()

  /**
   * `openTo()` in the outline, from `parent` down:  rows less deep than `depth - 1` open, deeper ones close.
   * - Rows in the page are opened at once;  an `expandable` row's rows are waited for, then opened in turn.
   */
  private async openRowsTo(parent: Element, depth: number, open: number, event?: Event): Promise<void> {
    const waits: Promise<void>[] = []
    for (const row of this.rowsIn(parent)) {
      if (!row.canOpen) continue
      const opens = row.depth < depth - 1
      if (opens) row.disclosure.open(event)
      else row.disclosure.close(event)
      if (this.rowsIn(row.domElement).length) waits.push(this.openRowsTo(row.domElement, depth, open, event))
      else if (opens && row.isOpen) {
        waits.push(
          this.whenRowsCome(row, open).then((hasCome) => {
            if (hasCome) return this.openRowsTo(row.domElement, depth, open, event)
          })
        )
      }
    }
    await Promise.all(waits)
  }

  /** `openTo()` in columns:  `columns` columns, keeping each column's pick, else its first row that holds rows. */
  private async openColumnsTo(columns: number, open: number, event?: Event): Promise<void> {
    if (this.hasItemData) return this.openItemColumnsTo(columns, open, event)
    const chain: UITreeItem[] = []
    for (let parent: Element = this.domElement; chain.length < columns - 1;) {
      const rows = this.rowsIn(parent).filter((row) => !row.isFilteredOut)
      const row = rows.find((each) => each.isOpen && each.canOpen) ?? rows.find((each) => each.canOpen)
      if (!row) break
      chain.push(row)
      // an `expandable` row with more columns to go:  the path so far opens, its column a spinner, until its rows come
      if (chain.length < columns - 1 && !this.rowsIn(row.domElement).length) {
        this.openPicks(chain, event)
        if (!row.isOpen || !(await this.whenRowsCome(row, open))) return
      }
      parent = row.domElement
    }
    if (chain.length) return this.openPicks(chain, event)
    for (const row of this.allRows) {
      if (row.isOpen) row.disclosure.close(event)
      if (row.selected) row.selected = false
    }
    this.openPath = []
    this.keepPath()
  }

  /** Open every row of `chain`, and select its last, as a click would. */
  private openPicks(chain: readonly UITreeItem[], event?: Event) {
    for (const row of chain) row.disclosure.open(event)
    const last = chain.at(-1)
    if (last) this.activate(last, event instanceof MouseEvent ? event : new MouseEvent("click"))
  }

  /**
   * `openTo()` in columns from `items`:  the path to `columns` columns, its last pick selected, as a click would.
   * - A promised `children` list with more columns to go:  the path so far is picked, its column a spinner, until the
   *   list comes;  then it goes on.
   */
  private async openItemColumnsTo(columns: number, open: number, event?: Event): Promise<void> {
    const path: string[] = []
    const click = event ?? new MouseEvent("click")
    let last: TreeItemData | undefined
    let pickedAt = -1
    let list: readonly TreeItemData[] | undefined = this.topItems
    while (list && path.length < columns - 1) {
      const depth = path.length
      const shown = this.shownIn(list, depth)
      const item =
        shown.find((each) => each.id === this.openPath[depth] && this.hasChildren(each)) ??
        shown.find((each) => this.hasChildren(each))
      if (!item) break
      path.push(item.id)
      last = item
      list = this.childrenOf(item)
      if (list || path.length >= columns - 1) continue
      this.pickItem(item, depth, click, { path: [...path] })
      pickedAt = depth
      if (!E.isSameList(this.openPath, path)) return
      await this.childrenOfItem.get(item)
      if (open !== this.opens || !E.isSameList(this.openPath, path)) return
      list = this.childrenOf(item)
    }
    if (!last) {
      if (this.openPath.length && this.requestChange("pathGiven", [], () => true)) this.keepPath()
      return
    }
    if (pickedAt !== path.length - 1) this.pickItem(last, path.length - 1, click, { path })
  }

  /**
   * Wait for `row`'s rows to come, each ready:  an `expandable` row, which a page fills as it opens.
   * - `false`:  a newer `openTo()` started, or the row closed or left the page, first.
   */
  private async whenRowsCome(row: UITreeItem, open: number): Promise<boolean> {
    const parent = row.domElement
    const rows = () => [...parent.children].filter((child) => child.localName === parent.localName) as E.DOMElement[]
    if (!rows().length) {
      const hasCome = await new Promise<boolean>((resolve) => {
        const finish = (has: boolean) => {
          observer.disconnect()
          this.openWaits.delete(stop)
          resolve(has)
        }
        const stop = () => finish(false)
        // oxlint-disable-next-line spell-ui/no-mutation-observer -- watches a row, another element, only until its rows come
        const observer = new MutationObserver(() => {
          if (rows().length) finish(true)
        })
        observer.observe(parent, { childList: true })
        this.openWaits.add(stop)
      })
      if (!hasCome) return false
    }
    await Promise.all(rows().map((each) => each.ready))
    return open === this.opens && row.isOpen && parent.isConnected
  }

  ////////////////
  // ## Keys
  ////////////////

  /** Is it in the page, with the runtime there to rove with? */
  protected get canRove(): boolean {
    return this.isReady && this.isConnected && !this.hasItemData
  }

  /** The keys, while it's in the page:  the rows are read again on each press. */
  @E.onChange("canRove")
  protected onCanRoveChanged(canRove: boolean) {
    if (!canRove) return
    this.roving = UI.focus.roving({
      container: this.domElement,
      items: () => this.rowsOnScreen.map((row) => row.domElement),
      orientation: "vertical",
      wrap: false,
      activeIndex: Math.max(
        0,
        this.rowsOnScreen.findIndex((row) => row.selected)
      )
    })
    return () => {
      this.roving?.detach()
      this.roving = undefined
    }
  }

  /**
   * The rows on screen, while it roves:  a row opened, closed or filtered changes them.
   * - A NEW list on each change, so `onRowsShownChanged()` runs on every one.
   */
  protected get rowsShown(): readonly UITreeItem[] {
    void this.rowsVersion
    return this.canRove ? this.rowsOnScreen : []
  }

  /**
   * Rows came on screen, or left it:  each one shown gets its `tabindex`, so a page's script can `focus()` it.
   * - The tab stop stays on its row (`RovingTabindex.refresh()`).
   */
  @E.onChange("rowsShown", { defer: true })
  protected onRowsShownChanged() {
    this.roving?.refresh()
  }

  /** Right, left, Enter and Space;  the rest are `UI.focus.roving()`'s. */
  @E.on("keydown")
  protected onKeyDown(event: KeyboardEvent) {
    const match = matchBoxOf(event)
    if (match) return this.onMatchKeyDown(event, match)
    if (this.hasItemData) return this.onItemKeyDown(event)
    const row = this.rowOf(event)
    if (!row || event.target !== row.domElement) return
    const handled = this.keyActions(row)[event.key]?.(event)
    if (handled === false) return
    if (handled !== undefined) event.preventDefault()
  }

  /** What each key does on `row`;  `false`:  it did nothing, so leave the key alone. */
  private keyActions(row: UITreeItem): Record<string, (event: KeyboardEvent) => unknown> {
    const select = (event: KeyboardEvent) => this.activate(row, event)
    if (this.isColumns) return { Enter: select, " ": select, ...this.columnKeyActions(row) }
    return {
      Enter: select,
      " ": select,
      ArrowRight: () => {
        if (!row.canOpen) return false
        if (!row.showsRows) row.disclosure.open()
        else this.focusRow(this.rowsIn(row.domElement).find((each) => !each.isFilteredOut))
        return true
      },
      ArrowLeft: (): unknown => {
        if (row.isOpen && row.canOpen) return row.disclosure.close()
        const parent = row.domElement.parentElement as E.DOMElement | null
        const up = parent?.component
        if (up instanceof UITreeItem && !this.isHiddenRow(parent)) return this.focusRow(up) ?? true
        return false
      }
    }
  }

  /**
   * `appearance="columns"`:  the keys select as they move, before `UI.focus.roving()` sees them, as a Mac's Finder's do.
   * - Up, down, Home and End:  within `row`'s column, selecting the row they land on, which opens its column.
   * - The key toward the next column:  into it, onto the row picked there before, else its first.
   * - The other:  back to the row it's inside, the columns after it kept.
   * - Right to left, the columns go leftward, and so do those two keys.
   * - Tab and Shift+Tab:  as down and up, to the next and previous row;  past the column's last row, or before its
   *   first, out of the rows, to the page's next or previous tab stop (`leaveRows()`).
   */
  private columnKeyActions(row: UITreeItem): Record<string, (event: KeyboardEvent) => unknown> {
    const column = this.rowsBeside(row)
    const at = column.indexOf(row)
    const pick = (next: UITreeItem | undefined, event: KeyboardEvent, keepsInside = false) => {
      if (!next) return false
      this.focusRow(next)
      this.activate(next, event, { keepsInside })
      return true
    }
    const moveTo = (index: number, event: KeyboardEvent) => {
      const next = column[Math.max(0, Math.min(column.length - 1, index))]
      return next === row ? true : pick(next, event)
    }
    const goIn = (event: KeyboardEvent) => {
      if (!row.showsRows) return false
      const inside = this.rowsIn(row.domElement).filter((each) => !each.isFilteredOut)
      return pick(inside.find((each) => each.isOpen) ?? inside[0], event, true)
    }
    const goOut = (event: KeyboardEvent) => pick(this.rowsAround(row).at(-1), event, true)
    const isRightToLeft = getComputedStyle(this.domElement).direction === "rtl"
    // the filtered column's last row:  down goes on into the matches elsewhere in the tree
    const isLastFiltered = at === column.length - 1 && this.rowsParentOf(row) === this.filteredRowsParent
    return {
      ArrowDown: (event) => (isLastFiltered && this.focusMatch(0)) || moveTo(at + 1, event),
      ArrowUp: (event) => moveTo(at - 1, event),
      Home: (event) => moveTo(0, event),
      End: (event) => moveTo(column.length - 1, event),
      ArrowRight: isRightToLeft ? goOut : goIn,
      ArrowLeft: isRightToLeft ? goIn : goOut,
      Tab: (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return false
        const next = at + (event.shiftKey ? -1 : 1)
        return next < 0 || next >= column.length ? this.leaveRows(row.domElement, !event.shiftKey) : moveTo(next, event)
      }
    }
  }

  /**
   * Tab past a column's last row, or Shift+Tab before its first:  the focus leaves `row` for the page's next tab stop
   * that isn't in a row's words (`rowWordsHolding()`), `isForward` or back;  none:  it just leaves.
   * - The browser's own Tab would stop on the row's link first.
   */
  private leaveRows(row: HTMLElement, isForward: boolean): true {
    const all = UI.focus.focusables(row.ownerDocument)
    const at = all.indexOf(row)
    const after = isForward ? all.slice(at + 1) : all.slice(0, Math.max(0, at)).reverse()
    const next = at < 0 ? undefined : after.find((element) => !this.rowWordsHolding(element))
    if (next) next.focus()
    else row.blur()
    return true
  }

  /**
   * The markup row `element` is in the words of (its `label` or `icon`), not the row itself;  `undefined` for none.
   * - Followed out through shadow roots:  a link's `<a>` is in its `<ui-link>`'s.
   */
  private rowWordsHolding(element: Element): UITreeItem | undefined {
    let node: Element = element
    while (node !== this.domElement) {
      const parent = node.parentElement ?? (node.getRootNode() as Partial<ShadowRoot>).host
      if (!parent) return undefined
      const { component } = parent as E.DOMElement
      if (component instanceof UITreeItem) return node.slot === "label" || node.slot === "icon" ? component : undefined
      node = parent
    }
    return undefined
  }

  /** Move the focus to `row`. */
  private focusRow(row: UITreeItem | undefined) {
    if (row) this.roving?.focus(this.roving.items.indexOf(row.domElement))
  }

  ////////////////
  // ## Column widths
  ////////////////

  /**
   * `size`, read:  each column's size by level, the last going on for every deeper column.
   * - `undefined` for `*`, or an entry that isn't a size (warned about):  that column takes `--ui-tree-column-width`.
   */
  @E.derived({ equals: E.isSameList })
  get columnSizes(): readonly (E.PaneSize | undefined)[] {
    return E.commaList(this.size).map((entry) => E.PaneSizes.sizeFor(entry, { source: "<ui-tree size>" }))
  }

  /** Column `index`'s `size`:  `undefined` for the token's width. */
  sizeOfColumn(index: number): E.PaneSize | undefined {
    const sizes = this.columnSizes
    return sizes.length ? sizes[Math.min(index, sizes.length - 1)] : undefined
  }

  /**
   * `column-min-width`, in px:  the narrowest a full column is drawn, however it got its width;  none:  80.
   * - Read as one `size` entry is:  px, `em`, `rem`, or a percent of the box of columns.
   * - While the columns don't fit even at this width, they scroll sideways:  they never shrink past it.
   */
  @E.derived
  get columnLeastPx(): number {
    return this.lengthPxOf(this.columnMinWidth, "<ui-tree column-min-width>") ?? MIN_COLUMN_PX
  }

  /**
   * `column-max-width`, in px, never under `columnLeastPx`:  the widest a full column is drawn;  none:  `Infinity`.
   * - `size="auto"` fits a column to its rows up to it (none:  three times the token's width).
   */
  @E.derived
  get columnMostPx(): number {
    const most = this.lengthPxOf(this.columnMaxWidth, "<ui-tree column-max-width>")
    return most === undefined ? Infinity : Math.max(this.columnLeastPx, most)
  }

  /** `width` px, held between `columnLeastPx` and `columnMostPx`. */
  private clampColumnPx(width: number): number {
    return Math.max(this.columnLeastPx, Math.min(this.columnMostPx, width))
  }

  /**
   * A column width given as CSS, held between `column-min-width` and `column-max-width`, as CSS.
   * - Those two in their own units (`lengthCSSOf()`):  an `em` is the columns' own from the first frame, where
   *   `columnLeastPx` takes one as 16px until it's measured (`12em` drew a 13px tree's columns 192px wide for a frame,
   *   then 156px).
   */
  private clampColumnCSS(width: string): string {
    const least = this.lengthCSSOf(this.columnMinWidth, "<ui-tree column-min-width>") ?? `${MIN_COLUMN_PX}px`
    const most = this.lengthCSSOf(this.columnMaxWidth, "<ui-tree column-max-width>")
    // `clamp()`'s least wins over its most, as `columnMostPx` is never under `columnLeastPx`
    return most === undefined ? `max(${least}, ${width})` : `clamp(${least}, ${width}, ${most})`
  }

  /** One `size` entry given as text, as CSS:  `em` and `rem` as given, else in px;  `undefined` as `lengthPxOf()`. */
  private lengthCSSOf(text: string | undefined, source: string): string | undefined {
    if (!text) return undefined
    const size = E.PaneSizes.sizeFor(String(text), { source })
    if (!size || E.PaneSizes.isAuto(size)) return undefined
    return size.units === "em" || size.units === "rem" ? `${size.value}${size.units}` : `${this.fixedSizePxOf(size)}px`
  }

  /** One `size` entry given as text, in px;  `undefined` for none, `auto` or one that isn't a size (warned about). */
  private lengthPxOf(text: string | undefined, source: string): number | undefined {
    if (!text) return undefined
    const size = E.PaneSizes.sizeFor(String(text), { source })
    return size && !E.PaneSizes.isAuto(size) ? this.fixedSizePxOf(size) : undefined
  }

  /** A `size` that isn't `auto`, in px:  px, `em`, `rem`, or a percent of the box of columns. */
  private fixedSizePxOf(size: E.PaneSize): number {
    if (size.units === "%") return (this.boxWidthPx * size.value) / 100
    if (size.units === "em") return size.value * this.emPx
    if (size.units === "rem") return size.value * this.remPx
    return size.value
  }

  /**
   * Each column's width by level, in px, as a person dragged it:  `undefined` for one left as `size` says.
   * - Kept under the tree's `id`, when it has one (`keepWidths()`).
   */
  @E.state({ equals: E.isSameList }) accessor columnWidths: readonly (number | undefined)[] = []

  /** The width an Option-drag gave every column, in px:  a column's own drag still wins. */
  @E.state accessor everyColumnWidth: number | undefined = undefined

  /** Each `size="auto"` column's width by level, in px:  what its rows need, measured as they draw (`fitKey`). */
  @E.state({ equals: E.isSameList }) accessor fitWidths: readonly (number | undefined)[] = []

  /** Column `index`'s width as a person dragged it, in px:  its own drag, else an Option-drag's;  else `undefined`. */
  private draggedWidthOf(index: number): number | undefined {
    return this.columnWidths[index] ?? this.everyColumnWidth
  }

  /**
   * Column `index`'s width, as CSS:  a narrow strip's (`narrowColumns`), else its full width (`fullWidthCSS()`).
   * - A narrow one under the pointer is drawn whole (`peekColumn`), over the columns after it.
   */
  columnWidthCSS(index: number): string {
    if (this.isNarrowColumn(index)) return NARROW_WIDTH
    return this.fullWidthCSS(index, { isShared: !this.isPeekColumn(index) })
  }

  /**
   * The room column `index` takes in the row of columns, as CSS:  a strip's when it's narrow, though drawn whole for
   * now, so the columns after it stay where they are.
   */
  private roomOfColumnCSS(index: number): string {
    return this.narrowColumns.includes(index) ? NARROW_WIDTH : this.fullWidthCSS(index)
  }

  /**
   * Column `index`'s `margin-inline-end`, while it's drawn whole over the columns after it (`peekColumn`):
   * the strip's width less its own, so it takes a strip's room.  `undefined` otherwise.
   */
  peekMarginCSS(index: number): string | undefined {
    return this.isPeekColumn(index)
      ? `calc(${NARROW_WIDTH} - ${this.fullWidthCSS(index, { isShared: false })})`
      : undefined
  }

  /**
   * Column `index`'s full width, as CSS:  a person's drag, else `size`'s, else the token's;  never over
   * `fullColumnMostPx` while the columns don't fit, unless `isShared` is false (a narrow one drawn whole over the rest).
   * - `auto`:  its rows' width once measured;  the token's until then.
   * - A percent is of the tree's box of columns.
   * - Always between `column-min-width` and `column-max-width` (`clampColumnCSS()`).
   */
  private fullWidthCSS(index: number, { isShared = true } = {}): string {
    const most = this.fullColumnMostPx
    if (isShared && most < this.widthPxOf(index)) return `${most}px`
    const dragged = this.draggedWidthOf(index)
    if (dragged !== undefined) return `${this.clampColumnPx(dragged)}px`
    const size = this.sizeOfColumn(index)
    if (!size) return this.clampColumnCSS(DEFAULT_WIDTH)
    if (E.PaneSizes.isAuto(size)) {
      const fit = this.fitWidths[index]
      return fit === undefined ? this.clampColumnCSS(DEFAULT_WIDTH) : `${this.clampColumnPx(fit)}px`
    }
    return this.clampColumnCSS(`${size.value}${size.units}`)
  }

  /** Column `index`'s width on screen, in px:  a strip's, or its full width, never over `fullColumnMostPx`. */
  private shownWidthPxOf(index: number): number {
    if (this.narrowColumns.includes(index)) return this.narrowWidthPx
    return Math.min(this.fullColumnMostPx, this.widthPxOf(index))
  }

  /**
   * Column `index`'s width when it isn't narrow, in px:  as `columnWidthCSS()` says, worked out.
   * - Between `column-min-width` and `column-max-width`.
   */
  widthPxOf(index: number): number {
    return this.clampColumnPx(this.givenWidthPxOf(index))
  }

  /** Column `index`'s width as it was given, in px:  a person's drag, else `size`'s, else the token's. */
  private givenWidthPxOf(index: number): number {
    const dragged = this.draggedWidthOf(index)
    if (dragged !== undefined) return dragged
    const size = this.sizeOfColumn(index)
    if (!size) return this.defaultWidthPx
    if (E.PaneSizes.isAuto(size)) return this.fitWidths[index] ?? this.defaultWidthPx
    return this.fixedSizePxOf(size)
  }

  /** Where column `index` starts, as CSS:  the room of the columns before it, added up. */
  columnStartCSS(index: number): string {
    const widths = Array.from({ length: index }, (_, before) => this.roomOfColumnCSS(before))
    return `calc(0px + ${widths.join(" + ") || "0px"})`
  }

  /**
   * The line after column `index`:  a few px of it to drag, or to move with the keys, sizing that column;
   * Option (Alt) with either sizes every column.  A double-click fits the column to its rows;  with Option, every one.
   */
  private columnEdge(index: number) {
    return (
      <div
        class={[
          "column-edge",
          {
            narrow: this.narrowColumns.includes(index),
            covered: index > (this.peekColumn ?? Infinity),
            last: index === this.columnIndexes.length - 1
          }
        ]}
        role="separator"
        tabindex="0"
        aria-orientation="vertical"
        aria-label={this.translationForKey("resizeColumn")}
        aria-valuenow={Math.round(this.widthPxOf(index))}
        aria-valuemin={this.columnLeastPx}
        aria-valuemax={this.columnMostPx === Infinity ? undefined : this.columnMostPx}
        style={{ "inset-inline-start": this.columnStartCSS(index + 1) }}
        onPointerDown={(event) => this.startResizing(event, index)}
        onKeyDown={(event) => this.resizeByKey(event, index)}
        onDblClick={(event: MouseEvent) => this.fitColumn(index, event)}
      />
    )
  }

  /** What an unsized column's width comes to, in px:  measured as the columns draw. */
  @E.state accessor defaultWidthPx = 0

  /** What `1em` comes to in the columns, in px:  for a `size` in `em`. */
  @E.state accessor emPx = DEFAULT_EM_PX

  /** What `1rem` comes to, in px:  for a `size` in `rem`. */
  @E.state accessor remPx = DEFAULT_EM_PX

  /** Measure what an unsized column's width comes to, in px, and keep it (`defaultWidthPx`);  a narrow one's;  an em's. */
  private measureDefaultWidth(): number {
    const root = this.domElement.renderRoot
    const widthOf = (selector: string) => root.querySelector(selector)?.getBoundingClientRect().width ?? 0
    const width = Math.round(widthOf(".column-probe"))
    if (width) this.defaultWidthPx = width
    // not rounded:  several strips side by side, the full columns sharing what they leave, must add up
    const narrow = widthOf(".narrow-probe")
    if (narrow) this.narrowWidthPx = narrow
    const box = root.querySelector(".columns")
    if (box) this.emPx = parseFloat(getComputedStyle(box).fontSize) || this.emPx
    this.remPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || this.remPx
    return width
  }

  /** Column `index`'s width on screen now, in px, measuring an unsized one's first if it hasn't been. */
  private widthNowOf(index: number): number {
    if (!this.defaultWidthPx) this.measureDefaultWidth()
    return this.widthPxOf(index)
  }

  /** Drag column `index`'s line:  it follows the pointer;  with Option (Alt), every column takes its width.  Escape puts it back. */
  private startResizing(event: PointerEvent & { currentTarget: HTMLElement }, index: number) {
    const before = { columns: this.columnWidths, every: this.everyColumnWidth }
    const isEvery = event.altKey
    this.dragWidth(event, this.widthNowOf(index), {
      resize: (width) => {
        if (isEvery) this.setEveryColumnWidth(width, { keeps: false })
        else this.setColumnWidth(index, width, { keeps: false })
      },
      restore: () => {
        this.columnWidths = before.columns
        this.everyColumnWidth = before.every
      }
    })
  }

  /**
   * Drag a line that sizes the box before it, from `startWidth` px:  a column's, or the `detail` pane's.
   * - `resize(width)` as the pointer moves;  kept once it's dropped (`keepWidths()`);  `restore()` on Escape.
   */
  private dragWidth(
    event: PointerEvent & { currentTarget: HTMLElement },
    startWidth: number,
    { resize, restore }: { resize: (width: number) => void; restore: () => void }
  ) {
    if (event.button !== 0) return
    const direction = this.isRightToLeft ? -1 : 1
    this.isResizing = true
    new Dragging(event.currentTarget, event, {
      carried: [event.currentTarget],
      follows: false,
      // the line's own cursor, over the whole page while it's dragged
      cursor: "col-resize",
      placing: (x) => resize(startWidth + (x - event.clientX) * direction),
      onDrop: () => {
        this.isResizing = false
        this.keepWidths()
      },
      onCancel: () => {
        this.isResizing = false
        restore()
      }
    })
  }

  /** A column's line is being dragged:  `:state(resizing)`, so the columns follow the pointer with no easing. */
  @E.state @E.cssState("resizing") accessor isResizing = false

  /** Left and right on column `index`'s line:  narrower and wider, ten times as far with Shift;  every column with Option. */
  private resizeByKey(event: KeyboardEvent, index: number) {
    const change = this.keyStepPx(event)
    if (change === undefined) return
    const width = this.widthNowOf(index) + change
    if (event.altKey) this.setEveryColumnWidth(width)
    else this.setColumnWidth(index, width)
  }

  /**
   * How far a key on a line moves it, in px, wider positive:  `undefined` for a key that doesn't.
   * - SIDE EFFECT:  a key that does is the line's own, so it goes no further.
   */
  private keyStepPx(event: KeyboardEvent): number | undefined {
    const step = RESIZE_KEYS[event.key]
    if (!step) return undefined
    event.preventDefault()
    event.stopPropagation()
    const direction = this.isRightToLeft ? -1 : 1
    return step * direction * KEY_STEP_PX * (event.shiftKey ? SHIFT_STEPS : 1)
  }

  /**
   * A double-click on column `index`'s line:  the column fits its longest row, as a person's width (kept);
   * with Option (Alt), every column on screen fits its own.
   * - A narrow column keeps what it had:  its rows aren't drawn whole.
   */
  private fitColumn(index: number, event: MouseEvent) {
    const most = this.boxWidthPx || Infinity
    if (!event.altKey) return this.setColumnWidth(index, this.measureFitWidth(index, most))
    const widths = this.columnIndexes.map((each) =>
      this.isNarrowColumn(each) ? this.draggedWidthOf(each) : this.measureFitWidth(each, most)
    )
    this.everyColumnWidth = undefined
    this.columnWidths = trimmedWidths(widths)
    this.keepWidths()
  }

  /**
   * Column `index` is `width` px wide now, between `column-min-width` and `column-max-width`;
   * `undefined`:  back to what `size` says.
   * - SIDE EFFECT:  kept under the tree's `id`, unless `keeps` is false (mid-drag).
   */
  private setColumnWidth(index: number, width: number | undefined, { keeps = true } = {}) {
    const widths = [...this.columnWidths]
    widths[index] = width === undefined ? undefined : Math.round(this.clampColumnPx(width))
    this.columnWidths = trimmedWidths(widths)
    if (keeps) this.keepWidths()
  }

  /**
   * Every column is `width` px wide now, between `column-min-width` and `column-max-width`, deeper ones as they
   * come:  an Option-drag.
   * - Each column's own width goes, so they're all the same.
   * - SIDE EFFECT:  kept under the tree's `id`, unless `keeps` is false (mid-drag).
   */
  private setEveryColumnWidth(width: number, { keeps = true } = {}) {
    this.everyColumnWidth = Math.round(this.clampColumnPx(width))
    this.columnWidths = []
    if (keeps) this.keepWidths()
  }

  /** Keep the widths a person set under the tree's `id`, when it has one:  `widths:<id>` in the tree's store, the `detail` pane's too. */
  private keepWidths() {
    const id = this.domElement.id
    if (!id || isServer) return
    const columns = this.columnWidths
    const every = this.everyColumnWidth
    const detail = this.detailWidth
    const kept: KeptWidths = {
      ...(columns.length && { columns: columns.map((each) => each ?? null) }),
      ...(every !== undefined && { every }),
      ...(detail !== undefined && { detail })
    }
    UITree.store.set(`${WIDTHS_KEY}${id}`, kept.columns || kept.every || kept.detail ? kept : undefined)
  }

  /**
   * As it connects:  the widths kept under its `id`, and the path, when the page sets none;  what an unsized column
   * comes to;  its newest column, in view.
   */
  @E.onChange("isConnected", "isColumns")
  protected onConnectedInColumns(isConnected: boolean, isColumns: boolean) {
    if (!isConnected || !isColumns || isServer) return
    E.beforeNextPaint(() => this.measureDefaultWidth())
    // the picks it was drawn with, in view
    this.showNewestColumn()
    this.readKept()
  }

  /**
   * Read what it kept under its `id` again:  the column widths a person set, and the path they left it at, which it
   * opens when the page sets none (`path`), as it does as it connects.
   * - For a page that changes the `id` of a tree already on it, e.g. one tree showing one document after another,
   *   each kept under an `id` of its own:  set the `id` (and `items`, and `path` or none), then `readKept()`.
   * - Before it connects, outside columns, or without an `id`:  nothing.
   * - Widths it doesn't find go back to none:  each column as `size` says.
   */
  readKept(): void {
    if (!this.isConnected || !this.isColumns || isServer) return
    const id = this.domElement.id
    if (!id) return
    const kept = UITree.keptWidths(id)
    this.columnWidths = (kept.columns ?? []).map((each) => (typeof each === "number" ? each : undefined))
    this.everyColumnWidth = typeof kept.every === "number" ? kept.every : undefined
    this.detailWidth = typeof kept.detail === "number" ? kept.detail : undefined
    this.openKeptPath(id)
  }

  /** Is it laid out right to left? */
  private get isRightToLeft(): boolean {
    return getComputedStyle(this.domElement).direction === "rtl"
  }

  ////////////////
  // ## Fitting columns to their rows
  ////////////////

  /**
   * What the `size="auto"` columns' widths depend on, as one text:  they're measured again as it changes.
   * - Empty while there's nothing to measure:  not columns, not ready, or no `auto` column.
   */
  protected get fitKey(): string {
    if (!this.isColumns || !this.isReady || !this.columnSizes.some((size) => E.PaneSizes.isAuto(size))) return ""
    return JSON.stringify([
      this.columnIndexes.length,
      this.narrowColumns,
      this.openPath,
      this.rowsVersion,
      this.childrenVersion,
      this.filter,
      this.filterColumn,
      this.show
    ])
  }

  /** The `auto` columns' rows changed, or what they show:  measure them again, once they're drawn. */
  @E.onChange("fitKey")
  protected onFitKeyChanged(fitKey: string) {
    if (!fitKey || isServer) return undefined
    return E.beforeNextPaint(() => this.measureFitWidths())
  }

  /**
   * Measure each `auto` column on screen that a person hasn't sized, and isn't narrow (`fitWidths`).
   * - A column takes its new width at once, not eased (`:state(fitting)`, for a frame):  easing is for a strip
   *   narrowing or widening, and a column eased from the token's width to its rows' showed as a flash of wider columns.
   */
  private measureFitWidths() {
    if (!this.defaultWidthPx) this.measureDefaultWidth()
    const most = this.columnMostPx === Infinity ? this.defaultWidthPx * FIT_MOST_TIMES : this.columnMostPx
    const widths = this.columnIndexes.map((index) => {
      const isMeasured =
        E.PaneSizes.isAuto(this.sizeOfColumn(index)) &&
        this.draggedWidthOf(index) === undefined &&
        !this.isNarrowColumn(index)
      return (isMeasured ? this.measureFitWidth(index, most) : undefined) ?? this.fitWidths[index]
    })
    if (E.isSameList(widths, this.fitWidths)) return
    this.isFitting = true
    this.fitWidths = widths
    this.endFitting()
    this.endFitting = E.beforeNextPaint(() => {
      this.isFitting = false
    })
  }

  /** The `auto` columns are taking the widths just measured:  `:state(fitting)`, so they take them with no easing. */
  @E.state @E.cssState("fitting") accessor isFitting = false

  /** Cancels clearing `isFitting`, when it's waiting to. */
  private endFitting: () => void = () => undefined

  /**
   * The width column `index` needs to show its longest row whole, in px, from `column-min-width` to `most`,
   * never over `column-max-width`;  `undefined` when it isn't drawn, or has no rows.
   * - SIDE EFFECT:  lays the page out, once a column.
   */
  private measureFitWidth(index: number, most: number): number | undefined {
    if (isServer) return undefined
    const width = this.hasItemData ? this.fitOfItemColumn(index) : this.fitOfRowColumn(index)
    return width === undefined ? undefined : Math.round(this.clampColumnPx(Math.min(most, width)))
  }

  /**
   * From `items`:  the width column `index`'s rows need, in px, measured from the DATA, not the rows drawn.
   * - Its words' and `which`'s tracks, as `textTracksOf()` measures them, so a row needn't be drawn
   *   (`Row Windowing` draws only those in view).
   * - What else a row takes (its icon, count, chevron, margins, the column's scroll bar) is the column's width
   *   less its words' and `which`'s tracks and the room after them:  the grid makes them the same in every row.
   */
  private fitOfItemColumn(index: number): number | undefined {
    const column = this.itemColumnElement(index)
    const items = this.shownIn(this.columnLists[index] ?? [], index)
    const text = column && items.length ? this.textTracksOf(column, items) : undefined
    if (!column || !text) return undefined
    const tracks = getComputedStyle(column).gridTemplateColumns.split(/\s+/).map(parseFloat)
    const [, wordsTrack = 0, whichTrack = 0, room = 0] = tracks
    const others = column.offsetWidth - wordsTrack - whichTrack - room
    return Math.ceil(others + text.words + (text.which ?? whichTrack))
  }

  /** Column `index`'s `<ul>`, from `items`;  `undefined` when it isn't drawn. */
  private itemColumnElement(index: number): HTMLElement | undefined {
    return this.domElement.renderRoot.querySelector<HTMLElement>(`ul[data-depth="${index}"]`) ?? undefined
  }

  ////////////////
  // ## A column's words and `which` tracks, from its data
  ////////////////

  /**
   * Each column's words and `which` tracks, by level, in px:  as wide as its widest label and `which`, from `items`.
   * - Measured from the data, so they don't move as `Row Windowing` draws more rows in (I13).
   * - Set on the column as `--_tree-words-track` / `--_tree-which-track`;  `undefined`:  sized from the rows drawn.
   */
  @E.state({ equals: E.isSameList }) private accessor textTracks: readonly (TextTracks | undefined)[] = []

  /**
   * What the columns' text tracks are measured from:  each column's shown items, and what the rows show.
   * - `undefined` while there's nothing to measure:  not columns from `items`, or not ready.
   */
  protected get textTrackSources():
    | { lists: readonly (readonly TreeItemData[])[]; show: string | undefined }
    | undefined {
    if (!this.isColumns || !this.isReady || !this.hasItemData) return undefined
    return { lists: this.columnLists.map((list, depth) => this.shownIn(list ?? [], depth)), show: this.show }
  }

  /** The columns' items changed, or what their rows show:  measure their text tracks again, once they're drawn. */
  @E.onChange("textTrackSources")
  protected onTextTrackSourcesChanged(sources: UITree["textTrackSources"]) {
    if (!sources || isServer) return undefined
    return E.beforeNextPaint(() => {
      const tracks = sources.lists.map((items, index) => {
        const column = this.itemColumnElement(index)
        return column && items.length ? this.textTracksOf(column, items) : undefined
      })
      if (!E.isSameList(tracks, this.textTracks)) this.textTracks = tracks
    })
  }

  /**
   * The words and `which` tracks `items` need in `column`, in px:  each label and `which` measured in its row's
   * font (`E.TextMeasure.widest()`), from one row drawn;  `undefined` while no row is.
   * - `which`:  its widest, with its margin;  `undefined` when no drawn row has one to take its font from,
   *   but some item does, so the grid sizes it from the rows drawn.
   * - Kept per list and font:  a pick that leaves a column's list alone doesn't measure its 5,000 labels again.
   */
  private textTracksOf(column: HTMLElement, items: readonly TreeItemData[]): TextTracks | undefined {
    const words = column.querySelector(".column-row .words")
    if (!words) return undefined
    const which = this.shows("which") ? column.querySelector(".column-row .which") : null
    const wordsFont = E.TextMeasure.fontOf(words)
    const whichFont = which ? E.TextMeasure.fontOf(which) : ""
    const whichMargin = which ? parseFloat(getComputedStyle(which).marginInlineStart) || 0 : 0
    const key = `${wordsFont}|${whichFont}|${whichMargin}|${this.shows("which")}`
    const kept = this.measuredTracks.get(items)
    if (kept?.key === key) return kept.tracks
    const widest = (texts: (string | undefined)[], font: string) => E.TextMeasure.widest(texts, font) ?? 0
    const hasWhich = this.shows("which") && items.some((item) => item.which && !isHeader(item))
    // a header spans the whole row, cut short with an ellipsis:  it widens no track
    const rows = rowsOnly(items)
    const tracks: TextTracks = {
      words: widest(
        rows.map((item) => item.label),
        wordsFont
      ),
      which: !hasWhich
        ? 0
        : which
          ? widest(
              rows.map((item) => item.which),
              whichFont
            ) + Math.ceil(whichMargin)
          : undefined
    }
    this.measuredTracks.set(items, { key, tracks })
    return tracks
  }

  /** `textTracksOf()`'s answers, by list:  with the fonts they were measured in (`key`). */
  private readonly measuredTracks = new WeakMap<readonly TreeItemData[], { key: string; tracks: TextTracks }>()

  /** Column `depth`'s text tracks, as the CSS variables its grid reads. */
  private textTracksCSS(depth: number): Record<string, string | undefined> {
    const tracks = this.textTracks[depth]
    return {
      "--_tree-words-track": tracks ? `${tracks.words}px` : undefined,
      "--_tree-which-track": tracks?.which !== undefined ? `${tracks.which}px` : undefined
    }
  }

  /**
   * From markup:  the width column `index`'s rows need, in px:  its box measured at `max-content`, for a moment.
   * - Rows from markup draw themselves (their icon, count, badge, actions), so their text alone wouldn't say.
   * - The rows inside a picked row are out of the column's flow (`position: fixed`), so they don't count.
   */
  private fitOfRowColumn(index: number): number | undefined {
    const parent = index ? this.openChain.filter((row) => row.canOpen)[index - 1]?.domElement : this.domElement
    const box = index
      ? parent?.renderRoot.querySelector<HTMLElement>(".rows")
      : this.domElement.renderRoot.querySelector<HTMLElement>(".column")
    if (!parent || !box || !this.rowsIn(parent).length) return undefined
    const { width, transition } = box.style
    // no easing, so it's measured at once (a page may ease to `max-content`:  `interpolate-size`)
    box.style.transition = "none"
    box.style.width = "max-content"
    const fit = box.getBoundingClientRect().width
    box.style.width = width
    box.style.transition = transition
    return Math.ceil(fit)
  }

  /** The tree's store of what it keeps:  `widths:<id>` and `path:<id>`;  made on first use, so a server render never touches storage. */
  private static get store(): PrefStore {
    return (UITree.madeStore ??= new PrefStore(STORE_NAME))
  }
  private static madeStore?: PrefStore

  /**
   * The widths kept under tree `id`.
   * - SIDE EFFECT:  moves what the old store kept (`ui-tree-column-widths`, a list of widths by `id`) over, once.
   */
  private static keptWidths(id: string): KeptWidths {
    const key = `${WIDTHS_KEY}${id}`
    const old = new PrefStore(OLD_WIDTHS_STORE)
    if (old.has(id)) {
      const columns = old.get(id)
      if (!UITree.store.has(key) && Array.isArray(columns)) UITree.store.set(key, { columns })
      old.forget(id)
    }
    const kept = UITree.store.get(key)
    return kept && typeof kept === "object" ? (kept as KeptWidths) : {}
  }

  ////////////////
  // ## The remembered path
  ////////////////

  /**
   * A tree with an `id` opens where it was left:  the path kept under `path:<id>` in the tree's store, set as `path`,
   * when the page sets none.
   * - None:  a page that set `path`, or (from markup) marked a row `open` or `selected`.
   * - A page setting `path` later still wins:  the kept one is only where it starts.
   */
  private openKeptPath(id: string) {
    if (this.isControlledByPage("pathGiven") || this.openPath.length) return
    if (!this.hasItemData && this.domElement.querySelector(MARKED_ROWS)) return
    const kept = UITree.store.get(`${PATH_KEY}${id}`)
    if (!Array.isArray(kept) || !kept.length || !kept.every((each) => typeof each === "string")) return
    this.openPath = kept as string[]
  }

  /**
   * A person's pick:  the new `path` kept under the tree's `id`, when it has one, so a reload opens it again.
   * - Only picks (a click, a key, the path line, the filter's matches, the tools' buttons):  a page that sets `path`
   *   keeps nothing, so it never writes over where a person left it.
   */
  private keepPath() {
    const id = this.domElement.id
    if (!this.isConnected || !this.isColumns || !id || isServer) return
    const path = this.openPath
    UITree.store.set(`${PATH_KEY}${id}`, path.length ? [...path] : undefined)
  }

  ////////////////
  // ## The detail pane
  ////////////////

  /** The element slotted as `detail`:  the first child with that `slot`, followed as children come and go. */
  @E.watches({ childList: true })
  get detailElement(): Element | undefined {
    return this.childInSlot("detail")
  }

  /** The selected row:  in columns, the `items` entry, or the `<ui-tree-item>`;  `undefined` while none is. */
  get pickedItem(): TreeItemData | HTMLElement | undefined {
    if (!this.isColumns) return undefined
    if (this.hasItemData) {
      const depth = this.selectedDepth
      if (depth < 0) return undefined
      return pickIn(this.columnLists[depth], this.openPath[depth])
    }
    const chain = this.openChain
    return (chain.find((row) => row.selected) ?? chain.at(-1))?.domElement
  }

  /** In columns, with something slotted as `detail` and something picked:  the pane shows, after the last column. */
  get hasDetail(): boolean {
    return this.isColumns && !!this.detailElement && this.pickedItem !== undefined
  }

  /** The pane's width, in px, as a person dragged it:  `undefined` to size it to its content.  Kept with the widths. */
  @E.state accessor detailWidth: number | undefined = undefined

  /** The pane's width on screen, in px:  measured as it changes, 0 while it doesn't show. */
  @E.state accessor detailWidthPx = 0

  /** The picked row, handed to the element slotted as `detail` as its `item` property. */
  @E.onChange("detailElement", "pickedItem")
  protected onDetailItemChanged(detail: Element | undefined, item: TreeItemData | HTMLElement | undefined) {
    if (detail) (detail as Element & { item?: unknown }).item = item
  }

  /**
   * The `detail` pane:  its slot, and the line after it that sizes it, as a column's does.
   * - From markup, the deeper columns are out of the row of columns (`position: fixed`), so it keeps their room
   *   before it (`margin-inline-start`);  from `items`, they're beside it.
   * - `sticky-detail`:  it sticks to the box's end while the columns scroll under it.
   * - With `column-titles`, an empty title cell tops it, so the row of titles runs on unbroken over it.
   */
  private detailPane() {
    return (
      <div
        class={["detail", { sticky: !!this.stickyDetail, sized: this.detailWidth !== undefined }]}
        part={this.partForName("detail")}
        ref={(pane: HTMLElement) => this.watchDetailWidth(pane)}
        style={{
          width: this.detailWidth === undefined ? undefined : `${this.detailWidth}px`,
          "margin-inline-start": this.hasItemData ? undefined : this.detailMarginCSS()
        }}
      >
        <Show when={this.columnTitleList.length > 0}>
          <div class="column-title detail-title" part={this.partForName("column-title")} aria-hidden="true" />
        </Show>
        <div class="detail-body">
          <slot name={this.slotForName("detail")} />
        </div>
        <div
          class="column-edge detail-edge"
          role="separator"
          tabindex="0"
          aria-orientation="vertical"
          aria-label={this.translationForKey("resizeDetail")}
          aria-valuenow={Math.round(this.detailWidthPx)}
          aria-valuemin={MIN_COLUMN_PX}
          onPointerDown={(event) => this.startResizingDetail(event)}
          onKeyDown={(event) => this.resizeDetailByKey(event)}
          onDblClick={() => this.setDetailWidth(undefined)}
        />
      </div>
    )
  }

  /** The pane came, went or changed width, or the tree did:  the selected row's column in view again, beside it. */
  @E.onChange("hasDetail", "detailWidthPx", "boxWidthPx", { defer: true })
  protected onDetailSizeChanged() {
    if (this.isReady) this.showColumn(this.selectedColumn)
  }

  /** From markup:  the room of the columns after the first, as CSS, kept before the pane. */
  private detailMarginCSS(): string {
    return `calc(${this.columnStartCSS(this.columnIndexes.length)} - ${this.columnStartCSS(1)})`
  }

  /** The pane's width, measured as it changes, while it's drawn:  the columns make room for it (`columnsRoomPx`). */
  private watchDetailWidth(pane: HTMLElement) {
    if (isServer) return
    const observer = new ResizeObserver(([entry]) => {
      const width = entry?.borderBoxSize[0]?.inlineSize
      if (width !== undefined) this.detailWidthPx = Math.round(width)
    })
    observer.observe(pane)
    this.detailObserver?.disconnect()
    this.detailObserver = observer
  }

  /** What measures the pane:  replaced each time it's drawn. */
  private detailObserver: ResizeObserver | undefined

  /** The pane's width on screen now, in px. */
  private detailWidthNow(): number {
    const pane = this.domElement.renderRoot.querySelector<HTMLElement>(".detail")
    return this.detailWidth ?? (pane?.getBoundingClientRect().width || this.detailWidthPx)
  }

  /** Drag the line after the pane:  it follows the pointer.  Escape puts it back. */
  private startResizingDetail(event: PointerEvent & { currentTarget: HTMLElement }) {
    const before = this.detailWidth
    this.dragWidth(event, this.detailWidthNow(), {
      resize: (width) => this.setDetailWidth(width, { keeps: false }),
      restore: () => (this.detailWidth = before)
    })
  }

  /** Left and right on the pane's line:  narrower and wider, ten times as far with Shift. */
  private resizeDetailByKey(event: KeyboardEvent) {
    const change = this.keyStepPx(event)
    if (change !== undefined) this.setDetailWidth(this.detailWidthNow() + change)
  }

  /**
   * The pane is `width` px wide now, from `MIN_COLUMN_PX` to the box's width less a column at `column-min-width`;
   * `undefined`:  back to its content's width (a double-click on its line).
   * - SIDE EFFECT:  kept under the tree's `id`, unless `keeps` is false (mid-drag).
   */
  private setDetailWidth(width: number | undefined, { keeps = true } = {}) {
    const most = Math.max(MIN_COLUMN_PX, (this.boxWidthPx || Infinity) - this.columnLeastPx)
    this.detailWidth = width === undefined ? undefined : Math.round(Math.min(most, Math.max(MIN_COLUMN_PX, width)))
    if (keeps) this.keepWidths()
  }

  ////////////////
  // ## The columns' path line
  ////////////////

  /** In columns, with `sticky-path`:  each column's pick, outermost first, as the path line names them. */
  private get columnPicks(): readonly PathRow[] {
    if (!this.stickyPath) return []
    if (!this.hasItemData) return this.openChain
    const lists = this.columnLists
    return this.openPath.flatMap((id, depth) => pickIn(lists[depth], id) ?? [])
  }

  /** In columns, the column of the selected row, by level:  the last pick's, unless the keys or the path went back. */
  private get selectedColumn(): number {
    if (this.hasItemData) return this.selectedDepth
    const chain = this.openChain
    const at = chain.findIndex((row) => row.selected)
    return at >= 0 ? at : chain.length - 1
  }

  /**
   * The path line's name for column `depth`'s pick was clicked:  that pick is selected again, as the key back to it
   * would, the columns after it kept;  then its column is scrolled into view, and has the focus.
   */
  private pickFromPath(depth: number, event: MouseEvent) {
    if (this.hasItemData) {
      const item = pickIn(this.columnLists[depth], this.openPath[depth])
      if (!item) return
      this.pickItem(item, depth, event, { keepsInside: true })
      E.afterSolidUpdate(() => this.focusKeyRow())
    } else {
      const row = this.openChain[depth]
      if (!row) return
      this.focusRow(row)
      this.activate(row, event, { keepsInside: true })
    }
    this.showColumn(depth)
  }

  /**
   * Scroll the columns' box the least that shows column `depth` whole, once it's drawn at its new width.
   * - Always to a column's start, where the box's scroll snaps (`scroll-snap-type`):  the first one far enough along
   *   to show column `depth`'s end.
   * - Not under a `sticky-detail` pane:  it takes its width off the box's.
   */
  private showColumn(depth: number) {
    if (isServer) return
    E.beforeNextPaint(() => {
      const box = this.domElement.renderRoot.querySelector<HTMLElement>(".columns")
      if (!box) return
      const starts = [0]
      for (let index = 0; index < depth; index++) starts.push(starts[index] + this.shownWidthPxOf(index))
      const start = starts[depth]
      const end = start + this.shownWidthPxOf(depth)
      // right to left, `scrollLeft` runs from 0 down
      const direction = this.isRightToLeft ? -1 : 1
      const scrolled = box.scrollLeft * direction
      // a sticky `detail` pane covers the box's end
      const room = box.clientWidth - (this.hasDetail && this.stickyDetail ? this.detailWidthPx : 0)
      let to: number | undefined
      if (start < scrolled) to = start
      else if (end > scrolled + room) to = starts.find((each) => each >= end - room) ?? start
      if (to === undefined) return
      // past the end, the box's own end:  where the pane's end snaps
      to = Math.min(to, box.scrollWidth - box.clientWidth)
      const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches
      box.scrollTo({ left: to * direction, behavior: isStill ? "instant" : "smooth" })
    })
  }

  ////////////////
  // ## Narrow columns
  ////////////////

  /** How wide the box of columns is, in px:  measured as it changes size, 0 until then. */
  @E.state accessor boxWidthPx = 0

  /** How tall the box of columns is, in px:  measured with its width, 0 until then.  A strip's pill fits in it. */
  @E.state accessor boxHeightPx = 0

  /** What a narrow column's width comes to, in px (`--ui-tree-narrow-width`):  measured as the columns draw. */
  @E.state accessor narrowWidthPx = 0

  /**
   * The tallest the pill of narrow column `index` is drawn, as CSS:  the box's height, less its title and the room
   * above and below its rows (`NARROW_PILL_ROOM_PX`);  `undefined` until the box is measured.
   * - The pill is as tall as its name needs, so it shows whole, up to this;  past it, its name ends in an ellipsis.
   * - Rows from markup ask too (`UITreeItem`), each for its own column.
   */
  narrowPillMostCSS(index: number): string | undefined {
    if (!this.boxHeightPx) return undefined
    const title = this.titleForColumn(index) ? " - var(--_ui-tree-row-height) - 6px" : ""
    return `calc(${this.boxHeightPx}px${title} - ${NARROW_PILL_ROOM_PX}px)`
  }

  /** The column under the pointer, by level:  a narrow one widens over the columns after it while it's there. */
  @E.state accessor hoveredColumn: number | undefined = undefined

  /** The column with the focus, by level:  a narrow one widens over the columns after it while it has it. */
  @E.state accessor focusedColumn: number | undefined = undefined

  /**
   * The columns that take a narrow strip's room, by level:  while the columns don't fit the tree's width, the first
   * ones, as few as it takes, each a strip with its pick's name.
   * - None without `narrow-before`, at a phone's width too:  the columns keep their widths, and the box scrolls.
   * - Never the last `narrow-before`, nor the selected row's column.
   *   - Under `SMALL_TREE_PX` wide (a phone's), while the full columns can't share the room even at
   *     `column-min-width`, more narrow, from the first, the selected row's too, all but the last if it takes that:
   *     so the column it opened shows whole, never two full columns scrolled half out of the box.
   * - The `detail` pane's room comes off the tree's width first (`columnsRoomPx`).
   * - A column a person sized, or `size` sizes, narrows too, and widens back to that size.
   * - The one under the pointer or with the focus too:  it widens OVER the columns after it (`peekColumn`), so they
   *   stay where they are and the selected one stays in view.
   */
  get narrowColumns(): readonly number[] {
    const narrowBefore = this.narrowBefore
    if (narrowBefore === undefined || !this.isColumns || !this.boxWidthPx || !this.defaultWidthPx) return []
    const count = this.columnIndexes.length
    const selected = this.selectedColumn
    const room = this.columnsRoomPx
    let total = 0
    for (let index = 0; index < count; index++) total += this.widthPxOf(index)
    const narrow: number[] = []
    for (let index = 0; index < count - narrowBefore && total > room; index++) {
      if (index === selected) continue
      narrow.push(index)
      total -= this.widthPxOf(index) - this.narrowWidthPx
    }
    // a phone's:  while the full columns can't share the room even at their least, more narrow, all but the last
    if (this.boxWidthPx >= SMALL_TREE_PX) return narrow
    const isOver = () => narrow.length * this.narrowWidthPx + (count - narrow.length) * this.columnLeastPx > room
    for (let index = 0; index < count - 1 && isOver(); index++) {
      if (!narrow.includes(index)) narrow.push(index)
    }
    return narrow.sort((a, b) => a - b)
  }

  /**
   * The room the columns have, in px:  the box of columns', less the `detail` pane's while it shows,
   * never under `column-min-width`.
   */
  get columnsRoomPx(): number {
    const pane = this.hasDetail ? this.detailWidthPx : 0
    return Math.max(this.columnLeastPx, this.boxWidthPx - pane)
  }

  /** The narrow column under the pointer, else the one with the focus:  drawn whole, over the columns after it. */
  get peekColumn(): number | undefined {
    const narrow = this.narrowColumns
    for (const index of [this.hoveredColumn, this.focusedColumn]) {
      if (index !== undefined && narrow.includes(index)) return index
    }
    return undefined
  }

  /** Is column `index` drawn narrow, a strip with its pick?  Rows from markup ask too (`UITreeItem`). */
  isNarrowColumn(index: number): boolean {
    return this.narrowColumns.includes(index) && index !== this.peekColumn
  }

  /** Is column `index` a narrow one drawn whole for now, over the columns after it?  Rows from markup ask too. */
  isPeekColumn(index: number): boolean {
    return index === this.peekColumn
  }

  /**
   * From markup, while a narrow column is drawn whole over the ones after it (`peekColumn`):  `clip-path` for the
   * lines of column `index`, cutting off what the peeking column covers.  `undefined` for none.
   * - Needed because each column from markup is drawn INSIDE the row picked before it, so a later column paints over
   *   the peeking one, whatever its `z-index`;  from `items`, the columns are siblings, and `z-index` does it.
   * - Each line's own box, not its column's:  clipping a column would clip every column drawn inside it.
   */
  peekClipCSS(index: number): string | undefined {
    const peek = this.peekColumn
    if (peek === undefined || index <= peek || this.hasItemData) return undefined
    const peekEnd = `${this.columnStartCSS(peek)} + ${this.fullWidthCSS(peek, { isShared: false })}`
    const covered = `max(0px, ${peekEnd} - ${this.columnStartCSS(index)})`
    return this.isRightToLeft ? `inset(0 ${covered} 0 0)` : `inset(0 0 0 ${covered})`
  }

  /**
   * From markup:  is column `index` wholly under the narrow column drawn whole over it (`peekColumn`)?
   * Its border goes too, which `peekClipCSS()` can't reach.
   */
  isCoveredColumn(index: number): boolean {
    const peek = this.peekColumn
    if (peek === undefined || index <= peek || this.hasItemData) return false
    let start = 0
    for (let before = 0; before < index; before++) start += this.shownWidthPxOf(before)
    let peekStart = 0
    for (let before = 0; before < peek; before++) peekStart += this.shownWidthPxOf(before)
    return start + this.shownWidthPxOf(index) <= peekStart + this.widthPxOf(peek)
  }

  /**
   * The widest a full column is drawn, in px, while the columns don't fit even with the strips:  the full ones share
   * what the strips leave, so the selected column shows whole (at a phone's width, say);  `Infinity` while they fit.
   * - Shared fairly:  a column narrower than its share keeps its width, and the rest share what it leaves.
   * - Never under `column-min-width`:  past that, the columns scroll sideways instead.
   */
  get fullColumnMostPx(): number {
    if (!this.isColumns || !this.boxWidthPx || !this.defaultWidthPx) return Infinity
    const narrow = this.narrowColumns
    const full = this.columnIndexes
      .filter((index) => !narrow.includes(index))
      .map((index) => this.widthPxOf(index))
      .sort((a, b) => a - b)
    let room = this.columnsRoomPx - narrow.length * this.narrowWidthPx
    if (full.reduce((sum, width) => sum + width, 0) <= room) return Infinity
    for (let at = 0; at < full.length; at++) {
      const share = room / (full.length - at)
      if (full[at] > share) return Math.max(this.columnLeastPx, Math.floor(share))
      room -= full[at]
    }
    return Infinity
  }

  /** While it's in the page as columns:  the width of its box of columns, measured as it changes. */
  @E.onChange("isConnected", "isColumns", "isReady")
  protected watchBoxWidth(isConnected: boolean, isColumns: boolean, isReady: boolean) {
    if (!isConnected || !isColumns || !isReady || isServer) return undefined
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      this.boxWidthPx = Math.round(entry.contentRect.width)
      this.boxHeightPx = Math.round(entry.contentRect.height)
      this.measureDefaultWidth()
    })
    // the box is drawn by the time the next paint comes
    const cancel = E.beforeNextPaint(() => {
      const box = this.domElement.renderRoot.querySelector(".columns")
      if (box) observer.observe(box)
    })
    return () => {
      cancel()
      observer.disconnect()
    }
  }

  /**
   * The pointer moved onto a column:  a narrow one widens while it's there.  Its line, after it, changes nothing.
   * - Heard on the shadow root:  a move between two of its own boxes never reaches the tree's element, as both ends
   *   of it are the element there (the rows from `items` stayed peeking).
   *   Rows from markup pass through it too, by their slots.
   */
  @E.on("pointerover", { target: "renderRoot" })
  protected onPointerOver(event: PointerEvent) {
    if (!this.isColumns) return
    const path = event.composedPath()
    if (path.some((target) => (target as Element).classList?.contains("column-edge"))) return
    this.hoveredColumn = this.columnOf(path)
  }

  /** The pointer left the tree:  no column is under it. */
  @E.on("pointerleave")
  protected onPointerLeft() {
    this.hoveredColumn = undefined
  }

  /** The focus moved into a column:  a narrow one widens while it has it.  Heard on the shadow root, as the pointer is. */
  @E.on("focusin", { target: "renderRoot" })
  protected onFocusIn(event: FocusEvent) {
    if (!this.isColumns) return
    this.focusedColumn = this.columnOf(event.composedPath())
    this.keepTabOnRows(event)
  }

  /**
   * A column view's rows are one tab stop:  a Tab or Shift+Tab that lands in a row's words (a link in its `label`)
   * goes on to the row with the tab stop, so a row's link takes no Tab of its own.
   * - Only the keys' focus (`:focus-visible`):  a click on a row's link is left alone.
   */
  private keepTabOnRows(event: FocusEvent) {
    const target = event.composedPath()[0]
    if (this.hasItemData || !(target instanceof HTMLElement) || !target.matches(":focus-visible")) return
    const row = this.rowWordsHolding(target)
    if (!row) return
    const keyRow = this.roving?.items.find((each) => each.getAttribute("tabindex") === "0") ?? row.domElement
    keyRow.focus()
  }

  /** The focus left:  the next `focusin`, if it stays in the tree, says where it went. */
  @E.on("focusout", { target: "renderRoot" })
  protected onFocusOut() {
    this.focusedColumn = undefined
  }

  /** The columns narrow when they were last looked at:  so a column that turns narrow is told from one that was. */
  private lastNarrowColumns: readonly number[] = []

  /**
   * A column turned narrow, as a later one was picked:  it isn't drawn whole, though the pointer or the focus was
   * last in it.  The next move onto it widens it again.
   */
  @E.onChange("narrowColumns", { defer: true })
  protected onNarrowColumnsChanged(narrow: readonly number[]) {
    const turned = narrow.filter((index) => !this.lastNarrowColumns.includes(index))
    this.lastNarrowColumns = narrow
    if (this.hoveredColumn !== undefined && turned.includes(this.hoveredColumn)) this.hoveredColumn = undefined
    if (this.focusedColumn !== undefined && turned.includes(this.focusedColumn)) this.focusedColumn = undefined
  }

  /**
   * The column an event went through, by level, from its `composedPath()`:  `undefined` for none.
   * - From `items`, each column is a `ul.column` with its `data-depth`;  from markup, the first is the tree's own
   *   `.column`, and each deeper one an open row's `.rows`, one level deeper than that row.
   */
  private columnOf(path: EventTarget[]): number | undefined {
    for (const target of path) {
      if (target === this.domElement) return undefined
      const box = target as HTMLElement
      if (box.classList?.contains("column")) return Number(box.dataset.depth ?? 0)
      if (box.classList?.contains("rows")) {
        const { component } = (box.getRootNode() as ShadowRoot).host as E.DOMElement
        if (component instanceof UITreeItem) return component.depth + 1
      }
    }
    return undefined
  }

  ////////////////
  // ## The sticky path
  ////////////////

  /** `sticky-path`:  the open rows the first row in view is inside, outermost first, while one is out of sight. */
  @E.state({ equals: E.isSameList }) accessor pathRows: readonly UITreeItem[] = []

  /** A read of the path is waiting for the next paint. */
  private cancelPathRead: (() => void) | undefined

  /** While connected with `sticky-path`, as rows:  every scroll that moves the tree reads the path again. */
  @E.onChange("isConnected", "stickyPath", "isColumns")
  protected watchScrolling(isConnected: boolean, stickyPath: boolean | undefined, isColumns: boolean) {
    if (!isConnected || !stickyPath || isColumns || isServer) {
      this.pathRows = []
      return undefined
    }
    // a scroll doesn't bubble:  caught on its way down, from whatever box scrolls the tree;  one read a frame
    const onScroll = () => this.readPathSoon()
    document.addEventListener("scroll", onScroll, { capture: true, passive: true })
    this.readPathSoon()
    return () => {
      document.removeEventListener("scroll", onScroll, { capture: true })
      this.cancelPathRead?.()
    }
  }

  /** Read the path before the next paint, once however many scrolls ask. */
  private readPathSoon() {
    this.cancelPathRead ??= E.beforeNextPaint(() => {
      this.cancelPathRead = undefined
      this.pathRows = this.readPath()
    })
  }

  /** The open rows around the first row in view, when the outermost of them is above the top of what's in view. */
  private readPath(): UITreeItem[] {
    const box = E.scrollingBoxFor(this.domElement)
    const top = Math.max(box?.getBoundingClientRect().top ?? 0, this.domElement.getBoundingClientRect().top)
    const first = this.rowsOnScreen.find((row) => rowBoxOf(row).bottom > top + this.pathHeight)
    if (!first) return []
    const around = this.rowsAround(first)
    return around.length && rowBoxOf(around[0]!).top < top ? around : []
  }

  /** Scroll so `row` is the first row in view, just under the path, selecting nothing. */
  private scrollToRow(row: UITreeItem) {
    const box = E.scrollingBoxFor(this.domElement)
    if (!box) return
    const top = Math.max(box.getBoundingClientRect().top, this.domElement.getBoundingClientRect().top)
    box.scrollTop += rowBoxOf(row).top - top - this.pathHeight
  }

  /** How tall the path's line is while it shows:  0 while it doesn't. */
  private get pathHeight(): number {
    return this.domElement.renderRoot.querySelector<HTMLElement>(".path")?.offsetHeight ?? 0
  }

  ////////////////
  // ## Filtering
  ////////////////

  /**
   * The text to look for changed, or the rows it looks in:  as it starts, in a column view, the last column on screen
   * is the one it filters.
   */
  @E.onChange("filter", "isReady", "itemData")
  protected onFilterChanged(filter: string | undefined) {
    if (filter && !this.hadFilter) this.filterColumn = Math.max(0, this.columnIndexes.length - 1)
    this.hadFilter = !!filter
    this.applyFilter()
  }

  /** `filter`, as it's matched:  trimmed, lower case. */
  private get filterText(): string {
    return (this.filter ?? "").trim().toLowerCase()
  }

  /** It had a `filter` when that last changed. */
  @E.state private accessor hadFilter = false

  /** `appearance="columns"`:  the column `filter` filters, by level, set as it starts:  the last one on screen. */
  @E.state accessor filterColumn = 0

  /**
   * `appearance="columns"`:  the column `filter` filters now, by level:  `filterColumn`, else, while that's off
   * screen (a match nearer the top was picked), the last one on screen.
   * - Its rows that match show, and after them the matches elsewhere in the tree (`matchList()`).
   */
  get filteredColumn(): number {
    return Math.max(0, Math.min(this.filterColumn, this.columnIndexes.length - 1))
  }

  /** From markup, in a column view:  the element whose rows `filter` filters, the tree or a pick. */
  get filteredRowsParent(): Element {
    const column = this.filteredColumn
    if (!this.isColumns || !column) return this.domElement
    return this.openChain.filter((row) => row.canOpen)[column - 1]?.domElement ?? this.domElement
  }

  /**
   * From `items`, in a column view:  the picks before the column `filter` filters, as one text.
   * - A pick there changes what that column holds, so it's looked through again (`onFilterBaseChanged()`).
   */
  protected get filterBase(): string {
    if (!this.isColumns || !this.hasItemData) return ""
    return this.openPath.slice(0, this.filteredColumn).join("\n")
  }

  /** From `items`:  a pick before the filtered column changed what it holds. */
  @E.onChange("filterBase", { defer: true })
  protected onFilterBaseChanged() {
    if (this.filter) this.applyFilter()
  }

  /** Rows came or went, or their words changed. */
  @E.watches({ childList: true, subtree: true, attributes: true, attributeFilter: ["label", "which"] })
  protected onRowsChanged() {
    this.rowsVersion++
    if (this.filter) this.applyFilter()
    this.roving?.refresh()
  }

  /** Hide what doesn't match, and keep open what's around what does. */
  private applyFilter() {
    const text = this.filterText
    if (this.isColumns) return this.applyColumnFilter(text)
    const matchIn = (parent: Element): boolean => {
      let anyMatch = false
      for (const row of this.rowsIn(parent)) {
        const isInside = matchIn(row.domElement)
        const isMatch = !text || row.filterWords.toLowerCase().includes(text)
        row.isFilteredOut = !isMatch && !isInside
        row.isKeptOpen = !!text && isInside
        anyMatch ||= isMatch || isInside
      }
      return anyMatch
    }
    this.hasNoMatches = !matchIn(this.domElement) && !!text
  }

  /**
   * In a column view, `text` filters one column (`filteredColumn`), then looks through the rest of the tree
   * (`lookElsewhere()`).
   * - That column shows its rows that hold it, and its pick, which the columns after it hang from.
   */
  private applyColumnFilter(text: string) {
    if (this.hasItemData) {
      const column = this.filteredColumn
      const list = this.columnLists[column]
      this.hasNoMatches = !!text && !!list?.length && !this.shownIn(list, column).length
      return this.lookElsewhere(text)
    }
    for (const row of this.allRows) {
      row.isFilteredOut = false
      row.isKeptOpen = false
      row.isUnmatched = false
    }
    let anyMatch = false
    for (const row of this.rowsIn(this.filteredRowsParent)) {
      const isMatch = !text || row.filterWords.toLowerCase().includes(text)
      row.isFilteredOut = !isMatch && !row.isOpen
      row.isUnmatched = !isMatch && row.isOpen
      anyMatch ||= isMatch
    }
    this.hasNoMatches = !!text && !anyMatch
    this.lookElsewhere(text)
  }

  ////////////////
  // ## Matches elsewhere in the tree
  ////////////////

  /**
   * In columns, `filter`'s matches anywhere in the tree but the column it filters, nearest the top first, at most
   * `MOST_MATCHES`:  listed after that column's own rows (`matchList()`), a click opening the path to one
   * (`pickMatch()`).
   */
  @E.state({ equals: E.isSameList }) accessor otherMatches: readonly OtherMatch[] = []

  /** How many matches elsewhere there are, listed or not:  up to `REACH_ROWS` rows looked at. */
  @E.state accessor otherMatchCount = 0

  /** Promised `children` are on their way, to be looked through. */
  @E.state accessor isLooking = false

  /** It stopped after `REACH_ROWS` rows, with more left to look at. */
  @E.state accessor didStopLooking = false

  /** Counts each look, so one that's waiting on promised `children` stops once a newer one starts. */
  private looks = 0

  /** It has matches elsewhere, or is still looking:  so the filtered column doesn't say nothing matches. */
  get hasOtherMatches(): boolean {
    return this.otherMatches.length > 0 || this.isLooking
  }

  /**
   * In columns, look for `text` through the whole tree, but the filtered column's own rows (`otherMatches`).
   * - From markup, every row is in the page already.
   * - From `items`, each `children` function runs once, as opening its item would, its list kept;
   *   promised lists are waited for, a level at a time.  It opens no column:  a click on a match does.
   * - It stops after `REACH_ROWS` rows (`didStopLooking`).
   */
  private lookElsewhere(text: string) {
    const look = ++this.looks
    this.isLooking = false
    this.didStopLooking = false
    if (!text) {
      this.otherMatches = []
      this.otherMatchCount = 0
      return
    }
    if (this.hasItemData) {
      void this.lookInItems(text, look).catch((error) => {
        E.Warnings.warn("<ui-tree filter>", "looking through the tree failed:", error)
      })
      return
    }
    this.lookInRows(text)
  }

  /** From markup:  `text`'s matches through the whole tree, a level at a time, but the filtered column's rows. */
  private lookInRows(text: string) {
    const filtered = this.filteredRowsParent
    const found: OtherMatch[] = []
    let count = 0
    let looked = 0
    let level: Element[] = [this.domElement]
    while (level.length && looked <= REACH_ROWS) {
      const next: Element[] = []
      for (const parent of level) {
        for (const row of this.rowsIn(parent)) {
          if (++looked > REACH_ROWS) break
          next.push(row.domElement)
          if (parent === filtered || !row.filterWords.toLowerCase().includes(text)) continue
          count++
          if (found.length >= MOST_MATCHES) continue
          const around = this.rowsAround(row)
          found.push({
            label: row.label ?? row.valueOrLabel,
            icon: row.icon,
            which: row.which,
            path: [...around, row].map((each) => each.valueOrLabel),
            names: around.map((each) => each.label ?? each.valueOrLabel),
            row
          })
        }
      }
      level = next
    }
    this.otherMatches = found
    this.otherMatchCount = count
    this.didStopLooking = looked > REACH_ROWS
  }

  /**
   * From `items`:  `text`'s matches through the whole tree, a level at a time, but the filtered column's items,
   * waiting for promised `children` (`isLooking`);  `look` stops it once a newer look starts.
   */
  private async lookInItems(text: string, look: number) {
    const filtered = this.openPath.slice(0, this.filteredColumn).join("\n")
    const found: OtherMatch[] = []
    let count = 0
    let looked = 0
    let didRun = false
    let level: LookStep[] = [{ path: [], names: [] }]
    while (level.length && looked <= REACH_ROWS) {
      const lists = level.map((step) => {
        if (!step.item) return this.topItemsNow()
        didRun ||= !this.childrenOfItem.has(step.item) && typeof step.item.children === "function"
        return this.childrenNow(step.item)
      })
      const waiting = lists.filter((list): list is Promise<unknown> => list instanceof Promise)
      if (waiting.length) {
        this.isLooking = true
        await Promise.all(waiting)
        if (look !== this.looks) return
      }
      const next: LookStep[] = []
      for (const step of level) {
        const known = step.item ? this.childrenOfItem.get(step.item) : this.topItemsNow()
        const isFiltered = step.path.join("\n") === filtered
        for (const child of Array.isArray(known) ? rowsOnly(known) : []) {
          if (++looked > REACH_ROWS) break
          const childStep = { item: child, path: [...step.path, child.id], names: [...step.names, child.label] }
          next.push(childStep)
          if (isFiltered || !wordsOf(child).includes(text)) continue
          count++
          if (found.length < MOST_MATCHES) {
            const { label, icon, which } = child
            found.push({ label, icon, which, path: childStep.path, names: step.names, item: child })
          }
        }
      }
      level = next
      this.otherMatches = [...found]
      this.otherMatchCount = count
    }
    this.isLooking = false
    this.didStopLooking = looked > REACH_ROWS
    // a `children` function that made nothing:  its chevron goes
    if (didRun) this.childrenCame.ask()
  }

  /**
   * A match elsewhere was clicked, or Enter or Space pressed on it:  the path to it opens, and it's selected, as a
   * click on its row would.
   * - The filtered column keeps its pick, though it doesn't match;  a match nearer the top than that column filters the
   *   last column on screen instead (`filteredColumn`).
   */
  private pickMatch(match: OtherMatch, event: MouseEvent | KeyboardEvent) {
    if (match.item) {
      this.pickItem(match.item, match.path.length - 1, event, { path: match.path })
      E.afterSolidUpdate(() => this.focusKeyRow())
      return
    }
    const { row } = match
    if (!row) return
    for (const around of this.rowsAround(row)) around.disclosure.open(event)
    this.activate(row, event)
    E.afterSolidUpdate(() => this.focusRow(row))
  }

  /**
   * The matches' boxes on screen, in order:  drawn in the tree's shadow root (from `items`, and the first column),
   * else in the shadow root of the pick the filtered column is inside.
   */
  private get matchBoxes(): HTMLElement[] {
    if (!this.isColumns || !this.filter) return []
    const drawnIn = (this.hasItemData ? this.domElement : this.filteredRowsParent) as E.DOMElement
    return [...(drawnIn.renderRoot?.querySelectorAll<HTMLElement>(".matches > .match") ?? [])]
  }

  /**
   * The focus goes to match `index` (the last for -1), when there is one;  nothing is picked, so the columns stay.
   * - The matches keep `tabindex="-1"`:  the tree stays one tab stop, its rows'.
   */
  private focusMatch(index: number): boolean {
    const box = this.matchBoxes.at(index)
    box?.focus()
    return !!box
  }

  /**
   * The keys on a match elsewhere, as part of the filtered column:
   * - Up and down walk the matches;  up on the first goes back to the column's last row.
   * - Home and End:  the first and last match.
   * - Enter and Space open its path, as a click does (`pickMatch()`).
   */
  private onMatchKeyDown(event: KeyboardEvent, box: HTMLElement) {
    const boxes = this.matchBoxes
    const at = boxes.indexOf(box)
    const match = this.otherMatches[Number(box.dataset.match)]
    if (at < 0 || !match) return
    const pick = () => {
      this.pickMatch(match, event)
      return true
    }
    const actions: Record<string, () => boolean> = {
      ArrowDown: () => this.focusMatch(Math.min(at + 1, boxes.length - 1)),
      ArrowUp: () => (at ? this.focusMatch(at - 1) : this.focusLastFilteredRow(event)),
      Home: () => this.focusMatch(0),
      End: () => this.focusMatch(-1),
      Enter: pick,
      " ": pick
    }
    if (actions[event.key]?.()) event.preventDefault()
  }

  /**
   * Back from the matches to the filtered column's last row:  focused, and picked as a key moving onto it picks,
   * unless it's the column's pick already.
   */
  private focusLastFilteredRow(event: KeyboardEvent): boolean {
    const depth = this.filteredColumn
    if (this.hasItemData) {
      const last = this.shownIn(this.columnLists[depth] ?? [], depth).at(-1)
      if (!last) return false
      if (this.openPath[depth] !== last.id) this.pickItem(last, depth, event)
      E.afterSolidUpdate(() => this.focusItemRow(depth, last.id))
      return true
    }
    const last = this.rowsIn(this.filteredRowsParent)
      .filter((row) => !row.isFilteredOut)
      .at(-1)
    if (!last) return false
    this.focusRow(last)
    if (!last.isOpen) this.activate(last, event)
    return true
  }

  /**
   * The matches elsewhere, after the filtered column's rows:  each its icon and words, the rows it's inside under its
   * words, quieter;  a spinner and "Looking through the tree" while promised `children` come;  a line when there are
   * more than it lists, or it stopped looking.
   * - Drawn by its column (`filteredColumn`):  from `items` and the first column, here;  else by the pick the column is
   *   inside (`UITreeItem`).
   */
  matchList() {
    return (
      <Show when={this.hasOtherMatches || this.didStopLooking}>
        <div class="matches" role="group" aria-label={this.translationForKey("elsewhere")}>
          <div class="matches-title" part={this.partForName("matches-title")} aria-hidden="true">
            {this.translationForKey("elsewhere")}
          </div>
          <For each={this.otherMatches}>
            {(match, index) => (
              <div
                class="match"
                part={this.partForName("match")}
                role="treeitem"
                aria-selected="false"
                aria-label={
                  match.names.length
                    ? this.translationForKey("matchIn", {
                        label: match.label,
                        path: match.names.join(PATH_SEPARATOR)
                      })
                    : match.label
                }
                tabindex="-1"
                data-match={index()}
                title={[...match.names, match.label].join(PATH_SEPARATOR)}
                onClick={(event: MouseEvent) => this.pickMatch(match, event)}
              >
                <Show when={this.shows("icon") && match.icon}>
                  {(icon) => (
                    <span class="icon">
                      <ui-icon name={icon()} />
                    </span>
                  )}
                </Show>
                <span class="match-words">
                  <span class="words">{match.label}</span>
                  <Show when={this.shows("which") && match.which}>
                    {(which) => <span class="which">{which()}</span>}
                  </Show>
                </span>
                <Show when={match.names.length}>
                  <span class="match-path">{match.names.join(PATH_SEPARATOR)}</span>
                </Show>
              </div>
            )}
          </For>
          <Show when={this.isLooking}>
            <div class="matches-loading" role="status">
              <ui-loader visible="" size="mini" inline="" aria-hidden="true" />
              {this.translationForKey("lookingElsewhere")}
            </div>
          </Show>
          <Show when={this.otherMatchCount > this.otherMatches.length}>
            <div class="matches-note">
              {this.translationForKey("moreMatches", { count: this.otherMatchCount - this.otherMatches.length })}
            </div>
          </Show>
          <Show when={this.didStopLooking}>
            <div class="matches-note">{this.translationForKey("stoppedLooking", { count: REACH_ROWS })}</div>
          </Show>
        </div>
      </Show>
    )
  }

  ////////////////
  // ## Showing parts
  ////////////////

  /** `show`'s words:  the parts of a column's row it shows. */
  get shownParts(): readonly RowPart[] {
    const words = (this.show ?? "").split(/\s+/).filter(Boolean)
    return words.length ? (words as RowPart[]) : DEFAULT_ROW_PARTS
  }

  /** Does a column's row show `part`?  Rows from markup ask too (`UITreeItem`). */
  shows(part: RowPart): boolean {
    return this.shownParts.includes(part)
  }

  ////////////////
  // ## Columns from data
  ////////////////

  /**
   * Text of the JSON child, `<ui-json>` or `<script type="application/json">`, not in a named slot;  `undefined`
   * without one.
   * - Follows it as the page changes it.
   */
  @E.watches({ childList: true, characterData: true, subtree: true })
  get childText(): string | undefined {
    return isServer ? undefined : JsonChild.textOf(this.domElement)
  }

  /** Bumped when a `<ui-json>` child's data changes with no change in the page:  its `source` loaded. */
  @E.state accessor childDataVersion = 0

  /** A `<ui-json>` child says its data changed. */
  @E.on(JSON_CHANGED)
  protected onChildDataChanged() {
    this.childDataVersion++
  }

  /**
   * The JSON child's list;  `undefined` without one, when it isn't a list, or when its JSON is invalid (warned once).
   * - `@derived`:  parses JSON.
   */
  @E.derived
  get childItems(): readonly TreeItemData[] | undefined {
    const text = this.childText
    void this.childDataVersion
    if (text === undefined || isServer) return undefined
    try {
      const value = JsonChild.valueOf(this.domElement)
      return Array.isArray(value) ? (value as TreeItemData[]) : undefined
    } catch (error) {
      if (text !== this.warnedText) E.Warnings.warn("<ui-tree>", "invalid JSON in its <ui-json> child:", error)
      this.warnedText = text
      return undefined
    }
  }

  /** Invalid JSON already warned about:  a re-read of the same text stays quiet. */
  private warnedText: string | undefined

  /** The tree as data:  `items` when it's set, else the JSON child's list;  `undefined`:  rows from markup. */
  get itemData(): readonly TreeItemData[] | undefined {
    return Array.isArray(this.items) ? (this.items as unknown as readonly TreeItemData[]) : this.childItems
  }

  /** It has data (`itemData`):  the columns are drawn from it, here, not from `<ui-tree-item>`s. */
  get hasItemData(): boolean {
    return this.itemData !== undefined
  }

  /**
   * The top items:  with `hide-root`, the rows of each top item's `children`, in order, headers dropped;
   * `undefined` while one's promised list is on its way (the first column's spinner).
   */
  private get topItems(): readonly TreeItemData[] | undefined {
    const items = this.itemData ?? []
    if (!this.hideRoot) return items
    const lists = rowsOnly(items).map((root) => this.childrenOf(root))
    return lists.some((list) => !list) ? undefined : lists.flatMap((list) => list ?? [])
  }

  /** `topItems`, with no reactive read:  the promise of them while a hidden top item's list is on its way. */
  private topItemsNow(): readonly TreeItemData[] | Promise<unknown> {
    const items = this.itemData ?? []
    if (!this.hideRoot) return items
    const lists = rowsOnly(items).map((root) => this.childrenNow(root))
    const waiting = lists.filter((list): list is Promise<unknown> => list instanceof Promise)
    if (waiting.length) return Promise.all(waiting)
    return lists.flatMap((list) => list as readonly TreeItemData[])
  }

  /** Each item's children once its `children` has run:  the list, or the promise of it. */
  private readonly childrenOfItem = new WeakMap<TreeItemData, readonly TreeItemData[] | Promise<unknown>>()

  /** Bumped as `children` make their lists:  what's read from `childrenOfItem` is read again. */
  @E.state private accessor childrenVersion = 0

  /**
   * Bumps `childrenVersion` once the current work is done:  a burst of runs bumps it once.
   * - NEVER at once:  `childrenOf()` runs inside computations (the path line's, the columns'),
   *   where a write is Solid's `REACTIVE_WRITE_IN_OWNED_SCOPE`.
   */
  private readonly childrenCame = new E.Queued({ when: E.afterSolidUpdate, run: () => this.childrenVersion++ })

  /**
   * `item`'s children, made once:  `undefined` while a promise of them is on its way.
   * - SIDE EFFECT:  the first call runs a `children` function, and asks for `childrenCame`.
   */
  private childrenOf(item: TreeItemData): readonly TreeItemData[] | undefined {
    void this.childrenVersion
    const hasRun = this.childrenOfItem.has(item)
    const made = this.childrenNow(item)
    if (!Array.isArray(made)) return undefined
    // a function's list is known:  its count shows, or, if it made none, its chevron goes
    if (!hasRun && typeof item.children === "function") this.childrenCame.ask()
    return made
  }

  /**
   * `item`'s children, made once:  the list, or the promise of it, with no reactive read or write.
   * - SIDE EFFECT:  the first call runs a `children` function;  a promised list asks for `childrenCame` as it comes.
   */
  private childrenNow(item: TreeItemData): readonly TreeItemData[] | Promise<unknown> {
    const known = this.childrenOfItem.get(item)
    if (known) return known
    const { children } = item
    const made = typeof children === "function" ? children() : (children ?? [])
    if (Array.isArray(made)) {
      this.childrenOfItem.set(item, made)
      return made
    }
    const promised = Promise.resolve(made)
      .then((list) => this.childrenOfItem.set(item, list))
      .catch((error) => {
        E.Warnings.warn("<ui-tree items>", `\`${item.id}\`'s children didn't come:`, error)
        this.childrenOfItem.set(item, [])
      })
      .finally(() => this.childrenCame.ask())
    this.childrenOfItem.set(item, promised)
    return promised
  }

  /** Does `item` open a column?  A `children` function does until it's run;  then, if it made any.  A header never. */
  private hasChildren(item: TreeItemData): boolean {
    void this.childrenVersion
    if (isHeader(item)) return false
    const known = this.childrenOfItem.get(item)
    if (known) return !Array.isArray(known) || known.length > 0
    return typeof item.children === "function" || (item.children?.length ?? 0) > 0
  }

  /** The count `item`'s row shows:  its own, else how many rows its children hold (not headers), once known. */
  private countOf(item: TreeItemData): number | undefined {
    void this.childrenVersion
    if (item.count !== undefined || isHeader(item)) return item.count
    const known = this.childrenOfItem.get(item)
    // a list made by a function:  a look through the tree keeps an empty one for an item with no `children` too
    if (Array.isArray(known) && typeof item.children === "function") return rowsOnly(known).length
    return Array.isArray(item.children) ? rowsOnly(item.children).length : undefined
  }

  /**
   * Each column's items, by level:  the top items, then the children of each pick of `path` that has some.
   * - `undefined`:  that column's items are on their way.
   */
  private get columnLists(): (readonly TreeItemData[] | undefined)[] {
    const lists: (readonly TreeItemData[] | undefined)[] = [this.topItems]
    for (const id of this.openPath) {
      const item = pickIn(lists.at(-1), id)
      if (!item || !this.hasChildren(item)) break
      const children = this.childrenOf(item)
      if (children?.length === 0) break
      lists.push(children)
      if (!children) break
    }
    return lists
  }

  /**
   * The items column `depth` shows:  `list`, filtered if it's `filter`'s column.
   * - Its pick stays, though it doesn't match:  the columns after it hang from it (a match elsewhere, picked).
   * - A header stays only while a row under it does;  its own words never match.
   * - `groups="accordion"`:  every header, and the rows of the open one's group only (`openHeaderIn()`).
   *   Rows before the first header always show.
   */
  private shownIn(list: readonly TreeItemData[], depth: number): readonly TreeItemData[] {
    const text = this.filterText
    if (text && depth === this.filteredColumn) {
      const pick = this.openPath[depth]
      const shown: TreeItemData[] = []
      let header: TreeItemData | undefined
      for (const item of list) {
        if (isHeader(item)) header = item
        else if (item.id === pick || wordsOf(item).includes(text)) {
          if (header) shown.push(header)
          header = undefined
          shown.push(item)
        }
      }
      return shown
    }
    const open = this.openHeaderIn(list, depth)
    if (!open) return list
    const { headerOf } = this.groupsOf(list)
    return list.filter((item) => isHeader(item) || (headerOf.get(item) ?? open) === open)
  }

  /**
   * Was a pick made by going back a column (the left key), so the columns after it stay?
   * - Kept with the `path` it was made on:  any other path (a new pick, a page setting it) ends it.
   */
  @E.state private accessor wentBack: { depth: number; path: readonly string[] } | undefined = undefined

  /** The column of the selected item:  the last pick, unless the keys went back. */
  private get selectedDepth(): number {
    const back = this.wentBack
    return back && back.path === this.openPath ? back.depth : this.openPath.length - 1
  }

  /** The item that takes the tab stop in column `depth`:  its pick, else its first row. */
  private keyItemIn(depth: number): TreeItemData | undefined {
    const rows = rowsOnly(this.shownIn(this.columnLists[depth] ?? [], depth))
    return rows.find((item) => item.id === this.openPath[depth]) ?? rows[0]
  }

  /**
   * Extra class names for `item`'s row in a column drawn from `items`:  none here;  a subclass overrides it.
   * - Set on the row (`.column-row`), for the subclass's own sheet (`elementSetup.styleSheets`) to style:
   *   `.column-row.port .which { ... }`.
   * - Read once, as the row is drawn.
   * - Rows from markup draw themselves, in shadow roots a subclass's sheet doesn't reach:  so only `items` rows.
   */
  rowClass(_item: TreeItemData): string | undefined {
    return undefined
  }

  /** Every column, from `items`. */
  private itemColumns() {
    return (
      <For each={this.columnLists} keyed={false}>
        {(list, depth) => this.itemColumn(list, depth)}
      </For>
    )
  }

  /** Column `depth`:  its title, its rows, and while they're on their way, a spinner. */
  private itemColumn(list: Accessor<readonly TreeItemData[] | undefined>, depth: number) {
    const shown = () => this.shownIn(list() ?? [], depth)
    return (
      <ul
        class={["column items", { narrow: this.isNarrowColumn(depth), peek: this.isPeekColumn(depth) }]}
        role="group"
        part={
          this.isNarrowColumn(depth)
            ? `${this.partForName("column")} ${this.partForName("narrow-column")}`
            : this.partForName("column")
        }
        data-depth={depth}
        aria-label={this.titleForColumn(depth)}
        aria-busy={list() ? undefined : "true"}
        style={{
          width: this.columnWidthCSS(depth),
          "margin-inline-end": this.peekMarginCSS(depth),
          "--_ui-tree-narrow-pill-most": this.isNarrowColumn(depth) ? this.narrowPillMostCSS(depth) : undefined,
          ...this.textTracksCSS(depth)
        }}
      >
        <Show when={this.titleForColumn(depth)}>
          {(title) => (
            <li class="column-title" role="none" part={this.partForName("column-title")} aria-hidden="true">
              {title()}
            </li>
          )}
        </Show>
        {this.trackProbe(shown)}
        {this.itemRows(shown, list, depth)}
        <Show when={!list()}>
          <li class="loading" role="none">
            <ui-loader visible="" size="small" aria-label={this.translationForKey("loading")} />
          </li>
        </Show>
        <Show when={!!list()?.length && !shown().length && !(depth === this.filteredColumn && this.hasOtherMatches)}>
          <li class="empty" role="none" part={this.partForName("empty")}>
            <slot name="empty">{this.translationForKey("noMatches")}</slot>
          </li>
        </Show>
        <Show when={depth === this.filteredColumn && !!this.filter}>
          <li class="matches-box" role="none">
            {this.matchList()}
          </li>
        </Show>
      </ul>
    )
  }

  /**
   * Column `depth`'s rows:  the first ones, then more as its end scrolls near (`drawnInWindow()`), so a column of
   * 5,000 rows opens as fast as one of 300.
   * - Its pick, and the row with the tab stop, are always drawn, with the rows around them:
   *   a path set, `openTo()`, a match elsewhere picked, or End pressed, draws down to it first.
   * - Past a few hundred rows, the rows far from the view are taken down, as in every long list, and drawn again as they
   *   come back:  never the row with the tab stop, or the focus (epic `solid-2-final` P17).
   * - With headers:  every header shown is drawn, each with a window of its own rows after it,
   *   so the headers below a long group are there to stick at the column's bottom.
   */
  private itemRows(
    shown: () => readonly TreeItemData[],
    list: Accessor<readonly TreeItemData[] | undefined>,
    depth: number
  ) {
    const headers = createMemo(() => shown().filter(isHeader))
    const rowsUnder = (header: TreeItemData | undefined) => () => {
      const { headerOf } = this.groupsOf(list() ?? [])
      return shown().filter((item) => !isHeader(item) && headerOf.get(item) === header)
    }
    return (
      <Show when={headers().length} fallback={this.rowWindow(shown, list, depth)}>
        {this.rowWindow(rowsUnder(undefined), list, depth)}
        <For each={headers()}>
          {(header) => [this.headerRow(header, depth, list, headers), this.rowWindow(rowsUnder(header), list, depth)]}
        </For>
      </Show>
    )
  }

  /** `rows` of column `depth`, drawn a window at a time (`itemRows()`):  each row says its place among them. */
  private rowWindow(
    rows: () => readonly TreeItemData[],
    list: Accessor<readonly TreeItemData[] | undefined>,
    depth: number
  ) {
    // read once per change, not by every row:  `rows()` filters the whole column each time it's read
    const drawn = createMemo(rows)
    const setSize = createMemo(() => drawn().length)
    const keyItem = createMemo(() => this.keyItemIn(depth))
    const marks = this.rowMarks(depth, keyItem)
    const through = createMemo(() => {
      const items = drawn()
      const key = keyItem()
      const pick = pickIn(items, this.openPath[depth])
      return Math.max(key ? items.indexOf(key) : -1, pick ? items.indexOf(pick) : -1)
    })
    return drawnInWindow({
      items: drawn,
      drawItem: (item, position) => this.itemRow(item, { depth, position, setSize, marks, list }),
      through
    })
  }

  /**
   * Which rows of column `depth` are picked, selected, or hold the tab stop, by id (`RowMark`s):
   * ONE check per change, not one per row (epic `solid-2-final` P30).
   * - A Solid projection:  a row reads its own id's marks, so a pick runs again only the two rows it changed;
   *   reading `openPath` in every row ran every drawn row again (164 re-runs for a pick among 72 rows, measured).
   * - `keyItem`:  the column's row with the tab stop, worked out once for every row
   */
  private rowMarks(depth: number, keyItem: () => TreeItemData | undefined): RowMarks {
    return createProjection<RowMarks>((draft) => {
      const marks: RowMarks = {}
      const picked = this.openPath[depth]
      if (picked !== undefined) marks[picked] = depth === this.selectedDepth ? SELECTED_ROW : PICKED_ROW
      const key = depth === Math.max(0, this.selectedDepth) ? keyItem()?.id : undefined
      if (key !== undefined) marks[key] = (marks[key] ?? 0) | KEY_ROW
      for (const id of Object.keys(draft)) if (!(id in marks)) delete draft[id]
      for (const [id, mark] of Object.entries(marks)) if (draft[id] !== mark) draft[id] = mark
    }, {})
  }

  /**
   * An empty row that holds open the column's icon, count and chevron tracks as wide as any of its rows needs them,
   * though that row isn't drawn yet (`Row Windowing`):  no height, hidden, out of the accessibility tree.
   * - Its icon when any item has one, its widest count (tabular figures, so the longest), its chevron when any item
   *   has children:  so neither the parts nor `size="auto"`'s width move as rows draw in (I13).
   * - The words and `which` tracks come from `textTracks` instead:  their widths need measuring.
   */
  private trackProbe(shown: () => readonly TreeItemData[]) {
    return (
      <li class="track-probe" role="none" aria-hidden="true">
        {(() => {
          // a header spans the whole row, so it holds no track open
          const items = rowsOnly(shown())
          const icon = this.shows("icon") ? items.find((item) => item.icon)?.icon : undefined
          const counts = this.shows("count") ? items.map((item) => this.countOf(item) ?? "").map(String) : []
          const count = counts.reduce((longest, each) => (each.length > longest.length ? each : longest), "")
          const hasChevron = this.shows("chevron") && items.some((item) => this.hasChildren(item))
          return [
            icon && (
              <span class="icon">
                <ui-icon name={icon} />
              </span>
            ),
            count && <span class="count">{count}</span>,
            hasChevron && <span class="chevron" />
          ]
        })()}
      </li>
    )
  }

  /**
   * A header in a column:  the label line over the rows after it, up to the next header, with its icon and count.
   * - Not a `treeitem`, and never picked:  a screen reader hears it with each row under it,
   *   which names it in `aria-describedby` (`itemRow()`).
   * - Not a `group` of its rows labelled by it, as the tree pattern nests groups:  the rows are ONE flat list a column,
   *   drawn a window at a time (`drawnInWindow()`), and the keys move along it.
   * - `groups="open"`:  no tab stop, no click.
   * - `groups="accordion"`:  a `<button>` that opens its group (`aria-expanded`), in the tab order, with a chevron;
   *   a click, Enter or Space opens it, as any button;  the arrow keys still skip it.
   * - It sticks (`UITreeColumns.css`):  at the column's top under the headers above it (`--_above`),
   *   at its bottom over the ones below it (`--_below`).
   */
  private headerRow(
    item: TreeItemData,
    depth: number,
    list: Accessor<readonly TreeItemData[] | undefined>,
    shownHeaders: () => readonly TreeItemData[]
  ) {
    const isOpen = () => {
      const open = this.openHeaderIn(list() ?? [], depth)
      return !open || open === item
    }
    const count = () => item.count ?? this.groupsOf(list() ?? []).sizeOf.get(item)
    const above = () => shownHeaders().indexOf(item)
    const words = () => [
      <Show when={item.icon}>
        {(icon) => (
          <span class="icon">
            <ui-icon name={icon()} />
          </span>
        )}
      </Show>,
      <span class="words">{item.label}</span>,
      <Show when={count() !== undefined}>
        <span class="count">{count()?.toLocaleString()}</span>
      </Show>
    ]
    return (
      <li
        class={["column-header", { closed: !isOpen() }]}
        role="none"
        part={this.partForName("column-header")}
        id={this.headerIdOf(item)}
        style={{ "--_above": String(above()), "--_below": String(shownHeaders().length - 1 - above()) }}
      >
        <Show when={this.groups === ACCORDION} fallback={<span class="head">{words()}</span>}>
          <button
            type="button"
            class="head"
            aria-expanded={isOpen() ? "true" : "false"}
            onClick={() => this.openGroup(item, depth)}
          >
            <span class="chevron" aria-hidden="true" />
            {words()}
          </button>
        </Show>
      </li>
    )
  }

  /** Each header's element id, made the first time it's drawn:  what its rows' `aria-describedby` names. */
  private readonly headerIds = new WeakMap<TreeItemData, string>()

  /** `header`'s element id;  `undefined` for none. */
  private headerIdOf(header: TreeItemData | undefined): string | undefined {
    if (!header) return undefined
    let id = this.headerIds.get(header)
    if (!id) this.headerIds.set(header, (id = UI.ids.next(HEADER_ID, this.domElement.renderRoot)))
    return id
  }

  /** Each column list's groups:  made once a list. */
  private readonly groupsOfList = new WeakMap<readonly TreeItemData[], ColumnGroups>()

  /** `list`'s groups, a column's whole list:  its headers, the header over each row, how many rows each holds. */
  private groupsOf(list: readonly TreeItemData[]): ColumnGroups {
    let groups = this.groupsOfList.get(list)
    if (groups) return groups
    groups = { headers: [], headerOf: new Map(), sizeOf: new Map() }
    let header: TreeItemData | undefined
    for (const each of list) {
      if (isHeader(each)) {
        header = each
        groups.headers.push(each)
        groups.sizeOf.set(each, 0)
      } else if (header) {
        groups.headerOf.set(each, header)
        groups.sizeOf.set(header, groups.sizeOf.get(header)! + 1)
      }
    }
    this.groupsOfList.set(list, groups)
    return groups
  }

  /**
   * `groups="accordion"`:  the group each column has open, by the picks before it (`columnKey()`).
   * - With the column's pick when it was opened:  a new pick there opens the pick's group instead.
   */
  @E.state private accessor openGroups: Readonly<Record<string, OpenGroup>> = {}

  /** `path` changed:  a group opened in a column whose pick has changed since, or that closed, is forgotten. */
  @E.onChange("openPath", { defer: true })
  protected onPathForGroups(path: readonly string[]) {
    const opened = Object.entries(this.openGroups)
    const kept = opened.filter(([key, group]) => {
      const before = key ? key.split("\n") : []
      return before.every((id, depth) => path[depth] === id) && path[before.length] === group.pick
    })
    if (kept.length < opened.length) this.openGroups = Object.fromEntries(kept)
  }

  /** Which column `depth` is, for what's kept of it:  the picks before it. */
  private columnKey(depth: number): string {
    return this.openPath.slice(0, depth).join("\n")
  }

  /**
   * The header whose rows column `depth` shows, of `list`, its whole list:  `undefined` while every group shows.
   * - `groups="accordion"`:  the one opened last, while the column's pick hasn't changed;
   *   else the one over its pick, else its first.
   * - Every group shows with `groups="open"`, or none set, and in the column `filter` filters.
   */
  private openHeaderIn(list: readonly TreeItemData[], depth: number): TreeItemData | undefined {
    if (this.groups !== ACCORDION || (!!this.filterText && depth === this.filteredColumn)) return undefined
    const { headers, headerOf } = this.groupsOf(list)
    if (!headers.length) return undefined
    const pick = this.openPath[depth]
    const opened = this.openGroups[this.columnKey(depth)]
    const chosen = opened && opened.pick === pick ? headers.find((header) => header.id === opened.header) : undefined
    const picked = pickIn(list, pick)
    return chosen ?? (picked && headerOf.get(picked)) ?? headers[0]
  }

  /**
   * Open `header`'s group in column `depth`, closing the one open there:  a click, Enter or Space on it.
   * - Its rows then scroll to just under it, stuck under the headers above.
   */
  @E.untracked
  private openGroup(header: TreeItemData, depth: number) {
    const key = this.columnKey(depth)
    this.openGroups = { ...this.openGroups, [key]: { header: header.id, pick: this.openPath[depth] } }
    if (isServer) return
    E.beforeNextPaint(() => {
      const column = this.domElement.renderRoot.querySelector<HTMLElement>(`ul[data-depth="${depth}"]`)
      const head = column?.querySelector<HTMLElement>(`#${CSS.escape(this.headerIdOf(header)!)}`)
      const first = head?.nextElementSibling as HTMLElement | null | undefined
      if (!column || !head || !first?.classList.contains("column-row")) return
      const stuckAt = Number.parseFloat(getComputedStyle(head).top) || 0
      column.scrollTop = Math.max(0, first.offsetTop - stuckAt - head.offsetHeight)
    })
  }

  /**
   * `item`'s row in column `depth`:  icon, label and which, count, chevron, each as `show` says.
   * - It says its place in the whole column (`position`, of `setSize`):  a long column draws only the rows near the view.
   * - `marks`:  which rows are picked, selected or hold the tab stop (`rowMarks()`):  a row reads its own alone
   */
  private itemRow(item: TreeItemData, { depth, position, setSize, marks, list }: ItemRowPlace) {
    const header = () => this.groupsOf(list() ?? []).headerOf.get(item)
    const mark = () => marks[item.id] ?? 0
    const isPicked = () => (mark() & PICKED_ROW) !== 0
    const isSelected = () => (mark() & SELECTED_ROW) === SELECTED_ROW
    // the pick kept in the filtered column, though it doesn't match:  dimmed, so it doesn't read as a match
    const isUnmatched = () =>
      !!this.filterText && depth === this.filteredColumn && !wordsOf(item).includes(this.filterText)
    const ownClasses = (this.rowClass(item) ?? "").split(/\s+/).filter(Boolean)
    return (
      <li
        class={[
          "column-row",
          ...ownClasses,
          { selected: isSelected(), "on-path": isPicked() && !isSelected(), unmatched: isUnmatched() }
        ]}
        part={this.partForName("column-row")}
        role="treeitem"
        data-id={item.id}
        tabindex={mark() & KEY_ROW ? "0" : "-1"}
        aria-level={depth + 1}
        aria-posinset={position() + 1}
        aria-setsize={setSize()}
        aria-selected={isSelected() ? "true" : "false"}
        aria-expanded={this.hasChildren(item) ? (isPicked() ? "true" : "false") : undefined}
        aria-describedby={this.headerIdOf(header())}
        onClick={(event: MouseEvent) => this.pickItem(item, depth, event)}
      >
        <Show when={this.shows("icon") && item.icon}>
          {(icon) => (
            <span class="icon">
              <ui-icon name={icon()} />
            </span>
          )}
        </Show>
        <span class="label">
          <span class="words">{item.label}</span>
          <Show when={this.shows("which") && item.which}>{(which) => <span class="which">{which()}</span>}</Show>
        </span>
        <Show when={this.shows("count") && this.countOf(item) !== undefined}>
          <span class="count">{this.countOf(item)}</span>
        </Show>
        <Show when={this.shows("chevron") && this.hasChildren(item)}>
          <span class="chevron" aria-hidden="true" />
        </Show>
      </li>
    )
  }

  /**
   * `item`, in column `depth`, was clicked, or a key moved onto it:  it's selected, asking first.
   * - The path is cut there, so the columns after it close and its children open in the next;
   *   with `keepsInside`, and it already picked (the keys going back or in), the columns after it stay.
   * - `path`:  the whole path to it, when it isn't in a column on screen yet (a match elsewhere, `openTo()`).
   */
  private pickItem(
    item: TreeItemData,
    depth: number,
    event: Event,
    { keepsInside = false, path: wholePath }: { keepsInside?: boolean; path?: readonly string[] } = {}
  ) {
    const isPicked = this.openPath[depth] === item.id
    const path = wholePath ?? (keepsInside && isPicked ? this.openPath : [...this.openPath.slice(0, depth), item.id])
    const detailPath = path.slice(0, depth + 1)
    const announce = () => this.send("ui-selecting", { item, value: item.id, path: detailPath, originalEvent: event })
    const isDone = E.isSameList(path, this.openPath) ? announce() : this.requestChange("pathGiven", path, announce)
    if (!isDone) return
    this.wentBack = depth < this.openPath.length - 1 ? { depth, path: this.openPath } : undefined
    this.keepPath()
    const detail = { value: item.id, values: [item.id], item, path: detailPath, originalEvent: event }
    this.send("ui-changed", detail)
    this.settleSoon(detail)
    if (!keepsInside) this.showNewestColumn()
    this.showPicks()
  }

  /**
   * The keys on a row from `items`, as the markup rows' (`columnKeyActions()`):  they select as they move.
   * - Up, down, Home and End within its column;  the key toward the next column goes in, onto its pick, else its
   *   first;  the other goes back, the columns after it kept.  Enter and Space select.
   * - Tab and Shift+Tab as down and up, until the column ends:  then out of the tree, as the browser's Tab goes.
   */
  private onItemKeyDown(event: KeyboardEvent) {
    const box = (event.composedPath()[0] as Element).closest?.("li[data-id]") as HTMLElement | null | undefined
    const depth = Number((box?.parentElement as HTMLElement | null | undefined)?.dataset.depth)
    if (!box || Number.isNaN(depth)) return
    // the rows alone:  the keys skip the headers
    const list = rowsOnly(this.shownIn(this.columnLists[depth] ?? [], depth))
    const at = list.findIndex((each) => each.id === box.dataset.id)
    const item = list[at]
    if (!item) return
    const pick = (next: TreeItemData | undefined, nextDepth = depth, keepsInside = false) => {
      if (!next) return false
      this.pickItem(next, nextDepth, event, { keepsInside })
      return true
    }
    const moveTo = (index: number) => {
      const next = list[Math.max(0, Math.min(list.length - 1, index))]
      return next === item ? true : pick(next)
    }
    const goIn = () => {
      if (this.openPath[depth] !== item.id || !this.hasChildren(item)) return false
      const inside = rowsOnly(this.shownIn(this.childrenOf(item) ?? [], depth + 1))
      return pick(inside.find((each) => each.id === this.openPath[depth + 1]) ?? inside[0], depth + 1, true)
    }
    const goOut = () => {
      if (!depth) return false
      const before = this.shownIn(this.columnLists[depth - 1] ?? [], depth - 1)
      return pick(pickIn(before, this.openPath[depth - 1]), depth - 1, true)
    }
    const actions: Record<string, () => boolean> = {
      ArrowDown: () => moveTo(at + 1),
      ArrowUp: () => moveTo(at - 1),
      Home: () => moveTo(0),
      End: () => moveTo(list.length - 1),
      ArrowRight: this.isRightToLeft ? goOut : goIn,
      ArrowLeft: this.isRightToLeft ? goIn : goOut,
      Enter: () => pick(item),
      " ": () => pick(item)
    }
    // the filtered column's last row:  down goes on into the matches elsewhere in the tree
    const isLastFiltered = at === list.length - 1 && depth === this.filteredColumn
    if (event.key === "ArrowDown" && isLastFiltered && this.focusMatch(0)) return event.preventDefault()
    // Tab and Shift+Tab:  as down and up;  past the column's ends, the browser's Tab, out of the rows
    if (event.key === "Tab" && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const next = at + (event.shiftKey ? -1 : 1)
      if (next < 0 || next >= list.length) return
      event.preventDefault()
      if (moveTo(next)) E.afterSolidUpdate(() => this.focusKeyRow())
      return
    }
    const action = actions[event.key]
    if (!action) return
    event.preventDefault()
    if (action()) E.afterSolidUpdate(() => this.focusKeyRow())
  }

  /** The focus goes to the row with the tab stop, scrolled into its column's view. */
  private focusKeyRow() {
    const depth = Math.max(0, this.selectedDepth)
    this.focusItemRow(depth, this.keyItemIn(depth)?.id)
  }

  /** The focus goes to the row of item `id` in column `depth`, scrolled into its column's view. */
  private focusItemRow(depth: number, id: string | undefined) {
    if (id === undefined) return
    const column = this.domElement.renderRoot.querySelector<HTMLElement>(`ul[data-depth="${depth}"]`)
    const row = column?.querySelector<HTMLElement>(`li[data-id="${CSS.escape(id)}"]`)
    row?.focus({ preventScroll: true })
    if (row && column) revealIn(column, row)
  }

  /**
   * `path` changed, or the tree is ready:  the selected row's column in view, its end too, and each column's pick in
   * view in its column (I13), so a tree opened from a link shows its pick however far down its column it is.
   * - Only the columns scroll:  never the page, and the focus stays where it is.
   */
  @E.onChange("openPath", "isReady", { defer: true })
  protected onOpenPathChanged() {
    if (!this.isColumns || !this.isReady) return
    this.showColumn(this.selectedColumn)
    if (this.hasItemData) this.showPicks()
    else this.showRowPicks()
  }

  /**
   * From markup, as the tree opens:  its picks in view once its rows are here, though they come after it's ready;
   * once, so rows coming later never scroll a column a person moved.
   */
  @E.onChange("isReady", "rowsVersion")
  protected onRowsCameShowPicks() {
    if (this.hasShownRowPicks || !this.isColumns || this.hasItemData || !this.isReady) return
    if (!this.openChain.length) return
    this.hasShownRowPicks = true
    this.showColumn(this.selectedColumn)
    this.showRowPicks()
  }

  /** From markup:  its picks were shown in view as it opened (`onRowsCameShowPicks()`). */
  private hasShownRowPicks = false

  /**
   * From markup:  scroll each column to its pick, before the next paint.
   * - Column 0 is the tree's own `.column`;  each deeper one the `.rows` of the pick before it.
   */
  private showRowPicks() {
    if (isServer) return
    E.beforeNextPaint(() => {
      const chain = this.openChain
      chain.forEach((row, depth) => {
        const column =
          depth === 0
            ? this.domElement.renderRoot.querySelector<HTMLElement>(".column")
            : chain[depth - 1]!.domElement.renderRoot.querySelector<HTMLElement>(".rows")
        if (column) revealRowIn(column, rowBoxOf(row))
      })
    })
  }

  /** Scroll each column from `items` to its pick, before the next paint. */
  private showPicks(frames = PICK_FRAMES) {
    if (isServer) return
    E.beforeNextPaint(() => {
      let moved = false
      for (const column of this.domElement.renderRoot.querySelectorAll<HTMLElement>("ul.column")) {
        const pick = column.querySelector<HTMLElement>("li.selected, li.on-path")
        const was = column.scrollTop
        if (pick) revealIn(column, pick)
        moved ||= column.scrollTop !== was
      }
      // a scroll draws a new window of rows, which can move the pick:  again, till it stays (I13)
      if (moved && frames > 1) this.showPicks(frames - 1)
    })
  }
}

export interface UITree extends E.AttributeValues<typeof treeVocabulary> {}

/**
 * The widths a person set, kept under a tree's `id`:  a column's own, by level (`null` for none), an Option-drag's,
 * and the `detail` pane's.
 */
type KeptWidths = { columns?: (number | null)[]; every?: number; detail?: number }

/**
 * `path` as it was set, as ids:  an array as it is (the same array, so an unchanged one reads unchanged);  any other
 * list (a Spell list, a `Set`, anything iterable but text) as a new array;  anything else, none.
 * - JSON text reaches here parsed:  the `json` attribute reads it.
 */
function pathIds(given: unknown): readonly string[] {
  if (Array.isArray(given)) return given
  if (given && typeof given === "object" && Symbol.iterator in given) return [...(given as Iterable<string>)]
  return []
}

/** `widths` without the `undefined`s at its end:  the columns after them take what `size` says. */
function trimmedWidths(widths: readonly (number | undefined)[]): (number | undefined)[] {
  const trimmed = [...widths]
  while (trimmed.length && trimmed.at(-1) === undefined) trimmed.pop()
  return trimmed
}

/** One of `filter`'s matches elsewhere in the tree than the column it filters (`UITree.otherMatches`). */
type OtherMatch = {
  /** its words */
  label: string
  /** its icon, as its row shows it */
  icon?: string | undefined
  /** its `which`, quieter */
  which?: string | undefined
  /** the ids from the top down to it:  `path` once it's picked */
  path: readonly string[]
  /** the rows it's inside, from the top:  shown under its words */
  names: readonly string[]
  /** the item, from `items` */
  item?: TreeItemData
  /** the row, from markup */
  row?: UITreeItem
}

/** An item `lookInItems()` looks inside, with the ids and names down to it:  no item, the top. */
type LookStep = { item?: TreeItemData; path: readonly string[]; names: readonly string[] }

/** A column's groups, made once a list (`groupsOf()`). */
type ColumnGroups = {
  /** Its headers, in order. */
  headers: TreeItemData[]
  /** The header over each row under one. */
  headerOf: Map<TreeItemData, TreeItemData>
  /** How many rows each header's group holds. */
  sizeOf: Map<TreeItemData, number>
}

/** `groups="accordion"`:  the group a column has open (`UITree.openGroups`). */
type OpenGroup = {
  /** Its header's id. */
  header: string
  /** The column's pick when it was opened:  a new pick opens the pick's group instead. */
  pick: string | undefined
}

/** Is `item` a header, a label line over the rows after it, rather than a row? */
function isHeader(item: TreeItemData): boolean {
  return item.kind === HEADER
}

/** `list`'s rows, without its headers:  what's picked, counted, keyed through and looked in. */
function rowsOnly(list: readonly TreeItemData[]): readonly TreeItemData[] {
  return list.some(isHeader) ? list.filter((item) => !isHeader(item)) : list
}

/** The row of `list` whose id is `id`, a pick of `path`:  never a header. */
function pickIn(list: readonly TreeItemData[] | undefined, id: string | undefined): TreeItemData | undefined {
  return id === undefined ? undefined : list?.find((item) => item.id === id && !isHeader(item))
}

/** The words `filter` looks in, for an item from `items`:  its label and `which`, lower case. */
function wordsOf(item: TreeItemData): string {
  return `${item.label} ${item.which ?? ""}`.toLowerCase()
}

/** Was `event` a click on a match elsewhere?  Its own handler picks it:  the row it's drawn in isn't clicked. */
function isMatchClick(event: Event): boolean {
  return !!matchBoxOf(event)
}

/** The match elsewhere `event` happened on, its box:  its `data-match` is its place in `UITree.otherMatches`. */
function matchBoxOf(event: Event): HTMLElement | undefined {
  return event
    .composedPath()
    .find((target): target is HTMLElement => !!(target as Element).classList?.contains("match"))
}

/** A column's words and `which` tracks, in px (`UITree.textTracks`). */
type TextTracks = {
  /** its widest label */
  words: number
  /** its widest `which`, with its margin;  `undefined`:  sized from the rows drawn */
  which: number | undefined
}

/** A row the path line names:  a `<ui-tree-item>`, or an `items` entry. */
type PathRow = { readonly label?: string | undefined }

/**
 * How many of the path line's outer names to fold into one `…`, so no name shows fewer than about 3 letters:
 * the fewest that does it, never the `current` one nor any after it.
 * - `widths`:  each name's whole width, in px;  `room`:  the line's, less its padding.
 * - Each name shrinks a hundred times more than the one after it, so the overflow comes off the outer ones in turn,
 *   each down to `least` (its `min-width`);  the current one never shrinks.
 * - A name shows too little when it comes out under `fewest`, unless it's shorter than that whole.
 */
function foldedNamesFor(
  widths: readonly number[],
  { current, room, separator, folded, least, fewest }: PathFoldSizes
): number {
  for (let fold = 0; fold < current; fold++) {
    const shown = widths.slice(fold)
    const items = shown.length + (fold ? 1 : 0)
    let over = shown.reduce((sum, width) => sum + width, 0) + (fold ? folded : 0) + (items - 1) * separator - room
    let isReadable = true
    for (let at = 0; at < shown.length; at++) {
      if (fold + at === current) continue
      const width = shown[at]!
      const cut = Math.min(Math.max(over, 0), Math.max(0, width - least))
      over -= cut
      if (width - cut < Math.min(width, fewest)) isReadable = false
    }
    if (isReadable) return fold
  }
  return Math.max(0, current)
}

/** What `foldedNamesFor()` measures the path line by, in px. */
type PathFoldSizes = {
  /** the place of the name that never shrinks */
  current: number
  /** the line's width, less its padding */
  room: number
  /** a `›` with the gaps either side of it */
  separator: number
  /** the `…` the outer names fold into */
  folded: number
  /** the narrowest a name shrinks to, its `min-width` */
  least: number
  /** the narrowest a name may show and still be read:  about 3 letters and the ellipsis */
  fewest: number
}

/** Where `row`'s own line is on screen, without the rows inside it. */
function rowBoxOf(row: UITreeItem): DOMRect {
  return (row.domElement.renderRoot.querySelector(".row") ?? row.domElement).getBoundingClientRect()
}

/**
 * Scroll `column` the least that shows `row`, up or down only, so the page itself never moves.
 * - `row`'s offset parent is `column` (the sheet makes it `position: relative`).
 * - Clear of what sticks over it:  the column's title, and its headers.
 */
function revealIn(column: HTMLElement, row: HTMLElement) {
  const { offsetTop: top, offsetHeight: height } = row
  // what sticks over it:  the title and the headers before it at the top, the headers after it at the bottom
  let above = column.querySelector<HTMLElement>(".column-title")?.offsetHeight ?? 0
  let below = 0
  for (const header of column.querySelectorAll<HTMLElement>(":scope > .column-header")) {
    if (header.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING) above += header.offsetHeight
    else below += header.offsetHeight
  }
  if (top - above < column.scrollTop) column.scrollTop = top - above
  else if (top + height + below > column.scrollTop + column.clientHeight)
    column.scrollTop = top + height + below - column.clientHeight
}

/**
 * Scroll `column` the least that shows the row whose own line is `box` (on screen), up or down only, so the page itself
 * never moves:  `revealIn()` for a row from markup, slotted, so measured on screen rather than by its offset.
 * - Clear of the column's title, which sticks over its top.
 */
function revealRowIn(column: HTMLElement, box: DOMRect) {
  const area = column.getBoundingClientRect()
  const above = column.querySelector<HTMLElement>(":scope > .column-title")?.offsetHeight ?? 0
  const top = box.top - (area.top + column.clientTop + above)
  const bottom = box.bottom - (area.top + column.clientTop + column.clientHeight)
  if (top < 0) column.scrollTop += top
  else if (bottom > 0) column.scrollTop += Math.min(bottom, top)
}

/** The most frames `showPicks()` scrolls a column of `items` again in, as its window of rows is drawn again. */
const PICK_FRAMES = 4

/** What the path line's outer names fold into, when they'd show too little of themselves. */
const FOLDED_NAMES = "…"

/** Between the folded names, in the `…`'s tooltip. */
const PATH_SEPARATOR = " › "

/** The narrowest a path line's name shrinks to, in em:  its `min-width` in `UITree.css`. */
const PATH_LEAST_EM = 1.5

/** The narrowest a path line's name may show and still be read, in em:  about 3 letters and the ellipsis. */
const PATH_FEWEST_EM = 2.4

/** The levels the `tools` buttons open to:  "Open 2 levels", "Open 3 levels". */
const OPEN_LEVELS = [2, 3]

/** The most matches elsewhere a filtered column lists. */
const MOST_MATCHES = 200

/** The most rows a look through the tree goes through before it stops:  the netlist sample has about 49,000. */
const REACH_ROWS = 100_000

/** `choose` of a tree whose rows are selected many at a time. */
const MANY = "many"

/** How long what's selected stays put before `ui-settled`, in seconds. */
const SETTLE_SECONDS = 0.3

/** The tree's `appearance` that shows a column per level. */
const COLUMNS = "columns"

/** `TreeItemData.kind` for a header. */
const HEADER = "header"

/** `groups`:  one group open a column. */
const ACCORDION = "accordion"

/** The prefix of a header's element id, which its rows' `aria-describedby` names. */
const HEADER_ID = "ui-tree-header"

/** A column's width while nobody has sized it. */
const DEFAULT_WIDTH = "var(--_ui-tree-column-width)"

/** A narrow column's width. */
const NARROW_WIDTH = "var(--_ui-tree-narrow-width)"

/** The room above and below a column's rows, in px:  its slot's padding, or its title's margin and its padding. */
const NARROW_PILL_ROOM_PX = 8

/**
 * Under this width, in px, a tree in columns with `narrow-before` is a phone's:  rather than scroll, its columns
 * narrow down to the last alone (`narrowColumns`).
 * - Two full columns at their least (`column-min-width`, 12em say) and the strips before them overflow a phone, and
 *   the box, scrolled to the last column, cut the one before it mid-word.
 */
const SMALL_TREE_PX = 600

/** The tree's store, in this browser:  each tree's widths under `widths:<id>`, its path under `path:<id>`. */
const STORE_NAME = "ui-tree"

/** The start of the key a tree's widths are kept under, before its `id`. */
const WIDTHS_KEY = "widths:"

/** The start of the key a tree's path is kept under, before its `id`. */
const PATH_KEY = "path:"

/** From markup:  rows the page marked as picked, so it set a path of its own. */
const MARKED_ROWS = "ui-tree-item[open], ui-tree-item[selected]"

/** Where the widths were kept before:  a list of widths under each tree's `id`, moved over once. */
const OLD_WIDTHS_STORE = "ui-tree-column-widths"

/** What `1em` and `1rem` come to before they're measured, in px. */
const DEFAULT_EM_PX = 16

/** The widest a `size="auto"` column grows, in default widths (`--ui-tree-column-width`). */
const FIT_MOST_TIMES = 3

/** The narrowest a column can be made, in px, when `column-min-width` says nothing;  a `detail` pane's too. */
const MIN_COLUMN_PX = 80

/** How far an arrow key moves a column's line, in px. */
const KEY_STEP_PX = 16

/** How many steps Shift makes it. */
const SHIFT_STEPS = 10

/** The keys that move a column's line, and which way:  narrower, wider (right to left, turned round). */
const RESIZE_KEYS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 }

/** Where a column's row drawn from `items` is, for `itemRow()`:  each read once per change, for every row. */
/** A column's rows' marks, by id:  `PICKED_ROW`, `SELECTED_ROW`, `KEY_ROW` together;  a row with none isn't there. */
type RowMarks = Record<string, number>

/** A row's mark:  its column's pick, on the path to what's selected. */
const PICKED_ROW = 1

/** A row's mark:  the pick that's selected (picked too). */
const SELECTED_ROW = PICKED_ROW | 2

/** A row's mark:  the column's row with the tab stop. */
const KEY_ROW = 4

type ItemRowPlace = {
  /** its column */
  depth: number
  /** its place in the column, counting from 0 */
  position: () => number
  /** how many rows the column has */
  setSize: () => number
  /** which of the column's rows are picked, selected or hold the tab stop, by id (`UITree.rowMarks()`) */
  marks: RowMarks
  /** the column's whole list, headers and all */
  list: Accessor<readonly TreeItemData[] | undefined>
}
