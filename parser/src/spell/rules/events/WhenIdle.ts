import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { Priority } from "spell/parser/spell/rules/rules.types"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"
import { On } from "./On"

/**
 * `when_idle` rule:  steps to run once the person has touched nothing for a while, `when the app is idle for 5 minutes:`
 * (epic `solid-2-final` P35, Q41;  Owen's words);  Spanish `cuando la aplicación está inactiva durante 5 minutos:`.
 * - Any duration, written out:  `for 30 seconds`, `for 1 hour`;  anything else is refused, saying it isn't one.
 * - Again each time they come back and go away again.
 * - Compiles to `core.whenIdle(300, () => ...)`:  while the program runs, adding no undo step (the core's `browser.ts`).
 * - At a file's top, not in a type's outline.
 */
export class WhenIdle extends On {
  @proto static priority = Priority.specific
  /** Its event's name:  what the scope of its steps is named. */
  @proto static event = "app-idle"

  /** Not in an outline;  works out its seconds, refusing what isn't a duration. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    if (P.SubjectScope.of(scope)) return undefined
    const match = super.parse(scope, tokens) as P.MatchFor<On> | undefined
    if (!match) return match
    const { interval } = match.groups as unknown as { interval: P.Match }
    const durationUnit = SP.durationUnitOf(interval)
    if (!durationUnit) {
      const message = SP.Language.of(scope).parserMessage("not-a-duration", { said: `${interval.raw}` })
      return SpellStatement.refuse(match, message)
    }
    ;(match.data as WhenIdleData).seconds = Math.round(Number(interval.value) * durationUnit.factor * 1000) / 1000
    return match
  }

  /** Its scope's name:  see the class. */
  ownEventName(_match: P.MatchFor<On>): string {
    return this.event
  }

  /** `core.whenIdle(seconds, () => ...)`. */
  getAST(match: P.MatchFor<this>) {
    const on = super.getAST(match) as P.ASTCoreMethodInvocation
    const steps = on.args.args?.[1] ?? new P.ASTMethodDefinition(match, { inline: true })
    const seconds = new P.ASTNumericLiteral(match, (match.data as WhenIdleData).seconds ?? 0)
    return new P.ASTCoreMethodInvocation(match, { methodName: "whenIdle", args: [seconds, steps] })
  }
}

/** Declared, so a `specialize()`d instance reads its own. */
export interface WhenIdle {
  event: string
}

/** What `when_idle` worked out as it parsed. */
type WhenIdleData = P.AnyMatchData & {
  /** how long idle, in seconds */
  seconds?: number
}
