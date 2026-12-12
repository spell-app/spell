// Import directly to avoid circular import
import { Chart } from "./Chart"

/**
 * `LineChart`:  a `Chart` of lines -- what `a sales report is a line chart` extends (epic `ui-chart` P2).
 * - With no layers of its own, the magic chart, keeping its kind:  the columns picked from its rows,
 *   drawn as lines (`lineY`).
 */
export class LineChart extends Chart {
  static chart: Record<string, unknown> = { magic: { type: "lineY" } }
}
