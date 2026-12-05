import { parseHTML } from "linkedom"
import { flush, createSignal, getObserver } from "solid-js"
import { render } from "@solidjs/web"
import { afterAll, beforeAll, describe, expect, test, vi } from "vite-plus/test"

import { useSolid } from "spell/util"
import { core } from "spell/parser/core"
import { registerTestComponentPack, runSpellFiles } from "spell/parser/spell/test"

/**
 * A property that makes a new list, reads it and adds to it in one go, drawn as a live value:
 * - `types does not include ...` reads the new list, and `add ... to types` writes it, in the same run of the live
 *   value's computation.  Solid runs a computation again when it writes what it read, so with nothing to stop it, each
 *   run's new list would start it again.
 * - The drawing's guard (`guardedDrawing()`) follows what a live value read only once it's done, so its own writes
 *   don't wake it:  it runs once, alone on its line or inside a view's children.
 * - Each change to the parts runs it again, as any property that reads them:  that's what costs, on a long list that
 *   grows one at a time.
 */

const PROGRAM = `a "part" is a thing
	its "label" is text

a "parts screen" is a view
	its "parts" is a list of parts
	its "type count" is
		set types to a new list of text
		for part in its parts
			if types does not include part's label
				add part's label to types
		return the number of items in types
	to draw it
		<text>Types:  {its type count}</text>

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

type Screen = { parts: unknown; typeCount: number }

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

/** `which` screen drawn over 3,000 parts of 50 labels, given before or after it first draws:  its text, runs, time. */
async function drawn(which: "screen" | "nested", late: boolean): Promise<{ text: string; runs: number; took: number }> {
  core.resetRuntime()
  const named = runSpellFiles([{ path: "/T.spell", contents: PROGRAM }], { registered: true })("screen, nested, sample")
  const screen = named[which] as Screen
  const Part = (named.sample as object).constructor as new () => { label: string }
  const parts = Array.from({ length: 3000 }, (_, i) => Object.assign(new Part(), { label: `type-${i % 50}` }))
  if (!late) screen.parts = parts
  // each run of the property
  const getter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(screen), "typeCount")!.get!
  let runs = 0
  Object.defineProperty(screen, "typeCount", { get: () => (runs++, getter.call(screen)) })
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
    for (let turn = 0; turn < 10; turn++) {
      await new Promise((resolve) => setTimeout(resolve, 5))
      core.flush()
      flush()
    }
    const text = element.textContent?.replace(/\s+/g, " ").trim() ?? ""
    return { text, runs, took: performance.now() - started }
  } finally {
    dispose()
    element.remove()
  }
}

describe("a property that grows a list it reads, drawn", () => {
  test("alone on its line:  runs once, well under a second", async () => {
    const { text, runs, took } = await drawn("screen", false)
    expect(text).toBe("Types: 50")
    expect(runs).toBe(1)
    expect(took).toBeLessThan(1000)
  })

  test("inside a view's children:  runs once", async () => {
    const { text, runs } = await drawn("nested", false)
    expect(text).toContain("Types: 50")
    expect(runs).toBe(1)
  })

  test("its parts given after it first draws:  runs once more, not again and again", async () => {
    const { text, runs } = await drawn("screen", true)
    expect(text).toBe("Types: 50")
    expect(runs).toBe(2)
  })
})
