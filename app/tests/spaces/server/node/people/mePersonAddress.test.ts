import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, beforeAll, describe, expect, test, vi } from "vite-plus/test"

/**
 * A me file naming a whole ADDRESS, `owen@acme`, in an app whose org is Spell's own (as in Spell's own checkout):
 * the person and their org are the me file's, and the app's org stays served.
 * - Its own file:  who's at this machine is read once, as spaces' code loads, so this one points the app, spell.spaces
 *   and the build at temp folders first (`SPELL_APP_DIR`, `SPELL_SPACES_DIR`, `SPELL_BUILD_DIR`);  never the real ones.
 */

/** Write `text` at `path`, making folders. */
function put(path: string, text = "{}"): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}

describe("a me file naming a whole address", () => {
  // its REAL path:  on macOS `tmpdir()` is a symlink
  const temp = realpathSync(mkdtempSync(join(tmpdir(), "spell-me-address-")))
  const app = join(temp, "app")
  const spaces = join(temp, "spell.spaces")

  beforeAll(() => {
    put(join(app, "package.json"), JSON.stringify({ name: "app" }))
    put(join(app, ".spell/me.json5"), '{ person: "owen@acme" }\n')
    put(join(spaces, "@spell/tools/board/__project.json5"))
    put(join(spaces, "@acme/ops/jobs/__project.json5"))
    put(join(spaces, "@acme/owen@/mine/__project.json5"))
    vi.stubEnv("SPELL_APP_DIR", app)
    vi.stubEnv("SPELL_SPACES_DIR", spaces)
    vi.stubEnv("SPELL_MORE_SPACES", "")
    vi.stubEnv("SPELL_BUILD_DIR", join(temp, "build"))
  })
  afterAll(() => {
    vi.unstubAllEnvs()
    rmSync(temp, { recursive: true, force: true })
  })

  test("the person and their org are the me file's;  the app's org is still the app's", async () => {
    const { thisMachinesPerson, localPersonAnswer } = await import("spell/app/spaces/server/node/people/localPerson")
    const { SPACES } = await import("spell/app/spaces")
    expect(thisMachinesPerson()).toMatchObject({ id: "owen", org: "acme", appOrg: "spell", address: "owen@acme" })
    expect(SPACES.localPerson.address).toBe("owen@acme")
    expect(SPACES.PROJECT_GROUPS[0]!.path).toBe("owen@acme")
    expect(localPersonAnswer()).toMatchObject({ id: "owen", org: "acme", appOrg: "spell", people: ["owen"] })
  })

  test("both orgs' groups in spell.spaces are served:  the app's, as before, and the person's", async () => {
    const { servedOrgGroups } = await import("spell/app/spaces/server/node/people/localPerson")
    expect(servedOrgGroups()).toEqual(["@spell/tools", "@acme/ops"])
  })

  test("their own projects are in their space in their org's folder:  `@acme/owen@/`", async () => {
    const { folderForPlace } = await import("spell/app/spaces/server/node/projects/project-utils")
    expect(folderForPlace("owen@acme/mine")).toBe(join(spaces, "@acme/owen@/mine"))
  })

  test("in a source checkout, this machine's person still sets everyone's home layout, whatever their org", async () => {
    const { HomeLayouts } = await import("spell/app/spaces/server/node/projects/homeOrderRoutes")
    const prefs = { load: async () => undefined, save: async (_p: unknown, _s: string, _k: string, v: unknown) => v }
    const layouts = new HomeLayouts({ defaultsFolder: temp, prefs, editsDefaults: true, machinePerson: "owen@acme" })
    expect(layouts.setsDefaults({ id: "owen", org: "acme" })).toBe(true)
    expect(layouts.setsDefaults({ id: "ana", org: "acme" })).toBe(false)
    expect(layouts.setsDefaults({ id: "ana", org: "spell" })).toBe(true)
  })

  test("named again, their org is kept in the me file:  `owen@acme`, not the app's", async () => {
    const { nameThisMachinesPerson } = await import("spell/app/spaces/server/node/people/localPerson")
    expect(nameThisMachinesPerson("Owen W").address).toBe("owen-w@acme")
    expect(readFileSync(join(app, ".spell/me.json5"), "utf8")).toContain('"person": "owen-w@acme"')
  })
})
