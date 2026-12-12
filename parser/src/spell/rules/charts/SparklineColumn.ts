import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { fieldNamed, textIn } from "spell/parser/spell/rules/places"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"
import { sparklineKindOf } from "./DrawSparkline"

/**
 * `sparkline_column` rule:  a type's list of numbers, shown as a sparkline in a table of its things
 * (epic `ui-chart` P3, Q13).
 *
 * ```spell
 * a "page" is a thing
 * 	its "weekly visits" is a list of numbers
 * 	its weekly visits are shown as a sparkline
 * ```
 * - A table of pages (`<table>{the pages}</table>`) then draws a column of sparklines, one a row, all in ONE range,
 *   so the rows can be compared;  `... shown as a bar sparkline`, `... a win and loss sparkline` too.
 * - Only in a type's outline body;  the property must be one it has, holding a list.
 * - Compiles to the kind, on the class, by the property's name:  `Page.weeklyVisitsShownAs = "line"`.
 *   The core's table columns read it (`nameTableColumns()`).
 */
export class SparklineColumn extends SpellStatement<"type|property|kind"> {
  @proto static priority = Priority.declaration
  @proto static alias = "statement"

  /** Refused:  a property the type doesn't have, or one that holds no list. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    const { scopeType } = match.groups.type.data as { scopeType?: unknown }
    if (!(scopeType instanceof P.TypeScope)) return match
    const words = textIn(match.groups.property)
    const member = scopeType.getMember(words)
    const language = SP.Language.of(scope)
    if (!(member instanceof P.ScopeVariable))
      return SpellStatement.refuse(match, language.parserMessage("chart-column-unknown", { column: words }))
    if (member.datatype && !P.itemTypeOf(member.datatype) && !scope.getItemType(member.datatype))
      return SpellStatement.refuse(match, language.parserMessage("sparkline-column-needs-list", { column: words }))
    return match
  }

  getAST(match: P.MatchFor<this>): P.ASTPatchedMember {
    const shownAs = new P.ASTStaticDefinition(match, {
      type: P.matchAST<P.ASTTypeExpression>(match.groups.type),
      name: `${fieldNamed(textIn(match.groups.property))}ShownAs`,
      value: new P.ASTStringLiteral(match, { value: sparklineKindOf(match.groups.kind), quote: '"' })
    })
    return new P.ASTPatchedMember(match, { member: shownAs })
  }
}
