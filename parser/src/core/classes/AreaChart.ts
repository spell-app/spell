// Import directly to avoid circular import
import { Chart } from "./Chart"

/**
 * `AreaChart`:  a `Chart` of areas -- what `a sales report is a area chart` extends (epic `ui-chart` P2).
 * - With no layers of its own, the magic chart, keeping its kind:  the columns picked from its rows,
 *   drawn as areas (`areaY`).
 */
export class AreaChart extends Chart {
  static chart: Record<string, unknown> = { magic: { type: "areaY" } }
}
