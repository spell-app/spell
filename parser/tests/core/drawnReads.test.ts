import { parseHTML } from "linkedom"
import { flush, createSignal, getObserver } from "solid-js"
import { render } from "@solidjs/web"
import { afterAll, beforeAll, describe, expect, test, vi } from "vite-plus/test"

import { useSolid } from "spell/util"
import { core } from "spell/parser/core"
import { registerTestComponentPack, runSpellFiles } from "spell/parser/spell/test"

/**
 * A `<for>` over a saved type BESIDE other lines of a drawing:  compiled spell, on `core`, against a fake web
 * server, drawn into a fake page (linkedom).
 * - Among other lines, the loop is a live value, `() => core.drawRead(...)`, in the drawing's list:  the boundary called
 *   it again each time it re-read its children, so each answer made a new read, which waited, then answered ...
 *   and the page hung, its main thread spinning in Solid's scheduler.
 * - Alone on its line it's the drawing itself, and drew.
 * - The same lines in a draw method of their own, drawn by another drawing's markup (`{draw the owners of it}`):  the
 *   method's lines are a live value's answer, a list, its loop a live value in it;  the markup's live value called it
 *   again each time, and the page hung the same way (epic `spell-main` I2:  an `<if>` ... `<otherwise>` around a
 *   `<for>` with `<loading>` and `<failed>` in it).
 */

const SERVER = `test server is a web server at "https://owners.test"
	it is read only

an "owner" is a thing
	it is loaded from "/owners"
	its "name" is text
	its "big" is yes or no
	its id is its "name"
`

/** At most this many reads asked of `core`:  more is the loop, which is stopped. */
const MOST_READS = 20

/**
 * Waits for promises, timers and the page's staged writes:  once the server's been `asked`, until `element`'s text has
 * stayed the same for 10 turns, 3 seconds at most.
 * - Not a fixed number of turns:  in a full run the places folder's first import can take longer than that.
 */
async function settled(element: Element, asked: readonly string[]): Promise<void> {
  let text = ""
  let still = 0
  for (let turns = 0; turns < 300 && still < 10; turns++) {
    await new Promise((resolve) => setTimeout(resolve, 10))
    core.flush()
    flush()
    const now = element.textContent ?? ""
    still = now === text && asked.length ? still + 1 : 0
    text = now
  }
}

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

/**
 * The page `drawing` draws, once the server's answered (`methods`, the view's other draw methods, each line indented
 * as the view's):  its text, what the server was asked, and whether `core` was
 * asked to read again and again.
 */
async function drawn(drawing: string, methods = ""): Promise<{ text: string; isLooping: boolean; asked: string[] }> {
  const asked: string[] = []
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    asked.push(`${input instanceof Request ? input.url : input}`)
    return Response.json([
      { name: "ann", big: true },
      { name: "bob", big: false }
    ])
  })
  core.resetRuntime()
  const contents = `${SERVER}\na "kids screen" is a view\n\tits "big count" is the number of owners where its big is yes, filtered here\n\tto draw it\n${drawing}\n${methods}\nset screen to a new kids screen\n`
  const { screen } = runSpellFiles([{ path: "/T.spell", contents }], { registered: true })("screen")
  // the loop asks again and again, never waiting for a timer:  stopped here by an answer that never comes, so the
  // test fails, not hangs (one that fails is asked again too)
  let reads = 0
  const savedThings = core.savedThings
  const counted = vi.spyOn(core, "savedThings").mockImplementation((...args) => {
    if (++reads > MOST_READS) return new Promise(() => {})
    return savedThings(...args)
  })
  const element = page.document.createElement("div")
  page.document.body.appendChild(element)
  const dispose = render(() => core.drawThing(screen) as never, element)
  try {
    await settled(element, asked)
    return { text: element.textContent?.replace(/\s+/g, " ").trim() ?? "", isLooping: reads > MOST_READS, asked }
  } finally {
    dispose()
    element.remove()
    counted.mockRestore()
  }
}

describe("a <for> over a saved type, beside other lines of a drawing", () => {
  test("beside a line of text:  drawn, its list asked for once", async () => {
    const { text, isLooping, asked } = await drawn(
      "\t\t<text>Owners:</text>\n\t\t<for owner in every owner><text>{its name}</text></for>"
    )
    expect(isLooping).toBe(false)
    expect(text).toBe("Owners:annbob")
    expect(asked).toEqual(["https://owners.test/owners"])
  })

  test("beside a count of the same type:  both drawn", async () => {
    const { text, isLooping } = await drawn(
      "\t\t<text>Big:  {its big count}</text>\n\t\t<for owner in every owner><text>{its name}</text></for>"
    )
    expect(isLooping).toBe(false)
    expect(text).toBe("Big: 1annbob")
  })

  test("inside an element, as it was:  drawn", async () => {
    const { text, isLooping } = await drawn(
      "\t\t<text>Big:  {its big count}</text>\n\t\t<segment><for owner in every owner><text>{its name}</text></for></segment>"
    )
    expect(isLooping).toBe(false)
    expect(text).toBe("Big: 1annbob")
  })
})

describe("a <for> over a saved type in a draw method of several lines, drawn by another's markup", () => {
  /** `{draw the owners of it}` in a stack, its lines `lines`. */
  const drawnBy = (...lines: string[]) =>
    drawn("\t\t<stack>\n\t\t\t{draw the owners of it}\n\t\t</stack>", `\tto draw its owners\n${lines.join("\n")}`)

  test("beside a line of text:  drawn, its list asked for once", async () => {
    const { text, isLooping, asked } = await drawnBy(
      "\t\t<text>Owners:</text>",
      "\t\t<for owner in every owner><text>{its name}</text></for>"
    )
    expect(isLooping).toBe(false)
    expect(text).toBe("Owners:annbob")
    expect(asked).toEqual(["https://owners.test/owners"])
  })

  test("in an <otherwise>, with <loading> and <failed> in the loop:  drawn", async () => {
    const { text, isLooping } = await drawnBy(
      "\t\t<if the big count is 0>",
      "\t\t\t<text>None big</text>",
      "\t\t</if>",
      "\t\t<otherwise>",
      "\t\t\t<for owner in every owner>",
      "\t\t\t\t<loading><text>Waiting</text></loading>",
      "\t\t\t\t<failed><text>Lost</text></failed>",
      "\t\t\t\t<text>{its name}</text>",
      "\t\t\t</for>",
      "\t\t</otherwise>"
    )
    expect(isLooping).toBe(false)
    expect(text).toBe("annbob")
  })
})

describe("an <if> ... </if> then <otherwise> in a <for> with <loading> and <failed>, inside an element", () => {
  /** A `<for>` over every owner in a `<stack>`, its waiting and failed parts, then `lines`, each a line of its body. */
  const inLoop = (...lines: string[]) =>
    drawn(
      [
        "\t\t<stack>",
        "\t\t\t<for owner in every owner>",
        "\t\t\t\t<loading><text>Waiting</text></loading>",
        "\t\t\t\t<failed><text>Lost</text></failed>",
        ...lines.map((line) => `\t\t\t\t${line}`),
        "\t\t\t</for>",
        "\t\t</stack>"
      ].join("\n")
    )

  // epic `spell-main` I19:  read as a page reads it, the `</if>` ended the chain, the `<otherwise>` was an error, and
  // the loop drew nothing
  test("drawn, as markup draws it outside a loop", async () => {
    const { text, isLooping } = await inLoop(
      "<if its big is no>",
      "\t<text>small {its name}</text>",
      "</if>",
      "<otherwise>",
      "\t<text>big {its name}</text>",
      "</otherwise>"
    )
    expect(isLooping).toBe(false)
    expect(text).toBe("big annsmall bob")
  })

  test("its <otherwise> holding an <if> of its own:  drawn", async () => {
    const { text } = await inLoop(
      "<if the big count is 0>",
      "\t<text>none</text>",
      "</if>",
      "<otherwise>",
      "\t<text>{its name}</text>",
      "\t<if its big is yes>",
      "\t\t<text>!</text>",
      "\t</if>",
      "</otherwise>"
    )
    expect(text).toBe("ann!bob")
  })

  test("a line between the </if> and the <otherwise>:  no chain, an error", async () => {
    await expect(
      inLoop(
        "<if its big is no>",
        "\t<text>small</text>",
        "</if>",
        "<text>-</text>",
        "<otherwise>",
        "\t<text>big</text>"
      )
    ).rejects.toThrow(/<otherwise> needs an .{0,4}<if>/)
  })
})
