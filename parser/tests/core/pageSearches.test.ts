import { parseHTML } from "linkedom"
import { createSignal, flush, getObserver } from "solid-js"
import { render } from "@solidjs/web"
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vite-plus/test"

import { useSolid } from "spell/util"
import { core } from "spell/parser/core"
import { listenForTableSearches } from "spell/parser/core/ui"
import { registerTestComponentPack, runSpellFiles } from "spell/parser/spell/test"

/**
 * A search a page holds, and a read matching it (epic `data-explorer` P3):  compiled spell, on `core`, against a fake
 * web server.
 * - A box on a property the server searches goes to it as a search, on one it filters by as a filter.
 * - The rest is matched in the page, over what was read, capitals aside.
 * - A table's box typed in sets the search (`listenForTableSearches()`), and the read asks again.
 */

const SPELL = `family cookbook is a web server at "https://api.example.com/v1"
	it is read only
	recipes live at "/dishes"
		it filters by cuisine
		it searches titles with "q"

a "recipe" is a thing
	it is saved in family cookbook
	its "title" is text
	its "cuisine" is text
	its "cook" is text

a "cookbook page" is a view
	its "collection" is a collection
	its "order" is a sort:  title
	its "searches" is a search
	its "rows" is the first 10 things in its collection, sorted by the order, matching its searches

set page to a new cookbook page
`

/** The server's rows:  it searches titles and filters by cuisine itself. */
const ROWS = [
  { id: "1", title: "Pad thai", cuisine: "thai", cook: "Ada" },
  { id: "2", title: "Thai curry", cuisine: "thai", cook: "Grace" },
  { id: "3", title: "Lasagne", cuisine: "italian", cook: "Ada" }
]

let page: ReturnType<typeof parseHTML>

beforeAll(() => {
  page = parseHTML("<!doctype html><html><head></head><body></body></html>")
  for (const name of ["Event", "CustomEvent"]) vi.stubGlobal(name, page[name as keyof typeof page])
})

afterAll(() => void vi.unstubAllGlobals())

/** The page made, holding the recipes collection, and what the server was asked. */
async function run() {
  const asked: string[] = []
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = new URL(`${input instanceof Request ? input.url : input}`)
    asked.push(`${url.pathname}${url.search}`)
    const q = url.searchParams.get("q")?.toLowerCase()
    const cuisine = url.searchParams.get("cuisine")
    const rows = ROWS.filter(
      (row) => (!q || row.title.toLowerCase().includes(q)) && (!cuisine || row.cuisine === cuisine)
    )
    return Response.json(rows)
  })
  core.resetRuntime()
  const { page: screen } = runSpellFiles([{ path: "/T.spell", contents: SPELL }], { registered: true })("page") as {
    page: Record<string, unknown>
  }
  const [recipes] = await core.collectionsIn("family_cookbook")
  screen.collection = recipes
  const titles = async () =>
    core.valuesOf(await core.answerOf(screen, "rows")).map((row) => (row as { title: string }).title)
  return { screen, asked, titles }
}

afterEach(() => {
  vi.unstubAllGlobals()
  for (const name of ["window", "document", "Node", "Element", "HTMLElement", "Event", "CustomEvent"]) {
    vi.stubGlobal(name, page[name as keyof typeof page])
  }
})

describe("a read matching a search a page holds", () => {
  test("nothing to look for:  every one, in order", async () => {
    const { asked, titles } = await run()
    expect(await titles()).toEqual(["Lasagne", "Pad thai", "Thai curry"])
    expect(asked).toEqual(["/v1/dishes"])
  })

  test("a box on a property the server searches, and one it filters by:  both asked of it", async () => {
    const { screen, asked, titles } = await run()
    screen.searches = core.search({ title: "thai", cuisine: "thai" })
    expect(await titles()).toEqual(["Pad thai", "Thai curry"])
    expect(asked.at(-1)).toBe("/v1/dishes?cuisine=thai&q=thai")
  })

  test("a box on a property it can't search:  matched in the page, over what was read, capitals aside", async () => {
    const { screen, asked, titles } = await run()
    screen.searches = core.search({ cook: "ADA" })
    expect(await titles()).toEqual(["Lasagne", "Pad thai"])
    expect(asked.at(-1)).toBe("/v1/dishes")
  })

  test("shown in a table:  the boxes matched on the page, not by the server, named `onPage` (epic `data-explorer` I10)", async () => {
    const { screen, titles } = await run()
    const searches = core.search({ title: "thai", cook: "ada" })
    screen.searches = searches
    expect(core.searchShown(screen, "searches")).toBe(searches)
    expect(await titles()).toEqual(["Pad thai"])
    const shown = core.searchShown(screen, "searches")!
    expect(shown).toEqual({ texts: { title: "thai", cook: "ada" }, onPage: ["cook"] })
    // the same, asked again;  and a box typed in writes the page's next search, as ever
    expect(core.searchShown(screen, "searches")).toBe(shown)
    expect(core.nextSearch(shown, "cook", "")).toEqual({ texts: { title: "thai" } })
  })

  test("a table's box typed in:  the next search written into the page", async () => {
    const { screen, titles } = await run()
    const app = page.document.createElement("div")
    const stop = listenForTableSearches(app as unknown as HTMLElement)
    const table = page.document.createElement("ui-table") as unknown as HTMLElement & { search?: unknown }
    app.appendChild(table)
    const type = (key: string, text: string) => {
      table.search = core.searchShown(screen, "searches")
      const event = new page.CustomEvent("ui-searching", { detail: { key, text }, bubbles: true, cancelable: true })
      table.dispatchEvent(event)
      return event
    }
    try {
      expect(type("cook", "grace").defaultPrevented).toBe(true)
      expect(screen.searches).toEqual({ texts: { cook: "grace" } })
      expect(await titles()).toEqual(["Thai curry"])
      // another box keeps the first;  emptied, a box looks for nothing
      type("title", "curry")
      expect(screen.searches).toEqual({ texts: { cook: "grace", title: "curry" } })
      type("cook", "")
      expect(screen.searches).toEqual({ texts: { title: "curry" } })
    } finally {
      stop()
    }
  })
})

describe("a list table of a collection picked at run time, a column per property", () => {
  beforeAll(() => {
    registerTestComponentPack()
    for (const name of ["window", "document", "Node", "Element", "HTMLElement"]) {
      vi.stubGlobal(name, page[name as keyof typeof page])
    }
    useSolid({ createSignal, getObserver, flush })
  })

  const TABLE = `
a "recipe table" is a view
	its "collection" is a collection
	its "order" is a sort:  title
	its "searches" is a search
	its "rows" is the first 10 things in its collection, sorted by the order, matching its searches
	to draw it
		<for row in its rows as="table" sortable sort={the order} search={the searches}>
			<for property in the collection's properties>
				<cell value={the row's (its name) property} sort={its name} search={its name} />
			</for>
		</for>

set table to a new recipe table
`

  /** The table drawn:  its head's cells, each body row's cells' text, and the table element. */
  async function drawn() {
    vi.stubGlobal("fetch", async () => Response.json(ROWS))
    core.resetRuntime()
    const contents = SPELL.replace(/a "cookbook page"[\s\S]*$/, "") + TABLE
    const { table: screen } = runSpellFiles([{ path: "/T.spell", contents }], { registered: true })("table") as {
      table: Record<string, unknown>
    }
    const [recipes] = await core.collectionsIn("family_cookbook")
    screen.collection = recipes
    const app = page.document.createElement("div")
    page.document.body.appendChild(app)
    const dispose = render(() => core.drawThing(screen) as never, app)
    for (let turns = 0; turns < 20; turns++) {
      await new Promise((resolve) => setTimeout(resolve, 5))
      core.flush()
      flush()
    }
    const table = app.querySelector("ui-table") as unknown as HTMLElement & { search?: unknown; sort?: unknown }
    const heads = [...app.querySelectorAll("ui-table > [data-header-row] > ui-cell")]
    const cells = [...app.querySelectorAll("ui-table ui-cell")].filter((cell) => !heads.includes(cell))
    return { screen, table, heads, cells, dispose: () => (dispose(), app.remove()) }
  }

  test("a head per property, each sorting and searching by it;  each row's cell its value;  the page's sort and search shown", async () => {
    const { screen, table, heads, cells, dispose } = await drawn()
    try {
      expect(heads.map((head) => head.textContent)).toEqual(["title", "cuisine", "cook"])
      expect(heads.map((head) => head.getAttribute("sort"))).toEqual(["title", "cuisine", "cook"])
      expect(heads.map((head) => head.getAttribute("search"))).toEqual(["title", "cuisine", "cook"])
      expect(cells.slice(0, 3).map((cell) => cell.textContent)).toEqual(["Lasagne", "italian", "Ada"])
      expect(table.search).toBe(screen.searches)
      expect(table.sort).toBe(screen.order)
    } finally {
      dispose()
    }
  })
})
