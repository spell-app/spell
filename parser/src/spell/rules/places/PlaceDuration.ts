import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"
import { PlaceDetail } from "./PlaceDetail"

/**
 * The base of every place line that says HOW LONG, in seconds:  `check it every 5 minutes` (`CheckedEvery`),
 * `hold what it read for 5 minutes after nothing uses it` (`HeldFor`), `it is fresh for 30 seconds` (`FreshFor`).
 * - How long is a DURATION, the built-in dimension (epic `language` T140):  a measure written out (`5 minutes`,
 *   `1 hour 30 minutes`), or one of a unit, its number dropped (`every day`).
 *   A number alone is seconds;  anything else is refused.
 * - Its seconds:  `seconds(match)`, worked out while parsing.
 */
export abstract class PlaceDuration<Groups extends string> extends PlaceDetail<Groups> {
  /** Works out its seconds, refusing what isn't a duration. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const parsed = super.parse(scope, tokens)
    // refused already, a dotted field
    if (!parsed?.is(PlaceDuration)) return parsed
    const { interval, number, unit } = parsed.groups as DurationGroups
    const data = parsed.data as PlaceDurationData
    if (number) {
      data.seconds = Number(number.raw)
      return parsed
    }
    const said = (interval ?? unit)!
    const durationUnit = SP.durationUnitOf(said, unit ? said : undefined)
    if (!durationUnit) {
      const message = SP.Language.of(scope).parserMessage("not-a-duration", { said: `${said.raw}` })
      return SpellStatement.refuse(parsed, message)
    }
    const amount = interval ? Number(interval.value) : 1
    data.seconds = Math.round(amount * durationUnit.factor * 1000) / 1000
    return parsed
  }

  /** How long `match` says, in seconds. */
  seconds(match: P.Match): number {
    return (match.data as PlaceDurationData).seconds ?? 1
  }
}

/** The groups a duration is said in:  a measure, a number of seconds, or a unit alone. */
type DurationGroups = { interval?: P.Match; number?: P.Match; unit?: P.Match }

/** What a place's duration line worked out:  how long, in seconds. */
export type PlaceDurationData = { seconds?: number }
