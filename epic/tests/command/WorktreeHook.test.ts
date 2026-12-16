/**
 * The worktree hook, `hooks/worktree.mjs`, run as Claude Code runs it (JSON on stdin), on a throwaway repo:
 * - worktrees beside the repo, the old place still found
 * - the session-folder link
 * - the install before it hands over
 * - Claude Code's folder is a temp one (`CLAUDE_CONFIG_DIR`):  never the real `~/.claude`.
 */
import { execFileSync, spawnSync } from "node:child_process"
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, describe, expect, test, vi } from "vite-plus/test"

import { SessionFolders } from "spell/epic/config/SessionFolders"
import { Worktrees } from "spell/epic/command/Worktrees"

/** The hook, as the plugin runs it. */
const HOOK = resolve(dirname(fileURLToPath(import.meta.url)), "../../hooks/worktree.mjs")

/** A throwaway repo, `repo`, its worktrees going beside it;  and a temp Claude Code folder. */
const TEMP = realpathSync(mkdtempSync(join(tmpdir(), "worktree-hook-")))
const MAIN = join(TEMP, "repo")
const BESIDE = join(TEMP, "repo.worktrees")
const CLAUDE = join(TEMP, "claude")
afterAll(() => rmSync(TEMP, { recursive: true, force: true }))

mkdirSync(MAIN)
git(MAIN, "init", "-q", "-b", "main")
writeFileSync(join(MAIN, ".gitignore"), "/.claude/worktrees\n")
git(MAIN, "add", "-A")
git(MAIN, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "first")
// an OLD worktree, made before the move
const OLD = join(MAIN, ".claude", "worktrees", "old")
git(MAIN, "worktree", "add", "-q", "-b", "old", OLD)

/** Write the repo's `.epic/config.json5`. */
function config(settings: Record<string, unknown>): void {
  mkdirSync(join(MAIN, ".epic"), { recursive: true })
  writeFileSync(
    join(MAIN, ".epic", "config.json5"),
    JSON.stringify({ worktreesFolder: "../repo.worktrees", linkSessionFolders: false, ...settings })
  )
}

/** Run the hook's `command` with `input` on stdin:  its exit status, stdout and stderr. */
function hook(command: "create" | "remove", input: Record<string, unknown>) {
  const run = spawnSync(process.execPath, [HOOK, command], {
    input: JSON.stringify(input),
    encoding: "utf8",
    env: { ...process.env, CLAUDE_CONFIG_DIR: CLAUDE }
  })
  return { status: run.status, stdout: run.stdout.trim(), stderr: run.stderr }
}

// each test drives git and the worktree hook in real child processes:  up to 3s alone, several times that under a full run's
// load (both browser projects and every node file side by side), well over vitest's 5s default (epic `epic-engine` T84)
vi.setConfig({ testTimeout: 30_000 })

describe("worktree hook", () => {
  test("a new worktree goes beside the repo, on its branch;  stdout is its path alone", () => {
    config({})
    const made = hook("create", { name: "seo", cwd: MAIN })
    expect(made.status).toBe(0)
    expect(made.stdout).toBe(join(BESIDE, "seo"))
    expect(git(join(BESIDE, "seo"), "branch", "--show-current")).toBe("seo")
    // no link asked for:  nothing under Claude Code's folder
    expect(existsSync(SessionFolders.folderOf(join(BESIDE, "seo"), CLAUDE))).toBe(false)
  })

  test("an old worktree is found where it is, and reused", () => {
    const reused = hook("create", { name: "old", cwd: MAIN })
    expect(reused.stdout).toBe(OLD)
    expect(reused.stderr).toMatch(/reusing/)
  })

  test("epic worktree create (Codex's way, epic `epic-friend` P12):  the same hook, its folder;  again, reused", () => {
    config({})
    expect(Worktrees.create("codex-made", MAIN)).toBe(join(BESIDE, "codex-made"))
    expect(git(join(BESIDE, "codex-made"), "branch", "--show-current")).toBe("codex-made")
    expect(Worktrees.create("codex-made", MAIN)).toBe(join(BESIDE, "codex-made"))
  })

  test("an agent's worktree, from a session in a worktree beside the repo, is named for it", () => {
    const made = hook("create", { name: "agent-a1b2", cwd: join(BESIDE, "seo") })
    expect(made.stdout).toBe(join(BESIDE, "seo-agent-a1b2"))
  })

  test("a helper's worktree, <epic>-<what> from epic <epic>'s worktree, is cut from the epic's branch", () => {
    config({})
    const epic = join(BESIDE, "seo")
    writeFileSync(join(epic, "epic-work.txt"), "the epic's\n")
    git(epic, "add", "epic-work.txt")
    git(epic, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "epic work")
    const helper = hook("create", { name: "seo-spacing", cwd: epic })
    expect(helper.status, helper.stderr).toBe(0)
    expect(git(helper.stdout, "rev-parse", "HEAD")).toBe(git(epic, "rev-parse", "HEAD"))
    // another name from there:  the base branch, as before
    const other = hook("create", { name: "docs-other", cwd: epic })
    expect(git(other.stdout, "rev-parse", "HEAD")).toBe(git(MAIN, "rev-parse", "main"))
  })

  test("epic worktree create --from <branch>:  cut from that branch;  one that isn't there, refused", () => {
    config({})
    const made = Worktrees.create("from-seo", MAIN, "seo")
    expect(git(made, "rev-parse", "HEAD")).toBe(git(MAIN, "rev-parse", "seo"))
    expect(hook("create", { name: "from-none", cwd: MAIN, base: "no-such" }).stderr).toMatch(/no branch no-such/)
  })

  test("an epic folder beside the repo:  the worktrees' folder gets ONE link to it (T31), its folders in the worktree", () => {
    const content = join(TEMP, "repo.epics")
    mkdirSync(join(content, "agents"), { recursive: true })
    git(content, "init", "-q", "-b", "main")
    config({ contentFolder: "../repo.epics", sharedFolders: ["agents"] })
    const made = hook("create", { name: "docs", cwd: MAIN })
    expect(made.status).toBe(0)
    const link = join(BESIDE, "repo.epics")
    expect(lstatSync(link).isSymbolicLink()).toBe(true)
    expect(readlinkSync(link)).toBe("../repo.epics")
    // the text docs write from the main checkout's root reaches the epic folder from the worktree's too
    expect(realpathSync(join(made.stdout, "../repo.epics"))).toBe(content)
    expect(realpathSync(join(made.stdout, "agents"))).toBe(join(content, "agents"))
    // a second worktree:  the same link, left as it is
    expect(hook("create", { name: "docs2", cwd: MAIN }).status).toBe(0)
    expect(readlinkSync(link)).toBe("../repo.epics")
    config({})
  })

  test("linkSessionFolders:  the new worktree's saved-session folder is a link to main's;  remove takes it away", () => {
    config({ linkSessionFolders: true })
    const made = hook("create", { name: "linked", cwd: MAIN })
    expect(made.status).toBe(0)
    const folder = SessionFolders.folderOf(made.stdout, CLAUDE)
    expect(lstatSync(folder).isSymbolicLink()).toBe(true)
    expect(realpathSync(folder)).toBe(realpathSync(SessionFolders.folderOf(MAIN, CLAUDE)))
    const removed = hook("remove", { worktree_path: made.stdout, cwd: MAIN })
    expect(removed.status).toBe(0)
    expect(removed.stderr).toMatch(/session-folder link/)
    expect(existsSync(made.stdout)).toBe(false)
    expect(lstatSync(folder, { throwIfNoEntry: false })).toBeUndefined()
    expect(existsSync(SessionFolders.folderOf(MAIN, CLAUDE))).toBe(true)
  })

  test("installOnCreate:  the install command runs in the new worktree before the hook answers", () => {
    const mark = join(TEMP, "installed-in")
    config({ installOnCreate: true, installCommand: `pwd > "${mark}"` })
    const made = hook("create", { name: "ready", cwd: MAIN })
    expect(made.status).toBe(0)
    expect(made.stdout).toBe(join(BESIDE, "ready"))
    expect(readFileSync(mark, "utf8").trim()).toBe(join(BESIDE, "ready"))
  })

  test('installOnCreate with no install command ("", a repo with no packages):  nothing to run, the worktree made', () => {
    config({ installOnCreate: true, installCommand: "" })
    const made = hook("create", { name: "bare", cwd: MAIN })
    expect(made.status).toBe(0)
    expect(made.stdout).toBe(join(BESIDE, "bare"))
    expect(made.stderr).not.toMatch(/worktree hook: {2}in /)
  })

  test("extraInstalls (I65):  the install runs again in each yarn project of its own;  one missing or failing warns", () => {
    // `tools/vscode`:  its own yarn project, tracked by the repo, outside the one install
    mkdirSync(join(MAIN, "tools", "vscode"), { recursive: true })
    writeFileSync(join(MAIN, "tools", "vscode", "package.json"), "{}\n")
    git(MAIN, "add", "-A")
    git(MAIN, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "vscode")
    const mark = join(TEMP, "installed-in-each")
    config({ installOnCreate: true, installCommand: `pwd >> "${mark}"`, extraInstalls: ["tools/vscode", "gone"] })
    const made = hook("create", { name: "extras", cwd: MAIN })
    expect(made.status, made.stderr).toBe(0)
    expect(readFileSync(mark, "utf8").trim().split("\n")).toEqual([made.stdout, join(made.stdout, "tools", "vscode")])
    expect(made.stderr).toMatch(/extraInstalls: {2}gone isn't in .*: {2}skipped/)

    // the root's install passes, the folder's fails:  a warning, and the worktree handed over
    config({
      installOnCreate: true,
      installCommand: 'case "$PWD" in */vscode) exit 4;; esac',
      extraInstalls: ["tools/vscode"]
    })
    const warned = hook("create", { name: "extras-failing", cwd: MAIN })
    expect(warned.status, warned.stderr).toBe(0)
    expect(warned.stdout).toBe(join(BESIDE, "extras-failing"))
    expect(warned.stderr).toMatch(/failed in .*extras-failing\/tools\/vscode: {2}exit 4\. {2}Its packages are missing/)
  })

  test("a yarn install shares yarn's store (spell-main I17):  nmMode in the worktrees' folder, never main's", () => {
    const settings = join(BESIDE, ".yarnrc.yml")
    rmSync(settings, { force: true })
    // a shell function stands in for yarn:  the hook goes by the command's first word
    const yarn = "yarn() { :; }; yarn install"
    // not yarn's:  nothing written
    config({ installOnCreate: true, installCommand: "true" })
    expect(hook("create", { name: "not-yarn", cwd: MAIN }).status).toBe(0)
    expect(existsSync(settings)).toBe(false)

    // patch-package in the repo:  not shared, and it says why
    writeFileSync(join(MAIN, "package.json"), JSON.stringify({ scripts: { postinstall: "patch-package" } }))
    config({ installOnCreate: true, installCommand: yarn })
    const patched = hook("create", { name: "patched", cwd: MAIN })
    expect(patched.status, patched.stderr).toBe(0)
    expect(patched.stderr).toMatch(/yarn's store not shared in .*:  patch-package patches packages in place/)
    expect(existsSync(settings)).toBe(false)
    rmSync(join(MAIN, "package.json"))

    // shared:  the folder's settings say so, a line kept there stays, and main's checkout has none
    writeFileSync(settings, "enableTelemetry: false")
    const shared = hook("create", { name: "shared", cwd: MAIN })
    expect(shared.status, shared.stderr).toBe(0)
    expect(readFileSync(settings, "utf8")).toMatch(/^enableTelemetry: false\n#[^]*^nmMode: hardlinks-global\n$/m)
    expect(existsSync(join(MAIN, ".yarnrc.yml"))).toBe(false)

    // a folder whose settings name nmMode already:  left as they are
    writeFileSync(settings, "nmMode: classic\n")
    expect(hook("create", { name: "kept-classic", cwd: MAIN }).status).toBe(0)
    expect(readFileSync(settings, "utf8")).toBe("nmMode: classic\n")
    rmSync(settings)
  })

  test("an install that fails, or runs out of time, fails the hook, saying how to carry on;  the worktree stays", () => {
    config({ installOnCreate: true, installCommand: "exit 3" })
    const failed = hook("create", { name: "broken", cwd: MAIN })
    expect(failed.status).toBe(1)
    expect(failed.stdout).toBe("")
    expect(failed.stderr).toMatch(/`exit 3` failed in .*broken:  exit 3\..*EnterWorktree with name "broken"/)
    expect(existsSync(join(BESIDE, "broken", ".git"))).toBe(true)

    // `exec`:  the timeout stops the shell, so sleep must BE the shell;  Linux's `sh` (dash) runs it as a child,
    // which lives on, holding the hook's stderr, and this test waits the whole 5s for it (CI, epic `repo-split` I65)
    config({ installOnCreate: true, installCommand: "exec sleep 5", installTimeout: 1 })
    const slow = hook("create", { name: "slow", cwd: MAIN })
    expect(slow.status).toBe(1)
    expect(slow.stderr).toMatch(/stopped after 1s \(installTimeout/)
  })

  test("a tracked link out of the repo (`.dep -> ../dep`) finds its target from a worktree too (I13)", () => {
    config({})
    // `.dep -> ../dep`:  found beside the main checkout, one folder short from `repo.worktrees/<name>/`
    mkdirSync(join(TEMP, "dep"))
    writeFileSync(join(TEMP, "dep", "package.json"), "{}\n")
    symlinkSync("../dep", join(MAIN, ".dep"))
    git(MAIN, "add", ".dep")
    git(MAIN, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "dep")
    const made = hook("create", { name: "deps", cwd: MAIN })
    expect(made.status).toBe(0)
    expect(made.stderr).toMatch(/\.dep's target linked/)
    // ONE link beside the worktrees, which every worktree there shares;  the worktree itself untouched
    expect(readlinkSync(join(BESIDE, "dep"))).toBe("../dep")
    expect(realpathSync(join(made.stdout, ".dep", "package.json"))).toBe(join(TEMP, "dep", "package.json"))
    expect(git(made.stdout, "status", "--porcelain")).toBe("")
    // the next worktree finds it there:  nothing more to make
    const next = hook("create", { name: "deps-two", cwd: MAIN })
    expect(next.stderr).not.toMatch(/target linked/)
    expect(existsSync(join(next.stdout, ".dep", "package.json"))).toBe(true)
  })

  test("remove never loses work:  uncommitted changes keep the worktree", () => {
    config({})
    const made = hook("create", { name: "busy", cwd: MAIN })
    writeFileSync(join(made.stdout, "draft.txt"), "work\n")
    const kept = hook("remove", { worktree_path: made.stdout, cwd: MAIN })
    expect(kept.status).toBe(1)
    expect(kept.stderr).toMatch(/uncommitted changes/)
  })

  test("an install that rewrites the lock file:  it's put back as committed, the new worktree clean", () => {
    writeFileSync(join(MAIN, "yarn.lock"), "# committed\n")
    git(MAIN, "add", "yarn.lock")
    git(MAIN, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "lock")
    config({ installOnCreate: true, installCommand: "echo '# moved on' >> yarn.lock" })
    const made = hook("create", { name: "locked", cwd: MAIN })
    expect(made.status, made.stderr).toBe(0)
    expect(made.stderr).toMatch(/yarn\.lock put back as committed/)
    expect(git(made.stdout, "status", "--porcelain")).toBe("")
    git(MAIN, "rm", "-q", "yarn.lock")
    git(MAIN, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "no lock")
    config({})
  })
})

describe("a repo `epic init` never set up (epic-friend P6):  Claude Code's own worktrees, every other hook quiet", () => {
  /** A repo with no `.epic/config.json5`, whose branch isn't `main`:  where Spell's defaults failed every worktree. */
  const PLAIN = join(TEMP, "plain")
  mkdirSync(PLAIN)
  git(PLAIN, "init", "-q", "-b", "trunk")
  writeFileSync(join(PLAIN, "README.md"), "# plain\n")
  writeFileSync(join(PLAIN, "yarn.lock"), "")
  git(PLAIN, "add", "-A")
  git(PLAIN, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "first")

  test("create:  .claude/worktrees/<name>, on a new branch worktree-<name>, from what's checked out;  nothing else", () => {
    const made = hook("create", { name: "seo", cwd: PLAIN })
    expect(made.status, made.stderr).toBe(0)
    expect(made.stdout).toBe(join(PLAIN, ".claude", "worktrees", "seo"))
    expect(made.stderr).not.toMatch(/invalid reference/)
    expect(git(made.stdout, "branch", "--show-current")).toBe("worktree-seo")
    expect(git(made.stdout, "rev-parse", "HEAD")).toBe(git(PLAIN, "rev-parse", "trunk"))
    // no install (it has a lock file), no session-folder link, nothing beside the repo
    expect(made.stderr).not.toMatch(/yarn install/)
    expect(existsSync(SessionFolders.folderOf(made.stdout, CLAUDE))).toBe(false)
    expect(existsSync(join(TEMP, "plain.worktrees"))).toBe(false)
    // again:  the same worktree
    expect(hook("create", { name: "seo", cwd: PLAIN }).stderr).toMatch(/reusing/)
  })

  test("an agent's worktree keeps Claude Code's name, even from a session in another worktree", () => {
    const made = hook("create", { name: "agent-a1b2", cwd: join(PLAIN, ".claude", "worktrees", "seo") })
    expect(made.status, made.stderr).toBe(0)
    expect(made.stdout).toBe(join(PLAIN, ".claude", "worktrees", "agent-a1b2"))
    expect(git(made.stdout, "branch", "--show-current")).toBe("worktree-agent-a1b2")
  })

  test("remove:  the worktree and its branch;  never uncommitted work, nor a branch's own commits", () => {
    const busy = hook("create", { name: "busy", cwd: PLAIN }).stdout
    writeFileSync(join(busy, "draft.txt"), "work\n")
    const kept = hook("remove", { worktree_path: busy, cwd: PLAIN })
    expect(kept.status).toBe(1)
    expect(kept.stderr).toMatch(/uncommitted changes/)
    rmSync(join(busy, "draft.txt"))
    expect(hook("remove", { worktree_path: busy, cwd: PLAIN }).stderr).toMatch(/removed .* and branch worktree-busy/)
    expect(existsSync(busy)).toBe(false)
    // a commit only its branch has:  the worktree goes, the branch stays
    const ahead = hook("create", { name: "ahead", cwd: PLAIN }).stdout
    writeFileSync(join(ahead, "new.txt"), "new\n")
    git(ahead, "add", "-A")
    git(ahead, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "x")
    expect(hook("remove", { worktree_path: ahead, cwd: PLAIN }).stderr).toMatch(/kept branch worktree-ahead/)
    expect(git(PLAIN, "branch", "--list", "worktree-ahead")).toMatch(/worktree-ahead/)
  })

  test("every other hook does nothing there, and exits 0", () => {
    const worktree = join(PLAIN, ".claude", "worktrees", "seo")
    for (const name of [
      "behind-main",
      "left-worktree",
      "server-prune",
      "shared-commit",
      "sync-notice",
      "worktree-guard"
    ]) {
      const run = spawnSync(process.execPath, [join(dirname(HOOK), `${name}.mjs`)], {
        input: JSON.stringify({ cwd: worktree, session_id: "s1", source: "startup", hook_event_name: "SessionStart" }),
        encoding: "utf8",
        env: { ...process.env, CLAUDE_CONFIG_DIR: CLAUDE, SPELL_EPIC_HOME: join(TEMP, "home") }
      })
      expect(run.status, name).toBe(0)
      expect(run.stdout, name).toBe("")
    }
    expect(existsSync(join(TEMP, "home"))).toBe(false)
  })
})

/** `git <args>` in `cwd`, trimmed output. */
function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim()
}
