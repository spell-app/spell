import { P } from "spell/parser/parser"
import { Wording } from "spell/parser/spell/rules/expressions"
import { textIn } from "spell/parser/spell/rules/places"
import type { ChartLook, ChartSetting, ChartShown } from "./chartLines.shared"

/**
 * `chart_setting_words` rule:  one setting of a chart's layer, reference line or axis, in a list (epic `ui-chart` P2).
 * - e.g. `dashed`, `is smooth`, `not dashed`, `stacked to 100%`;  `in black`;  `titled "Average"`;  `on the right axis`, `uses the right axis`
 * - e.g. `shows dots`, `dots`, `shows no legend`;  `goes from 0 to 400000 in steps of 50000`
 * - Its verb may be left out, carried from the item before it:  `it is dashed, smooth, shows dots`.
 *   The words alone say which setting it is, so a carried verb never changes what an item means.
 * - `not` and `no` belong to their own item only (`notOf()` is per item).
 * - Read by `settingOf()`;  compiles to nothing by itself.
 */
export class ChartSettingWords extends P.Sequence<"verb?|negated?|look?|full?|percent?|colour?|title?|side?|shown?|from?|to?|step?"> {}

/** The setting `item` says, from its groups. */
export function settingOf(item: P.Match): ChartSetting {
  const { verb, negated, look, full, colour, title, side, shown, from, to, step } = item.groups as Partial<
    Record<string, P.Match>
  >
  const number = (each: P.Match | undefined) => Number(each?.value)
  return {
    words: item.inputText.trim(),
    ...(verb && { hasVerb: true }),
    ...(negated && { negated: true }),
    ...(look && { look: Wording.meaningOf(look) as ChartLook }),
    ...(full && { look: "stacked_to_100" as const }),
    ...(shown && { shown: Wording.meaningOf(shown) as ChartShown }),
    ...(colour && { colour: Wording.meaningOf(colour) }),
    ...(title && { title: textIn(title) }),
    ...(side && { axis: Wording.meaningOf(side) as "left" | "right" }),
    ...(from && to && { range: { from: number(from), to: number(to), ...(step && { step: number(step) }) } })
  }
}

/** The settings `list` holds, a `chart_settings` list's items in order. */
export function settingsOf(list: P.Match | undefined): ChartSetting[] {
  return (list?.items ?? []).map(settingOf)
}
