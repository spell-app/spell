import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { Priority } from "spell/parser/spell/rules/rules.types"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"

/**
 * `draw_chart_type` rule:  feed rows into a chart type of the program's own, and draw it (epic `ui-chart` P2, Q18).
 * - e.g. `draw a sales report of its sales`, after `a sales report is a bar chart`
 * - `a`, never `the`:  `draw the sales report of its sales` draws a drawing called "sales report" (`draw_slot`),
 *   as it did before charts.
 * - Its name is read whole, as declared:  Spanish's `dibujar un informe de ventas de sus ventas` reads
 *   `informe de ventas`, never splitting it at a `de`.
 * - Only a type made from `chart`, and not a kind of chart spell knows (`draw a bar chart of ...` is `draw_chart`'s).
 * - The same as `draw a new sales report with data its sales`:
 *   compiles to `core.drawThing(new SalesReport({ data: this.sales }))`.
 */
export class DrawChartType extends SpellStatement<"chartType|rows"> {
  /** An expression (JSX `{draw a sales report of ...}`) AND a statement, as `draw_thing` is. */
  @proto static alias = ["statement", "expression"]
  /** Over `draw_thing`'s `draw {expression}`, which can't read the words anyway. */
  @proto static priority = Priority.specific

  /** Only a chart type of the program's own. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    const { scopeType } = (match?.groups.chartType.data ?? {}) as { scopeType?: unknown }
    // spell's own kinds (`bar chart`) were declared by nobody:  `draw_chart` draws those
    if (!(scopeType instanceof P.TypeScope) || !scopeType.isA("Chart") || !scopeType.declaredBy) return undefined
    return match
  }

  getAST(match: P.MatchFor<this>): P.ASTCoreMethodInvocation {
    const { chartType, rows } = match.groups
    const made = new P.ASTNewInstanceExpression(match, {
      type: P.matchAST<P.ASTTypeExpression>(chartType),
      props: new P.ASTObjectLiteral(match, {
        properties: [
          new P.ASTObjectLiteralProperty(match, { property: DATA as never, value: P.asAST<P.ASTExpression>(rows.AST) })
        ]
      })
    })
    return new P.ASTCoreMethodInvocation(match, { methodName: "drawThing", args: [made] })
  }
}

/** The chart's rows, its `data` property (`Chart.data`, in the core). */
const DATA = "data"
