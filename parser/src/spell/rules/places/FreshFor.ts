import { PlaceDuration } from "./PlaceDuration"
import { type PlaceDetailValue } from "./PlaceDetail"
import type { P } from "spell/parser/parser"

/**
 * `fresh_for` rule:  for how long what a place read is used as it is, with no request, when something reads it again
 * (epic `data` P59, Q125).
 * - e.g. `- it is fresh for 30 seconds`, `- it is fresh for 5 minutes`
 * - Past it, a read asks the place again.
 * - Not the timer while a list is on screen:  that's `check it every` (`CheckedEvery`).
 * - Without this line:  0, so a read asks again at once.
 * - How long is a duration (`PlaceDuration`).
 * - Compiles to seconds, `freshFor: 30`.
 */
export class FreshFor extends PlaceDuration<"type|interval"> {
  detailOf(match: P.MatchFor<this>): PlaceDetailValue {
    return { freshFor: this.seconds(match) }
  }
}
