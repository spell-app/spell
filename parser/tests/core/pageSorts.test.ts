import { parseHTML } from "linkedom"
import { flush, createSignal, getObserver } from "solid-js"
import { render } from "@solidjs/web"
import { afterAll, beforeAll, describe, expect, test, vi } from "vite-plus/test"

import { useSolid } from "spell/util"
import { core } from "spell/parser/core"
import { listenForTableSorts } from "spell/parser/core/ui"
import { registerTestComponentPack, runSpellFiles } from "spell/parser/spell/test"

/**
 * A sort a page holds, and a read sorted by it:  compiled spell, on `core`, against a fake web server, drawn into a
 * fake page (linkedom).
 * - The server sorts measurements newest first by their end time only, by its own name for it, `recency`.
 * - A sort it can't do is done here, over the first rows read:  no more are read.
 * - A table's header click sets the sort (`listenForTableSorts()`), and the read asks again.
 */

const SERVER = `lab is a web server at "https://lab.test"
	it is read only

a "measurement" is a thing
	it is loaded from "/measurements"
	it sorts with "order_by"
	it can be sorted by:
		- "completion" as "recency", by end time
	its "name" is text
	its "end time" is a number
`

/** The server's rows, in its own order:  newest first when asked for `recency`. */
const ROWS = [
  { id: "1", name: "bravo", end_time: 1 },
  { id: "2", name: "charlie", end_time: 3 },
  { id: "3", name: "alpha", end_time: 2 },
  { id: "4", name: "delta", end_time: 4 }
]

/** Waits for promises, timers and the page's staged writes. */
async function settled(): Promise<void> {
  for (let turns = 0; turns < 20; turns++) {
    await new Promise((resolve) => setTimeout(resolve, 10))
    core.flush()
    flush()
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

/** The screen drawn, what it shows, and what the server was asked. */
async function drawnScreen() {
  const asked: string[] = []
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = new URL(`${input instanceof Request ? input.url : input}`)
    asked.push(`${url.pathname}${url.search}`)
    const rows =
      url.searchParams.get("order_by") === "recency" ? [...ROWS].sort((a, b) => b.end_time - a.end_time) : ROWS
    const size = Number(url.searchParams.get("limit") ?? url.searchParams.get("per_page") ?? rows.length)
    return Response.json(rows.slice(0, size))
  })
  core.resetRuntime()
  const contents = `${SERVER}
a "lab screen" is a view
	its "order" is a sort:  completion, newest first
	its "rows" is the first 3 measurements sorted by the order
	to draw it
		<for measurement in its rows><text>{its name};</text></for>

set screen to a new lab screen
`
  const { screen } = runSpellFiles([{ path: "/T.spell", contents }], { registered: true })("screen") as {
    screen: { order: unknown }
  }
  const element = page.document.createElement("div")
  page.document.body.appendChild(element)
  const dispose = render(() => core.drawThing(screen) as never, element)
  await settled()
  const shown = () => element.textContent?.replace(/\s+/g, " ").trim() ?? ""
  return { screen, asked, shown, dispose: () => (dispose(), element.remove()) }
}

describe("a read sorted by a sort a page holds", () => {
  test("a sort its server names, the way it runs:  asked of the server", async () => {
    const { asked, shown, dispose } = await drawnScreen()
    try {
      expect(asked).toHaveLength(1)
      expect(asked[0]).toContain("order_by=recency")
      expect(shown()).toBe("delta;charlie;alpha;")
    } finally {
      dispose()
    }
  })

  test("the other way round:  its first 3 that way, turned round;  a field it can't sort:  its first 3 read, sorted here", async () => {
    const { screen, asked, shown, dispose } = await drawnScreen()
    try {
      screen.order = core.sort("completion")
      await settled()
      // a list that doesn't count its things can't be read from its end:  the newest 3, oldest first
      expect(asked.at(-1)).toContain("order_by=recency")
      expect(shown()).toBe("alpha;charlie;delta;")
      screen.order = core.sort("name", true)
      await settled()
      expect(asked.at(-1)).not.toContain("order_by")
      expect(shown()).toBe("charlie;bravo;alpha;")
    } finally {
      dispose()
    }
  })

  test("a header click:  the next sort written into the page, and the read asks again", async () => {
    const { screen, asked, shown, dispose } = await drawnScreen()
    const app = page.document.createElement("div")
    const stop = listenForTableSorts(app as unknown as HTMLElement)
    const table = page.document.createElement("ui-table") as unknown as HTMLElement & { sort?: unknown }
    app.appendChild(table)
    const click = (key: string) => {
      table.sort = core.sortShown(screen, "order")
      const event = new page.CustomEvent("ui-sorting", { detail: { key }, bubbles: true, cancelable: true })
      table.dispatchEvent(event)
      return event
    }
    try {
      // the sorted header again:  the other way round
      expect(click("completion").defaultPrevented).toBe(true)
      expect(screen.order).toEqual({ by: "completion", descending: false })
      await settled()
      expect(shown()).toBe("alpha;charlie;delta;")
      // another, which the server can't sort:  oldest first
      click("name")
      expect(screen.order).toEqual({ by: "name", descending: false })
      // back to the one it sorts newest first only:  that way round first
      click("completion")
      expect(screen.order).toEqual({ by: "completion", descending: true })
      await settled()
      expect(asked.at(-1)).toContain("order_by=recency")
      expect(shown()).toBe("delta;charlie;alpha;")
    } finally {
      stop()
      dispose()
    }
  })
})

describe("a table a <for> draws, showing the sort a page holds", () => {
  /** `<for ... as="table" sortable sort="the order">`, drawn:  its table, its header row's cells, and what was asked. */
  async function drawnTable() {
    const asked: string[] = []
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = new URL(`${input instanceof Request ? input.url : input}`)
      asked.push(`${url.pathname}${url.search}`)
      const recency = url.searchParams.get("order_by") === "recency"
      return Response.json(recency ? [...ROWS].sort((a, b) => b.end_time - a.end_time) : ROWS)
    })
    core.resetRuntime()
    const contents = `${SERVER}
a "lab screen" is a view
	its "order" is a sort:  name
	its "rows" is every measurement sorted by the order
	to draw it
		<for measurement in its rows as="table" sortable sort="the order">
			<cell "Name" sort="name" align="right"><text>{its name};</text></cell>
			<cell "Ended" sort="end time" columns="2" vertical-align="top"><text>{its end time}</text></cell>
			<cell "Notes"><text>-</text></cell>
		</for>

set screen to a new lab screen
`
    const { screen } = runSpellFiles([{ path: "/T.spell", contents }], { registered: true })("screen") as {
      screen: { order: unknown }
    }
    const app = page.document.createElement("div")
    page.document.body.appendChild(app)
    const stop = listenForTableSorts(app as unknown as HTMLElement)
    const dispose = render(() => core.drawThing(screen) as never, app)
    await settled()
    const table = app.querySelector("ui-table") as unknown as HTMLElement & { sort?: unknown }
    const heads = [...app.querySelectorAll("ui-table > [data-header-row] > ui-cell")]
    const names = () =>
      [...app.querySelectorAll("ui-table > ui-row:not([data-header-row]) > ui-cell:first-child")].map((cell) =>
        cell.textContent?.trim()
      )
    return { screen, table, heads, names, asked, dispose: () => (stop(), dispose(), app.remove()) }
  }

  test("its header cells carry each column's sort, columns and alignment", async () => {
    const { heads, dispose } = await drawnTable()
    try {
      expect(heads.map((head) => head.textContent)).toEqual(["Name", "Ended", "Notes"])
      expect(heads.map((head) => head.getAttribute("sort"))).toEqual(["name", "end time", null])
      expect(heads[0]!.getAttribute("align")).toBe("right")
      expect(heads[1]!.getAttribute("columns")).toBe("2")
      expect(heads[1]!.getAttribute("vertical-align")).toBe("top")
    } finally {
      dispose()
    }
  })

  test("a header click asks for its column's sort:  written into the page, and the read asks again", async () => {
    const { screen, table, heads, names, asked, dispose } = await drawnTable()
    // what Spell UI's table sends as a header is clicked:  its `sort`, else its `data-key` (`TableSort.key()`)
    const click = (head: Element) => {
      const key = head.getAttribute("sort") ?? head.getAttribute("data-key") ?? undefined
      const event = new page.CustomEvent("ui-sorting", { detail: { key }, bubbles: true, cancelable: true })
      table.dispatchEvent(event)
      return event
    }
    try {
      expect(names()).toEqual(["alpha;", "bravo;", "charlie;", "delta;"])
      const reads = asked.length
      expect(click(heads[1]!).defaultPrevented).toBe(true)
      // the server sorts by end time newest first only (its `completion`):  that way round first
      expect(screen.order).toEqual({ by: "end time", descending: true })
      await settled()
      expect(asked.slice(reads)).toEqual(["/measurements?order_by=recency"])
      expect(names()).toEqual(["delta;", "charlie;", "alpha;", "bravo;"])
    } finally {
      dispose()
    }
  })
})

describe("a sort a page holds, by itself", () => {
  test("`core.sort()`:  frozen, smallest first unless it says", () => {
    expect(core.sort("name")).toEqual({ by: "name", descending: false })
    expect(Object.isFrozen(core.sort("name", true))).toBe(true)
  })

  test("`core.sortedByValue()`:  a list kept here, by the field its words name", () => {
    const rows = [{ endTime: 2 }, { endTime: 1 }, { endTime: undefined }, { endTime: 3 }]
    expect(core.sortedByValue(rows, core.sort("end time", true), "endTime")).toEqual([
      { endTime: 3 },
      { endTime: 2 },
      { endTime: 1 },
      { endTime: undefined }
    ])
    expect(core.sortedByValue(rows, undefined)).toBe(rows)
  })

  test("`core.sortedByValue()`:  by a worked-out property of two words, `last outcome`, as compiled code names it", () => {
    const contents = `a "run" is a thing
	its "name" is text
	its "outcomes" is a list of text
	its "last outcome" is
		the last item in its outcomes
`
    const { Run } = runSpellFiles([{ path: "/R.spell", contents }])("Run") as {
      Run: new () => { name: string; outcomes: string[]; lastOutcome: unknown }
    }
    const runs = [
      ["b", ["ok", "failed"]],
      ["a", ["passed"]],
      ["c", ["completed"]]
    ].map(([name, outcomes]) => {
      const run = new Run()
      run.name = name as string
      for (const outcome of outcomes as string[]) core.append(run.outcomes, outcome)
      return run
    })
    expect(runs.map((run) => run.lastOutcome)).toEqual(["failed", "passed", "completed"])
    const sorted = core.sortedByValue(runs, core.sort("last outcome"))
    expect(sorted.map((run) => run.name)).toEqual(["c", "b", "a"])
  })

  test("`core.nextSort()`:  the same flips, another starts smallest first when nothing says otherwise", () => {
    expect(core.nextSort(core.sort("name"), "name")).toEqual({ by: "name", descending: true })
    expect(core.nextSort(core.sort("name", true), "date")).toEqual({ by: "date", descending: false })
  })
})

describe("a read of a paged server sorted by a sort a page holds", () => {
  /** 200 rows, served 20 at a time by `limit` and `offset`, newest first when asked for `created_at`. */
  const PAGED = `lab is a web server at "https://lab.test"
	it is read only
	it gives up to 20 at a time
	its next page is asked for with "limit" and "offset"

a "measurement" is a thing
	it is loaded from "/measurements"
	it sorts with "order_by"
	it can be sorted by:
		- "created at" as "created_at"
	it searches names with "search"
	its "name" is text
	its "created at" is a number
`
  const MANY = Array.from({ length: 200 }, (_, at) => ({ id: `${at + 1}`, name: `m${at + 1}`, created_at: at + 1 }))

  /** `rows` read on a screen whose `measurement order` is `created at, newest first`:  what the server was asked. */
  async function pagedScreen(rows: string) {
    const asked: string[] = []
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = new URL(`${input instanceof Request ? input.url : input}`)
      asked.push(`${url.pathname}${url.search}`)
      const search = url.searchParams.get("search") ?? ""
      let all = MANY.filter((row) => row.name.includes(search))
      if (url.searchParams.get("order_by") === "created_at") all = [...all].sort((a, b) => b.created_at - a.created_at)
      const offset = Number(url.searchParams.get("offset") ?? 0)
      const limit = Number(url.searchParams.get("limit") ?? 20)
      return Response.json(all.slice(offset, offset + limit))
    })
    core.resetRuntime()
    const contents = `${PAGED}
a "lab screen" is a view
	its "search" is text
	its "measurement order" is a sort:  created at, newest first
	its "rows" is ${rows}
	to draw it
		<for measurement in its rows><text>{its name};</text></for>

set screen to a new lab screen
`
    const { screen } = runSpellFiles([{ path: "/T.spell", contents }], { registered: true })("screen") as {
      screen: Record<string, unknown>
    }
    const element = page.document.createElement("div")
    page.document.body.appendChild(element)
    const dispose = render(() => core.drawThing(screen) as never, element)
    await settled()
    const shown = () => element.textContent?.replace(/\s+/g, " ").trim().split(";").filter(Boolean) ?? []
    return { screen, asked, shown, dispose: () => (dispose(), element.remove()) }
  }

  test("its first 50 where its name includes the search:  three pages asked, sorted by the server, no more", async () => {
    const { asked, shown, dispose } = await pagedScreen(
      "the first 50 measurements where its name includes the search sorted by the measurement order"
    )
    try {
      expect(shown()).toHaveLength(50)
      expect(shown()[0]).toBe("m200")
      expect(asked).toEqual([
        "/measurements?order_by=created_at&limit=20&offset=0",
        "/measurements?order_by=created_at&limit=20&offset=20",
        "/measurements?order_by=created_at&limit=20&offset=40"
      ])
    } finally {
      dispose()
    }
  })

  test("a sort it can't do:  its first three pages read, and their first 50 sorted here", async () => {
    const { screen, asked, shown, dispose } = await pagedScreen(
      "the first 50 measurements where its name includes the search sorted by the measurement order"
    )
    try {
      asked.length = 0
      screen.measurementOrder = core.sort("name", true)
      await settled()
      expect(asked).toEqual([
        "/measurements?limit=20&offset=0",
        "/measurements?limit=20&offset=20",
        "/measurements?limit=20&offset=40"
      ])
      // m1 ... m50, by name, last first
      expect(shown()[0]).toBe("m9")
      expect(shown()).toHaveLength(50)
    } finally {
      dispose()
    }
  })

  test("its first 50:  one page of 50 asked", async () => {
    const { asked, shown, dispose } = await pagedScreen("the first 50 measurements sorted by the measurement order")
    try {
      expect(shown()).toHaveLength(50)
      expect(shown()[0]).toBe("m200")
      expect(asked).toEqual(["/measurements?order_by=created_at&limit=50&offset=0"])
    } finally {
      dispose()
    }
  })
})

describe("a read sorted the way its place can't, from a list that counts its things and pages by offset", () => {
  /**
   * 200 rows, newest first when asked for `created_at`, its only way round;  answered `{ items, total }` by `limit` and
   * `offset`.  `most` caps a page;  `added` rows join at the newest end after the first request.
   */
  const COUNTED = `lab is a web server at "https://lab.test"
	it is read only
	it gives up to 20 at a time
	its next page is asked for with "limit" and "offset"

a "measurement" is a thing
	it is loaded from "/measurements"
	it sorts with "order_by"
	it can be sorted by:
		- "created at" as "created_at"
	it searches names with "search"
	its "name" is text
	its "created at" is a number
`
  /** `settled()`, past a search's typing pause and a few requests in turn. */
  const longSettled = async () => {
    for (let times = 0; times < 4; times++) await settled()
  }
  const rowsUpTo = (last: number) =>
    Array.from({ length: last }, (_, at) => ({ id: `${at + 1}`, name: `m${at + 1}`, created_at: at + 1 }))

  /** `rows` on a screen sorted `created at`, newest first;  the server's answers, and what it was asked. */
  async function countedScreen(
    rows: string,
    { most = Infinity, added = 0, counts = true }: { most?: number; added?: number; counts?: boolean } = {}
  ) {
    const asked: string[] = []
    let requests = 0
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = new URL(`${input instanceof Request ? input.url : input}`)
      asked.push(`${url.pathname}${url.search}`)
      const search = url.searchParams.get("search") ?? ""
      const held = rowsUpTo(++requests > 1 ? 200 + added : 200)
      let all = held.filter((row) => row.name.includes(search))
      if (url.searchParams.get("order_by") === "created_at") all = [...all].sort((a, b) => b.created_at - a.created_at)
      const offset = Number(url.searchParams.get("offset") ?? 0)
      const limit = Math.min(Number(url.searchParams.get("limit") ?? 20), most)
      const items = all.slice(offset, offset + limit)
      return Response.json(counts ? { items, total: all.length } : items)
    })
    core.resetRuntime()
    const contents = `${COUNTED}
a "lab screen" is a view
	its "search" is text
	its "measurement order" is a sort:  created at, newest first
	its "rows" is ${rows}
	its "held" is the total rows
	to draw it
		<for measurement in its rows><text>{its name};</text></for>

set screen to a new lab screen
`
    const { screen } = runSpellFiles([{ path: "/T.spell", contents }], { registered: true })("screen") as {
      screen: Record<string, unknown>
    }
    const element = page.document.createElement("div")
    page.document.body.appendChild(element)
    const dispose = render(() => core.drawThing(screen) as never, element)
    await settled()
    const shown = () => element.textContent?.replace(/\s+/g, " ").trim().split(";").filter(Boolean) ?? []
    /** Sorts it oldest first:  what's asked from then on. */
    const oldestFirst = async () => {
      asked.length = 0
      screen.measurementOrder = core.sort("created at")
      await longSettled()
      return asked
    }
    return { screen, asked, shown, oldestFirst, dispose: () => (dispose(), element.remove()) }
  }

  const FIRST_50 = "the first 50 measurements sorted by the measurement order"
  const FIRST_50_FOUND = "the first 50 measurements where its name includes the search, sorted by the measurement order"
  const OLDEST_50 = rowsUpTo(50).map((row) => row.name)

  test("its first 50, oldest first:  its count off the newest 50 it read already, then its last 50, turned round", async () => {
    const { asked, shown, oldestFirst, dispose } = await countedScreen(FIRST_50)
    try {
      expect(asked).toEqual(["/measurements?order_by=created_at&limit=50&offset=0"])
      expect(await oldestFirst()).toEqual(["/measurements?order_by=created_at&limit=50&offset=150"])
      expect(shown()).toEqual(OLDEST_50)
    } finally {
      dispose()
    }
  })

  test("its first 50 where its name includes the search:  the same, the search sent with each", async () => {
    const { screen, shown, oldestFirst, dispose } = await countedScreen(FIRST_50_FOUND)
    try {
      expect(await oldestFirst()).toEqual([
        "/measurements?order_by=created_at&limit=50&offset=0",
        "/measurements?order_by=created_at&limit=50&offset=150"
      ])
      expect(shown()).toEqual(OLDEST_50)
      expect(screen.held).toBe(200)
      // `m1` is in 111 names:  the oldest 50 of them, m1, m10 ... m19, m100 ... m138
      screen.search = "m1"
      await longSettled()
      const names = ["m1", ...Array.from({ length: 10 }, (_, at) => `m${10 + at}`)]
      expect(shown()).toEqual([...names, ...Array.from({ length: 39 }, (_, at) => `m${100 + at}`)])
    } finally {
      dispose()
    }
  })

  test("no more than it asks for:  one request, turned round", async () => {
    const { screen, asked, shown, dispose } = await countedScreen(FIRST_50_FOUND)
    try {
      screen.search = "m19"
      await longSettled()
      asked.length = 0
      screen.measurementOrder = core.sort("created at")
      await longSettled()
      expect(asked).toEqual(["/measurements?search=m19&order_by=created_at&limit=50&offset=0"])
      expect(shown()).toEqual(["m19", ...Array.from({ length: 10 }, (_, at) => `m${190 + at}`)])
    } finally {
      dispose()
    }
  })

  test("a server giving fewer than asked:  its pages back from the end, that size, until it has 50", async () => {
    const { shown, oldestFirst, dispose } = await countedScreen(FIRST_50, { most: 20 })
    try {
      // the newest 50 asked for first gave 20
      expect(await oldestFirst()).toEqual([
        "/measurements?order_by=created_at&limit=20&offset=180",
        "/measurements?order_by=created_at&limit=20&offset=160",
        "/measurements?order_by=created_at&limit=20&offset=140"
      ])
      expect(shown()).toEqual(OLDEST_50)
    } finally {
      dispose()
    }
  })

  test("its count changed between the reads:  its last 50 asked again, once, at the new count", async () => {
    const { shown, oldestFirst, dispose } = await countedScreen(FIRST_50, { added: 3 })
    try {
      expect(await oldestFirst()).toEqual([
        "/measurements?order_by=created_at&limit=50&offset=150",
        "/measurements?order_by=created_at&limit=50&offset=153"
      ])
      expect(shown()).toEqual(OLDEST_50)
    } finally {
      dispose()
    }
  })

  test("a list that doesn't count:  as before, the first 50 it gives, turned round", async () => {
    const { shown, oldestFirst, dispose } = await countedScreen(FIRST_50, { counts: false })
    try {
      // the newest 50, read already
      expect(await oldestFirst()).toEqual([])
      expect(shown()).toEqual(rowsUpTo(200).slice(150).map((row) => row.name))
    } finally {
      dispose()
    }
  })
})
