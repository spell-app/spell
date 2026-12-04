import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SpellExpression } from "spell/parser/spell/rules/expressions"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { FirstFewThingsIn } from "./FirstFewThingsIn"

/**
 * `every_thing_in` rule:  every thing of a collection picked at run time (epic `data-explorer` I11).
 * - e.g. `every thing in its collection`;  Spanish `cada cosa en su colección`
 * - Its collection is a place's, held by the page, as `the first 50 things in its collection`'s is
 *   (`FirstFewThingsIn`):  nobody typed its type, it's the collection's.
 * - A read like `every recipe`:  drawn, its later pages are read as they come near the view;  `, sorted by its order`
 *   and `, matching its searches` after it hand its place what it can do (`ListSortedBy`, `ListMatching`).
 * - Only of a collection:  anything else reads as it did.
 * - Compiles to `core.savedThings(core.collectionType(collection))`.
 */
export class EveryThingIn extends SpellExpression<"collection"> {
  @proto static datatype: P.Datatype | undefined = P.listOf("thing")
  @proto static priority = Priority.mostSpecific

  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    return FirstFewThingsIn.holdsACollection(match.groups.collection) ? match : undefined
  }

  getAST(match: P.MatchFor<this>): P.ASTCoreMethodInvocation {
    const type = new P.ASTCoreMethodInvocation(match, {
      methodName: "collectionType",
      args: [P.asAST<P.ASTExpression>(match.groups.collection.AST)]
    })
    return new P.ASTCoreMethodInvocation(match, { methodName: "savedThings", args: [type] })
  }
}
