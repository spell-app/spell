/**
 * Tests of the built-files check (`spell built check`, `BuiltFiles`;  epic `spell-main` P4):  a made-up repo in a temp
 * folder, with its own list and tiny generators (node scripts), standing in for the epics pack, a library file and the
 * content snapshots.  Real git, real scratch copies;  no `yarn install` (the repo has no `yarn.lock`).
 */
import { execFileSync, spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

import { afterAll, beforeEach, describe, expect, test, vi } from "vite-plus/test"

import { BuiltFiles, type BuiltReport } from "spell/cli/commands/built"
import { Git } from "spell/server/Git"

const TEMP = realpathSync(mkdtempSync(join(tmpdir(), "built-check-")))
afterAll(() => rmSync(TEMP, { recursive: true, force: true }))
for (const [key, value] of Object.entries({ NAME: "Test", EMAIL: "test@example.com" })) {
  process.env[`GIT_AUTHOR_${key}`] = value
  process.env[`GIT_COMMITTER_${key}`] = value
}

/** The list:  a pack (with its own check), a library, and snapshots (review, sources, tests that fail). */
const LIST = `// the made-up repo's built files
{
  "generators": [
    {
      "name": "epics pack",
      "outputs": ["pack/epics.catalog.ts"],
      "cwd": ".",
      "run": ["node", "tools/pack.mjs"],
      "check": ["node", "tools/pack.mjs", "--check"]
    },
    {
      "name": "spell libraries",
      "outputs": ["library/**/*.lib.ts"],
      "cwd": "library",
      "run": ["node", "../tools/library.mjs"]
    },
    {
      "name": "content snapshots",
      "outputs": ["snapshots/**"],
      "cwd": ".",
      "run": ["node", "tools/snapshots.mjs"],
      "review": "it's what the compiler writes now",
      "sources": ["compiler/**"],
      "testsMayFail": true
    }
  ]
}
`

/** Generators:  each output a function of its sources, so a source changed without a rebuild leaves it stale. */
const TOOLS: Record<string, string> = {
  "tools/pack.mjs": `import { readdirSync, readFileSync, writeFileSync } from "node:fs"
const tags = readdirSync("components").filter((file) => file.endsWith(".en.ts")).sort()
const text = "// GENERATED\\nexport const TAGS = " + JSON.stringify(tags) + "\\n"
if (process.argv.includes("--check")) {
  let now = ""
  try { now = readFileSync("pack/epics.catalog.ts", "utf8") } catch {}
  process.exit(now === text ? 0 : 1)
}
writeFileSync("pack/epics.catalog.ts", text)
`,
  "tools/library.mjs": `import { readFileSync, writeFileSync } from "node:fs"
const source = readFileSync("people/People.spell", "utf8")
writeFileSync("people/people.lib.ts", "// GENERATED\\nexport const SOURCE = " + JSON.stringify(source.trim()) + "\\n")
`,
  "tools/snapshots.mjs": `import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
mkdirSync("snapshots", { recursive: true })
writeFileSync("snapshots/Game.snapshot.js", "// " + readFileSync("compiler/style.txt", "utf8").trim() + "\\n")
// another test fails, for its own reasons
process.exit(1)
`
}

/** A fresh repo:  sources, the list and the tools, every output current, committed on `main`. */
function freshRepo(): string {
  const repo = mkdtempSync(join(TEMP, "repo-"))
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(repo, path)), { recursive: true })
    writeFileSync(join(repo, path), text)
  }
  write(".epic/generators.json5", LIST)
  for (const [path, text] of Object.entries(TOOLS)) write(path, text)
  write("components/Page.en.ts", "export default {}\n")
  write("pack/.keep", "")
  write("library/people/People.spell", "a person has a name\n")
  write("compiler/style.txt", "comments inline\n")
  git(repo, "init", "-q", "-b", "main")
  // the snapshots' tool exits 1 by design:  another of its tests fails
  for (const tool of ["pack.mjs", "snapshots.mjs"]) spawnSync("node", [`tools/${tool}`], { cwd: repo, stdio: "ignore" })
  execFileSync("node", ["../tools/library.mjs"], { cwd: join(repo, "library") })
  git(repo, "add", "-A")
  git(repo, "commit", "-q", "-m", "first")
  return repo
}

/** `git <args>` in `repo`:  its output. */
function git(repo: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim()
}

/** Write `text` to `path` in `repo` and commit it, without rebuilding anything. */
function commitSource(repo: string, path: string, text: string): void {
  mkdirSync(dirname(join(repo, path)), { recursive: true })
  writeFileSync(join(repo, path), text)
  git(repo, "add", "-A")
  git(repo, "commit", "-q", "-m", `edit ${path}`)
}

/** Each kind's state, by name. */
function states(report: BuiltReport): Record<string, string> {
  return Object.fromEntries(report.results.map((result) => [result.name, result.state]))
}

let repo: string
beforeEach(() => {
  repo = freshRepo()
})

describe("BuiltFiles.check()", { timeout: 60_000 }, () => {
  test("a clean repo:  every kind current, nothing to fix, and the checkout untouched", () => {
    const report = new BuiltFiles(repo).check()
    expect(states(report)).toEqual({
      "epics pack": "current",
      "spell libraries": "current",
      // no compiler change since the snapshots were committed
      "content snapshots": "skipped"
    })
    expect(BuiltFiles.hasProblems(report)).toBe(false)
    expect(BuiltFiles.lines(report).at(-1)).toMatch(
      /^0 stale of 2 kinds checked, 1 skipped  \(HEAD \(\w+\), as committed\)$/
    )
    expect(git(repo, "status", "--porcelain")).toBe("")
    expect(git(repo, "worktree", "list")).not.toMatch(/spell-built-/)
  })

  test("the scratch checkout's git worktree add and remove get minutes, not Git.run()'s default seconds", () => {
    const run = vi.spyOn(Git, "run")
    try {
      new BuiltFiles(repo).check()
      const worktree = run.mock.calls.filter(([args]) => args[0] === "worktree" && args[1] !== "prune")
      expect(worktree.map(([args]) => args[1])).toEqual(["add", "remove"])
      for (const [, , options] of worktree) expect(options?.timeout).toBe(BuiltFiles.SCRATCH_TIMEOUT)
      expect(BuiltFiles.SCRATCH_TIMEOUT).toBeGreaterThanOrEqual(5 * 60_000)
    } finally {
      run.mockRestore()
    }
  })

  test("a stale pack file and a stale library file:  both named, with what to run;  nothing here changed", () => {
    commitSource(repo, "components/Card.en.ts", "export default {}\n")
    commitSource(repo, "library/people/People.spell", "a person has a name and a birthday\n")
    const catalog = readFileSync(join(repo, "pack/epics.catalog.ts"), "utf8")
    const report = new BuiltFiles(repo).check()
    expect(states(report)).toMatchObject({ "epics pack": "stale", "spell libraries": "stale" })
    expect(report.results.find(({ name }) => name === "spell libraries")!.files).toEqual([
      "library/people/people.lib.ts"
    ])
    expect(BuiltFiles.hasProblems(report)).toBe(true)
    expect(BuiltFiles.lines(report)).toEqual([
      "stale:  epics pack (pack/epics.catalog.ts)",
      "  run:  node tools/pack.mjs   in the repo's root",
      "stale:  spell libraries (library/people/people.lib.ts)",
      "  run:  node ../tools/library.mjs   in library/",
      "skipped:  content snapshots  (none of its sources changed since its files last did)",
      expect.stringMatching(/^2 stale of 2 kinds checked, 1 skipped/)
    ])
    expect(readFileSync(join(repo, "pack/epics.catalog.ts"), "utf8")).toBe(catalog)
    expect(git(repo, "status", "--porcelain")).toBe("")
  })

  test("--at:  the revision asked for, not HEAD", () => {
    const before = git(repo, "rev-parse", "HEAD")
    commitSource(repo, "components/Card.en.ts", "export default {}\n")
    expect(states(new BuiltFiles(repo).check({ at: before }))["epics pack"]).toBe("current")
    expect(states(new BuiltFiles(repo).check())["epics pack"]).toBe("stale")
  })

  test("a compiler change:  the snapshots rebuilt in the scratch copy, stale, and to be read", () => {
    commitSource(repo, "compiler/style.txt", "comments in the description\n")
    const report = new BuiltFiles(repo).check()
    expect(states(report)["content snapshots"]).toBe("stale")
    expect(BuiltFiles.lines(report)).toContain(
      "  run:  node tools/snapshots.mjs   in the repo's root   -- it's what the compiler writes now"
    )
  })

  test("a build that fails:  FAILED, with its last lines", () => {
    commitSource(repo, "tools/library.mjs", "console.error('no such library');  process.exit(3)\n")
    const report = new BuiltFiles(repo).check()
    expect(states(report)["spell libraries"]).toBe("failed")
    expect(BuiltFiles.lines(report).join("\n")).toMatch(/FAILED:  spell libraries\n.*failed:\n\s+no such library/)
    expect(BuiltFiles.hasProblems(report)).toBe(true)
  })
})

describe("BuiltFiles.fix()", { timeout: 60_000 }, () => {
  test("rebuilds the stale ones in place, after which a check passes", () => {
    commitSource(repo, "components/Card.en.ts", "export default {}\n")
    commitSource(repo, "library/people/People.spell", "a person has a name and a birthday\n")
    const report = new BuiltFiles(repo).fix()
    expect(states(report)).toMatchObject({ "epics pack": "stale", "spell libraries": "stale" })
    expect(BuiltFiles.hasProblems(report)).toBe(false)
    expect(BuiltFiles.lines(report)[0]).toBe("rebuilt:  epics pack (pack/epics.catalog.ts)")
    expect(git(repo, "diff", "--name-only").split("\n").sort()).toEqual([
      "library/people/people.lib.ts",
      "pack/epics.catalog.ts"
    ])
    git(repo, "commit", "-qam", "rebuilt")
    expect(BuiltFiles.hasProblems(new BuiltFiles(repo).check())).toBe(false)
  })

  test("a review kind:  rewritten, left uncommitted, and still a problem until someone commits it", () => {
    writeFileSync(join(repo, "compiler/style.txt"), "comments in the description\n")
    const report = new BuiltFiles(repo).fix()
    expect(states(report)["content snapshots"]).toBe("stale")
    expect(BuiltFiles.hasProblems(report)).toBe(true)
    expect(BuiltFiles.lines(report)).toContain("  read the diff, then commit it:  it's what the compiler writes now")
    expect(readFileSync(join(repo, "snapshots/Game.snapshot.js"), "utf8")).toBe("// comments in the description\n")
  })

  test("--since:  a kind with sources only when the branch changed one", () => {
    git(repo, "branch", "start")
    commitSource(repo, "components/Card.en.ts", "export default {}\n")
    expect(states(new BuiltFiles(repo).fix({ since: "start" }))["content snapshots"]).toBe("skipped")
    commitSource(repo, "compiler/style.txt", "comments in the description\n")
    expect(states(new BuiltFiles(repo).fix({ since: "start" }))["content snapshots"]).toBe("stale")
  })

  test("only the kinds named;  an unknown one throws, naming the kinds", () => {
    commitSource(repo, "components/Card.en.ts", "export default {}\n")
    expect(new BuiltFiles(repo).fix({ names: ["spell libraries"] }).results.map(({ name }) => name)).toEqual([
      "spell libraries"
    ])
    expect(() => new BuiltFiles(repo).fix({ names: ["icons"] })).toThrow(
      "no built kind 'icons';  kinds:  epics pack, spell libraries, content snapshots"
    )
  })
})

describe("BuiltFiles.kindsOf()", () => {
  test("no list:  no kinds;  a line of the wrong shape:  a TypeError naming the file", () => {
    expect(BuiltFiles.kindsOf(TEMP)).toEqual([])
    writeFileSync(
      join(repo, BuiltFiles.FILE),
      '{ "generators": [{ "name": "x", "outputs": [], "cwd": ".", "run": ["y"] }] }'
    )
    expect(() => BuiltFiles.kindsOf(repo)).toThrow(/generators\.json5's generator 1 must be/)
  })

  test("the kit's own list reads, every kind with outputs and a command", () => {
    const kinds = BuiltFiles.kindsOf(join(import.meta.dirname, "..", "..", ".."))
    expect(kinds.map(({ name }) => name)).toContain("spell libraries")
    expect(kinds.find(({ name }) => name === "spell libraries")!.run).toContain("--all")
    expect(kinds.at(-1)).toMatchObject({ name: "content snapshots", review: expect.any(String) })
  })
})
