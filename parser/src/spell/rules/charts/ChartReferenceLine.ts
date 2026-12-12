import { P } from "spell/parser/parser"
import { ChartLine } from "./ChartLine"
import { settingsOf } from "./ChartSettingWords"
import type { ChartLineSays } from "./chartLines.shared"

/**
 * `chart_reference_line` rule:  a line across a chart at a value, or a band between two (epic `ui-chart` P2).
 * - e.g. `a dashed line at 300000, titled "Goal"`:  a rule across, its name at its right end
 * - e.g. `a band from 50 to 80, titled "Normal"`:  a shaded band
 * - "line" is a reference line here, after `at`;  `a line with ...` is a layer (`chart_layer_line`).
 * - Its settings after commas, or on an `it ...` line under it:  its looks, its colour, its name.
 * - Becomes a `ruleY` (or a `rectY`) on rows of its own, and a `text` mark for its name;  repeated in each small chart.
 */
export class ChartReferenceLine extends ChartLine<
  "dashed?" | "at?" | "from?" | "to?" | "settings?" | "with_nested_statements?" | "body?"
> {
  saysOf(match: P.MatchFor<this>): ChartLineSays {
    const { dashed, at, from, to } = match.groups
    const settings = settingsOf(match.groups.settings)
    if (dashed) settings.unshift({ words: `${dashed.raw}`, look: "dashed" })
    const number = (each: P.Match | undefined) => (each ? Number(each.value) : undefined)
    if (at) return { line: "reference", at: number(at), settings }
    return { line: "reference", from: number(from), to: number(to), settings }
  }
}
