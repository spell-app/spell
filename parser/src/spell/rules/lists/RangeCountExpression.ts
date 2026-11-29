import { proto } from "spell/util"
import { P } from "spell/parser/parser"
// Import directly to avoid circular import
import { SpellExpression } from "spell/parser/spell/rules/expressions"
import { startOf } from "./lists.shared"

/**
 * `range_count_expression` rule:  alternative form of range expression.
 * - `{arg}` (e.g. `items`) captured for readability only, unused in output.
 * - Returns a new list.
 * - e.g. `first 2 items of my-list` => `core.rangeStartingAt(myList, 0, 2)`;
 *   `top 2 items of my-list`, its last two (a list is stacked as a pile of cards is), `core.rangeStartingAt(myList, -2, 2)`.
 * - Counting from the end, the range ENDS at the ordinal:
 *   `last two cards of deck` starts at `-2`, the two last cards.
 *   - Before epic `python-target` P2 it started at `-1`, so it held one card.
 * TODO: restrict ordinals to `first`, `last`, `final`, `top`, etc
 */
export class RangeCountExpression extends SpellExpression<"ordinal|number|arg|list"> {
  /** Items -- see `SpellExpression.saysItems`. */
  @proto static saysItems = true

  /**
   * Not of one thing known to be no list, nor of a collection:  `the first 6 properties in the collection's properties`
   * is of `(the collection's properties)`, as `list_items_in`'s are (epic `data-explorer` P10, Q4).
   */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    const listType = scope.getType(match.groups.list.datatype)
    if (listType && !listType.isA("list") && (listType.isA("thing") || listType.isA("collection"))) return undefined
    return match
  }

  /** Some of the list's items:  the list's type. */
  getDatatype(match: P.MatchFor<this>): P.Datatype | undefined {
    return match.groups.list.datatype
  }
  getAST(match: P.MatchFor<this>): P.ASTCoreMethodInvocation {
    const { list, ordinal, number } = match.groups
    return new P.ASTCoreMethodInvocation(match, {
      methodName: "rangeStartingAt",
      args: [P.matchAST(list), startOf(P.matchAST(ordinal), P.matchAST(number)), P.matchAST(number)]
    })
  }
}
