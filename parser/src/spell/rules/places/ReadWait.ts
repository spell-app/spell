import { PlaceDuration } from "./PlaceDuration"
import { type PlaceDetailValue } from "./PlaceDetail"
import type { P } from "spell/parser/parser"

/**
 * `read_wait` rule:  how long a read waits for its place to START answering, before it gives up and the page says
 * the place didn't answer.
 * - e.g. `- wait up to 30 seconds for a reply`, `- wait up to 2 minutes for a reply to start`:  the same, ` to start`
 *   or not.
 * - Only the start of the reply is timed:  once it starts, its body takes as long as it takes.  Reads only;  a write
 *   is never timed.
 * - Under the place's own line, every read of it;  one step in under a list's line, that list's alone (`ListPace`),
 *   as `check it every`.
 * - Without this line:  the page server's 30 seconds (`READ_WAIT_MS`).
 * - How long is a duration (`PlaceDuration`):  a number alone is seconds.
 * - For a place a page reads through Spell's page server (`SP.ServedPlace.readWait`).
 * - Compiles to seconds, `readWait: 30`.
 */
export class ReadWait extends PlaceDuration<"interval?|number?"> {
  detailOf(match: P.MatchFor<this>): PlaceDetailValue {
    return { readWait: this.seconds(match) }
  }
}
