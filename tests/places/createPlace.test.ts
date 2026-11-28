import {
  Errored,
  Loading,
  affects,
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
import { afterEach, describe, expect, test } from "vite-plus/test"

import { flushTrackers } from "spell/util/reactive"
import { MemoryPlace, Places, type PlaceRow } from "spell/places"
import { createPlace, type PlaceValue } from "spell/places/createPlace"
import { SolidDiagnostics } from "spell/test-helpers/SolidDiagnostics"

import { HeldPlace } from "./fakePlaces"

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

describe("createPlace() in a plain Solid component", () => {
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
