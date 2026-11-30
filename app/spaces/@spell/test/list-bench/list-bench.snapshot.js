import { core, List, App, View, ViewableList, h, withSpellPositions } from "@spell/core"

core.heading("List bench")
////////////////
// ## List bench
////////////////
// The same list as Spell views, for the benchmark beside plain Solid components:  each row a view of its own.
// `spell perf run --page bench` presses its buttons and times each, until the page has drawn it.

export class Row extends View {
  static elementTag = core.defineElement(this, "test-project")

  // - its "label" is text
  static { this.declareProp("label", { type: "text" }) }
  get label() { return this.getProp("label") }
  set label(value) { this.setProp("label", value) }

  draw() {
    return h("ui-text", () => this.label)
  }
}

export class Table extends ViewableList {
  static instanceType = Row
  static elementTag = core.defineElement(this, "test-project")

  draw() {
    return h("ui-stack", { spacing: "none" }, h("slot"))
  }
}

export class ListBench extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  // "rows" is a new table
  static { this.declareProp("rows", { init: () => new Table({ id: "rows" }), early: true }) }
  get rows() { return this.getProp("rows") }
  set rows(value) { this.setProp("rows", value) }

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

  draw() {
    return h("ui-stack",
      h("ui-button", {
        class: "bench-make",
        onClick: core.pressed(this, () => this.makeRows()),
        style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
      }, "Make 1,000 rows"),
      h("ui-button", {
        class: "bench-change",
        onClick: core.pressed(this, () => this.changeEveryTenthRow()),
        style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
      }, "Change every 10th row"),
      h("ui-button", {
        class: "bench-clear",
        onClick: core.pressed(this, () => this.clearTheList()),
        style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
      }, "Clear"),
      () => core.drawThing(this.rows)
    )
  }
}
export const listBench = new ListBench()
core.describeAction(ListBench, "makeRows", { title: "Make Rows", undoneAs: "Make Rows" })
core.describeAction(ListBench, "changeEveryTenthRow", { title: "Change Every Tenth Row", undoneAs: "Change Every Tenth Row" })
core.describeAction(ListBench, "clearTheList", { title: "Clear the List", undoneAs: "Clear the List" })
// -----------
if (!core.isCarryingOver) listBench.start()
