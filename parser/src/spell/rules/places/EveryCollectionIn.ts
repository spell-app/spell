import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { SpellExpression } from "spell/parser/spell/rules/expressions"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { getWhereMethod, getWhereScope } from "spell/parser/spell/rules/lists/lists.shared"
import { placeIdOf } from "spell/parser/spell/rules/places/places.shared"

/** The built-in type of a place's collections. */
const COLLECTION = "collection"

/**
 * `every_collection_in` rule:  every collection a place offers, read at run time (epic `data-explorer` P2).
 * - e.g. `every collection in family cookbook`;  Spanish `cada colección en recetario familiar`
 * - A page draws one line per collection, with none typed by hand:
 *   `<for collection in every collection in family cookbook>`, then `its name`, `its type`, `its properties`,
 *   `its named sorts`;  each property's `its kind`, `its link`, `its filterable`, `its searchable`, `its sortable`
 *   (the built-in `collection` and `property` types).
 * - The place is named in any file of the program, not only its own, before or after it:  it's found by its type,
 *   which every file sees, once the program's read.  Naming a type that's no place is an error.
 * - Compiles to `core.collectionsIn("family_cookbook")`, which waits, as a read does:  the place's id, as `core.place()`
 *   knows it (`placeIdOf()`, epic `language` J310), so a place of a project with an address is
 *   `core.collectionsIn("@acme/cookbook#family_cookbook")`.
 * - With a `where`, the ones that pass, each `it` (epic `data-explorer` P10, Q4):
 *   `every collection in family cookbook where its name is "recipes"` =>
 *   `core.filter(await core.collectionsIn("family_cookbook"), (collection) => collection.name === "recipes")`.
 */
export class EveryCollectionIn extends SpellExpression<"place|where?|body?"> {
  @proto static priority = Priority.mostSpecific

  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    const words = EveryCollectionIn.wordsOf(match)
    const message = SP.Language.of(scope).parserMessage("collections-of-no-place", { words })
    SP.SpellWarnings.refuseIf(match, message, () => EveryCollectionIn.namesNoPlace(match))
    return match
  }

  /**
   * A list of the built-in `collection`, made as it's read:  in the language's own plurals, which its item type is read
   * back with (Spanish's `collectiones`).
   */
  getDatatype(_match: P.MatchFor<this>): P.Datatype | undefined {
    return P.listOf(COLLECTION)
  }

  /**
   * Do its words name a type that's no place:  `every collection in recipe`?
   * - Words naming nothing known are no error:  its errors are gathered as its line is read in a drawing, perhaps
   *   before the place's own file, which nothing knows ahead.  Run, it says nothing goes by that name
   *   (`core.collectionsIn()`).
   */
  private static namesNoPlace(match: P.MatchFor<EveryCollectionIn>): boolean {
    const type = EveryCollectionIn.typeOf(match)
    return !!type && !type.stub && type.placeName === undefined
  }

  /** The type its words name:  a place's own. */
  private static typeOf(match: P.MatchFor<EveryCollectionIn>): P.TypeScope | undefined {
    return match.scope.getType(SP.typeName(`${match.groups.place.value}`))
  }

  /**
   * The place's id, as `core.place()` knows it:  `family_cookbook`, or `@acme/cookbook#family_cookbook` in a project
   * with an address (`placeIdOf()`);  `undefined` for a type that's no place.
   */
  static placeIdOf(match: P.MatchFor<EveryCollectionIn>): string | undefined {
    const type = EveryCollectionIn.typeOf(match)
    return type?.placeName === undefined ? undefined : placeIdOf(type)
  }

  /** The place's words, as written:  `family cookbook`. */
  private static wordsOf(match: P.MatchFor<EveryCollectionIn>): string {
    return `${match.groups.place.raw ?? match.groups.place.value}`.trim()
  }

  /** Nested scope for the `where`:  each collection, as `it` (and `collection`). */
  getNestedScopeForMatch(match: P.MatchFor<this>): P.MethodScope {
    return getWhereScope(match, match, { datatype: P.listOf(COLLECTION) }, COLLECTION)
  }

  getAST(match: P.MatchFor<this>): P.ASTCoreMethodInvocation {
    const name = EveryCollectionIn.placeIdOf(match) ?? EveryCollectionIn.wordsOf(match)
    const collections = new P.ASTCoreMethodInvocation(match, {
      methodName: "collectionsIn",
      args: [new P.ASTStringLiteral(match, { value: JSON.stringify(name) })]
    })
    if (!match.groups.where) return collections
    const condition = getWhereMethod(match, match, this.getBody(match))
    return new P.ASTCoreMethodInvocation(match, { methodName: "filter", args: [collections, condition] })
  }
}
