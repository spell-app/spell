import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"
import { ChartLine } from "./ChartLine"
import { settingsOf } from "./ChartSettingWords"
import type { ChartLinePlace, ChartLineSays } from "./chartLines.shared"

/**
 * `chart_settings_line` rule:  settings on a line of their own, the verb carried along the list (epic `ui-chart` P2, Q15).
 * - e.g. `it is dashed, smooth, shows dots and uses the right axis`, under a layer
 * - e.g. `it is on a log scale and shows grid lines`, under an axis
 * - e.g. `it shows no legend`, right under the chart
 * - Spanish leaves the subject out:  `es discontinua, suave y muestra puntos`.
 * - Dots are `it shows dots` (Q25):  `it has dots` keeps declaring a property, in a chart type too.
 * - What the place takes (`CHART_SETTING_PLACES`):  a setting anywhere else is refused, naming where it goes.
 * - `not` and `no` belong to their own item:  `it is not dashed, smooth` is smooth, and warns, suggesting
 *   `it is smooth and not dashed` (`chart-negative-carried`).
 * - An `its ...` setting inside the list is refused, with the fix:  its own line, as its value runs to the line's end
 *   (`chart-its-in-a-list`).
 */
export class ChartSettingsLine extends ChartLine<"settings"> {
  /**
   * As every chart line;  a line that only fails on an `its ...` setting inside its list is refused, saying to put it
   * on its own line.
   */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens)
    if (match && match.length >= tokens.length) return match
    if (!P.SubjectScope.of(scope)?.subjectType?.isA("Chart")) return match
    if (!ChartSettingsLine.hasItsInAList(scope, tokens)) return match
    const message = SP.Language.of(scope).parserMessage("chart-its-in-a-list")
    // The whole line, refused:  `refuse()` reads only these three
    return SpellStatement.refuse({ scope, tokens, rule: this } as unknown as P.Match, message)
  }

  saysOf(match: P.MatchFor<this>): ChartLineSays {
    const settings = settingsOf(match.groups.settings)
    const negated = settings.findIndex(
      (setting, at) => setting.negated && settings[at + 1] && !settings[at + 1]!.hasVerb
    )
    if (negated >= 0) {
      const params = { negated: settings[negated]!.words, next: settings[negated + 1]!.words }
      SP.SpellWarnings.note(match, SP.Language.of(match.scope).parserMessage("chart-negative-carried", params))
    }
    return { line: "settings", settings }
  }

  /** Anywhere in a chart's lines. */
  protected fitsIn(_place: ChartLinePlace): boolean {
    return true
  }

  /**
   * Does the line end in an `its ...` line of its own, after a comma or an `and`:
   * `it is dashed and its y axis shows money`?  Tried at each word from the third on:  only on a line nothing else read.
   */
  private static hasItsInAList(scope: P.Scope, tokens: P.Token[]): boolean {
    const chartScope = ChartSettingsLine.chartScopeOf(scope)
    const rules = ITS_LINES.map((name) => scope.parser?.rules[name]).filter((rule) => !!rule)
    for (let at = 3; at < tokens.length; at++) {
      const rest = tokens.slice(at)
      if (rules.some((rule) => rule.parse(chartScope, rest)?.length === rest.length)) return true
    }
    return false
  }

  /** The chart's own scope, above every chart line's:  an `its ...` line is tried where it would go. */
  private static chartScopeOf(scope: P.Scope): P.Scope {
    let subjectScope = P.SubjectScope.of(scope)
    while (subjectScope?.declaredBy?.rule instanceof ChartLine) {
      subjectScope = P.SubjectScope.of(subjectScope.parentScope)
    }
    return subjectScope ?? scope
  }
}

/** The `its ...` lines a list can't hold. */
const ITS_LINES = ["chart_words_line", "chart_part_line", "chart_colours_line"]
