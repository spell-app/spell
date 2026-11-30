import { afterEach, describe, expect, test, vi } from "vite-plus/test"

import { core } from "spell/parser/core"
import { runSpellFiles } from "spell/parser/spell/test"

/**
 * A place's collections at run time (epic `data-explorer` P2):  compiled spell, on `core`, against a fake web server.
 * - `every collection in family cookbook` lists them, named in a file of its own;  nothing is asked of the server.
 * - Each property says what its place does with it ITSELF, as a read would ask it.
 * - `the first 2 things in its collection` reads the collection the page picked.
 */

const PLACE = `family cookbook is a web server at "https://api.example.com/v1"
	it is read only
	recipes live at "/dishes"
		it filters by cuisine
		it searches titles with "q"
		recipes can be sorted by:
			- "newest" as "-created", by created at
	cooks live at "/cooks"
		it sorts by name

a "recipe" is a thing
	it is saved in family cookbook
	its "title" is text
	its "cuisine" is one of italian, thai or mexican
	its "created at" is a date
	its "serves" is a number
	its "vegetarian" is yes or no
	its "cook" is a cook

a "cook" is a thing
	it is saved in family cookbook
	its "name" is text
`

const PAGE = `a "cookbook page" is a view
	its "collections" is every collection in family cookbook
	its "collection" is a collection
	its "rows" is the first 2 things in its collection

set page to a new cookbook page
`

/** The server's rows, by address. */
const ROWS: Record<string, unknown[]> = {
  "/v1/dishes": [
    { id: "1", title: "Pad thai", cuisine: "thai" },
    { id: "2", title: "Lasagne", cuisine: "italian" },
    { id: "3", title: "Tacos", cuisine: "mexican" }
  ],
  "/v1/cooks": [{ id: "a", name: "Ada" }]
}

/** Waits for promises and timers. */
async function settled(): Promise<void> {
  for (let turns = 0; turns < 10; turns++) {
    await new Promise((resolve) => setTimeout(resolve, 5))
    core.flush()
  }
}

/** The page made, and what the server was asked;  `projectPath`, the project it's in, so its place goes by an id. */
function run(projectPath?: string) {
  const asked: string[] = []
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = new URL(`${input instanceof Request ? input.url : input}`)
    asked.push(`${url.pathname}${url.search}`)
    const size = Number(url.searchParams.get("limit") ?? Infinity)
    return Response.json((ROWS[url.pathname] ?? []).slice(0, size))
  })
  core.resetRuntime()
  const files = [
    { path: "/Place.spell", contents: PLACE },
    { path: "/Page.spell", contents: PAGE }
  ]
  const options = { registered: true, ...(projectPath !== undefined && { projectPath }) }
  const { page } = runSpellFiles(files, options)("page") as { page: Record<string, unknown> }
  return { page, asked }
}

afterEach(() => void vi.unstubAllGlobals())

describe("every collection in a place", () => {
  test("in the order its lines name them, each with its name, type, properties and named sorts;  nothing asked", async () => {
    const { asked } = run()
    const collections = await core.collectionsIn("family_cookbook")
    expect(collections.map(({ name, type, namedSorts }) => ({ name, type, namedSorts }))).toEqual([
      { name: "recipes", type: "recipe", namedSorts: ["newest"] },
      { name: "cooks", type: "cook", namedSorts: [] }
    ])
    expect(asked).toEqual([])
    // the same list each time
    expect(await core.collectionsIn("family_cookbook")).toBe(collections)
  })

  test("each property:  its kind, its link, and what its place does with it itself", async () => {
    run()
    const [recipes, cooks] = await core.collectionsIn("family_cookbook")
    const said = recipes!.properties.map(({ name, kind, choices, link, filterable, searchable, sortable }) => ({
      name,
      kind,
      ...((choices as unknown[]).length && { choices }),
      ...(link !== undefined && { link: (link as { name: string }).name }),
      filterable,
      searchable,
      sortable
    }))
    expect(said).toEqual([
      { name: "title", kind: "text", filterable: false, searchable: true, sortable: false },
      {
        name: "cuisine",
        kind: "choice",
        choices: ["italian", "thai", "mexican"],
        filterable: true,
        searchable: false,
        sortable: false
      },
      // its named sort is in its order
      { name: "created at", kind: "date", filterable: false, searchable: false, sortable: true },
      { name: "serves", kind: "number", filterable: false, searchable: false, sortable: false },
      { name: "vegetarian", kind: "yes or no", filterable: false, searchable: false, sortable: false },
      { name: "cook", kind: "link", link: "cooks", filterable: false, searchable: false, sortable: false }
    ])
    // a line under its own collection is its alone
    expect(cooks!.properties).toEqual([
      expect.objectContaining({ name: "name", sortable: true, filterable: false, searchable: false })
    ])
  })

  test("a page holds them;  a read of the one it picked reads that collection, its first 2", async () => {
    const { page, asked } = run()
    await settled()
    const collections = (await core.answerOf(page, "collections")) as { name: string }[]
    page.collection = collections[0]
    const rows = (await core.answerOf(page, "rows")) as { title: string }[]
    expect(core.valuesOf(rows).map((row) => (row as { title: string }).title)).toEqual(["Pad thai", "Lasagne"])
    // a server with no paging lines gives its own page:  the first 2 of it are kept
    expect(asked).toEqual(["/v1/dishes"])
  })

  test("a place in a project, known by its id (`@test/cookbook#family_cookbook`):  found by its name alone", async () => {
    const { page, asked } = run("@test/cookbook")
    const collections = await core.collectionsIn("family_cookbook")
    // what people see is its name, never its project
    expect(collections.map(({ name, place }) => ({ name, place }))).toEqual([
      { name: "recipes", place: "family cookbook" },
      { name: "cooks", place: "family cookbook" }
    ])
    // each one's type is known:  a read of it reads that collection
    page.collection = collections[0]
    const rows = (await core.answerOf(page, "rows")) as { title: string }[]
    expect(core.valuesOf(rows).map((row) => (row as { title: string }).title)).toEqual(["Pad thai", "Lasagne"])
    expect(asked).toEqual(["/v1/dishes"])
  })

  test("no such place:  an error saying so", async () => {
    run()
    await expect(core.collectionsIn("nowhere")).rejects.toThrow(`nothing goes by the name "nowhere"`)
  })
})
