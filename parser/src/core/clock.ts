/**
 * The clock a drawing keeps time by (epic `solid-2-final` P35, Q41, Q1 A):  `core.clock`.
 * - No new words:  `now`, `the time`, `the date` and `as a duration` keep themselves right where they're drawn.
 *   - `It is {now as a short time}.` redraws each minute;  `{now as a long time}`, each second;  `{the date}`, each day.
 *   - `Added {its added as a duration}.` turns "5 minutes ago" into "6 minutes ago" by itself.
 * - A drawing redraws as often as what it SHOWS changes, never more (Q1 A):
 *   the core's date words ask the clock for the moment they show (`tick()`), a second, a minute or a day.
 * - Ticks only once a page has started it (`start()`, spell-app's runner):  `spell run` and tests never tick,
 *   and a test moves it on itself (`advance()`).
 *   - Each moment's timer runs only once something has asked for it, and lines up with the clock:
 *     a minute's ticks come on the minute.
 * - Imports only `spell/util`.
 */
import { Tracker } from "spell/util"

/** How often a drawing needs a new time:  what it shows changes each one. */
export type ClockMoment = "second" | "minute" | "day"

/** Each moment, in milliseconds;  a day is the next midnight, worked out when it ticks. */
const MOMENT_MS: Record<Exclude<ClockMoment, "day">, number> = { second: 1000, minute: 60_000 }

/** The clock:  see the module's docs.  ONE per running core, `core.clock`. */
export class Clock {
  /** Each moment's tracker, and its timer once it's ticking. */
  private moments = new Map<ClockMoment, { tracker: Tracker; timer?: ReturnType<typeof setTimeout> }>()
  /** Has a page started it? */
  private isStarted = false
  /** The dates `now` gave:  saying one asks the clock for the moment it shows. */
  private liveDates = new WeakSet<Date>()

  /** SIDE EFFECT:  `date` is this moment, `now`'s:  a drawing saying it keeps it right. */
  noteLive(date: Date): Date {
    this.liveDates.add(date)
    return date
  }

  /** Is `date` one `now` gave? */
  isLive(date: unknown): date is Date {
    return date instanceof Date && this.liveDates.has(date)
  }

  /** SIDE EFFECT:  `date` is said changing each `moment`:  if it's `now`'s, its reader runs again then. */
  tickIfLive(date: unknown, moment: ClockMoment): void {
    if (this.isLive(date)) this.tick(moment)
  }

  /**
   * A reader shows something that changes each `moment`:  it runs again when it does.
   * - Its timer starts the first time a moment is asked for, once the clock is started.
   */
  tick(moment: ClockMoment): void {
    const entry = this.entryFor(moment)
    entry.tracker.track()
    if (this.isStarted && !entry.timer) this.schedule(moment)
  }

  /**
   * The moment a date said in `style` shows:  `short time` and `short numeric date and time` a minute (it shows no
   * seconds), `long time` and `numeric date and time` a second, a day else.
   */
  momentForStyle(style: string): ClockMoment {
    if (/short numeric/.test(style)) return "minute"
    return /long time|timestamp|numeric/.test(style) ? "second" : /time/.test(style) ? "minute" : "day"
  }

  /**
   * The moment a duration from now of `seconds` shows, its two biggest parts:  under an hour, each second
   * (`5 minutes, 30 seconds ago`);  under a day, each minute;  else each minute too, for its hours.
   */
  momentForAge(seconds: number): ClockMoment {
    return Math.abs(seconds) < 3600 ? "second" : "minute"
  }

  /** SIDE EFFECT:  start ticking:  each moment something asked for, from now on.  The page calls it once. */
  start(): void {
    if (this.isStarted) return
    this.isStarted = true
    for (const moment of this.moments.keys()) this.schedule(moment)
  }

  /** SIDE EFFECT:  stop ticking:  a page going away, a test's end. */
  stop(): void {
    this.isStarted = false
    for (const entry of this.moments.values()) {
      if (entry.timer) clearTimeout(entry.timer)
      entry.timer = undefined
    }
  }

  /** SIDE EFFECT:  `moment` has passed, e.g. a test's `core.clock.advance("minute")`:  its readers run again. */
  advance(moment: ClockMoment): void {
    this.moments.get(moment)?.tracker.changed()
    // a day passing is a minute and a second passing too
    if (moment === "day") this.advance("minute")
    else if (moment === "minute") this.advance("second")
  }

  ////////////////
  // ## Ticking
  ////////////////

  /** `moment`'s entry, made the first time. */
  private entryFor(moment: ClockMoment) {
    let entry = this.moments.get(moment)
    if (!entry) this.moments.set(moment, (entry = { tracker: new Tracker() }))
    return entry
  }

  /** Tick `moment` when it next comes, lined up with the clock, then again. */
  private schedule(moment: ClockMoment): void {
    const entry = this.entryFor(moment)
    if (entry.timer) clearTimeout(entry.timer)
    const now = Date.now()
    const wait = moment === "day" ? msToMidnight(new Date(now)) : MOMENT_MS[moment] - (now % MOMENT_MS[moment])
    entry.timer = setTimeout(() => {
      entry.timer = undefined
      entry.tracker.changed()
      if (this.isStarted) this.schedule(moment)
    }, wait + 5)
  }
}

/** How long until the next midnight where the person is. */
function msToMidnight(now: Date): number {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  return midnight.getTime() - now.getTime()
}
