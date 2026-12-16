import { afterEach, describe, expect, test, vi } from "vite-plus/test"
import { render } from "@solidjs/web"

import { core } from "spell/parser/core"
// Import directly:  the test barrel loads node-only helpers
import { runSpellFiles } from "spell/parser/spell/test/runSpell"
import { registerTestComponentPack } from "spell/parser/spell/test/testComponentPack"
import { uiReady } from "spell/app/app/solid/loadUI"

import "spell/app/app/solid/trackersOnSolid"

/**
 * A list's table read a page at a time (`paging="infinite"`) ends in ONE waiting row while its place has more:  a
 * skeleton bar a column, lined up with its rows' cells (`data-waiting-row`, core's `waitingRowBelow()`);  gone once
 * everything's read.
 * - In a real browser:  the row's end is watched as it comes into view (`drawnInWindow()`'s `moreBelow`), and under
 *   node there's no window, so no end to watch.
 * - Against a fake web server of 5 recipes, 2 a page;  each page after the first held until the test lets it go.
 */

const HOST = "https://cookbook.test"

const PROGRAM = `family cookbook is a web server at "${HOST}"
	its next page is asked for with "limit" and "offset"
	it gives up to 2 at a time

a "recipe" is a thing
	it is loaded from "/recipes"
	its "title" is text
	its "cook" is text

a "recipe table" is a view
	to draw it
		<for recipe in every recipe as="table" paging="infinite" loading="skeleton">
			<cell "Title">{recipe's title}</cell>
			<cell "Cook">{recipe's cook}</cell>
		</for>

set table to a new recipe table
`

/** The server's recipes. */
const RECIPES = Array.from({ length: 5 }, (_, at) => ({ id: at + 1, title: `recipe ${at + 1}`, cook: "ann" }))

/** What each test disposes of. */
const cleanups: Array<() => void> = []
afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()))

describe("a table read a page at a time", () => {
  test("ends in one waiting row, a skeleton a column, while its place has more;  none once it's all read", async () => {
    await uiReady
    registerTestComponentPack()
    const asked: string[] = []
    const held: Array<() => void> = []
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = new URL(`${input instanceof Request ? input.url : input}`)
      asked.push(`${url.pathname}${url.search}`)
      const offset = Number(url.searchParams.get("offset") ?? 0)
      const limit = Number(url.searchParams.get("limit") ?? 2)
      if (offset) await new Promise<void>((done) => held.push(done))
      return Response.json(RECIPES.slice(offset, offset + limit))
    })
    cleanups.push(() => vi.unstubAllGlobals())
    core.resetRuntime()
    const { table } = runSpellFiles([{ path: "/T.spell", contents: PROGRAM }], { registered: true })("table")
    const element = document.createElement("div")
    document.body.append(element)
    const dispose = render(() => core.drawThing(table as object) as never, element)
    cleanups.push(() => {
      dispose()
      element.remove()
    })
    const rows = () => [...element.querySelectorAll("ui-table > ui-row:not([data-header-row]):not([data-waiting-row])")]
    const waiting = () => [...element.querySelectorAll("ui-table > [data-waiting-row]")]

    // the first page, and its next asked for as the waiting row comes into view:  held, so the row stays
    await vi.waitFor(() => expect(held).toHaveLength(1))
    core.flush()
    expect(rows()).toHaveLength(2)
    expect(waiting()).toHaveLength(1)
    const [row] = waiting()
    // the table's last child:  under its rows
    expect(row!.parentElement!.lastElementChild).toBe(row)
    // a skeleton bar in each of its columns, and no words
    expect([...row!.children].map((cell) => cell.localName)).toEqual(["ui-cell", "ui-cell"])
    expect(row!.querySelectorAll("ui-placeholder")).toHaveLength(2)
    expect(row!.textContent?.trim()).toBe("")
    // its cells line up with the rows'
    const lefts = (cells: Element) => [...cells.children].map((cell) => Math.round(cell.getBoundingClientRect().left))
    expect(lefts(row!)).toEqual(lefts(rows()[0]!))

    // each page let go as it's asked for:  the row stays till the last, then goes
    while (held.length) {
      held.shift()!()
      await vi.waitFor(() => expect(held.length || rows().length === RECIPES.length).toBeTruthy())
    }
    await vi.waitFor(() => expect(rows()).toHaveLength(RECIPES.length))
    await vi.waitFor(() => expect(waiting()).toHaveLength(0))
    expect(asked).toEqual(["/recipes?limit=2&offset=0", "/recipes?limit=2&offset=2", "/recipes?limit=2&offset=4"])
  })
})
