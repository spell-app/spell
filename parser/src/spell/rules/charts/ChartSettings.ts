import { P } from "spell/parser/parser"

/**
 * `chart_settings` rule:  a list of a chart's settings, joined by commas and `and` (epic `ui-chart` P2):
 * `dashed, smooth, shows dots and uses the right axis`.
 * - Each item a `chart_setting_words`;  read by `settingsOf()`.
 * - Compiles to nothing by itself.
 */
export class ChartSettings extends P.Repeat {}
