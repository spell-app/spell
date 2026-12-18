import { execFileSync } from "child_process"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from "fs"
import { tmpdir } from "os"
import { dirname, join } from "path"
import { afterAll, describe, expect, test } from "vite-plus/test"

import { type Generator } from "spell/epic/command/command.types"
import { MainMerge } from "spell/epic/command/MainMerge"

/**
 * Throwaway repos:
 * - `src/{a,b}.txt`:  the source
 * - `gen/`:  its generated output, with a hashed chunk name as a site bundle has
 * - `packages/p/src/__snapshots__/x.test.ts.snap`:  a snapshot of both, and of the two together
 */
const TEMP = realpathSync(mkdtempSync(join(tmpdir(), "merge-main-")))
afterAll(() => rmSync(TEMP, { recursive: true, force: true }))

/** Clears `gen/`, then writes `out.txt` (a + b) and `chunk-<length>.txt`. */
const BUILD = `
const fs = require("fs")
const text = fs.readFileSync("src/a.txt", "utf8") + fs.readFileSync("src/b.txt", "utf8")
fs.rmSync("gen", { recursive: true, force: true })
fs.mkdirSync("gen")
fs.writeFileSync("gen/out.txt", text)
fs.writeFileSync("gen/chunk-" + text.length + ".txt", text)
`

/** Writes the snapshot file as Vitest would:  entries `a 1`, `b 1` and `ab 1`, run in `packages/p`. */
const SNAP = `
const fs = require("fs")
const a = fs.readFileSync("../../src/a.txt", "utf8").trim()
const b = fs.readFileSync("../../src/b.txt", "utf8").trim()
const entry = (key, value) => "exports[\`" + key + "\`] = \`\\"" + value + "\\"\`;\\n"
fs.writeFileSync("src/__snapshots__/x.test.ts.snap",
  "// Vitest Snapshot v1\\n\\n" + entry("a 1", a) + "\\n" + entry("ab 1", a + b) + "\\n" + entry("b 1", b))
`

const GENERATORS: Generator[] = [{ name: "gen", outputs: ["gen/**"], cwd: ".", run: ["node", "-e", BUILD] }]
const OPTIONS = { generators: GENERATORS, snapshotUpdate: () => ["node", "-e", SNAP] }

describe("MainMerge.run()", () => {
  test("generated files changed on both sides are regenerated, orphan chunks go, and a new snapshot is flagged", () => {
    const repo = makeRepo("generated")
    change(repo, "main", { "src/a.txt": "A2\n" })
    change(repo, "wip", { "src/b.txt": "B2\n" })

    const report = new MainMerge({ root: repo, ...OPTIONS }).run()
    expect(report).toMatchObject({ branch: "wip", result: "merged", conflicts: [], unstaged: [] })
    expect(report.regenerated.map((step) => step.name)).toEqual(["gen", "p snapshots"])
    expect(read(repo, "gen/out.txt")).toBe("A2\nB2\n")
    expect(readdirSync(join(repo, "gen")).sort()).toEqual(["chunk-6.txt", "out.txt"])
    expect(report.review).toEqual([{ file: "packages/p/src/__snapshots__/x.test.ts.snap", keys: ["ab 1"] }])
    expect(git(repo, "log", "-1", "--format=%s")).toBe("Merge main into wip")
    expect(git(repo, "status", "--porcelain")).toBe("")
  })

  test("another file in conflict stops it mid-merge;  `continue` finishes once it's resolved", () => {
    const repo = makeRepo("other")
    change(repo, "main", { "src/a.txt": "main's A\n" })
    change(repo, "wip", { "src/a.txt": "wip's A\n" })

    const stopped = new MainMerge({ root: repo, ...OPTIONS }).run()
    expect(stopped).toMatchObject({ result: "conflicts", conflicts: ["src/a.txt"], regenerated: [] })
    expect(existsSync(join(repo, ".git", "MERGE_HEAD"))).toBe(true)
    expect(() => new MainMerge({ root: repo, ...OPTIONS }).run()).toThrow(/a merge is in progress/)

    writeFileSync(join(repo, "src/a.txt"), "both A\n")
    git(repo, "add", "src/a.txt")
    const done = new MainMerge({ root: repo, ...OPTIONS }).run("continue")
    expect(done.result).toBe("merged")
    expect(read(repo, "gen/out.txt")).toBe("both A\nB\n")
    expect(git(repo, "status", "--porcelain")).toBe("")
  })

  test("files the merged `.gitignore` ignores that `main` changed or added leave the index, kept on disk", () => {
    const repo = makeRepo("untracked")
    change(repo, "main", { "built/x.js": "main's build\n", "my.local": "tracked, though ignored\n" })
    git(repo, "merge", "-q", "main")
    // wip stops committing `built/`;  main changes x.js (a modify / delete conflict) and adds y.js
    put(repo, { ".gitignore": "built/\n*.local\n" })
    git(repo, "rm", "-q", "-r", "--cached", "built")
    git(repo, "add", ".gitignore")
    git(repo, "commit", "-q", "-m", "untrack built/")
    change(repo, "main", {
      "built/x.js": "main's newer build\n",
      "built/y.js": "a new chunk\n",
      "my.local": "changed\n"
    })
    put(repo, { "built/x.js": "wip's own build\n" })

    const report = new MainMerge({ root: repo, ...OPTIONS }).run()
    expect(report).toMatchObject({ result: "merged", conflicts: [], untracked: ["built/x.js", "built/y.js"] })
    expect(git(repo, "ls-files", "built", "my.local")).toBe("my.local")
    expect(existsSync(join(repo, "built/x.js"))).toBe(true)
    expect(git(repo, "status", "--porcelain")).toBe("")
  })

  test("a file only this machine's `.git/info/exclude` ignores stays tracked", () => {
    const repo = makeRepo("local-exclude")
    change(repo, "wip", { "src/wip.txt": "the branch's own work\n" })
    change(repo, "main", { ".ignore": "!/spell-*/\n" })
    writeFileSync(join(repo, ".git/info/exclude"), "/.ignore\n")

    const report = new MainMerge({ root: repo, ...OPTIONS }).run()
    expect(report.untracked).toEqual([])
    expect(git(repo, "ls-files", ".ignore")).toBe(".ignore")
  })

  test("epic init --local's links and config, listed only in .git/info/exclude:  never uncommitted (epic-engine P69)", () => {
    const repo = makeRepo("local-setup")
    change(repo, "wip", { "src/wip.txt": "the branch's own work\n" })
    change(repo, "main", { "src/main.txt": "main's\n" })
    mkdirSync(join(TEMP, "local-setup.epics", "epics"), { recursive: true })
    symlinkSync(join(TEMP, "local-setup.epics", "epics"), join(repo, "epics"))
    mkdirSync(join(repo, ".epic"))
    writeFileSync(join(repo, ".epic", "config.json5"), '{ "localSetup": true }\n')
    writeFileSync(join(repo, ".git/info/exclude"), "/.epic/\n/epics\n")

    const report = new MainMerge({ root: repo, ...OPTIONS }).run()
    expect(report).toMatchObject({ result: "merged", unstaged: [] })
    expect(git(repo, "status", "--porcelain")).toBe("")
  })

  test("up to date, fast-forward, and refusals", () => {
    const repo = makeRepo("simple")
    expect(new MainMerge({ root: repo, ...OPTIONS }).run().result).toBe("up-to-date")
    change(repo, "main", { "src/a.txt": "A2\n" })
    expect(new MainMerge({ root: repo, ...OPTIONS }).run().result).toBe("fast-forward")
    expect(read(repo, "src/a.txt")).toBe("A2\n")

    // an uncommitted file the merge doesn't change:  left alone, and it fast-forwards (I406)
    writeFileSync(join(repo, "src/b.txt"), "dirty\n")
    expect(new MainMerge({ root: repo, ...OPTIONS }).run()).toMatchObject({ result: "up-to-date" })
    change(repo, "main", { "src/a.txt": "A3\n" }, ["src/b.txt"])
    expect(new MainMerge({ root: repo, ...OPTIONS }).run()).toMatchObject({
      result: "fast-forward",
      leftAlone: ["src/b.txt"]
    })
    expect(read(repo, "src/b.txt")).toBe("dirty\n")
    // one it changes:  refused, naming it
    change(repo, "main", { "src/b.txt": "B3\n" }, ["src/b.txt"])
    expect(() => new MainMerge({ root: repo, ...OPTIONS }).run()).toThrow(/files the merge changes.*\n  src\/b.txt$/s)
    expect(read(repo, "src/b.txt")).toBe("dirty\n")
    expect(() => new MainMerge({ root: repo, ...OPTIONS }).run("continue")).toThrow(/no merge in progress/)
  })

  test("main moved and the worktree has another agent's uncommitted file:  merged aside, the file untouched (I406)", () => {
    const repo = makeRepo("aside")
    change(repo, "main", { "src/a.txt": "A2\n" })
    change(repo, "wip", { "src/b.txt": "B2\n", "docs/notes.txt": "notes\n" })
    put(repo, { "docs/notes.txt": "an agent's notes, mid-change\n", "docs/new.txt": "a new file\n" })
    git(repo, "add", "docs/new.txt")

    const report = new MainMerge({ root: repo, ...OPTIONS }).run()
    expect(report).toMatchObject({ result: "merged", aside: true, conflicts: [], unstaged: [] })
    expect(report.leftAlone?.sort()).toEqual(["docs/new.txt", "docs/notes.txt"])
    // both sides changed the generated files:  rebuilt here, from the merged source, and committed on their own
    expect(report.regenerated.map((step) => step.name)).toEqual(["gen", "p snapshots"])
    expect(read(repo, "gen/out.txt")).toBe("A2\nB2\n")
    expect(readdirSync(join(repo, "gen")).sort()).toEqual(["chunk-6.txt", "out.txt"])
    expect(report.review).toEqual([{ file: "packages/p/src/__snapshots__/x.test.ts.snap", keys: ["ab 1"] }])
    expect(git(repo, "log", "-2", "--format=%s").split("\n")).toEqual([
      "merge-main:  generated files rebuilt from the merged source",
      "Merge main into wip"
    ])
    // the uncommitted files exactly as they were, the staged one still staged;  no temporary worktree left
    expect(read(repo, "docs/notes.txt")).toBe("an agent's notes, mid-change\n")
    expect(git(repo, "status", "--porcelain")).toBe("A  docs/new.txt\n M docs/notes.txt")
    expect(git(repo, "worktree", "list").split("\n")).toHaveLength(1)
  })

  describe("merged aside, a conflict:  kept open in its temporary worktree (spell-main J11)", () => {
    /** `wip` and `main` both change `src/a.txt`;  another agent's uncommitted `src/b.txt` and new `docs/new.txt`. */
    function conflicted(name: string) {
      const repo = makeRepo(name)
      change(repo, "main", { "src/a.txt": "main's A\n" })
      change(repo, "wip", { "src/a.txt": "wip's A\n" })
      put(repo, { "src/b.txt": "mid-change\n", "docs/new.txt": "a new file\n" })
      const before = git(repo, "rev-parse", "HEAD")
      const report = new MainMerge({ root: repo, ...OPTIONS, by: "tester" }).run()
      return { repo, before, report, folder: report.keptOpen! }
    }

    /** The other agent's files exactly as they were, the branch where it was or `at`. */
    function untouched(repo: string, at: string) {
      expect(git(repo, "rev-parse", "HEAD")).toBe(at)
      expect(read(repo, "src/b.txt")).toBe("mid-change\n")
      expect(git(repo, "status", "--porcelain")).toBe("M src/b.txt\n?? docs/")
    }

    test("the conflict stops it, kept open in the epic home and stamped;  nothing here changes", () => {
      const { repo, before, report, folder } = conflicted("open-conflict")
      expect(report).toMatchObject({ result: "conflicts", aside: true, conflicts: ["src/a.txt"] })
      expect(folder).toBe(realpathSync(MainMerge.openPlace(repo, "wip").folder))
      expect(read(folder, "src/a.txt")).toMatch(/^<<<<<<< /m)
      expect(MainMerge.openMerge(repo)).toMatchObject({
        branch: "wip",
        head: before,
        upstream: "main",
        folder,
        conflicts: ["src/a.txt"],
        by: "tester"
      })
      expect(MainMerge.ownerOf(join(folder, "src"))).toBe(repo)
      untouched(repo, before)
    })

    test("a second merge is refused, naming the open one;  `--continue` with markers left is refused", () => {
      const { repo, before, folder } = conflicted("open-twice")
      expect(() => new MainMerge({ root: repo, ...OPTIONS }).run()).toThrow(
        new RegExp(`a merge of main into wip is already open in ${folder}, started by tester at .*--abort`)
      )
      // still in conflict:  stopped again
      expect(new MainMerge({ root: repo, ...OPTIONS }).run("continue")).toMatchObject({
        result: "conflicts",
        conflicts: ["src/a.txt"],
        keptOpen: folder
      })
      // added with its markers still in
      git(folder, "add", "src/a.txt")
      expect(() => new MainMerge({ root: repo, ...OPTIONS }).run("continue")).toThrow(
        /conflict markers are left in src\/a.txt.*nothing merged/
      )
      expect(MainMerge.openMerge(repo)).toBeDefined()
      untouched(repo, before)
    })

    test("`--continue` once settled there:  committed, the branch moved to it, the temporary worktree gone", () => {
      const { repo, folder } = conflicted("open-continue")
      put(folder, { "src/a.txt": "both A\n" })
      git(folder, "add", "src/a.txt")

      const done = new MainMerge({ root: repo, ...OPTIONS }).run("continue")
      expect(done).toMatchObject({ result: "merged", aside: true, conflicts: [], unstaged: [] })
      expect(git(repo, "show", "HEAD:src/a.txt")).toBe("both A")
      expect(git(repo, "log", "-1", "--format=%s", "--merges")).toBe("Merge main into wip")
      expect(read(repo, "src/a.txt")).toBe("both A\n")
      expect(MainMerge.openMerge(repo)).toBeUndefined()
      expect(existsSync(folder)).toBe(false)
      expect(git(repo, "worktree", "list").split("\n")).toHaveLength(1)
      expect(read(repo, "src/b.txt")).toBe("mid-change\n")
      expect(git(repo, "status", "--porcelain")).toBe("M src/b.txt\n?? docs/")
    })

    test("`--abort` drops it and changes nothing;  then nothing's left to continue or abort", () => {
      const { repo, before, folder } = conflicted("open-abort")
      expect(new MainMerge({ root: repo, ...OPTIONS }).run("abort")).toMatchObject({
        result: "aborted",
        keptOpen: folder
      })
      expect(existsSync(folder)).toBe(false)
      expect(MainMerge.openMerge(repo)).toBeUndefined()
      expect(git(repo, "worktree", "list").split("\n")).toHaveLength(1)
      untouched(repo, before)
      expect(() => new MainMerge({ root: repo, ...OPTIONS }).run("continue")).toThrow(/no merge in progress/)
      expect(() => new MainMerge({ root: repo, ...OPTIONS }).run("abort")).toThrow(/no merge in progress/)
    })

    test("the branch moved since it was opened:  `--continue` refuses, kept open to `--abort`", () => {
      const { repo, folder } = conflicted("open-stale")
      put(folder, { "src/a.txt": "both A\n" })
      git(folder, "add", "src/a.txt")
      put(repo, { "src/c.txt": "C\n" })
      git(repo, "add", "src/c.txt")
      git(repo, "commit", "-q", "-m", "more wip", "--", "src/c.txt")
      const moved = git(repo, "rev-parse", "HEAD")

      expect(() => new MainMerge({ root: repo, ...OPTIONS }).run("continue")).toThrow(
        /wip has moved since the merge in .* was started .*can't go on:  `epic worktree merge-main --abort`/
      )
      expect(existsSync(folder)).toBe(true)
      new MainMerge({ root: repo, ...OPTIONS }).run("abort")
      untouched(repo, moved)
    })
  })

  test("a fast-forward stopped half way:  what git had rewritten is put back, a file matching neither is named (I516)", () => {
    const repo = makeRepo("half-done")
    change(repo, "main", { "src/a.txt": "A2\n", "src/new.txt": "main's new file\n", "src/c.txt": "C\n" })
    change(repo, "main", { "src/b.txt": "B2\n" })
    const before = git(repo, "rev-parse", "HEAD")
    // as git left it, killed mid-checkout:  two files at main's version, one half written;  the index untouched
    put(repo, { "src/a.txt": "A2\n", "src/new.txt": "main's new file\n", "src/b.txt": "B2-half" })

    const files = ["src/a.txt", "src/b.txt", "src/new.txt", "gen/out.txt"]
    expect(MainMerge.putBack(repo, "main", files)).toEqual({
      putBack: ["src/a.txt", "src/new.txt"],
      left: ["src/b.txt"]
    })
    expect(read(repo, "src/a.txt")).toBe("A\n")
    expect(existsSync(join(repo, "src/new.txt"))).toBe(false)
    expect(read(repo, "src/b.txt")).toBe("B2-half")
    expect(git(repo, "status", "--porcelain")).toBe("M src/b.txt")
    expect(git(repo, "rev-parse", "HEAD")).toBe(before)
  })

  test("a fast-forward git refuses:  git's reason, never its progress;  nothing moved (I516)", () => {
    const repo = makeRepo("refused")
    change(repo, "main", { "src/new.txt": "main's\n" })
    put(repo, { "src/new.txt": "someone's own\n" })
    expect(() => MainMerge.fastForward(repo, "main", { verb: "merge-main" })).toThrow(
      /^merge-main:  `git merge --ff-only` to main didn't finish:  .*would be overwritten.*\nThe branch didn't move\.\nNothing merged:  run it again\.$/s
    )
    expect(read(repo, "src/new.txt")).toBe("someone's own\n")
  })

  test("generated files left uncommitted are moved aside, then it merges;  someone's change still refuses", () => {
    process.env.SPELL_EPIC_HOME = join(TEMP, "home")
    const repo = makeRepo("strays")
    put(repo, { ".gitattributes": read(repo, ".gitattributes") + "lib/*.ts linguist-generated\n", "lib/x.ts": "1\n" })
    git(repo, "add", "-A")
    git(repo, "commit", "-q", "-m", "a compiled file")
    change(repo, "main", { "src/a.txt": "A2\n" })
    put(repo, { "lib/x.ts": "2\n", "lib/x.ts.map": "{}", "gen/out.txt": "stale" })

    // the merge changes `gen/out.txt`:  moved aside;  the others it doesn't change are left alone (I406)
    const report = new MainMerge({ root: repo, ...OPTIONS }).run()
    expect(report).toMatchObject({
      result: "merged",
      ditched: ["gen/out.txt"],
      leftAlone: ["lib/x.ts", "lib/x.ts.map"]
    })
    expect(read(join(report.ditchedTo!), "gen/out.txt")).toBe("stale")
    expect(read(repo, "gen/out.txt")).toBe("A2\nB\n")
    expect(read(repo, "lib/x.ts")).toBe("2\n")

    // someone's change in a file the merge changes still refuses, naming the agent changing it
    change(repo, "main", { "src/b.txt": "B2\n" }, ["lib/x.ts"])
    put(repo, { "src/b.txt": "mine\n" })
    const claimOf = (path: string) => (path === "src/b.txt" ? { name: "seo-r3", claim: "src/" } : undefined)
    expect(() => new MainMerge({ root: repo, ...OPTIONS, claimOf }).run()).toThrow(
      /commit them first.*\n  src\/b.txt:  seo-r3 is changing it \(src\/\)$/s
    )
    expect(read(repo, "src/b.txt")).toBe("mine\n")
    delete process.env.SPELL_EPIC_HOME
  })

  test("a generated file a running agent claims is never moved aside:  refused, naming it;  nothing changed (T77)", () => {
    process.env.SPELL_EPIC_HOME = join(TEMP, "home")
    const repo = makeRepo("claimed")
    change(repo, "main", { "src/a.txt": "A2\n" })
    put(repo, { "gen/out.txt": "rebuilt by an agent" })
    const claimOf = (path: string) => (path.startsWith("gen/") ? { name: "seo-pack", claim: "gen/" } : undefined)

    expect(() => new MainMerge({ root: repo, ...OPTIONS, claimOf }).run()).toThrow(
      /another agent is changing would be moved aside.*\n  gen\/out.txt:  seo-pack is changing it \(gen\/\)/s
    )
    expect(read(repo, "gen/out.txt")).toBe("rebuilt by an agent")
    expect(read(repo, "src/a.txt")).not.toBe("A2\n")
    delete process.env.SPELL_EPIC_HOME
  })

  test("a merge or fast-forward that changed the lockfile installs the packages;  a failed install is reported", () => {
    const repo = makeRepo("lockfile")
    const marker = join(TEMP, "lockfile-installed")
    const install = ["node", "-e", `require("fs").appendFileSync(${JSON.stringify(marker)}, "x")`]
    // no lockfile change:  no install
    change(repo, "main", { "src/a.txt": "A2\n" })
    expect(new MainMerge({ root: repo, ...OPTIONS, install }).run().installed).toBeUndefined()
    expect(existsSync(marker)).toBe(false)

    change(repo, "main", { "yarn.lock": "v2\n" })
    expect(new MainMerge({ root: repo, ...OPTIONS, install }).run()).toMatchObject({
      result: "fast-forward",
      installed: { command: install.join(" "), root: repo, changed: ["yarn.lock"], ok: true }
    })
    change(repo, "wip", { "src/b.txt": "B2\n" })
    change(repo, "main", { "yarn.lock": "v3\n" })
    expect(new MainMerge({ root: repo, ...OPTIONS, install }).run()).toMatchObject({
      result: "merged",
      installed: { changed: ["yarn.lock"], ok: true }
    })
    expect(read(TEMP, "lockfile-installed")).toBe("xx")
    // a package.json, anywhere:  installed too (T89)
    change(repo, "main", { "app/package.json": "{}\n" })
    expect(new MainMerge({ root: repo, ...OPTIONS, install }).run().installed).toMatchObject({
      changed: ["app/package.json"],
      ok: true
    })

    change(repo, "main", { "yarn.lock": "v4\n" })
    const failing = new MainMerge({ root: repo, ...OPTIONS, install: ["node", "-e", "process.exit(1)"] }).run()
    expect(failing.installed).toMatchObject({ ok: false })
  })
})

/**
 * A stand-in for `spell ui rename --write`:  `<old-tag` => `<new-tag` in each file it's given,
 * printing each file it changed as the real one does (`<file>:  <rename> (x2)`), from the folder it runs in
 */
const RENAME = `
const fs = require("fs"), path = require("path")
let files = 0
for (const file of process.argv.slice(1)) {
  const text = fs.readFileSync(file, "utf8")
  const count = text.split("<old-tag").length - 1
  if (!count) continue
  files++
  fs.writeFileSync(file, text.replaceAll("<old-tag", "<new-tag"))
  console.log(path.relative(process.cwd(), file) + ":  <old-tag> => <new-tag>" + (count > 1 ? " (x" + count + ")" : ""))
}
console.log("rewrote old names in " + files + " files")
`

describe("the rename step (`renameOldNames()`)", () => {
  /** A merge of `main` into a branch that wrote the old tag in its own files, run as `epic worktree merge-main` is. */
  const mergeWith = (repo: string, rename: string[]) =>
    MainMerge.runAll(repo, "start", (root) => new MainMerge({ root, ...OPTIONS, rename, kitRoot: root }))[0]!

  test("the branch's own files with an old name are rewritten and committed on their own;  main's and generated ones aren't", () => {
    const repo = makeRepo("rename")
    const outside = join(TEMP, "rename-content")
    put(outside, { "page.html": "<old-tag>\n" })
    change(repo, "main", { "src/a.txt": "A2\n", "docs/main.html": "<old-tag> left by main\n" })
    change(repo, "wip", {
      "docs/page.html": "<old-tag></old-tag>\n<old-tag x>\n",
      "src/b.txt": "<old-tag>\n",
      "docs/clean.html": "nothing old\n"
    })
    // a link into the epic folder, as an older checkout had one
    symlinkSync(outside, join(repo, "epics"))
    git(repo, "add", "epics")
    git(repo, "commit", "-q", "-m", "a link")

    const report = mergeWith(repo, ["node", "-e", RENAME])
    expect(report.result).toBe("merged")
    expect(report.renameSkipped).toBeUndefined()
    expect(report.renamed).toEqual([
      { file: "docs/page.html", renames: ["<old-tag> => <new-tag> (2)"] },
      { file: "src/b.txt", renames: ["<old-tag> => <new-tag> (1)"] }
    ])
    expect(read(repo, "docs/page.html")).toBe("<new-tag></old-tag>\n<new-tag x>\n")
    // main's own file, the generated output and the epic folder:  untouched
    expect(read(repo, "docs/main.html")).toBe("<old-tag> left by main\n")
    expect(read(repo, "gen/out.txt")).toBe("A2\n<old-tag>\n")
    expect(read(outside, "page.html")).toBe("<old-tag>\n")
    expect(git(repo, "log", "-2", "--format=%s")).toBe(
      "merge-main:  old Spell UI names renamed (spell ui rename)\nMerge main into wip"
    )
    expect(git(repo, "show", "--name-only", "--format=", "HEAD")).toBe("docs/page.html\nsrc/b.txt")
    expect(git(repo, "status", "--porcelain")).toBe("")
  })

  test("a kit with no `ui rename`, or one that fails, is one line;  the merge stands", () => {
    const repo = makeRepo("rename-missing")
    change(repo, "main", { "src/a.txt": "A2\n" })
    change(repo, "wip", { "docs/page.html": "<old-tag>\n" })
    const report = mergeWith(repo, ["node", "-e", "console.error(\"error: unknown command 'ui'\");  process.exit(1)"])
    expect(report.result).toBe("merged")
    expect(report.renamed).toBeUndefined()
    expect(report.renameSkipped).toMatch(/failed, nothing renamed:  error: unknown command 'ui'$/)
    expect(read(repo, "docs/page.html")).toBe("<old-tag>\n")
    expect(git(repo, "log", "-1", "--format=%s")).toBe("Merge main into wip")
  })

  test("outside a Spell kit, no step;  a fast-forward has nothing of the branch's to read", () => {
    const repo = makeRepo("rename-none")
    expect(MainMerge.kitRootOf(repo)).toBeUndefined()
    change(repo, "main", { "docs/page.html": "<old-tag>\n" })
    const report = mergeWith(repo, ["node", "-e", RENAME])
    expect(report).toMatchObject({ result: "fast-forward" })
    expect(report.renamed).toBeUndefined()
    expect(read(repo, "docs/page.html")).toBe("<old-tag>\n")
    const kit = join(TEMP, "rename-kit")
    put(kit, { "bin/spell.mjs": "" })
    mkdirSync(join(kit, "spell-ui"))
    expect(MainMerge.kitRootOf(join(kit, "spell-ui"))).toBe(kit)
  })
})

/**
 * A repo's list as spell-app's `.epic/generators.json5` starts, in a throwaway checkout:
 * read as the merge reads it
 */
const REPO_GENERATORS = (() => {
  const dir = join(TEMP, "repo-generators")
  mkdirSync(join(dir, ".epic"), { recursive: true })
  const line = (name: string, output: string, cwd: string, run: string[]) =>
    JSON.stringify({ name, outputs: [output], cwd, run })
  writeFileSync(
    join(dir, ".epic/generators.json5"),
    '// in order\n{\n  "generators": [\n' +
      [
        line("yarn.lock", "yarn.lock", ".", ["yarn", "install"]),
        line("spell highlighter", "packages/ui/src/languages/spell.*", "packages/ui", ["yarn", "gen:spell"]),
        line("docs bundle", "packages/epics/tools/_assets/{emoji,lazy}/**", "packages/epics", ["node", "b.js"])
      ].join(",\n") +
      ",\n  ]\n}\n"
  )
  return MainMerge.generatorsOf(dir)
})()

describe("generatorsOf()", () => {
  test("a checkout's `.epic/generators.json5`, in order;  none without one;  a bad entry named", () => {
    expect(REPO_GENERATORS.slice(0, 2).map((generator) => generator.name)).toEqual(["yarn.lock", "spell highlighter"])
    const dir = join(TEMP, "generators-of")
    mkdirSync(join(dir, ".epic"), { recursive: true })
    expect(MainMerge.generatorsOf(dir)).toEqual([])
    writeFileSync(
      join(dir, ".epic/generators.json5"),
      '// a comment\n{ "generators": [{ "name": "gen", "outputs": ["gen/**"], "cwd": ".", "run": ["node", "x.js"] },] }\n'
    )
    expect(MainMerge.generatorsOf(dir)).toEqual(GENERATORS.map((g) => ({ ...g, run: ["node", "x.js"] })))
    writeFileSync(join(dir, ".epic/generators.json5"), '{ "generators": [{ "name": "gen" }] }')
    expect(() => MainMerge.generatorsOf(dir)).toThrow(/generator 1 must be/)
  })
})

describe("generatorsFor()", () => {
  test("the list's generators in order, then one snapshot run per package, with its test files", () => {
    const steps = MainMerge.generatorsFor(
      [
        "packages/spell/src/rules/__snapshots__/lists.test.ts.snap",
        "packages/epics/tools/_assets/lazy/spell-en.js",
        "packages/ui/src/languages/spell.en.bundle.js",
        "packages/spell/src/__snapshots__/SpellProject.test.ts.snap",
        "packages/ui/src/Thing.ts"
      ],
      REPO_GENERATORS
    )
    expect(steps.map(({ generator, files }) => [generator.name, generator.cwd, files.length])).toEqual([
      ["spell highlighter", "packages/ui", 1],
      ["docs bundle", "packages/epics", 1],
      ["spell snapshots", "packages/spell", 2]
    ])
    expect(steps[2].generator.run).toEqual([
      "yarn",
      "vp",
      "test",
      "run",
      "src/rules/lists.test.ts",
      "src/SpellProject.test.ts",
      "--update"
    ])
  })

  test("a snapshot under tests/<package>/ is that package's:  run in packages/<package>, its test found from there", () => {
    const steps = MainMerge.generatorsFor(
      [
        "tests/spell/src/rules/lists/__snapshots__/lists.test.ts.snap",
        "tests/core/src/__snapshots__/json.test.ts.snap"
      ],
      REPO_GENERATORS
    )
    expect(steps.map(({ generator }) => [generator.name, generator.cwd, generator.run])).toEqual([
      [
        "spell snapshots",
        "packages/spell",
        ["yarn", "vp", "test", "run", "../../tests/spell/src/rules/lists/lists.test.ts", "--update"]
      ],
      [
        "core snapshots",
        "packages/core",
        ["yarn", "vp", "test", "run", "../../tests/core/src/json.test.ts", "--update"]
      ]
    ])
  })

  test("a repo that's ONE package (spell-parser, the kit):  run in its part's folder at the root, else at the root", () => {
    // spell-parser's layout:  `markdown/` at its root, its tests in `tests/markdown/`;  no `packages/`
    const root = join(TEMP, "one-package")
    mkdirSync(join(root, "markdown"), { recursive: true })
    const steps = MainMerge.generatorsFor(
      ["tests/markdown/src/spec/__snapshots__/spec.test.ts.snap", "tests/gone/src/__snapshots__/x.test.ts.snap"],
      [],
      undefined,
      root
    )
    expect(steps.map(({ generator }) => [generator.name, generator.cwd, generator.run])).toEqual([
      [
        "markdown snapshots",
        "markdown",
        ["yarn", "vp", "test", "run", "../tests/markdown/src/spec/spec.test.ts", "--update"]
      ],
      ["root snapshots", ".", ["yarn", "vp", "test", "run", "tests/gone/src/x.test.ts", "--update"]]
    ])
    // a repo laid out as spell-app was:  `packages/<name>` first
    mkdirSync(join(root, "packages", "markdown"), { recursive: true })
    expect(MainMerge.packageFolder("markdown", root)).toBe("packages/markdown")
  })
})

describe("a repo that doesn't use Spell's tools", () => {
  test("snapshotUpdateOf():  the repo's own runner, or none at all", () => {
    const repo = join(TEMP, "runners")
    mkdirSync(repo)
    const packageJson = (name: string) =>
      put(repo, { "package.json": JSON.stringify({ devDependencies: { [name]: "1" } }) })
    expect(MainMerge.snapshotUpdateOf(repo)).toBeNull()
    packageJson("left-pad")
    expect(MainMerge.snapshotUpdateOf(repo)).toBeNull()
    packageJson("vitest")
    expect(MainMerge.snapshotUpdateOf(repo)?.(["a.test.ts"])).toEqual(["npx", "vitest", "run", "a.test.ts", "--update"])
    put(repo, { "pnpm-lock.yaml": "" })
    expect(MainMerge.snapshotUpdateOf(repo)?.(["a.test.ts"]).slice(0, 3)).toEqual(["pnpm", "exec", "vitest"])
    rmSync(join(repo, "pnpm-lock.yaml"))
    put(repo, { "yarn.lock": "" })
    packageJson("vite-plus")
    expect(MainMerge.snapshotUpdateOf(repo)?.(["a.test.ts"])).toEqual([
      "yarn",
      "vp",
      "test",
      "run",
      "a.test.ts",
      "--update"
    ])
  })

  test("generatorsFor():  a root lockfile gets its own tool first;  a listed generator wins;  no runner, no snapshot step", () => {
    const steps = MainMerge.generatorsFor(["package-lock.json", "tests/unit/__snapshots__/x.snap"], [], null)
    expect(steps.map(({ generator }) => generator.run)).toEqual([
      ["npm", "install", "--package-lock-only", "--ignore-scripts"]
    ])
    const listed = { name: "mine", outputs: ["package-lock.json"], cwd: ".", run: ["true"] }
    expect(MainMerge.generatorsFor(["package-lock.json"], [listed], null)).toEqual([
      { generator: listed, files: ["package-lock.json"] }
    ])
    expect(MainMerge.generatorsFor(["sub/package-lock.json"], [], null)).toEqual([])
  })

  test("package-lock.json in conflict:  no snapshot runner run, its tool regenerates it, and the merge commits", () => {
    const repo = join(TEMP, "npm-repo")
    mkdirSync(repo)
    git(repo, "init", "-q", "-b", "main")
    // stands in for npm:  fails on a file with no markers, then writes a settled lockfile
    const settle = `
      const fs = require("fs")
      if (!fs.readFileSync("package-lock.json", "utf8").includes("<<<<<<<")) process.exit(3)
      fs.writeFileSync("package-lock.json", "settled\\n")`
    put(repo, { "package.json": "{}\n", "package-lock.json": "base\n" })
    git(repo, "add", "-A")
    git(repo, "commit", "-q", "-m", "first")
    git(repo, "switch", "-q", "-c", "wip")
    put(repo, { "package-lock.json": "wip\n" })
    git(repo, "commit", "-q", "-am", "wip")
    git(repo, "switch", "-q", "main")
    put(repo, { "package-lock.json": "main\n" })
    git(repo, "commit", "-q", "-am", "main")
    git(repo, "switch", "-q", "wip")
    const generators = [{ name: "lock", outputs: ["package-lock.json"], cwd: ".", run: ["node", "-e", settle] }]
    const report = new MainMerge({ root: repo, generators, install: [], rename: [] }).run()
    expect(report.result).toBe("merged")
    expect(read(repo, "package-lock.json")).toBe("settled\n")
    expect(git(repo, "status", "--porcelain")).toBe("")
  })
})

describe("snapshotEntries()", () => {
  test("each `exports[...]` entry by key, values across lines, escaped backticks kept", () => {
    const text = '// Vitest Snapshot v1\n\nexports[`one 1`] = `\n"x"\n`;\n\nexports[`two \\` 1`] = `"y"`;\n'
    expect([...MainMerge.snapshotEntries(text)]).toEqual([
      ["one 1", '`\n"x"\n`'],
      ["two \\` 1", '`"y"`']
    ])
  })
})

////////////////
// ## Helpers
////////////////

/** A repo `<name>`:  `main` with the source, its generated output and snapshot;  branch `wip` checked out. */
function makeRepo(name: string): string {
  const repo = join(TEMP, name)
  mkdirSync(repo)
  git(repo, "init", "-q", "-b", "main")
  put(repo, {
    ".gitattributes": "gen/** merge=binary\n**/__snapshots__/*.snap merge=binary\n",
    "src/a.txt": "A\n",
    "src/b.txt": "B\n",
    "packages/p/src/x.test.ts": ""
  })
  regenerate(repo)
  git(repo, "add", "-A")
  git(repo, "commit", "-q", "-m", "first")
  git(repo, "switch", "-q", "-c", "wip")
  return repo
}

/**
 * On `branch`, write `files`, regenerate, commit;  then back to `wip`.
 * - `keep`:  uncommitted files on `wip` to carry across the switches, as they were (git won't switch over them)
 */
function change(repo: string, branch: string, files: Record<string, string>, keep: string[] = []) {
  const kept = keep.map((file) => [file, read(repo, file)] as const)
  if (kept.length) git(repo, "checkout", "--", ...keep)
  git(repo, "switch", "-q", branch)
  put(repo, files)
  regenerate(repo)
  git(repo, "add", "-A")
  git(repo, "commit", "-q", "-m", `${branch} work`)
  git(repo, "switch", "-q", "wip")
  put(repo, Object.fromEntries(kept))
}

/** Run both fake generators, as their owners would before committing. */
function regenerate(repo: string) {
  execFileSync("node", ["-e", BUILD], { cwd: repo })
  mkdirSync(join(repo, "packages/p/src/__snapshots__"), { recursive: true })
  execFileSync("node", ["-e", SNAP], { cwd: join(repo, "packages/p") })
}

function put(repo: string, files: Record<string, string>) {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, file)), { recursive: true })
    writeFileSync(join(repo, file), text)
  }
}

function read(repo: string, file: string): string {
  return readFileSync(join(repo, file), "utf8")
}

function git(repo: string, ...args: string[]): string {
  return execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: repo, encoding: "utf8" })
    .toString()
    .trim()
}
