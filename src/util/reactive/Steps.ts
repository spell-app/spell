import { noteHeldRun, runningGuess, trackersContext } from "./trackers"

/****************
 * ### `Steps`
 * A function that WAITS, run as steps:  a generator, each wait a `yield` (epic `solid-2-final` P27).
 * What compiled spell's actions are, so the screen can show an action's writes together, when it ends.
 *
 * ```js
 * dealTheCards() {
 *   return core.steps(this, function* dealTheCards() {
 *     this.score = 0
 *     yield core.pauseFor(20, "msec")   // a wait:  a promise, or other steps
 *     yield this.turnOverTheNextCard()  // another action's steps:  run right here, as part of these
 *   })
 * }
 * ```
 *
 * - Starts at once, as an `async` function does:  everything before its first wait runs as it's called.
 *   - So "clear the box, close the menu" shows at once (TLDR 5).
 * - Each `yield` waits for what it's given:
 *   - other steps:  run as part of these, so their writes land with these
 *   - a promise (anything with a `then()`):  its answer, or its failure thrown back in
 *   - anything else:  given straight back
 * - A promise to everyone else:  `await steps`, `Promise.all([...])`, `.then()` / `.catch()` / `.finally()`.
 *   - `.then()` and the rest give back STEPS, not a promise:
 *     what they run, a hook after an action, say, runs as part of the action too.
 *   - Unlike a promise's, a callback runs at once when the steps have already ended.
 * - Held:  `held(run)` runs steps inside the page's Solid `action()` (`useSolid()`), from their first wait to their end.
 *   - So every write they make from then on reaches the screen together, as they end:  never a half-loaded board.
 *   - The program still reads its own writes at once:  each value's record is the truth (`extend.ts`).
 *   - Steps they start that go on after them (`without waiting`) are held while they run, then go on as they are.
 *   - Asking the person something (a dialog, a modal):  `showNow()` first, so the screen has what they changed.
 *   - A pause (core's `pauseFor()`) calls `showNow()` too, so a deal that pauses between cards shows each one
 *     (epic `solid-2-final` J100);  a wait for data stays held.
 * - Canceled (`cancel()`):  they end at the wait they're in, their `finally` blocks run, and no error is thrown
 *   into them later.  What waits for them hears a `CanceledError`.
 * - GENERIC:  no Solid of its own (the page's, through the trackers' context), nothing spell-specific.
 *   Core's `core.steps()` makes them;  its `ActionQueue` holds them.
 ****************/
export class Steps<T = unknown> implements PromiseLike<T> {
  /** Their generator:  `undefined` once they've ended. */
  private generator: Generator<unknown, T, unknown> | undefined

  /** Is this a program's own function, or a continuation of other steps (`then()`)?  Only a program's is canceled. */
  private readonly isProgram: boolean

  /** The steps running when these were made:  a held run they're made in holds them too. */
  private madeBy: Steps | undefined

  /** The steps waiting for these to end. */
  private waiters: Steps[] = []

  /** The steps these wait for now, if any. */
  private waitingFor: Steps | undefined

  /** The held run these steps are, if `held()` runs them. */
  private holder: Holder | undefined

  /** Have they ended? */
  private ended = false

  /** How they ended:  their value, or what they threw. */
  private outcome: unknown

  /** Did they end by throwing? */
  private failed = false

  /** Called off:  they end at the wait they're in. */
  private isCanceled = false

  /** A promise of a failure nobody waited for, so the page says so, as an `async` function's would. */
  private unheard: Promise<never> | undefined

  /**
   * Steps running `generator`, started at once:  up to its first wait before this returns.
   * - `isProgram`:  a program's function, which `cancel()` calls off;  `false` for a continuation (`then()`).
   */
  constructor(generator: Generator<unknown, T, unknown>, isProgram = true) {
    this.generator = generator
    this.isProgram = isProgram
    this.madeBy = running
    this.step(undefined, false)
  }

  /** Steps running `run`, a generator function, on `self`:  what `core.steps()` makes. */
  static of<S, T>(self: S, run: (this: S) => Generator<unknown, T, unknown>): Steps<T> {
    return new Steps(run.call(self))
  }

  /** Is `value` steps, of any copy of this module on the page? */
  static isSteps(value: unknown): value is Steps {
    return !!value && (value as Record<symbol, unknown>)[STEPS] === true
  }

  /** Have they ended? */
  get isDone(): boolean {
    return this.ended
  }

  ////////////////
  // ## A promise to everyone else
  ////////////////

  /**
   * As a promise's `then()`:  `onDone` given their value, `onFailed` what they threw.
   * - Gives back STEPS that run the callback as part of these:  see the class's docs.
   */
  then<A = T, B = never>(
    onDone?: ((value: T) => A | PromiseLike<A>) | null,
    onFailed?: ((error: unknown) => B | PromiseLike<B>) | null
  ): Steps<A | B> {
    return new Steps(
      function* (this: Steps<T>): Generator<unknown, A | B, unknown> {
        let value: T
        try {
          value = (yield this) as T
        } catch (error) {
          if (!onFailed) throw error
          const caught = onFailed(error)
          return (isThenable(caught) ? yield caught : caught) as B
        }
        if (!onDone) return value as unknown as A
        const next = onDone(value)
        return (isThenable(next) ? yield next : next) as A
      }.call(this),
      false
    )
  }

  /** As a promise's `catch()`. */
  catch<B = never>(onFailed?: ((error: unknown) => B | PromiseLike<B>) | null): Steps<T | B> {
    return this.then(undefined, onFailed)
  }

  /** As a promise's `finally()`:  `onEnded` runs however they end, and they end as they would. */
  finally(onEnded?: (() => void) | null): Steps<T> {
    return this.then(
      (value) => {
        onEnded?.()
        return value
      },
      (error) => {
        onEnded?.()
        throw error
      }
    )
  }

  ////////////////
  // ## Canceling
  ////////////////

  /**
   * SIDE EFFECT:  call them off:  the program's steps they wait in end at the wait they're in, innermost first,
   * each one's `finally` blocks running.
   * - What waits for them hears a `CanceledError`, `error`;  a continuation (`then()`) still runs its failure callback.
   * - Running now (they canceled themselves):  they end at their next wait.
   * - NEVER throws.
   */
  cancel(error: Error): void {
    if (this.ended) return
    const chain: Steps[] = [this]
    for (let at = this.waitingFor; at && !at.ended; at = at.waitingFor) chain.push(at)
    for (const steps of chain) if (steps.isProgram) steps.isCanceled = true
    this.canceledWith = error
    for (const steps of chain) steps.canceledWith = error
    const innermost = chain.at(-1)
    if (innermost && !innermost.isStepping) {
      if (innermost.isCanceled) innermost.step(undefined, false)
      // a continuation waiting on a promise:  it hears the failure now, rather than when the promise answers
      else if (!innermost.waitingFor) innermost.step(error, true)
    }
  }

  /** What `cancel()` was given, for what waits to hear. */
  private canceledWith: Error | undefined

  ////////////////
  // ## Stepping
  ////////////////

  /** Are they running now? */
  private isStepping = false

  /** Run them from the wait they're in:  given `input`, or `input` thrown in. */
  private step(input: unknown, isThrown: boolean): void {
    const generator = this.generator
    if (!generator || this.isStepping) return
    for (;;) {
      // what they gave back was waited for:  that's how they end
      if (this.isReturning) {
        if (this.isCanceled) return this.end(this.canceledWith, true)
        return this.end(input, isThrown)
      }
      let next: IteratorResult<unknown, T>
      const outer = running
      // oxlint-disable-next-line typescript/no-this-alias -- the module's one slot for the steps running now
      running = this
      this.isStepping = true
      try {
        if (this.isCanceled) next = generator.return(undefined as T)
        else next = isThrown ? generator.throw(input) : generator.next(input)
      } catch (error) {
        return this.end(error, true)
      } finally {
        running = outer
        this.isStepping = false
      }
      if (next.done) {
        if (this.isCanceled) return this.end(this.canceledWith, true)
        // gave back something to wait for, as `async` would:  `return card.play()`
        if (!Steps.isSteps(next.value) && !isThenable(next.value)) return this.end(next.value, false)
        this.isReturning = true
      }
      // canceled while it ran (by itself):  it ends at this wait
      else if (this.isCanceled) continue
      const waited = next.value
      if (Steps.isSteps(waited)) {
        if (!waited.ended) {
          this.waitingFor = waited
          waited.waiters.push(this)
          return
        }
        waited.unheard?.catch(NOTHING)
        input = waited.outcome
        isThrown = waited.failed
      } else if (isThenable(waited)) {
        waited.then(
          (value) => this.wake(waited, value, false),
          (error) => this.wake(waited, error, true)
        )
        this.waitingOn = waited
        return
      } else {
        input = waited
        isThrown = false
      }
    }
  }

  /** Did they give back something to wait for, which they end with once it answers? */
  private isReturning = false

  /** The promise they wait on now, if any:  only its answer wakes them. */
  private waitingOn: PromiseLike<unknown> | undefined

  /** `waited`, the promise they wait on, answered:  go on, in the held run's turn if one holds them. */
  private wake(waited: PromiseLike<unknown>, input: unknown, isThrown: boolean): void {
    if (this.ended || this.waitingOn !== waited) return
    this.waitingOn = undefined
    const holder = this.holderNow()
    if (holder) holder.schedule(() => this.step(input, isThrown))
    else this.step(input, isThrown)
  }

  /** SIDE EFFECT:  the held run these go on in shows the screen now:  see `showNow()`. */
  showNow(): void {
    this.holderNow()?.showNow()
  }

  /** The held run these steps go on in now:  their own, or that of the steps they're part of, while it runs. */
  private holderNow(): Holder | undefined {
    if (this.holder?.isRunning) return this.holder
    const seen = new Set<Steps>([this])
    for (let at = this.waiters[0] ?? this.madeBy; at && !seen.has(at);) {
      seen.add(at)
      if (at.holder?.isRunning) return at.holder
      at = at.waiters[0] ?? at.madeBy
    }
    return undefined
  }

  /** SIDE EFFECT:  they've ended, with `outcome`:  what waits for them goes on, at once. */
  private end(outcome: unknown, failed: boolean): void {
    if (this.ended) return
    this.ended = true
    this.generator = undefined
    this.outcome = outcome
    this.failed = failed
    this.madeBy = undefined
    this.waitingFor = undefined
    const waiters = this.waiters.splice(0)
    for (const waiter of waiters) {
      waiter.waitingFor = undefined
      waiter.step(outcome, failed)
    }
    if (failed && !waiters.length) {
      // nobody waited:  a promise of it, rejected, so the page says so unless someone `then()`s it soon
      this.unheard = Promise.reject(outcome)
    }
    this.holder?.poke()
  }

  ////////////////
  // ## Held
  ////////////////

  /**
   * Run `steps` inside the page's Solid `action()`, from the wait they're in to their end:
   * the screen shows what they write then together, as they end.
   * - Gives back what waits for them:  a promise, settled once the action has ended.
   * - The action starts when their first wait answers, so the screen has what they wrote before it:
   *   a Solid action takes in every write of the moment it starts in.
   * - Asking the person something (`showNow()`) ends it, and the next starts when what they wait for answers:
   *   so an action waiting for good holds nothing open.  `releaseAll()` lets every one go.
   * - Not held, given back as they are:  ended already, or no Solid hands the trackers its `action`.
   */
  static held<T>(steps: Steps<T>): PromiseLike<T> {
    const action = trackersContext.solid?.action
    if (!action || steps.ended || steps.holder) return steps
    const holder = (steps.holder = new Holder(steps))
    HOLDERS.add(holder)
    // a Solid action only while turns are due:  one from the first answer, another after each time the person must
    // see the screen (`showNow()`), so an action waiting for good (a dialog nobody answers) holds nothing open
    const hold = (): Promise<void> =>
      holder.nextWork().then(() => {
        if (steps.ended || holder.isReleased) return holder.stop()
        return action(() => holder.run())().then(hold)
      })
    return hold()
      .catch(() => holder.stop())
      .finally(() => HOLDERS.delete(holder))
      .then(() => steps)
  }

  /**
   * SIDE EFFECT:  every held run on the page lets go:  its Solid `action()` ends, and its steps go on unheld.
   * - For a program that's stopped or started afresh (core's `resetRuntime()`):  a held action that never ends
   *   (a pause that never ends, a dialog nobody answers) would otherwise keep what it took in held for good.
   */
  static releaseAll(): void {
    for (const holder of HOLDERS) holder.release()
  }
}

/** Every held run on the page, while it runs:  `Steps.releaseAll()`. */
const HOLDERS = new Set<Holder>()

/**
 * SIDE EFFECT:  the screen shows what the held action running now changed so far, before the person is asked
 * something:  a dialog, a prompt, a choice, a modal it shows (core's `alert()`, `showDrawn()` ...).
 * - Its held run ends its Solid `action()` at this wait, so the screen has its changes, and starts another for what's
 *   left:  otherwise the dialog itself, drawn by trackers, would be held until the action ends, which waits for it.
 * - Nothing outside a held action.
 */
export function showNow(): void {
  running?.showNow()
}

/** Marks `Steps`, across copies of this module:  see `Steps.isSteps()`. */
const STEPS = Symbol.for("spell:steps")
;(Steps.prototype as unknown as Record<symbol, boolean>)[STEPS] = true

/** The steps running now, if any. */
let running: Steps | undefined

/** A held run's turn has ended, and Solid's flush of it too:  see `Holder.run()`. */
function endTurn(): void {
  trackersContext.heldTurns--
}

/** Does nothing:  marks an unheard failure heard. */
const NOTHING = () => {}

/** Is `value` something to wait for:  anything with a `then()`? */
function isThenable(value: unknown): value is PromiseLike<unknown> {
  return typeof (value as { then?: unknown } | null | undefined)?.then === "function"
}

/**
 * ### `Holder`
 * ONE held run (`Steps.held()`):  the generator the page's Solid `action()` runs, whose every turn is inside the action.
 * - Steps it holds don't go on when their wait answers:  they ask for a turn (`schedule()`), and go on in it.
 ****************/
class Holder {
  /** Still running:  steps it holds go on in its turns. */
  isRunning = true

  /** What goes on in its next turn. */
  private readonly ready: Array<() => void> = []

  /** Wakes it for its next turn, while it waits for one. */
  private wake: (() => void) | undefined

  /** Wakes it to start a Solid `action()`, while none is open:  see `nextWork()`. */
  private workArrived: (() => void) | undefined

  /** Let go (`release()`):  it holds nothing more. */
  isReleased = false

  constructor(private readonly root: Steps) {}

  /** SIDE EFFECT:  `job` goes on in the next turn. */
  schedule(job: () => void): void {
    this.ready.push(job)
    this.poke()
  }

  /** SIDE EFFECT:  take a turn soon:  something changed, perhaps the root ended. */
  poke(): void {
    const wake = this.wake ?? this.workArrived
    this.wake = this.workArrived = undefined
    wake?.()
  }

  /** When there's a turn to take, or the root has ended, or it's let go:  a Solid `action()` is worth starting. */
  nextWork(): Promise<void> {
    if (this.ready.length || this.root.isDone || this.isReleased) return Promise.resolve()
    return new Promise<void>((resolve) => (this.workArrived = resolve))
  }

  /** SIDE EFFECT:  let go:  its Solid `action()` ends after the turn it's in, and what it holds goes on by itself. */
  release(): void {
    this.isReleased = true
    this.poke()
  }

  /** Ending its Solid `action()` after this turn, the screen to catch up, then holding again:  see `showNow()`. */
  private isShowing = false

  /** SIDE EFFECT:  end this Solid `action()` after this turn, so the screen shows what's changed, then hold again. */
  showNow(): void {
    this.isShowing = true
  }

  /** SIDE EFFECT:  stop holding:  what waits for a turn goes on now, by itself. */
  stop(): void {
    this.isRunning = false
    while (this.ready.length) this.ready.shift()!()
  }

  /**
   * What the page's Solid `action()` runs:  a turn each time something it holds can go on, until the root ends,
   * or the person must see the screen (`showNow()`).
   */
  *run(): Generator<unknown, void, unknown> {
    noteHeldRun(true)
    this.isShowing = false
    // the screen knows an action runs:  a guess, back by itself as the action ends (`actionRunning()`)
    runningGuess()?.[1](true)
    try {
      while (!this.root.isDone && !this.isShowing && !this.isReleased) {
        if (!this.ready.length) yield new Promise<void>((resolve) => (this.wake = resolve))
        trackersContext.heldTurns++
        try {
          while (this.ready.length) this.ready.shift()!()
        } finally {
          // still the action's turn as Solid flushes it, right after this yields:  its readers work out the new board
          // there, held from the screen
          queueMicrotask(endTurn)
        }
      }
    } finally {
      noteHeldRun(false)
    }
  }
}
