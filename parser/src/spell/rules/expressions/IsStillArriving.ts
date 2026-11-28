import { proto, upperFirst } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { PostfixOperatorSuffix } from "./PostfixOperatorSuffix"
import { Precedence, SuffixLeft, type OperatorOperands } from "./expressions.shared"

/**
 * `is_still_arriving` rule:  `{lhs} is [not] still arriving`, e.g. `if the matches are still arriving`
 * (epic `solid-2-final` P35, Q40;  Owen's words, to match a read's status `still waiting`).
 * - True only while a value that has already shown is fetched again:  a new search, `reload the books`.
 *   A first load is never still arriving:  that's the `<loading>` slot.
 * - Only values read from a place, and values worked out from them, can be still arriving:
 *   anything else never is (a card being dragged, an action that's running).
 * - Compiles to `core.isStillArriving(() => lhs)`, negated for `is not still arriving`:  Solid's `isPending()`
 *   underneath.
 * - A type with its own field of that name wins:  `if the card is still arriving` reads the card's `still arriving`.
 *   It warns there, `field-hides-still-arriving`, since it reads like the built-in words.
 * - `word`:  the field name that hides it, in each language (`still arriving`, `llegando`).
 */
export class IsStillArriving extends PostfixOperatorSuffix<"operator"> {
  /** What a language's registration `specialize()`s:  its field name. */
  declare static readonly SpecializeWith: { word: string }
  /** Beats `is_equal` + a value named `still arriving`, which matches in as many words. */
  @proto static priority = Priority.preferred
  @proto static precedence = Precedence.comparison
  declare word: string
  @proto static word = "still arriving"

  /** SIDE EFFECT:  notes a field that hides the words, for `compileASTExpression()`, and warns of it. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    const left = SuffixLeft.current
    const type = left?.datatype ? scope.getType(left.datatype) : undefined
    // its own field, said in its outline or above:  `its "still arriving" is yes or no`
    if (!match || !type?.hasProperty(this.word)) return match
    const member = type.getMember(this.word) as { name?: string } | undefined
    ;(match.data as IsStillArrivingData).ownField = member?.name ?? this.word
    const message = SP.Language.of(scope).parserMessage("field-hides-still-arriving", {
      AType: upperFirst(SP.SpellWarnings.exampleNoun(scope, type)),
      word: this.word
    })
    SP.SpellWarnings.noteIf(match, message, () => true)
    return match
  }

  compileASTExpression(match: P.MatchFor<this>, { lhs }: OperatorOperands): P.ASTExpression {
    const { ownField } = match.data as IsStillArrivingData
    if (ownField) return new P.ASTPropertyExpression(match, { object: lhs!, property: ownField })
    return new P.ASTCoreMethodInvocation(match, {
      methodName: "isStillArriving",
      args: [
        new P.ASTMethodDefinition(match, {
          inline: true,
          methodName: "isStillArriving",
          body: new P.ASTReturnStatement(match, { value: lhs! })
        })
      ]
    })
  }
}

/** What `IsStillArriving.parse()` notes on its match. */
type IsStillArrivingData = P.AnyMatchData & {
  /** The name of the field of its words on what it follows, when that has one:  read instead. */
  ownField?: string
}
