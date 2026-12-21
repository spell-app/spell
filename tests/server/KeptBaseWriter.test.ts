import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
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

  test("a clash leaves the base as it was, and is reported again until it's settled, the file untouched", () => {
    const theirs = LINES("a", "theirs", "c", "d", "e", "f")
    writer.write("a.txt", ABC)
    writeFileSync(join(target, "a.txt"), LINES("a", "mine", "c", "d", "e", "f"))
    expect(writer.write("a.txt", theirs).action).toBe("clashed")
    expect(readFileSync(join(bases, "a.txt"), "utf8")).toBe(ABC)
    const clashed = read("a.txt")
    // the same text again, then another:  the same clash, never a merge into the markers
    expect(writer.write("a.txt", theirs).action).toBe("clashed")
    expect(writer.write("a.txt", LINES("a", "theirs", "c", "d", "e", "LATER")).action).toBe("clashed")
    expect(read("a.txt")).toBe(clashed)
    expect(readFileSync(join(bases, "a.txt"), "utf8")).toBe(ABC)
  })

  test("a clash settled by hand, either way:  the next write merges cleanly, and the base moves on", () => {
    const theirs = LINES("a", "theirs", "c", "d", "e", "f")
    const later = LINES("a", "theirs", "c", "d", "e", "LATER")
    for (const [path, settled] of [
      ["mine.txt", "mine"],
      ["theirs.txt", "theirs"],
      ["both.txt", "mine and theirs"]
    ] as const) {
      writer.write(path, ABC)
      writeFileSync(join(target, path), LINES("a", "mine", "c", "d", "e", "f"))
      expect(writer.write(path, theirs).action).toBe("clashed")
      writeFileSync(join(target, path), LINES("a", settled, "c", "d", "e", "f"))
      // the text it clashed with, again:  nothing left to merge
      expect(writer.write(path, theirs).action).toBe(settled === "theirs" ? "unchanged" : "merged")
      expect(read(path)).toBe(LINES("a", settled, "c", "d", "e", "f"))
      expect(readFileSync(join(bases, path), "utf8")).toBe(theirs)
      // a later text:  merged into the settled file, from the text it was settled against
      expect(writer.write(path, later).action).toBe(settled === "theirs" ? "written" : "merged")
      expect(read(path)).toBe(LINES("a", settled, "c", "d", "e", "LATER"))
      expect(readFileSync(join(bases, path), "utf8")).toBe(later)
    }
  })

  test("a clash settled, then a later text clashing with the settlement:  a new clash, from the settled base", () => {
    const theirs = LINES("a", "theirs", "c", "d", "e", "f")
    writer.write("a.txt", ABC)
    writeFileSync(join(target, "a.txt"), LINES("a", "mine", "c", "d", "e", "f"))
    writer.write("a.txt", theirs)
    writeFileSync(join(target, "a.txt"), LINES("a", "mine", "c", "d", "e", "f"))
    expect(writer.write("a.txt", LINES("a", "theirs again", "c", "d", "e", "f")).action).toBe("clashed")
    expect(readFileSync(join(bases, "a.txt"), "utf8")).toBe(theirs)
    expect(read("a.txt")).toMatch(/<<<<<<<[\s\S]*mine[\s\S]*theirs again[\s\S]*>>>>>>>/)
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
    // no base to keep:  none is made until the clash is settled
    expect(existsSync(join(bases, "a.txt"))).toBe(false)
    expect(writer.write("a.txt", LINES("generated")).action).toBe("clashed")
    writeFileSync(join(target, "a.txt"), LINES("by hand"))
    expect(writer.write("a.txt", LINES("generated")).action).toBe("merged")
    expect(read("a.txt")).toBe(LINES("by hand"))
    expect(readFileSync(join(bases, "a.txt"), "utf8")).toBe(LINES("generated"))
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
