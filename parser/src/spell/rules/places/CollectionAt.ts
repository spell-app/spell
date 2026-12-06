import { P } from "spell/parser/parser"
import { isListsOwnDetail, isPaceDetail, listsOwnEntryUnder } from "./places.shared"
import { PlaceDetail, textIn, type MovedLine, type PlaceDetailValue } from "./PlaceDetail"
import { EnabledOperations } from "./EnabledOperations"

/**
 * `collection_at` rule:  where a place keeps a type's things, when it's not where anyone would look.
 * - e.g. `- recipes live at "/dishes"`:  a web server's address for them
 * - On any other kind of place, the name they go by there.
 * - e.g. `- wiki pages are found at "/page/summary/{name}"`:  each found by a name in its address, with no list of
 *   them all (epic `data` P27).  Whatever the braces say, it's the thing's id:  `the wiki page whose id is its name`.
 * - One step in under it, the switch for every one of them (epic `data` P49, Q60, Q63):
 *   `enabled operations are read, add`, or `all operations are disabled`;  a thing's own line can only narrow it.
 * - And, in the same place, how they page, when it isn't the place's way (epic `data` P56):  the place's own paging
 *   lines, `its next page is asked for with "take" and "skip"`, `it gives up to 100 at a time`, which win for them.
 * - And what that list is asked, when the place's lines don't say it for every list:  `it filters by job id`,
 *   `it sorts by created at with "order_by"`, `it sorts with "order_by"`, `jobs can be sorted by:`,
 *   `it searches names with "search"`.  The list's own win for it;  the place's still hold for the rest.
 *   Every other kind of line there still speaks for the whole place.
 * - And where that one list tells of its changes, each message one new thing of it (epic `data` P63, Q132):
 *   `it announces changes at "https://stream.wikimedia.org/v2/stream/recentchange"`, the collection's `announces`.
 * - And how often that list is read again (`ListPace`):  `check it every 30 seconds`, `check it once a day`,
 *   `it is fresh for 10 minutes`, `it never changes`;  and how long a read of it waits for a reply,
 *   `wait up to 2 minutes for a reply`.  The list's own win for it;  the place's still hold for the rest.
 * - Where its rows are, `its rows are in "incidents"`, is refused there (`RowsIn`, epic `data` I86):  it used to speak
 *   for the whole place, and goes in the list's type's block now, for that list alone.  The fix that moves this line
 *   into the type's block (`movedToType()`) takes it along.
 */
export class CollectionAt extends PlaceDetail<"collection|path"> {
  detailOf(match: P.MatchFor<this>): PlaceDetailValue {
    const name = PlaceDetail.listNamed(match, match.groups.collection)
    const body = this.getBody(match)
    const operations = operationsUnder(body)
    const at = textIn(match.groups.path).replace(/\{[^{}/]*\}/, "{id}")
    return {
      collections: {
        [name]: { at, ...(operations && { operations: [...operations] }), ...listsOwnEntryUnder(body) }
      }
    }
  }

  /** A typed list's address goes in its type's block now (epic `data` P67):  `it is loaded from "/posts"`. */
  protected movedToType(match: P.MatchFor<this>): MovedLine | undefined {
    const type = PlaceDetail.typedListOf(match, `${match.groups.collection.raw}`)
    if (!type) return undefined
    const line = () => PlaceDetail.loadedFromLine(match, textIn(match.groups.path))
    return { type, line, how: "address", nestedToTypeLevel: true }
  }

  /**
   * Does `detail`, a line one step in under a collection's line, say only how it pages, what it's asked, or how often
   * it's read again:  so it's that collection's?
   */
  static isListsOwn(detail: PlaceDetailValue): boolean {
    return isListsOwnDetail(detail)
  }

  /**
   * Does `detail` say only how often a list is read again (`ListPace`):  so one step in under any list's line
   * (`OneThingAt`, `ListsUnder`), it's that list's?
   */
  static isPace(detail: PlaceDetailValue): boolean {
    return isPaceDetail(detail)
  }
}

/** What an `enabled operations are ...` line under a collection's line says:  `undefined` for none there. */
function operationsUnder(body: P.Match | undefined): readonly string[] | undefined {
  if (!body) return undefined
  const seen = new Set<P.Match>()
  const visit = (each: P.Match): readonly string[] | undefined => {
    if (seen.has(each)) return undefined
    seen.add(each)
    const said = EnabledOperations.operationsOf(each)
    if (said) return said
    for (const item of each.matched) {
      const found = item instanceof P.Match ? visit(item) : undefined
      if (found) return found
    }
    return undefined
  }
  return visit(body)
}
