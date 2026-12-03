import { PlaceDetail, type PlaceDetailValue } from "./PlaceDetail"
import type { P } from "spell/parser/parser"

/**
 * `never_changes` rule:  what a list reads is never read again while the page is open:  never checked, always fresh.
 * - e.g. `- it never changes`, one step in under a list's line:  a file at an address naming its revision, whose
 *   contents stay the same
 * - Each address is read once a page:  no timer asks it again (`check it every`), and a read of it again uses what it
 *   read (`it is fresh for`).
 * - Under a list's line, it's that list's alone (`CollectionAt`, `OneThingAt`, `ListsUnder`);  under the place's own,
 *   every list's.
 * - Compiles to `neverChanges: true`.
 */
export class NeverChanges extends PlaceDetail<"type"> {
  detailOf(_match: P.MatchFor<this>): PlaceDetailValue {
    return { neverChanges: true }
  }
}
