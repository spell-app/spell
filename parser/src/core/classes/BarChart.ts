// Import directly to avoid circular import
import { Chart } from "./Chart"

/**
 * `BarChart`:  a `Chart` of bars -- what `a sales report is a bar chart` extends (epic `ui-chart` P2).
 * - With no layers of its own, the magic chart, keeping its kind:  the columns picked from its rows,
 *   drawn as bars (`barY`).
 */
export class BarChart extends Chart {
  static chart: Record<string, unknown> = { magic: { type: "barY" } }
}
