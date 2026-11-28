/**
 * A place that tells of its changes, its stream away:  one notice says so, once a break (epic `data` P63, Q130, T178).
 * - The streams themselves:  the kit's `tests/places/streamReaders.test.ts`.
 */
import { createRoot, createSignal, flush, getObserver } from "solid-js"
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test"

import { useSolid } from "spell/util"
import { core, Place, Thing } from "spell/parser/core"
import { MemoryPlace } from "spell/places"

/** How long to let what's asked be answered. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 30))

/** A place in memory that pushes, whose stream a test breaks and brings back. */
class StreamedPlace extends MemoryPlace {
  private readonly away = new Set<() => void>()
  private readonly back = new Set<() => void>()

  onAway(listener: () => void): () => void {
    this.away.add(listener)
    return () => this.away.delete(listener)
  }

  onBack(listener: () => void): () => void {
    this.back.add(listener)
    return () => this.back.delete(listener)
  }

  /** Its stream breaks. */
  breaks(): void {
    this.away.forEach((listener) => listener())
  }

  /** Its stream is back. */
  isBack(): void {
    this.back.forEach((listener) => listener())
  }

  /** How many hear it break. */
  get hearing(): number {
    return this.away.size
  }
}

/** A program with a recipe type saved in `behind`, a place called "recipe box". */
function program(behind: StreamedPlace) {
  core.resetRuntime()
  class Recipe extends Thing {
    static savedIn = { place: "recipe_box", collection: "recipes" }
  }
  class RecipeBox extends Place {
    makePlace() {
      return behind
    }
  }
  core.place(new RecipeBox(), { name: "recipe_box" })
  return { Recipe }
}

beforeAll(() => useSolid({ createSignal, getObserver, flush }))
beforeEach(() => core.resetRuntime())
afterEach(() => vi.restoreAllMocks())

describe("a place's stream away, while something reads it", () => {
  test("one notice a break, naming the place;  nothing when it's back;  none once nothing reads it", async () => {
    const notify = vi.spyOn(core, "notify").mockResolvedValue(undefined)
    const place = new StreamedPlace({ capabilities: { idOf: "id", live: "push" } })
    const { Recipe } = program(place)
    let dispose = () => {}
    await createRoot(async (disposeRoot) => {
      dispose = disposeRoot
      await core.savedThings(Recipe)
    })
    place.breaks()
    place.breaks()
    expect(notify).toHaveBeenCalledTimes(1)
    const [message, options] = notify.mock.calls[0]!
    expect(message).toContain("Lost touch with recipe box")
    expect(options).toMatchObject({ class: "warning" })
    place.isBack()
    expect(notify).toHaveBeenCalledTimes(1)
    place.breaks()
    expect(notify).toHaveBeenCalledTimes(2)
    dispose()
    await settled()
    expect(place.hearing).toBe(0)
  })
})
