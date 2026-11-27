import { proto } from "spell/util"
import { P } from "spell/parser/parser"

/** What a search a page holds is, as a datatype:  `core.search()`'s value. */
export const SEARCH_DATATYPE = "search"

/**
 * `outline_specifier_search` rule:  a property that's a SEARCH, a page's text to look for, by property
 * (epic `data-explorer` P3) -- `its "searches" is a search`;  Spanish `su "búsqueda" es una búsqueda`.
 * - Works the way a sort a page holds does (`OutlineSpecifierSort`):  a read takes it whole,
 *   `the first 50 things in its collection, sorted by the order, matching its searches` (`ListMatching`), and a
 *   table writes into it, a box under each heading (`<table search="its searches">`).
 * - Empty to start:  a text per property, as the boxes are typed in.
 * - Compiles to its starting value, `core.search()`:  `DefinePropertyHas` makes it with its thing.
 * - Before the plain `a {type}` rules:  else `a search` would read as a type of its own, `Search`.
 */
export class OutlineSpecifierSearch extends P.Sequence {
  @proto static alias = "outline_specifier"

  /** A search. */
  getDatatype(_match: P.MatchFor<this>): P.Datatype | undefined {
    return SEARCH_DATATYPE
  }

  /** Its starting value, `core.search()`:  nothing to look for. */
  getAST(match: P.MatchFor<this>): P.ASTExpression {
    return new P.ASTCoreMethodInvocation(match, { methodName: "search", args: [] })
  }

  /**
   * Does `value`, an expression, hold a search a page holds (`its searches`)?
   * - Its own datatype, else, for a property declared further down (a stub as it was read), what its owner's type
   *   says of it by now:  call it once the file is read, as it compiles.
   */
  static holdsASearch(value: P.Match): boolean {
    if (value.datatype !== undefined) return value.datatype === SEARCH_DATATYPE
    const { ownerType } = value.data as { ownerType?: P.TypeScope }
    const words = (value.groups as { property?: P.Match }).property?.raw
    const member = words === undefined ? undefined : ownerType?.getMember(`${words}`)
    return member instanceof P.ScopeVariable && member.datatype === SEARCH_DATATYPE
  }
}
