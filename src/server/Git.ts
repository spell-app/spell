import { spawnSync, type SpawnSyncReturns } from "node:child_process"
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"

// By its file, with its `.ts`:  plain `node` loads this file (above)
import { GitError, type GitDiffResult, type GitMergeResult, type GitOptions, type GitResult } from "./server.types.ts"

/****************
 * ### `Git`
 * Running `git`, for every tool in every repo:  its output, its lines, or a throw.
 *
 * ```ts
 * Git.run(["status", "--porcelain"], root)        // => { ok, out, err, code }:  NEVER throws
 * Git.out(["rev-parse", "HEAD"], root)            // => "9bc821d..." or undefined when it failed
 * Git.lines(["ls-files"], root)                   // => ["README.md", ...], [] when it failed
 * Git.mustRun(["merge", "--ff-only", "x"], root)  // => its output;  throws a `GitError`
 * Git.config("user.name")                         // => "Ana Lima", or undefined when git doesn't know it
 * Git.mainRoot(root)                              // => the MAIN checkout of the repo holding `root`
 * Git.diff("before", "after", { cwd })           // => { text, changed }:  two files or folders, as `git diff --no-index`
 * Git.mergeFile(ours, base, theirs)             // => { text, clashed }:  three texts merged, as git merges files
 * Git.exclude(["/epics"], "# epic init", root)   // => ["/epics"]:  the lines it added to the private ignore list
 * ```
 *
 * - All `static`:  no state (WWOD §8 › "Singleton services are classes").
 * - Finding a checkout WITHOUT running git (a worktree's `.git` file, git's common dir):  `checkoutOf()`.
 * - Its position:  node's own modules only, so plain `node` loads it by its own name, `spell/server/Git`
 *   (an entry of its own in the kit's `exports`:  the hooks, `EpicConfig`).
 *   NEVER an `enum`, a parameter property or an import of `spell/server`'s barrel.
 * - From spell-epic's `Git` (epic `coherence` P7), which ~20 tools copied as a raw `spawnSync("git", ...)`.
 ****************/
export class Git {
  /**
   * Run `git <args>` in `cwd`:  `{ ok, out, err, code }`.
   * - NEVER throws:  a missing `git` or a failing command is `ok: false`
   * - `err` says WHY, never git's progress lines (`Updating files:  68% (1737/2547)`):
   *   git's own words, or, for a run it stopped, what stopped it (`stopped`), then the last thing git said
   * - a command that rewrites many files (a merge, a checkout, `worktree add`) takes `{ timeout: Git.LONG_TIMEOUT }`:
   *   under load one took longer than the default 15s, and was killed half done (epic `epic-engine` I516)
   */
  static run(
    args: string[],
    cwd = process.cwd(),
    { input, timeout = TIMEOUT, env, trim = true }: GitOptions = {}
  ): GitResult {
    const run = spawnSync("git", args, { cwd, input, env, encoding: "utf8", timeout, maxBuffer: MAX_BUFFER })
    const out = run.stdout ?? ""
    const stopped = stoppedBecause(args, run, timeout)
    const said = withoutProgress(run.stderr ?? "")
    return {
      ok: run.status === 0 && !stopped,
      out: trim ? out.trim() : out,
      err: stopped ? [stopped, lastLineOf(said)].filter(Boolean).join(";  git's last words:  ") : said,
      code: run.status ?? -1,
      ...(stopped ? { stopped } : {})
    }
  }

  /**
   * Longest a git command that rewrites many files may take, ms:  10 minutes.
   * - a merge, a fast-forward, a checkout, `worktree add` (13,000 files in the kit);  a hung one still ends
   */
  static readonly LONG_TIMEOUT = 10 * 60_000

  /** Git's output, trimmed;  `undefined` when it fails.  NEVER throws. */
  static out(args: string[], cwd = process.cwd(), options?: GitOptions): string | undefined {
    const run = Git.run(args, cwd, options)
    return run.ok ? run.out : undefined
  }

  /** Git's output, a line each, empty lines dropped;  `[]` when it fails.  NEVER throws. */
  static lines(args: string[], cwd = process.cwd(), options?: GitOptions): string[] {
    return (Git.out(args, cwd, options) ?? "").split("\n").filter(Boolean)
  }

  /**
   * Git's output (trimmed, unless `trim: false`).
   * - throws a `GitError` when it fails:  `git <args> failed in <cwd>:  <git's words>`
   */
  static mustRun(args: string[], cwd = process.cwd(), options?: GitOptions): string {
    const run = Git.run(args, cwd, options)
    if (run.ok) return run.out
    const why = run.err || run.out.trim() || `exit ${run.code}`
    throw new GitError(`git ${args.join(" ")} failed in ${cwd}:  ${why}`, { cause: run })
  }

  /**
   * Merge three TEXTS the way git merges a file (`git merge-file -p`):  `ours` and `theirs`, both changed from `base`.
   * - `{ text, clashed }`:  `text` is the merge;  where both sides changed the same lines and `clashed`, it holds
   *   git's conflict markers
   * - `union`:  keep both sides' lines instead of marking a clash, so `clashed` is always `false`
   *   (for logs, which only ever grow)
   * - throws a `GitError` when git can't merge at all (a missing `git`, a binary file)
   * - SIDE EFFECT:  three temporary files, removed again
   */
  static mergeFile(ours: string, base: string, theirs: string, { union = false } = {}): GitMergeResult {
    const temp = mkdtempSync(join(tmpdir(), "git-merge-file-"))
    try {
      const [a, b, c] = [join(temp, "ours"), join(temp, "base"), join(temp, "theirs")]
      writeFileSync(a, ours)
      writeFileSync(b, base)
      writeFileSync(c, theirs)
      const run = Git.run(["merge-file", ...(union ? ["--union"] : []), "-p", a, b, c], temp, { trim: false })
      // exits with the number of clashes (up to 127);  anything else is git failing
      if (run.code < 0 || run.code > MAX_CLASHES) {
        throw new GitError(`git merge-file failed:  ${run.err || `exit ${run.code}`}`, { cause: run })
      }
      return { text: run.out, clashed: run.code > 0 }
    } finally {
      rmSync(temp, { recursive: true, force: true })
    }
  }

  /**
   * Compare two files or folders that needn't be in any repo (`git diff --no-index --no-color`):  `{ text, changed }`.
   * - `before`, `after`:  paths, relative to `cwd` (so the diff's headers name them as given) or absolute
   * - `context`:  unchanged lines kept around each change (git's default 3;  `0` for only the changed lines)
   * - `text` is untrimmed, as a patch to apply
   * - throws a `GitError` when git fails (a path that isn't there);  differing is its answer, not a failure
   */
  static diff(
    before: string,
    after: string,
    { cwd = process.cwd(), context }: { cwd?: string; context?: number } = {}
  ): GitDiffResult {
    const args = [
      "diff",
      "--no-index",
      "--no-color",
      ...(context === undefined ? [] : [`-U${context}`]),
      "--",
      before,
      after
    ]
    const run = Git.run(args, cwd, { trim: false, timeout: DIFF_TIMEOUT })
    // exits 1 when they differ, and for a missing path too (then it has said so on stderr, with no patch)
    if ((run.code !== 0 && run.code !== 1) || (run.code === 1 && run.err && !run.out)) {
      throw new GitError(`git diff --no-index failed in ${cwd}:  ${run.err || `exit ${run.code}`}`, { cause: run })
    }
    return { text: run.out, changed: run.code === 1 }
  }

  /**
   * `git config <key>` as git reads it in `cwd` (the repo's, then the person's own, then the machine's):
   * e.g. `user.name`;  `undefined` when it's unset or empty.  NEVER throws.
   */
  static config(key: string, cwd = process.cwd()): string | undefined {
    return Git.out(["config", key], cwd) || undefined
  }

  /**
   * The repo's private ignore list, `info/exclude` in its COMMON git folder:  the main checkout's `.git/info/exclude`,
   * from the main checkout or any worktree, so every checkout of the repo reads it.
   * - found by git (`git rev-parse --git-path info/exclude`), never put together by hand
   * - throws a `GitError` outside a git repo
   */
  static excludeFile(cwd = process.cwd()): string {
    return resolve(cwd, Git.mustRun(["rev-parse", "--git-path", "info/exclude"], cwd))
  }

  /**
   * Add `lines` to the repo's private ignore list (`excludeFile()`), each one it doesn't have yet:  the lines added.
   * - the ONE writer of that file:  `epic init --local`, its pull-request setup and `epic worktree patch` all go
   *   through here
   * - `note`:  a comment line above them, added once, the first time any of them goes in
   * - a link is listed WITHOUT a trailing slash (`/epics`):  git sees a link as a file, which `/epics/` never matches
   * - `dryRun`:  the lines it would add, nothing written
   * - throws a `GitError` outside a git repo
   * - SIDE EFFECT (not `dryRun`):  appends to the file, making it and its folder when missing
   */
  static exclude(lines: string[], note: string, cwd = process.cwd(), { dryRun = false } = {}): string[] {
    const file = Git.excludeFile(cwd)
    const text = existsSync(file) ? readFileSync(file, "utf8") : ""
    const listed = new Set(text.split("\n"))
    const missing = [...new Set(lines)].filter((line) => !listed.has(line))
    if (!missing.length || dryRun) return missing
    mkdirSync(dirname(file), { recursive: true })
    const head = listed.has(note) ? [] : [note]
    appendFileSync(file, `${text && !text.endsWith("\n") ? "\n" : ""}${[...head, ...missing].join("\n")}\n`)
    return missing
  }

  /**
   * The MAIN checkout of the repo holding `cwd`, so a worktree counts as its repo;  else `cwd` itself.
   * - `git rev-parse --git-common-dir` is the main checkout's `.git`, from any worktree
   * - without running git:  `checkoutOf(cwd)?.main`
   */
  static mainRoot(cwd = process.cwd()): string {
    const common = Git.out(["rev-parse", "--path-format=absolute", "--git-common-dir"], cwd)
    return common ? dirname(common) : cwd
  }
}

/** What stopped a run before git finished, in words;  `""`:  git ended by itself. */
function stoppedBecause(args: string[], run: SpawnSyncReturns<string>, timeout: number): string {
  const command = `git ${args.slice(0, 4).join(" ")}${args.length > 4 ? " ..." : ""}`
  const code = (run.error as NodeJS.ErrnoException | undefined)?.code
  const limit = timeout < 10_000 ? `${timeout / 1000}s` : `${Math.round(timeout / 1000)}s`
  if (code === "ETIMEDOUT") return `${command} was stopped after ${limit}, its time limit`
  if (code === "ENOBUFS") return `${command} was stopped:  it printed more than ${MAX_BUFFER / 1024 / 1024} MB`
  if (code === "ENOENT") return "git isn't installed, or isn't on the PATH"
  if (run.error) return `${command} couldn't run:  ${run.error.message}`
  if (run.signal) return `${command} was stopped by ${run.signal}`
  return ""
}

/**
 * Git's words without its progress lines:  each `\r` redraw and each `Updating files:  68% (1737/2547)` line dropped.
 * - git prints progress on stderr, so a failure's message was its progress, cut off mid-way (epic `epic-engine` I516)
 */
function withoutProgress(text: string): string {
  return text
    .split("\n")
    .map((line) =>
      (
        line
          .split("\r")
          .filter((part) => part.trim())
          .at(-1) ?? ""
      ).trim()
    )
    .filter((line) => line && !PROGRESS.test(line))
    .join("\n")
}

/** The last line with words in `text`;  `""`:  none. */
function lastLineOf(text: string): string {
  return text.split("\n").filter(Boolean).at(-1) ?? ""
}

/** A progress line of git's:  `Updating files:  68% (1737/2547)`, `Counting objects: 100% (3/3), done.` */
const PROGRESS = /^[A-Za-z][\w ]*:\s+\d+% \(\d+\/\d+\)/

/** Longest a diff of two folders may take, ms:  every built-in project compared is far more than a status. */
const DIFF_TIMEOUT = 5 * 60_000

/** Longest a git run may take, ms:  a hung one (a lock, a prompt) never holds a tool up for good. */
const TIMEOUT = 15_000

/** Most output kept, bytes:  `git log` of a big repo is well past node's 1MB default. */
const MAX_BUFFER = 64 * 1024 * 1024

/** Most clashes `git merge-file` reports as its exit code:  above it, git failed. */
const MAX_CLASHES = 127
