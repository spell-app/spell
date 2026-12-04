import { proto } from "spell/util"
import { MODEL_OPERATION } from "spell/places/places.types"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { SpellExpression } from "spell/parser/spell/rules/expressions"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { placeIdOf } from "./places.shared"

/** The place types a step asks (`ask the model ...`):  what a reply with no question of its own waits for. */
export const ASKED_PLACES = new WeakSet<P.TypeScope>()

/**
 * `as_it_comes` rule:  a model's reply to a question, drawn as it comes (epic `solid-2-final` P35, Q39, Q43).
 *
 * ```spell
 * ask the model is an app
 * 	its "question" is text
 * 	its "answer" is the model's reply to the question, as it comes
 * ```
 *
 * - Owen's words (Q43's Q1), Spanish `la respuesta del modelo a la pregunta, a medida que llega`.
 * - Its value is the text that's come so far:  empty until the first words, longer with each piece.
 *   - A check on it sees what's come so far;  a drawing grows with it.
 *   - `if the answer is still waiting` from its ask to its first word, `still arriving` to its last, then `complete`.
 * - Without `, as it comes` (`whole`):  the whole reply at once, when its last word is in.
 * - Its question (Q43's Q2), asked again as it changes;  an empty question asks nothing:
 *   - `to the question`:  whatever follows `to`
 *   - none said:  the thing's own field `question` (`questionField`, Spanish `pregunta`)
 *   - none, and no such field:  it's the reply to what a step asks, `ask the model the question` (`AskModel`);
 *     it warns while nothing in the program asks that place (`reply-needs-question`)
 * - Only a place's name may own the reply:  anything else is another rule's (`the comment's reply` reads a field).
 * - Compiles to `core.answerAsItComes(this, "<its words>", "<the place's id>", "say", () => question, whole?)`:
 *   ONE reply per thing and the words that ask it, asking the place's operation `say` (`MODEL_OPERATION`).
 * - Saving waits for the whole reply:  a saved field set to it is sent once the last word is in (`core`'s
 *   `arrivingAnswerHolding()`).
 */
export class AsItComes extends SpellExpression<"place|possessive_mark?|question?", AsItComesData> {
  /** What a language's registration `specialize()`s:  its name for the question field, and whether it waits. */
  declare static readonly SpecializeWith: { questionField?: string; whole?: boolean }
  @proto static datatype: P.Datatype | undefined = "text"
  /** Beats `the model's reply` read as a field `reply` of the place. */
  @proto static priority = Priority.specific
  /** The field a reply with no `to` asks:  `question`. */
  @proto static questionField = "question"
  /** Is it the whole reply, once it's all in, rather than as it comes? */
  @proto static whole = false

  /** Only a place's name;  SIDE EFFECT:  notes where its question comes from. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    const place = placeTypeOf(scope, match.groups.place)
    if (!place) return undefined
    match.data.placeId = placeIdOf(place)
    if (match.groups.question) return match
    const thing = thingTypeOf(scope)
    const member = thing?.hasProperty(this.questionField)
      ? (thing.getMember(this.questionField) as { name?: string; output?: string } | undefined)
      : undefined
    if (member) {
      match.data.questionField = member.output ?? member.name ?? this.questionField
      return match
    }
    const message = SP.Language.of(scope).parserMessage("reply-needs-question", { field: this.questionField })
    SP.SpellWarnings.noteIf(match, message, () => !ASKED_PLACES.has(place))
    return match
  }

  getAST(match: P.MatchFor<this>): P.ASTCoreMethodInvocation {
    const { placeId, questionField } = match.data
    const text = (value: string) => new P.ASTStringLiteral(match, { value: JSON.stringify(value) })
    const asked = match.groups.question
      ? P.asAST<P.ASTExpression>(match.groups.question.AST)
      : questionField
        ? new P.ASTPropertyExpression(match, { object: new P.ASTSelfLiteral(match), property: questionField })
        : undefined
    const question = asked
      ? new P.ASTMethodDefinition(match, { inline: true, body: new P.ASTReturnStatement(match, { value: asked }) })
      : new P.ASTNothingLiteral(match)
    const args: P.ASTExpression[] = [
      new P.ASTSelfLiteral(match),
      text(`${match.inputText}`.trim()),
      text(placeId),
      text(MODEL_OPERATION),
      question
    ]
    if (this.whole) args.push(new P.ASTBooleanLiteral(match, true))
    return new P.ASTCoreMethodInvocation(match, { methodName: "answerAsItComes", args })
  }
}

/** Declared, so a `specialize()`d instance reads its own. */
export interface AsItComes {
  questionField: string
  whole: boolean
}

/**
 * The place a line names, by its type's words (`the model`, from any file of the project):  `undefined` for anything
 * that isn't a place.
 */
export function placeTypeOf(scope: P.Scope, named: P.Match): P.TypeScope | undefined {
  const { scopeType } = named.data as { scopeType?: unknown }
  const type = scopeType instanceof P.TypeScope ? scopeType : scope.getType(named.datatype)
  return type?.placeName ? type : undefined
}

/** The type of the thing a line is about:  `it`'s, or the outline's subject. */
function thingTypeOf(scope: P.Scope): P.TypeScope | undefined {
  const itVar = scope.variables?.get("it")
  return itVar ? scope.getType(itVar.datatype) : P.SubjectScope.of(scope)?.subjectType
}

/** What `AsItComes.parse()` notes on its match. */
type AsItComesData = P.AnyMatchData & {
  /** The place's id, as `core.place()` knows it. */
  placeId: string
  /** The thing's own field its question is, when the line names none. */
  questionField?: string
}
