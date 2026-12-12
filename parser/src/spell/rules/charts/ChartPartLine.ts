import { P } from "spell/parser/parser"
import { Wording } from "spell/parser/spell/rules/expressions"
import { ChartLine } from "./ChartLine"
import type { ChartLineSays, ChartPart } from "./chartLines.shared"

/**
 * `chart_part_line` rule:  one of a chart's parts, an axis or its legend, and how it's shown (epic `ui-chart` P2, Q23).
 * - e.g. `its y axis shows money`, `its x axis shows abbreviated months`, `its right axis shows thousands`
 * - e.g. `its y axis shows 1 decimal`, `its y axis shows 2 decimals`
 * - e.g. `its legend is at the top` (`bottom`, `left`, `right`);  `its x axis is at the top`
 * - e.g. `its y axis`, alone, with every detail on the lines under it
 * - A value AND lines under it, in a chart only (Q3):  `its y axis shows money`, then `its title is "Revenue"` under it.
 *   Its lines are about the part:  its title (`chart_words_line`), `its labels are tilted`, and an `it ...` line
 *   (`it is on a log scale`, `it goes from 0 to 400000 in steps of 50000`).
 * - Format words only, never d3's codes (Q7):  `<ui-chart>` turns each into its format.
 */
export class ChartPartLine extends ChartLine<
  "part" | "format?" | "decimals?" | "place?" | "with_nested_statements?" | "body?"
> {
  saysOf(match: P.MatchFor<this>): ChartLineSays {
    const { part, format, decimals, place } = match.groups
    const which = Wording.meaningOf(part) as ChartPart
    const shows = decimals
      ? `${decimals.value} decimal${Number(decimals.value) === 1 ? "" : "s"}`
      : format
        ? `${Wording.meaningOf(format)}`.replace(/_/g, " ")
        : undefined
    return {
      line: "part",
      part: which,
      ...(shows && { format: shows }),
      ...(place && { at: Wording.meaningOf(place) })
    }
  }
}
