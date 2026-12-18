import { afterEach, describe, expect, test, vi } from "vite-plus/test"
import { createRoot, createSignal, flush } from "solid-js"

import "spell/app/spaces/models/projectGroups"
import { editor } from "spell/app/app/editor"
import { followRoute } from "spell/app/app/pages/followRoute"
import { runSite } from "spell/app/app/pages/RunSite"

/**
 * The route's address, followed in Run:  the running site hears the page the route names, its `?...` part the route's
 * too, never the window's (`followRoute()`).
 */
describe("followRoute, in Run", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  test("a route whose path and `?...` part change together:  the site hears the route's `?...` part, not the URL left's", () => {
    vi.spyOn(editor, "selectPath").mockResolvedValue(undefined as never)
    const heard = vi.spyOn(runSite, "heard").mockImplementation(() => {})
    // the router tells of the route before the URL shows it:  the window's URL is none of the route's, as the address
    // left's isn't
    expect(location.search).not.toContain("rev=2")
    const [address, setAddress] = createSignal("owen@spell/dashboard/parts/a7")
    const [search, setSearch] = createSignal("?tab=x")
    const dispose = createRoot((dispose) => {
      followRoute(
        () => ({ page: "run", address: address() }),
        () => "runner",
        () => false,
        search
      )
      return dispose
    })
    flush()
    expect(heard).toHaveBeenLastCalledWith("/parts/a7?tab=x", undefined)
    setAddress("owen@spell/dashboard/parts")
    setSearch("?rev=2&tab=x")
    flush()
    expect(heard).toHaveBeenLastCalledWith("/parts?rev=2&tab=x", undefined)
    dispose()
  })
})
