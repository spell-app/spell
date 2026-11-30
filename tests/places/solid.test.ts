import {
  Errored,
  Loading,
  affects,
  createMemo,
  createRoot,
  flush,
  isPending,
  refresh,
  resolve,
  untrack,
  type Accessor
} from "solid-js"
import solidH from "@solidjs/h"
import { render, type JSX } from "@solidjs/web"
import { afterEach, describe, expect, test, vi } from "vite-plus/test"

import { flushTrackers } from "spell/util/reactive"
import { MemoryPlace, Places, type PlaceRow } from "spell/places"
import { createConflicts, createPending, createPlace, inOneGo, type PlaceValue } from "spell/places/solid"
import { SolidDiagnostics } from "spell/test-helpers/SolidDiagnostics"

import { HeldPlace, TroubledPlace } from "./fakePlaces"

// Every test here fails if Solid warns in it
SolidDiagnostics.watchEveryTest()

/** Solid's `h()`, as the parser's core calls it:  no JSX here, as the project has no Solid plugin. */
const h = solidH as unknown as (...args: unknown[]) => JSX.Element

/** What to read, every test:  the cookbook's recipes, cached as `Recipe`. */
const RECIPES = { placeName: "cookbook", collection: "recipes", type: "Recipe" }

let dispose: (() => void) | undefined
afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.replaceChildren()
})

/** Settle what's waiting:  the answer's promises, then Solid's and the trackers' queues. */
async function settled() {
  for (let i = 0; i < 3; i++) await new Promise((done) => setTimeout(done, 0))
  flushTrackers()
  flush()
}

/****************
 * ### A plain Solid component reading a place
 * Its titles, under `<Loading>` and `<Errored>`, and a line saying when a refresh is under way.
 ****************/
function mountRecipes(places: Places) {
  let recipes!: PlaceValue
  const host = document.createElement("div")
  document.body.append(host)
  function RecipeList() {
    recipes = createPlace(places, () => RECIPES)
    return h(
      "div",
      null,
      h("p", { class: "busy" }, () => (isPending(() => recipes()) ? "refreshing" : "")),
      h("ul", null, () => recipes().map((recipe: PlaceRow) => h("li", null, () => String(recipe.title))))
    )
  }
  // The boundaries called as functions, each child read once, as Spell UI's `UIComponent.mount()` does:
  // through `h()`, a child function is a getter, read again on each look, which makes the list again each time
  dispose = render(
    () =>
      Errored({
        fallback: (error: Accessor<unknown>) => h("p", { class: "error" }, () => (error() as Error).message),
        get children() {
          return Loading({
            fallback: h("p", { class: "loading" }, "Loading"),
            get children() {
              return untrack(RecipeList)
            }
          })
        }
      }),
    host
  )
  flush()
  return { host, recipes: () => recipes }
}

const titlesIn = (host: Element) => [...host.querySelectorAll("li")].map((li) => li.textContent)

describe("createPlace() reading, in a plain Solid component", () => {
  test("shows Loading until the place answers, then the rows", async () => {
    const place = new HeldPlace()
    const { host } = mountRecipes(new Places().add("cookbook", place))
    expect(host.querySelector(".loading")?.textContent).toBe("Loading")
    expect(place.asks).toHaveLength(1)

    place.asks[0]!.answer({ rows: [{ id: "r-1", title: "Soup" }] })
    await settled()
    expect(host.querySelector(".loading")).toBeNull()
    expect(titlesIn(host)).toEqual(["Soup"])
  })

  test("refresh() asks the place again, the old rows still showing;  pending meanwhile, as affects() says", async () => {
    const place = new HeldPlace()
    const { host, recipes } = mountRecipes(new Places().add("cookbook", place))
    place.asks[0]!.answer({ rows: [{ id: "r-1", title: "Soup" }] })
    await settled()

    // Solid's refresh is quiet on its own:  `affects()` makes it read as pending until it lands
    affects(recipes())
    void refresh(recipes())
    await settled()
    expect(place.asks).toHaveLength(2)
    expect(host.querySelector(".busy")?.textContent).toBe("refreshing")
    expect(titlesIn(host)).toEqual(["Soup"])

    place.asks[1]!.answer({
      rows: [
        { id: "r-1", title: "Stew" },
        { id: "r-2", title: "Bread" }
      ]
    })
    await settled()
    expect(host.querySelector(".busy")?.textContent).toBe("")
    expect(titlesIn(host)).toEqual(["Stew", "Bread"])
    expect(place.asks).toHaveLength(2)
  })

  test("a refresh that fails keeps the rows, and the read says why", async () => {
    const place = new HeldPlace()
    const { host, recipes } = mountRecipes(new Places().add("cookbook", place))
    place.asks[0]!.answer({ rows: [{ id: "r-1", title: "Soup" }] })
    await settled()

    void refresh(recipes())
    await settled()
    place.asks[1]!.fail(new Error("the place is down"))
    await settled()
    expect(titlesIn(host)).toEqual(["Soup"])
    expect(host.querySelector(".error")).toBeNull()
    expect(recipes().result().status).toBe("couldn't update")
    expect(recipes().result().loadError?.message).toBe("the place is down")
  })

  test("a first read that fails shows the error boundary", async () => {
    const place = new HeldPlace()
    const { host } = mountRecipes(new Places().add("cookbook", place))
    place.asks[0]!.fail(new Error("the place is down"))
    await settled()
    expect(host.querySelector(".error")?.textContent).toBe("the place is down")
  })

  test("another place put behind the name shows its rows, with no refresh", async () => {
    const place = new HeldPlace()
    const places = new Places().add("cookbook", place)
    const { host } = mountRecipes(places)
    place.asks[0]!.answer({ rows: [{ id: "r-1", title: "Soup" }] })
    await settled()

    await places.useInstead(
      "cookbook",
      new MemoryPlace({ collections: { recipes: [{ id: "s-1", title: "Sample pie" }] } })
    )
    await settled()
    expect(titlesIn(host)).toEqual(["Sample pie"])
    expect(place.asks).toHaveLength(1)
  })

  test("a row's field changing in the cache redraws its title alone, no request", async () => {
    const place = new HeldPlace()
    const places = new Places().add("cookbook", place)
    const { host } = mountRecipes(places)
    place.asks[0]!.answer({ rows: [{ id: "r-1", title: "Soup" }] })
    await settled()
    const item = host.querySelector("li")

    places.cache.rowFor("Recipe", "r-1")!.title = "Stew"
    await settled()
    expect(titlesIn(host)).toEqual(["Stew"])
    expect(host.querySelector("li")).toBe(item)
    expect(place.asks).toHaveLength(1)
  })
})

describe("createPlace() outside a component", () => {
  test("readers of one list share one request, and the rows are the cache's own", async () => {
    const place = new HeldPlace()
    const places = new Places().add("cookbook", place)
    const { one, two, stop } = createRoot((stop) => ({
      one: createPlace(places, () => RECIPES),
      two: createPlace(places, () => RECIPES),
      stop
    }))
    flush()
    const reading = resolve(() => [one(), two()])
    expect(place.asks).toHaveLength(1)
    place.asks[0]!.answer({ rows: [{ id: "r-1", title: "Soup" }] })
    const [first, second] = await reading
    expect(first![0]).toBe(places.cache.rowFor("Recipe", "r-1"))
    expect(second![0]).toBe(first![0])
    stop()
  })

  test("disposing its owner leaves the read, which aborts it", async () => {
    const place = new HeldPlace()
    const places = new Places().add("cookbook", place)
    const stop = createRoot((stop) => {
      createPlace(places, () => RECIPES)
      return stop
    })
    flush()
    expect(place.asks[0]!.signal?.aborted).toBe(false)
    stop()
    expect(place.asks[0]!.signal?.aborted).toBe(true)
  })
})

/** A cookbook that writes, read and shown by a plain Solid component:  `wait: 0`, so a change goes at once. */
async function writableCookbook() {
  const place = new TroubledPlace({
    collections: {
      recipes: [
        { id: "r-1", title: "Soup", serves: 2 },
        { id: "r-2", title: "Bread", serves: 4 }
      ]
    }
  })
  const places = new Places({ wait: 0, retry: 5 }).add("cookbook", place)
  const shown = mountRecipes(places)
  await settled()
  const pending = places.pendingFor("cookbook")
  const allSent = () => vi.waitFor(() => expect(pending.hasPending).toBe(false))
  const inPlace = async () => (await place.list("recipes", {}, {})).rows
  const someoneElse = (fields: object) =>
    place.applyFromElsewhere([{ kind: "update", collection: "recipes", id: "r-1", fields: { ...fields } }])
  return { ...shown, place, places, pending, allSent, inPlace, someoneElse }
}

describe("createPlace() writing", () => {
  test("set() shows at once, in the same row, and is sent", async () => {
    const { host, recipes, places, allSent, inPlace } = await writableCookbook()
    const item = host.querySelector("li")
    recipes().set("r-1", "title", "Stew")
    await settled()
    expect(titlesIn(host)).toEqual(["Stew", "Bread"])
    expect(host.querySelector("li")).toBe(item)
    expect(recipes()()[0]).toBe(places.cache.rowFor("Recipe", "r-1"))
    await allSent()
    expect((await inPlace())[0]).toMatchObject({ title: "Stew" })
  })

  test("add() shows a new row at once, under the id it returns, and is sent", async () => {
    const { host, recipes, allSent, inPlace } = await writableCookbook()
    const id = recipes().add({ title: "Pie", serves: 6 })
    await settled()
    expect(titlesIn(host)).toEqual(["Soup", "Bread", "Pie"])
    await allSent()
    expect(await inPlace()).toContainEqual(expect.objectContaining({ id, title: "Pie", serves: 6 }))
  })

  test("remove() takes the row out at once, and is sent", async () => {
    const { host, recipes, allSent, inPlace } = await writableCookbook()
    recipes().remove("r-1")
    await settled()
    expect(titlesIn(host)).toEqual(["Bread"])
    await allSent()
    expect((await inPlace()).map(({ id }) => id)).toEqual(["r-2"])
  })

  test("before the place answers, a write throws:  there's no list yet", () => {
    const { recipes } = mountRecipes(new Places().add("cookbook", new HeldPlace()))
    expect(() => recipes().set("r-1", "title", "Stew")).toThrow(/hasn't answered yet/)
  })
})

describe("inOneGo()", () => {
  test("its changes are sent together, in one write", async () => {
    const { recipes, places, place, allSent } = await writableCookbook()
    inOneGo(places, "cookbook", () => {
      recipes().set("r-1", "serves", 3)
      recipes().remove("r-2")
    })
    await allSent()
    expect(place.sent).toHaveLength(1)
    expect(place.sent[0]!.map(({ kind }) => kind)).toEqual(["update", "delete"])
  })

  test("it throws:  nothing is sent, and the screen goes back", async () => {
    const { host, recipes, places, place, pending } = await writableCookbook()
    expect(() =>
      inOneGo(places, "cookbook", () => {
        recipes().set("r-1", "title", "Stew")
        recipes().add({ title: "Pie" })
        recipes().remove("r-2")
        throw new Error("changed my mind")
      })
    ).toThrow("changed my mind")
    await settled()
    expect(titlesIn(host)).toEqual(["Soup", "Bread"])
    expect(pending.hasPending).toBe(false)
    expect(place.sent).toEqual([])
  })

  test("an async one holds its changes until its promise settles", async () => {
    const { recipes, places, place, allSent } = await writableCookbook()
    let finish!: () => void
    const going = inOneGo(places, "cookbook", async () => {
      recipes().set("r-1", "title", "Stew")
      await new Promise<void>((done) => (finish = done))
      recipes().set("r-2", "title", "Rolls")
    })
    await settled()
    expect(place.sent).toEqual([])
    finish()
    await going
    await allSent()
    expect(place.sent).toHaveLength(1)
    expect(place.sent[0]).toHaveLength(2)
  })
})

describe("createPending()", () => {
  test("count() and hasPending() follow what's waiting, and saved() waits through failures", async () => {
    const { recipes, places, place } = await writableCookbook()
    place.nextWrites = ["fails", "fails"]
    const { pending, stop } = createRoot((stop) => ({ pending: createPending(places, "cookbook"), stop }))
    const counted = createRoot(() => createMemo(() => `${pending.count()} ${pending.hasPending()}`))
    flush()
    expect(counted()).toBe("0 false")
    recipes().set("r-1", "title", "Stew")
    recipes().set("r-2", "title", "Rolls")
    await settled()
    expect(counted()).toBe("2 true")
    expect(await pending.saved()).toBe(true)
    await settled()
    expect(counted()).toBe("0 false")
    expect(place.sent.length).toBeGreaterThanOrEqual(3)
    stop()
  })

  test("saved() is false when the place refused some of it", async () => {
    const { recipes, places, place } = await writableCookbook()
    place.nextWrites = ["refuses"]
    const pending = createPending(places, "cookbook")
    recipes().set("r-1", "title", "Stew")
    expect(await pending.saved()).toBe(false)
  })
})

describe("createConflicts()", () => {
  test("a merge that lost their edit is listed;  Use Theirs takes it up, and it goes", async () => {
    const { recipes, places, someoneElse, allSent, inPlace } = await writableCookbook()
    const problems = createConflicts(places)
    await someoneElse({ title: "Theirs" })
    recipes().set("r-1", "title", "Stew")
    await allSent()
    await settled()
    expect(problems()).toMatchObject([{ kind: "merged", conflict: { mine: "Stew", theirs: "Theirs" } }])
    const [merged] = problems()
    if (merged?.kind !== "merged") throw new Error("not merged")
    merged.useTheirs()
    expect(problems()).toEqual([])
    await allSent()
    expect((await inPlace())[0]).toMatchObject({ title: "Theirs" })
  })

  test("a refused write is listed, the screen goes back, and dismiss() takes it off", async () => {
    const { host, recipes, places, place } = await writableCookbook()
    const problems = createConflicts(places)
    place.nextWrites = ["refuses"]
    recipes().set("r-1", "title", "Stew")
    await vi.waitFor(() => expect(problems()).toMatchObject([{ kind: "refused" }]))
    await settled()
    expect(titlesIn(host)).toEqual(["Soup", "Bread"])
    problems()[0]!.dismiss()
    expect(problems()).toEqual([])
  })

  test("one list for every caller, and it follows in a memo", async () => {
    const { recipes, places, place } = await writableCookbook()
    place.nextWrites = ["refuses"]
    const count = createRoot(() => createMemo(() => createConflicts(places)().length))
    flush()
    expect(count()).toBe(0)
    recipes().set("r-1", "title", "Stew")
    await vi.waitFor(() => expect(createConflicts(places)()).toHaveLength(1))
    await settled()
    expect(count()).toBe(1)
  })
})
