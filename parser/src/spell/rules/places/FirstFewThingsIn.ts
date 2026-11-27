import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SpellExpression } from "spell/parser/spell/rules/expressions"
import { Priority } from "spell/parser/spell/rules/rules.types"

/** A place's collection, as a datatype:  `every collection in ...`'s items. */
const COLLECTION = "collection"

/**
 * `first_few_things_in` rule:  the first few things of a collection picked at run time (epic `data-explorer` P2).
 * - e.g. `the first 50 things in its collection`;  Spanish `las primeras 50 cosas de su colección`
 * - Its collection is a place's, `every collection in family cookbook`'s, held by the page:
 *   `its "collection" is a collection`.  Nobody typed its type:  it's the collection's.
 * - A read like `the first 50 recipes`, asked for as one page of that many:  so `, sorted by its order` after it hands
 *   its place the sort it can do, and `, matching its searches` the searches (`ListSortedBy`, `ListMatching`).
 * - Only of a collection:  anything else reads as it did (`the first 3 things in the list`).
 * - Compiles to `core.savedThings(core.collectionType(collection), { page: { size: 50 } })`.
 */
export class FirstFewThingsIn extends SpellExpression<"number|collection"> {
  @proto static datatype: P.Datatype | undefined = P.listOf("thing")
  @proto static priority = Priority.mostSpecific

  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    return FirstFewThingsIn.holdsACollection(match.groups.collection) ? match : undefined
  }

  /**
   * Does `value` hold a place's collection:  its datatype, else, for a property declared further down (a stub as it
   * was read), what its owner's type says of it by now.
   */
  private static holdsACollection(value: P.Match): boolean {
    if (value.datatype !== undefined) return value.datatype === COLLECTION
    const { ownerType } = value.data as { ownerType?: P.TypeScope }
    const words = (value.groups as { property?: P.Match }).property?.raw
    const member = words === undefined ? undefined : ownerType?.getMember(`${words}`)
    return member instanceof P.ScopeVariable && member.datatype === COLLECTION
  }

  getAST(match: P.MatchFor<this>): P.ASTCoreMethodInvocation {
    const { number, collection } = match.groups
    const type = new P.ASTCoreMethodInvocation(match, {
      methodName: "collectionType",
      args: [P.asAST<P.ASTExpression>(collection.AST)]
    })
    const size = new P.ASTObjectLiteralProperty(match, {
      property: "size" as never,
      value: new P.ASTNumericLiteral(match, { value: Number(number.raw) })
    })
    const page = new P.ASTObjectLiteralProperty(match, {
      property: "page" as never,
      value: new P.ASTObjectLiteral(match, { properties: [size] })
    })
    return new P.ASTCoreMethodInvocation(match, {
      methodName: "savedThings",
      args: [type, new P.ASTObjectLiteral(match, { properties: [page] })]
    })
  }
}
