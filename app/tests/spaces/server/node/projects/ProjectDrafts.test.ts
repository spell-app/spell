/**
 * Drafts found by ONE key, the person's whole address (`ProjectDrafts`):  their record, their files, their kept
 * drafts and their build.
 * - Two people of one name:  `owen@spell`, this machine's person here (the kit, no me file), and `owen@acme`.
 * - A draft named by a bare name, `Deck.owen-<day>.spell` (before), is read as the address its record names.
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import JSON5 from "json5"
import { afterAll, beforeEach, describe, expect, test } from "vite-plus/test"

import { contentHash } from "spell/server/places/contentVersion"
import { thisMachinesPerson } from "spell/app/spaces/server/node/people/localPerson"
import { OrgRoles } from "spell/app/spaces/server/node/people/OrgRoles"
import { PeopleStore } from "spell/app/spaces/server/node/people/PeopleStore"
import { ProjectDrafts } from "spell/app/spaces/server/node/projects/ProjectDrafts"
import { DiskStorage } from "spell/app/spaces/server/node/storage/DiskStorage"

const root = mkdtempSync(join(tmpdir(), "spell-project-drafts-"))
const storage = new DiskStorage(join(root, "spaces"))
const people = new PeopleStore(storage)
const orgRoles = new OrgRoles({ people })
afterAll(() => {
  storage.close()
  rmSync(root, { recursive: true, force: true })
})

/** The project, `owen@spell/deck`, and its folder. */
const PROJECT = "owen@spell/deck"
const folder = join(root, "deck")
const drafts = join(folder, "__draft")

/** `person`'s drafts of the project. */
const draftsOf = (person: string) =>
  new ProjectDrafts({ projectId: PROJECT, person, projectFolder: folder, people, orgRoles })

/** Write `text` at `path` in the project's folder, making folders. */
function put(path: string, text: string): void {
  mkdirSync(join(folder, path, ".."), { recursive: true })
  writeFileSync(join(folder, path), text)
}

/** The project's one published page. */
const PUBLISHED = "published\n"

/** The drafts' record, as `__draft/__drafts.json5` says it:  each address's files, started from what's published. */
function recordOf(addresses: Record<string, string[]>): string {
  const started = { startedFrom: contentHash(PUBLISHED) }
  return JSON.stringify(
    Object.fromEntries(
      Object.entries(addresses).map(([address, files]) => [address, Object.fromEntries(files.map((f) => [f, started]))])
    )
  )
}

beforeEach(() => {
  rmSync(folder, { recursive: true, force: true })
  put("Deck.spell", PUBLISHED)
})

describe("drafts found by the person's address", () => {
  test("this machine's person is `owen@spell` here", () => {
    expect(thisMachinesPerson().address).toBe("owen@spell")
  })

  test("a save names the file by the whole address;  read, listed and recorded under the same one", async () => {
    const owen = draftsOf("owen@spell")
    await owen.save("/Deck.spell", "mine\n")
    expect(readdirSync(drafts).filter((name) => name.endsWith(".spell"))).toEqual([
      expect.stringMatching(/^Deck\.owen@spell-\d{4}-\d{2}-\d{2}\.spell$/)
    ])
    expect(await owen.read("/Deck.spell")).toBe("mine\n")
    expect(await owen.drafts()).toEqual([expect.objectContaining({ filePath: "/Deck.spell", person: "owen@spell" })])
    expect(await owen.drafters()).toEqual(["owen@spell"])
  })

  test("a draft under another address of the same name is never read for you", async () => {
    await draftsOf("owen@spell").save("/Deck.spell", "spell's\n")
    put("__draft/Deck.owen@acme-2026-11-03.spell", "acme's\n")
    const record = JSON5.parse(readFileSync(join(drafts, "__drafts.json5"), "utf8"))
    put("__draft/__drafts.json5", JSON.stringify({ ...record, "owen@acme": record["owen@spell"] }))
    expect(await draftsOf("owen@spell").read("/Deck.spell")).toBe("spell's\n")
    expect(await draftsOf("owen@acme").read("/Deck.spell")).toBe("acme's\n")
    expect((await draftsOf("owen@acme").drafts()).map((draft) => draft.mine)).toEqual(["acme's\n"])
  })

  test("a bare-named draft is read as the address its record names:  `owen@acme`'s, never `owen@spell`'s", async () => {
    put("__draft/Deck.owen-2026-11-03.spell", "acme's\n")
    put("__draft/__drafts.json5", recordOf({ "owen@acme": ["/Deck.spell"] }))
    const spell = draftsOf("owen@spell")
    expect(await spell.read("/Deck.spell")).toBeUndefined()
    expect(await spell.drafts()).toEqual([])
    expect(await spell.draftedFiles()).toEqual([])
    const acme = draftsOf("owen@acme")
    expect(await acme.read("/Deck.spell")).toBe("acme's\n")
    expect(await acme.drafts()).toEqual([
      expect.objectContaining({ filePath: "/Deck.spell", person: "owen@acme", mine: "acme's\n" })
    ])
  })

  test("your own bare-named draft:  read, then your next save names it by your address", async () => {
    put("__draft/Deck.owen-2026-11-03.spell", "old\n")
    put("__draft/__drafts.json5", recordOf({ "owen@spell": ["/Deck.spell"] }))
    const owen = draftsOf("owen@spell")
    expect(await owen.read("/Deck.spell")).toBe("old\n")
    await owen.save("/Deck.spell", "new\n")
    expect(readdirSync(drafts).filter((name) => name.endsWith(".spell"))).toEqual([
      expect.stringMatching(/^Deck\.owen@spell-\d{4}-\d{2}-\d{2}\.spell$/)
    ])
    expect(await owen.read("/Deck.spell")).toBe("new\n")
  })

  test("a bare name two addresses of that name both have drafts under is nobody's:  never read for the wrong one", async () => {
    put("__draft/Deck.owen-2026-11-03.spell", "whose?\n")
    put("__draft/__drafts.json5", recordOf({ "owen@spell": ["/Deck.spell"], "owen@acme": ["/Deck.spell"] }))
    expect(await draftsOf("owen@spell").read("/Deck.spell")).toBeUndefined()
    expect(await draftsOf("owen@acme").read("/Deck.spell")).toBeUndefined()
  })

  test("discard:  your bare-named draft and both your builds go;  another address's stays", async () => {
    put("__draft/Deck.owen-2026-11-03.spell", "spell's\n")
    put("__draft/Deck.ana@acme-2026-11-03.spell", "ana's\n")
    put("__draft/__build.owen/Deck.spell.js", "old build")
    put("__draft/__build.owen@spell/Deck.spell.js", "build")
    put("__draft/__drafts.json5", recordOf({ "owen@spell": ["/Deck.spell"], "ana@acme": ["/Deck.spell"] }))
    await draftsOf("owen@spell").discard("/Deck.spell")
    expect(readdirSync(drafts).sort()).toEqual(["Deck.ana@acme-2026-11-03.spell", "__drafts.json5"])
    expect(await draftsOf("ana@acme").read("/Deck.spell")).toBe("ana's\n")
  })

  test("publish writes your drafts only, bare-named ones too;  another address's stays a draft", async () => {
    put("__draft/Deck.owen-2026-11-03.spell", "spell's\n")
    put("Notes.spell", "notes\n")
    put("__draft/Notes.ana@acme-2026-11-03.spell", "ana's notes\n")
    put("__draft/__drafts.json5", recordOf({ "owen@spell": ["/Deck.spell"], "ana@acme": ["/Notes.spell"] }))
    const { published } = await draftsOf("owen@spell").publish()
    expect(published).toEqual(["/Deck.spell"])
    expect(readFileSync(join(folder, "Deck.spell"), "utf8")).toBe("spell's\n")
    expect(readFileSync(join(folder, "Notes.spell"), "utf8")).toBe("notes\n")
    expect(await draftsOf("ana@acme").read("/Notes.spell")).toBe("ana's notes\n")
  })

  test("your build is by your address;  your old bare-named one is read while it's yours", async () => {
    put("__draft/Deck.owen-2026-11-03.spell", "spell's\n")
    put("__draft/__build.owen/Deck.spell.js", "old build")
    put("__draft/__drafts.json5", recordOf({ "owen@spell": ["/Deck.spell"] }))
    const owen = draftsOf("owen@spell")
    expect(await owen.builtPathOf("/Deck.spell.js")).toBe(join(drafts, "__build.owen", "Deck.spell.js"))
    expect(await draftsOf("owen@acme").builtPathOf("/Deck.spell.js")).toBeUndefined()
    await owen.saveBuilt("/Deck.spell.js", "new build")
    expect(await owen.builtPathOf("/Deck.spell.js")).toBe(join(drafts, "__build.owen@spell", "Deck.spell.js"))
  })

  test("a kept draft is named by your address, and listed to you alone", async () => {
    const owen = draftsOf("owen@spell")
    await owen.save("/Deck.spell", "kept\n")
    const { name } = await owen.keepDraft()
    expect(name).toMatch(/^deck\.[\d-]+\.draft\.owen@spell\.zip$/)
    expect((await owen.versions()).map((version) => version.name)).toEqual([name])
    expect(await draftsOf("owen@acme").versions()).toEqual([])
    expect(existsSync(join(folder, "versions", name))).toBe(true)
  })
})
