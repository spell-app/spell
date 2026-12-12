import { P } from "spell/parser/parser"

/**
 * `chart_colour_pair` rule:  one value and its colour, `east in blue`.
 * - Read by `chart_colours_line`.
 */
export class ChartColourPair extends P.Sequence<"value|colour"> {}
