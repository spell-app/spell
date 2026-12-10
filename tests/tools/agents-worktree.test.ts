/**
 * `tools/agents-worktree.ts`, the standing worktree for agents kept on `main` (epic `spell-main` I17), on a throwaway
 * repo:  `refresh` run by hand, and by the git hook `yarn install` writes (`MAIN_MOVED_HOOK`).
 */
import { execFileSync, spawnSync } from "node:child_process"
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, test, vi } from "vite-plus/test"

import { MAIN_MOVED_HOOK } from "../../tools/repos.ts"

/** The kit these tests run in:  the throwaway repo's `spell` package, so the tool's imports resolve. */
const KIT = resolve(import.meta.dirname, "../..")
const TEMP = realpathSync(mkdtempSync(join(tmpdir(), "agents-worktree-")))
const MAIN = join(TEMP, "kit")
const STANDING = join(TEMP, "kit.worktrees", "agents")
afterAll(() => rmSync(TEMP, { recursive: true, force: true }))

mkdirSync(join(MAIN, "tools"), { recursive: true })
mkdirSync(join(MAIN, "bin"))
mkdirSync(join(MAIN, "node_modules"))
copyFileSync(join(KIT, "tools", "agents-worktree.ts"), join(MAIN, "tools", "agents-worktree.ts"))
symlinkSync(KIT, join(MAIN, "node_modules", "spell"))
// `spell cli build`, which a refresh runs:  its log line is the proof
writeFileSync(join(MAIN, "bin", "spell.mjs"), "")
writeFileSync(join(MAIN, ".gitignore"), "node_modules\n")
git(MAIN, "init", "-q", "-b", "main")
commit("first", "a.txt")
git(MAIN, "worktree", "add", "-q", "--detach", STANDING, "main")

// git and node in child processes, several times over:  well past vitest's 5s default under a full run's load
vi.setConfig({ testTimeout: 30_000 })

describe("the standing worktree for agents", () => {
  test("where:  found by git, the detached worktree named agents", () => {
    expect(tool("where").stdout.trim()).toBe(STANDING)
  })

  test("refresh:  moved to main, and the prebuilt spell built again;  at main already, nothing", () => {
    const target = commit("second", "b.txt")
    expect(tool("refresh").status).toBe(0)
    expect(head(STANDING)).toBe(target)
    expect(readLog()).toMatch(
      /at main, [0-9a-f]{9} \(from [0-9a-f]{9}, 1 file\(s\) changed\)\n.*spell cli build:  done/
    )
    const before = readLog()
    expect(tool("refresh").status).toBe(0)
    expect(readLog()).toBe(before)
  })

  test("refresh:  a tracked file changed in it is KEPT, and the log says so", () => {
    writeFileSync(join(STANDING, "a.txt"), "an agent's edit\n")
    const was = head(STANDING)
    commit("third", "c.txt")
    expect(tool("refresh").status).toBe(0)
    expect(head(STANDING)).toBe(was)
    expect(readLog()).toMatch(/kept at [0-9a-f]{9}:  1 tracked file\(s\) changed there \(M a\.txt/)
    git(STANDING, "checkout", "--", "a.txt")
  })

  test("the git hook:  a move of main, from the main checkout, moves it, in the background", async () => {
    writeFileSync(join(MAIN, ".git", "hooks", "reference-transaction"), MAIN_MOVED_HOOK, { mode: 0o755 })
    const target = commit("fourth", "d.txt")
    await vi.waitFor(() => expect(head(STANDING)).toBe(target), { timeout: 20_000, interval: 200 })
    // another branch's commit:  the hook starts nothing
    git(MAIN, "checkout", "-q", "-b", "other")
    const before = readLog()
    commit("fifth", "e.txt")
    await new Promise((done) => setTimeout(done, 1500))
    expect(readLog()).toBe(before)
    git(MAIN, "checkout", "-q", "main")
  })
})

/** `git <args>` in `cwd`, trimmed. */
function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], {
    cwd,
    encoding: "utf8"
  }).trim()
}

/** Commit file `name` on the main checkout's branch;  the new commit. */
function commit(message: string, name: string): string {
  writeFileSync(join(MAIN, name), `${message}\n`)
  git(MAIN, "add", "-A")
  git(MAIN, "commit", "-q", "-m", message)
  return head(MAIN)
}

/** The commit `cwd` has checked out. */
function head(cwd: string): string {
  return git(cwd, "rev-parse", "HEAD")
}

/** Run the throwaway repo's tool, from its main checkout. */
function tool(command: string) {
  return spawnSync(process.execPath, ["tools/agents-worktree.ts", command], { cwd: MAIN, encoding: "utf8" })
}

/** The refresh log, in the standing worktree's git folder. */
function readLog(): string {
  const file = join(MAIN, ".git", "worktrees", "agents", "spell-refresh.log")
  return existsSync(file) ? readFileSync(file, "utf8") : ""
}
