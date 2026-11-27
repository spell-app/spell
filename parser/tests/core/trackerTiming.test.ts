import { parseHTML } from "linkedom"
import { action, createEffect, createRenderEffect, createRoot, flush, createSignal, getObserver } from "solid-js"
import { render } from "@solidjs/web"
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vite-plus/test"

import { useSolid, observe, sourcesReadBy } from "spell/util"
import { core, Thing, h } from "spell/parser/core"
import { registerTestComponentPack, runSpellFiles } from "spell/parser/spell/test"
import type { Drawing } from "spell/parser/core/drawing"
import { InOrder } from "spell/test-helpers/InOrder"

/**
 * TIMING:  what a program sees, and what the screen shows, step by step, in a set order (epic `solid-2-final` P25,
 * TLDR 84).
 * - Written BEFORE trackers moved onto Solid signals, green on the bridged trackers, and green after:
 *   they pin what programs see, whichever engine is under it.
 * - Solid's CLIENT build, drawing into a fake page (linkedom).
 * - The loop checks are option B's ten (the epic's `research/engine-b.md`), each a drawing that writes what it read.
 * - Clicks and answers in a set order:  `InOrder`, the answers a fake web server's, held until a step gives them.
 */

////////////////
// ## Things under test
////////////////

/** A counter, as compiled spell declares one:  `declareProp()` + accessor pairs. */
class Counter extends Thing {
  static {
    this.declareProp("count", { type: "number", default: 0 })
    this.declareProp("other", { type: "number", default: 0 })
    this.declareProp("lines", { type: "text" })
  }
  get count(): number {
    return this.getProp("count")
  }
  set count(value: number) {
    this.setProp("count", value)
  }
  get other(): number {
    return this.getProp("other")
  }
  set other(value: number) {
    this.setProp("other", value)
  }
  get lines(): string[] {
    return this.getProp("lines") ?? []
  }
  set lines(value: string[]) {
    this.setProp("lines", value)
  }
  /** Memoized:  is the count even?  Changes only every other count. */
  get isEven(): boolean {
    return this.derive("isEven", function (this: Counter) {
      return this.count % 2 === 0
    })
  }
}

////////////////
// ## The page
////////////////

let page: ReturnType<typeof parseHTML>

beforeAll(() => {
  registerTestComponentPack()
  page = parseHTML("<!doctype html><html><head></head><body></body></html>")
  for (const name of ["window", "document", "Node", "Element", "HTMLElement", "Event", "CustomEvent"]) {
    vi.stubGlobal(name, page[name as keyof typeof page])
  }
  useSolid({ createSignal, getObserver, flush })
})

afterAll(() => void vi.unstubAllGlobals())

/** What each test disposes of. */
const cleanups: Array<() => void> = []
afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()))

/** Draw `drawing()` into a new element on the page:  the element. */
function drawn(drawing: () => unknown): HTMLElement {
  const element = page.document.createElement("div")
  page.document.body.appendChild(element)
  const dispose = render(drawing as never, element)
  cleanups.push(() => {
    dispose()
    element.remove()
  })
  core.flush()
  return element
}

/** Run `fn` in a root disposed after the test. */
function inRoot(fn: () => void) {
  createRoot((dispose) => {
    cleanups.push(dispose)
    fn()
  })
}

/** Waits for promises, timers and the page's staged writes. */
async function settled(): Promise<void> {
  for (let turns = 0; turns < 10; turns++) {
    await new Promise((resolve) => setTimeout(resolve, 10))
    core.flush()
  }
}

/** Most runs a loop check allows before it stops writing:  past it, the drawing looped. */
const MOST_RUNS = 50

////////////////
// ## What programs see
////////////////

describe("what programs see", () => {
  test("a read right after a write sees it:  in plain code, and inside a drawing", () => {
    const counter = new Counter()
    counter.count = 5
    expect(counter.count).toBe(5)
    let seenInDrawing: number | undefined
    drawn(() =>
      h("p", {}, () => {
        const other = new Counter()
        other.count = counter.count + 1
        seenInDrawing = other.count
        return `${counter.count}`
      })
    )
    expect(seenInDrawing).toBe(6)
  })

  test("the screen catches up after `core.flush()`, never in the middle of a program's writes", () => {
    const counter = new Counter({ count: 1 })
    const element = drawn(() => h("p", {}, () => `count ${counter.count}`))
    expect(element.textContent).toBe("count 1")
    counter.count = 2
    counter.count = 3
    expect(element.textContent).toBe("count 1")
    core.flush()
    expect(element.textContent).toBe("count 3")
  })

  test("a derived value's equality cutoff:  a drawing of it runs again only when its VALUE changes", () => {
    const counter = new Counter({ count: 0 })
    let runs = 0
    const element = drawn(() => h("p", {}, () => (runs++, counter.isEven ? "even" : "odd")))
    expect([element.textContent, runs]).toEqual(["even", 1])
    counter.count = 2 // still even
    core.flush()
    expect([element.textContent, runs]).toEqual(["even", 1])
    counter.count = 3
    core.flush()
    expect([element.textContent, runs]).toEqual(["odd", 2])
  })

  test("`observe()` re-runs at once, once per real change, never for its own writes", () => {
    const counter = new Counter({ count: 1 })
    const seen: number[] = []
    const stop = observe(() => {
      seen.push(counter.count)
      counter.other = counter.count * 2
      // oxlint-disable-next-line no-self-assign -- an equal write, as a program can make one, is what's tested
      counter.count = counter.count // an equal write:  nothing
    })
    cleanups.push(stop)
    counter.count = 2
    counter.count = 2
    counter.count = 3
    expect(seen).toEqual([1, 2, 3])
    expect(counter.other).toBe(6)
  })

  test('"worked out from":  `sourcesReadBy()` lists what a read read, through a derived value', () => {
    const counter = new Counter({ count: 1 })
    const sources = sourcesReadBy(() => counter.isEven)
    // the derived value, and the count it read
    expect(sources.size).toBe(2)
  })

  test("a write in an effect's apply:  the drawings reading it catch up", () => {
    const counter = new Counter({ count: 1 })
    const element = drawn(() => h("p", {}, () => `other ${counter.other}`))
    inRoot(() =>
      createEffect(
        () => counter.count,
        (count) => {
          counter.other = count * 10
        }
      )
    )
    core.flush()
    expect(element.textContent).toBe("other 10")
    counter.count = 2
    core.flush()
    expect(element.textContent).toBe("other 20")
  })

  test("writes inside a Solid action, before and after a `yield`:  the program reads each at once", async () => {
    const counter = new Counter({ count: 0, other: 0 })
    const element = drawn(() => h("p", {}, () => `${counter.count}${counter.other}`))
    const reads: number[] = []
    const deal = action(function* () {
      counter.count = 1
      reads.push(counter.count)
      yield new Promise((resolve) => setTimeout(resolve, 1))
      counter.other = 1
      reads.push(counter.other)
    })
    await deal()
    await settled()
    expect(reads).toEqual([1, 1])
    expect(element.textContent).toBe("11")
  })
})

////////////////
// ## A drawing that writes what it read:  option B's loop checks
////////////////

describe("a drawing that writes what it read (engine-b.md's loop checks)", () => {
  test("1:  reads the count, writes count + 1, reads it again:  its code runs ONCE;  1b an outside write runs it once more", () => {
    const counter = new Counter({ count: 0 })
    let runs = 0
    const element = drawn(() =>
      h("p", {}, () => {
        if (++runs > MOST_RUNS) return "looped"
        counter.count = counter.count + 1
        return `count ${counter.count}`
      })
    )
    expect([runs, counter.count, element.textContent]).toEqual([1, 1, "count 1"])
    counter.count = 10
    core.flush()
    expect([runs, counter.count, element.textContent]).toEqual([2, 11, "count 11"])
  })

  test("2:  writes the value it found:  runs once", () => {
    const counter = new Counter({ count: 3 })
    let runs = 0
    drawn(() =>
      h("p", {}, () => {
        runs++
        // oxlint-disable-next-line no-self-assign -- an equal write, as a program can make one, is what's tested
        counter.count = counter.count
        return `${counter.count}`
      })
    )
    expect(runs).toBe(1)
  })

  test("3:  reads a, reads b, writes a + 1:  runs once", () => {
    const counter = new Counter({ count: 0, other: 0 })
    let runs = 0
    drawn(() =>
      h("p", {}, () => {
        if (++runs > MOST_RUNS) return "looped"
        const shown = `${counter.count} ${counter.other}`
        counter.count = counter.count + 1
        return shown
      })
    )
    expect(runs).toBe(1)
  })

  test("4:  reads a derived value, writes its source:  runs once", async () => {
    const counter = new Counter({ count: 0 })
    let runs = 0
    drawn(() =>
      h("p", {}, () => {
        if (++runs > MOST_RUNS) return "looped"
        const shown = counter.isEven ? "even" : "odd"
        counter.count = counter.count + 1
        return shown
      })
    )
    await settled()
    expect(runs).toBe(1)
  })

  test("5:  beside another reader of the count:  that one shows the write, the writer runs once", () => {
    const counter = new Counter({ count: 0 })
    let runs = 0
    const other = drawn(() => h("p", {}, () => `count ${counter.count}`))
    drawn(() =>
      h("p", {}, () => {
        if (++runs > MOST_RUNS) return "looped"
        counter.count = counter.count + 1
        return `${counter.count}`
      })
    )
    core.flush()
    expect([runs, other.textContent]).toEqual([1, "count 1"])
  })

  test("6:  set x, then read x, inside a drawing:  the new value", () => {
    const counter = new Counter({ count: 0 })
    let seen: number | undefined
    drawn(() =>
      h("p", {}, () => {
        counter.other = 7
        seen = counter.other
        return `${counter.count}`
      })
    )
    expect(seen).toBe(7)
  })

  test("7:  appends a line each run (a new list every time):  runs once, one line", () => {
    const counter = new Counter()
    let runs = 0
    drawn(() =>
      h("p", {}, () => {
        if (++runs > MOST_RUNS) return "looped"
        counter.lines = [...counter.lines, "a line"]
        return `${counter.lines.length}`
      })
    )
    expect([runs, counter.lines.length]).toEqual([1, 1])
  })

  test("8, 9, 9b:  writes count + 1 with no read after;  an outside write runs it once more", () => {
    const counter = new Counter({ count: 0 })
    let runs = 0
    drawn(() =>
      h("p", {}, () => {
        if (++runs > MOST_RUNS) return "looped"
        counter.count = counter.count + 1
        return "drawn"
      })
    )
    expect(runs).toBe(1)
    counter.count = 10
    core.flush()
    expect(runs).toBe(2)
  })

  test("a thing's own drawing (`drawThing()`) that writes what it read:  runs once", () => {
    let runs = 0
    class Board extends Counter {
      draw(): Drawing {
        if (++runs > MOST_RUNS) return "looped" as unknown as Drawing
        this.count = this.count + 1
        return h("p", {}, `board ${this.count}`) as unknown as Drawing
      }
    }
    const board = new Board()
    const element = drawn(() => core.drawThing(board))
    expect([runs, element.textContent]).toEqual([1, "board 1"])
  })

  // NOTE: the one check that CHANGED with P25's guard:  the bridged trackers looped here
  test("10:  two drawings feeding each other (A reads x, writes y;  B reads y, writes x + 1):  stopped, with a warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    cleanups.push(() => warn.mockRestore())
    const counter = new Counter({ count: 0, other: 0 })
    let runs = 0
    inRoot(() => {
      createRenderEffect(
        () => {
          if (++runs > MOST_RUNS) return
          counter.other = counter.count
        },
        () => {}
      )
      createRenderEffect(
        () => {
          if (++runs > MOST_RUNS) return
          counter.count = counter.other + 1
        },
        () => {}
      )
    })
    core.flush()
    expect(runs).toBeLessThanOrEqual(6) // 5 on 2.0.4:  each writer runs twice, the second write skipped
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('A drawing changes its "'))
  })
})

////////////////
// ## Clicks and answers in a set order
////////////////

/** Cards and suits a fake server holds, and a table that counts the clicks on it:  Spell, as a person writes it. */
const TABLE = `test server is a web server at "https://cards.test"
	it is read only
	cards live at "/cards"
	a card's id is its "name"
	suits live at "/suits"
	a suit's id is its "name"

a "card" is a thing
	it lives in test server
	its "name" is text

a "suit" is a thing
	it lives in test server
	its "name" is text

a "table" is a view
	its "count" is a number
	to count up: set its count to its count + 1
	to draw it
		<button onClick={count up}>Clicked {its count} times</button>
		<for card in every card><text>{its name}</text></for>
		<text>:</text>
		<for suit in every suit><text>{its name}</text></for>

set table to a new table
`

/** The URLs the table's two loads ask for. */
const CARDS = "https://cards.test/cards"
const SUITS = "https://cards.test/suits"

describe("clicks and answers in a set order", () => {
  test("draw;  click before either load answers;  answer the cards;  click before the suits answer;  answer them", async () => {
    const steps = new InOrder(settled)
    const asked: string[] = []
    vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
      const url = `${input instanceof Request ? input.url : input}`
      asked.push(url)
      return steps.waitFor(url)
    })
    cleanups.push(() => vi.unstubAllGlobals())
    core.resetRuntime()
    const { table } = runSpellFiles([{ path: "/T.spell", contents: TABLE }], { registered: true })("table")
    let element!: HTMLElement
    const text = () => element.textContent?.replace(/\s+/g, " ").trim()
    const click = () => (element.querySelector("ui-button") as HTMLElement).click()
    await steps.play([
      {
        step: "draw the table",
        do: async () => {
          element = drawn(() => core.drawThing(table))
          // the first read goes out when the page is idle:  a busy machine takes longer
          await vi.waitFor(() => expect(asked).toHaveLength(2))
        },
        check: () => {
          expect(asked.toSorted()).toEqual([CARDS, SUITS])
          expect(text()).toBe("Clicked 0 times:")
        }
      },
      { step: "click before either load answers", do: click, check: () => expect(text()).toBe("Clicked 1 times:") },
      {
        step: "answer the cards",
        do: () => steps.answer(CARDS, Response.json([{ name: "ace" }, { name: "king" }])),
        check: () => expect(text()).toBe("Clicked 1 timesaceking:")
      },
      {
        step: "click before the suits answer",
        do: click,
        check: () => expect(text()).toBe("Clicked 2 timesaceking:")
      },
      {
        step: "answer the suits",
        do: () => steps.answer(SUITS, Response.json([{ name: "hearts" }])),
        check: () => {
          expect(text()).toBe("Clicked 2 timesaceking:hearts")
          expect(asked).toHaveLength(2)
        }
      }
    ])
  })
})
