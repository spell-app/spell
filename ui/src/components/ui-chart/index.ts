/**
 * The chart family:
 * defines `<ui-chart>`, and exports its component, `UIChart`, and its DOM element class, `DOMChartElement`.
 * - SIDE EFFECTS:  importing it defines the tag, and the tags it uses:
 *   - `<ui-dropdown>`, `<ui-item>` and `<ui-icon>`:  its menu
 *   - `<ui-section>` and `<ui-table>`:  its data, shown as a table
 * - Also the library's `spell/ui/ui-chart` entry.
 * - Observable Plot is NOT in this chunk:  `PlotEngine` loads on the first draw (`UIChart.engines`).
 */

import { DOMChartElement, UIChart } from "./UIChart"

import "spell/ui/components/ui-dropdown"
import "spell/ui/components/ui-item"
import "spell/ui/components/ui-icon"
import "spell/ui/components/ui-section"
import "spell/ui/components/ui-table"

UIChart.define()

export { UIChart, DOMChartElement }
export type * from "./UIChart.types"
