/**
 * How often ONE list is read again, its own line's (`ListPace`), before its place's:  `check it every 30 seconds`,
 * `it is fresh for 10 minutes`, `it never changes`, one step in under its line.
 * - On classes written as compiled spell's are, drawn into a fake page (linkedom), on fake timers.
 */
import { parseHTML } from "linkedom"
import { createRoot, createSignal, flush, getObserver } from "solid-js"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test"

import { useSolid } from "spell/util"
import { core, Place, Thing } from "spell/parser/core"
import { programPlaces } from "spell/parser/core/saved"
import type { PlaceDetails } from "spell/parser/core/placeKinds"
import { MemoryPlace, type ListAnswer, type ListQuery, type PlaceContext } from "spell/places"

/** A place in memory that counts what each collection was asked. */
class CountingPlace extends MemoryPlace {
  asked: Record<string, number> = {}

  list(collection: string, query: ListQuery, context: PlaceContext): Promise<ListAnswer> {
    this.asked[collection] = (this.asked[collection] ?? 0) + 1
    return super.list(collection, query, context)
  }
}

/** A place holding a recipe and a note. */
async function filledPlace(): Promise<CountingPlace> {
  // a place that doesn't push:  only a timer asks it again
  const place = new CountingPlace({ capabilities: { idOf: "id", select: "every field", live: "poll" } })
  await place.apply([
    { kind: "insert", collection: "recipes", id: "r1", fields: { id: "r1", title: "Soup" } },
    { kind: "insert", collection: "notes", id: "n1", fields: { id: "n1", title: "Salt it" } }
  ])
  place.asked = {}
  return place
}

/** The program's classes, as compiled spell writes them, saved in `behind`;  its place's lines are `details`. */
function program(behind: MemoryPlace, details: Partial<PlaceDetails> = {}) {
  core.resetRuntime()
  class Recipe extends Thing {
    static {
      this.declareProp("title", { type: "text" })
    }
    static savedIn = { place: "cookbook", collection: "recipes" }
  }
  class Note extends Thing {
    static {
      this.declareProp("title", { type: "text" })
    }
    static savedIn = { place: "cookbook", collection: "notes" }
  }
  class Cookbook extends Place {
    makePlace() {
      return behind
    }
  }
  core.place(new Cookbook(), { name: "cookbook", ...details })
  return { Recipe, Note }
}

/** Read `Class` inside a computation of its own, as a drawing does:  `stop()` disposes it, as a drawing leaving. */
function readInDrawing(Class: new () => Thing) {
  let stop = () => {}
  const reading = createRoot((dispose) => {
    stop = dispose
    return core.savedThings(Class)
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
beforeEach(() => {
  core.resetRuntime()
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] })
})
afterEach(() => void vi.useRealTimers())

describe("a list's own pace (`ListPace`)", () => {
  test("`check it every 30 seconds` under a list:  read every 30 s;  the rest at the place's 5 minutes", async () => {
    const place = await filledPlace()
    const { Recipe, Note } = program(place, {
      checkedEvery: 300,
      collections: { recipes: { at: "recipes", checkedEvery: 30 }, notes: { at: "notes" } }
    })
    const recipes = readInDrawing(Recipe)
    const notes = readInDrawing(Note)
    await vi.advanceTimersByTimeAsync(10)
    await recipes.reading
    await notes.reading
    await vi.advanceTimersByTimeAsync(95_000)
    expect(place.asked).toEqual({ recipes: 1 + 3, notes: 1 })
    await vi.advanceTimersByTimeAsync(210_000)
    expect(place.asked.notes).toBe(2)
    recipes.stop()
    notes.stop()
  })

  test("`it never changes` under a list:  read once, never again, though its place is checked every 30 s", async () => {
    const place = await filledPlace()
    const { Recipe, Note } = program(place, {
      checkedEvery: 30,
      collections: { recipes: { at: "recipes", neverChanges: true }, notes: { at: "notes" } }
    })
    const recipes = readInDrawing(Recipe)
    const notes = readInDrawing(Note)
    await vi.advanceTimersByTimeAsync(10)
    await recipes.reading
    await vi.advanceTimersByTimeAsync(400_000)
    expect(place.asked.recipes).toBe(1)
    expect(place.asked.notes).toBeGreaterThan(10)

    // read again after it left, before its hold passed:  what it read, with no request
    recipes.stop()
    await vi.advanceTimersByTimeAsync(60_000)
    const again = readInDrawing(Recipe)
    await again.reading
    await vi.advanceTimersByTimeAsync(10)
    expect(place.asked.recipes).toBe(1)
    again.stop()
    notes.stop()
  })

  test("`it is fresh for 10 minutes` under a list:  back within it, no request;  another list asks again", async () => {
    const place = await filledPlace()
    const { Recipe, Note } = program(place, {
      holdFor: 900,
      collections: { recipes: { at: "recipes", freshFor: 600 }, notes: { at: "notes" } }
    })
    for (const Class of [Recipe, Note]) {
      const first = readInDrawing(Class)
      await vi.advanceTimersByTimeAsync(10)
      await first.reading
      first.stop()
    }
    await vi.advanceTimersByTimeAsync(240_000)
    for (const Class of [Recipe, Note]) {
      const again = readInDrawing(Class)
      await again.reading
      await vi.advanceTimersByTimeAsync(10)
      again.stop()
    }
    expect(place.asked).toEqual({ recipes: 1, notes: 2 })
  })

  test("a list under a thing:  its own line's pace, by its address;  any other address, the place's", async () => {
    const place = await filledPlace()
    const { Recipe, Note } = program(place, {
      checkedEvery: 300,
      freshFor: 5,
      listsUnder: { recipes: { notes: "/recipes/{id}/notes", tips: "/recipes/{id}/tips" } },
      listsUnderPace: { recipes: { notes: { neverChanges: true }, tips: { checkedEvery: 30 } } }
    })
    const places = programPlaces()
    const soup = new Recipe()
    places.notePaceUnder(soup as never, "notes", Note as never, "/recipes/r1/notes")
    places.notePaceUnder(soup as never, "tips", Note as never, "/recipes/r1/tips")
    expect(places.paceOf(Note as never, { under: "/recipes/r1/notes" })).toEqual({ neverChanges: true })
    expect(places.paceOf(Note as never, { under: "/recipes/r1/tips" })).toEqual({ checkedEvery: 30, freshFor: 5 })
    expect(places.paceOf(Note as never, { under: "/recipes/r2/notes" })).toEqual({ checkedEvery: 300, freshFor: 5 })
    expect(places.freshFor(Note as never, { under: "/recipes/r1/notes" })).toBe(Infinity)
  })
})
