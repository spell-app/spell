/**
 * What the git hook runs before a push (`yarn install` writes the hook:  `installPrePush()`, in `tools/repos.ts`).
 * - EVERY push:  `spell names check --push <remote>` (epic `epic-engine` T153), over the commits being pushed:
 *   the names on this machine's private list, in their files, messages, pictures and branch names.
 *   A hit fails the push.
 * - A push updating `main`:  then `spell deps check` (epic `epic-engine` P67), Owen's rule:
 *   "do a dependency check/fix BEFORE pushing to github or npm".
 * - And `spell built check --at <the commit pushed> --since <the remote's main>` (epic `spell-main` P4, I10):  the
 *   files the repo builds and keeps in git, against what their builds write now, in a scratch copy of that commit;
 *   one stale refuses the push.  Only the kinds whose sources the push changes:  a push changing none makes no
 *   scratch copy, and is done in seconds;  a kind that passed before on the same files is skipped too.
 *   The remote's `main` as git hands it to the hook;  not here (a new remote, a commit not fetched):  `<remote>/main`;
 *   neither:  every kind.
 *   ONLY checks:  it catches a hand merge or commit in the main checkout, which runs no other check, and rebuilds
 *   nothing there (the main checkout's servers watch it).  A data-only kind (`inPlace`) is checked in the main
 *   checkout itself, its outputs written to a temp folder, when nothing it's built from is changed there:  a push
 *   touching only those makes no scratch copy and no install (epic `spell-main` T8).
 * - `git push --no-verify` skips them all.
 * - git hands the hook the remote's name and address as arguments, and a line per ref on stdin:
 *   `<local ref> <local sha> <remote ref> <remote sha>`.
 * - Runs the `spell` of the kit this file is in, in the folder git runs it in (the repo pushing).
 */
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const MAIN = "refs/heads/main"

const SPELL = join(import.meta.dirname, "..", "bin", "spell.mjs")

const pushed = readFileSync(0, "utf8")
const remote = process.argv[2] || "origin"

const names = spawnSync(process.execPath, [SPELL, "names", "check", "--push", remote], {
  input: pushed,
  stdio: ["pipe", "inherit", "inherit"]
})
if (names.status !== 0) process.exit(names.status ?? 1)

/** The commit a push sends to `main`:  its line's local sha;  none when it doesn't update `main` (or deletes it). */
const mainLine = pushed
  .split("\n")
  .map((line) => line.split(" "))
  .find((fields) => fields[2] === MAIN)
const mainCommit = mainLine?.[1]
if (mainLine) {
  const deps = spawnSync(process.execPath, [SPELL, "deps", "check"], { stdio: "inherit" })
  if (deps.status !== 0) process.exit(deps.status ?? 1)
}
if (mainCommit && !/^0+$/.test(mainCommit)) {
  const since = [mainLine?.[3], `${remote}/main`].find(
    (revision) =>
      revision &&
      !/^0+$/.test(revision) &&
      spawnSync("git", ["cat-file", "-e", `${revision}^{commit}`], { stdio: "ignore" }).status === 0
  )
  const built = spawnSync(
    process.execPath,
    [SPELL, "built", "check", "--at", mainCommit, ...(since ? ["--since", since] : [])],
    { stdio: "inherit" }
  )
  if (built.status !== 0) {
    console.error(
      "push refused:  a built file above doesn't match its source;  rebuild it in a worktree " +
        "(spell built check --fix), commit, merge, then push again"
    )
    process.exit(built.status ?? 1)
  }
}
