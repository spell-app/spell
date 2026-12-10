import { parseHTML } from "linkedom"
import {
  action,
  createEffect,
  createMemo,
  createOptimistic,
  createRenderEffect,
  createRoot,
  flush,
  createSignal,
  getObserver
} from "solid-js"
import { render } from "@solidjs/web"
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vite-plus/test"

import { useSolid, observe, showNow, sourcesReadBy } from "spell/util"
import { core, List, Thing, h } from "spell/parser/core"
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
  stubPage()
  useSolid({ createSignal, getObserver, flush, action, createOptimistic })
})

/** The fake page's globals, for what draws:  again after a test drops every stub (`vi.unstubAllGlobals()`). */
function stubPage(): void {
  for (const name of ["window", "document", "Node", "Element", "HTMLElement", "Event", "CustomEvent"]) {
    vi.stubGlobal(name, page[name as keyof typeof page])
  }
}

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

  // A bare memo, unguarded, as the editor's Inspector read a worked-out property:  the Deck's froze it (epic `editor` I393)
  test("a bare memo reading a worked-out property that fills a NEW list (`the shorthand of each card`):  runs once, every item in it", () => {
    class Hand extends List<Counter> {
      get shorthand(): string {
        return "hand: " + String(core.mapToList(this, (card) => (card as Counter).count))
      }
    }
    const hand = new Hand()
    hand.add(new Counter({ count: 1 }), new Counter({ count: 2 }), new Counter({ count: 3 }))
    let runs = 0
    let shown: string | undefined
    inRoot(() => {
      const read = createMemo(() => {
        if (++runs > MOST_RUNS) return "looped"
        return hand.shorthand
      })
      createRenderEffect(read, (value) => {
        shown = value
      })
    })
    core.flush()
    expect([runs, shown]).toEqual([1, "hand: 1, 2, 3"])
    hand.add(new Counter({ count: 4 }))
    core.flush()
    expect([runs, shown]).toEqual([2, "hand: 1, 2, 3, 4"])
  })

  test("a bare memo filling a NEW list every way spell adds and removes:  runs once, every item in it", () => {
    const counter = new Counter({ count: 1 })
    let runs = 0
    let shown: string | undefined
    inRoot(() => {
      const read = createMemo(() => {
        if (++runs > MOST_RUNS) return "looped"
        const made = core.newScratch(List) as List<number>
        core.append(made, counter.count)
        core.append(made, 3)
        core.addBefore(made, 3, 2)
        core.addAfter(made, 3, 4)
        core.prepend(made, 0)
        core.addAtPosition(made, 1, 9, 9)
        core.remove(made, 9)
        core.append(made, 5, 6)
        core.removeRangeBetween(made, 5)
        return String(made)
      })
      createRenderEffect(read, (value) => {
        shown = value
      })
    })
    core.flush()
    expect([runs, shown]).toEqual([1, "0, 1, 2, 3, 4"])
  })

  // `set places to a new list of text`, then `if places does not include spot / add spot to places`, in a worked-out
  // property:  each run's list is new, so the backstop (a second write to one list) never stopped it
  test("a bare memo filling a NEW list it checks as it goes (`if places does not include spot`):  runs once", () => {
    const counter = new Counter({ count: 1 })
    let runs = 0
    let shown: string | undefined
    inRoot(() => {
      const read = createMemo(() => {
        if (++runs > MOST_RUNS) return "looped"
        const places = core.newScratch(List) as List<number>
        for (const spot of [counter.count, 2, counter.count, 3]) {
          if (!core.includes(places, spot)) core.append(places, spot)
        }
        return String(places)
      })
      createRenderEffect(read, (value) => {
        shown = value
      })
    })
    core.flush()
    expect([runs, shown]).toEqual([1, "1, 2, 3"])
    counter.count = 2
    core.flush()
    expect([runs, shown]).toEqual([2, "2, 3"])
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

a "card" is a thing
	it is loaded from "/cards"
	its "name" is text
	its id is its "name"

a "suit" is a thing
	it is loaded from "/suits"
	its "name" is text
	its id is its "name"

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

////////////////
// ## A person's action that waits:  held (epic `solid-2-final` P27)
////////////////

/**
 * A board a three-step deal fills, a pause between each step:  Spell, as a person writes it.
 * - Its `load`, added by `withLoad()`, fills it the same way, waiting for data between each step instead.
 */
const BOARD = `a "board" is a view
	its "first" is a number
	its "second" is a number
	its "third" is a number
	its "later" is a number
	to deal
		set its first to 1
		pause for 20 msec
		set its second to 1
		pause for 20 msec
		set its third to 1
	to deal slowly
		set its first to 1
		pause for 20 msec
		set its second to 1
		pause for 2 seconds
		set its third to 1
	to count later
		set its later to its later + 1
	to draw it
		<text>{its first}{its second}{its third}</text>

set board to a new board
`

/** The board's program, run, and what its screen showed, each time it changed. */
function boardOnScreen(theme?: () => string) {
  core.resetRuntime()
  const { board } = runSpellFiles([{ path: "/Board.spell", contents: BOARD }], { registered: true })("board") as {
    board: Thing & Record<string, unknown>
  }
  const screen: string[] = []
  const reads: unknown[] = []
  inRoot(() =>
    createRenderEffect(
      () => `${theme ? `${theme()} ` : ""}${board.first}${board.second}${board.third}`,
      (shown: string) => {
        screen.push(shown)
      }
    )
  )
  core.flush()
  return { board, screen, reads }
}

/**
 * SIDE EFFECT:  gives `board` an action `load`, three steps with a wait for data between each (as a place's or a
 * fetch's answer would come, `ms` later):  steps, as compiled spell's `yield core.savedThings(...)` is.
 */
function withLoad(board: Thing & Record<string, unknown>, ms = 20): void {
  const dataIn = () => new Promise<void>((resolve) => setTimeout(resolve, ms))
  Object.assign(board, {
    load(this: Thing & Record<string, number>): PromiseLike<void> {
      return core.steps(this, function* (this: Thing & Record<string, number>) {
        this.first = 1
        yield dataIn()
        this.second = 1
        yield dataIn()
        this.third = 1
      })
    }
  })
}

/** A microtask, then the page's staged writes:  what the screen shows next. */
async function nextShown(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  core.flush()
}

describe("a person's action that waits:  held, its changes on screen together", () => {
  beforeAll(stubPage)

  test("a three-step load that waits for data:  the board before, the change before its first wait, then all of it;  nothing between", async () => {
    const { board, screen } = boardOnScreen()
    withLoad(board)
    const element = drawn(() => core.drawThing(board))
    expect(core.runAction(board, "load", "click")).toBe(true)
    // the program reads its own writes at once, all the way
    expect(board.first).toBe(1)
    await nextShown()
    expect(screen).toEqual(["000", "100"])
    await new Promise((resolve) => setTimeout(resolve, 30))
    core.flush()
    // its second step is written, and read, but held from the screen
    expect(board.second).toBe(1)
    expect(screen).toEqual(["000", "100"])
    expect(element.textContent).toBe("100")
    await settled()
    expect(screen).toEqual(["000", "100", "111"])
    expect(element.textContent).toBe("111")
  })

  test("a three-step deal that pauses:  each pause shows what was changed before it, so it deals card by card (J100)", async () => {
    const { board, screen } = boardOnScreen()
    const element = drawn(() => core.drawThing(board))
    expect(core.runAction(board, "deal", "click")).toBe(true)
    await nextShown()
    expect(screen).toEqual(["000", "100"])
    await new Promise((resolve) => setTimeout(resolve, 30))
    core.flush()
    // in its second pause:  its second step is on screen
    expect(screen).toEqual(["000", "100", "110"])
    expect(element.textContent).toBe("110")
    await settled()
    expect(screen).toEqual(["000", "100", "110", "111"])
    expect(element.textContent).toBe("111")
  })

  test("a change before the first wait shows at once:  clear the box, close the menu", async () => {
    const { board, screen } = boardOnScreen()
    core.runAction(board, "dealSlowly", "click")
    await nextShown()
    expect(screen).toEqual(["000", "100"])
    core.cancelActions(board)
    await settled()
  })

  test("cancel is exact:  it ends at the wait it's in, nothing after it runs, nothing reports it, the next action runs", async () => {
    const { board, screen } = boardOnScreen()
    const failures = vi.spyOn(core.console, "error")
    core.runAction(board, "dealSlowly", "click")
    await new Promise((resolve) => setTimeout(resolve, 40))
    // in its 2 second pause:  the second written, and on screen (J100)
    expect(board.second).toBe(1)
    expect(core.cancelActions(board, "dealSlowly")).toBe(true)
    core.runAction(board, "countLater", "click")
    await settled()
    expect(board.third).toBe(0)
    expect(board.later).toBe(1)
    // what it wrote stays;  nothing after the wait it was in runs
    expect(screen).toEqual(["000", "100", "110"])
    expect(failures).not.toHaveBeenCalled()
    failures.mockRestore()
  })

  test("cancel is exact:  steps end at their wait, their `finally` runs, and no error is thrown into them later", async () => {
    core.resetRuntime()
    const ran: string[] = []
    const thing = new Counter() as Counter & { dealSlowly(): PromiseLike<void> }
    Object.assign(thing, {
      dealSlowly(this: Counter): PromiseLike<void> {
        return core.steps(this, function* (this: Counter) {
          try {
            this.count = 1
            yield core.pauseFor(2, "seconds")
            this.count = 2
          } catch (error) {
            ran.push(`caught ${(error as Error).name}`)
          } finally {
            ran.push("finally")
          }
        })
      }
    })
    core.runAction(thing, "dealSlowly", "click")
    await new Promise((resolve) => setTimeout(resolve, 10))
    core.cancelActions(thing)
    expect(ran).toEqual(["finally"])
    await settled()
    expect(ran).toEqual(["finally"])
    expect(thing.count).toBe(1)
  })

  test("asking the person something mid-action shows what it changed so far first:  a dialog is never held behind it", async () => {
    const { board, screen } = boardOnScreen()
    let answer!: () => void
    Object.assign(board, {
      ask(this: Thing & Record<string, number>): PromiseLike<void> {
        return core.steps(this, function* (this: Thing & Record<string, number>) {
          this.first = 1
          yield core.pauseFor(10, "msec")
          this.second = 1
          // as `alert`, `show "you won"` ... do:  the screen catches up, then the dialog waits for the person
          showNow()
          yield new Promise<void>((resolve) => (answer = resolve))
          this.third = 1
        })
      }
    })
    core.runAction(board, "ask", "click")
    await settled()
    expect(screen).toEqual(["000", "100", "110"])
    answer()
    await settled()
    expect(screen).toEqual(["000", "100", "110", "111"])
  })

  test("the midway tear:  a reader that runs again for another reason mid-action shows the board as it was", async () => {
    const [theme, setTheme] = createSignal("light")
    const { board, screen } = boardOnScreen(theme)
    withLoad(board)
    core.runAction(board, "load", "click")
    await new Promise((resolve) => setTimeout(resolve, 30))
    setTheme("dark")
    core.flush()
    await settled()
    expect(screen).toEqual(["light 000", "light 100", "dark 100", "dark 111"])
  })

  test("what a reader writes as the action's last turn shows is never read as it was, once the action ended", async () => {
    // a list read as drawn fills its items as a reader first wants them:  here, as the action's change shows
    const { board } = boardOnScreen()
    withLoad(board, 5)
    const shelf = new List<string>()
    let filled = false
    inRoot(() =>
      createRenderEffect(
        () => {
          if (board.third === 1 && !filled) {
            filled = true
            shelf.items = ["a", "b"]
          }
          return board.third
        },
        () => {}
      )
    )
    core.flush()
    core.runAction(board, "load", "click")
    await settled()
    expect(filled).toBe(true)
    // a page opened after the action:  it reads the list for the first time
    let shown: string | undefined
    inRoot(() =>
      createRenderEffect(
        () => `${core.filter(shelf, (item: string) => item !== "b").length} of ${shelf.length}`,
        (value: string) => {
          shown = value
        }
      )
    )
    core.flush()
    await settled()
    expect(shown).toBe("1 of 2")
  })

  test("a value first read mid-action, as it was, shows what the action made of it as it ends", async () => {
    core.resetRuntime()
    const [theme, setTheme] = createSignal("light")
    // nothing on the page reads its count before the action changes it
    const counter = new Counter() as Counter & Record<string, unknown>
    Object.assign(counter, {
      load(this: Counter): PromiseLike<void> {
        return core.steps(this, function* (this: Counter) {
          yield new Promise<void>((resolve) => setTimeout(resolve, 20))
          this.count = 1
          yield new Promise<void>((resolve) => setTimeout(resolve, 20))
        })
      }
    })
    const screen: string[] = []
    inRoot(() =>
      createRenderEffect(
        () => (theme() === "light" ? "light" : `${theme()} ${counter.count}`),
        (shown: string) => {
          screen.push(shown)
        }
      )
    )
    core.flush()
    core.runAction(counter, "load", "click")
    await new Promise((resolve) => setTimeout(resolve, 30))
    setTheme("dark")
    core.flush()
    await settled()
    expect(screen).toEqual(["light", "dark 0", "dark 1"])
  })

  test("a list its action fills for the first time reads as empty mid-action, never as no items (a list read as drawn)", async () => {
    core.resetRuntime()
    const [theme, setTheme] = createSignal("light")
    // a list nothing has read the items of yet:  a read drawn a page at a time leaves it so until something does
    const shelf = new List<string>()
    const board = new Thing() as Thing & Record<string, unknown>
    Object.assign(board, {
      load(this: Thing): PromiseLike<void> {
        return core.steps(this, function* () {
          yield new Promise<void>((resolve) => setTimeout(resolve, 20))
          shelf.items = ["a", "b"]
          yield new Promise<void>((resolve) => setTimeout(resolve, 20))
        })
      }
    })
    const screen: string[] = []
    inRoot(() =>
      createRenderEffect(
        // looked through only once it's dark:  nothing read its items before the action filled them
        () =>
          theme() === "light" ? "light" : `${theme()} ${core.filter(shelf, (item: string) => item !== "b").length}`,
        (shown: string) => {
          screen.push(shown)
        }
      )
    )
    core.flush()
    core.runAction(board, "load", "click")
    await new Promise((resolve) => setTimeout(resolve, 30))
    setTheme("dark")
    core.flush()
    await settled()
    expect(screen).toEqual(["light", "dark 0", "dark 1"])
  })
})
