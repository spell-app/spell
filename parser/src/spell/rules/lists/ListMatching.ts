import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
// Import directly to avoid circular import
import { PostfixOperatorSuffix, Precedence } from "spell/parser/spell/rules/expressions"
import { isItemScope } from "./lists.shared"
// Import directly to avoid circular import
import { OutlineSpecifierSearch } from "spell/parser/spell/rules/classes/OutlineSpecifierSearch"

/**
 * `list_matching` rule:  a list, only what matches a search a page holds (epic `data-explorer` P3).
 * - e.g. `the first 50 things in its collection, sorted by the order, matching its searches`;  Spanish
 *   `..., que coincidan con su búsqueda`
 * - Its search is a page's, `its "searches" is a search`, a text per property:  the read follows it, as a read
 *   sorted by a sort a page holds does.  Its words are the page's, not each item's:  `its searches` is the page's.
 * - A read of a place hands its place each box it can do itself:  a property it searches goes as a search
 *   (`?q=sky`), one it filters by as a filter (`?cuisine=thai`);  the rest is matched in the page, over what was read
 *   (`core.savedThingsMatching()`).
 * - Any other list is matched in the page:  `core.matchingValue(list, search)`.
 * - A postfix suffix, after its comma, as `, sorted by ...` is:  `every recipe matching ...` stays a search of every
 *   field (`EveryThingMatching`).
 * - Its search is one operand, so a sort may follow it, `..., matching its searches, sorted by the order`:  the same
 *   read (`ListSortedBy`).
 */
export class ListMatching extends PostfixOperatorSuffix<"search"> {
  @proto static precedence = Precedence.ternary
  @proto static datatype: P.Datatype | undefined = undefined
  /** The same list, fewer of it:  `, sorted by ...` after it is about the read it matches. */
  @proto static handsOnItsLeft = true

  /** Not inside a predicate or a key;  SIDE EFFECT:  what holds no search a page holds is an error. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    if (isItemScope(scope)) return undefined
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    const body = match.groups.search
    const message = SP.Language.of(scope).parserMessage("matching-not-a-search", { words: body.inputText.trim() })
    SP.SpellWarnings.refuseIf(match, message, () => !OutlineSpecifierSearch.holdsASearch(body))
    return match
  }

  /** The same list, only what matches. */
  getResultDatatype(_match: P.MatchFor<this>, lhs: P.Datatype | undefined): P.Datatype | undefined {
    return lhs
  }

  /**
   * `lhs`, only what matches the search:
   * - a read of a place, `core.savedThings(Recipe, ...)`:  `core.savedThingsMatching(this.searches, undefined, Recipe, ...)`
   * - one sorted by a sort a page holds, `core.savedThingsSortedBy(this.order, Recipe, ...)`:
   *   `core.savedThingsMatching(this.searches, this.order, Recipe, ...)`
   * - any other list:  `core.matchingValue(list, this.searches)`
   */
  compileASTExpression(match: P.MatchFor<this>, { lhs }: { lhs?: P.ASTExpression }): P.ASTCoreMethodInvocation {
    const search = P.asAST<P.ASTExpression>(match.groups.search.AST)
    return ListMatching.matchedAST(match, lhs!, search)
  }

  /** `lhs` matching `search`:  see `compileASTExpression()`. */
  static matchedAST(match: P.Match, lhs: P.ASTExpression, search: P.ASTExpression): P.ASTCoreMethodInvocation {
    if (lhs instanceof P.ASTCoreMethodInvocation) {
      const args = (lhs.args?.args ?? []) as P.ASTExpression[]
      if (lhs.methodName === "savedThings") {
        const nothing = new P.ASTNothingLiteral(match)
        return new P.ASTCoreMethodInvocation(match, {
          methodName: MATCHED_READ,
          args: [search, nothing, ...args]
        })
      }
      if (lhs.methodName === "savedThingsSortedBy") {
        return new P.ASTCoreMethodInvocation(match, { methodName: MATCHED_READ, args: [search, ...args] })
      }
    }
    return new P.ASTCoreMethodInvocation(match, { methodName: "matchingValue", args: [lhs, search] })
  }
}

/** `core`'s read of a saved type matching a search a page holds:  `core.savedThingsMatching(search, sort, Recipe, ...)`. */
export const MATCHED_READ = "savedThingsMatching"
