import { describe, expect, test } from "vite-plus/test"

import { CanceledError, Steps } from "spell/util"

/**
 * `Steps`:  a function that waits, run as a generator, each wait a `yield` (epic `solid-2-final` P27).
 * - No Solid here:  how steps run, wait, end and are called off.
 *   Held inside Solid's `action()`, the screen's side:  core's `trackerTiming.test.ts`.
 */

/** A wait of a turn. */
const turn = () => new Promise((resolve) => setTimeout(resolve, 0))

describe("Steps", () => {
  test("they start at once, up to their first wait, as an `async` function does", () => {
    const ran: string[] = []
    const steps = Steps.of(undefined, function* () {
      ran.push("before")
      yield turn()
      ran.push("after")
    })
    expect(ran).toEqual(["before"])
    expect(steps.isDone).toBe(false)
  })

  test("each `yield` waits:  a promise's answer, other steps run as part of these, anything else given back", async () => {
    const inner = () =>
      Steps.of(undefined, function* () {
        yield turn()
        return 2
      })
    const steps = Steps.of(undefined, function* () {
      const one = (yield Promise.resolve(1)) as number
      const two = (yield inner()) as number
      const three = (yield 3) as number
      return one + two + three
    })
    expect(await steps).toBe(6)
  })

  test("a promise's failure is thrown back in, where it can be caught", async () => {
    const steps = Steps.of(undefined, function* () {
      try {
        yield Promise.reject(new Error("no"))
      } catch (error) {
        return `caught ${(error as Error).message}`
      }
    })
    expect(await steps).toBe("caught no")
  })

  test("what they give back that waits is waited for, as `async` would:  `return card.play()`", async () => {
    const play = () =>
      Steps.of(undefined, function* () {
        yield turn()
        return "played"
      })
    // what each gives back is its wait:  no `yield` of its own
    // oxlint-disable-next-line require-yield -- see above
    const played = Steps.of(undefined, function* () {
      return play()
    })
    // oxlint-disable-next-line require-yield -- see above
    const answered = Steps.of(undefined, function* () {
      return Promise.resolve("answered")
    })
    expect([await played, await answered]).toEqual(["played", "answered"])
  })

  test("a promise to everyone else:  `await`, `Promise.all()`, and `then()` / `finally()` give back steps", async () => {
    const steps = Steps.of(undefined, function* () {
      yield turn()
      return 5
    })
    const ended: string[] = []
    const after = steps.then((value) => value * 2).finally(() => ended.push("ended"))
    expect(Steps.isSteps(after)).toBe(true)
    expect(await Promise.all([steps, after])).toEqual([5, 10])
    expect(ended).toEqual(["ended"])
  })

  test("a callback on steps that ended already runs at once", () => {
    // oxlint-disable-next-line require-yield -- steps that end at once
    const steps = Steps.of(undefined, function* () {
      return 1
    })
    let seen: number | undefined
    void steps.then((value) => (seen = value))
    expect(seen).toBe(1)
  })

  test("`this` is the one they're run on", async () => {
    const thing = { name: "ace" }
    expect(
      await Steps.of(thing, function* (this: typeof thing) {
        yield turn()
        return this.name
      })
    ).toBe("ace")
  })

  test("canceled:  they end at the wait they're in, innermost first, each `finally` runs, nothing is thrown in later", async () => {
    const ran: string[] = []
    const inner = () =>
      Steps.of(undefined, function* () {
        try {
          yield new Promise(() => {})
          ran.push("inner went on")
        } catch {
          ran.push("inner caught")
        } finally {
          ran.push("inner finally")
        }
      })
    const outer = Steps.of(undefined, function* () {
      try {
        yield inner()
        ran.push("outer went on")
      } finally {
        ran.push("outer finally")
      }
    })
    outer.cancel(new CanceledError("canceled"))
    expect(ran).toEqual(["inner finally", "outer finally"])
    await expect(outer).rejects.toBeInstanceOf(CanceledError)
  })

  test("canceled while they run:  they end at their next wait", async () => {
    const ran: string[] = []
    const self: Steps = Steps.of(undefined, function* () {
      try {
        yield Promise.resolve()
        self.cancel(new CanceledError("canceled"))
        ran.push("still runs to its wait")
        yield turn()
        ran.push("never")
      } finally {
        ran.push("finally")
      }
    })
    await expect(self).rejects.toBeInstanceOf(CanceledError)
    expect(ran).toEqual(["still runs to its wait", "finally"])
  })

  test("a continuation still hears the cancel:  its failure callback runs", async () => {
    const steps = Steps.of(undefined, function* () {
      yield new Promise(() => {})
    })
    const heard: string[] = []
    const after = steps.then(undefined, (error) => {
      heard.push((error as Error).name)
      return "handled"
    })
    after.cancel(new CanceledError("canceled"))
    expect(await after).toBe("handled")
    expect(heard).toEqual(["CanceledError"])
  })
})
