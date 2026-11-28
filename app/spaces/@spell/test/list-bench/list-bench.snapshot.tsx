import { core, List, App, View, ViewableList, prop, drawn, withSpellPositions } from "@spell/core"
import { E, SpellElement } from "@spell/elements"

core.heading("List bench")
////////////////
// ## List bench
////////////////
// The same list as Spell views, for the benchmark beside plain Solid components:  each row a view of its own.
// `spell perf run --page bench` presses its buttons and times each, until the page has drawn it.

export class Row extends View {
  static elementTag = core.defineElement(this, "test-project")

  // - its "label" is text
  @prop({ type: "text" })
  accessor label!: string

  @drawn draw() {
    return <ui-text>{this.label}</ui-text>
  }
}

/**
 * `<test-project-row>`:  a row, drawn in its own element, e.g. by `draw the row`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its row's properties;  its methods call its row's.
 * - What every view's element does, e.g. drawing its row, is `SpellElement`'s.
 */
export class RowElement extends SpellElement<Row> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-row", "row", [
    { name: "label", kind: "string", description: "Its label." }
  ])
}
core.useElement(Row, RowElement)

export class Table extends ViewableList<Row> {
  static instanceType = Row
  static elementTag = core.defineElement(this, "test-project")

  @drawn draw() {
    return (
      <ui-stack spacing="none">
        <slot />
      </ui-stack>
    )
  }
}

/**
 * `<test-project-table>`:  a table, drawn in its own element, e.g. by `draw the table`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its table's properties;  its methods call its table's.
 * - What every view's element does, e.g. drawing its table, is `SpellElement`'s.
 */
export class TableElement extends SpellElement<Table> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-table", "table", [])
}
core.useElement(Table, TableElement)

export class ListBench extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  // "rows" is a new table
  @prop({ init: () => new Table({ id: "rows" }), early: true })
  accessor rows!: Table

  makeRows() {
    core.getRange(1, 1000).forEach((number) => this.rows.append(new Row({ label: `row ${number}` })))
  }

  changeEveryTenthRow() {
    this.rows.forEach(withSpellPositions((row, place) => {
      if (core.isOfType(place / 10, "integer")) row.label = `${row.label} !!!`
    }))
  }

  clearTheList() {
    core.clear(this.rows)
  }

  @drawn draw() {
    return (
      <ui-stack>
        <ui-button class="bench-make" onClick={core.pressed(this, () => this.makeRows())} style="cursor:var(--ui-control-cursor,pointer);user-select:none">
          Make 1,000 rows
        </ui-button>
        <ui-button class="bench-change" onClick={core.pressed(this, () => this.changeEveryTenthRow())} style="cursor:var(--ui-control-cursor,pointer);user-select:none">
          Change every 10th row
        </ui-button>
        <ui-button class="bench-clear" onClick={core.pressed(this, () => this.clearTheList())} style="cursor:var(--ui-control-cursor,pointer);user-select:none">
          Clear
        </ui-button>
        {core.drawThing(this.rows)}
      </ui-stack>
    )
  }
}

/**
 * `<test-project-app>`:  a list bench, drawn in its own element, e.g. by `draw the list bench`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its list bench's properties;  its methods call its list bench's.
 * - What every view's element does, e.g. drawing its list bench, is `SpellElement`'s.
 */
export class ListBenchElement extends SpellElement<ListBench> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-app", "list bench", [
    { name: "rows", kind: "json", description: "Its rows." }
  ])

  makeRows() {
    return this.currentThing?.makeRows()
  }

  changeEveryTenthRow() {
    return this.currentThing?.changeEveryTenthRow()
  }

  clearTheList() {
    return this.currentThing?.clearTheList()
  }
}
core.useElement(ListBench, ListBenchElement)
export const listBench = new ListBench()
core.describeAction(ListBench, "makeRows", { title: "Make Rows", undoneAs: "Make Rows" })
core.describeAction(ListBench, "changeEveryTenthRow", { title: "Change Every Tenth Row", undoneAs: "Change Every Tenth Row" })
core.describeAction(ListBench, "clearTheList", { title: "Clear the List", undoneAs: "Clear the List" })
// -----------
if (!core.isCarryingOver) listBench.start()

// each view type's tag, for the JSX
declare module "@solidjs/web/types/jsx.js" {
  namespace JSX {
    interface IntrinsicElements {
      /** `RowElement` */
      "test-project-row": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
      /** `TableElement` */
      "test-project-table": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
      /** `ListBenchElement` */
      "test-project-app": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
    }
  }
}
