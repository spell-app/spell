import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { join, matchesGlob, posix, relative } from "node:path"

import JSON5 from "json5"

import { Git } from "spell/server/Git"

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
 *   - `sources`:  what it's built from (globs;  `yarn.lock` and the list itself count for every kind):  with `since`
 *     (`epic merge`:  `main`;  the pre-push hook:  the remote's `main`;  CI:  what the push or pull request starts
 *     from), a kind is checked only when one of them changed since then (epic `spell-main` I10)
 *   - `whenChanged`:  without `since` too, checked only when a source changed since its outputs last changed in git
 *     (the favicon, the content snapshots:  minutes, or a picture that differs by system);  a shallow clone can't
 *     tell, so it's skipped, and says so.  Every other kind, without `since`, is checked:  `spell built check` by hand
 * - PASSES REMEMBERED (I10 C):  a kind found current leaves its fingerprint (`fingerprint()`:  its list entry, and the
 *   git hash of each of its sources and outputs and `yarn.lock`) in the repo's git folder
 *   (`<git common dir>/spell-built-passed.json`, shared by every worktree, never committed);  a later check of the
 *   same files skips it, saying so.  `cache: false` (`--no-cache`):  forgotten for one run.
 *   - `testsMayFail`:  its run is tests with `--update`:  one failing for another reason isn't a stale file
 * - Two ways to run (`BuiltFiles.check()`, `BuiltFiles.fix()`):
 *   - check:  in a SCRATCH checkout of a revision (default `HEAD`:  what's committed), installed and thrown away,
 *     so it never changes the checkout it runs in (the main checkout's servers watch it);  which kinds to run is
 *     decided first, off the revision's own files, so when none is left there's no scratch copy and no install
 *   - or IN PLACE, no scratch copy (epic `spell-main` T8):  an `inPlace` kind (data only:  its run honours
 *     `SPELL_BUILT_OUT`, `builtOutputPath()`) runs in this checkout, its outputs written to a temp folder and held up
 *     against the revision's blobs;  the checkout's files never change.  Only when it's safe (`inPlaceGuard()`):  the
 *     revision is this checkout's `HEAD`, the packages are installed off its `yarn.lock`, and none of the kind's
 *     sources, its outputs, `yarn.lock` or the list differs from `HEAD` here;  else the scratch copy, as for the
 *     heavy kinds (a compile, the snapshots).  Only in-place kinds left:  no scratch copy and no install at all.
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

  /** where a checkout remembers the kinds that passed:  in its git common folder, by fingerprint */
  static readonly PASSED_FILE = "spell-built-passed.json"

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
    return BuiltFiles.kindsIn(readFileSync(file, "utf8"), file)
  }

  /** The kinds a list's text holds, `file` naming it in an error -- see `kindsOf()`. */
  static kindsIn(text: string, file: string): BuiltKind[] {
    let parsed: { generators?: unknown } | undefined
    try {
      parsed = JSON5.parse(text)
    } catch (error) {
      throw new SyntaxError(`${file}:  ${error instanceof Error ? error.message : String(error)}`, { cause: error })
    }
    const list = parsed?.generators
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
        (kind.review !== undefined && typeof kind.review !== "string") ||
        (kind.whenChanged !== undefined && (typeof kind.whenChanged !== "boolean" || !kind.sources)) ||
        (kind.inPlace !== undefined && (typeof kind.inPlace !== "boolean" || !kind.sources))
      )
        throw new TypeError(
          `${file}'s generator ${index + 1} must be { "name", "outputs": [...], "cwd", "run": [...] }, ` +
            `and may have "check": [...], "sources": [...], "whenChanged": true (with sources), "review": "...", ` +
            `"testsMayFail": true, "inPlace": true (with sources)`
        )
      return kind as BuiltKind
    })
  }

  /** The kinds `names` names (none:  every one);  throws a `TypeError` naming the kinds for an unknown name. */
  kindsNamed(names: string[] = [], kinds = this.kinds): BuiltKind[] {
    if (!names.length) return kinds
    return names.map((name) => {
      const kind = kinds.find((each) => each.name === name)
      if (!kind) throw new TypeError(`no built kind '${name}';  kinds:  ${kinds.map(({ name }) => name).join(", ")}`)
      return kind
    })
  }

  /**
   * Check revision `at` (default `HEAD`):  every kind rebuilt in a SCRATCH checkout of it, never in this one.
   * - first, off the revision's own files (no checkout):  the kinds `since` or `whenChanged` leaves out, and those
   *   whose fingerprint passed before;  none left, it's done:  no scratch copy, no install
   * - the scratch:  a detached git worktree in the system's temp folder, `yarn install`ed when it has a `yarn.lock`,
   *   removed afterwards, even on a throw
   * - the kinds:  the revision's own list, not this checkout's
   * - `progress`:  hears a line as each step starts (the install, each kind)
   */
  check({
    at = "HEAD",
    names = [],
    since,
    cache = true,
    progress
  }: BuiltRunOptions & { at?: string } = {}): BuiltReport {
    const revision = Git.mustRun(["rev-parse", "--verify", `${at}^{commit}`], this.root)
    const checked = `${at} (${revision.slice(0, 9)}), as committed`
    // the revision's own list:  a branch that adds a kind checks it
    const listed = Git.run(["show", `${revision}:${BuiltFiles.FILE}`], this.root, { trim: false })
    const kinds = this.kindsNamed(names, listed.ok ? BuiltFiles.kindsIn(listed.out, `${at}:${BuiltFiles.FILE}`) : [])
    const changed =
      since === undefined ? undefined : Git.lines(["diff", "--name-only", `${since}...${revision}`], this.root)
    const plan = this.plan(kinds, {
      changed,
      hashes: () => treeHashes(this.root, revision),
      history: (kind) => historySkip(kind, this.root, revision),
      cache
    })
    if (plan.every((step) => "result" in step))
      return { checked, fixed: false, results: plan.map((step) => ("result" in step ? step.result : undefined!)) }
    const inPlace = this.inPlaceGuard(revision)
    const here = (kind: BuiltKind) => inPlace?.(kind) ?? false
    const run = (folder?: string) => (kind: BuiltKind) =>
      here(kind) ? this.runInPlace(kind, revision) : this.runKind(kind, folder!)
    if (plan.every((step) => "result" in step || here(step.kind)))
      return { checked, fixed: false, results: this.runPlan(plan, run(), progress, here) }
    const scratch = mkdtempSync(join(tmpdir(), "spell-built-"))
    try {
      Git.mustRun(["worktree", "add", "--detach", scratch, revision], this.root, {
        timeout: BuiltFiles.SCRATCH_TIMEOUT
      })
      if (existsSync(join(scratch, "yarn.lock"))) {
        progress?.("installing a scratch copy ...")
        const install = this.runner(["yarn", "install"], scratch)
        if (install.status !== 0) throw new Error(`yarn install failed in the scratch copy:\n${tail(install.output)}`)
      }
      return { checked, fixed: false, results: this.runPlan(plan, run(scratch), progress, here) }
    } finally {
      Git.run(["worktree", "remove", "--force", scratch], this.root, { timeout: BuiltFiles.SCRATCH_TIMEOUT })
      rmSync(scratch, { recursive: true, force: true })
      Git.run(["worktree", "prune"], this.root)
    }
  }

  /**
   * Rebuild the stale kinds IN PLACE:  in this checkout, as it is, uncommitted changes and all.
   * - `since`, `whenChanged` and the passes remembered leave kinds out as `check()`'s do, off the files as they are here
   */
  fix({ names = [], since, cache = true, progress }: BuiltRunOptions = {}): BuiltReport {
    const plan = this.plan(this.kindsNamed(names), {
      changed: since === undefined ? undefined : changedSince(this.root, since),
      hashes: () => workingHashes(this.root),
      history: (kind) => historySkip(kind, this.root, "HEAD", changedSince(this.root, "HEAD")),
      cache
    })
    return {
      checked: "this checkout, in place",
      fixed: true,
      results: this.runPlan(plan, (kind) => this.runKind(kind, this.root), progress)
    }
  }

  /**
   * Which of `kinds` to run:  a result for each left out (skipped, and why), else its fingerprint, if it has one.
   * - `changed` (`since` given):  a kind with `sources` none of which changed;  else a `whenChanged` one by `history`
   * - then:  one whose fingerprint (off `hashes`, the files' git hashes) passed before, unless `cache` is off
   */
  private plan(
    kinds: BuiltKind[],
    { changed, hashes, history, cache }: PlanInputs
  ): Array<{ kind: BuiltKind; fingerprint?: string } | { result: BuiltResult }> {
    const passed = cache ? this.passed() : {}
    let files: Map<string, string> | undefined
    return kinds.map((kind) => {
      const result = { name: kind.name, fix: fixLine(kind), ...(kind.review ? { review: kind.review } : {}) }
      const skip = changed ? sinceSkip(kind, changed) : kind.whenChanged ? history(kind) : undefined
      if (skip) return { result: { ...result, state: "skipped", files: [], why: skip } }
      if (!kind.sources) return { kind }
      files ??= hashes()
      const print = fingerprint(kind, files)
      if (cache && passed[kind.name] === print)
        return {
          result: { ...result, state: "skipped", files: [], why: "passed before, and nothing it's built from changed" }
        }
      return { kind, fingerprint: print }
    })
  }

  /**
   * The plan's kinds run by `run`, in order;  each found current is remembered by its fingerprint.
   * - `here`:  whether `run` checks a kind in place, for its progress line
   */
  private runPlan(
    plan: Array<{ kind: BuiltKind; fingerprint?: string } | { result: BuiltResult }>,
    run: (kind: BuiltKind) => BuiltResult,
    progress: BuiltRunOptions["progress"],
    here: (kind: BuiltKind) => boolean = () => false
  ): BuiltResult[] {
    const passed: Record<string, string> = {}
    const results = plan.map((step) => {
      if ("result" in step) return step.result
      progress?.(`${step.kind.name}${here(step.kind) ? ", in place" : ""} ...`)
      const result = run(step.kind)
      if (result.state === "current" && step.fingerprint) passed[step.kind.name] = step.fingerprint
      return result
    })
    if (Object.keys(passed).length) this.remember(passed)
    return results
  }

  /** The fingerprints remembered as passing, by kind:  `{}` when there are none, or the file won't read. */
  passed(): Record<string, string> {
    try {
      const value: unknown = JSON.parse(readFileSync(this.passedFile(), "utf8"))
      return value && typeof value === "object" ? (value as Record<string, string>) : {}
    } catch {
      return {}
    }
  }

  /** Remember `passed` (kind => fingerprint) over what was:  written whole, then moved into place. */
  private remember(passed: Record<string, string>): void {
    const file = this.passedFile()
    const temp = `${file}.${process.pid}.tmp`
    try {
      writeFileSync(temp, `${JSON.stringify({ ...this.passed(), ...passed }, null, 2)}\n`)
      renameSync(temp, file)
    } catch {
      // a checkout whose git folder can't be written:  nothing remembered, nothing wrong
      rmSync(temp, { force: true })
    }
  }

  /** `<git common dir>/spell-built-passed.json`:  one for the repo, its worktrees too. */
  private passedFile(): string {
    const common = Git.mustRun(["rev-parse", "--path-format=absolute", "--git-common-dir"], this.root)
    return join(common, BuiltFiles.PASSED_FILE)
  }

  /**
   * Which kinds may run IN PLACE when checking `revision`:  a test of a kind;  `undefined` when none may.
   * - none:  `revision` isn't this checkout's `HEAD`, or its packages aren't installed off its `yarn.lock` as it is
   *   (`installCurrent()`)
   * - a kind marked `inPlace`, none of whose sources and outputs (and `yarn.lock`, the list) differs from `HEAD` here:
   *   changed, staged, or new and not ignored
   */
  private inPlaceGuard(revision: string): ((kind: BuiltKind) => boolean) | undefined {
    if (Git.run(["rev-parse", "--verify", "HEAD^{commit}"], this.root).out !== revision) return undefined
    if (!installCurrent(this.root)) return undefined
    const dirty = changedSince(this.root, "HEAD")
    return (kind) => {
      if (!kind.inPlace || !kind.sources) return false
      const globs = [...kind.sources, ...kind.outputs, ...SHARED_SOURCES]
      return !dirty.some((file) => globs.some((glob) => posix.matchesGlob(file, glob)))
    }
  }

  /**
   * One `inPlace` kind, in this checkout, its outputs set aside:  its `run` with `SPELL_BUILT_OUT` (a temp folder,
   * removed afterwards), each output it wrote there held up against `revision`'s blob;  any differing (or new), stale.
   * - its `check` isn't run:  it would compare with the files here, and the run costs the same
   * - its run changed one of its outputs here after all (it doesn't write through `builtOutputPath()`):  failed
   */
  private runInPlace(kind: BuiltKind, revision: string): BuiltResult {
    const result = {
      name: kind.name,
      fix: fixLine(kind),
      inPlace: true,
      ...(kind.review ? { review: kind.review } : {})
    }
    const out = mkdtempSync(join(tmpdir(), "spell-built-out-"))
    try {
      const before = outputHashes(this.root, kind.outputs)
      const run = this.runner(kind.run, join(this.root, kind.cwd), {
        SPELL_BUILT_OUT: out,
        SPELL_BUILT_ROOT: this.root
      })
      const after = outputHashes(this.root, kind.outputs)
      const wrote = [...new Set([...before.keys(), ...after.keys()])].filter(
        (file) => before.get(file) !== after.get(file)
      )
      if (wrote.length)
        return {
          ...result,
          state: "failed",
          files: wrote.sort(),
          why: `marked inPlace, yet its run wrote into the checkout:  it must write through builtOutputPath()`
        }
      const committed = treeHashes(this.root, revision)
      const files = filesUnder(out)
        .filter((file) => kind.outputs.some((glob) => posix.matchesGlob(file, glob)))
        .filter((file) => committed.get(file) !== blobHash(readFileSync(join(out, file))))
        .sort()
      if (run.status !== 0 && !kind.testsMayFail)
        return { ...result, state: "failed", files, why: `${kind.run.join(" ")} failed:\n${tail(run.output)}` }
      return { ...result, state: files.length ? "stale" : "current", files }
    } finally {
      rmSync(out, { recursive: true, force: true })
    }
  }

  /** One kind in `folder` -- see the class. */
  private runKind(kind: BuiltKind, folder: string): BuiltResult {
    const result = { name: kind.name, fix: fixLine(kind), ...(kind.review ? { review: kind.review } : {}) }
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
 * - `sources`:  globs, from the repo's root:  what it's built from;  with `since`, checked only when one changed
 * - `whenChanged`:  without `since` too, checked only when a source changed since its outputs last did
 * - `testsMayFail`:  its run's exit code doesn't count, only the files it changes
 * - `inPlace`:  data only, its run honouring `SPELL_BUILT_OUT` (`builtOutputPath()`):  a check may run it in the
 *   checkout, its outputs set aside (`BuiltFiles.inPlaceGuard()`)
 */
export type BuiltKind = {
  name: string
  outputs: string[]
  cwd: string
  run: string[]
  check?: string[]
  review?: string
  sources?: string[]
  whenChanged?: boolean
  testsMayFail?: boolean
  inPlace?: boolean
}

/**
 * What one kind was found to be.
 * - `files`:  its outputs a rebuild changed, from the repo's root
 * - `fix`:  what to run, and where:  `yarn site:data   in app/`
 * - `why`:  failed:  its command's last lines;  skipped:  why it wasn't rebuilt
 * - `inPlace`:  checked in the checkout, its outputs set aside, no scratch copy
 */
export type BuiltResult = {
  name: string
  state: "current" | "stale" | "skipped" | "failed"
  files: string[]
  fix: string
  review?: string
  why?: string
  inPlace?: boolean
}

/** What a check or a fix found:  `checked`, what was checked, for people;  `fixed`:  rebuilt in place. */
export type BuiltReport = { checked: string; fixed: boolean; results: BuiltResult[] }

/**
 * `check()`'s and `fix()`'s options:  only the kinds `names` names;  `since`:  `sources` changed since that;
 * `cache`:  false, the passes remembered are ignored (default true)
 */
export type BuiltRunOptions = { names?: string[]; since?: string; cache?: boolean; progress?: (line: string) => void }

/** What `plan()` decides from:  the files changed since `since`;  the files' git hashes;  a `whenChanged` kind's skip. */
type PlanInputs = {
  changed: string[] | undefined
  hashes: () => Map<string, string>
  history: (kind: BuiltKind) => string | undefined
  cache: boolean
}

/** Runs `command` in `cwd`, `env` added to the process's:  its exit status, and what it printed (both streams). */
export type BuiltRunner = (
  command: string[],
  cwd: string,
  env?: Record<string, string>
) => { status: number | null; output: string }

////////////////
// ## Helpers
////////////////

/** `spawnSync`, both streams kept, never throwing. */
const spawnRunner: BuiltRunner = (command, cwd, env = {}) => {
  const run = spawnSync(command[0]!, command.slice(1), {
    cwd,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    env: { ...process.env, FORCE_COLOR: "0", ...env }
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

/** Files every kind is built from, besides its own `sources`:  the packages, and the list itself. */
const SHARED_SOURCES = ["yarn.lock", BuiltFiles.FILE]

/** `since` given:  why `kind` isn't checked -- none of its sources is among `changed`;  a kind without any is checked. */
function sinceSkip(kind: BuiltKind, changed: string[]): string | undefined {
  if (!kind.sources) return undefined
  const globs = [...kind.sources, ...SHARED_SOURCES]
  return changed.some((file) => globs.some((glob) => posix.matchesGlob(file, glob)))
    ? undefined
    : "none of its sources changed"
}

/**
 * A `whenChanged` kind, without `since`:  why it isn't checked at `revision` -- no commit since its outputs last
 * changed touches a source, nor does `uncommitted` (in place);  a shallow clone can't tell.
 */
function historySkip(
  kind: BuiltKind,
  folder: string,
  revision: string,
  uncommitted: string[] = []
): string | undefined {
  const sources = kind.sources!
  if (uncommitted.some((file) => sources.some((glob) => posix.matchesGlob(file, glob)))) return undefined
  if (Git.out(["rev-parse", "--is-shallow-repository"], folder) === "true")
    return "a shallow clone:  no history to tell whether its sources changed"
  const pathspecs = (globs: string[]) => globs.map((glob) => `:(glob)${glob}`)
  const last = Git.out(["log", "-1", "--format=%H", revision, "--", ...pathspecs(kind.outputs)], folder)
  if (!last) return undefined
  const since = Git.lines(["rev-list", "-1", `${last}..${revision}`, "--", ...pathspecs(sources)], folder)
  return since.length ? undefined : "none of its sources changed since its files last did"
}

/**
 * `kind`'s fingerprint:  a hash of its list entry and the git hash of every file `files` holds among its sources,
 * its outputs and `yarn.lock`, by path.  Any of them changed, or its entry (its command, its globs), it differs.
 */
export function fingerprint(kind: BuiltKind, files: Map<string, string>): string {
  const globs = [...(kind.sources ?? []), ...kind.outputs, "yarn.lock"]
  const hash = createHash("sha1").update(JSON.stringify(kind))
  for (const [path, blob] of [...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
    if (globs.some((glob) => posix.matchesGlob(path, glob))) hash.update(`\n${path}\0${blob}`)
  return hash.digest("hex")
}

/** Every file of `revision`, path => its git hash:  off git's tree, no checkout. */
function treeHashes(folder: string, revision: string): Map<string, string> {
  const files = new Map<string, string>()
  for (const line of Git.run(["ls-tree", "-r", "-z", revision], folder, { trim: false }).out.split("\0")) {
    const tab = line.indexOf("\t")
    if (tab > 0) files.set(line.slice(tab + 1), line.slice(0, tab).split(" ")[2]!)
  }
  return files
}

/**
 * Every file in `folder` as it is now, path => its git hash (the same hash `treeHashes()` reads off a commit):
 * the index's, and for a file changed or new (not ignored), its content's;  a deleted one left out.
 */
function workingHashes(folder: string): Map<string, string> {
  const files = new Map<string, string>()
  for (const line of Git.run(["ls-files", "-s", "-z"], folder, { trim: false }).out.split("\0")) {
    const tab = line.indexOf("\t")
    if (tab > 0) files.set(line.slice(tab + 1), line.slice(0, tab).split(" ")[1]!)
  }
  for (const file of Git.lines(["ls-files", "-d"], folder)) files.delete(file)
  const differ = [
    ...new Set([
      ...Git.lines(["ls-files", "-m"], folder),
      ...Git.lines(["ls-files", "--others", "--exclude-standard"], folder)
    ])
  ].filter((file) => existsSync(join(folder, file)))
  if (differ.length) {
    const hashes = Git.lines(["hash-object", "--stdin-paths"], folder, { input: differ.join("\n") })
    differ.forEach((file, index) => hashes[index] && files.set(file, hashes[index]))
  }
  return files
}

/** Every file under `folder`, by its path from it, `/`-separated. */
function filesUnder(folder: string): string[] {
  return readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((file) => statSync(join(folder, file)).isFile())
    .map((file) => relative(folder, join(folder, file)).split("\\").join("/"))
}

/** `bytes`' git blob hash:  what `git hash-object` says, and `treeHashes()` reads off a commit. */
function blobHash(bytes: Buffer): string {
  return createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex")
}

/**
 * Are `root`'s packages installed off its `yarn.lock` as it is?  No `yarn.lock`:  nothing to install, yes.  Else yarn's
 * record of its last install (`node_modules/.yarn-state.yml`) is there, and no older than `yarn.lock`:  a lockfile
 * changed since (a merge, a pull) says no.
 */
function installCurrent(root: string): boolean {
  const lock = join(root, "yarn.lock")
  if (!existsSync(lock)) return true
  const state = join(root, "node_modules", ".yarn-state.yml")
  return existsSync(state) && statSync(state).mtimeMs >= statSync(lock).mtimeMs
}
