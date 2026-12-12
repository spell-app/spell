import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { Wording } from "spell/parser/spell/rules/expressions"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { plainValueAST, textIn } from "spell/parser/spell/rules/places"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"
import {
  chartColumnsOf,
  chartDescriptionOf,
  chartLayerOf,
  rowTypeOf,
  unknownColumnIn,
  type ChartColumn,
  type ChartKind,
  type ChartMeasureGroups
} from "./charts.shared"

/**
 * `draw_chart` rule:  draw a chart of some rows in one line (epic `ui-chart` P2, Q16).
 * - e.g. `draw a bar chart of the sales with the total of amount for each month`
 * - e.g. `draw a stacked bar chart of the sales with the total of amount for each month and a colour for each region`
 * - e.g. `draw a horizontal bar chart of its sales with the number of sales for each region, titled "Regions"`
 * - e.g. `draw a chart of the sales`:  the MAGIC chart, what to draw picked from the rows' columns (Q20)
 * - e.g. `draw a chart of the sales with a dot for each sale`:  magic, one dot a row, nothing added up
 * - Always `a` (or `an`), never `the`:  `draw the bar chart of its sales` draws a drawing called "bar chart"
 *   (`draw_slot`), as it did before charts.
 * - `of` names the rows;  `with` what's measured;  `for each` groups (`CHART_MEASURE_EN`).
 * - `stacked` needs a colour for each something:  without one, nothing is piled up, and the line is refused.
 * - `horizontal` only lies bars down.
 * - A column must be one the rows have, when their kind of thing is known;  the magic chart is handed those columns,
 *   with their kinds, in the order the kind declares them (`chartColumnsOf()`).
 * - Compiles to `core.drawChart(rows, description)`:  a `<ui-chart>` handed the rows and its description,
 *   in Plot's JSON (`chartDescriptionOf()`).
 */
export class DrawChart extends SpellStatement<
  "kind|rows|stacked?|horizontal?|dots?|each?|reduce?|field?|group?|series?|title?",
  { columns?: ChartColumn[] }
> {
  /** An expression (JSX `{draw a bar chart of ...}`) AND a statement, as `draw_thing` is. */
  @proto static alias = ["statement", "expression"]
  /** Over `draw_thing`'s `draw {expression}`, which can't read the words anyway. */
  @proto static priority = Priority.specific

  /** Refused:  `stacked` with nothing to pile up, `horizontal` on anything but bars. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    const refused = refuseChartWords(match, DrawChart.kindOf(match), match.groups, match.groups.rows)
    if (refused !== match) return refused
    const type = rowTypeOf(match.groups.rows)
    if (type && !match.groups.group) match.data.columns = chartColumnsOf(type)
    return match
  }

  getAST(match: P.MatchFor<this>): P.ASTCoreMethodInvocation {
    const { groups } = match
    const kind = DrawChart.kindOf(match)
    const layer = chartLayerOf(kind, groups)
    const title = groups.title ? textIn(groups.title) : undefined
    const description = chartDescriptionOf(layer, { title, columns: match.data.columns, each: !!groups.dots })
    return new P.ASTCoreMethodInvocation(match, {
      methodName: "drawChart",
      args: [P.asAST<P.ASTExpression>(groups.rows.AST), plainValueAST(match, description)]
    })
  }

  /** The kind of chart `match` names:  `bar` for `a bar chart`, `chart` for a plain one. */
  static kindOf(match: P.Match): ChartKind {
    if ((match.groups as { dots?: P.Match }).dots) return "dot"
    return (Wording.meaningOf((match.groups as { kind?: P.Match }).kind) ?? "chart") as ChartKind
  }
}

/**
 * `match`, refused when its words can't be drawn (the one-liner, the one-off and the chart type all ask):
 * - a column the rows' kind of thing doesn't have, when it's known:  `the total of amout`
 * - `stacked` with no colour for each something:  nothing to pile up
 * - `stacked` or `horizontal` on a plain chart, a line or a dot chart:  only bars (and areas, stacked) do
 */
export function refuseChartWords(match: P.Match, kind: ChartKind, groups: ChartMeasureGroups, rows?: P.Match): P.Match {
  const language = SP.Language.of(match.scope)
  const column = unknownColumnIn(rows, groups)
  if (column) return SpellStatement.refuse(match, language.parserMessage("chart-column-unknown", { column }))
  if (groups.horizontal && kind !== "bar")
    return SpellStatement.refuse(match, language.parserMessage("chart-horizontal-bars-only"))
  if (groups.stacked && kind !== "bar" && kind !== "area")
    return SpellStatement.refuse(match, language.parserMessage("chart-stacked-bars-only"))
  if (groups.stacked && !groups.series)
    return SpellStatement.refuse(match, language.parserMessage("chart-stacked-needs-colour"))
  return match
}
