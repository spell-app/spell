import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { Priority } from "spell/parser/spell/rules/rules.types"
// Import directly to avoid circular import
import { SpellExpression } from "spell/parser/spell/rules/expressions"
import {
  getWhereMethod,
  getWhereScope,
  itemsAcrossDatatype,
  itemsAcrossOf,
  itemsToFilterAST,
  refuseIfNamesNoItems,
  startOf,
  type ItemsAcross
} from "./lists.shared"

/**
 * `range_count_where` rule:  the first (last ...) few items of a list that pass a test (epic `data-explorer` P10, Q4).
 * - e.g. `the first 6 properties in the collection's properties where its sortable`
 * - The same as `the first 6 properties in (properties in the collection's properties where its sortable)`:
 *   `{arg}` and `it` are each item in the `where`, as `list_filter`'s are.
 * - Its word names what the list holds:  a word naming another type is refused, saying what it holds.
 * - Compiles to `core.rangeStartingAt(core.filter(list, (property) => ...), 0, 6)`:  fewer if fewer pass.
 * - Of lists of lists, its word naming THEIR items:  every list's items, together (`itemsAcrossDatatype()`).
 */
export class RangeCountWhere extends SpellExpression<"ordinal|number|arg|list|where|body?", { across?: ItemsAcross }> {
  @proto static priority = Priority.specific
  /** Items -- see `SpellExpression.saysItems`. */
  @proto static saysItems = true

  /** Notes `across`, when its body didn't;  refuses a word naming another type than the list's items. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    if (!match.data.across) match.data.across = itemsAcrossOf(scope, match.groups.arg, match.groups.list)
    refuseIfNamesNoItems(match, match.groups.arg, match.groups.list)
    return match
  }

  /** Nested scope for the `where` -- each item, as `{arg}` and `it`. */
  getNestedScopeForMatch(match: P.MatchFor<this>): P.MethodScope {
    const { arg, list } = match.groups
    match.data.across = itemsAcrossOf(match.scope, arg, list)
    const across = itemsAcrossDatatype(match.data.across)
    return getWhereScope(match, arg, across ? { datatype: across } : list)
  }

  /** Some of the items which pass:  the list's type, or its lists' items' (`across`). */
  getDatatype(match: P.MatchFor<this>): P.Datatype | undefined {
    return itemsAcrossDatatype(match.data.across) ?? match.groups.list.datatype
  }

  getAST(match: P.MatchFor<this>): P.ASTCoreMethodInvocation {
    const { ordinal, number, arg, list } = match.groups
    const condition = getWhereMethod(match, arg, this.getBody(match))
    const items = itemsToFilterAST(match, list, match.data.across)
    const passing = new P.ASTCoreMethodInvocation(match, { methodName: "filter", args: [items, condition] })
    const count = P.matchAST<P.ASTExpression>(number)
    return new P.ASTCoreMethodInvocation(match, {
      methodName: "rangeStartingAt",
      args: [passing, startOf(P.matchAST(ordinal), count), count]
    })
  }
}
