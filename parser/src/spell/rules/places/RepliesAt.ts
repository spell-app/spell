import { Wording } from "spell/parser/spell/rules/expressions"
import { PlaceDetail, textIn, type PlaceDetailValue } from "./PlaceDetail"
import type { P } from "spell/parser/parser"

/**
 * `replies_at` rule:  where a web server answers a model's question as it comes, and in which company's way
 * (epic `solid-2-final` P35, Q43's Q3 C).
 * - e.g. `- it replies at "/v1/messages", the way anthropic does`, under `model is a web server at "..."`:
 *   every choice written out, where `model is an anthropic model` says them by its kind
 * - Its reply is the program's `the model's reply`:  asked as the operation `say`, never an action of its own.
 * - The company's way:  how its pieces come, `anthropic` or `openai` (`AnswerShape`), its `shape`.
 * - Compiles to `replies: { at: "/v1/messages", shape: "anthropic" }`.
 */
export class RepliesAt extends PlaceDetail<"type|at|shape"> {
  detailOf(match: P.MatchFor<this>): PlaceDetailValue {
    const shape = Wording.meaningOf(match.groups.shape) === "openai" ? "openai" : "anthropic"
    return { replies: { at: textIn(match.groups.at), shape } }
  }
}
