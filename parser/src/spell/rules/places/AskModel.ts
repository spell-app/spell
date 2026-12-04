import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { SpellStatement } from "spell/parser/spell/rules/Statement"
import { ASKED_PLACES, placeTypeOf } from "./AsItComes"
import { placeIdOf } from "./places.shared"

/**
 * `ask_model` rule:  a step that asks a model a question, its reply shown by the thing's
 * `the model's reply` (epic `solid-2-final` P35, Q43's Q2 C).
 *
 * ```spell
 * to send it
 * 	ask the model the question
 * ```
 *
 * - Spanish `preguntar al modelo la pregunta`.
 * - The model is asked only when the person means it:  a button, Enter.
 * - Every reply of the thing from that model shows the reply to it, `as it comes` or whole;  a reply with no question
 *   of its own (no `to ...`, no `question` field) shows only these.
 * - The same question as its last asks nothing:  the reply there is its reply.
 * - Only a place's name may follow `ask`;  `Priority.overridable`:  a program's own `to ask ...` wins.
 * - Compiles to `core.askModel(this, "<the place's id>", question)`.
 */
export class AskModel extends SpellStatement<"place|question", { placeId: string }> {
  @proto static alias = "statement"
  @proto static priority = Priority.overridable

  /** Only a place's name;  SIDE EFFECT:  notes the place as asked, for a reply that waits for a step. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    const place = placeTypeOf(scope, match.groups.place)
    if (!place) return undefined
    match.data.placeId = placeIdOf(place)
    ASKED_PLACES.add(place)
    return match
  }

  getAST(match: P.MatchFor<this>): P.ASTCoreMethodInvocation {
    return new P.ASTCoreMethodInvocation(match, {
      methodName: "askModel",
      args: [
        new P.ASTSelfLiteral(match),
        new P.ASTStringLiteral(match, { value: JSON.stringify(match.data.placeId) }),
        P.asAST<P.ASTExpression>(match.groups.question.AST)
      ]
    })
  }
}
