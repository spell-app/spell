import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeEach, describe, expect, test } from "vite-plus/test"

import { SRV } from "spell/server"

const TOP = mkdtempSync(join(tmpdir(), "kept-base-"))
afterAll(() => rmSync(TOP, { recursive: true, force: true }))

const LINES = (...lines: string[]) => `${lines.join("\n")}\n`
const ABC = LINES("a", "b", "c", "d", "e", "f")

describe("KeptBaseWriter", () => {
  let writer: SRV.KeptBaseWriter
  let target: string
  let bases: string
  const read = (path: string) => readFileSync(join(target, path), "utf8")
  beforeEach(() => {
    const folder = mkdtempSync(join(TOP, "case-"))
    target = join(folder, "app")
    bases = join(folder, "bases")
    mkdirSync(target)
    writer = new SRV.KeptBaseWriter({ target, basesFolder: bases })
  })

  test("first write:  written, and the base is kept", () => {
    expect(writer.write("src/a.txt", ABC)).toEqual({ path: "src/a.txt", action: "written" })
    expect(read("src/a.txt")).toBe(ABC)
    expect(readFileSync(join(bases, "src/a.txt"), "utf8")).toBe(ABC)
  })

  test("unchanged:  the file already holds the new text", () => {
    writer.write("a.txt", ABC)
    expect(writer.write("a.txt", ABC).action).toBe("unchanged")
  })

  test("not edited:  overwritten with the new text", () => {
    writer.write("a.txt", ABC)
    expect(writer.write("a.txt", LINES("a", "B", "c", "d", "e", "f")).action).toBe("written")
    expect(read("a.txt")).toBe(LINES("a", "B", "c", "d", "e", "f"))
  })

  test("edited by hand:  the new text merges into the edit", () => {
    writer.write("a.txt", ABC)
    writeFileSync(join(target, "a.txt"), LINES("mine", "b", "c", "d", "e", "f"))
    expect(writer.write("a.txt", LINES("a", "b", "c", "d", "e", "NEW")).action).toBe("merged")
    expect(read("a.txt")).toBe(LINES("mine", "b", "c", "d", "e", "NEW"))
    // the merge's new text is the base now:  writing it again changes nothing
    expect(writer.write("a.txt", LINES("a", "b", "c", "d", "e", "NEW")).action).toBe("merged")
    expect(read("a.txt")).toBe(LINES("mine", "b", "c", "d", "e", "NEW"))
  })

  test("a clash:  conflict markers in the file, reported", () => {
    writer.write("a.txt", ABC)
    writeFileSync(join(target, "a.txt"), LINES("a", "mine", "c", "d", "e", "f"))
    expect(writer.write("a.txt", LINES("a", "theirs", "c", "d", "e", "f")).action).toBe("clashed")
    expect(read("a.txt")).toMatch(/<<<<<<<[\s\S]*mine[\s\S]*theirs[\s\S]*>>>>>>>/)
  })

  test("deleted after a first write:  stays deleted", () => {
    writer.write("a.txt", ABC)
    rmSync(join(target, "a.txt"))
    expect(writer.write("a.txt", LINES("x")).action).toBe("deleted")
    expect(() => read("a.txt")).toThrow()
  })

  test("a file with no base (made by hand):  merged against an empty base, so it clashes unless the same", () => {
    writeFileSync(join(target, "a.txt"), LINES("by hand"))
    expect(writer.write("a.txt", LINES("generated")).action).toBe("clashed")
    expect(read("a.txt")).toMatch(/<<<<<<<[\s\S]*by hand[\s\S]*generated[\s\S]*>>>>>>>/)
    writeFileSync(join(target, "b.txt"), ABC)
    expect(writer.write("b.txt", ABC).action).toBe("unchanged")
    expect(readFileSync(join(bases, "b.txt"), "utf8")).toBe(ABC)
  })

  test("`report` lists every write in order", () => {
    writer.write("a.txt", ABC)
    writer.write("b.txt", ABC)
    writer.write("a.txt", ABC)
    expect(writer.report.map((each) => `${each.path}:${each.action}`)).toEqual([
      "a.txt:written",
      "b.txt:written",
      "a.txt:unchanged"
    ])
  })
})
