import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SpellExpression } from "spell/parser/spell/rules/expressions"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { placeIdOf } from "./places.shared"

/** The place's operation a question is asked of:  its answer comes as it's made. */
const SAY = "say"

/**
 * `as_it_comes` rule:  what a place says about a question, drawn as it comes (epic `solid-2-final` P35, Q39).
 *
 * ```spell
 * a "chat" is a thing
 * 	its "question" is text
 * 	its "answer" is what the model says about the question, as it comes
 * ```
 *
 * - Owen's words (Q39), Spanish `lo que el modelo dice sobre la pregunta, a medida que llega`.
 * - Its value is the text that's come so far:  empty until the first words, longer with each piece.
 *   - A check on it sees what's come so far;  a drawing grows with it.
 *   - `if the answer is still arriving` from the moment it's asked until its last word.
 * - Asked again as the question changes;  an empty question asks nothing.
 * - Only a place's name may follow `what`:  anything else is another rule's.
 * - Compiles to `core.answerAsItComes(this, "<its words>", "<the place's id>", "say", () => question)`:
 *   ONE answer per thing and the words that ask it, asking the place's operation `say`.
 * - Saving waits for the whole answer:  a saved field set to it is sent once the last word is in (`core`'s
 *   `arrivingAnswerHolding()`).
 */
export class AsItComes extends SpellExpression<"place|question"> {
  @proto static datatype: P.Datatype | undefined = "text"
  @proto static priority = Priority.specific

  /** Only a place's name. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    const place = scope.getType(match.groups.place.datatype)
    if (!place?.placeName) return undefined
    ;(match.data as AsItComesData).placeId = placeIdOf(place)
    return match
  }

  getAST(match: P.MatchFor<this>): P.ASTCoreMethodInvocation {
    const text = (value: string) => new P.ASTStringLiteral(match, { value: JSON.stringify(value) })
    const question = new P.ASTMethodDefinition(match, {
      inline: true,
      body: new P.ASTReturnStatement(match, { value: P.asAST<P.ASTExpression>(match.groups.question.AST) })
    })
    return new P.ASTCoreMethodInvocation(match, {
      methodName: "answerAsItComes",
      args: [
        new P.ASTSelfLiteral(match),
        text(`${match.inputText}`.trim()),
        text((match.data as AsItComesData).placeId),
        text(SAY),
        question
      ]
    })
  }
}

/** What `AsItComes.parse()` notes on its match. */
type AsItComesData = P.AnyMatchData & {
  /** The place's id, as `core.place()` knows it. */
  placeId: string
}
