import { P } from "spell/parser/parser"
import { Wording } from "spell/parser/spell/rules/expressions"
import { textIn } from "spell/parser/spell/rules/places"
import { ChartLine } from "./ChartLine"
import type { ChartLinePlace, ChartLineSays, CHART_WORDS } from "./chartLines.shared"

/**
 * `chart_words_line` rule:  the words around a chart, or around one of its parts (epic `ui-chart` P2).
 * - e.g. `its title is "Monthly revenue"`, `its subtitle is "..."`, `its note is "Before tax"`,
 *   `its source is "Finance"`, `its description is "..."` (what a screen reader says, over the one written for it)
 * - Under an axis or the legend, `its title is "Revenue"` is that part's name;  `its labels are tilted` turns its ticks.
 * - In a chart type, each is a DEFAULT each chart may change (`new SalesReport({ title: "Other" })`):
 *   it goes in the type's description, never a fixed getter (`Chart.chartDescription`).
 */
export class ChartWordsLine extends ChartLine<"words?" | "value?" | "tilted?"> {
  saysOf(match: P.MatchFor<this>): ChartLineSays {
    const { words, value, tilted } = match.groups
    if (tilted) return { line: "words", words: "tilted" }
    return { line: "words", words: Wording.meaningOf(words) as (typeof CHART_WORDS)[number], value: textIn(value) }
  }

  /** Under the chart;  under an axis or the legend, its title, and an axis' tilted labels. */
  protected fitsIn(place: ChartLinePlace, says: ChartLineSays): boolean {
    if (says.line !== "words") return false
    if (place === "chart") return says.words !== "tilted"
    if (place === "axis") return says.words === "title" || says.words === "tilted"
    return place === "legend" && says.words === "title"
  }
}
