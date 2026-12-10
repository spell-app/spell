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

import { BuiltFiles, type BuiltReport, fingerprint } from "spell/cli/commands/built"
import { Git } from "spell/server/Git"

const TEMP = realpathSync(mkdtempSync(join(tmpdir(), "built-check-")))
afterAll(() => rmSync(TEMP, { recursive: true, force: true }))
for (const [key, value] of Object.entries({ NAME: "Test", EMAIL: "test@example.com" })) {
  process.env[`GIT_AUTHOR_${key}`] = value
  process.env[`GIT_COMMITTER_${key}`] = value
}

/** The list:  a pack (with its own check), a library, and snapshots (review, whenChanged, tests that fail);  each with its sources. */
const LIST = `// the made-up repo's built files
{
  "generators": [
    {
      "name": "epics pack",
      "outputs": ["pack/epics.catalog.ts"],
      "cwd": ".",
      "run": ["node", "tools/pack.mjs"],
      "check": ["node", "tools/pack.mjs", "--check"],
      "sources": ["components/**", "tools/pack.mjs"]
    },
    {
      "name": "spell libraries",
      "outputs": ["library/**/*.lib.ts"],
      "cwd": "library",
      "run": ["node", "../tools/library.mjs"],
      "sources": ["library/**/*.spell", "tools/library.mjs"]
    },
    {
      "name": "content snapshots",
      "outputs": ["snapshots/**"],
      "cwd": ".",
      "run": ["node", "tools/snapshots.mjs"],
      "review": "it's what the compiler writes now",
      "sources": ["compiler/**"],
      "whenChanged": true,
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

describe("only what changed, and passes remembered (epic `spell-main` I10)", { timeout: 60_000 }, () => {
  /** `check()` with `Git.run` watched:  the report, and whether it made a scratch copy. */
  function watched(options: Parameters<BuiltFiles["check"]>[0] = {}): { report: BuiltReport; scratch: boolean } {
    const run = vi.spyOn(Git, "run")
    try {
      const report = new BuiltFiles(repo).check(options)
      return { report, scratch: run.mock.calls.some(([args]) => args[0] === "worktree" && args[1] === "add") }
    } finally {
      run.mockRestore()
    }
  }

  test("--since, a push touching nothing a kind is built from:  every kind skipped, and no scratch copy", () => {
    git(repo, "branch", "start")
    commitSource(repo, "README.md", "a repo\n")
    const { report, scratch } = watched({ since: "start" })
    expect(states(report)).toEqual({
      "epics pack": "skipped",
      "spell libraries": "skipped",
      "content snapshots": "skipped"
    })
    expect(scratch).toBe(false)
    expect(BuiltFiles.hasProblems(report)).toBe(false)
    expect(BuiltFiles.lines(report).at(-1)).toMatch(/^0 stale of 0 kinds checked, 3 skipped/)
  })

  test("--since, a generator's source changed:  just that kind is checked", () => {
    git(repo, "branch", "start")
    commitSource(repo, "library/people/People.spell", "a person has a name and a birthday\n")
    const { report, scratch } = watched({ since: "start" })
    expect(states(report)).toEqual({
      "epics pack": "skipped",
      "spell libraries": "stale",
      "content snapshots": "skipped"
    })
    expect(scratch).toBe(true)
  })

  test("--since, the list or yarn.lock changed:  every kind with sources is checked", () => {
    git(repo, "branch", "start")
    commitSource(repo, "yarn.lock", "# a new package\n")
    expect(states(watched({ since: "start" }).report)).toEqual({
      "epics pack": "current",
      "spell libraries": "current",
      "content snapshots": "current"
    })
  })

  test("a pass remembered:  the same files again, skipped without a scratch copy;  a source or its generator changed, checked", () => {
    expect(states(watched().report)).toMatchObject({ "epics pack": "current", "spell libraries": "current" })
    const again = watched()
    expect(states(again.report)).toMatchObject({ "epics pack": "skipped", "spell libraries": "skipped" })
    expect(again.report.results[0]!.why).toBe("passed before, and nothing it's built from changed")
    expect(again.scratch).toBe(false)
    expect(git(repo, "status", "--porcelain")).toBe("")

    commitSource(repo, "library/people/People.spell", "a person has a name and a birthday\n")
    expect(states(watched().report)).toMatchObject({ "epics pack": "skipped", "spell libraries": "stale" })
    commitSource(repo, "tools/pack.mjs", `${TOOLS["tools/pack.mjs"]}// a comment\n`)
    expect(states(watched().report)["epics pack"]).toBe("current")
    expect(states(watched({ cache: false }).report)["epics pack"]).toBe("current")
  })

  test("a kind's list entry changed:  its fingerprint differs, so it's checked again", () => {
    watched()
    commitSource(
      repo,
      ".epic/generators.json5",
      LIST.replace('"cwd": "library",', '"cwd": "library", "check": ["node", "-e", "process.exit(1)"],')
    )
    expect(states(watched().report)["spell libraries"]).not.toBe("skipped")
  })

  test("in place:  a pass remembered, then an uncommitted edit to a source is seen", () => {
    expect(states(new BuiltFiles(repo).fix())["spell libraries"]).toBe("current")
    expect(states(new BuiltFiles(repo).fix())["spell libraries"]).toBe("skipped")
    writeFileSync(join(repo, "library/people/People.spell"), "a person has a name and a birthday\n")
    expect(states(new BuiltFiles(repo).fix())["spell libraries"]).toBe("stale")
    expect(readFileSync(join(repo, "library/people/people.lib.ts"), "utf8")).toContain("birthday")
  })

  test("the fingerprint:  each file's hash among its sources and outputs, and nothing else", () => {
    const [pack] = BuiltFiles.kindsOf(repo)
    const files = new Map([
      ["components/Page.en.ts", "a"],
      ["pack/epics.catalog.ts", "b"],
      ["README.md", "c"]
    ])
    const print = fingerprint(pack!, files)
    expect(fingerprint(pack!, new Map([...files, ["README.md", "d"]]))).toBe(print)
    expect(fingerprint(pack!, new Map([...files, ["components/Page.en.ts", "e"]]))).not.toBe(print)
    expect(fingerprint(pack!, new Map([...files, ["pack/epics.catalog.ts", "e"]]))).not.toBe(print)
    expect(fingerprint(pack!, new Map([...files, ["yarn.lock", "f"]]))).not.toBe(print)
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

describe(
  "in place:  a data-only kind, checked in the checkout, its outputs set aside (epic `spell-main` T8)",
  {
    timeout: 60_000
  },
  () => {
    /** A data-only generator:  the components' names, written through `SPELL_BUILT_OUT` as `builtOutputPath()` does. */
    const DATA_TOOL = `import { mkdirSync, readdirSync, writeFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
const file = resolve("data/tags.json")
const out = process.env.SPELL_BUILT_OUT
  ? join(process.env.SPELL_BUILT_OUT, relative(process.env.SPELL_BUILT_ROOT, file))
  : file
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, JSON.stringify(readdirSync("components").sort()) + "\\n")
`

    /** The list with the data kind added first, `inPlace`. */
    const withData = (tool = "tools/data.mjs") =>
      LIST.replace(
        '"generators": [',
        `"generators": [
    {
      "name": "site data",
      "outputs": ["data/**"],
      "cwd": ".",
      "run": ["node", "${tool}"],
      "sources": ["components/**", "tools/data.mjs"],
      "inPlace": true
    },`
      )

    beforeEach(() => {
      writeFileSync(join(repo, "tools/data.mjs"), DATA_TOOL)
      writeFileSync(join(repo, BuiltFiles.FILE), withData())
      execFileSync("node", ["tools/data.mjs"], { cwd: repo })
      git(repo, "add", "-A")
      git(repo, "commit", "-q", "-m", "site data")
      git(repo, "branch", "start")
    })

    /** `check()` with `Git.run` watched:  the report, whether it made a scratch copy, and `git status` before and after. */
    function watched(options: Parameters<BuiltFiles["check"]>[0] = {}) {
      const status = () => git(repo, "status", "--porcelain", "--untracked-files=all")
      const before = status()
      const run = vi.spyOn(Git, "run")
      try {
        const report = new BuiltFiles(repo).check({ cache: false, ...options })
        const scratch = run.mock.calls.some(([args]) => args[0] === "worktree" && args[1] === "add")
        return { report, scratch, before, after: status() }
      } finally {
        run.mockRestore()
      }
    }

    /** The commands run, each where and with what env:  `yarn install` pretends to pass, the rest run. */
    const recording = () =>
      vi.fn((command: string[], cwd: string, env?: Record<string, string>) => {
        if (command.join(" ") === "yarn install") return { status: 0, output: "" }
        const run = spawnSync(command[0]!, command.slice(1), { cwd, encoding: "utf8", env: { ...process.env, ...env } })
        return { status: run.status, output: `${run.stdout}${run.stderr}` }
      })

    /** Each kind checked in place, by name. */
    const inPlace = (report: BuiltReport) => report.results.filter((each) => each.inPlace).map(({ name }) => name)

    test("current, then stale:  no scratch copy, the stale file named, the checkout's files untouched", () => {
      const current = watched({ names: ["site data"] })
      expect(states(current.report)).toEqual({ "site data": "current" })
      expect(inPlace(current.report)).toEqual(["site data"])
      expect(current.scratch).toBe(false)

      commitSource(repo, "components/Card.en.ts", "export default {}\n")
      writeFileSync(join(repo, "notes.txt"), "someone's untracked file\n")
      const stale = watched({ since: "start" })
      expect(states(stale.report)).toEqual({
        "site data": "stale",
        "epics pack": "stale",
        "spell libraries": "skipped",
        "content snapshots": "skipped"
      })
      expect(stale.report.results[0]).toMatchObject({ inPlace: true, files: ["data/tags.json"] })
      expect(BuiltFiles.lines(stale.report).slice(0, 2)).toEqual([
        "stale:  site data (data/tags.json)",
        "  run:  node tools/data.mjs   in the repo's root"
      ])
      expect(stale.after).toBe(stale.before)
      expect(readFileSync(join(repo, "data/tags.json"), "utf8")).toBe('["Page.en.ts"]\n')
    })

    test("only in-place kinds to check:  no scratch copy and no install, though the repo has a yarn.lock", () => {
      commitSource(repo, "yarn.lock", "# packages\n")
      mkdirSync(join(repo, "node_modules"))
      writeFileSync(join(repo, "node_modules/.yarn-state.yml"), "# installed\n")
      git(repo, "branch", "-f", "start")
      commitSource(repo, "components/Card.en.ts", "export default {}\n")
      const runner = recording()
      const report = new BuiltFiles(repo, undefined, runner).check({ since: "start", names: ["site data"] })
      expect(states(report)).toEqual({ "site data": "stale" })
      expect(runner.mock.calls.map(([command]) => command.join(" "))).toEqual(["node tools/data.mjs"])
    })

    test("a source edited and not committed:  the scratch copy, which checks what's committed", () => {
      writeFileSync(join(repo, "components/Card.en.ts"), "export default {}\n")
      const { report, scratch, before, after } = watched({ names: ["site data"] })
      expect(states(report)).toEqual({ "site data": "current" })
      expect(inPlace(report)).toEqual([])
      expect(scratch).toBe(true)
      expect(after).toBe(before)
    })

    test("the packages not installed off yarn.lock as it is, or a revision not HEAD:  the scratch copy", () => {
      commitSource(repo, "yarn.lock", "# packages\n")
      const runner = recording()
      const report = new BuiltFiles(repo, undefined, runner).check({ names: ["site data"], cache: false })
      expect(inPlace(report)).toEqual([])
      expect(runner.mock.calls.map(([command]) => command.join(" "))).toEqual(["yarn install", "node tools/data.mjs"])
      const head = git(repo, "rev-parse", "HEAD")
      commitSource(repo, "README.md", "a repo\n")
      expect(watched({ names: ["site data"], at: head }).scratch).toBe(true)
    })

    test("a push of both:  the data kind in place, the scratch copy for the library alone", () => {
      commitSource(repo, "components/Card.en.ts", "export default {}\n")
      commitSource(repo, "library/people/People.spell", "a person has a name and a birthday\n")
      const { report, scratch, before, after } = watched({ since: "start" })
      expect(states(report)).toMatchObject({ "site data": "stale", "spell libraries": "stale" })
      expect(inPlace(report)).toEqual(["site data"])
      expect(scratch).toBe(true)
      expect(after).toBe(before)
    })

    test("marked inPlace, yet its run writes into the checkout:  failed, saying so", () => {
      writeFileSync(join(repo, "tools/careless.mjs"), DATA_TOOL.replace("process.env.SPELL_BUILT_OUT\n", "false\n"))
      writeFileSync(join(repo, BuiltFiles.FILE), withData("tools/careless.mjs"))
      git(repo, "add", "-A")
      git(repo, "commit", "-q", "-m", "careless")
      commitSource(repo, "components/Card.en.ts", "export default {}\n")
      const report = new BuiltFiles(repo).check({ names: ["site data"], cache: false })
      expect(report.results[0]).toMatchObject({ state: "failed", inPlace: true, files: ["data/tags.json"] })
      expect(report.results[0]!.why).toMatch(/builtOutputPath/)
    })
  }
)
