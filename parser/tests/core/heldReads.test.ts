/**
 * How long a program holds what it read, and how much (epic `data` P59, "How Long It's Held"), on classes written as
 * compiled spell's are, drawn into a fake page (linkedom).
 * - A read's rows are their ids, a Solid store of plain strings, each row's thing looked up as it's drawn (J314).
 * - A long list that only draws keeps at most so many rows' things;  a page let go is read again as it's drawn.
 * - Nothing using a read for its place's hold:  it's let go, and the next read asks again.
 */
import { parseHTML } from "linkedom"
import { createRoot, createSignal, flush, getObserver } from "solid-js"
import { render } from "@solidjs/web"
import h from "@solidjs/h"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test"

import { useSolid } from "spell/util"
import { core, Place, Thing } from "spell/parser/core"
import { morePagesOf, placesOfProgram } from "spell/parser/core/saved"
import { MemoryPlace, type ListAnswer, type ListQuery, type PlaceContext } from "spell/places"

/** A place in memory that pages by 100 and notes where each page asked starts:  `undefined` for the first. */
class PagedPlace extends MemoryPlace {
  asked: (string | undefined)[] = []

  list(collection: string, query: ListQuery, context: PlaceContext): Promise<ListAnswer> {
    this.asked.push(query.page?.at)
    return super.list(collection, { ...query, page: { at: query.page?.at ?? "0", size: 100 } }, context)
  }
}

/** A place holding `count` recipes, ids `r0` up. */
async function recipesPlace(count: number): Promise<PagedPlace> {
  const place = new PagedPlace({
    capabilities: { idOf: "id", select: "every field", filter: "every field", sort: "every field" }
  })
  await place.apply(
    Array.from({ length: count }, (_, at) => ({
      kind: "insert" as const,
      collection: "recipes",
      id: `r${at}`,
      fields: { id: `r${at}`, title: `Recipe ${at}` }
    }))
  )
  place.asked = []
  return place
}

/** The program's one class, as compiled spell writes it, saved in `behind`;  its place's lines are `details`. */
function program(behind: MemoryPlace, details: { holdFor?: number; freshFor?: number } = {}) {
  core.resetRuntime()
  class Recipe extends Thing {
    static {
      this.declareProp("title", { type: "text" })
    }
    get title() {
      return this.getProp("title") as string
    }
    set title(value) {
      this.setProp("title", value)
    }
    static savedIn = { place: "cookbook", collection: "recipes" }
  }
  class Cookbook extends Place {
    makePlace() {
      return behind
    }
  }
  core.place(new Cookbook(), { name: "cookbook", ...details })
  return { Recipe }
}

/** Waits for promises, timers and the page's staged writes. */
async function settled(): Promise<void> {
  for (let turns = 0; turns < 5; turns++) {
    await new Promise((resolve) => setTimeout(resolve, 5))
    core.flush()
    flush()
  }
}

/** Read `Recipe` inside a computation of its own, as a drawing does:  `stop()` disposes it, as a drawing leaving. */
function readInDrawing(Recipe: new () => Thing, how?: "as drawn") {
  let stop = () => {}
  const reading = createRoot((dispose) => {
    stop = dispose
    return core.savedThings(Recipe, {}, how)
  })
  return { reading, stop: () => stop() }
}

let page: ReturnType<typeof parseHTML>

beforeAll(() => {
  page = parseHTML("<!doctype html><html><head></head><body></body></html>")
  for (const name of ["window", "document", "Node", "Element", "HTMLElement", "Event", "CustomEvent"]) {
    vi.stubGlobal(name, page[name as keyof typeof page])
  }
  useSolid({ createSignal, getObserver, flush })
})

afterAll(() => void vi.unstubAllGlobals())
beforeEach(() => core.resetRuntime())

describe("a read's rows as ids (J314)", () => {
  test("a list of 1,000 drawn:  its first page drawn, one page read", async () => {
    const place = await recipesPlace(1000)
    const { Recipe } = program(place)
    const element = page.document.createElement("div")
    page.document.body.append(element)
    const dispose = render(
      () =>
        core.drawRead(
          async () => await core.savedThings(Recipe, {}, "as drawn"),
          (recipe: Thing) => h("p", {}, () => (recipe as unknown as { title: string }).title) as never
        ) as never,
      element
    )
    try {
      await settled()
      const rows = [...element.querySelectorAll("p")]
      // under node every row of what's read is drawn (no `IntersectionObserver`);  in a page, 24
      expect(rows).toHaveLength(100)
      expect(rows[0]!.textContent).toBe("Recipe 0")
      expect(place.asked).toEqual([undefined])
    } finally {
      dispose()
      element.remove()
    }
  })

  test("a read that only draws leaves its list's items for whoever reads them:  then they're all there", async () => {
    const place = await recipesPlace(250)
    const { Recipe } = program(place)
    const { reading, stop } = readInDrawing(Recipe, "as drawn")
    const list = await reading
    expect(list.items).toHaveLength(100)
    await morePagesOf(list)!.readNextPage()
    expect(list.items).toHaveLength(200)
    stop()
  })
})

describe("a long list that only draws keeps so many rows (epic `data` P59)", () => {
  afterEach(() => void vi.unstubAllGlobals())

  test("past this device's rows, a page nothing draws is let go, and read again as one of its rows is drawn", async () => {
    // a device that says it has 2 GB:  500 rows a list
    vi.stubGlobal("navigator", { deviceMemory: 2 })
    for (const name of ["window", "document", "Node", "Element", "HTMLElement", "Event", "CustomEvent"]) {
      vi.stubGlobal(name, page[name as keyof typeof page])
    }
    const place = await recipesPlace(2000)
    const { Recipe } = program(place)
    const { reading, stop } = readInDrawing(Recipe, "as drawn")
    const list = await reading
    const more = morePagesOf(list)!
    for (let pages = 1; pages < 20; pages++) await more.readNextPage()
    expect(place.asked).toHaveLength(20)
    const places = placesOfProgram()!
    expect(places.cache.heldCount("Recipe")).toBeLessThanOrEqual(500 + 100)

    // a row of a page that was let go, drawn:  its page is read again, and it draws
    const element = page.document.createElement("div")
    page.document.body.append(element)
    const dispose = render(
      () =>
        core.drawRead(
          () => list,
          (recipe: Thing) => h("p", {}, () => (recipe as unknown as { title: string }).title) as never
        ) as never,
      element
    )
    try {
      await settled()
      // the pages let go, read again:  those its place still had to hand answered from memory, the rest asked
      expect(place.asked.length).toBeGreaterThan(20)
      const texts = [...element.querySelectorAll("p")].map((row) => row.textContent)
      expect(texts).toHaveLength(2000)
      expect([texts[0], texts[150], texts[1999]]).toEqual(["Recipe 0", "Recipe 150", "Recipe 1999"])
    } finally {
      dispose()
      element.remove()
      stop()
    }
  })
})

describe("how long a place holds what it read (epic `data` P59)", () => {
  afterEach(() => void vi.useRealTimers())

  test("nothing uses it for its hold:  its rows leave memory, and the next read asks again", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] })
    const place = await recipesPlace(3)
    const { Recipe } = program(place, { holdFor: 300 })
    const first = readInDrawing(Recipe)
    await vi.advanceTimersByTimeAsync(10)
    expect((await first.reading).items).toHaveLength(3)
    first.stop()
    await vi.advanceTimersByTimeAsync(10)
    const places = placesOfProgram()!
    expect(places.cache.heldCount("Recipe")).toBe(3)

    await vi.advanceTimersByTimeAsync(301_000)
    expect(places.cache.heldCount("Recipe")).toBe(0)
    const asked = place.asked.length
    const again = readInDrawing(Recipe)
    await vi.advanceTimersByTimeAsync(10)
    expect((await again.reading).items).toHaveLength(3)
    expect(place.asked.length).toBe(asked + 1)
    again.stop()
  })

  test("back before its hold passed:  the same list, what it had showing, and its place asked again", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] })
    const place = await recipesPlace(3)
    const { Recipe } = program(place, { holdFor: 300 })
    const first = readInDrawing(Recipe)
    await vi.advanceTimersByTimeAsync(10)
    const list = await first.reading
    first.stop()
    await vi.advanceTimersByTimeAsync(240_000)
    const asked = place.asked.length
    expect(list.items).toHaveLength(3)
    const again = readInDrawing(Recipe)
    await vi.advanceTimersByTimeAsync(10)
    expect(await again.reading).toBe(list)
    expect(place.asked.length).toBe(asked + 1)
    again.stop()
  })

  test("`it is fresh for 5 minutes`:  back within it, no request at all", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] })
    const place = await recipesPlace(3)
    const { Recipe } = program(place, { holdFor: 600, freshFor: 300 })
    const first = readInDrawing(Recipe)
    await vi.advanceTimersByTimeAsync(10)
    await first.reading
    first.stop()
    await vi.advanceTimersByTimeAsync(240_000)
    const asked = place.asked.length
    const again = readInDrawing(Recipe)
    await again.reading
    await vi.advanceTimersByTimeAsync(10)
    expect(place.asked.length).toBe(asked)
    again.stop()
  })

  test("a thing with a change waiting to go out is kept", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] })
    const place = await recipesPlace(3)
    const { Recipe } = program(place, { holdFor: 300 })
    const first = readInDrawing(Recipe)
    await vi.advanceTimersByTimeAsync(10)
    const [soup] = (await first.reading).items as unknown as { title: string }[]
    // the place answers nothing for now:  the change waits
    vi.spyOn(place, "apply").mockImplementation(() => new Promise(() => {}))
    soup!.title = "Stew"
    first.stop()
    await vi.advanceTimersByTimeAsync(301_000)
    expect(placesOfProgram()!.cache.heldCount("Recipe")).toBe(1)
  })
})

describe("told changes, once a frame (epic `data` P59)", () => {
  /** Tell the program `rows` changed and `removed` went, as a place that announces does. */
  function tell(rows: { id: string; title: string }[], removed: string[] = []) {
    placesOfProgram()!.tellRows({
      placeName: "cookbook",
      collection: "recipes",
      type: "Recipe",
      idField: "id",
      rows,
      removed,
      isElsewhere: true
    })
  }

  test("500 changes in a moment are one change to the list:  a new row joins, a removed one goes", async () => {
    const place = await recipesPlace(3)
    const { Recipe } = program(place)
    const { reading, stop } = readInDrawing(Recipe)
    const list = await reading
    const ids = () => (list.items as unknown as { id: string }[]).map((recipe) => recipe.id)
    const before = list.items
    for (let at = 0; at < 500; at++) tell([{ id: `n${at % 5}`, title: `New ${at}` }])
    tell([], ["r1"])
    // nothing yet:  they wait for the frame, merged
    expect(list.items).toBe(before)
    await settled()
    expect(ids()).toEqual(["r0", "r2", "n0", "n1", "n2", "n3", "n4"])
    expect((list.items as unknown as { title: string }[]).at(-1)!.title).toBe("New 499")
    stop()
  })

  test("past `MOST_CHANGES_WAITING` different things:  they're dropped, and the list is read again", async () => {
    const place = await recipesPlace(3)
    const { Recipe } = program(place)
    const { reading, stop } = readInDrawing(Recipe)
    await reading
    const asked = place.asked.length
    tell(Array.from({ length: 1001 }, (_, at) => ({ id: `n${at}`, title: `New ${at}` })))
    await settled()
    expect(place.asked.length).toBe(asked + 1)
    expect((await reading).items).toHaveLength(3)
    stop()
  })
})
