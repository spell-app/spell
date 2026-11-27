/**
 * Play a test's steps in a SET ORDER -- clicks, writes, and the answers to what a program waits for --
 * and check the screen after each one (epic `solid-2-final` P25, TLDR 84).
 * - "Click Deal;  answer the load;  click a card before the second answer":
 *   each step is one thing a person (or a server) does, then the page settles, then its check runs.
 * - An ANSWER is a promise the program waits on (a fetch, a load), made the first time it's asked for
 *   (`waitFor()`) and resolved only when a step says so (`answer()`):  so the order is the test's, never the clock's.
 * - Plain promises and the caller's `settle()`:  no Solid, no DOM, so a node test and a browser test share it.
 */
export class InOrder {
  /** Each answer asked for so far, by name. */
  private readonly answers = new Map<string, Answer>()

  /**
   * - `settle()` waits for the page to catch up after a step:
   *   e.g. a few timer turns with `core.flush()` between them.
   */
  constructor(private readonly settle: () => Promise<void>) {}

  /**
   * The promise a program waits on for answer `name`, e.g. a fetch's:  made the first time, the same one after.
   * - It resolves only when a step calls `answer(name, value)`.
   */
  waitFor<T>(name: string): Promise<T> {
    return this.answerNamed(name).promise as Promise<T>
  }

  /**
   * Answer `name` with `value`:  what was waiting on it carries on.
   * - Answering before anyone asked is fine:  the next `waitFor(name)` gets it at once.
   * - throws if `name` was answered already:  a step given twice is a mistake in the test
   */
  answer(name: string, value?: unknown): void {
    const answer = this.answerNamed(name)
    if (answer.isAnswered) throw new Error(`InOrder.answer():  "${name}" was answered already`)
    answer.isAnswered = true
    answer.resolve(value)
  }

  /** Has anything asked for answer `name` yet? */
  isAsked(name: string): boolean {
    return this.answers.has(name)
  }

  /**
   * Run each step in order:  its `do`, then `settle()`, then its `check`.
   * - A failing step's error names it:  `step 3, "click a card":  expected ...`.
   */
  async play(steps: InOrderStep[]): Promise<void> {
    for (const [index, step] of steps.entries()) {
      try {
        await step.do?.()
        await this.settle()
        step.check?.()
      } catch (error) {
        if (error instanceof Error) error.message = `step ${index + 1}, "${step.step}":  ${error.message}`
        throw error
      }
    }
  }

  /** Answer `name`, made if need be. */
  private answerNamed(name: string): Answer {
    let answer = this.answers.get(name)
    if (!answer) {
      let resolve!: (value: unknown) => void
      const promise = new Promise<unknown>((resolved) => (resolve = resolved))
      this.answers.set(name, (answer = { promise, resolve, isAnswered: false }))
    }
    return answer
  }
}

/** One step `InOrder.play()` runs. */
export type InOrderStep = {
  /** What it is, as a person would say it:  "click Deal". */
  step: string
  /** What happens:  a click, a write, an `answer()`.  May be async. */
  do?: () => unknown
  /** What the screen (or the program) shows once the page has settled. */
  check?: () => void
}

/** An answer a program waits on. */
type Answer = {
  /** What the program awaits. */
  promise: Promise<unknown>
  /** Resolves it. */
  resolve: (value: unknown) => void
  /** Was it answered? */
  isAnswered: boolean
}
