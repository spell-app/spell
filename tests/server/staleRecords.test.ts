import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, test } from "vite-plus/test"

import { SRV } from "spell/server"

const DIR = mkdtempSync(join(tmpdir(), "stale-records-"))
afterAll(() => rmSync(DIR, { recursive: true, force: true }))

/** A pid that has ended. */
const DEAD = spawnSync(process.execPath, ["-e", ""]).pid!
const LIVE = process.pid
const NOW = Date.now()
const DAY = 24 * 60 * 60 * 1000

/** A fresh folder `name` with `files` in it, each `[name, content, age in ms]`. */
function make(name: string, files: [string, string, number][]): string {
  const root = join(DIR, name)
  rmSync(root, { recursive: true, force: true })
  mkdirSync(root)
  for (const [file, content, age] of files) {
    writeFileSync(join(root, file), content)
    const at = new Date(NOW - age)
    utimesSync(join(root, file), at, at)
  }
  return root
}

describe("sweepStaleRecords", () => {
  test("clears a gone server's records and old log;  keeps a running one's, whatever its files", () => {
    const root = make("mixed", [
      [".spell-server.json", JSON.stringify({ pid: LIVE }), DAY],
      [".spell-server.token.json", JSON.stringify({ pid: LIVE, token: "t" }), DAY],
      [".spell-server.log", "", 2 * DAY],
      [".spell-server.apollo-1a2b3c4d.json", JSON.stringify({ pid: DEAD }), DAY],
      [".spell-server.apollo-1a2b3c4d.token.json", JSON.stringify({ pid: DEAD, token: "t" }), DAY],
      [".spell-server.apollo-1a2b3c4d.code.json", JSON.stringify({ pid: DEAD, files: {} }), DAY],
      [".spell-server.apollo-1a2b3c4d.log", "", 2 * DAY],
      [".spell-server.zed-5e6f7a8b.log", "", 3 * DAY],
      ["notes.txt", "", DAY]
    ])
    const removed = SRV.sweepStaleRecords(root, NOW).sort()
    expect(removed).toEqual(
      [
        ".spell-server.apollo-1a2b3c4d.json",
        ".spell-server.apollo-1a2b3c4d.token.json",
        ".spell-server.apollo-1a2b3c4d.code.json",
        ".spell-server.apollo-1a2b3c4d.log",
        ".spell-server.zed-5e6f7a8b.log"
      ].sort()
    )
    expect(readdirSync(root).sort()).toEqual([
      ".spell-server.json",
      ".spell-server.log",
      ".spell-server.token.json",
      "notes.txt"
    ])
  })

  test("a live pid in ANY file of a group keeps the whole group", () => {
    const root = make("group", [
      [".spell-server.b-11111111.json", JSON.stringify({ pid: DEAD }), DAY],
      [".spell-server.b-11111111.editor.json", JSON.stringify({ url: "x", pid: LIVE }), DAY],
      [".spell-server.b-11111111.log", "", 5 * DAY],
      [".spell-server.c-22222222.restart.json", JSON.stringify({ pid: DEAD, pids: [DEAD, LIVE] }), DAY]
    ])
    expect(SRV.sweepStaleRecords(root, NOW)).toEqual([])
    expect(readdirSync(root)).toHaveLength(4)
  })

  test("a start in progress is left:  records written a moment ago, a log under a day old", () => {
    const root = make("starting", [
      [".spell-server.d-33333333.json", JSON.stringify({ pid: DEAD }), 5_000],
      [".spell-server.d-33333333.token.json", JSON.stringify({ pid: DEAD }), DAY],
      [".spell-server.d-33333333.log", "", 5_000]
    ])
    expect(SRV.sweepStaleRecords(root, NOW)).toEqual([])
  })

  test("a file that isn't JSON counts as no pid;  a missing folder, nothing", () => {
    const root = make("junk", [[".spell-server.e-44444444.json", "{ not json", DAY]])
    expect(SRV.sweepStaleRecords(root, NOW)).toEqual([".spell-server.e-44444444.json"])
    expect(existsSync(join(root, ".spell-server.e-44444444.json"))).toBe(false)
    expect(SRV.sweepStaleRecords(join(DIR, "none"), NOW)).toEqual([])
  })
})
