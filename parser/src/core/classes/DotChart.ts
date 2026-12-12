// Import directly to avoid circular import
import { Chart } from "./Chart"

/**
 * `DotChart`:  a `Chart` of dots -- what `a sales report is a dot chart` extends.
 * - With no layers of its own, the magic chart, keeping its kind:  the columns picked from its rows,
 *   drawn as dots (`dot`).
 */
export class DotChart extends Chart {
  static chart: Record<string, unknown> = { magic: { type: "dot" } }
}
