import { proto, upperFirst } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { Priority } from "spell/parser/spell/rules/rules.types"
// Import directly to avoid circular import
import { SpellExpression } from "spell/parser/spell/rules/expressions/SpellExpression"
import { Negatable } from "spell/parser/spell/rules/expressions"

/**
 * `live_value` rule:  one of the browser's live values, readable anywhere (epic `solid-2-final` P35, Q41):
 * the core's `screen`, `device` and `input` (`screen.ts`, `device.ts`, `input.ts`).
 * - e.g. `the window width`:  `core.screen.width`;  `dark mode is not on`:  `!core.screen.darkMode`;
 *   `the screen is small`:  `core.screen.isSize("small")`;  `its visible width`:  `core.screen.visibleWidthOf(it)`
 * - Reactive:  a drawing that shows one redraws as it changes, as `the shift key is down` does (`input_state`).
 * - Each form is its own registration, `specialize()`d with what it reads:
 *   - `of`:  which of the core's, `screen`, `device` or `input`
 *   - `reads`:  its field, or its method's name
 *   - `arg`:  what the method is handed, `small` for `the screen is small`
 *   - `about`:  `it` for `its visible width`, `thing` for `the visible width of the card`:  the method is handed it
 *   - `word`:  the name of the program's own variable or field that would hide it, `window width`
 * - A program's own of those words wins:  a variable `dark mode`, a card's field `visible width`.
 *   It warns there, `field-hides-live-word`, since it reads like the built-in words (as `still arriving` does).
 * - Or, `yieldsTo`:  a line about the program's own variable of that name is its own, read as the program says,
 *   with no warning:  `the latitude of the current location` beside its own `current location` reads that one's
 *   latitude;  `the battery is charging` beside its own `battery` (Q42).
 */
export class LiveValue extends SpellExpression<"operator?|thing?", LiveValueData> {
  /** What `specialize()` takes -- see the class. */
  declare static readonly SpecializeWith: {
    of: string
    reads: string
    arg?: string
    about?: "it" | "thing"
    word?: string
    yieldsTo?: string
    datatype?: string
  }
  /** Beats a read of a property of the same words:  a program's own wins by `parse()`, with a warning. */
  @proto static priority = Priority.specific
  @proto static of = "screen"
  @proto static reads = "width"
  @proto static arg = ""
  @proto static about = ""
  @proto static word = ""
  @proto static yieldsTo = ""
  @proto static datatype = "choice"

  /** SIDE EFFECT:  notes the program's own variable or field of its words, for `getAST()`, and warns of it. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    if (this.yieldsTo && scope.variables?.get(this.yieldsTo)) return undefined
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match || !this.word) return match
    const language = SP.Language.of(scope)
    if (this.about === "it") {
      const itVar = scope.variables?.get("it")
      const type = itVar ? scope.getType(itVar.datatype) : P.SubjectScope.of(scope)?.subjectType
      match.data.itVar = itVar
      if (!type?.hasProperty(this.word)) return match
      const member = type.getMember(this.word) as { name?: string; output?: string } | undefined
      match.data.ownField = member?.output ?? member?.name ?? this.word
      const AType = upperFirst(SP.SpellWarnings.exampleNoun(scope, type))
      SP.SpellWarnings.noteIf(
        match,
        language.parserMessage("field-hides-live-word", { AType, word: this.word }),
        () => true
      )
      return match
    }
    const variable = scope.variables?.get(this.word)
    if (!variable) return match
    match.data.ownVariable = variable
    const AType = language.parserMessage("live-word-own-program")
    SP.SpellWarnings.noteIf(
      match,
      language.parserMessage("field-hides-live-word", { AType, word: this.word }),
      () => true
    )
    return match
  }

  getAST(match: P.MatchFor<this>) {
    const read = this.readAST(match)
    if (!Negatable.isNegated(match.groups.operator)) return read
    return new P.ASTNotExpression(match, { expression: read })
  }

  /** What it reads:  the core's value, or the program's own of its words. */
  private readAST(match: P.MatchFor<this>): P.ASTExpression {
    const { ownVariable, ownField, itVar } = match.data
    const it = () =>
      itVar
        ? new P.ASTVariableExpression(match, { raw: "it", name: itVar.output || itVar.name })
        : new P.ASTSelfLiteral(match)
    if (ownVariable) {
      const name = ownVariable.output || ownVariable.name
      return new P.ASTVariableExpression(match, { raw: this.word, name, variable: ownVariable })
    }
    if (ownField) return new P.ASTPropertyExpression(match, { object: it(), property: ownField })
    const owner = new P.ASTPropertyExpression(match, { object: new P.ASTCoreExpression(match), property: this.of })
    const args: P.ASTExpression[] = []
    if (this.arg) args.push(new P.ASTQuotedExpression(match, this.arg))
    if (this.about === "it") args.push(it())
    if (this.about === "thing") args.push(P.asAST<P.ASTExpression>(match.groups.thing!.AST))
    if (!args.length) return new P.ASTPropertyExpression(match, { object: owner, property: this.reads })
    return new P.ASTScopedMethodInvocation(match, { thing: owner, methodName: this.reads, args })
  }
}

/** Declared, so a `specialize()`d instance reads its own. */
export interface LiveValue {
  of: string
  reads: string
  arg: string
  about: "" | "it" | "thing"
  word: string
  yieldsTo: string
}

/** What `LiveValue.parse()` notes on its match. */
type LiveValueData = P.AnyMatchData & {
  /** `it`, for `its visible width` */
  itVar?: P.ScopeVariable
  /** the program's own variable of its words:  read instead */
  ownVariable?: P.ScopeVariable
  /** the name of `it`'s own field of its words:  read instead */
  ownField?: string
}
