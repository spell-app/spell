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
import { SparkValues } from "spell/util/SparkValues"
import { core } from "./core"
import { defineCoreModule } from "./core.types"
import { List } from "./classes/List"
import { Thing } from "./classes/Thing"
import { h, type Drawing } from "./drawing"

/**
 * A sparkline's settings, as `draw a sparkline of ...` says them:  `<ui-sparkline>`'s attributes (epic `ui-chart` P3).
 * - `key`:  each thing's number, when it draws one number from each of many things (Q12 B)
 */
export type SparklineSettings = {
  /** `line` (none), `bars` or `win-loss` */
  kind?: string
  /** the property of each thing holding its number:  `amount` */
  key?: string
  /** the points marked:  `"last highest lowest"` */
  marks?: string
  /** a shaded band:  `"20 40"` */
  normalRange?: string
  /** `zero`:  starting at zero */
  range?: string
  /** what a screen reader names it by:  `its weekly visits` */
  label?: string
}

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
  },

  /**
   * A `<ui-sparkline>` of `values`:  what `draw a sparkline of its weekly visits` compiles to (epic `ui-chart` P3).
   * - `values`:  a spell list or an array of numbers;  with `settings.key`, of things, each one's `key` drawn.
   * - Its numbers are read here, as it draws (`SparkValues.of()`):  a changed list, or a changed number on one of
   *   its things, draws it again.
   * - NEVER throws:  what isn't a number is a gap.
   */
  drawSparkline(values: unknown, settings: SparklineSettings = {}): Drawing {
    const { kind, key, marks, normalRange, range, label } = settings
    return h("ui-sparkline", {
      "prop:values": () => SparkValues.of(values instanceof List ? values.items : values, key),
      ...(kind && { kind }),
      ...(marks && { marks }),
      ...(normalRange && { "normal-range": normalRange }),
      ...(range && { range }),
      ...(label && { label })
    }) as unknown as Drawing
  }
})

/**
 * The rows in `rows`, as an array:  a spell list's items, an array as it is, anything else none.
 * - Each thing in them as a plain row of its props (`chartRowOf()`):  the element reads a row's own keys.
 */
function chartRowsOf(rows: unknown): unknown[] {
  const items = rows instanceof List ? [...rows.items] : Array.isArray(rows) ? rows : []
  return items.map(chartRowOf)
}

Object.assign(core, chartMethods)

/**
 * One row for the chart:  a thing as its props, read as its JSON is (tracked), without our own keys (`$type` ...);
 *   anything else as it is.
 * - Why:  a thing's props are getters on its class, so the element, reading a row's own keys, would find none:
 *   no date text turned into dates, no columns for the magic chart.
 */
function chartRowOf(item: unknown): unknown {
  if (!(item instanceof Thing)) return item
  return Object.fromEntries(Object.entries(item.toJSON()).filter(([key]) => !key.startsWith("$")))
}
