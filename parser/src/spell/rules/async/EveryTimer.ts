import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { Priority } from "spell/parser/spell/rules/rules.types"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"

/**
 * `every_timer` rule:  steps a thing, an app or a whole program runs again and again while it runs, e.g. a clock's
 * `every second`, then `set its time to now` under it (epic `language` T159;  Owen, 2026-11-17).
 * - In a type's outline, `it` and `its` are the thing, as in its other methods.
 * - At a file's top, for the whole program, from when it starts (epic `solid-2-final` P35, Q42):
 *   `core.every(2, () => ..., { name: "polling" })`.
 * - How often is a DURATION, the built-in dimension, as a place's `check it every` reads one (`SP.durationUnitOf()`):
 *   a measure written out (`every 5 minutes`, `every 1 minute 30 seconds`), or one unit, its number dropped
 *   (`every second`, `every day`).  Anything else is refused, saying it isn't a duration.
 * - Then, if it likes, when it stops:
 *   - `until` a moment, read again before each run:  `every 2 seconds until its end`
 *   - a number of runs:  `every second 10 times`
 *   - `while` a condition holds, read before each run:  it stops for good the first time it's false
 *     (`every 2 seconds while the game is running`, Q42)
 *   - else it runs until the program ends
 * - And, if it likes, a name, so `stop "polling"` stops it from anywhere:  `every 2 seconds, called "polling"` (Q42).
 *   A sound of the same name is left playing then, said on the console (`core.stop()`).
 * - Spanish:  `cada segundo`, `cada 5 minutos hasta su fin`, `cada segundo 10 veces`,
 *   `cada 2 segundos mientras el juego está en marcha`, `cada 2 segundos, llamado "sondeo"`.
 * - Its steps run while the program does, and stop when it ends;  they add no undo step, nor does an action they call.
 * - Compiles to a method of the type, named by how often, in English whatever the language (`everySecond()`,
 *   `every5Minutes()`, `everySecond10Times()`), and after the class,
 *   `core.addTimer(Clock, "everySecond", { seconds: 1 })`:  each thing made runs its own (core's `timers.ts`).
 *   - `until`:  a getter giving the moment, `everySecondUntil`, named in the description
 *   - `while`:  a getter giving whether it goes on, `everySecondWhile`, named in the description
 *   - `times`:  the number, in the description
 *   - `name`:  its name, in the description
 * - NOTE: two timers of the same words in one type are one method:  the later wins.
 */
export class EveryTimer extends SpellStatement<"interval?|until?|times?|goesOn?|called?|body?|unit?", EveryTimerData> {
  @proto static alias = "statement"
  // before a line read as an expression, `every second` as a list of seconds
  @proto static priority = Priority.specific

  /**
   * In a type's outline, or at a file's top;  works out its seconds and its method's name, refusing what isn't a
   * duration.
   */
  parse(scope: P.Scope, tokens: P.Token[]) {
    if (!P.SubjectScope.of(scope)?.subjectType && EveryTimer.isInMethod(scope)) return undefined
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return match
    const { interval, unit } = match.groups
    const said = (interval ?? unit)!
    const durationUnit = SP.durationUnitOf(said, unit)
    if (!durationUnit) {
      const message = SP.Language.of(scope).parserMessage("not-a-duration", { said: `${said.raw}` })
      return SpellStatement.refuse(match, message)
    }
    const amount = interval ? Number(interval.value) : 1
    match.data.seconds = Math.round(amount * durationUnit.factor * 1000) / 1000
    const times = match.groups.times ? Number(match.groups.times.raw) : undefined
    match.data.method = EveryTimer.methodNameFor(amount, durationUnit.id, times)
    return match
  }

  /** Is `scope` inside an action, a loop or a handler, not a file's top:  where `every` means nothing yet. */
  private static isInMethod(scope: P.Scope): boolean {
    for (let current: P.Scope | undefined = scope; current; current = current.parentScope) {
      if (current instanceof P.MethodScope) return true
    }
    return false
  }

  /**
   * The timer's method, by spell's names, from its words in English:  `every_second`, `every_5_minutes`,
   * `every_second_10_times`.
   * - The duration's unit is its English id in every language:  `cada segundo` is `every_second` too.
   */
  static methodNameFor(amount: number, unitId: string, times?: number): string {
    const often = amount === 1 ? `every_${unitId}` : `every_${String(amount).replace(/\W/g, "_")}_${unitId}s`
    return times === undefined ? often : `${often}_${times}_times`
  }

  /** Its steps' scope:  `it` and `its` are the thing, as in its type's other methods;  at a file's top, none. */
  getNestedScopeForMatch(match: P.MatchFor<this>) {
    const subject = P.SubjectScope.of(match.scope)?.subjectType
    return new P.MethodScope({
      parentScope: match.scope,
      name: match.data.method ?? "every",
      args: [],
      declaredBy: match,
      ...(subject && { thisVar: subject.instanceName, mapItTo: "this", itDatatype: SP.typeName(subject.name) })
    })
  }

  /**
   * Its method, its `until` and `while` getters if it says them, then `core.addTimer()` after the class;
   * at a file's top, `core.every()`.
   */
  getAST(match: P.MatchFor<this>): P.ASTStatementGroup | P.ASTCoreMethodInvocation {
    const { until, times, goesOn, called } = match.groups
    const { seconds, method } = match.data
    const body = this.getBody(match)
    const subject = P.SubjectScope.of(match.scope)?.subjectType
    if (!subject) return this.wholeProgramAST(match, body)
    const type = P.SubjectScope.of(match.scope)!.subject
    const statements: P.ASTStatement[] = [
      new P.ASTPropertyDefinition(match, {
        type,
        property: method!,
        method: new P.ASTMethodDefinition(match, {
          body: body ? P.asAST<P.ASTStatementBlock | P.ASTStatement | P.ASTExpression>(body.AST) : undefined
        })
      })
    ]
    const description: Record<string, P.ASTDescriptionValue> = { seconds: seconds! }
    if (until) {
      const getter = `${method}_until`
      statements.push(
        new P.ASTPropertyDefinition(until, {
          type,
          property: getter,
          get: new P.ASTMethodDefinition(until, { body: P.asAST<P.ASTExpression>(until.AST) })
        })
      )
      description.until = { member: getter }
    }
    if (goesOn) {
      const getter = `${method}_while`
      statements.push(
        new P.ASTPropertyDefinition(goesOn, {
          type,
          property: getter,
          get: new P.ASTMethodDefinition(goesOn, { body: P.asAST<P.ASTExpression>(goesOn.AST) })
        })
      )
      description.while = { member: getter }
    }
    if (times) description.times = Number(times.raw)
    if (called) description.name = `${called.value}`.replace(/^(["'])(.*)\1$/s, "$2")
    statements.push(new P.ASTTypeDescription(match, { type, describes: "timer", name: method!, description }))
    return new P.ASTStatementGroup(match, { statements })
  }

  /**
   * At a file's top:  `core.every(2, () => ..., { until: () => ..., times: 10, while: () => ..., name: "polling" })`,
   * for the whole program.
   */
  private wholeProgramAST(match: P.MatchFor<this>, body: P.Match | undefined): P.ASTCoreMethodInvocation {
    const { until, times, goesOn, called } = match.groups
    const steps = new P.ASTMethodDefinition(match, {
      inline: true,
      body: body ? P.asAST<P.ASTStatementBlock | P.ASTStatement | P.ASTExpression>(body.AST) : undefined
    })
    const readsAgain = (condition: P.Match) =>
      new P.ASTMethodDefinition(condition, { inline: true, body: P.asAST<P.ASTExpression>(condition.AST) })
    const options = new P.ASTObjectLiteral(match)
    if (until) options.addProp("until", readsAgain(until))
    if (times) options.addProp("times", new P.ASTNumericLiteral(times, Number(times.raw)))
    if (goesOn) options.addProp("while", readsAgain(goesOn))
    if (called) options.addProp("name", P.asAST<P.ASTExpression>(called.AST))
    const args: P.ASTExpression[] = [new P.ASTNumericLiteral(match, match.data.seconds ?? 0), steps]
    if (options.properties.length) args.push(options)
    return new P.ASTCoreMethodInvocation(match, { methodName: "every", args })
  }
}

/** What `every_timer` worked out as it parsed. */
export type EveryTimerData = {
  /** how often, in seconds */
  seconds?: number
  /** its method, by spell's names:  `every_second` */
  method?: string
}
