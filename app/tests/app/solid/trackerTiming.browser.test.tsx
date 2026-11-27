import { afterEach, describe, expect, test, vi } from "vite-plus/test"
import { createRenderEffect, createRoot } from "solid-js"
import { render } from "@solidjs/web"

import { core, Thing, h } from "spell/parser/core"
// Import directly:  the test barrel loads node-only helpers
import { runSpellFiles } from "spell/parser/spell/test/runSpell"
import { registerTestComponentPack } from "spell/parser/spell/test/testComponentPack"
import { InOrder } from "spell/test-helpers/InOrder"
import { uiReady } from "spell/app/app/solid/loadUI"

import "spell/app/app/solid/trackersOnSolid"
import "spell/ui/components/ui-button"

/**
 * TIMING in a real browser:  clicks and answers in a set order, and drawings that write what they read
 * (epic `solid-2-final` P25, TLDR 84).
 * - Written BEFORE trackers moved onto Solid signals, green before and after.
 * - The node half, with every loop check:  core's `trackerTiming.test.ts`.
 * - Here:  the page's own DOM and Solid's client build, with every Solid warning failing the test (`watchSolid.ts`).
 */

/** A counter, as compiled spell declares one. */
class Counter extends Thing {
  static {
    this.declareProp("count", { type: "number", default: 0 })
    this.declareProp("other", { type: "number", default: 0 })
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
}

/** What each test disposes of. */
const cleanups: Array<() => void> = []
afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()))

/** Draw `drawing()` into a new element on the page:  the element. */
function drawn(drawing: () => unknown): HTMLElement {
  const element = document.createElement("div")
  document.body.append(element)
  const dispose = render(drawing as never, element)
  cleanups.push(() => {
    dispose()
    element.remove()
  })
  core.flush()
  return element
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

describe("a drawing that writes what it read", () => {
  test("reads the count, writes count + 1:  its code runs once;  another reader shows the write;  an outside write runs it once more", () => {
    const counter = new Counter({ count: 0 })
    let runs = 0
    const other = drawn(() => h("p", {}, () => `count ${counter.count}`))
    const element = drawn(() =>
      h("p", {}, () => {
        if (++runs > MOST_RUNS) return "looped"
        counter.count = counter.count + 1
        return `count ${counter.count}`
      })
    )
    core.flush()
    expect([runs, element.textContent, other.textContent]).toEqual([1, "count 1", "count 1"])
    counter.count = 10
    core.flush()
    expect([runs, element.textContent, other.textContent]).toEqual([2, "count 11", "count 11"])
  })

  // NOTE: CHANGED with P25's guard:  the bridged trackers looped here
  test("two drawings feeding each other:  stopped, with a warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    cleanups.push(() => warn.mockRestore())
    const counter = new Counter({ count: 0, other: 0 })
    let runs = 0
    createRoot((dispose) => {
      cleanups.push(dispose)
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

/** Cards a fake server holds, and a table that counts the clicks on it. */
const TABLE = `test server is a web server at "https://cards.test"
	it is read only
	cards live at "/cards"
	a card's id is its "name"

a "card" is a thing
	it lives in test server
	its "name" is text

a "table" is a view
	its "count" is a number
	to count up: set its count to its count + 1
	to draw it
		<button onClick={count up}>Clicked {its count} times</button>
		<for card in every card><text>{its name}</text></for>

set table to a new table
`

describe("clicks and answers in a set order", () => {
  test("draw;  click before the load answers;  answer it;  click again", async () => {
    await uiReady
    registerTestComponentPack()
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
          await vi.waitFor(() => expect(asked).toHaveLength(1))
        },
        check: () => {
          expect(asked).toEqual(["https://cards.test/cards"])
          expect(text()).toBe("Clicked 0 times")
        }
      },
      { step: "click before the load answers", do: click, check: () => expect(text()).toBe("Clicked 1 times") },
      {
        step: "answer the load",
        do: () => steps.answer("https://cards.test/cards", Response.json([{ name: "ace" }, { name: "king" }])),
        check: () => expect(text()).toBe("Clicked 1 timesaceking")
      },
      {
        step: "click again",
        do: click,
        check: () => {
          expect(text()).toBe("Clicked 2 timesaceking")
          expect(asked).toHaveLength(1)
        }
      }
    ])
  })
})

/** A board a three-step deal fills, from a button, a pause between each step (epic `solid-2-final` P27). */
const BOARD = `a "board" is a view
	its "first" is a number
	its "second" is a number
	its "third" is a number
	to deal
		set its first to 1
		pause for 200 msec
		set its second to 1
		pause for 200 msec
		set its third to 1
	to draw it
		<button onClick={deal}>Deal</button>
		<text>{its first}{its second}{its third}</text>

set board to a new board
`

describe("a person's action that waits:  held, but each pause shows what it changed so far", () => {
  test("a click's three-step deal:  the change before its first wait, then each pause's, card by card (J100)", async () => {
    await uiReady
    registerTestComponentPack()
    core.resetRuntime()
    const { board } = runSpellFiles([{ path: "/B.spell", contents: BOARD }], { registered: true })("board") as {
      board: Thing & Record<string, number>
    }
    const element = drawn(() => core.drawThing(board))
    const shown = () => element.textContent?.replace(/\s+/g, " ").replace("Deal", "").trim()
    const seen = new Set<string>()
    const watching = new MutationObserver(() => seen.add(shown()!))
    watching.observe(element, { subtree: true, characterData: true, childList: true })
    cleanups.push(() => watching.disconnect())
    ;(element.querySelector("ui-button") as HTMLElement).click()
    // in its second pause, if the machine keeps up
    await new Promise((resolve) => setTimeout(resolve, 300))
    // its second step is written, and its pause let the screen catch up
    expect(board.second).toBe(1)
    expect(shown()).toBe("110")
    await vi.waitFor(() => expect(shown()).toBe("111"))
    expect([...seen].filter((text) => /^\d{3}$/.test(text))).toEqual(["100", "110", "111"])
  })
})
