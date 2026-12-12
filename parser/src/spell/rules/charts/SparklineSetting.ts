import { P } from "spell/parser/parser"

/**
 * `sparkline_setting` rule:  one setting of a sparkline, in a list (epic `ui-chart` P3).
 * - e.g. `marking the highest`, then `lowest`:  a mark alone carries the `marking` before it, so
 *   `marking the highest and lowest` is two items, never a list inside the list
 *   (a list inside took the `and` and `,` after its last item, and the settings after it were lost)
 * - e.g. `with its last value`
 * - e.g. `with a normal range from 20 to 40`, `starting at zero`
 * - Read by `sparklineSettingsOf()`;  compiles to nothing by itself.
 */
export class SparklineSetting extends P.Sequence<"mark?|last?|low?|high?|zero?"> {}
