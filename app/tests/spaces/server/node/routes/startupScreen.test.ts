import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vite-plus/test"

import {
  groupStaticFile,
  projectAt,
  startupScreenFor,
  withStartupScreen,
  type StartupFolders
} from "spell/app/spaces/server/node/routes/startupScreen"

/**
 * A project's startup screen, tab title and icon, written into the editor's pages as they're sent (epic
 * `data-explorer` P13):  `startupScreen.ts`.
 * - A made-up org and group in a temporary spaces folder:  `@acme/tools/`, its projects `jobs` and `board`, its
 *   pictures in `static/`.
 */
let root: string
let folders: StartupFolders
/** The group folder, `spaces/@acme/tools`. */
let tools: string

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "spell-startup-"))
  folders = { builtins: join(root, "builtins"), spaces: join(root, "spaces"), more: [] }
  tools = join(root, "spaces", "@acme", "tools")
})
afterAll(() => rmSync(root, { recursive: true, force: true }))

let warn: ReturnType<typeof vi.spyOn>
afterEach(() => {
  warn?.mockRestore()
  rmSync(join(root, "spaces"), { recursive: true, force: true })
})

/** SIDE EFFECT:  write `text` at `path` under the spaces folder, its folders made. */
function write(path: string, text: string | object): void {
  const file = join(root, "spaces", path)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, typeof text === "string" ? text : JSON.stringify(text))
}

/** The `@acme/tools` group:  its file, its two pictures, and its projects `jobs` (titled) and `board` (not). */
function toolsGroup(group: object = { startup: { name: "Acme", logo: "static/logo.svg" }, icon: "static/tab.png" }) {
  write("@acme/tools/__group.json5", group)
  write("@acme/tools/static/logo.svg", "<svg/>")
  write("@acme/tools/static/tab.png", "png")
  write("@acme/tools/jobs/__project.json5", { title: "Job Board", imports: [] })
  write("@acme/tools/board/__project.json5", { imports: [] })
}

/** Spell's own pages, as the editor's servers send them. */
const INDEX = readFileSync(resolve(import.meta.dirname, "../../../../../app/index.html"), "utf8")
const PREVIEW = readFileSync(resolve(import.meta.dirname, "../../../../../app/preview.html"), "utf8")

describe("startupScreenFor():  which project's screen an address gets", () => {
  test("the group's block, for a project that gives none:  its name and logo, the project's title as the line", async () => {
    toolsGroup()
    expect(await startupScreenFor("/run/@acme/tools/jobs/films", folders)).toEqual({
      card: { name: "Acme", line: "Job Board", logo: "/spaces/@acme/tools/static/logo.svg", title: "Job Board" },
      icon: { href: "/spaces/@acme/tools/static/tab.png", type: "image/png" }
    })
  })

  test("a project with no title:  its name made from its folder's, on the line and the tab", async () => {
    toolsGroup()
    const screen = await startupScreenFor("/run/@acme/tools/board", folders)
    expect(screen?.card).toMatchObject({ line: "Board", title: "Board" })
  })

  test("Run, Edit and Preview each find their project;  any other address, none", async () => {
    toolsGroup()
    for (const url of [
      "/run/@acme/tools/jobs",
      "/run/@acme/tools/jobs/",
      "/edit/@acme/tools/jobs/Jobs.site.spell",
      "/preview/@acme/tools/jobs/films/4?order=-name"
    ])
      expect(projectAt(url, folders)?.address, url).toBe("@acme/tools/jobs")
    for (const url of ["/", "/@acme", "/@acme/tools", "/run/@acme/tools", "/spaces/@acme/tools/jobs/a.png", "/run/x"])
      expect(projectAt(url, folders), url).toBeUndefined()
    expect(projectAt("/run/@acme/tools/../tools/jobs", folders)).toBeUndefined()
  })

  test("a project's block wins, one level:  a line alone keeps its group's name and logo", async () => {
    toolsGroup()
    write("@acme/tools/jobs/__project.json5", { title: "Job Board", imports: [], startup: { line: "Every job" } })
    expect((await startupScreenFor("/run/@acme/tools/jobs", folders))?.card).toEqual({
      name: "Acme",
      line: "Every job",
      logo: "/spaces/@acme/tools/static/logo.svg",
      title: "Job Board"
    })
  })

  test("a project's own logo, a path from its folder, served as its file;  a group's from the group's", async () => {
    toolsGroup()
    write("@acme/tools/jobs/pictures/jobs.svg", "<svg/>")
    write("@acme/tools/jobs/__project.json5", { imports: [], startup: { logo: "pictures/jobs.svg" } })
    const screen = await startupScreenFor("/edit/@acme/tools/jobs/a.spell", folders)
    expect(screen?.card?.logo).toBe("/spaces/@acme/tools/jobs/pictures/jobs.svg")
  })

  test("no block and no icon, anywhere:  none, so the page is Spell's", async () => {
    write("@acme/tools/jobs/__project.json5", { imports: [] })
    expect(await startupScreenFor("/run/@acme/tools/jobs", folders)).toBeUndefined()
    toolsGroup({ places: {} })
    expect(await startupScreenFor("/run/@acme/tools/jobs", folders)).toBeUndefined()
  })

  test("an icon alone:  the tab's icon, Spell's screen and title", async () => {
    toolsGroup({ icon: "static/logo.svg" })
    expect(await startupScreenFor("/run/@acme/tools/jobs", folders)).toEqual({
      icon: { href: "/spaces/@acme/tools/static/logo.svg", type: "image/svg+xml" }
    })
  })

  test("a logo that isn't there, isn't a picture, or isn't served:  the hat, said once in the log", async () => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    toolsGroup({ startup: { name: "Acme", logo: "static/gone.svg" }, icon: "notes.txt" })
    write("@acme/tools/notes.txt", "hi")
    const screen = await startupScreenFor("/run/@acme/tools/jobs", folders)
    expect(screen).toEqual({ card: { name: "Acme", line: "Job Board", title: "Job Board" } })
    await startupScreenFor("/run/@acme/tools/jobs", folders)
    expect(warn.mock.calls.map((call: unknown[]) => call[0])).toEqual([
      `@acme/tools/jobs:  its icon, "../notes.txt", isn't a picture a tab and a page both show:  Spell's`,
      `@acme/tools/jobs:  its logo, "../static/gone.svg", isn't there:  Spell's`
    ])
    toolsGroup({ startup: { logo: "loose.svg" } })
    write("@acme/tools/loose.svg", "<svg/>")
    expect((await startupScreenFor("/run/@acme/tools/jobs", folders))?.card?.logo).toBeUndefined()
  })

  test("a colour, one or one per scheme;  anything else isn't written", async () => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const colorOf = async (color: unknown) => {
      toolsGroup({ startup: { color } })
      return (await startupScreenFor("/run/@acme/tools/jobs", folders))?.card?.color
    }
    expect(await colorOf("#69349b")).toBe("#69349b")
    expect(await colorOf({ light: "#69349b", dark: "#b48be0" })).toBe("light-dark(#69349b, #b48be0)")
    expect(await colorOf({ light: "rebeccapurple" })).toBe("rebeccapurple")
    expect(await colorOf("red; background: url(x)")).toBeUndefined()
    expect(await colorOf({ light: "#fff", dark: '"><script>' })).toBeUndefined()
  })

  test("a project file or a group file that won't parse:  Spell's page, said in the log", async () => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    toolsGroup()
    write("@acme/tools/__group.json5", "{ startup: ")
    expect(await startupScreenFor("/run/@acme/tools/jobs", folders)).toBeUndefined()
    expect(warn).toHaveBeenCalledOnce()
  })

  test("through a link to the group's folder:  the same file, the pictures at the link's address", async () => {
    toolsGroup()
    symlinkSync(tools, join(root, "spaces", "@acme", "kit"))
    expect((await startupScreenFor("/run/@acme/kit/jobs", folders))?.card?.logo).toBe(
      "/spaces/@acme/kit/static/logo.svg"
    )
  })
})

describe("groupStaticFile():  a picture beside a group's file is served", () => {
  test("a picture directly in a group's static/ folder", () => {
    toolsGroup()
    const spaces = folders.spaces
    expect(groupStaticFile("@acme/tools/static/logo.svg", { spaces, more: [] })).toBe(join(tools, "static", "logo.svg"))
    expect(groupStaticFile("@acme/tools/static/tab.png?v=2", { spaces, more: [] })).toBe(
      join(tools, "static", "tab.png")
    )
  })

  test("refused:  not a group, a folder below, a dotfile, spaces' own names, not a picture, not there", () => {
    toolsGroup()
    write("@acme/tools/static/deeper/logo.svg", "<svg/>")
    write("@acme/tools/static/.hidden.png", "png")
    write("@acme/tools/static/notes.txt", "hi")
    write("@acme/other/static/logo.svg", "<svg/>")
    write("@acme/tools/__group.png", "png")
    const spaces = folders.spaces
    for (const address of [
      "@acme/tools/static/deeper/logo.svg",
      "@acme/tools/static/.hidden.png",
      "@acme/tools/static/notes.txt",
      "@acme/tools/static/gone.svg",
      "@acme/tools/static/__group.json5",
      "@acme/other/static/logo.svg",
      "@acme/tools/logo.svg",
      "@acme/tools/static/../__group.json5",
      "@acme/tools/static/%2e%2e"
    ])
      expect(groupStaticFile(address, { spaces, more: [] }), address).toBeUndefined()
  })
})

describe("withStartupScreen():  the page Spell sends, the screen written in", () => {
  /** The screen a group might give:  a name, a logo, a colour, the project's title on the line, an icon. */
  const SCREEN = {
    card: {
      name: "Acme",
      line: "Job Board",
      logo: "/spaces/@acme/tools/static/logo.svg",
      color: "light-dark(#69349b, #b48be0)",
      title: "Job Board"
    },
    icon: { href: "/spaces/@acme/tools/static/tab.png", type: "image/png" }
  }

  test("the editor's page:  its title, three icon links, and its screen's words, logo and colour", () => {
    const page = withStartupScreen(INDEX, SCREEN, "index.html")
    expect(page).toContain("<title>Job Board</title>")
    expect(page.match(/<link rel="(icon|apple-touch-icon)"[^>]*>/g)).toEqual([
      '<link rel="icon" type="image/png" href="/spaces/@acme/tools/static/tab.png" />',
      '<link rel="icon" type="image/png" href="/spaces/@acme/tools/static/tab.png" />',
      '<link rel="apple-touch-icon" href="/spaces/@acme/tools/static/tab.png" />'
    ])
    expect(page).toContain(
      '<div id="PageLoading" role="status" data-startup style="--startup-color: light-dark(#69349b, #b48be0)">'
    )
    expect(page).toContain(
      '<img class="Logo" src="/spaces/@acme/tools/static/logo.svg" alt="" />\n          <h1><span>Acme</span></h1>\n          <p>Job Board</p>'
    )
    expect(page).not.toContain('<i class="Hat"></i>')
    expect(page).toContain('<p class="Step" hidden></p>')
  })

  test("a key the block leaves out keeps Spell's;  an empty line, none", () => {
    const page = withStartupScreen(INDEX, { card: { line: "", title: "Board" } }, "index.html")
    expect(page).toContain('<div id="PageLoading" role="status" data-startup>')
    expect(page).toContain('<i class="Hat"></i>\n          <h1><span>Spell</span></h1>\n          <!-- the step')
    expect(page).toContain('<link rel="icon" type="image/svg+xml" href="/static/favicon/favicon.svg" />')
  })

  test("odd characters escaped, every one", () => {
    const card = { name: `<b>"A&B"</b>`, line: "it's <i>", title: "</title><script>", logo: `/x" onerror="y` }
    const page = withStartupScreen(INDEX, { card }, "index.html")
    expect(page).toContain("<title>&lt;/title&gt;&lt;script&gt;</title>")
    expect(page).toContain("<h1><span>&lt;b&gt;&quot;A&amp;B&quot;&lt;/b&gt;</span></h1>")
    expect(page).toContain("<p>it&#39;s &lt;i&gt;</p>")
    expect(page).toContain('src="/x&quot; onerror=&quot;y"')
  })

  test("none:  the page exactly as it is", () => {
    expect(withStartupScreen(INDEX, undefined, "index.html")).toBe(INDEX)
    expect(withStartupScreen(PREVIEW, undefined, "preview.html")).toBe(PREVIEW)
  })

  test("Preview's page:  the same card first in its body, in place of the faint hat;  its title and icons", () => {
    const page = withStartupScreen(PREVIEW, SCREEN, "preview.html")
    expect(page).toContain("<title>Job Board</title>")
    expect(page).toContain('<link rel="apple-touch-icon" href="/spaces/@acme/tools/static/tab.png" />')
    expect(page).toMatch(
      /<body>\s*<div id="PageLoading" role="status" data-startup style="--startup-color: light-dark\(#69349b, #b48be0\)"><section><div><img class="Logo" src="\/spaces\/@acme\/tools\/static\/logo.svg" alt="" \/><h1><span>Acme<\/span><\/h1><p>Job Board<\/p><\/div><\/section><\/div>/
    )
    const hat = withStartupScreen(PREVIEW, { card: { line: "Board", title: "Board" } }, "preview.html")
    expect(hat).toContain('<i class="Hat"></i><h1><span>Spell</span></h1><p>Board</p>')
  })
})
