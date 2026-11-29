/**
 * TIMERS:  steps a thing runs again and again while its program runs, `every second` in its type's outline
 * (epic `language` T159).
 * - e.g. a countdown's clock:
 *
 *   ```spell
 *   weekend countdown is an app
 *   	its "time" is a date
 *   	every second
 *   		set its time to now
 *   ```
 *
 * - Compiled spell describes each timer after its class, the steps a method of their own:
 *   `core.addTimer(WeekendCountdown, "everySecond", { seconds: 1 })`.
 *   - `until`:  a getter giving the moment it stops, read again before each run (`every second until its end`)
 *   - `times`:  how many runs, then it stops (`every second 10 times`)
 *   - `while`:  a getter giving whether it goes on, read before each run:  it stops for good the first time it's false
 *     (`every 2 seconds while the game is running`;  epic `solid-2-final` P35, Q42)
 *   - `name`:  what it's called, so `stop "polling"` stops it from anywhere (`every 2 seconds, called "polling"`)
 * - A program's own repeat, at a file's top (Q42):  `core.every(2, () => ..., { name: "polling" })`, for the whole
 *   program, from when it starts.
 * - Each thing of the class gets its own timers, started once it's made (`onMade()`), after the code making it:
 *   so the one of a kind made before its timers are described (`weekendCountdown = new WeekendCountdown()`) has them too.
 *   A copy (`withoutCreate()`) gets none.
 * - `core.every()` starts one, for any steps:  what each of a thing's timers is.
 * - Each run:
 *   - adds no undo step, as an action described `can't be undone` (`UndoHistory.run()`):  nor does an action it calls
 *   - waits for the last to end, if it waits:  a slow one skips a beat rather than piling up
 *   - says a failure on the program's console (`core.meanwhile()`), and carries on
 * - Every timer belongs to the run it started in (`core.RUNTIME.timers`):  it stops when the program ends or starts
 *   again (`resetRuntime()`, `clearRuntime()`).
 *   - It never keeps node running by itself (`inBackground`):  `spell run` ends when its program does.
 * - Part of `core`:  imported by `spell/parser/core`'s barrel for its side effect.
 *   Python's twin is `spell_core.timers`.
 */
import { isMakingCopy } from "spell/util"
import { afterSolidUpdate, every as everySeconds } from "spell/util/timing"

import { core, onMade } from "./core"
import { defineCoreModule } from "./core.types"

/**
 * One timer a type's things have, as compiled spell describes it:  `{ seconds: 1, until: "everySecondUntil" }`.
 * - `seconds`:  how long between runs
 * - `until`:  the getter giving the moment it stops, if it says one
 * - `times`:  how many runs, if it says
 */
export type TimerDescription = { seconds: number; until?: string; times?: number; while?: string; name?: string }

/**
 * What `core.every()` takes after its steps.
 * - `until`:  the moment it stops, read again before each run:  a date, or a time in msec;  nothing yet goes on
 * - `times`:  how many runs, then it stops
 * - `while`:  whether it goes on, read before each run:  the first time it's false, it stops for good
 * - `name`:  what it's called, for `core.stopRepeating()`
 */
export type TimerOptions = { until?: () => unknown; times?: number; while?: () => unknown; name?: string }

/** Each class's timers, by the method each runs:  `addTimer()`'s. */
const TIMERS = new Map<Function, Array<TimerDescription & { method: string }>>()

/** Each named repeat running now, by its name's key (`keyOf()`):  what stops each. */
const NAMED = new Map<string, Set<() => void>>()

/** The things made since the last start:  `startTimersOfMade()` gives each its timers. */
let madeSince: object[] = []

export const timerMethods = defineCoreModule({
  /**
   * Each thing of `type` runs its method `method` every `description.seconds`, from when it's made until its program
   * ends:  what `every second` in a type's outline compiles to, after its class.
   * - `core.addTimer(WeekendCountdown, "everySecond", { seconds: 1, until: "everySecondUntil", times: 10 })`
   * - A sub-type's things have it too.
   * - See the file's header.
   */
  addTimer(type: Function, method: string, description: TimerDescription): void {
    const timers = TIMERS.get(type) ?? []
    TIMERS.set(type, [...timers.filter((timer) => timer.method !== method), { ...description, method }])
  },

  /**
   * Run `run` every `seconds` while the program runs:  a thing's timer, `every second`.
   * - The first run is `seconds` from now.
   * - Stops:
   *   - once `until()` gives a moment that's come, read before each run
   *   - after `times` runs
   *   - the first time `while()` is false, read before each run
   *   - when `core.stopRepeating(name)` names it
   *   - when the program ends or starts again (`resetRuntime()`, `clearRuntime()`)
   * - Each run adds no undo step;  one still running when the next is due skips it.
   * - Returns what stops it.  No program running:  nothing starts.
   */
  every(seconds: number, run: () => unknown, { until, times, while: goesOn, name }: TimerOptions = {}): () => void {
    const runtime = core.RUNTIME
    if (!runtime) return () => {}
    let runs = 0
    let isRunning = false
    const tick = () => {
      if (isRunning) return
      if (core.RUNTIME !== runtime || hasCome(until?.()) || (times !== undefined && runs >= times)) return stop()
      if (goesOn && !goesOn()) return stop()
      runs++
      isRunning = true
      const unrecorded = () => runtime.history.run({ cantBeUndone: "keeps history" }, run)
      void core.meanwhile(unrecorded).then(() => {
        isRunning = false
        if (times !== undefined && runs >= times) stop()
      })
    }
    const stopTicking = everySeconds(seconds, tick, { inBackground: true })
    const key = name ? keyOf(name) : undefined
    const stop = () => {
      stopTicking()
      runtime.timers.delete(stop)
      if (key) NAMED.get(key)?.delete(stop)
    }
    runtime.timers.add(stop)
    if (key) NAMED.set(key, (NAMED.get(key) ?? new Set()).add(stop))
    return stop
  },

  /**
   * Stop every repeat called `name`, wherever it runs:  what `stop "polling"` reaches, through `core.stop()`
   * (epic `solid-2-final` P35, Q42).
   * - Any case and spacing, as a sound's name:  `Polling`.
   * - Returns whether one was running.
   */
  stopRepeating(name: string): boolean {
    const stops = NAMED.get(keyOf(name))
    if (!stops?.size) return false
    for (const stop of [...stops]) stop()
    return true
  }
})
Object.assign(core, timerMethods)

/** A repeat's name as it's looked up:  any case, spaces and dashes alike. */
function keyOf(name: string): string {
  return `${name}`
    .trim()
    .toLowerCase()
    .replaceAll(/[\s-]+/g, " ")
}

/** Has `moment`, a date or a time in msec, come?  Nothing is never. */
function hasCome(moment: unknown): boolean {
  if (moment instanceof Date) return Date.now() >= moment.getTime()
  return typeof moment === "number" && Date.now() >= moment
}

/** `thing`'s class's timers, and its super-classes', nearest first. */
function timersOf(thing: object): Array<TimerDescription & { method: string }> {
  const timers: Array<TimerDescription & { method: string }> = []
  for (let type = thing.constructor; type && type !== Object; type = Object.getPrototypeOf(type)) {
    timers.push(...(TIMERS.get(type) ?? []))
  }
  return timers
}

/** SIDE EFFECT:  each thing made since the last time starts its timers -- see `onMade()` below. */
function startTimersOfMade(): void {
  const made = madeSince
  madeSince = []
  if (!TIMERS.size) return
  for (const thing of made) {
    for (const { method, seconds, until, times, while: goesOn, name } of timersOf(thing)) {
      const named = thing as Record<string, unknown>
      const run = () => (named[method] as () => unknown).call(thing)
      const read = (getter: string | undefined) => (getter ? () => named[getter] : undefined)
      core.every(seconds, run, { until: read(until), times, while: read(goesOn), name })
    }
  }
}

// a thing made gets its timers once the code making it has run:  its class's are described after it
onMade((thing) => {
  if (isMakingCopy()) return
  if (!madeSince.length) afterSolidUpdate(startTimersOfMade)
  madeSince.push(thing)
})
