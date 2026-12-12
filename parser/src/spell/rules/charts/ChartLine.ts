import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { plainValueAST } from "spell/parser/spell/rules/places"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"
import {
  CHART_SETTING_PLACES,
  chartDescriptionFor,
  placeFor,
  type ChartLinePlace,
  type ChartLineSays,
  type ChartSetting,
  type GatheredLine
} from "./chartLines.shared"
import type { ChartKind } from "./charts.shared"

/**
 * A line under a chart, saying one thing about it:  the base of each chart line rule (epic `ui-chart` P2, chunk C).
 * - e.g. a layer, `stacked bars with the total of amount for each month and a colour for each region`;
 *   a reference line, `a dashed line at 300000, titled "Goal"`;  a part, `its y axis shows money`;
 *   a list of settings, `it is dashed, smooth, shows dots and uses the right axis`.
 * - Only in a chart's lines:  a chart type's body (`a sales report is a chart`), and the lines under one of these.
 *   Anywhere else its words are plain words, and other rules read them.
 * - Over every other reading of the same words there (`Priority.kindsOwnLine`):  in a chart type,
 *   `its title is "Sales"` is the chart's title, a default each chart may change, never a fixed getter.
 * - The chart's FIRST line compiles to its whole description, `static chart = { marks: [...], y: {...} }`
 *   (`Chart.chart`, in the core), gathered from every chart line in its body and the lines under them;
 *   the rest compile to nothing.
 * - A line under a chart line is about THAT part:  `its title is "Revenue"` under `its y axis shows money` names the
 *   axis.  So each one takes the lines under it, in a scope of its own (`getNestedScopeForMatch()`).
 */
export abstract class ChartLine<Groups extends string> extends SpellStatement<Groups, ChartLineData> {
  @proto static alias = "statement"
  @proto static priority = Priority.kindsOwnLine
  /** The lines under it compile beside it:  nothing, or a line's error where it is. */
  @proto static flatBody = true

  /** The lines indented under it are about it, colon or not. */
  takesNestedBody(_match: P.Match): boolean {
    return !!this.bodySpec
  }

  /**
   * Only in a chart's lines;  notes what the line says (`saysOf()`), where it sits, and the chart it's in.
   * - Refuses a setting the line's place can't take, naming where it goes.
   */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const subjectScope = P.SubjectScope.of(scope)
    const subject = subjectScope?.subjectType
    if (!subject?.isA("Chart")) return undefined
    const match = super.parse(scope, tokens)
    if (!match) return undefined
    const above = subjectScope?.declaredBy
    const place = above?.rule instanceof ChartLine ? ((above.data as ChartLineData).place ?? "chart") : "chart"
    const says = this.saysOf(match as P.MatchFor<this>)
    if (!says) return undefined
    if (typeof says === "string") return SpellStatement.refuse(match, says)
    if (!this.fitsIn(place, says)) return undefined
    const settings = "settings" in says ? says.settings : []
    const misplaced = settings.find((setting) => !CHART_SETTING_PLACES[settingsPlace(says, place)](setting))
    if (misplaced) return ChartLine.refuseMisplaced(match, misplaced)
    const data = match.data as ChartLineData
    data.says = says
    data.place = ChartLine.placeOf(says, place)
    if (!(above?.rule instanceof ChartLine)) {
      data.chart = above
      data.kind = kindOf(subject)
    }
    return match
  }

  /**
   * What `match` says;  `undefined` when its words aren't a chart line after all, or a refusal's message.
   * - A lookup:  call it WHILE PARSING.
   */
  abstract saysOf(match: P.MatchFor<this>): ChartLineSays | string | undefined

  /** May a line saying `says` sit at `place`?  Most lines go under the chart only. */
  protected fitsIn(place: ChartLinePlace, _says: ChartLineSays): boolean {
    return place === "chart"
  }

  /** Where the lines under one saying `says` sit:  under a layer, a reference line, an axis or the legend. */
  private static placeOf(says: ChartLineSays, place: ChartLinePlace): ChartLinePlace {
    if (says.line === "layer") return "layer"
    if (says.line === "reference") return "reference"
    if (says.line === "part") return says.part === "legend" ? "legend" : "axis"
    return place
  }

  /** `match`, refused:  `setting` doesn't go where it is, and the message says where it does. */
  private static refuseMisplaced(match: P.Match, setting: ChartSetting): P.Match {
    const language = SP.Language.of(match.scope)
    const where = language.parserMessage(`chart-goes-under-${placeFor(setting)}` as SP.ParserMessageKey)
    return SpellStatement.refuse(
      match,
      language.parserMessage("chart-setting-not-here", { words: setting.words, where })
    )
  }

  /** Its body is about the same chart, its `its` this part:  a scope of its own, which its lines read. */
  getNestedScopeForMatch(match: P.MatchFor<this>): P.SubjectScope {
    const subject = P.SubjectScope.of(match.scope)?.subject ?? ""
    return new P.SubjectScope({ parentScope: match.scope, subject, declaredBy: match as unknown as P.Match })
  }

  /** The chart's first line:  its whole description, `static chart = {...}`;  any other line:  nothing. */
  getAST(match: P.MatchFor<this>): P.ASTStatementGroup | P.ASTStaticDefinition {
    const nothing = new P.ASTStatementGroup(match, { statements: [] })
    const { chart, kind } = match.data
    if (!chart || !kind) return nothing
    const lines = ChartLine.gathered(chart.rule instanceof SpellStatement ? chart.rule.getBody(chart) : undefined)
    if (lines[0]?.match !== match) return nothing
    const type = (chart.groups as { type?: P.Match }).type
    if (!type) return nothing
    return new P.ASTStaticDefinition(match, {
      type: P.matchAST<P.ASTTypeExpression>(type),
      name: STATIC_NAME,
      value: plainValueAST(match as unknown as P.Match, chartDescriptionFor(lines, kind))
    })
  }

  /**
   * The chart lines in `body`, in order, each with the chart lines under it.
   * - Reads only the matches:  `getAST()` calls it.
   */
  static gathered(body: P.Match | undefined): Array<GatheredLine & { match: P.Match }> {
    const found: Array<GatheredLine & { match: P.Match }> = []
    const seen = new Set<P.Match>()
    const visit = (each: P.Match) => {
      if (seen.has(each)) return
      seen.add(each)
      if (each.rule instanceof ChartLine) {
        const says = (each.data as ChartLineData).says
        const under = ChartLine.gathered((each.rule as ChartLine<string>).getBody(each))
        if (says) found.push({ match: each, says, under })
        return
      }
      for (const item of each.matched) if (item instanceof P.Match) visit(item)
    }
    if (body) visit(body)
    return found
  }
}

/** Declared, so its subclasses' `MatchFor` read it. */
export type ChartLineData = {
  /** what the line says */
  says?: ChartLineSays
  /** where the lines under it sit */
  place?: ChartLinePlace
  /** a line right under the chart:  the chart's declaration, whose body it gathers */
  chart?: P.Match
  /** a line right under the chart:  the chart's kind, for a description with no layers */
  kind?: ChartKind
}

/** The static member the description goes in:  `Chart.chart`. */
const STATIC_NAME = "chart"

/** The built-in chart classes, and the kind each one is. */
const KINDS_BY_CLASS: Record<string, ChartKind> = {
  BarChart: "bar",
  LineChart: "line",
  DotChart: "dot",
  AreaChart: "area",
  Chart: "chart"
}

/** The kind of chart `type` is:  its nearest built-in chart class's.  A lookup:  call it WHILE PARSING. */
function kindOf(type: P.TypeScope): ChartKind {
  for (const each of type.chain()) {
    const kind = KINDS_BY_CLASS[each.name]
    if (kind) return kind
  }
  return "chart"
}

/** The place whose settings a line's own settings must fit:  a layer's line holds a layer's, an `it` line its place's. */
function settingsPlace(says: ChartLineSays, place: ChartLinePlace): ChartLinePlace {
  if (says.line === "layer") return "layer"
  if (says.line === "reference") return "reference"
  return place
}
