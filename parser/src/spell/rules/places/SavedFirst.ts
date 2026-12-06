import { PlaceDetail, type PlaceDetailValue } from "./PlaceDetail"
import type { P } from "spell/parser/parser"

/**
 * `saved_first` rule:  a place reads its saved answers first, and asks its server only for what they hold nothing of.
 * - e.g. `- it reads its saved answers first` / `- lee primero sus respuestas guardadas`
 * - Its deployment's saved answers (`fixtures`, the project's file) answer every read they hold something for, with no
 *   request;  the rest go to its server ONE at a time, each tried up to three times, and what comes back is saved for
 *   next time.
 * - For a place a page reads through Spell's page server, which does it (`SP.ServedPlace.savedFirst`):  with no saved
 *   answers, it reads as it would without the line.
 * - Compiles to `savedFirst: true`.
 */
export class SavedFirst extends PlaceDetail<"type"> {
  detailOf(_match: P.MatchFor<this>): PlaceDetailValue {
    return { savedFirst: true }
  }
}
