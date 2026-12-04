import { parseHTML } from "linkedom"
import { createSignal, flush, getObserver } from "solid-js"
import { render } from "@solidjs/web"
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test"

import { MemoryStorage, StoragePlace, useSolid } from "spell/util"
import { core } from "spell/parser/core"
import { registerTestComponentPack, runSpellFiles } from "spell/parser/spell/test"

/**
 * A preference per collection (epic `data-explorer` P4, I5):  `"visible properties" is a preference per collection`,
 * a yes or no kept for each property of each collection, and `every visible property in the collection`, the ones
 * still shown -- compiled spell, on `core`, against a fake web server.
 * - Kept per place AND collection, under the project's id:  a column hidden in one collection changes no other.
 * - Kept from one run to the next, as any preference is.
 */

const SPELL = `family cookbook is a web server at "https://api.example.com/v1"
	it is read only
	recipes live at "/dishes"
	cooks live at "/cooks"

a "recipe" is a thing
	it is saved in family cookbook
	its "title" is text
	its "cuisine" is text
	its "cook" is text

a "cook" is a thing
	it is saved in family cookbook
	its "title" is text
	its "name" is text

"visible properties" is a preference per collection, stored on this device
	for each property in the collection
		its "visible" is yes or no, with default yes

a "recipe table" is a view
	its "collection" is a collection
	its "rows" is the first 10 things in its collection
	to draw it
		<for row in its rows as="table">
			<for prop in every visible property in the collection>
				<cell value={the row's (prop) property} sort={its name} search={its name} />
			</for>
		</for>

set table to a new recipe table
`

/** The server's rows. */
const ROWS = [{ id: "1", title: "Pad thai", cuisine: "thai", cook: "Ada", name: "Ada" }]

const PROJECT = "@nana/cookbook"

let page: ReturnType<typeof parseHTML>
let storage: MemoryStorage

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
  storage = new MemoryStorage()
})

/** A new run of the program, remembering in the test's storage:  the table, and each place's collections. */
async function run() {
  vi.stubGlobal("fetch", async () => Response.json(ROWS))
  core.resetRuntime()
  const place = new StoragePlace({ storage, description: "a test's storage" })
  await core.remember(PROJECT, place, new StoragePlace({ storage: new MemoryStorage(), description: "a tab's" }))
  const { table } = runSpellFiles([{ path: "/T.spell", contents: SPELL }], { registered: true })("table") as {
    table: Record<string, unknown>
  }
  const [recipes, cooks] = await core.collectionsIn("family_cookbook")
  return { table, recipes: recipes!, cooks: cooks! }
}

/** Every visible property of `collection`, as the page reads them. */
function visibleOf(collection: unknown): Array<Record<string, unknown>> {
  return core.propertiesWhere(collection as never, "visible") as Array<Record<string, unknown>>
}

describe("a preference per collection", () => {
  test("a thing per property, each read as its property is, all visible to start", async () => {
    const { recipes } = await run()
    const visible = visibleOf(recipes)
    expect(visible.map((prop) => prop.name)).toEqual(["title", "cuisine", "cook"])
    expect(visible.map((prop) => prop.visible)).toEqual([true, true, true])
    expect(visible[0]!.kind).toBe("text")
    expect(visible[0]!.id).toBe("visible properties/family cookbook/recipes/title")
    // the same thing each time it's read
    expect(visibleOf(recipes)[0]).toBe(visible[0])
  })

  test("set to no:  out of the list, kept under its place, collection and property;  no other collection changes", async () => {
    const { recipes, cooks } = await run()
    // another place's collection of the same name, its properties the same
    const pantry = { ...recipes, place: "pantry" }
    visibleOf(recipes)[1]!.visible = false
    expect(visibleOf(recipes).map((prop) => prop.name)).toEqual(["title", "cook"])
    expect(storage.getItem(`${PROJECT}:visible properties/family cookbook/recipes/cuisine.visible`)).toBe("false")
    // another collection's `title`, and another place's `recipes`, keep their own
    visibleOf(recipes)[0]!.visible = false
    expect(visibleOf(cooks).map((prop) => prop.name)).toEqual(["title", "name"])
    expect(visibleOf(pantry).map((prop) => prop.name)).toEqual(["title", "cuisine", "cook"])
    expect(visibleOf(pantry)[0]!.id).toBe("visible properties/pantry/recipes/title")
  })

  test("kept from one run to the next", async () => {
    const first = await run()
    visibleOf(first.recipes)[2]!.visible = false
    const { recipes } = await run()
    expect(visibleOf(recipes).map((prop) => prop.name)).toEqual(["title", "cuisine"])
  })

  test("`every property in the collection`:  every one, a hidden one too, holding its kept values (Q5)", async () => {
    const { recipes } = await run()
    visibleOf(recipes)[1]!.visible = false
    const every = core.propertiesIn(recipes) as Array<Record<string, unknown>>
    expect(every.map((prop) => prop.name)).toEqual(["title", "cuisine", "cook"])
    expect(every.map((prop) => prop.visible)).toEqual([true, false, true])
    // the same things `every visible property` answers
    expect(every[0]).toBe(visibleOf(recipes)[0])
    expect(core.propertiesIn(undefined)).toEqual([])
  })

  test("a yes or no every property has:  `every sortable property`, nothing for no collection", async () => {
    const { recipes } = await run()
    expect(core.propertiesWhere(recipes, "sortable")).toEqual([])
    expect(core.propertiesWhere(undefined, "visible")).toEqual([])
  })

  test("a table's columns:  one per visible property, and one hidden is gone as it's set", async () => {
    const { table, recipes } = await run()
    table.collection = recipes
    const app = page.document.createElement("div")
    page.document.body.appendChild(app)
    const dispose = render(() => core.drawThing(table) as never, app)
    const settle = async () => {
      for (let turns = 0; turns < 20; turns++) {
        await new Promise((resolve) => setTimeout(resolve, 5))
        core.flush()
        flush()
      }
    }
    const heads = () =>
      [...app.querySelectorAll("ui-table > [data-header-row] > ui-cell")].map((head) => head.getAttribute("sort"))
    try {
      await settle()
      expect(heads()).toEqual(["title", "cuisine", "cook"])
      visibleOf(recipes)[1]!.visible = false
      await settle()
      expect(heads()).toEqual(["title", "cook"])
    } finally {
      dispose()
      app.remove()
    }
  })
})
