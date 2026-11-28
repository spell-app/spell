import { CanceledError, Steps } from "spell/util"
import { PerfTracks } from "spell/util/PerfTracks"
import { after } from "spell/util/timing"

import { core } from "./core"

/** An action a person started, as `ActionQueue.enter()` takes it. */
export type QueuedAction = {
  /** The thing it's on:  a repeat is the same `name` on the same thing. */
  thing: unknown
  /** What it's called, as a repeat is told apart:  a method's name, an event's, a handler's text. */
  name: string
  /** As people read it, for the console when it fails. */
  title: string
  /** Do it:  a promise, while it waits. */
  run: () => unknown
  /** May it still run, when its turn comes?  e.g. an action's `enabled when`. */
  canRun?: () => boolean
  /** It has started:  who listens is told. */
  onStart?: (signal: AbortSignal) => void
  /** The newest wins:  `- a new one replaces the last one`, so a repeat cancels the running one and takes its place. */
  replacesLast?: boolean
}

/** A `QueuedAction` that has its place in the queue. */
type Entry = QueuedAction & {
  /** Told when it's canceled;  `aborted` from then on. */
  controller: AbortController
  /** What it runs as, once it's started:  a program's action that waits is steps (`Steps`). */
  steps?: Steps
  /** When it was entered (`performance.now()`):  how long it waited, on its span. */
  enteredAt: number
  /** Ended, or dropped. */
  finished: Promise<void>
  finish: () => void
}

/**
 * ### `ActionQueue`
 * What a person starts runs one at a time:  ONE per running program, `core.RUNTIME.actions` (epic `language`, Q6).
 *
 * ```ts
 * queue.enter(deal)     // runs at once
 * queue.enter(deal)     // the same again, on the same thing:  ignored
 * queue.enter(flip)     // another:  waits for the deal
 * queue.enter(hint)     // takes flip's place:  only the latest waits
 * ```
 *
 * - The queue is where a person's action ENTERS the program:  `core.runAction()`, `core.runPressed()`.
 *   - What the program itself calls never comes here, so a deal can't wait for itself.
 *   - Nor does what only reads:  a waiting getter, a drawing's read, so a click never waits behind a slow load.
 * - An action that doesn't wait starts and ends right there, with nothing to wait for:  no turn goes by.
 * - One that fails is said on the program's console, and the next one runs.
 * - An action compiled as steps (a generator, `core.steps()`) is HELD (epic `solid-2-final` P27, `Steps.held()`):
 *   - what it changes before its first wait shows at once:  "clear the box, close the menu"
 *   - from its first wait on it runs inside the page's Solid `action()`:  what it changes reaches the screen
 *     together, when it ends, so a board never shows half loaded
 *   - but a pause lets the screen catch up (`core.pauseFor()`, J100):  a deal shows card by card
 *   - the program reads its own changes at once all the way
 *   - not while a debugging build steps through it (`core._stepper.isStepping`):  each line's change shows as it's stepped
 *   - one compiled before, which hands back a promise, runs as before:  only the screen isn't held
 * - Canceling (`cancel()`) stops an action at its next wait, which nothing reports:
 *   - steps end at the wait they're in, their `finally` blocks run, and nothing is thrown into them after;
 *     one compiled before hears a `CanceledError` at its next wait
 *   - what it wrote to properties stays;  its `signal` tells who started it, to drop what's theirs
 *   - except a thing kept in a place:  its writes hadn't left, and go back (`spell/parser/core/places`, epic `data` P3)
 *   - the next action waits until it has really ended, so two never overlap:
 *     a wait outside `core` (a fetch) should pass `core.runningAction()?.signal` along, to end sooner
 * - NOTE:  javascript can't say whose wait is whose, so a `core` wait made while an action is being canceled counts
 *   as that action's, even from a `meanwhile`.
 * - Each action is a span on the Performance panel's `Actions` track, in a dev build (`PerfTracks`, epic
 *   `solid-2-final` P39):  from its start to its end, with how long it waited its turn.
 * - Imports only `spell/util` and the core's own `core.ts`:  `runtime.ts` makes one, under the model too.
 */
export class ActionQueue {
  /** The action running now. */
  private running: Entry | undefined

  /** The one waiting its turn:  only the latest is kept. */
  private waiting: Entry | undefined

  /** How many of the program's own steps hold people's actions back -- see `holdFor()`. */
  private holds = 0

  /** Is anything running, so an action would have to wait? */
  get isBusy(): boolean {
    return !!this.running || this.holds > 0
  }

  /** The action running now:  what it's on, its name, its `signal`, told if it's canceled, and when it's `finished`. */
  get current(): { thing: unknown; name: string; signal: AbortSignal; finished: Promise<void> } | undefined {
    const { running } = this
    return (
      running && {
        thing: running.thing,
        name: running.name,
        signal: running.controller.signal,
        finished: running.finished
      }
    )
  }

  /**
   * Run `action`, or give it its turn -- see the class's docs.
   * - NEVER throws:  one that fails is said on the console.
   */
  enter(action: QueuedAction): void {
    const { running } = this
    if (running && !running.controller.signal.aborted && isSame(running, action)) {
      if (!action.replacesLast) return
      running.controller.abort()
    }
    this.waiting?.finish()
    this.waiting = entryFor(action)
    if (!this.isBusy) this.startNext()
  }

  /** SIDE EFFECT:  people's actions wait until `step`, one of the program's own, ends:  an opening deal. */
  holdFor(step: Promise<unknown>): void {
    this.holds++
    void step.finally(() => {
      this.holds--
      if (!this.isBusy) this.startNext()
    })
  }

  /**
   * Cancel what's running and what's waiting;  with `thing`, or its `name` too, only theirs.
   * - True if anything was.
   */
  cancel(thing?: unknown, name?: string): boolean {
    const matches = (entry: Entry) => (thing === undefined || entry.thing === thing) && (!name || entry.name === name)
    let any = false
    if (this.waiting && matches(this.waiting)) {
      this.waiting.controller.abort()
      this.waiting.finish()
      this.waiting = undefined
      any = true
    }
    const { running } = this
    if (running && matches(running) && !running.controller.signal.aborted) {
      running.controller.abort()
      running.steps?.cancel(new CanceledError(`${running.title}:  canceled`))
      any = true
    }
    return any
  }

  /** Is the running action canceled?  Then its next wait stops it:  throws `CanceledError`. */
  throwIfCanceled(): void {
    if (this.running?.controller.signal.aborted) throw new CanceledError(`${this.running.title}:  canceled`)
  }

  /** A pause of `milliseconds`, which canceling the running action ends at once. */
  pause(milliseconds: number): Promise<void> {
    const signal = this.running?.controller.signal
    if (signal?.aborted) return Promise.reject(new CanceledError("pause:  canceled"))
    const timer = after(milliseconds / 1000)
    signal?.addEventListener("abort", timer.cancel, { once: true })
    return timer.then(
      () => signal?.removeEventListener("abort", timer.cancel),
      () => {
        throw new CanceledError("pause:  canceled")
      }
    )
  }

  /**
   * SIDE EFFECT:  the action running now goes on beside the queue, and the next one may run:
   * one waiting on a modal it showed (`show "you won"`), whose button's action would otherwise wait behind it for good
   * (epic `language` T155).
   * - It still ends as it would, its `finished` too;  the queue no longer waits for it.
   */
  letNextRun(): void {
    if (!this.running) return
    this.running = undefined
    if (!this.isBusy) this.startNext()
  }

  /** When action `name` on `thing`, running or waiting its turn, ends or is dropped;  `undefined` if neither. */
  finishing(thing: unknown, name: string): Promise<void> | undefined {
    for (const entry of [this.running, this.waiting]) {
      if (entry && entry.thing === thing && entry.name === name) return entry.finished
    }
    return undefined
  }

  /** The waiting action's turn, if there is one. */
  private startNext(): void {
    const entry = this.waiting
    this.waiting = undefined
    if (entry) this.start(entry)
  }

  /** Run `entry`, then whatever waits after it. */
  private start(entry: Entry): void {
    if (entry.canRun?.() === false) {
      entry.finish()
      return this.startNext()
    }
    this.running = entry
    const waited = Math.round(performance.now() - entry.enteredAt)
    const span = PerfTracks.start("Actions", entry.title)
    const end = () => {
      // one that went on beside the queue (`letNextRun()`) leaves what runs now alone
      if (this.running === entry) this.running = undefined
      span({ waitedMs: waited, ...(entry.controller.signal.aborted && { canceled: true }) })
      entry.finish()
      if (!this.isBusy) this.startNext()
    }
    const fail = (error: unknown) => {
      if (!(error instanceof CanceledError)) {
        core.console.error(`${entry.title} failed`, error)
        span({ waitedMs: waited, failed: String(error) })
      }
      end()
    }
    let result: unknown
    try {
      result = entry.run()
      entry.onStart?.(entry.controller.signal)
    } catch (error) {
      return fail(error)
    }
    if (Steps.isSteps(result) && !result.isDone) {
      entry.steps = result
      if (!(core as { _stepper?: { isStepping: boolean } })._stepper?.isStepping) result = Steps.held(result)
    }
    if (isThenable(result)) result.then(end, fail)
    else end()
  }
}

/** Is `value` something to wait for:  a promise, or steps? */
function isThenable(value: unknown): value is PromiseLike<unknown> {
  return typeof (value as { then?: unknown } | null | undefined)?.then === "function"
}

/** Is `action` the same as `entry`:  the same name, on the same thing? */
function isSame(entry: Entry, action: QueuedAction): boolean {
  return entry.thing === action.thing && entry.name === action.name
}

/** `action`, given its place. */
function entryFor(action: QueuedAction): Entry {
  let finish = () => {}
  const finished = new Promise<void>((resolve) => (finish = resolve))
  return { ...action, controller: new AbortController(), enteredAt: performance.now(), finished, finish }
}
