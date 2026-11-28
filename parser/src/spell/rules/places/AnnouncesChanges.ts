import { PlaceDetail, textIn, type PlaceDetailValue } from "./PlaceDetail"
import type { P } from "spell/parser/parser"

/**
 * `announces_changes` rule:  where a web server tells of its changes as they happen, so it's heard live, not asked
 * again (epic `data` P63, Q129, Q131).
 * - e.g. `- it announces changes at "/api/recipes/changes"`, under the server:  each message a change that names its
 *   list and its thing, as our own server and a Python app send them
 * - e.g. under one list's `live at` line, one step in:  `- it announces changes at "https://stream.wikimedia.org/v2/stream/recentchange"`,
 *   each message one new thing of that list (Wikimedia's recent changes);  `CollectionAt` adds which list
 * - How it tells (events, lines, a socket, a long poll) is the answer's own:  no words for it.
 * - Compiles to `announces: { at: "..." }`;  under a list, `announces: { at: "...", list: "recent_changes" }`:
 *   `RestPlace`'s `announces`.
 */
export class AnnouncesChanges extends PlaceDetail<"type|path"> {
  detailOf(match: P.MatchFor<this>): PlaceDetailValue {
    return { announces: { at: textIn(match.groups.path) } }
  }
}
