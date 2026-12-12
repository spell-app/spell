import { P } from "spell/parser/parser"
import { fieldNamed, textIn } from "spell/parser/spell/rules/places"
import { ChartLine } from "./ChartLine"
import type { ChartLineSays } from "./chartLines.shared"

/**
 * `chart_panels_line` rule:  the same chart repeated, one small chart for each value of a column (epic `ui-chart` P2).
 * - e.g. `one chart for each year`;  two columns, across and down:  `one chart for each year and region`
 * - "one chart for each" makes panels;  a layer's `for each` groups, and `for each ... in` loops:
 *   the noun in front decides.
 * - Each layer gets Plot's `fx` (and `fy`);  reference lines repeat in each by themselves.
 * - A running average starts again in each small chart (Q8).
 */
export class ChartPanelsLine extends ChartLine<"across" | "down?"> {
  saysOf(match: P.MatchFor<this>): ChartLineSays {
    const { across, down } = match.groups
    return {
      line: "panels",
      across: fieldNamed(textIn(across)),
      ...(down && { down: fieldNamed(textIn(down)) })
    }
  }
}
