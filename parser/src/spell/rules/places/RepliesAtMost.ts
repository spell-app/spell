import { PlaceDetail, type PlaceDetailValue } from "./PlaceDetail"
import type { P } from "spell/parser/parser"

/**
 * `replies_at_most` rule:  the longest reply a model may give, in tokens (epic `solid-2-final` P35, Q43's Q3).
 * - e.g. `- its replies are at most 2000 tokens`
 * - A token is about three quarters of a word;  Anthropic's server refuses a question that doesn't say this.
 * - Without it:  a large limit, so a long reply isn't cut off (`MODEL_DEFAULTS`);  a model server is sent none.
 * - Compiles to `mostTokens: 2000`.
 */
export class RepliesAtMost extends PlaceDetail<"type|count"> {
  detailOf(match: P.MatchFor<this>): PlaceDetailValue {
    return { mostTokens: Number(match.groups.count.raw) }
  }
}
