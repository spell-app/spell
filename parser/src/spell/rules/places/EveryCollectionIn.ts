import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { SpellExpression } from "spell/parser/spell/rules/expressions"
import { Priority } from "spell/parser/spell/rules/rules.types"

/**
 * `every_collection_in` rule:  every collection a place offers, read at run time (epic `data-explorer` P2).
 * - e.g. `every collection in family cookbook`;  Spanish `cada colección en recetario familiar`
 * - A page draws one line per collection, with none typed by hand:
 *   `<for collection in every collection in family cookbook>`, then `its name`, `its type`, `its properties`,
 *   `its named sorts`;  each property's `its kind`, `its link`, `its filterable`, `its searchable`, `its sortable`
 *   (the built-in `collection` and `property` types).
 * - The place is named in any file of the program, not only its own, before or after it:  it's found by its type,
 *   which every file sees, once the program's read.  Naming a type that's no place is an error.
 * - Compiles to `core.collectionsIn("family_cookbook")`, which waits, as a read does.
 */
export class EveryCollectionIn extends SpellExpression<"place"> {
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
    return P.listOf("collection")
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

  /** The place's name, as `core.place()` knows it:  `family_cookbook`;  `undefined` for a type that's no place. */
  static placeNameOf(match: P.MatchFor<EveryCollectionIn>): string | undefined {
    return EveryCollectionIn.typeOf(match)?.placeName
  }

  /** The place's words, as written:  `family cookbook`. */
  private static wordsOf(match: P.MatchFor<EveryCollectionIn>): string {
    return `${match.groups.place.raw ?? match.groups.place.value}`.trim()
  }

  getAST(match: P.MatchFor<this>): P.ASTCoreMethodInvocation {
    const name = EveryCollectionIn.placeNameOf(match) ?? EveryCollectionIn.wordsOf(match)
    return new P.ASTCoreMethodInvocation(match, {
      methodName: "collectionsIn",
      args: [new P.ASTStringLiteral(match, { value: JSON.stringify(name) })]
    })
  }
}
