import { execFileSync } from "child_process"
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { dirname, join } from "path"
import { afterAll, describe, expect, test, vi } from "vite-plus/test"

import type { BuiltReport, BuiltResult } from "spell/cli/commands/built"
import { BuiltFilesMerge } from "spell/epic/command/BuiltFilesMerge"
import type { BuiltCheckRun } from "spell/epic/command/command.types"
import { Requests } from "spell/epic/command/Requests"

/**
 * `epic merge`'s built-files step (epic `spell-main` P4, Owen's Q2:  A):  a scratch repo laid out as Spell's (its list
 * of built files, a `bin/spell.mjs`), branch `tool` in a worktree, and a stand-in for `spell built check`.
 */
const REPO = realpathSync(mkdtempSync(join(tmpdir(), "merge-built-")))
const WORKTREE = join(REPO, ".claude", "worktrees", "tool")
const HOME = realpathSync(mkdtempSync(join(tmpdir(), "merge-built-home-")))
const OLD_HOME = process.env.SPELL_EPIC_HOME
process.env.SPELL_EPIC_HOME = HOME
for (const [key, value] of Object.entries({ NAME: "test", EMAIL: "test@example.com" })) {
  process.env[`GIT_AUTHOR_${key}`] = value
  process.env[`GIT_COMMITTER_${key}`] = value
}
afterAll(() => {
  rmSync(REPO, { recursive: true, force: true })
  rmSync(HOME, { recursive: true, force: true })
  if (OLD_HOME === undefined) delete process.env.SPELL_EPIC_HOME
  else process.env.SPELL_EPIC_HOME = OLD_HOME
})

git("init", "-q", "-b", "main")
commit(".gitignore", ".claude/\n", "ignore worktrees")
commit(".epic/generators.json5", '{ "generators": [] }\n', "the list")
commit("bin/spell.mjs", "// the kit's spell\n", "the kit")
commit("pack/epics.catalog.ts", "// as built\n", "built")
git("branch", "tool")
git("worktree", "add", "-q", WORKTREE, "tool")

/** A result of `state` for kind `name`. */
function result(name: string, state: BuiltResult["state"], files: string[] = [], review?: string): BuiltResult {
  return { name, state, files, fix: "yarn pack:build   in epic/", ...(review ? { review } : {}) }
}

/** A stand-in check:  `does` runs first (a fix's writes), then it answers `results`;  every call kept. */
function stubCheck(results: BuiltResult[], does: () => void = () => {}) {
  const calls: { args: string[]; cwd: string }[] = []
  const check: BuiltCheckRun = (args, cwd) => {
    calls.push({ args, cwd })
    does()
    return { checked: "test", fixed: args.includes("--fix"), results } satisfies BuiltReport
  }
  return { check, calls }
}

describe("BuiltFilesMerge.keepCurrent()", () => {
  test("nothing stale:  says nothing, commits nothing;  checked in the clean worktree, in place, since main", () => {
    commit("src/a.ts", "a", "P1", WORKTREE)
    const head = git("rev-parse", "tool")
    const { check, calls } = stubCheck([result("epics pack", "current")])
    expect(new BuiltFilesMerge(check).keepCurrent("tool", REPO)).toEqual([])
    expect(calls).toEqual([{ args: ["--fix", "--since", "main"], cwd: WORKTREE }])
    expect(git("rev-parse", "tool")).toBe(head)
  })

  test("a stale one:  rebuilt and committed in the branch, one fix: commit, and said", () => {
    const { check } = stubCheck([result("epics pack", "stale", ["pack/epics.catalog.ts"])], () =>
      writeFileSync(join(WORKTREE, "pack/epics.catalog.ts"), "// rebuilt\n")
    )
    expect(new BuiltFilesMerge(check).keepCurrent("tool", REPO)).toEqual([
      "built files rebuilt and committed in tool:",
      "  epics pack:  pack/epics.catalog.ts"
    ])
    expect(git("-C", WORKTREE, "log", "-1", "--format=%B")).toBe(
      "fix: the built files match their sources again\n\n" +
        "Rebuilt by epic merge (spell built check --fix):\n- epics pack:  pack/epics.catalog.ts"
    )
    expect(git("-C", WORKTREE, "status", "--porcelain")).toBe("")
  })

  test("the content snapshots changed:  stops, left uncommitted for someone to read;  nothing committed", () => {
    const head = git("rev-parse", "tool")
    const snapshot = result(
      "content snapshots",
      "stale",
      ["tests/Game.snapshot.js"],
      "it's what the compiler writes now"
    )
    const { check } = stubCheck([snapshot], () => commitless("tests/Game.snapshot.js", "// new\n"))
    expect(() => new BuiltFilesMerge(check).keepCurrent("tool", REPO)).toThrow(
      /content snapshots \(tests\/Game\.snapshot\.js\):  rewritten in its worktree .*NOT committed:  read the diff \(it's what the compiler writes now\), commit it, then epic merge again;  nothing merged/
    )
    expect(git("rev-parse", "tool")).toBe(head)
    expect(readFileSync(join(WORKTREE, "tests/Game.snapshot.js"), "utf8")).toBe("// new\n")
    rmSync(join(WORKTREE, "tests"), { recursive: true })
  })

  test("someone's uncommitted work in the worktree:  checked in place, no scratch copy;  stale:  rebuilt, NOT committed, and it stops", () => {
    const head = git("rev-parse", "tool")
    writeFileSync(join(WORKTREE, "src/a.ts"), "another agent, mid-change")
    const { check, calls } = stubCheck([result("epics pack", "stale", ["pack/epics.catalog.ts"])], () =>
      writeFileSync(join(WORKTREE, "pack/epics.catalog.ts"), "// rebuilt\n")
    )
    expect(() => new BuiltFilesMerge(check).keepCurrent("tool", REPO)).toThrow(
      /built files out of date in the branch:  epics pack \(pack\/epics\.catalog\.ts\):  rebuilt in its worktree .*NOT committed, as it holds other uncommitted work:  commit them with it .*then epic merge again;  nothing merged/
    )
    expect(calls).toEqual([{ args: ["--fix", "--since", "main"], cwd: WORKTREE }])
    expect(git("rev-parse", "tool")).toBe(head)
    expect(readFileSync(join(WORKTREE, "src/a.ts"), "utf8")).toBe("another agent, mid-change")
    expect(readFileSync(join(WORKTREE, "pack/epics.catalog.ts"), "utf8")).toBe("// rebuilt\n")
    git("-C", WORKTREE, "checkout", "--", "src/a.ts", "pack/epics.catalog.ts")
  })

  test("someone's uncommitted work, nothing stale:  the merge goes on, their work untouched", () => {
    writeFileSync(join(WORKTREE, "src/a.ts"), "another agent, mid-change")
    const { check } = stubCheck([result("epics pack", "current")])
    expect(new BuiltFilesMerge(check).keepCurrent("tool", REPO)).toEqual([])
    expect(readFileSync(join(WORKTREE, "src/a.ts"), "utf8")).toBe("another agent, mid-change")
    git("-C", WORKTREE, "checkout", "--", "src/a.ts")
  })

  test("a branch with no worktree:  checked in a scratch copy of it, from the main checkout, which never changes", () => {
    git("branch", "loose", "tool")
    const { check, calls } = stubCheck([result("epics pack", "current")])
    expect(new BuiltFilesMerge(check).keepCurrent("loose", REPO)).toEqual([])
    expect(calls).toEqual([{ args: ["--at", "loose", "--since", "main"], cwd: REPO }])
  })

  test("a build that failed:  stops, with its lines", () => {
    const failed = { ...result("spell libraries", "failed"), why: "compile failed:\n  no such library" }
    const { check } = stubCheck([failed])
    expect(() => new BuiltFilesMerge(check).keepCurrent("tool", REPO)).toThrow(
      /couldn't check the built files:  spell libraries:  compile failed:\n  no such library\nnothing merged/
    )
  })
})

describe("epic merge, with the step (mergeTakingMain)", () => {
  test("a stale one:  rebuilt and committed in the branch first, so main gets it;  snapshots:  main never moves", () => {
    commit("src/b.ts", "b", "P2", WORKTREE)
    const out = vi.spyOn(process.stdout, "write").mockImplementation(() => true)
    try {
      const { check } = stubCheck([result("epics pack", "stale", ["pack/epics.catalog.ts"])], () =>
        writeFileSync(join(WORKTREE, "pack/epics.catalog.ts"), "// rebuilt for P2\n")
      )
      const { commits } = Requests.mergeTakingMain("tool", REPO, { built: check })[0]!
      expect(commits.at(-1)).toMatch(/fix: the built files match their sources again$/)
      expect(readFileSync(join(REPO, "pack/epics.catalog.ts"), "utf8")).toBe("// rebuilt for P2\n")

      commit("src/c.ts", "c", "P3", WORKTREE)
      const before = git("rev-parse", "main")
      const snapshot = result("content snapshots", "stale", ["tests/x.snap.js"], "read it")
      const stops = stubCheck([snapshot], () => commitless("tests/x.snap.js", "new"))
      expect(() => Requests.mergeTakingMain("tool", REPO, { built: stops.check })).toThrow(/nothing merged/)
      expect(git("rev-parse", "main")).toBe(before)
    } finally {
      out.mockRestore()
    }
  })
})

/** `git <args>` in the main checkout. */
function git(...args: string[]): string {
  return execFileSync("git", args, { cwd: REPO, encoding: "utf8" }).trim()
}

/** Commit `file` holding `text` in `cwd`, with `message`. */
function commit(file: string, text: string, message: string, cwd = REPO): void {
  mkdirSync(dirname(join(cwd, file)), { recursive: true })
  writeFileSync(join(cwd, file), text)
  execFileSync("git", ["add", file], { cwd })
  execFileSync("git", ["commit", "-q", "-m", message], { cwd })
}

/** Write `file` in the worktree, uncommitted:  what a rebuild leaves. */
function commitless(file: string, text: string): void {
  mkdirSync(dirname(join(WORKTREE, file)), { recursive: true })
  writeFileSync(join(WORKTREE, file), text)
}
