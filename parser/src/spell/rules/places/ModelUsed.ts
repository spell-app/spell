import { PlaceDetail, textIn, type PlaceDetailValue } from "./PlaceDetail"
import type { P } from "spell/parser/parser"

/**
 * `model_used` rule:  which model answers a model's questions (epic `solid-2-final` P35, Q43's Q3).
 * - e.g. `- it uses "claude-sonnet-5-5"`, under `model is an anthropic model`, or a web server that replies
 *   (`RepliesAt`)
 * - Without it:  data's default model for its kind, kept current there (`MODEL_DEFAULTS`);  a model server is sent none.
 * - Compiles to `model: "claude-sonnet-5-5"`.
 */
export class ModelUsed extends PlaceDetail<"type|model"> {
  detailOf(match: P.MatchFor<this>): PlaceDetailValue {
    return { model: textIn(match.groups.model) }
  }
}
