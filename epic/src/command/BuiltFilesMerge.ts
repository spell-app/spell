import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import { join } from "node:path"

import { Git } from "spell/server/Git"
import type { BuiltReport, BuiltResult } from "spell/cli/commands/built"
import { EpicConfig } from "spell/epic/config/EpicConfig"

import { type BuiltCheckRun, EpicCommandError } from "./command.types"

/**
 * `epic merge`'s built-files step (epic `spell-main` P4, Owen's Q2:  A):  before `main` moves, every file the repo
 * builds from its own source and keeps in git matches what its build writes now (`spell built check`, the kit's).
 * - Run after `main` is taken into the branch (`Requests.mergeTakingMain()`), so it checks what `main` will get.
 * - Only in a repo that lists its built files (`.epic/generators.json5`) and runs Spell's kit from its own checkout
 *   (`bin/spell.mjs`):  Spell itself.  Any other repo:  nothing.
 * - The epic's worktree CLEAN:  `spell built check --fix --since <main>` there, in place;  then
 *   - a stale kind rebuilt:  its files committed in the branch, one commit, and said (`rebuilt and committed:  ...`)
 *   - a `review` kind changed (the content snapshots, what the compiler writes):  left uncommitted in the worktree,
 *     and the merge STOPS, so someone reads the diff and commits it
 * - Uncommitted work in the worktree (another agent's, mid-change):  still in place, no scratch copy (I10 B:  a
 *   scratch copy is a whole checkout and its install, minutes);  a stale kind is rebuilt there but NOT committed,
 *   nothing put back, and the merge stops, naming its files, for whoever owns that work to commit them with it.
 * - No worktree (the branch alone):  checked in a scratch copy of the branch (`--at <branch>`), changing nothing,
 *   as the main checkout mustn't change;  stale:  the merge stops, saying what to run.
 * - A kind whose build failed stops the merge too, with its last lines.
 * - `--since <main>`:  only the kinds whose `sources` the branch changed;  a kind that passed before on the same files
 *   is skipped too (`spell built check`'s fingerprints).
 * - Multi-repo tops:  their repos aren't checked here;  the pre-push hook still checks a push of main.
 */
export class BuiltFilesMerge {
  /** runs `spell built check <args> --json` in a checkout:  a test hands in its own */
  readonly check: BuiltCheckRun

  constructor(check: BuiltCheckRun = spellBuiltCheck) {
    this.check = check
  }

  /**
   * Make branch `<epic>`'s built files current, or throw -- see the class.
   * - returns the lines to say:  `[]` when there was nothing to do
   * - throws an `EpicCommandError` ending `nothing merged` when the merge must stop
   */
  keepCurrent(epic: string, cwd = process.cwd()): string[] {
    const main = Git.mainRoot(cwd)
    const config = new EpicConfig(main)
    if (config.top) return []
    const base = config.baseBranch
    const branch = config.branchOf(epic)
    const worktree = config.worktreeFolder(epic)
    const hasWorktree = existsSync(join(worktree, ".git"))
    const where = hasWorktree ? worktree : main
    if (!existsSync(join(where, BUILT_LIST)) || !existsSync(join(where, "bin", "spell.mjs"))) return []
    if (!hasWorktree) return BuiltFilesMerge.refuseStale(this.check(["--at", branch, "--since", base], where), worktree)
    const isClean = Git.run(["status", "--porcelain"], worktree).out === ""
    const report = this.check(["--fix", "--since", base], worktree)
    BuiltFilesMerge.refuseFailed(report)
    if (!isClean) return BuiltFilesMerge.refuseUncommitted(report, worktree)
    const rebuilt = report.results.filter((result) => result.state === "stale" && !result.review)
    const review = report.results.filter((result) => result.state === "stale" && result.review)
    const lines: string[] = []
    if (rebuilt.length) {
      const files = rebuilt.flatMap((result) => result.files)
      Git.mustRun(["add", "--", ...files], worktree)
      Git.mustRun(["commit", "-q", "-m", BuiltFilesMerge.commitMessage(rebuilt)], worktree)
      lines.push(`built files rebuilt and committed in ${branch}:`)
      for (const result of rebuilt) lines.push(`  ${result.name}:  ${result.files.join(", ")}`)
    }
    if (review.length)
      throw new EpicCommandError(
        `merge:  ${review.map(said).join(";  ")}:  rewritten in its worktree (${worktree}), NOT committed:  ` +
          `read the diff (${review.map((result) => result.review).join(";  ")}), commit it, then epic merge again;  ` +
          "nothing merged"
      )
    return lines
  }

  /** The commit a merge makes of the kinds it rebuilt:  a `fix:` subject, a line per kind. */
  static commitMessage(rebuilt: BuiltResult[]): string {
    return [
      "fix: the built files match their sources again",
      "",
      "Rebuilt by epic merge (spell built check --fix):",
      ...rebuilt.map((result) => `- ${result.name}:  ${result.files.join(", ")}`)
    ].join("\n")
  }

  /** A check in a scratch copy:  `[]` when nothing's stale;  else throws, saying what to run in the worktree. */
  private static refuseStale(report: BuiltReport, worktree: string): string[] {
    BuiltFilesMerge.refuseFailed(report)
    const stale = report.results.filter((result) => result.state === "stale")
    if (!stale.length) return []
    throw new EpicCommandError(
      `merge:  built files out of date in the branch:  ${stale.map(said).join(";  ")}:  ` +
        `in its worktree (${worktree}), with nothing else uncommitted, spell built check --fix, commit them, ` +
        "then epic merge again;  nothing merged"
    )
  }

  /**
   * A check in place in a worktree with someone's uncommitted work:  `[]` when nothing was stale;  else throws, naming
   * the files rebuilt there and left uncommitted.
   */
  private static refuseUncommitted(report: BuiltReport, worktree: string): string[] {
    const stale = report.results.filter((result) => result.state === "stale")
    if (!stale.length) return []
    throw new EpicCommandError(
      `merge:  built files out of date in the branch:  ${stale.map(said).join(";  ")}:  rebuilt in its worktree ` +
        `(${worktree}), NOT committed, as it holds other uncommitted work:  commit them with it ` +
        `(${stale.flatMap((result) => (result.review ? [result.review] : [])).join(";  ") || "read the diff"}), ` +
        "then epic merge again;  nothing merged"
    )
  }

  /** Throws when a kind's build failed, with its last lines. */
  private static refuseFailed(report: BuiltReport): void {
    const failed = report.results.filter((result) => result.state === "failed")
    if (!failed.length) return
    throw new EpicCommandError(
      `merge:  couldn't check the built files:  ${failed
        .map((result) => `${result.name}:  ${result.why}`)
        .join("\n")}\nnothing merged`
    )
  }
}

/** The repo's list of its built files. */
const BUILT_LIST = ".epic/generators.json5"

/** A stale kind, for a line:  its name and files. */
function said(result: BuiltResult): string {
  return `${result.name} (${result.files.join(", ")})`
}

/**
 * The checkout's own `spell built check`, its progress on this process's stderr, its JSON report read off stdout.
 * - throws an `EpicCommandError` when it printed no report (it crashed)
 */
const spellBuiltCheck: BuiltCheckRun = (args, cwd) => {
  const run = spawnSync(process.execPath, [join(cwd, "bin", "spell.mjs"), "built", "check", ...args, "--json"], {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
    maxBuffer: 64 * 1024 * 1024
  })
  try {
    return JSON.parse(run.stdout) as BuiltReport
  } catch {
    throw new EpicCommandError(
      `merge:  spell built check didn't run (exit ${run.status ?? run.signal}):  ${run.stdout.slice(-2000)};  nothing merged`
    )
  }
}
