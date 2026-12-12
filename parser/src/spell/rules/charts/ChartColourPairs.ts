import { P } from "spell/parser/parser"

/**
 * `chart_colour_pairs` rule:  values and their colours, `east in blue, west in orange`.
 * - Read by `chart_colours_line`.
 */
export class ChartColourPairs extends P.Repeat {}
