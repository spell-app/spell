import { P } from "spell/parser/parser"
import { Wording } from "spell/parser/spell/rules/expressions"
import { textIn } from "spell/parser/spell/rules/places"
import { ChartLine } from "./ChartLine"
import type { ChartLineSays } from "./chartLines.shared"

/**
 * `chart_colours_line` rule:  the colours a chart's series take (epic `ui-chart` P2).
 * - e.g. `its colours are blues` (`greens`, `reds`, `warm`, `cool`, `red to blue`, `red to green`):  a scheme
 * - e.g. `its colours are east in blue, west in orange`:  each value's colour, Spell's colour words
 * - No word on these lists holds "and":  `red to blue`, never "red and blue", so a list's `and` always joins two items.
 * - Becomes the colour scale's `scheme`, or its `domain` and `range`.
 */
export class ChartColoursLine extends ChartLine<"scheme?" | "pairs?"> {
  saysOf(match: P.MatchFor<this>): ChartLineSays {
    const { scheme, pairs } = match.groups
    if (scheme) return { line: "colours", scheme: Wording.meaningOf(scheme) }
    const items = (pairs?.items ?? []).map((item) => {
      const { value, colour } = item.groups as { value: P.Match; colour: P.Match }
      return { value: textIn(value), colour: `${Wording.meaningOf(colour)}` }
    })
    return { line: "colours", pairs: items }
  }
}
