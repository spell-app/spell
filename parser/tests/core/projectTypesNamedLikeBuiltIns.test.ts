import { parseHTML } from "linkedom"
import { createSignal, flush, getObserver } from "solid-js"
import { afterAll, beforeAll, describe, expect, test, vi } from "vite-plus/test"

import { MemoryStorage, StoragePlace, useSolid } from "spell/util"
import { core } from "spell/parser/core"
import { registerTestComponentPack, runSpellFiles } from "spell/parser/spell/test"

/**
 * A project's own `property` and `collection`, run (epic `data-explorer` I19):  its things are its own, and
 * spell's collection words, in the same project, still read a place's collections and their properties.
 */

const SPELL = `family cookbook is a web server at "https://api.example.com/v1"
	it is read only
	recipes live at "/dishes"

a "recipe" is a thing
	it is saved in family cookbook
	its "title" is text
	its "cuisine" is text

a "property" is a thing
	its "device id" is text
	its "value" is a number

a "collection" is a thing
	its "label" is text
	its "props" is a list of properties

"visible properties" is a preference per collection, stored on this device
	for each property in the collection
		its "visible" is yes or no, with default yes

a "recipe table" is a view
	its "collections" is every collection in family cookbook
	its "shown" is the first item in its collections

set gauge to a new property with device id "g1", value 3
set shelf to a new collection with label "shelf"
add gauge to shelf's props
set table to a new recipe table
`

beforeAll(() => {
  const page = parseHTML("<!doctype html><html><head></head><body></body></html>")
  for (const name of ["window", "document", "Node", "Element", "HTMLElement", "Event", "CustomEvent"]) {
    vi.stubGlobal(name, page[name as keyof typeof page])
  }
  registerTestComponentPack()
  useSolid({ createSignal, getObserver, flush })
})

afterAll(() => void vi.unstubAllGlobals())

describe("a project's own type named as a built-in, run (epic `data-explorer` I19)", () => {
  test("its things are its own;  the place's collections and their properties read as ever", async () => {
    vi.stubGlobal("fetch", async () => Response.json([{ id: "1", title: "Pad thai", cuisine: "thai" }]))
    core.resetRuntime()
    const tab = new StoragePlace({ storage: new MemoryStorage(), description: "a tab's" })
    await core.remember(
      "@nana/cookbook",
      new StoragePlace({ storage: new MemoryStorage(), description: "a test's" }),
      tab
    )
    const run = runSpellFiles([{ path: "/T.spell", contents: SPELL }], { registered: true })
    const { gauge, shelf, table } = run("gauge, shelf, table") as Record<string, Record<string, unknown>>
    expect(gauge!.constructor.name).toBe("Property")
    expect(gauge!.deviceId).toBe("g1")
    expect(gauge!.value).toBe(3)
    expect(shelf!.constructor.name).toBe("Collection")
    expect([...(shelf!.props as Iterable<unknown>)]).toEqual([gauge])
    // spell's words:  the place's own collections, each with its properties
    const [recipes] = await core.collectionsIn("family_cookbook")
    expect(recipes!.name).toBe("recipes")
    expect(recipes!.properties.map((prop) => prop.name)).toEqual(["title", "cuisine"])
    expect(core.propertiesWhere(recipes, "visible").map((prop) => (prop as { name: string }).name)).toEqual([
      "title",
      "cuisine"
    ])
    // a view's own, read through the words:  the place's first collection
    const shown = (await core.answerOf(table as never, "shown")) as { name?: string } | undefined
    expect(shown?.name).toBe("recipes")
  })
})
