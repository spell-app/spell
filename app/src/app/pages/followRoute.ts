import { createEffect, untrack } from "solid-js"

import { SP } from "spell/parser/spell"
import { editor } from "spell/app/app/editor"
import type { EditorPage, SpellRouteParams } from "./pages.types"
import { RunSite, runSite } from "./RunSite"

/**
 * Show what the route's `params` name in `page`, now and whenever either changes.
 * - It calls `editor.selectPath()` on the address they spell.
 * - Call in a route component's body:  the effect goes with it.
 * - The route stays mounted while only its params change (`routes.tsx`),
 *   so moving between a project's files re-selects without redrawing the page.
 * - SIDE EFFECT:  sets `editor.projectPage` and `editor.isDesigning` first:
 *   `selectPath()` reads them to redirect to the page's own URL.
 * - A bad address shows as `editor.showError()`, never a throw:  an effect that throws halts Solid for the whole page.
 * - A page of a running app, `/run/owen@spell/solitaire/rules`, runs its app, and a SITE shows its page `/rules`
 *   (`RunSite.heard()`, epic `mockup` P2;  `SP.SpellUrls.withoutPage()`).
 *   - A file of a site, `/run/owen@spell/dashboard/home.spell`, shows the page it holds (epic `mockup` I15).
 *   - Its `?...` part is the ROUTE's (`search`), as its path is:  the router tells of a route before the URL shows it,
 *     so the window's `location.search` is still the address left's.  Read from there, a link that changed the path and
 *     the `?...` part together (`/parts/a7?tab=x` to `/parts?rev=2&tab=x`) was heard with the old one, and the page
 *     set back to it:  the address said `rev=2`, the page didn't.
 * - `search`:  the route's `?...` part, `?rev=2`;  the window's, with no router to ask.
 */
export function followRoute(
  params: () => Partial<SpellRouteParams>,
  page: () => EditorPage,
  isDesigning: () => boolean = () => false,
  search: () => string = () => globalThis.location?.search ?? ""
): void {
  createEffect(
    // the `?...` part read as the route changes, never followed by itself:  a change of it alone is the site's own
    // `go()`, or Back and Forward, which `RunSite` hears itself (`hearSearch()`);  read there, it would select the
    // project's path again for each search typed
    () => [params().address ?? "", page(), isDesigning(), untrack(search)] as const,
    ([tail, page, isDesigning, search]) => {
      let path: string
      try {
        // in Run, only a Spell file names a file:  a site's page may have a dot in its last part (`.../rack.osm384`)
        path = SP.SpellUrls.withoutPage(tail, { run: page === "runner" })
      } catch (error) {
        editor.showError(error)
        return
      }
      editor.projectPage = page
      editor.isDesigning = isDesigning
      // in Run, the part after the project is a running site's page:  `/run/<project>/films/4` (epic `mockup` P2),
      // or the file that holds it, `/run/<project>/home.spell` (I15)
      if (page === "runner") runSite.heard(`${RunSite.siteAddressIn(tail, location.pathname)}${search}`, fileIn(path))
      editor.selectPath(path).catch((error: unknown) => editor.showError(error))
    }
  )
}

/** The file `path` names, if it names one:  `undefined` for a project, or a path that names nothing. */
function fileIn(path: string): string | undefined {
  try {
    return new SP.SpellLocation(path).isFilePath ? path : undefined
  } catch {
    return undefined
  }
}
