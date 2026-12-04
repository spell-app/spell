import { CollectionAt } from "./CollectionAt"
import { PlaceDetail, textIn, type MovedLine, type PlaceDetailValue } from "./PlaceDetail"
import type { P } from "spell/parser/parser"

/**
 * `searched_at` rule:  where a web server keeps a type's things that it gives only to a search,
 * with no list of them all (epic `data` P29).
 * - e.g. `- books are searched at "/search.json"`:  Open Library's, `/search.json?q=dune`
 * - The search is the place's:  `- it searches titles with "q"`.
 * - So `every book` won't compile, saying how to search instead (`EveryThing.refusedIfFoundByName()`):
 *   `every book where its title includes the search` asks the server.
 * - Compiles to `collections: { books: { at: "/search.json", searchedOnly: true } }`.
 */
export class SearchedAt extends CollectionAt {
  /** In its type's block now (epic `data` P67, Q143):  `it is searched at "/search.json"`. */
  protected movedToType(match: P.MatchFor<this>): MovedLine | undefined {
    const type = PlaceDetail.typedListOf(match, `${match.groups.collection.raw}`)
    return type && { type, line: PlaceDetail.typeLine(match, "searchedAt", { path: textIn(match.groups.path) }) }
  }

  detailOf(match: P.MatchFor<this>): PlaceDetailValue {
    const { collections = {} } = super.detailOf(match)
    const [name, held] = Object.entries(collections)[0]!
    return { collections: { [name]: { ...held, searchedOnly: true } } }
  }
}
