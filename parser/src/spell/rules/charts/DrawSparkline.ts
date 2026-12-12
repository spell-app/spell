import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { Wording } from "spell/parser/spell/rules/expressions"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { fieldNamed, plainValueAST, textIn } from "spell/parser/spell/rules/places"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"
import { rowTypeOf } from "./charts.shared"

/**
 * `draw_sparkline` rule:  draw a sparkline, a tiny chart the size of a word, of a list of numbers
 * (epic `ui-chart` P3, Q12, Q13).
 * - e.g. `draw a sparkline of its weekly visits`:  one thing's own list of numbers
 * - e.g. `draw a sparkline of the sales with the amount of each`:  one number taken from each of many things (Q12 B)
 * - e.g. `draw a bar sparkline of its weekly visits`, `draw a win and loss sparkline of its scores`
 * - e.g. `draw a sparkline of its weekly visits marking the highest and lowest, with a normal range from 20 to 40`
 * - Its settings, a list (`sparkline_settings`):  `marking the first and last`, `marking the highest and lowest`,
 *   `with its last value`, `with a normal range from 20 to 40`, `starting at zero`.
 *   - The last value is ALWAYS marked, after Tufte:  `marking ...` adds to it, and `with its last value` says it.
 * - A list of things with no `with the ... of each`:  refused, saying to name the number.
 *   A number named that the things don't have:  refused, as a chart's column is.
 * - Always `a` (or `an`), as `draw_chart` is.
 * - Compiles to `core.drawSparkline(values, settings)`:  a `<ui-sparkline>` of Spell UI's, its numbers read as it draws.
 */
export class DrawSparkline extends SpellStatement<"kind|values|key?|settings?"> {
  /** An expression (`{draw a sparkline of its weekly visits}`) AND a statement, as `draw_chart` is. */
  @proto static alias = ["statement", "expression"]
  /** Over `draw_thing`'s `draw {expression}`. */
  @proto static priority = Priority.specific

  /** Refused:  things with no number named, or a number the things don't have. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    const { values, key } = match.groups
    const type = rowTypeOf(values)
    const language = SP.Language.of(scope)
    if (type && !key) return SpellStatement.refuse(match, language.parserMessage("sparkline-name-the-number"))
    if (type && key && !type.hasProperty(textIn(key))) {
      return SpellStatement.refuse(match, language.parserMessage("chart-column-unknown", { column: textIn(key) }))
    }
    return match
  }

  getAST(match: P.MatchFor<this>): P.ASTCoreMethodInvocation {
    const { values, key, settings } = match.groups
    const kind = sparklineKindOf(match.groups.kind)
    const description = {
      ...(kind !== "line" && { kind }),
      ...(key && { key: fieldNamed(textIn(key)) }),
      ...sparklineSettingsOf(settings),
      label: labelOf(values, key)
    }
    return new P.ASTCoreMethodInvocation(match, {
      methodName: "drawSparkline",
      args: [P.asAST<P.ASTExpression>(values.AST), plainValueAST(match, description)]
    })
  }
}

/** The kinds of sparkline, as `sparkline_kind` means them:  `<ui-sparkline>`'s `kind`. */
export const SPARKLINE_KINDS = ["line", "bars", "win-loss"] as const

/** A kind of sparkline:  see `SPARKLINE_KINDS`. */
export type SparklineKind = (typeof SPARKLINE_KINDS)[number]

/** The points a sparkline may mark, as `sparkline_mark` means them:  `<ui-sparkline>`'s `marks`. */
export const SPARKLINE_MARKS = ["first", "last", "highest", "lowest"] as const

/** What a sparkline's settings say, as `<ui-sparkline>` takes them. */
export type SparklineDrawSettings = {
  /** the points marked, `"last highest lowest"`:  always `last` first */
  marks: string
  /** a shaded band, `"20 40"` */
  normalRange?: string
  /** `zero`:  starting at zero */
  range?: "zero"
}

/** What `sparkline_kind` means by each kind's words:  its group names (`wins`, as a group's name can't hold a `-`). */
export const SPARKLINE_KIND_WORDS = ["line", "bars", "wins"] as const

/** The kind `kind` (a `sparkline_kind` match) means:  `line` when it says none. */
export function sparklineKindOf(kind: P.Match | undefined): SparklineKind {
  const meaning = Wording.meaningOf(kind) ?? "line"
  return meaning === "wins" ? "win-loss" : (meaning as SparklineKind)
}

/**
 * The settings a `sparkline_settings` list says.
 * - The last value is always marked (Tufte's end dot):  the marks named add to it, in the order first said.
 */
export function sparklineSettingsOf(list: P.Match | undefined): SparklineDrawSettings {
  const marks = new Set<string>(["last"])
  let normalRange: string | undefined
  let range: "zero" | undefined
  for (const item of list?.items ?? []) {
    const { mark, low, high, zero } = item.groups as Partial<Record<string, P.Match>>
    const meaning = Wording.meaningOf(mark)
    if (meaning) marks.add(meaning)
    if (low && high) normalRange = `${Number(low.value)} ${Number(high.value)}`
    if (zero) range = "zero"
  }
  return { marks: [...marks].join(" "), ...(normalRange && { normalRange }), ...(range && { range }) }
}

/**
 * The words a screen reader names the sparkline by:  what it draws, as the line says it.
 * - `its weekly visits` => `its weekly visits`;  `the sales with the amount of each` => `amount`
 * - As written, never cut down:  rule code reads no word it matched (its articles are each language's own).
 */
function labelOf(values: P.Match, key: P.Match | undefined): string {
  return key ? textIn(key) : values.inputText.trim()
}
