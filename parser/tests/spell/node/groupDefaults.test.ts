import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { dirname, join } from "path"
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vite-plus/test"

import { GROUP_FILE } from "spell/parser/spell/spell.types"
import { groupDepthOf, groupFileFor, mergedOver, withGroupDefaults } from "spell/parser/spell/node/groupDefaults"

/**
 * A group's defaults (`__group.json5`):  every project under a group folder gets its settings, its own project file
 * winning, one level.
 * - A made-up org and group in a temporary spaces folder:  `spaces/@acme/tools/`, its projects `jobs` and `board`.
 */
let spaces: string
/** The group folder, `spaces/@acme/tools`. */
let tools: string

beforeAll(() => {
  spaces = join(mkdtempSync(join(tmpdir(), "spell-group-")), "spaces")
  tools = join(spaces, "@acme", "tools")
})
afterAll(() => rmSync(dirname(spaces), { recursive: true, force: true }))

let warn: ReturnType<typeof vi.spyOn>
afterEach(() => {
  warn?.mockRestore()
  rmSync(spaces, { recursive: true, force: true })
})

/** SIDE EFFECT:  write `text` at `path` under the spaces folder, its folders made;  returns its full path. */
function write(path: string, text: string): string {
  const file = join(spaces, path)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
  return file
}

/** SIDE EFFECT:  a project's folder under the spaces folder, its project file written;  returns the folder. */
function projectAt(path: string, settings: object = { imports: [] }): string {
  write(`${path}/__project.json5`, JSON.stringify(settings))
  return join(spaces, path)
}

/** A project's settings, as the tests read them. */
type Settings = { imports: unknown[]; places?: Record<string, any>; holdReadsFor?: number }

/** A project file giving nothing but its (empty) imports. */
function none(): Settings {
  return { imports: [] }
}

/** The jobs place's deployments, as a group file gives them. */
const JOBS = {
  dev: { at: "https://jobs.dev.acme.test", key: "JOBS_KEY_DEV", fixtures: "board/fixtures/dev" },
  prod: { at: "https://jobs.acme.test", key: "JOBS_KEY", readOnly: true }
}

/** The status place's, as a group file gives them. */
const STATUS = { prod: { at: "https://status.acme.test", readOnly: true } }

describe("a group's defaults, under a project's settings", () => {
  test("no group file:  a project reads exactly its own", async () => {
    const jobs = projectAt("@acme/tools/jobs", { imports: [], holdReadsFor: 60 })
    expect(groupFileFor(jobs)).toBeUndefined()
    const own = { imports: [], holdReadsFor: 60 }
    expect(await withGroupDefaults(own, jobs)).toBe(own)
  })

  test("a place only the group gives:  the project gets it", async () => {
    write(`@acme/tools/${GROUP_FILE}`, JSON.stringify({ places: { status: STATUS } }))
    const jobs = projectAt("@acme/tools/jobs")
    expect((await withGroupDefaults(none(), jobs)).places).toEqual({ status: STATUS })
  })

  test("a project's place is added beside the group's", async () => {
    write(`@acme/tools/${GROUP_FILE}`, JSON.stringify({ places: { status: STATUS } }))
    const jobs = projectAt("@acme/tools/jobs")
    const sensors = { prod: { at: "https://sensors.acme.test" } }
    const read = await withGroupDefaults({ imports: [], places: { sensors } }, jobs)
    expect(read.places).toEqual({ status: STATUS, sensors })
  })

  test("a project's place of the group's name wins whole:  nothing inside it is merged", async () => {
    write(`@acme/tools/${GROUP_FILE}`, JSON.stringify({ places: { jobs: JOBS, status: STATUS } }))
    const board = projectAt("@acme/tools/board")
    const own = { dev: { at: "https://jobs.dev.acme.test", key: "JOBS_KEY_DEV" } }
    const read = await withGroupDefaults({ imports: [], places: { jobs: own } }, board)
    expect(read.places).toEqual({ jobs: own, status: STATUS })
  })

  test("a key both give, not two objects:  the project's wins", async () => {
    write(`@acme/tools/${GROUP_FILE}`, "{ holdReadsFor: 60 }")
    const jobs = projectAt("@acme/tools/jobs")
    expect((await withGroupDefaults({ imports: [], holdReadsFor: 600 }, jobs)).holdReadsFor).toBe(600)
    expect((await withGroupDefaults(none(), jobs)).holdReadsFor).toBe(60)
  })

  test("a startup block merges by key:  a project giving only its line keeps the group's name and logo", () => {
    const group = { startup: { name: "Tools", logo: "logo.svg" } }
    expect(mergedOver(group, { startup: { line: "Jobs" } })).toEqual({
      startup: { name: "Tools", logo: "logo.svg", line: "Jobs" }
    })
  })

  test("a key a group may not give, or one Spell doesn't know:  ignored, said once each while it runs", async () => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    write(
      `@acme/tools/${GROUP_FILE}`,
      `// by mistake
      { "title": "Tools", "imports": [{ "path": "/x.spell" }], "place": {}, "places": { "status": ${JSON.stringify(STATUS)} } }`
    )
    const jobs = projectAt("@acme/tools/jobs")
    const read = await withGroupDefaults(none(), jobs)
    expect(read).toEqual({ imports: [], places: { status: STATUS } })
    await withGroupDefaults(none(), jobs)
    expect(warn.mock.calls.map(([said]: unknown[]) => said)).toEqual([
      `spaces/@acme/tools/${GROUP_FILE}:  "title" is a project setting, not a group's:  ignored`,
      `spaces/@acme/tools/${GROUP_FILE}:  "imports" is a project setting, not a group's:  ignored`,
      `spaces/@acme/tools/${GROUP_FILE}:  "place" isn't a setting Spell knows:  ignored`
    ])
  })

  test("a group file two folders up:  found;  the nearest one wins whole, never chained", async () => {
    write(`@acme/tools/${GROUP_FILE}`, JSON.stringify({ places: { status: STATUS } }))
    const deep = projectAt("@acme/tools/lab/jobs")
    expect(groupFileFor(deep)).toBe(join(tools, GROUP_FILE))
    expect((await withGroupDefaults(none(), deep)).places).toEqual({ status: STATUS })

    write(`@acme/tools/lab/${GROUP_FILE}`, JSON.stringify({ holdReadsFor: 30 }))
    expect(groupFileFor(deep)).toBe(join(tools, "lab", GROUP_FILE))
    expect(await withGroupDefaults(none(), deep)).toEqual({ imports: [], holdReadsFor: 30 })
  })

  test("never the project's own folder, nor the org's folder or above", () => {
    write(`@acme/${GROUP_FILE}`, "{ holdReadsFor: 1 }")
    write(`@acme/tools/jobs/${GROUP_FILE}`, "{ holdReadsFor: 2 }")
    const jobs = projectAt("@acme/tools/jobs")
    expect(groupFileFor(jobs)).toBeUndefined()
    expect(groupFileFor(projectAt("@acme/alone"))).toBeUndefined()
  })

  test("by its address:  as many group folders as it names between its org and itself", () => {
    expect(groupDepthOf("@acme/tools/jobs")).toBe(1)
    expect(groupDepthOf("@acme/jobs")).toBe(0)
    write(`@acme/tools/${GROUP_FILE}`, "{}")
    const jobs = projectAt("@acme/tools/jobs")
    expect(groupFileFor(jobs, { groupDepth: 1 })).toBe(join(tools, GROUP_FILE))
    expect(groupFileFor(jobs, { groupDepth: 0 })).toBeUndefined()
  })

  test("a saved-answers path is from the group's folder, handed on from the project's;  / and ~ as they are", async () => {
    write(
      `@acme/tools/${GROUP_FILE}`,
      JSON.stringify({
        places: {
          jobs: JOBS,
          status: { prod: { ...STATUS.prod, fixtures: "/var/saved" }, dev: { at: "x", fixtures: "~/saved" } }
        }
      })
    )
    const forJobs = (await withGroupDefaults(none(), projectAt("@acme/tools/jobs"))).places!
    const forBoard = (await withGroupDefaults(none(), projectAt("@acme/tools/board"))).places!
    expect(forJobs.jobs.dev.fixtures).toBe("../board/fixtures/dev")
    expect(forBoard.jobs.dev.fixtures).toBe("fixtures/dev")
    expect(forJobs.status.prod.fixtures).toBe("/var/saved")
    expect(forJobs.status.dev.fixtures).toBe("~/saved")
  })

  test("the startup screen's logo and the tab's icon are from the group's folder too, handed on the same way", async () => {
    write(
      `@acme/tools/${GROUP_FILE}`,
      JSON.stringify({ startup: { name: "Acme", logo: "static/logo.svg" }, icon: "static/tab.png" })
    )
    const forJobs = (await withGroupDefaults(none(), projectAt("@acme/tools/jobs"))) as Record<string, any>
    expect(forJobs.startup).toEqual({ name: "Acme", logo: "../static/logo.svg" })
    expect(forJobs.icon).toBe("../static/tab.png")
    // a project's own, from its own folder, as it is
    const own = { ...none(), startup: { logo: "jobs.svg" }, icon: "/tab.png" }
    const mine = (await withGroupDefaults(own, projectAt("@acme/tools/jobs"))) as Record<string, any>
    expect(mine.startup).toEqual({ name: "Acme", logo: "jobs.svg" })
    expect(mine.icon).toBe("/tab.png")
  })

  test("read fresh each time:  an edit to the group file shows on the next read", async () => {
    const file = write(`@acme/tools/${GROUP_FILE}`, "{ holdReadsFor: 60 }")
    const jobs = projectAt("@acme/tools/jobs")
    expect((await withGroupDefaults(none(), jobs)).holdReadsFor).toBe(60)
    writeFileSync(file, "{ holdReadsFor: 90 }")
    expect((await withGroupDefaults(none(), jobs)).holdReadsFor).toBe(90)
  })

  test("a group file that won't parse:  an error naming it", async () => {
    write(`@acme/tools/${GROUP_FILE}`, "{ places: ")
    await expect(withGroupDefaults(none(), projectAt("@acme/tools/jobs"))).rejects.toThrow(
      `spaces/@acme/tools/${GROUP_FILE}`
    )
  })
})
