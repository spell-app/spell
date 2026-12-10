import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, matchesGlob, posix } from "node:path"

import { Git } from "spell/server/Git"
import { readJSON5File } from "spell/util/node/json5"

/**
 * The files a repo BUILDS from its own source and keeps in git, checked against what their builds write now
 * (`spell built check`, epic `spell-main` P4).
 * - The list:  the repo's `.epic/generators.json5` (`BuiltFiles.FILE`), the ONE list:  `epic worktree merge-main`
 *   reads it too (spell-epic's `MainMerge.generatorsOf()`), so a new kind is one line there and every check knows it.
 * - Each KIND, in the list's order (a later one may read an earlier one's output):
 *   - its own quick `check` first, when it has one (`--check`, `yarn pack:check`):  passing, it's current
 *   - else (or failing) its `run`, then its `outputs` compared with what they were:  any changed, it's stale
 *   - `review`:  "checked, never rebuilt for you":  its rebuild records behaviour (the content snapshots), so someone
 *     reads the diff before it's committed;  `epic merge` stops on it
 *   - `sources`:  rebuilt only when one of them changed:  since `since` when given (`epic merge`:  since `main`), else
 *     since its outputs last changed in git;  a shallow clone (CI's) can't tell, so it's skipped, and says so
 *   - `testsMayFail`:  its run is tests with `--update`:  one failing for another reason isn't a stale file
 * - Two ways to run (`BuiltFiles.check()`, `BuiltFiles.fix()`):
 *   - check:  in a SCRATCH checkout of a revision (default `HEAD`:  what's committed), installed and thrown away,
 *     so it never changes the checkout it runs in (the main checkout's servers watch it)
 *   - fix:  in place, the stale ones rebuilt where they are;  a `review` one too, left for someone to read and commit
 * - Commands run through `BuiltFiles.runner`:  a test hands in its own.
 */
export class BuiltFiles {
  /** where a repo lists its built files:  `<root>/.epic/generators.json5` */
  static readonly FILE = ".epic/generators.json5"

  /**
   * how long the scratch checkout's `git worktree add` / `remove` may take:  minutes, not `Git.run()`'s seconds --
   * a whole Spell checkout is 13k+ files, and slower still on a busy machine
   */
  static readonly SCRATCH_TIMEOUT = 5 * 60_000

  /** the checkout whose list this is */
  readonly root: string

  /** its kinds, in order */
  readonly kinds: BuiltKind[]

  /** runs a kind's command:  `spawnSync`, or a test's */
  readonly runner: BuiltRunner

  constructor(root: string, kinds: BuiltKind[] = BuiltFiles.kindsOf(root), runner: BuiltRunner = spawnRunner) {
    this.root = root
    this.kinds = kinds
    this.runner = runner
  }

  /**
   * The kinds checkout `root` lists, in order;  `[]` when it has no list.
   * - throws a `TypeError` naming the file for an entry of the wrong shape
   */
  static kindsOf(root: string): BuiltKind[] {
    const file = join(root, BuiltFiles.FILE)
    if (!existsSync(file)) return []
    const list = readJSON5File<{ generators?: unknown }>(file)?.generators
    if (!Array.isArray(list)) throw new TypeError(`${file} must hold { "generators": [...] }`)
    return list.map((entry, index) => {
      const kind = (entry ?? {}) as Record<string, unknown>
      const strings = (value: unknown) =>
        Array.isArray(value) && value.length > 0 && value.every((each) => typeof each === "string")
      const optional = (key: string) => kind[key] === undefined || strings(kind[key])
      if (
        typeof kind.name !== "string" ||
        typeof kind.cwd !== "string" ||
        !strings(kind.outputs) ||
        !strings(kind.run) ||
        !optional("check") ||
        !optional("sources") ||
        (kind.review !== undefined && typeof kind.review !== "string")
      )
        throw new TypeError(
          `${file}'s generator ${index + 1} must be { "name", "outputs": [...], "cwd", "run": [...] }, ` +
            `and may have "check": [...], "sources": [...], "review": "...", "testsMayFail": true`
        )
      return kind as BuiltKind
    })
  }

  /** The kinds `names` names (none:  every one);  throws a `TypeError` naming the kinds for an unknown name. */
  kindsNamed(names: string[] = []): BuiltKind[] {
    if (!names.length) return this.kinds
    return names.map((name) => {
      const kind = this.kinds.find((each) => each.name === name)
      if (!kind)
        throw new TypeError(`no built kind '${name}';  kinds:  ${this.kinds.map(({ name }) => name).join(", ")}`)
      return kind
    })
  }

  /**
   * Check revision `at` (default `HEAD`):  every kind rebuilt in a SCRATCH checkout of it, never in this one.
   * - the scratch:  a detached git worktree in the system's temp folder, `yarn install`ed when it has a `yarn.lock`,
   *   removed afterwards, even on a throw
   * - the kinds:  the revision's own list, not this checkout's
   * - `progress`:  hears a line as each step starts (the install, each kind)
   */
  check({ at = "HEAD", names = [], since, progress }: BuiltRunOptions & { at?: string } = {}): BuiltReport {
    const revision = Git.mustRun(["rev-parse", "--verify", `${at}^{commit}`], this.root)
    const scratch = mkdtempSync(join(tmpdir(), "spell-built-"))
    try {
      Git.mustRun(["worktree", "add", "--detach", scratch, revision], this.root, { timeout: BuiltFiles.SCRATCH_TIMEOUT })
      // the revision's own list:  a branch that adds a kind checks it
      const kinds = new BuiltFiles(scratch, undefined, this.runner).kindsNamed(names)
      if (existsSync(join(scratch, "yarn.lock"))) {
        progress?.("installing a scratch copy ...")
        const install = this.runner(["yarn", "install"], scratch)
        if (install.status !== 0) throw new Error(`yarn install failed in the scratch copy:\n${tail(install.output)}`)
      }
      const results = this.runKinds(kinds, scratch, { since, progress })
      return { checked: `${at} (${revision.slice(0, 9)}), as committed`, fixed: false, results }
    } finally {
      Git.run(["worktree", "remove", "--force", scratch], this.root, { timeout: BuiltFiles.SCRATCH_TIMEOUT })
      rmSync(scratch, { recursive: true, force: true })
      Git.run(["worktree", "prune"], this.root)
    }
  }

  /** Rebuild the stale kinds IN PLACE:  in this checkout, as it is, uncommitted changes and all. */
  fix({ names = [], since, progress }: BuiltRunOptions = {}): BuiltReport {
    const results = this.runKinds(this.kindsNamed(names), this.root, { since, progress })
    return { checked: "this checkout, in place", fixed: true, results }
  }

  /** Each kind in `folder`, in order:  checked, and rebuilt when stale (`runKind()`). */
  private runKinds(kinds: BuiltKind[], folder: string, options: BuiltRunOptions): BuiltResult[] {
    const changed = options.since === undefined ? undefined : changedSince(folder, options.since)
    return kinds.map((kind) => {
      options.progress?.(`${kind.name} ...`)
      return this.runKind(kind, folder, changed)
    })
  }

  /** One kind in `folder` -- see the class;  `changed`:  the files changed since `since`, when given. */
  private runKind(kind: BuiltKind, folder: string, changed: string[] | undefined): BuiltResult {
    const result = { name: kind.name, fix: fixLine(kind), ...(kind.review ? { review: kind.review } : {}) }
    const skip = kind.sources ? skipReason(kind, folder, changed) : undefined
    if (skip) return { ...result, state: "skipped", files: [], why: skip }
    const cwd = join(folder, kind.cwd)
    if (kind.check) {
      const check = this.runner(kind.check, cwd)
      if (check.status === 0) return { ...result, state: "current", files: [] }
    }
    const before = outputHashes(folder, kind.outputs)
    const run = this.runner(kind.run, cwd)
    const after = outputHashes(folder, kind.outputs)
    const files = [...new Set([...before.keys(), ...after.keys()])].filter(
      (file) => before.get(file) !== after.get(file)
    )
    if (run.status !== 0 && !kind.testsMayFail)
      return { ...result, state: "failed", files, why: `${kind.run.join(" ")} failed:\n${tail(run.output)}` }
    if (files.length) return { ...result, state: "stale", files: files.sort() }
    if (kind.check)
      return {
        ...result,
        state: "failed",
        files,
        why: "its check failed, yet its build changed none of its outputs:  is a file missing from its outputs?"
      }
    return { ...result, state: "current", files }
  }

  /**
   * A report, for a person:  each stale kind (or failed or skipped one), its files and what to run, then a count.
   * - `fixed`:  what was rebuilt says so;  a `review` kind says to read the diff and commit it
   */
  static lines({ checked, fixed, results }: BuiltReport): string[] {
    const lines: string[] = []
    for (const result of results) {
      if (result.state === "current") continue
      if (result.state === "skipped") {
        lines.push(`skipped:  ${result.name}  (${result.why})`)
        continue
      }
      if (result.state === "failed") {
        lines.push(`FAILED:  ${result.name}`, ...result.why!.split("\n").map((line) => `  ${line}`))
        continue
      }
      const what = fixed ? (result.review ? "rebuilt, NOT committed" : "rebuilt") : "stale"
      lines.push(`${what}:  ${result.name} (${filesSaid(result.files)})`)
      if (fixed && result.review) lines.push(`  read the diff, then commit it:  ${result.review}`)
      else if (!fixed) lines.push(`  run:  ${result.fix}${result.review ? `   -- ${result.review}` : ""}`)
    }
    const count = (state: BuiltResult["state"]) => results.filter((result) => result.state === state).length
    const checkedKinds = results.length - count("skipped")
    const summary = `${count("stale")} ${fixed ? "rebuilt" : "stale"} of ${checkedKinds} kinds checked`
    const extras = [
      count("failed") ? `${count("failed")} failed` : "",
      count("skipped") ? `${count("skipped")} skipped` : ""
    ].filter(Boolean)
    lines.push(`${summary}${extras.length ? `, ${extras.join(", ")}` : ""}  (${checked})`)
    return lines
  }

  /**
   * Is the report a problem?  `check`:  anything stale or failed.  `fix`:  anything failed, or a `review` kind
   * rebuilt but not committed (someone has to read it).
   */
  static hasProblems({ fixed, results }: BuiltReport): boolean {
    return results.some(
      (result) => result.state === "failed" || (result.state === "stale" && (!fixed || result.review !== undefined))
    )
  }
}

////////////////
// ## Types
////////////////

/**
 * One kind of built file:  a line of `.epic/generators.json5`.
 * - `outputs`:  globs, from the repo's root;  `cwd`:  where `run` and `check` run, from the repo's root
 * - `check`:  a command that writes nothing and exits 0 while the outputs are current
 * - `review`:  checked, never rebuilt for you:  what to read in its diff
 * - `sources`:  globs, from the repo's root:  rebuilt only when one of them changed
 * - `testsMayFail`:  its run's exit code doesn't count, only the files it changes
 */
export type BuiltKind = {
  name: string
  outputs: string[]
  cwd: string
  run: string[]
  check?: string[]
  review?: string
  sources?: string[]
  testsMayFail?: boolean
}

/**
 * What one kind was found to be.
 * - `files`:  its outputs a rebuild changed, from the repo's root
 * - `fix`:  what to run, and where:  `yarn site:data   in app/`
 * - `why`:  failed:  its command's last lines;  skipped:  why it wasn't rebuilt
 */
export type BuiltResult = {
  name: string
  state: "current" | "stale" | "skipped" | "failed"
  files: string[]
  fix: string
  review?: string
  why?: string
}

/** What a check or a fix found:  `checked`, what was checked, for people;  `fixed`:  rebuilt in place. */
export type BuiltReport = { checked: string; fixed: boolean; results: BuiltResult[] }

/** `check()`'s and `fix()`'s options:  only the kinds `names` names;  `since`:  `sources` changed since that. */
export type BuiltRunOptions = { names?: string[]; since?: string; progress?: (line: string) => void }

/** Runs `command` in `cwd`:  its exit status, and what it printed (both streams). */
export type BuiltRunner = (command: string[], cwd: string) => { status: number | null; output: string }

////////////////
// ## Helpers
////////////////

/** `spawnSync`, both streams kept, never throwing. */
const spawnRunner: BuiltRunner = (command, cwd) => {
  const run = spawnSync(command[0]!, command.slice(1), {
    cwd,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    env: { ...process.env, FORCE_COLOR: "0" }
  })
  return { status: run.status, output: `${run.stdout ?? ""}${run.stderr ?? ""}${run.error ? String(run.error) : ""}` }
}

/** What to run for `kind`, and where:  `yarn site:data   in app/`. */
function fixLine(kind: BuiltKind): string {
  return `${kind.run.join(" ")}   in ${kind.cwd === "." ? "the repo's root" : `${kind.cwd}/`}`
}

/** `files`, for a line:  a few by name, else how many and under which folder. */
function filesSaid(files: string[]): string {
  if (files.length <= 3) return files.join(", ")
  const parts = files.map((file) => file.split("/"))
  const common: string[] = []
  for (let index = 0; parts.every((part) => part.length > index + 1 && part[index] === parts[0]![index]); index++)
    common.push(parts[0]![index]!)
  return `${files.length} files${common.length ? ` under ${common.join("/")}/` : ""}`
}

/** The last lines of `output`, for a failure. */
function tail(output: string, count = 12): string {
  return output.trimEnd().split("\n").slice(-count).join("\n")
}

/** Every file in `folder` matching `globs` (tracked, or new and not ignored), by its hash. */
function outputHashes(folder: string, globs: string[]): Map<string, string> {
  const files = Git.run(["ls-files", "-z", "--cached", "--others", "--exclude-standard"], folder, { trim: false })
    .out.split("\0")
    .filter((file) => file && globs.some((glob) => matchesGlob(file, glob)))
  const hashes = new Map<string, string>()
  for (const file of new Set(files)) {
    const path = join(folder, file)
    if (existsSync(path)) hashes.set(file, createHash("sha1").update(readFileSync(path)).digest("hex"))
  }
  return hashes
}

/** The files changed in `folder` since revision `since`:  committed since it, and not committed yet. */
function changedSince(folder: string, since: string): string[] {
  const committed = Git.lines(["diff", "--name-only", `${since}...HEAD`], folder)
  const uncommitted = [
    ...Git.lines(["diff", "--name-only", "HEAD"], folder),
    ...Git.lines(["ls-files", "--others", "--exclude-standard"], folder)
  ]
  return [...new Set([...committed, ...uncommitted])]
}

/**
 * Why `kind`, which has `sources`, isn't rebuilt:  `undefined` when one of them changed.
 * - `changed` given (`since`):  none of those files is a source
 * - else:  no source is changed and uncommitted, and no commit since its outputs last changed touches one;  a shallow
 *   clone can't tell
 */
function skipReason(kind: BuiltKind, folder: string, changed: string[] | undefined): string | undefined {
  const sources = kind.sources!
  const isSource = (file: string) => sources.some((glob) => posix.matchesGlob(file, glob))
  if (changed) return changed.some(isSource) ? undefined : "none of its sources changed"
  if (changedSince(folder, "HEAD").some(isSource)) return undefined
  if (Git.out(["rev-parse", "--is-shallow-repository"], folder) === "true")
    return "a shallow clone:  no history to tell whether its sources changed"
  const pathspecs = (globs: string[]) => globs.map((glob) => `:(glob)${glob}`)
  const last = Git.out(["log", "-1", "--format=%H", "--", ...pathspecs(kind.outputs)], folder)
  if (!last) return undefined
  const since = Git.lines(["rev-list", "-1", `${last}..HEAD`, "--", ...pathspecs(sources)], folder)
  return since.length ? undefined : "none of its sources changed since its files last did"
}
