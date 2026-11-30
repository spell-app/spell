import { parseHTML } from "linkedom"
import { flush, createSignal, getObserver } from "solid-js"
import { render } from "@solidjs/web"
import { afterEach, beforeAll, describe, expect, test } from "vite-plus/test"

import { useSolid } from "spell/util"
import { core, Place, Thing, prop, h } from "spell/parser/core"
import { MemoryPlace, type ListAnswer, type ListQuery, type PlaceContext } from "spell/places"
import type { Drawing } from "spell/parser/core/drawing"

/**
 * `core.isStillArriving()`, what `if the matches are still arriving` compiles to (epic `solid-2-final` P35, Q40):
 * a value that has already shown, being fetched again.
 * - As compiled JavaScript writes it, on Solid's client build, into a fake page (linkedom).
 * - Answers land when the test says, through `Answers`:  no timers.
 */

/** Promises for a getter's work, the test answering each in turn. */
class Answers {
  /** Each run still waiting for its answer. */
  private waiting: Array<{ answer: (value: unknown) => void; fail: (error: Error) => void }> = []

  /** The work:  one run, waiting to be answered. */
  next = (): Promise<unknown> => new Promise((answer, fail) => this.waiting.push({ answer, fail }))

  /** SIDE EFFECT:  answers the newest run, then lets the page take it in. */
  async answer(value: unknown): Promise<void> {
    this.waiting.pop()?.answer(value)
    await settled()
  }

  /** SIDE EFFECT:  fails the newest run, then lets the page take it in. */
  async fail(error: Error): Promise<void> {
    this.waiting.pop()?.fail(error)
    await settled()
  }
}

/** A search, as javascript writes it:  its matches wait, and a mark says when they're still arriving. */
class Search extends Thing {
  @prop({ type: "text", default: "dune" }) accessor words!: string
  @prop({ type: "yes or no", default: false }) accessor dragging!: boolean
  work = new Answers()

  get matches(): string {
    return core.waitedValue(
      this,
      "matches",
      async () => {
        const words = this.words
        return `${(await this.work.next()) as string} for ${words}`
      },
      () => [this.words]
    )
  }

  /** Worked out from them:  still arriving as they are. */
  get count(): number {
    return this.matches.length
  }

  override draw(): Drawing {
    return h(
      "div",
      () => core.whileWaiting(() => this.matches as unknown as Drawing),
      () => (core.isStillArriving(() => this.matches) ? " (still arriving)" : "")
    ) as unknown as Drawing
  }
}

/** Waits for promises, and the page's staged writes. */
async function settled(): Promise<void> {
  for (let turns = 0; turns < 5; turns++) {
    await Promise.resolve()
    core.flush()
    flush()
  }
}

/** The page's text. */
const shown = () => container.textContent?.replace(/\s+/g, " ").trim()

let container: HTMLElement
let dispose: (() => void) | undefined

beforeAll(() => {
  const { document, window } = parseHTML("<!doctype html><html><body></body></html>")
  Object.assign(globalThis, { document, window, Node: window.Node, Element: window.Element })
  useSolid({ createSignal, getObserver, flush })
})

afterEach(() => {
  dispose?.()
  dispose = undefined
})

/** Draws `thing` on a new page. */
function draw(thing: object): void {
  container = document.createElement("div")
  document.body.appendChild(container)
  dispose = render(() => core.drawThing(thing) as never, container)
  flush()
}

describe("still arriving:  a value that has shown, fetched again", () => {
  test("a first load is never still arriving:  the … shows instead", async () => {
    const search = new Search()
    draw(search)
    expect(shown()).toBe("…")
    expect(core.isStillArriving(() => search.matches)).toBe(false)
    await search.work.answer("2 books")
    expect(shown()).toBe("2 books for dune")
  })

  test("a new search keeps the old matches, marked still arriving, until the new ones land;  then the mark goes", async () => {
    const search = new Search()
    draw(search)
    await search.work.answer("2 books")
    search.words = "dune messiah"
    await settled()
    expect(shown()).toBe("2 books for dune (still arriving)")
    await search.work.answer("1 book")
    expect(shown()).toBe("1 book for dune messiah")
  })

  test("a value worked out from them is still arriving with them", async () => {
    const search = new Search()
    draw(search)
    await search.work.answer("2 books")
    search.words = "dune messiah"
    await settled()
    expect(core.isStillArriving(() => search.count)).toBe(true)
    await search.work.answer("1 book")
    expect(core.isStillArriving(() => search.count)).toBe(false)
  })

  test("a value that never waits is never still arriving:  a card being dragged", async () => {
    const search = new Search()
    search.dragging = true
    expect(core.isStillArriving(() => search.dragging)).toBe(false)
  })

  test("a new search that fails isn't still arriving once it has failed", async () => {
    const search = new Search()
    draw(search)
    await search.work.answer("2 books")
    search.words = "dune messiah"
    await settled()
    await search.work.fail(new Error("no answer"))
    expect(core.isStillArriving(() => search.matches)).toBe(false)
  })
})

/** A place that answers only when the test opens its gate:  a slow server. */
class SlowPlace extends MemoryPlace {
  /** The reads waiting at the gate. */
  private gates: Array<() => void> = []

  /** Opens the gate for the next read to reach it, once one has:  then lets the page take its answer in. */
  async open(): Promise<void> {
    for (let tries = 0; !this.gates.length && tries < 50; tries++) await new Promise((done) => setTimeout(done, 2))
    this.gates.shift()?.()
    await new Promise((done) => setTimeout(done, 20))
    await settled()
  }

  override async list(collection: string, query: ListQuery, context?: PlaceContext): Promise<ListAnswer> {
    await new Promise<void>((done) => this.gates.push(done))
    return super.list(collection, query, context)
  }
}

describe("still arriving:  `reload the books`, a person asking again", () => {
  test("what shows them is still arriving until the place answers;  a first load isn't", async () => {
    core.resetRuntime()
    const place = new SlowPlace({ capabilities: { idOf: "id", select: "every field" } })
    await place.apply([{ kind: "insert", collection: "books", id: "b1", fields: { id: "b1", title: "Dune" } }])
    class Book extends Thing {
      static savedIn = { place: "library", collection: "books" }
    }
    class Library extends Place {
      makePlace() {
        return place
      }
    }
    core.place(new Library(), { name: "library" })
    class Shelf extends Thing {
      get books(): unknown {
        return core.waitedValue(this, "books", async () => await core.savedThings(Book))
      }

      override draw(): Drawing {
        return h("div", () =>
          core.whileWaiting(() => `${(this.books as { items: unknown[] }).items.length}` as unknown as Drawing)
        ) as unknown as Drawing
      }
    }
    const shelf = new Shelf()
    // shown, as a drawing does:  so it follows its place
    draw(shelf)
    await settled()
    expect(core.isStillArriving(() => shelf.books)).toBe(false)
    await place.open()
    expect(core.isStillArriving(() => shelf.books)).toBe(false)

    expect(shown()).toBe("1")
    const reloaded = core.reloadSaved(Book)
    await settled()
    expect(shown()).toBe("1")
    expect(core.isStillArriving(() => shelf.books)).toBe(true)
    await place.open()
    await reloaded
    await settled()
    expect(core.isStillArriving(() => shelf.books)).toBe(false)
  })
})
