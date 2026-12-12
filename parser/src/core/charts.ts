/**
 * Charts (epic `ui-chart` P2):  what compiled spell calls to draw one, a `<ui-chart>` of Spell UI's.
 * - `draw a bar chart of the sales with the total of amount for each month` =>
 *   `core.drawChart(this.sales, { marks: [{ type: "barY", x: "month", y: "amount", transform: ... }] })`
 * - `draw a chart of the sales` => `core.drawChart(this.sales, { magic: true })`:  the element picks what to draw
 * - The description is Observable Plot's JSON, as the element reads it, plus the element's own keys (`magic`):
 *   the parser's chart rules write it whole, so nothing here reads it.
 * - Core never imports Spell UI:  it draws the element by its tag, its rows and description as properties.
 * - Part of `core`:  imported by `spell/parser/core`'s barrel for its side effect.
 */
import { core } from "./core"
import { defineCoreModule } from "./core.types"
import { List } from "./classes/List"
import { h, type Drawing } from "./drawing"

/** A chart's description, as `<ui-chart>` reads it:  Plot's JSON, `{ marks: [...], title: "Sales" }`. */
export type ChartDescription = Record<string, unknown>

/** `core`'s chart methods. */
export const chartMethods = defineCoreModule({
  /**
   * A `<ui-chart>` drawing `rows` as `description` says:  what `draw a bar chart of the sales with ...` compiles to.
   * - `rows`:  a spell list, or an array;  read as the chart draws, so a changed list draws it again.
   * - NEVER throws:  rows it can't read are none, and the chart says it has no data yet.
   */
  drawChart(rows: unknown, description: ChartDescription): Drawing {
    return h("ui-chart", { "prop:data": () => chartRowsOf(rows), "prop:spec": description }) as unknown as Drawing
  }
})

/** The rows in `rows`, as an array:  a spell list's items, an array as it is, anything else none. */
function chartRowsOf(rows: unknown): unknown[] {
  if (rows instanceof List) return [...rows.items]
  return Array.isArray(rows) ? rows : []
}

Object.assign(core, chartMethods)
