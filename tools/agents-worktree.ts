/**
 * `tools/agents-worktree.ts`:  the STANDING worktree for agents that don't change Spell (epic `spell-main` I17, Owen's
 * C4), kept on `main` by itself, never by an agent.
 * - The worktree:  `../spell.worktrees/agents` beside the main checkout, at `main` with no branch of its own
 *   (`git worktree add --detach ../spell.worktrees/agents main`);  NEVER the main checkout.  Found by git, as the
 *   detached worktree named `agents` (`STANDING_NAME`):  none, and this does nothing.
 * - Agents run their page server and editor from ITS bin, each on ports of its own, against their own project
 *   worktree (`spell agent-env`):  no Spell worktree or install of their own, no first-start builds.
 * - Kept current:  every move of `main` runs this, in the background (`refresh`), from the git hook
 *   `reference-transaction` that `yarn install` writes in the shared git folder (`tools/repos.ts`, `installHooks()`).
 *   A merge into `main`, a fast-forward, a commit on it:  each one moves the standing worktree to it.
 * - `refresh`:
 *   - one at a time (a lock in the worktree's own git folder);  one already running looks at `main` again before it
 *     ends, so a move made while it ran isn't missed
 *   - the worktree with changes to tracked files (someone edited it):  KEPT as it is, and the log says so
 *   - else checked out at `main` (detached), then `yarn install` when the packages changed (`yarn.lock`, a
 *     `package.json`, `.yarnrc.yml`), and the prebuilt `spell` built again (`spell cli build`)
 *   - the built editor isn't built here:  the first page server that serves it builds it again, once, when it's older
 *     than the code
 *   - its log:  `spell-refresh.log` in the worktree's git folder
 * - Node 24 runs it as is (its types stripped), as `tools/repos.ts`:  node's own modules and `spell/server/Git` only.
 *
 * ```sh
 * node tools/agents-worktree.ts refresh    # bring the standing worktree up to main, now, in the foreground
 * node tools/agents-worktree.ts where      # its folder, or nothing when there's none
 * ```
 */
import { spawnSync } from "node:child_process"
import { appendFileSync, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import { basename, join, resolve } from "node:path"

import { Git } from "spell/server/Git"

/** The kit, the checkout this file is in. */
const TOP = resolve(import.meta.dirname, "..")

/** The standing worktree's folder name:  `../spell.worktrees/agents`. */
const STANDING_NAME = "agents"

/** The branch it follows. */
const BASE = "main"

/** What, changed, means its packages need installing again. */
const PACKAGE_FILES = /(^|\/)(package\.json|yarn\.lock|\.yarnrc\.yml)$/

/** A lock older than this is a crashed refresh's, in ms. */
const STALE_LOCK_MS = 15 * 60_000

/** The standing worktree of the repo holding `from`:  its folder, else `undefined`. */
export function standingWorktree(from = TOP): string | undefined {
  let path: string | undefined
  for (const line of [...Git.lines(["worktree", "list", "--porcelain"], from), ""]) {
    if (line.startsWith("worktree ")) path = line.slice("worktree ".length)
    else if (line === "detached" && path && basename(path) === STANDING_NAME) return path
    else if (line === "") path = undefined
  }
  return undefined
}

/** Bring the standing worktree up to `main`;  its exit status (0 too when there's none, or it's kept). */
function refresh(): number {
  const worktree = standingWorktree()
  if (!worktree) return 0
  const gitFolder = resolve(worktree, Git.out(["rev-parse", "--git-dir"], worktree) ?? ".git")
  const log = (line: string) =>
    appendFileSync(join(gitFolder, "spell-refresh.log"), `${new Date().toISOString()}  ${line}\n`)
  const lock = join(gitFolder, "spell-refresh.lock")
  const again = join(gitFolder, "spell-refresh.again")
  if (!takeLock(lock)) {
    // the one running looks again before it ends
    writeFileSync(again, "")
    return 0
  }
  try {
    for (let turn = 0; turn < 5; turn++) {
      rmSync(again, { force: true })
      const moved = moveTo(worktree, log)
      if (moved === "kept") return 0
      if (moved === "failed") return 1
      if (!existsSync(again)) return 0
    }
    return 0
  } finally {
    rmSync(lock, { recursive: true, force: true })
  }
}

/** Move `worktree` to `main`, and install what changed:  `moved`, `current`, `kept` (changes of its own) or `failed`. */
function moveTo(worktree: string, log: (line: string) => void): "moved" | "current" | "kept" | "failed" {
  const target = Git.out(["rev-parse", `refs/heads/${BASE}`], worktree)
  const head = Git.out(["rev-parse", "HEAD"], worktree)
  if (!target || target === head) return "current"
  const changes = Git.lines(["status", "--porcelain", "--untracked-files=no"], worktree)
  if (changes.length) {
    log(`kept at ${head?.slice(0, 9)}:  ${changes.length} tracked file(s) changed there (${changes[0].trim()} ...)`)
    return "kept"
  }
  const checkout = Git.run(["checkout", "-q", "--detach", target], worktree, { timeout: 120_000 })
  if (!checkout.ok) {
    log(`git checkout ${target.slice(0, 9)} failed:  ${checkout.err.split("\n").pop()}`)
    return "failed"
  }
  const changed = head ? Git.lines(["diff", "--name-only", head, target], worktree) : []
  log(`at ${BASE}, ${target.slice(0, 9)} (from ${head?.slice(0, 9)}, ${changed.length} file(s) changed)`)
  const env = { ...process.env, YARN_ENABLE_PROGRESS_BARS: "0" }
  const steps = [
    ...(!head || changed.some((file) => PACKAGE_FILES.test(file)) ? [["yarn", "install"]] : []),
    ...(existsSync(join(worktree, "bin", "spell.mjs"))
      ? [[process.execPath, "bin/spell.mjs", "cli", "build", "--quiet"]]
      : [])
  ]
  for (const [command, ...args] of steps) {
    const started = Date.now()
    const run = spawnSync(command, args, { cwd: worktree, env, encoding: "utf8", timeout: 600_000 })
    const took = `${((Date.now() - started) / 1000).toFixed(1)}s`
    if (run.status === 0) log(`${command === "yarn" ? "yarn install" : "spell cli build"}:  done in ${took}`)
    else {
      log(
        `${[command, ...args].join(" ")} failed (exit ${run.status}) in ${took}:  ${lastLine(run.stderr || run.stdout)}`
      )
      return "failed"
    }
  }
  return "moved"
}

/** Take lock `folder` (a folder:  made at once, or not);  a crashed refresh's, older than `STALE_LOCK_MS`, is taken. */
function takeLock(folder: string): boolean {
  try {
    mkdirSync(folder)
    return true
  } catch {
    try {
      if (Date.now() - statSync(folder).mtimeMs < STALE_LOCK_MS) return false
      rmSync(folder, { recursive: true, force: true })
      mkdirSync(folder)
      return true
    } catch {
      return false
    }
  }
}

/** The last line of `text` with anything on it. */
function lastLine(text = ""): string {
  return text.trim().split("\n").pop() ?? ""
}

if (import.meta.main) {
  // run from a git hook:  git's own variables (`GIT_DIR`, `GIT_INDEX_FILE` ...) name the checkout that moved `main`,
  // and would turn every git command here on it, not on the standing worktree
  for (const name of Object.keys(process.env)) if (name.startsWith("GIT_")) delete process.env[name]
  const [command] = process.argv.slice(2)
  if (command === "refresh") process.exitCode = refresh()
  else if (command === "where") {
    const worktree = standingWorktree()
    if (worktree) console.log(worktree)
  } else {
    console.error("usage:  node tools/agents-worktree.ts refresh | where")
    process.exitCode = 2
  }
}
