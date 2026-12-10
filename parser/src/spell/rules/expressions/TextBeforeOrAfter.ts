import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { InfixOperatorSuffix } from "./InfixOperatorSuffix"
import { type SpellExpressionProps } from "./SpellExpression"
import { Wording } from "./Wording"
import { Precedence, SuffixLeft, type OperatorOperands } from "./expressions.shared"

/**
 * `text_before_or_after` rule:  the part of a text before or after a mark in it -- `its owner before "@"`,
 * `the path after the last "/"`, `the path before the second "/"` (epic `spell-main` P5).
 * - Compiles to `core.textBefore(owner, "@")`, `core.textAfter(path, "/", { at: -1 })`:  `at` is which time the mark
 *   comes, as lists count it (`0` the first, `-1` the last), from the ordinal words lists have (`{ordinal}`).
 * - `exactly`:  capitals count when finding the mark, `{ exactly: true }`;  without it they don't, as `includes`.
 * - The whole text when the mark isn't there, or is there fewer times than asked:  see `core.textBefore()`.
 * - Follows text only:  refused after what's known not to be, so `its due before now` stays an error.
 * - Gives way:
 *   - to a list's own ordinal, `its owner before the first item of marks`:  the ordinal is ours only when what
 *     follows it is the mark itself (our syntax tries the plain operand first);
 *   - to a pile's ends, `top` and `bottom`, which a text has none of (`pileEnds`);
 *   - to the list line, `add "b" to names before "c"`:  `ListAddRelative` parses with `whileAddingToAList()`, and
 *     `ListAdd` refuses a list with a cut in it (`isIn()`).
 */
export class TextBeforeOrAfter extends InfixOperatorSuffix<"operator|exactly?|expression|ordinal?"> {
  /** Tighter than `+`, so `its owner before "@" + " until 6:15"` cuts, then joins;  as `in feet`, it takes its value. */
  @proto static precedence = Precedence.cut
  @proto static datatype = "text"
  /** A project's own phrase of the same words wins, e.g. `(a card) "goes before" (a card)`. */
  @proto static priority = Priority.overridable

  /** The language's ordinal words for a pile's ends, which a text has none of:  `top`, `bottom` -- see `parse()`. */
  declare pileEnds: string[]
  @proto static pileEnds: string[] = []
  /** TYPE-ONLY: what `specialize()` accepts for this rule -- see `P.RuleStatics`. */
  declare readonly Props: SpellExpressionProps & { pileEnds?: string[] }

  /**
   * Inside `add ... to names before "c"`, while the list line parses:  a cut follows only what's KNOWN to be text,
   * so a list we can't tell the type of stays the list line's -- see `whileAddingToAList()`.
   */
  static addingToAList = false

  /**
   * `parse` the list line `add ... to ... before ...`, where a cut gives way to it -- see `addingToAList`.
   * - What's parsed then is remembered apart (`P.ParseMemo.within()`), so the same words parsed for another line
   *   still read as a cut, and the other way round.
   */
  static whileAddingToAList<T>(parse: () => T): T {
    const outer = TextBeforeOrAfter.addingToAList
    TextBeforeOrAfter.addingToAList = true
    try {
      return P.ParseMemo.within(ADDING_TO_A_LIST, parse)
    } finally {
      TextBeforeOrAfter.addingToAList = outer
    }
  }

  /**
   * Is `match` a value with a cut in it, `names before "c"`?  Then it's text, never a list to add to:
   * `ListAdd` gives way to `ListAddRelative` (`add "b" to names before "c"`).
   */
  static isIn(match: P.Match | undefined): boolean {
    const chain = match?.groups.rhsChain as P.Match | undefined
    return !!chain?.matched?.some((suffix) => suffix instanceof P.Match && suffix.rule instanceof TextBeforeOrAfter)
  }

  /** Refused after what isn't text, and at a pile's end -- see the class docs. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    if (!SuffixLeft.couldBeA(scope, "text")) return undefined
    if (TextBeforeOrAfter.addingToAList && SuffixLeft.current?.datatype !== "text") return undefined
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    const ordinal = match?.groups.ordinal
    if (ordinal && this.pileEnds.includes(`${ordinal.raw}`.toLowerCase())) return undefined
    return match
  }

  compileASTExpression(match: P.MatchFor<this>, { lhs, rhs }: OperatorOperands): P.ASTCoreMethodInvocation {
    const { operator, exactly, ordinal } = match.groups
    const args: P.ASTExpression[] = [lhs!, rhs!]
    const options = new P.ASTObjectLiteral(match)
    if (ordinal) {
      // as lists count, from 0, whatever the project counts from:  the first is `0`, the second `1`, the last `-1`
      const { value } = P.matchAST(ordinal) as P.ASTOrdinalLiteral
      if (value !== 1) options.addProp("at", new P.ASTNumericLiteral(ordinal, { value: value > 0 ? value - 1 : value }))
    }
    if (exactly) options.addProp("exactly", new P.ASTBooleanLiteral(exactly, { value: true }))
    if (options.properties.length) args.push(options)
    return new P.ASTCoreMethodInvocation(match, {
      methodName: Wording.meaningOf(operator) === "after" ? "textAfter" : "textBefore",
      args
    })
  }
}

/** What's parsed while adding to a list is remembered under:  see `whileAddingToAList()`. */
const ADDING_TO_A_LIST = {}
