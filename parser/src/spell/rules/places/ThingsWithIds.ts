import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
// Import directly to avoid circular import
import { SpellExpression } from "spell/parser/spell/rules/expressions"

/**
 * `things_with_ids` rule:  the things of a saved type with these ids, the plural of `thing_with_id` (epic `data` P54,
 * Owen's words).
 * - e.g. `the authors whose ids are its author keys`:  a book's authors, from the keys its row holds
 * - `its` is still what's reading, not the things being found:  it's no `where`.
 * - Asked all at once (`core.savedThingsWithIds()`):  a place that takes many ids is asked once, `?ids=OL1A,OL2A`.
 */
export class ThingsWithIds extends SpellExpression<"type|ids"> {
  getDatatype(match: P.MatchFor<this>): P.Datatype | undefined {
    return P.listOf(SP.typeName(`${match.groups.type.value}`))
  }

  getAST(match: P.MatchFor<this>): P.ASTCoreMethodInvocation {
    const { type, ids } = match.groups
    return new P.ASTCoreMethodInvocation(match, {
      methodName: "savedThingsWithIds",
      args: [P.matchAST<P.ASTTypeExpression>(type), P.matchAST(ids)]
    })
  }
}
