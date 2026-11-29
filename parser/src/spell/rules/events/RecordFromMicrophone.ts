import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"
import { AssignmentStatement } from "spell/parser/spell/rules/assignment"

/**
 * `record_from_microphone` rule:  record what the microphone hears for a while, a sound to play or keep
 * (epic `solid-2-final` P35, Q42;  Owen's words):  `record from the microphone for 5 seconds`;
 * Spanish `grabar del micrófono durante 5 segundos`.
 * - The sound it gives is `it`, as `ask` gives what's typed:  `play it`, `set my clip to it`.
 * - Any duration, written out:  `for 30 seconds`, `for 1 minute`;  anything else is refused, saying it isn't one.
 * - It waits until it's done:  `stop recording` ends it sooner, with what it has.
 * - Compiles to `const it = core.recordFromMicrophone(5)`, waited for (`P.CORE_CALLS_THAT_WAIT`):
 *   the first one asks the person (the core's `microphone.ts`).
 */
export class RecordFromMicrophone extends SpellStatement<"interval", RecordFromMicrophoneData> {
  @proto static alias = "statement"
  @proto static changesScope: P.ScopeChanges = "internal"

  /** Works out its seconds, refusing what isn't a duration. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return match
    const { interval } = match.groups
    const durationUnit = SP.durationUnitOf(interval)
    if (!durationUnit) {
      const message = SP.Language.of(scope).parserMessage("not-a-duration", { said: `${interval.raw}` })
      return SpellStatement.refuse(match, message)
    }
    match.data.seconds = Math.round(Number(interval.value) * durationUnit.factor * 1000) / 1000
    return match
  }

  /** Declare the new `it` the sound goes in -- see `AssignmentStatement.declareIt()`. */
  mutateScope(match: P.MatchFor<this>) {
    match.data.itVar = AssignmentStatement.declareIt(match.scope as P.BlockScope, match, "sound")
  }

  /** `const it = core.recordFromMicrophone(seconds)`. */
  getAST(match: P.MatchFor<this>) {
    const seconds = new P.ASTNumericLiteral(match, match.data.seconds ?? 0)
    const call = new P.ASTCoreMethodInvocation(match, { methodName: "recordFromMicrophone", args: [seconds] })
    return new P.ASTAssignmentStatement(match, {
      thing: new P.ASTVariableExpression(match, { name: match.data.itVar?.output ?? "it" }),
      value: call,
      isNewVariable: true
    })
  }
}

/** What `record_from_microphone` works out as it parses. */
type RecordFromMicrophoneData = {
  /** how long it records, in seconds */
  seconds?: number
  /** the NEW `it` the sound goes in -- see `AssignmentStatement.declareIt()` */
  itVar?: P.ScopeVariable
}
