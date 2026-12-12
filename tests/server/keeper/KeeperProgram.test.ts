import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vite-plus/test"

import { KeeperProgram } from "spell/server/keeper"

/**
 * A stand-in keeper:  writes its folder to `<home>/cwd.txt`, then the keeper's record naming itself, and stays up a
 * moment, so `start()` finds it live.
 */
const STAND_IN = `
const { writeFileSync } = require("node:fs")
const { join } = require("node:path")
const home = process.argv[1]
writeFileSync(join(home, "cwd.txt"), process.cwd())
writeFileSync(process.env.SPELL_KEEPER_FILE, JSON.stringify({ pid: process.pid, base: "http://127.0.0.1:1", token: "t", keeper: "spell" }))
setTimeout(() => {}, 5000)
`

let home = ""

afterEach(() => {
  vi.unstubAllEnvs()
  if (home) rmSync(home, { recursive: true, force: true })
})

// epic `epic-engine` I515:  a keeper started from a worktree's folder ran that worktree's code for days
describe("KeeperProgram.start()", () => {
  it("runs the keeper in the folder it was given, never the caller's", async () => {
    home = realpathSync(mkdtempSync(join(tmpdir(), "keeper-start-")))
    vi.stubEnv("SPELL_KEEPER_FILE", join(home, "server-keeper.json"))
    const kit = join(home, "kit")
    mkdirSync(kit)
    const program = new KeeperProgram({ home, command: [process.execPath, "-e", STAND_IN, home], kit })
    const record = await program.start()
    try {
      expect(readFileSync(join(home, "cwd.txt"), "utf8")).toBe(kit)
      expect(record.keeper).toBe("spell")
    } finally {
      process.kill(record.pid)
    }
  })

  it("runs it in its home by default, which is in no checkout", () => {
    home = realpathSync(mkdtempSync(join(tmpdir(), "keeper-start-")))
    expect(new KeeperProgram({ home, command: ["node"] }).cwd).toBe(home)
  })
})

describe("KeeperProgram.runsItsKit", () => {
  it("is true on the kit's own code, or with no kit named;  false on another checkout's", () => {
    const thisKit = join(import.meta.dirname, "..", "..", "..")
    expect(new KeeperProgram({ command: ["node"], kit: thisKit }).runsItsKit).toBe(true)
    expect(new KeeperProgram({ command: ["node"] }).runsItsKit).toBe(true)
    expect(new KeeperProgram({ command: ["node"], kit: tmpdir() }).runsItsKit).toBe(false)
  })
})
