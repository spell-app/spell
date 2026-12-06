import { parseHTML } from "linkedom"
import { flush, createSignal, getObserver } from "solid-js"
import { render } from "@solidjs/web"
import { afterAll, beforeAll, describe, expect, test, vi } from "vite-plus/test"

import { useSolid } from "spell/util"
import { core, List } from "spell/parser/core"
import { registerTestComponentPack, runSpellFiles } from "spell/parser/spell/test"

/**
 * A property that makes a new list, reads it and adds to it in one go, drawn as a live value:
 * - `types does not include ...` reads the new list, and `add ... to types` writes it, in the same run of the live
 *   value's computation.  Solid runs a computation again when it writes what it read, so with nothing to stop it, each
 *   run's new list would start it again.
 * - The drawing's guard (`guardedDrawing()`) follows what a live value read only once it's done, so its own writes
 *   don't wake it:  it runs once, alone on its line or inside a view's children.
 * - It loops over a list, so it's remembered (`core.rememberGetter()`, netlists J172):  worked out again only when what
 *   it read changes, the drawing following the property alone, never each of the 3,000 parts.  So a second reader, or
 *   the view drawing again for another reason, runs no loop, and Solid never warns HUGE_FAN_IN about the drawing.
 */

const PROGRAM = `a "part" is a thing
	its "label" is text

a "parts screen" is a view
	its "parts" is a list of parts
	its "title" is text
	its "type count" is
		set types to a new list of text
		for part in its parts
			if types does not include part's label
				add part's label to types
		return the number of items in types
	to draw it
		<stack>
			<text>{its title} Types:  {its type count}</text>
			<text>Again:  {its type count}</text>
		</stack>

a "two line" is a view
	its "under" is text
	to draw it
		<stack spacing="xs">
			<children />
			<text>{its under}</text>
		</stack>

a "nested screen" is a view
	its "parts" is a list of parts
	its "type count" is
		set types to a new list of text
		for part in its parts
			if types does not include part's label
				add part's label to types
		return the number of items in types
	to draw it
		<two-line under="types"><text>Types:  {its type count}</text></two-line>

set screen to a new parts screen
set nested to a new nested screen
set sample to a new part
`

type Screen = { parts: unknown; title: string; typeCount: number }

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

/** Settle what draws:  a few turns of the page. */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 10; turn++) {
    await new Promise((resolve) => setTimeout(resolve, 5))
    core.flush()
    flush()
  }
}

/**
 * `which` screen drawn over 3,000 parts of 50 labels, given before or after it first draws, then `after()`:
 * its text, how many times the property worked itself out, the HUGE_FAN_IN warnings, the time.
 */
async function drawn(
  which: "screen" | "nested",
  late: boolean,
  after?: (screen: Screen, Part: new () => { label: string }) => void
): Promise<{ text: string; runs: number; fanIn: number; took: number }> {
  core.resetRuntime()
  const named = runSpellFiles([{ path: "/T.spell", contents: PROGRAM }], { registered: true })("screen, nested, sample")
  const screen = named[which] as Screen
  const Part = (named.sample as object).constructor as new () => { label: string }
  const parts = Array.from({ length: 3000 }, (_, i) => Object.assign(new Part(), { label: `type-${i % 50}` }))
  if (!late) screen.parts = parts
  // each time the property works itself out, it asks its new list about each of the 3,000 parts
  const includes = vi.spyOn(List.prototype, "includes")
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
  const element = page.document.createElement("div")
  page.document.body.appendChild(element)
  const started = performance.now()
  const dispose = render(() => core.drawThing(screen) as never, element)
  try {
    if (late) {
      core.flush()
      flush()
      screen.parts = parts
    }
    await settle()
    if (after) {
      after(screen, Part)
      await settle()
    }
    // each line on its own
    const text = [...element.querySelectorAll("ui-text, text")]
      .map((line) => line.textContent?.replace(/\s+/g, " ").trim())
      .join(" ")
    const fanIn = warn.mock.calls.filter((call) => String(call[0]).includes("HUGE_FAN_IN")).length
    return { text, runs: includes.mock.calls.length / 3000, fanIn, took: performance.now() - started }
  } finally {
    dispose()
    element.remove()
    includes.mockRestore()
    warn.mockRestore()
  }
}

describe("a property that grows a list it reads, drawn", () => {
  test("alone on its line:  works itself out once for both readers, well under a second", async () => {
    const { text, runs, took } = await drawn("screen", false)
    expect(text).toBe("Types: 50 Again: 50")
    expect(runs).toBe(1)
    expect(took).toBeLessThan(1000)
  })

  test("inside a view's children:  works itself out once", async () => {
    const { text, runs } = await drawn("nested", false)
    expect(text).toContain("Types: 50")
    expect(runs).toBe(1)
  })

  test("its parts given after it first draws:  works itself out once over them, not again and again", async () => {
    const { text, runs } = await drawn("screen", true)
    expect(text).toBe("Types: 50 Again: 50")
    expect(runs).toBe(1)
  })

  test("something else its view shows changes:  its result is kept", async () => {
    const { text, runs } = await drawn("screen", false, (screen) => (screen.title = "Parts"))
    expect(text).toBe("Parts Types: 50 Again: 50")
    expect(runs).toBe(1)
  })

  test("its parts change:  worked out again, once", async () => {
    const { text, runs } = await drawn("screen", false, (screen, Part) => {
      screen.parts = [...(screen.parts as Iterable<unknown>), Object.assign(new Part(), { label: "new" })]
    })
    expect(text).toBe("Types: 51 Again: 51")
    expect(runs).toBeCloseTo(2, 2)
  })

  test("the drawing follows the property, not each of its 3,000 parts:  no HUGE_FAN_IN", async () => {
    const { fanIn } = await drawn("screen", false)
    expect(fanIn).toBe(0)
  })
})
