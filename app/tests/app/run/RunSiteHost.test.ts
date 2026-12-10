import { afterEach, describe, expect, test, vi } from "vite-plus/test"

import { OpenedFile, RunSiteHost } from "spell/app/app/run/RunSiteHost"

/**
 * The run page's site host opened at a page's FILE, `/run/<project>/home.spell`:  an old link or bookmark, which a
 * reload sends to the run page.  It shows the file's page, and the URL turns to the page's site address.
 */

/** A site's pages, as its lines compile:  Home at `/`, a rack list, and one rack by its address. */
const SITE = {
  allPages: () => [
    { name: "home", page: "HomeScreen", address: "/" },
    { name: "racks", page: "RackListScreen", address: "/racks" },
    { name: "rack", page: "RackScreen", address: "/racks/:picked", params: ["picked"] }
  ]
}

/** A project's declarations:  the pages each file declares, and a view. */
const DECLARATIONS = {
  statements: [
    { type: "HomeScreen", superType: "Page", defined: "/home.spell:10-90" },
    { type: "Greeting", superType: "View", defined: "/home.spell:100-200" },
    { type: "RackListScreen", superType: "Page", defined: "/racks.spell:10-90" },
    { type: "RackScreen", superType: "Page", defined: "/racks.spell:100-200" }
  ]
}

const BASE = "/run/@acme/tools/console"

/** Where the site draws:  nothing here looks in it. */
const ROOT = {} as ParentNode

/** Open the page at `path`. */
function openAt(path: string): void {
  vi.stubGlobal("location", { pathname: path, hash: "", search: "" })
}

afterEach(() => vi.unstubAllGlobals())

describe("OpenedFile", () => {
  test("the pages a file declares, in its order;  none for a file declaring none", () => {
    expect(OpenedFile.pagesIn(DECLARATIONS, "/home.spell")).toEqual(["HomeScreen"])
    expect(OpenedFile.pagesIn(DECLARATIONS, "/racks.spell")).toEqual(["RackListScreen", "RackScreen"])
    expect(OpenedFile.pagesIn(DECLARATIONS, "/console.site.spell")).toEqual([])
    expect(OpenedFile.pagesIn(undefined, "/home.spell")).toEqual([])
  })

  test("a page alone in its file:  from `alonePages`, as a site built page by page has no statement for it (I5)", () => {
    // AppUI's frame:  the site's statement, its notebook pages each alone in its file
    const frame = {
      statements: [{ type: "AppUi", superType: "Site", defined: "/AppUI.spell:188-2498" }],
      alonePages: { Home: "/Home.spell", Chrome: "/Chrome.spell" }
    }
    expect(OpenedFile.pagesIn(frame, "/Chrome.spell")).toEqual(["Chrome"])
    expect(OpenedFile.pagesIn(frame, "/AppUI.spell")).toEqual([])
    // a whole compile says it both ways:  once
    const whole = { statements: [...DECLARATIONS.statements], alonePages: { HomeScreen: "/home.spell" } }
    expect(OpenedFile.pagesIn(whole, "/home.spell")).toEqual(["HomeScreen"])
  })

  test("names no file for a site's own address", async () => {
    expect(await OpenedFile.of("/racks/d16", "/nowhere.json5")).toBeUndefined()
  })
})

describe("RunSiteHost opened at a file:  the URL turns to the site's address of its page", () => {
  /** A history that keeps what replaced the page's URL. */
  function stubHistory(): string[] {
    const replaced: string[] = []
    vi.stubGlobal("history", {
      state: null,
      replaceState: (_state: unknown, _title: string, url: string) => replaced.push(url),
      pushState: () => {
        throw new Error("a file's page's address is no step in the history")
      }
    })
    vi.stubGlobal("scrollTo", () => {})
    return replaced
  }

  test("shows the page the file declares, at its address:  the site's `/` is the base", () => {
    openAt(`${BASE}/home.spell`)
    const replaced = stubHistory()
    const host = new RunSiteHost(BASE, ROOT, { path: "/home.spell", pages: ["HomeScreen"] })
    expect(host.address(SITE)).toBe("/")
    expect(replaced).toEqual([BASE])
  })

  test("a file of two pages:  the first with no value to fill", () => {
    openAt(`${BASE}/racks.spell`)
    const replaced = stubHistory()
    const host = new RunSiteHost(BASE, ROOT, { path: "/racks.spell", pages: ["RackListScreen", "RackScreen"] })
    expect(host.address(SITE)).toBe("/racks")
    expect(replaced).toEqual([`${BASE}/racks`])
  })

  test("the URL's `?...` and `#...` kept", () => {
    vi.stubGlobal("location", { pathname: `${BASE}/home.spell`, hash: "#news", search: "?q=1" })
    const replaced = stubHistory()
    const host = new RunSiteHost(BASE, ROOT, { path: "/home.spell", pages: ["HomeScreen"] })
    expect(host.address(SITE)).toBe("/?q=1")
    expect(replaced).toEqual([`${BASE}?q=1#news`])
  })

  test("a file declaring no page shows the site's `/`, and keeps its own address", () => {
    openAt(`${BASE}/console.site.spell`)
    const replaced = stubHistory()
    const host = new RunSiteHost(BASE, ROOT, { path: "/console.site.spell", pages: [] })
    expect(host.address(SITE)).toBe("/")
    expect(replaced).toEqual([])
  })

  test("before the site starts, nothing is replaced", () => {
    openAt(`${BASE}/racks.spell`)
    const replaced = stubHistory()
    const opened = { path: "/racks.spell", pages: ["RackListScreen", "RackScreen"] }
    expect(new RunSiteHost(BASE, ROOT, opened).address()).toBe("/")
    expect(replaced).toEqual([])
  })

  test("an address is the site's as before", () => {
    openAt(`${BASE}/racks/d16`)
    const replaced = stubHistory()
    expect(new RunSiteHost(BASE, ROOT).address(SITE)).toBe("/racks/d16")
    expect(replaced).toEqual([])
  })
})

describe("RunSiteHost naming the browser's tab (`titlesTab`)", () => {
  test("a page's title names the tab, and nothing else of the head;  a page with none puts the tab's own back", () => {
    const page = { title: "console", head: { append: vi.fn() } }
    vi.stubGlobal("document", page)
    const host = new RunSiteHost(BASE, ROOT, undefined, { titlesTab: true })
    host.showHead({ title: "Acme Tools" })
    expect(page.title).toBe("Acme Tools")
    host.showHead({ title: "Racks" })
    expect(page.title).toBe("Racks")
    host.showHead({})
    expect(page.title).toBe("console")
    expect(page.head.append).not.toHaveBeenCalled()
  })

  test("without it, the tab keeps its title", () => {
    const page = { title: "console" }
    vi.stubGlobal("document", page)
    new RunSiteHost(BASE, ROOT).showHead({ title: "Acme Tools" })
    expect(page.title).toBe("console")
  })
})
