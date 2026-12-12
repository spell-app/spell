import { P } from "spell/parser/parser"
import { Wording } from "spell/parser/spell/rules/expressions"
import { ChartLine } from "./ChartLine"
import { settingsOf } from "./ChartSettingWords"
import { chartLayerOf, type ChartKind, type ChartMeasureGroups } from "./charts.shared"
import type { ChartLineSays } from "./chartLines.shared"
import { refuseChartWords } from "./DrawChart"

/**
 * `chart_layer_line` rule:  one layer of a chart, as a sentence grown from the one-liner (epic `ui-chart` P2, Q15).
 * - e.g. `stacked bars with the total of amount for each month and a colour for each region`
 * - e.g. `a line with the 3-month average for each month, in black, titled "Average"`
 * - e.g. `a dashed line with the average of amount`, `dots with the biggest of amount for each region`,
 *   `an area with the running total of amount for each month`
 * - The one-liner without its `draw a ... chart of`:  the same measure words (`CHART_LAYER_MEASURE_EN`).
 * - Any number of settings after commas (`chart_settings`):  `, in black, dashed, smooth, shows dots` (Owen:
 *   "don't limit the number");  and any of them on an `it ...` line under it (`chart_settings_line`).
 * - Left out, from the layer above (as ggplot2 does):  its `for each`;  and what a running average with no `of`
 *   averages (`chartDescriptionFor()`).
 * - "line" is data here, after `with`;  `a dashed line at 300000` is a reference line (`chart_reference_line`).
 * - Refused as the one-liner is:  `stacked` with no colour for each something, anything but bars lying down.
 */
export class ChartLayerLine extends ChartLine<
  | "stacked?"
  | "horizontal?"
  | "dashed?"
  | "mark"
  | "running?"
  | "reduce?"
  | "field?"
  | "group?"
  | "series?"
  | "settings?"
  | "with_nested_statements?"
  | "body?"
> {
  saysOf(match: P.MatchFor<this>): ChartLineSays | string | undefined {
    const { groups } = match
    const kind = Wording.meaningOf(groups.mark) as ChartKind
    const refused = refuseChartWords(match, kind, groups as ChartMeasureGroups)
    if (refused !== match) return `${refused.message ?? ""}`
    const settings = settingsOf(groups.settings)
    if (groups.dashed) settings.unshift({ words: `${groups.dashed.raw}`, look: "dashed" })
    return { line: "layer", layer: chartLayerOf(kind, groups), settings }
  }
}
