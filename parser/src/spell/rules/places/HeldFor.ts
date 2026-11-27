import { PlaceDuration } from "./PlaceDuration"
import { type PlaceDetailValue } from "./PlaceDetail"
import type { P } from "spell/parser/parser"

/**
 * `held_for` rule:  how long a place holds what it read in memory, once nothing reads or draws it (epic `data` P59, Q120).
 * - e.g. `- hold what it read for 5 minutes after nothing uses it`, `- hold what it read for 1 hour after nothing uses it`
 * - The time starts when the last thing reading or drawing it is gone;  something coming back in time finds it still there.
 * - Then the place lets it go, and reads it again if it's asked for.
 * - Writes waiting to go, and a copy kept on the device (`keep a copy on each device`), are never let go.
 * - Without this line:  the project's own setting, `holdReadsFor` in its project file, else 5 minutes.
 * - How long is a duration (`PlaceDuration`).
 * - Compiles to seconds, `holdFor: 300`.
 */
export class HeldFor extends PlaceDuration<"type|interval"> {
  detailOf(match: P.MatchFor<this>): PlaceDetailValue {
    return { holdFor: this.seconds(match) }
  }
}
