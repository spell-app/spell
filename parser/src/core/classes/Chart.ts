import { prop } from "spell/util"
import { core } from "spell/parser/core/core"
import type { Drawing } from "spell/parser/core/drawing"
// Import directly to avoid circular import
import { View } from "./View"

/**
 * `Chart`:  a `View` that draws rows of data as a chart, Spell UI's `<ui-chart>` -- what `a sales report is a chart`
 * extends, and its kinds, `BarChart` ... (epic `ui-chart` P2).
 * - Its type's description is `static chart`:  `<ui-chart>`'s JSON, as its type's lines say;
 *   none of its own, the magic chart, its marks picked from its rows' columns.
 * - Its rows are its `data`:  `draw a sales report of its sales` makes one with them.
 * - Its words around the chart are properties, so each chart may say its own:  `title`, `subtitle`, `note`, `source`
 *   (the detailed chart page's "Words around it");  each one set wins over its type's description.
 * - Drawn as `core.drawChart()` draws:  a `<ui-chart>`, its rows and its description handed in.
 * - Made one of a kind by its name (`monthly sales is a bar chart`) once epic `language` T171 lets any kind be;
 *   until then a chart type, then a new one drawn.
 */
export class Chart extends View {
  /** The chart's description, `<ui-chart>`'s JSON:  each chart type says its own;  none of its own, the magic chart. */
  static chart: Record<string, unknown> = { magic: {} }

  /** Its rows:  a spell list, or an array;  read as it draws, so a changed list draws it again. */
  @prop()
  accessor data: unknown

  /** Its heading, over the chart:  `its title is "Monthly sales"`. */
  @prop({ type: "text" })
  accessor title: string | undefined

  /** A line under its heading. */
  @prop({ type: "text" })
  accessor subtitle: string | undefined

  /** A note under the chart. */
  @prop({ type: "text" })
  accessor note: string | undefined

  /** Where its numbers come from, under the chart:  `its source is "Finance"`. */
  @prop({ type: "text" })
  accessor source: string | undefined

  /** Its description as drawn:  its type's, then each of its own words around it that's set. */
  get chartDescription(): Record<string, unknown> {
    const description = { ...(this.constructor as typeof Chart).chart }
    for (const name of WORDS_AROUND) {
      const value = this[name]
      if (value !== undefined && value !== null && value !== "") description[name] = value
    }
    return description
  }

  /** A `<ui-chart>` of its rows, as its description says. */
  draw(): Drawing {
    return core.drawChart(this.data, this.chartDescription)
  }
}

/** Its words around the chart, each a key of `<ui-chart>`'s description too (`note` is Plot's `caption`, later). */
const WORDS_AROUND = ["title", "subtitle", "note", "source"] as const
