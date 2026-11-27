import { parseHTML } from "linkedom"
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vite-plus/test"

import { core } from "spell/parser/core"
import { listenForTableSearches } from "spell/parser/core/ui"
import { runSpellFiles } from "spell/parser/spell/test"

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
  for (const name of ["Event", "CustomEvent"]) vi.stubGlobal(name, page[name as keyof typeof page])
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
