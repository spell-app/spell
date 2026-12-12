import { P } from "spell/parser/parser"

/**
 * `sparkline_settings` rule:  a sparkline's settings, joined by commas and `and` (epic `ui-chart` P3):
 * `marking the highest and lowest, with a normal range from 20 to 40`.
 * - Each item a `sparkline_setting`;  read by `sparklineSettingsOf()`.
 */
export class SparklineSettings extends P.Repeat {}
