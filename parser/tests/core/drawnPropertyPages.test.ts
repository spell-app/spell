import { parseHTML } from "linkedom"
import { createSignal, flush, getObserver } from "solid-js"
import { render } from "@solidjs/web"
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test"

import { useSolid } from "spell/util"
import { core } from "spell/parser/core"
import { morePagesOf } from "spell/parser/core/saved"
import { parseSpellProject, registerTestComponentPack, runSpellFiles } from "spell/parser/spell/test"

/**
 * A property holding a read of a place, drawn in a table that pages (epic `data-explorer` I18):
 * `its "rows" is every thing in its collection`, then `<for row in its rows as="table" paging="pages">`, reads a page
 * at a time, as `every recipe` written in the drawing does -- not the whole collection as the table opens.
 * - Read anywhere else, `answerOf()`, it's read whole, as ever.
 * - Against a fake web server of 20 recipes, 2 a page, counting what it's asked.
 * - Sorted by a sort a page holds (epic `data-explorer` I29):  one its place does is read a page at a time, the read
 *   held by what draws it, so its next page is read as it's drawn;  one it can't do is too, sorted here over what's read.
 */

const HOST = "https://web.test"

/** What says the server sorts recipes by title. */
const SORTS = `
	it sorts with "order_by"
	it can be sorted by:
		- "title" as "by_title"`

/** The program:  `rows` lines go in the table's type;  `order`, its sort;  `sorts`, its server sorts recipes by title. */
const spell = (rows: string[], { order = "title", sorts = false } = {}) => `family cookbook is a web server at "${HOST}"
	its next page is asked for with "limit" and "offset"
	it gives up to 2 at a time

a "recipe" is a thing
	it is loaded from "/recipes"${sorts ? SORTS : ""}
	its "title" is text

a "recipe table" is a view
	its "collection" is a collection
	its "order" is a sort:  ${order}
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
  return runWith({}, ...rows)
}

/** `run()`, with its sort and its server's as `spell()` takes them. */
async function runWith(options: Parameters<typeof spell>[1], ...rows: string[]) {
  const { table } = runSpellFiles([{ path: "/T.spell", contents: spell(rows, options) }], { registered: true })(
    "table"
  ) as {
    table: Record<string, unknown>
  }
  const [recipes] = await core.collectionsIn("family_cookbook")
  table.collection = recipes
  return table
}

/** Draw `table` for a while, then what its rows say, and stop drawing it. */
async function drawn(table: object): Promise<string[]> {
  return drawing(table, async (shown) => shown())
}

/** Waits for promises, timers and the page's staged writes. */
async function settled(): Promise<void> {
  for (let turns = 0; turns < 20; turns++) {
    await new Promise((resolve) => setTimeout(resolve, 5))
    core.flush()
    flush()
  }
}

/** Draw `table` for a while, then `during` while it's drawn, given what its rows say now;  then stop drawing it. */
async function drawing<T>(table: object, during: (shown: () => string[]) => Promise<T>): Promise<T> {
  const app = page.document.createElement("div")
  page.document.body.appendChild(app)
  const dispose = render(() => core.drawThing(table) as never, app)
  const shown = () =>
    [...app.querySelectorAll("ui-table > ui-row:not([data-header-row]) > ui-cell")].map(
      (cell) => cell.textContent ?? ""
    )
  try {
    await settled()
    return await during(shown)
  } finally {
    dispose()
    app.remove()
  }
}

/** The list `table`'s drawing draws, its `rows` read as drawn, and its next page read, as its end coming near does. */
async function nextPageOf(table: object): Promise<void> {
  const rows = core.drawnValue(table, "rows", () => (table as { rows: object }).rows)
  const more = morePagesOf(rows)!
  expect(more.hasMorePages).toBe(true)
  await more.readNextPage()
  await settled()
}

describe("a property holding a read of a place, drawn in a table that pages (epic `data-explorer` I18)", () => {
  test("every thing in its collection:  its first page alone as the table opens", async () => {
    const table = await run(`its "rows" is every thing in its collection`)
    const shown = await drawn(table)
    expect(shown).toEqual(["recipe 1", "recipe 2"])
    expect(asked).toEqual(["/recipes?limit=2&offset=0"])
  })

  test("sorted by a sort its place does:  its first page, held as it's drawn, so its next is read as it's drawn", async () => {
    // a sort its server has a name for runs newest first
    const table = await runWith(
      { sorts: true, order: "title, newest first" },
      `its "rows" is every thing in its collection, sorted by the order, matching its searches`
    )
    const shown = await drawing(table, async (shown) => {
      expect(asked).toEqual(["/recipes?order_by=by_title&limit=2&offset=0"])
      await nextPageOf(table)
      return shown()
    })
    expect(asked).toEqual([
      "/recipes?order_by=by_title&limit=2&offset=0",
      "/recipes?order_by=by_title&limit=2&offset=2"
    ])
    expect(shown).toEqual(["recipe 1", "recipe 2"])
  })

  test("sorted by a sort its place can't do:  a page at a time too, what's read sorted here", async () => {
    const table = await runWith(
      { order: "title, newest first" },
      `its "rows" is every thing in its collection, sorted by the order, matching its searches`
    )
    const [first, then] = await drawing(table, async (shown) => {
      const first = shown()
      await nextPageOf(table)
      return [first, shown()]
    })
    expect(first).toEqual(["recipe 2", "recipe 1"])
    // the next page's rows sorted in among them:  the table's first page shows the first 2 of the 4
    expect(then).toEqual(["recipe 4", "recipe 3"])
    expect(asked).toEqual(["/recipes?limit=2&offset=0", "/recipes?limit=2&offset=2"])
  })

  test("matching a search its place can't do:  as before, read whole, to match it here", async () => {
    const table = await run(`its "rows" is every thing in its collection, sorted by the order, matching its searches`)
    table.searches = core.search({ title: "recipe 1" })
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

/**
 * A read a getter that waits starts AFTER a wait, drawn in a table that pages:  held by the getter's value all the
 * same, so its next page is read as it's drawn (`core.waitedSteps()`).
 * - The wait here is the one the compiler puts in:  `the cook id` reads `core.answerOf()`, as another type's getter
 *   that waits has that name.  Before, the read ran with no owner after it, was let go as its first page came, and
 *   its next page was never read.
 */
describe("a read started after a wait, in a getter drawn in a table that pages", () => {
  /** The program:  a table of one cook's recipes;  `waits`, the kitchen's `cook id` waits, sharing the table's name. */
  const program = (waits: boolean) => `family cookbook is a web server at "${HOST}"
	its next page is asked for with "limit" and "offset"
	it gives up to 2 at a time

a "recipe" is a thing
	it is loaded from "/recipes"
	it filters by cook
	its "title" is text
	its "cook" is text

a "kitchen" is a thing
	its "${waits ? "cook id" : "chef id"}" is
		pause for 1 msec
		return "ann"

a "cook table" is a view
	its "cook id" is text
	its "rows" is every recipe where its cook is the cook id
	to draw it
		<for row in its rows as="table" paging="infinite" page-size="2">
			<cell "Title">{row's title}</cell>
		</for>

set table to a new cook table
`

  /** A new run of `program(waits)`, its table showing ann's recipes. */
  async function cooksTable(waits: boolean) {
    const contents = program(waits)
    const { table } = runSpellFiles([{ path: "/T.spell", contents }], { registered: true })("table") as {
      table: Record<string, unknown>
    }
    table.cookId = "ann"
    await core.collectionsIn("family_cookbook")
    return table
  }

  const FIRST = "/recipes?cook=ann&limit=2&offset=0"
  const SECOND = "/recipes?cook=ann&limit=2&offset=2"

  test("its read waits first:  the cook id is read with `core.answerOf()`", () => {
    const { files } = parseSpellProject([{ path: "/T.spell", contents: program(true) }])
    expect(files[0]!.compiled).toContain(`cook: (yield core.answerOf(this, "cookId"))`)
  })

  test("its first page as the table opens, then its next as it's drawn", async () => {
    const table = await cooksTable(true)
    await drawing(table, async () => {
      expect(asked).toEqual([FIRST])
      await nextPageOf(table)
    })
    expect(asked).toEqual([FIRST, SECOND])
  })

  test("the same as a read that doesn't wait", async () => {
    const table = await cooksTable(false)
    await drawing(table, async () => nextPageOf(table))
    expect(asked).toEqual([FIRST, SECOND])
  })
})
