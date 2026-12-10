import { afterEach, describe, expect, test, vi } from "vite-plus/test"

import "spell/app/spaces/models/projectGroups"
import { editor } from "spell/app/app/editor"
import { RunSite } from "spell/app/app/pages/RunSite"
import { SiteWrites } from "spell/app/app/pages/SiteWrites"

/**
 * A running site's address in the editor's Run (epic `mockup` P2):  the part of the URL after the project.
 */
describe("RunSite", () => {
  test("the part after the project is the site's address, still encoded", () => {
    const tail = "@spell/examples/StarWarsSite/films/1"
    expect(RunSite.siteAddressIn(tail, "/run/@spell/examples/StarWarsSite/films/1")).toBe("/films/1")
    expect(RunSite.siteAddressIn("@spell/examples/StarWarsSite/a b", "/run/@spell/examples/StarWarsSite/a%20b")).toBe(
      "/a%20b"
    )
  })

  test("a page whose last part has a dot is the site's address, not a file", () => {
    const tail = "@spell/examples/StarWarsSite/parts/rack.unit7"
    expect(RunSite.siteAddressIn(tail, "/run/@spell/examples/StarWarsSite/parts/rack.unit7")).toBe("/parts/rack.unit7")
  })

  test("a project's or a file's address is the site's root", () => {
    expect(RunSite.siteAddressIn("@spell/examples/StarWarsSite", "/run/@spell/examples/StarWarsSite")).toBe("/")
    expect(
      RunSite.siteAddressIn(
        "@spell/examples/StarWarsSite/StarWarsSite.spell",
        "/run/@spell/examples/StarWarsSite/StarWarsSite.spell"
      )
    ).toBe("/")
  })

  test("its Run URL:  the project's, then the address", () => {
    expect(RunSite.runUrlFor("@spell/examples/StarWarsSite", "/films/1")).toBe(
      "/run/@spell/examples/StarWarsSite/films/1"
    )
    expect(RunSite.runUrlFor("@spell/examples/StarWarsSite", "/")).toBe("/run/@spell/examples/StarWarsSite")
  })
})

/**
 * A site's page is named by its address in Run, never by its file:  `/run/<project>/hardware/systems`;  a URL naming
 * the file still shows its page.
 */
describe("RunSite, a page in its own file", () => {
  const files = {
    home: { path: "owen@spell/dashboard/home.spell" },
    systems: { path: "owen@spell/dashboard/systems.spell" },
    film: { path: "owen@spell/dashboard/film.spell" },
    site: { path: "owen@spell/dashboard/Dashboard.site.spell" }
  }
  /** The dashboard's site:  Home alone in `home.spell`;  Systems, class `System`, declared in `systems.spell`. */
  const pages = [
    { name: "Home", page: "Home", address: "/" },
    { name: "Systems", page: "System", address: "/hardware/systems" },
    { name: "Settings", page: "Settings", address: "/settings" },
    { name: "Film", page: "Film", address: "/films/:film", params: ["film"] }
  ]
  const project = {
    path: "owen@spell/dashboard",
    getFile: (path: string) => Object.values(files).find((file) => file.path === path),
    fileForPage: (className: string) => ({ Home: files.home, Film: files.film })[className]
  }

  /** A Run of the dashboard's site, as the editor and the site file tell it. */
  function runningDashboard(isRunning = true) {
    vi.spyOn(editor, "project", "get").mockReturnValue(project as never)
    const running = vi.spyOn(editor, "isRunningSite", "get").mockReturnValue(isRunning)
    vi.spyOn(editor, "sitePages").mockReturnValue(pages)
    vi.spyOn(editor, "sitePageAt").mockImplementation((address) =>
      address.startsWith("/films/") ? pages[3] : pages.find((page) => page.address === address)
    )
    vi.spyOn(SiteWrites, "siteFile").mockReturnValue(files.site as never)
    vi.spyOn(SiteWrites, "declaringFile").mockImplementation(
      (name) => (name === "Systems" ? files.systems : files.site) as never
    )
    return running
  }

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  test("its Run URL is its address, never its file's:  the site's `/` is the project's", () => {
    runningDashboard()
    const run = new RunSite()
    expect(run.urlFor("/")).toBe("/run/owen@spell/dashboard")
    expect(run.urlFor("/hardware/systems")).toBe("/run/owen@spell/dashboard/hardware/systems")
    expect(run.urlFor("/settings")).toBe("/run/owen@spell/dashboard/settings")
    expect(run.urlFor("/films/4")).toBe("/run/owen@spell/dashboard/films/4")
    expect(run.urlFor("/data?order=-created-at")).toBe("/run/owen@spell/dashboard/data?order=-created-at")
  })

  test("a page file's Run URL, from Edit's Run, is its page's address", () => {
    runningDashboard()
    vi.spyOn(editor, "file", "get").mockReturnValue(files.systems as never)
    expect(editor.siteRunUrlFor(files.systems.path)).toBe("/run/owen@spell/dashboard/hardware/systems")
  })

  test("a URL naming a page file turns to its page's address, in place", async () => {
    runningDashboard()
    vi.spyOn(editor, "projectPage", "get").mockReturnValue("runner")
    const replaced: string[] = []
    vi.stubGlobal("location", { pathname: "/run/owen@spell/dashboard/systems.spell", search: "?q=1", hash: "" })
    vi.stubGlobal("history", {
      state: null,
      replaceState: (_state: unknown, _title: string, url: string) => replaced.push(url),
      pushState: () => {}
    })
    vi.stubGlobal("dispatchEvent", () => true)
    const run = new RunSite()
    run.heard("/", files.systems.path)
    await Promise.resolve()
    expect(replaced).toEqual(["/run/owen@spell/dashboard/hardware/systems?q=1"])
  })

  test("a URL naming the file shows its page;  one naming the site file leaves the page shown", () => {
    runningDashboard()
    const run = new RunSite()
    const shown: string[] = []
    run.listen((address) => shown.push(address))
    run.heard("/", files.systems.path)
    run.heard("/", files.home.path)
    run.heard("/hardware/systems")
    run.heard("/", files.site.path)
    expect(shown).toEqual(["/hardware/systems", "/", "/hardware/systems"])
    expect(run.address()).toBe("/hardware/systems")
  })

  test("a file named before the site runs is looked up when the site asks", () => {
    const running = runningDashboard(false)
    const run = new RunSite()
    run.heard("/", files.systems.path)
    running.mockReturnValue(true)
    expect(run.address()).toBe("/hardware/systems")
  })

  test("Edit in Run and the notebook open the same file as its Run URL, a page named apart from its class too", () => {
    runningDashboard()
    vi.spyOn(editor as never as { runningSite: unknown }, "runningSite", "get").mockReturnValue({
      pageFor: (address: string) => {
        const entry = editor.sitePageAt(address)
        return entry && { entry }
      },
      allPages: () => pages
    })
    expect(editor.pageFileAt(project as never, "/")).toBe(files.home)
    expect(editor.pageFileAt(project as never, "/hardware/systems")).toBe(files.systems)
    expect(editor.pageFileAt(project as never, "/films/4")).toBe(files.film)
    expect(editor.pageFileAt(project as never, "/settings")).toBeUndefined()
  })
})
