import { P } from "spell/parser/parser"
import { collectionNameFor } from "./places.shared"
import {
  PlaceDetail,
  textIn,
  type ListAsks,
  type ListPace,
  type PlaceDetailValue,
  type PagingDetails
} from "./PlaceDetail"
import { EnabledOperations } from "./EnabledOperations"

/** What a place's lines say of paging, which a collection's own may say for it alone:  see `CollectionAt`. */
const PAGING_DETAILS: ReadonlySet<string> = new Set<keyof PagingDetails>([
  "pagesByOffset",
  "pagesByNumber",
  "pagesByLastId",
  "nextPageIn",
  "nextPageInLink",
  "nextPageSentAs",
  "pageSize",
  "pageSizeAskedWith"
])

/** What a place's lines say of what it's asked, which a collection's own may say for it alone:  see `CollectionAt`. */
const ASK_DETAILS: ReadonlySet<string> = new Set<keyof ListAsks>([
  "filters",
  "filteredWith",
  "sorts",
  "sortedWith",
  "sortOrders",
  "sortDirections",
  "searches"
])

/**
 * What a place's lines say of how often it's read again, which a list's own may say for it alone:  see `CollectionAt`,
 * `OneThingAt`, `ListsUnder` (`ListPace`).
 */
const PACE_DETAILS: ReadonlySet<string> = new Set<keyof ListPace>([
  "checkedEvery",
  "checkedAt",
  "freshFor",
  "neverChanges",
  "readWait"
])

/** A place's `announces`, which one step in under a list's line is that list's:  see `CollectionAt`. */
const ANNOUNCES = "announces"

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
 */
export class CollectionAt extends PlaceDetail<"collection|path"> {
  detailOf(match: P.MatchFor<this>): PlaceDetailValue {
    const name = collectionNameFor(`${match.groups.collection.raw}`.replace(/s$/, ""))
    const body = this.getBody(match)
    const operations = operationsUnder(body)
    const { paging, asks, announces, pace } = listLinesUnder(body)
    const at = textIn(match.groups.path).replace(/\{[^{}/]*\}/, "{id}")
    return {
      collections: {
        [name]: {
          at,
          ...(operations && { operations: [...operations] }),
          ...(paging && { paging }),
          ...asks,
          ...pace,
          ...(announces && { announces: announces.at })
        }
      }
    }
  }

  /**
   * Does `detail`, a line one step in under a collection's line, say only how it pages, what it's asked, or how often
   * it's read again:  so it's that collection's?
   */
  static isListsOwn(detail: PlaceDetailValue): boolean {
    const keys = Object.keys(detail)
    return (
      keys.length > 0 &&
      (keys.every((key) => PAGING_DETAILS.has(key)) ||
        keys.every((key) => ASK_DETAILS.has(key)) ||
        keys.every((key) => key === ANNOUNCES) ||
        CollectionAt.isPace(detail))
    )
  }

  /**
   * Does `detail` say only how often a list is read again (`ListPace`):  so one step in under any list's line
   * (`OneThingAt`, `ListsUnder`), it's that list's?
   */
  static isPace(detail: PlaceDetailValue): boolean {
    const keys = Object.keys(detail)
    return keys.length > 0 && keys.every((key) => PACE_DETAILS.has(key))
  }
}

/**
 * What the lines one step in under a list's line say of how often it's read again:  `undefined` for none.
 * - For a line that says only that of its list, a thing's or a list under each thing (`OneThingAt`, `ListsUnder`).
 */
export function paceUnder(body: P.Match | undefined): ListPace | undefined {
  const pace: ListPace = {}
  const seen = new Set<P.Match>()
  const visit = (each: P.Match) => {
    if (seen.has(each)) return
    seen.add(each)
    if (each.rule instanceof PlaceDetail) {
      const detail = each.rule.detailOf(each as never)
      if (CollectionAt.isPace(detail)) Object.assign(pace, detail)
      return
    }
    for (const item of each.matched) if (item instanceof P.Match) visit(item)
  }
  if (body) visit(body)
  return Object.keys(pace).length ? pace : undefined
}

/**
 * What the paging lines, the lines saying what it's asked, where it tells of its changes, and how often it's read
 * again, under a collection's line say:  each `undefined` for none.
 */
function listLinesUnder(body: P.Match | undefined): {
  paging: PagingDetails | undefined
  asks: ListAsks
  announces: PlaceDetailValue["announces"]
  pace: ListPace
} {
  const paging: PagingDetails = {}
  const asks: ListAsks = {}
  const pace: ListPace = {}
  let announces: PlaceDetailValue["announces"]
  const seen = new Set<P.Match>()
  const visit = (each: P.Match) => {
    if (seen.has(each)) return
    seen.add(each)
    if (each.rule instanceof PlaceDetail) {
      const detail = each.rule.detailOf(each as never)
      if (!CollectionAt.isListsOwn(detail)) return
      if (detail.announces) return void (announces = detail.announces)
      if (CollectionAt.isPace(detail)) return void Object.assign(pace, detail)
      const { sortOrders, ...rest } = detail as ListAsks & PagingDetails
      if (Object.keys(rest).every((key) => PAGING_DETAILS.has(key))) Object.assign(paging, rest)
      else Object.assign(asks, rest)
      if (sortOrders) asks.sortOrders = [...(asks.sortOrders ?? []), ...sortOrders]
      return
    }
    for (const item of each.matched) if (item instanceof P.Match) visit(item)
  }
  if (body) visit(body)
  return { paging: Object.keys(paging).length ? paging : undefined, asks, announces, pace }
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
