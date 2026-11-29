import { parseHTML } from "linkedom"
import { createSignal, flush, getObserver } from "solid-js"
import { render } from "@solidjs/web"
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test"

import { useSolid } from "spell/util"
import { core } from "spell/parser/core"
import { registerTestComponentPack, runSpellFiles } from "spell/parser/spell/test"

/**
 * A property holding a read of a place, drawn in a table that pages (epic `data-explorer` I18):
 * `its "rows" is every thing in its collection`, then `<for row in its rows as="table" paging="pages">`, reads a page
 * at a time, as `every recipe` written in the drawing does -- not the whole collection as the table opens.
 * - Read anywhere else, `answerOf()`, it's read whole, as ever.
 * - Against a fake web server of 20 recipes, 2 a page, counting what it's asked.
 */

const HOST = "https://web.test"

/** The program:  `rows` lines go in the table's type. */
const spell = (...rows: string[]) => `family cookbook is a web server at "${HOST}":
	- its next page is asked for with "limit" and "offset"
	- it gives up to 2 at a time
	recipes live at "/recipes"

a "recipe" is a thing
	it is saved in family cookbook
	its "title" is text

a "recipe table" is a view
	its "collection" is a collection
	its "order" is a sort:  title
	its "searches" is a search
${rows.map((line) => `\t${line}`).join("\n")}
	to draw it
		<for row in its rows as="table" paging="pages" page-size="2">
			<cell "Title">{row's title}</cell>
		</for>

set table to a new recipe table
`

/** The server's recipes. */
const RECIPES = Array.from({ length: 20 }, (_, at) => ({ id: at + 1, title: `recipe ${at + 1}` }))

/** Each page the server was asked for. */
let asked: string[]

let page: ReturnType<typeof parseHTML>

beforeAll(() => {
  page = parseHTML("<!doctype html><html><head></head><body></body></html>")
  for (const name of ["window", "document", "Node", "Element", "HTMLElement", "Event", "CustomEvent"]) {
    vi.stubGlobal(name, page[name as keyof typeof page])
  }
  registerTestComponentPack()
  useSolid({ createSignal, getObserver, flush })
})

afterAll(() => void vi.unstubAllGlobals())

beforeEach(() => {
  asked = []
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = new URL(`${input instanceof Request ? input.url : input}`)
    asked.push(`${url.pathname}${url.search}`)
    const offset = Number(url.searchParams.get("offset") ?? 0)
    const limit = Number(url.searchParams.get("limit") ?? 2)
    return Response.json(RECIPES.slice(offset, offset + limit))
  })
  core.resetRuntime()
})

/** A new run of the program, its table showing the place's one collection. */
async function run(...rows: string[]) {
  const { table } = runSpellFiles([{ path: "/T.spell", contents: spell(...rows) }], { registered: true })("table") as {
    table: Record<string, unknown>
  }
  const [recipes] = await core.collectionsIn("family_cookbook")
  table.collection = recipes
  return table
}

/** Draw `table` for a while, then what its rows say, and stop drawing it. */
async function drawn(table: object): Promise<string[]> {
  const app = page.document.createElement("div")
  page.document.body.appendChild(app)
  const dispose = render(() => core.drawThing(table) as never, app)
  try {
    for (let turns = 0; turns < 20; turns++) {
      await new Promise((resolve) => setTimeout(resolve, 5))
      core.flush()
      flush()
    }
    return [...app.querySelectorAll("ui-table > ui-row:not([data-header-row]) > ui-cell")].map(
      (cell) => cell.textContent ?? ""
    )
  } finally {
    dispose()
    app.remove()
  }
}

describe("a property holding a read of a place, drawn in a table that pages (epic `data-explorer` I18)", () => {
  test("every thing in its collection:  its first page alone as the table opens", async () => {
    const table = await run(`its "rows" is every thing in its collection`)
    const shown = await drawn(table)
    expect(shown).toEqual(["recipe 1", "recipe 2"])
    expect(asked).toEqual(["/recipes?limit=2&offset=0"])
  })

  test("sorted by a sort its place can't do, matching a search:  as before, read whole, to sort and match it here", async () => {
    const table = await run(`its "rows" is every thing in its collection, sorted by the order, matching its searches`)
    await drawn(table)
    expect(asked).toHaveLength(11)
  })

  test("every recipe, held the same way:  its first page alone", async () => {
    const table = await run(`its "rows" is every recipe`)
    expect(await drawn(table)).toEqual(["recipe 1", "recipe 2"])
    expect(asked).toHaveLength(1)
  })

  test("read anywhere else:  whole, as ever, the drawn list the same one", async () => {
    const table = await run(`its "rows" is every thing in its collection`)
    const rows = (await core.answerOf(table as never, "rows")) as { items: unknown[] }
    expect(rows.items).toHaveLength(20)
    expect(asked).toHaveLength(11)
  })
})
