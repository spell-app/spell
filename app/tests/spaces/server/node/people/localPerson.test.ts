import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { dirname, join, resolve } from "path"
import { afterAll, describe, expect, test } from "vite-plus/test"

import { SP } from "spell/parser/spell"
import { SPACES } from "spell/app/spaces"
import {
  appDir,
  appOrg,
  ME_FILE,
  mePerson,
  orgGroupsIn,
  peopleIn,
  thisMachinesPerson
} from "spell/app/spaces/server/node/people/localPerson"
import { repoDir } from "spell/app/spaces/server/node/spellSpacesDir"

/** Who's at this machine (epic `repo-split` P27):  an app's folder and a spell.spaces, both temporary. */
const root = mkdtempSync(resolve(tmpdir(), "spell-local-person-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))

/** A folder under `root`, made, with `files` in it (path => text). */
function folderWith(name: string, files: Record<string, string> = {}): string {
  const dir = join(root, name)
  mkdirSync(dir, { recursive: true })
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, path, ".."), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
  return dir
}

describe("localPerson", () => {
  test("the kit, with no me file:  owen@spell, as before P27", () => {
    expect(thisMachinesPerson().address).toBe("owen@spell")
    expect(SPACES.localPerson.address).toBe("owen@spell")
    expect(SP.SpellSetup.projectRoots["owen@spell"]?.title).toBe("Projects")
  })

  test("appDir():  in the kit, the kit;  a project linking the kit in from outside it, that project", () => {
    const kit = dirname(repoDir)
    const project = folderWith("linked", { "package.json": JSON.stringify({ spell: { org: "acme" } }) })
    const started = process.env.INIT_CWD
    try {
      process.env.INIT_CWD = join(kit, "app")
      expect(appDir()).toBe(kit)
      process.env.INIT_CWD = project
      expect(appDir()).toBe(project)
      expect(appOrg()).toBe("acme")
    } finally {
      if (started === undefined) delete process.env.INIT_CWD
      else process.env.INIT_CWD = started
    }
  })

  test("appOrg():  the app's `spell.org`;  left out, or no package file, `spell`", () => {
    const work = folderWith("work", { "package.json": JSON.stringify({ spell: { org: "acme" } }) })
    const plain = folderWith("plain", { "package.json": JSON.stringify({ name: "x" }) })
    expect(appOrg(work)).toBe("acme")
    expect(appOrg(plain)).toBe("spell")
    expect(appOrg(folderWith("none"))).toBe("spell")
  })

  test("mePerson():  the app's me file, its comments allowed;  none, or one that won't read:  nobody", () => {
    const named = folderWith("named", { [ME_FILE]: '// who\n{ person: "alice" }\n' })
    const broken = folderWith("broken", { [ME_FILE]: "{ person: " })
    expect(mePerson(named)).toEqual({ id: "alice" })
    expect(mePerson(folderWith("nobody"))).toBeUndefined()
    expect(mePerson(broken)).toBeUndefined()
  })

  test("mePerson():  a whole address names the org too;  an email's domain isn't an org, and is dropped", () => {
    const address = folderWith("address", { [ME_FILE]: '{ person: "alice@acme" }' })
    const email = folderWith("email", { [ME_FILE]: '{ person: "alice@acme.com" }' })
    const nameless = folderWith("nameless", { [ME_FILE]: '{ person: "@acme" }' })
    expect(mePerson(address)).toEqual({ id: "alice", org: "acme" })
    expect(mePerson(email)).toEqual({ id: "alice" })
    expect(mePerson(nameless)).toBeUndefined()
  })

  test("orgGroupsIn():  an org's folders of projects, never a project, a person's space or one of spaces' own", () => {
    const spaces = folderWith("spaces", {
      "@acme/tools/dashboard/__project.json5": "{}",
      "@acme/tools/inventory/__project.json5": "{}",
      "@acme/OrgAdmin/__project.json5": "{}",
      "@acme/notes/readme.txt": "not a project",
      "@acme/alice@/mine/__project.json5": "{}",
      "@acme/__admin/x/__project.json5": "{}"
    })
    expect(orgGroupsIn(spaces, "acme")).toEqual(["@acme/tools"])
    expect(orgGroupsIn(spaces, "nobody")).toEqual([])
    expect(peopleIn(spaces, "acme")).toEqual(["alice"])
  })

  test("addOrgGroups():  `@acme/tools/dashboard` is a project of the group, listed", () => {
    SPACES.addOrgGroups(["@acme/tools"])
    expect(SPACES.orgGroups).toContain("@acme/tools")
    const location = new SP.SpellLocation("@acme/tools/dashboard")
    expect(location.projectRoot).toBe("@acme/tools")
    expect(SP.SpellUrls.folderFor("@acme/tools/dashboard")).toEqual({
      base: "spaces",
      path: "@acme/tools/dashboard"
    })
    expect(() => SPACES.addOrgGroups(["acme"])).toThrow(TypeError)
  })
})
