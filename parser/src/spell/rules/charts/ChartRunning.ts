import { P } from "spell/parser/parser"

/**
 * `chart_running` rule:  a running average or total, worked out along a chart's groups (epic `ui-chart` P2, Q24).
 * - e.g. `the 3-month average`:  each month's total, averaged with the two before it;
 *   `k` is how many groups back, this one included
 * - e.g. `the running total`, `the running average`:  from the first group on
 * - Spanish:  `la media de 3 meses`, `el total acumulado`, `la media acumulada`.
 * - Worked out by `<ui-chart>` within each small chart, so one chart for each year starts again each January (Q8).
 * - Read by `chartLayerOf()`;  compiles to nothing by itself.
 */
export class ChartRunning extends P.Sequence<"k?|step?|which?"> {}
