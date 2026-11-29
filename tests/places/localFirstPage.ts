import solidH from "@solidjs/h"
import { render, type JSX } from "@solidjs/web"
import { Errored, Loading, untrack, type Accessor } from "solid-js"

import { Places, RestPlace, type PlaceRow } from "spell/places"
import { createConflicts, createPending, createPlace, inOneGo, type PlaceValue } from "spell/places/solid"

/**
 * The page `localFirst.browser.test.ts` opens in two tabs:  a plain Solid app on `spell/places/solid`, with no Spell in it.
 * - A recipe box on a web server of the same origin, which checks versions (`If-Match`).
 * - What's pending is kept on this device (`keepPendingAs`), so it outlives the tab, and every tab of the origin shares it.
 * - Draws its recipes, how many are waiting to save and what needs a person;  the test drives it through `window.box`.
 * - Bundled by the test with esbuild:  never imported by anything else.
 */

/** Solid's `h()`:  no JSX, as the test bundles this without Solid's compiler. */
const h = solidH as unknown as (...args: unknown[]) => JSX.Element

const places = new Places({ keepPendingAs: "local-first-test", wait: 0, retry: 200 })
places.add(
  "box",
  new RestPlace({
    url: `${location.origin}/`,
    collections: { recipes: { fields: { title: "name" } } },
    versions: { field: "version" }
  })
)

function Recipes() {
  const recipes = createPlace(places, () => ({ placeName: "box", collection: "recipes", type: "Recipe" }))
  const pending = createPending(places, "box")
  const problems = createConflicts(places)
  Object.assign(window, { box: { recipes, pending, problems, places, inOneGo } satisfies PageBox })
  return h(
    "main",
    null,
    h("p", { id: "waiting" }, () => `${pending.count()} waiting to save`),
    h("ul", { id: "problems" }, () => problems().map((problem) => h("li", null, problem.kind))),
    h("ul", { id: "recipes" }, () =>
      recipes().map((recipe: PlaceRow) =>
        h("li", null, () => `${recipe.title as string} for ${recipe.servings as number}`)
      )
    )
  )
}

/** What the test reaches on the page. */
export type PageBox = {
  recipes: PlaceValue
  pending: ReturnType<typeof createPending>
  problems: ReturnType<typeof createConflicts>
  places: Places
  inOneGo: typeof inOneGo
}

render(
  () =>
    Errored({
      fallback: (error: Accessor<unknown>) => h("p", { id: "error" }, () => (error() as Error).message),
      get children() {
        return Loading({
          fallback: h("p", { id: "loading" }, "Loading"),
          // read once, as Spell UI's `UIComponent.mount()` does:  a getter read again would make the list again
          get children() {
            return untrack(Recipes)
          }
        })
      }
    }),
  document.body
)
