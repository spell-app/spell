import { PlaceDuration } from "./PlaceDuration"
import { type PlaceDetailValue } from "./PlaceDetail"
import type { P } from "spell/parser/parser"

/** How many seconds each of the units `check it every` is written in by `checkEveryInWords()`. */
export const CHECK_UNIT_SECONDS: Readonly<Record<string, number>> = { second: 1, minute: 60, hour: 3600, day: 86400 }

/**
 * `checked_every` rule:  how often to ask a place that can't announce what changed.
 * - e.g. `- check it every 30 seconds`, `- check it every 5 minutes`, `- check it every 1 hour 30 minutes`,
 *   `- check it every day`
 * - How often is a duration (`PlaceDuration`):  `every 30`, a number alone, is seconds.
 * - While a list is on screen, it's the timer that reads it again;  how long what it read is used as it is, when
 *   something reads it again, is `it is fresh for` (`FreshFor`).
 * - Compiles to seconds, `checkedEvery: 86400`.
 */
export class CheckedEvery extends PlaceDuration<"type|interval?|number?|unit?"> {
  detailOf(match: P.MatchFor<this>): PlaceDetailValue {
    return { checkedEvery: this.seconds(match) }
  }
}

/**
 * How often to check, as a person says it:  the largest whole unit, `once a day`, `every 5 minutes`, `every 30 seconds`.
 * - A day is `once a day`, which takes a time (`once a day at 5am`):  the ingest knows none, so writes none.
 * - What `spell place ingest` writes (epic `data` P23).
 */
export function checkEveryInWords(seconds: number): string {
  const units = Object.entries(CHECK_UNIT_SECONDS).reverse()
  const [unit, size] = units.find(([, size]) => seconds >= size && seconds % size === 0) ?? ["second", 1]
  const count = seconds / size
  if (count === 1) return unit === "day" ? "once a day" : `every ${unit}`
  return `every ${count} ${unit}s`
}

/**
 * How long, as a person says it:  the largest whole unit, `10 minutes`, `1 day`, `30 seconds`.
 * - What `spell place ingest` writes after `it is fresh for`.
 */
export function durationInWords(seconds: number): string {
  const units = Object.entries(CHECK_UNIT_SECONDS).reverse()
  const [unit, size] = units.find(([, size]) => seconds >= size && seconds % size === 0) ?? ["second", 1]
  const count = seconds / size
  return `${count} ${unit}${count === 1 ? "" : "s"}`
}
