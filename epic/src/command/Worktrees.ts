import { spawnSync } from "node:child_process"
import { existsSync, lstatSync, mkdirSync, readFileSync } from "node:fs"
import { basename, dirname, join, relative } from "node:path"

import { checkoutOf } from "spell/server/checkout"
import { Git } from "spell/server/Git"
import { PortBook } from "spell/server/PortBook"
import { RealPath } from "spell/server/RealPath"
import { CLI } from "spell/cli"
import { EngineFiles } from "spell/epic/config/EngineFiles.mjs"
import { EpicConfig } from "spell/epic/config/EpicConfig"
import { EpicHome } from "spell/epic/config/EpicHome"
import { EpicRepo } from "spell/epic/config/EpicRepo"
import { CodeHost, type CodeHostClient } from "spell/epic/config/CodeHost"
import { SessionFolders } from "spell/epic/config/SessionFolders"
import { needsOwen } from "spell/epic/list/EpicState"
import { PhaseStatuses } from "spell/epic/phases"

import {
  EXIT,
  EpicCommandError,
  bareTitle,
  parseVerbArgs,
  type CheckoutPlace,
  type IdleWorktree,
  type LiveSession,
  type MergeMainReport,
  type MoveReport,
  type NameStatus,
  type PlanFacts,
  type PlanSummary,
  type RepoState,
  type RunningSession,
  stringFlag
} from "./command.types"
import { CheckoutPatches } from "./CheckoutPatches"
import { CheckoutServers } from "./CheckoutServers"
import { EpicCheckout } from "./EpicCheckout"
import { LeftoverFolders } from "./LeftoverFolders"
import { MainMerge, type MergeMode } from "./MainMerge"
import { Sessions } from "./Sessions"
import { Shared } from "./Shared"
import { type ClaimOf } from "./StrayFiles"
import { Turns } from "./Turns"
import { AgentList } from "spell/epic/tools/AgentList"
import { tsxImports } from "spell/epic/tools/packageDir"

/****************
 * ### `Worktrees`
 * `epic worktree <verb> ...`:  git worktrees, the sessions in them, and where a name stands.
 * `/worktrees`, `/isolate`, `/park` and `/wtf` use it.
 * - The verbs (`run()`):
 *   - `list [--json]`:  every live Claude Code session on this machine,
 *     with the worktree, branch and folder it works in, then this repo's worktrees no session is in
 *     - `<- this` marks the one that ran it
 *     - quick:  the whole report is `epic status`
 *     - was `worktrees.py --sessions`
 *   - `status <name>`:  JSON:  where worktree / branch / plan / session `<name>` stands (`nameStatus()`)
 *     - was `status.py <name>`
 *   - `move <name> | --idle [--dry-run] [--json]`:  move a worktree (`--idle`:  every one no session works in)
 *     from the old place, `.claude/worktrees`, to the new one beside the repo (`move()`;  epic `epic-eject` P8)
 *   - `create <name>`:  make worktree `<name>` on branch `<name>`, as Claude Code's `EnterWorktree` does through the
 *     plugin's worktree hook, and print its folder (`create()`, epic `epic-friend` P12):  for Codex, or any agent with no
 *     worktree hook;  a worktree already there is reused
 *   - `path <name>`:  worktree `<name>`'s folder, absolute (epic `epic-eject` P8)
 *     - an epic worked in ANOTHER repo (`EpicRepo.elsewhere()`, epic `epic-engine` I47):  that repo's, said on stderr
 *     - where it is (the old place included), else where a new one goes (`EpicConfig.worktreeFolder()`)
 *     - for a person or a tool:  the skills enter a worktree by its NAME, never this path (Claude Code asks before
 *       entering a path outside `.claude/worktrees/`;  epic `epic-engine` P16)
 *   - `remove <name | path> [--force] [--branches]`:  remove a worktree, its servers stopped FIRST (`remove()`, epic
 *     `epic-engine` I53);  `--branches`:  and its branch in each repo, when merged (`git branch -d`;  a merged pull
 *     request counts, where the base branch takes only those)
 *   - `repos [<name>] [--json]`:  each repo's checkout in epic `<name>`'s worktree (default:  the one this runs in),
 *     with its branch, what's uncommitted, and how far it is ahead of and behind its base branch (`repoStates()`)
 *   - `merge-main [--continue | --abort] [--json]`:  merge `main` into this checkout's branch (`MainMerge`)
 *     - regenerates generated files (bundles, snapshots) both sides changed
 *     - exits 1 when other files conflict;  merging in a temporary worktree (others' uncommitted files here), that
 *       worktree is kept open to settle them in (epic `spell-main` J11);  `--abort` drops either kind
 *     - a multi-repo top's epic worktree:  each repo's base branch into its `<name>` branch (`MainMerge.runAll()`)
 *   - `patch [--all] [--dry-run] [--json]`:  give this checkout (`--all`:  `main` and every worktree) the fixes its
 *     repo lists in `"checkoutPatches"` that it doesn't have yet (`CheckoutPatches`, epic `epic-engine` P17)
 * - A MULTI-REPO top (`EpicConfig.top`, epic `epic-engine` P10, repo-split's Q9 A):  `main` is the main TOP checkout
 *   (`~/www/spell`), from any child repo, and an epic's worktree is the top's, holding a worktree of every child repo:
 *   `remove` removes them all (children first), `repos` lists them, `status`'s `ahead` counts every repo's commits
 * - What the other groups read of worktrees and epic pages:  `nameStatus()`, `planFile()`, `planFacts()` ...
 * - git runs in the MAIN checkout (`main`):  branches are shared, so every worktree gets the same answer.
 ****************/
export class Worktrees {
  /** the repo's main checkout:  STATIC for the object's life */
  readonly main: string

  /** the sessions, for which work in which worktree */
  readonly sessions: Sessions

  /**
   * - `main`:  default the main checkout of the current folder's repo
   * - `sessions`:  default `new Sessions()`
   */
  constructor({ main = Git.mainRoot(), sessions = new Sessions() }: WorktreesProps = {}) {
    this.main = Worktrees.topOf(main)
    this.sessions = sessions
  }

  /** the repo's `.epic/config.json5` */
  get config(): EpicConfig {
    return new EpicConfig(this.main)
  }

  ////////////////
  // ## The verbs
  ////////////////

  /** Run `epic worktree <args>`;  resolves to the exit code.  Throws `EpicCommandError` for a bad command line. */
  async run(args: string[]): Promise<number> {
    const { positional, flags } = parseVerbArgs(args, SWITCHES)
    const [verb = "list", name] = positional
    switch (verb) {
      case "list": {
        const sessions = this.sessions.live(this.main)
        const idle = this.idle(sessions)
        if (flags.json) CLI.out(JSON.stringify({ sessions, idle }, null, 2))
        else for (const line of Worktrees.table(sessions, idle)) CLI.out(line)
        return EXIT.OK
      }
      case "status":
        if (!name) throw new EpicCommandError("status:  which name?")
        CLI.out(JSON.stringify(this.nameStatus(name), null, 2))
        return EXIT.OK
      case "create": {
        if (!name) throw new EpicCommandError("create:  which name?  (the epic's, for its worktree and branch)")
        CLI.out(Worktrees.create(name, process.cwd(), stringFlag(flags.from)))
        return EXIT.OK
      }
      case "path": {
        if (!name) throw new EpicCommandError("path:  which worktree?")
        // another repo's epic:  ITS worktree, said on stderr (epic `epic-engine` I47)
        const home = EpicRepo.elsewhere(name, this.main)
        if (home?.worktree) process.stderr.write(`epic ${name} is ${basename(home.checkout!)}'s:  its worktree there\n`)
        CLI.out(home?.worktree ?? this.config.worktreeFolder(name))
        return EXIT.OK
      }
      case "move": {
        if (!name && !flags.idle) throw new EpicCommandError("move:  which worktree?  (or --idle:  every idle one)")
        const dryRun = Boolean(flags.dryRun)
        const reports = flags.idle ? this.moveIdle({ dryRun }) : [this.move(name!, { dryRun })]
        if (flags.json) CLI.out(JSON.stringify(reports, null, 2))
        else for (const line of reports.flatMap((report) => moveLines(report, dryRun))) CLI.out(line)
        if (!reports.length) CLI.out("no idle worktree in the old place:  nothing to move")
        return EXIT.OK
      }
      case "remove": {
        if (!name) throw new EpicCommandError("remove:  which worktree?  (its name, or its folder)")
        const options = { force: Boolean(flags.force), branches: Boolean(flags.branches) }
        for (const line of this.remove(name, options)) CLI.out(line)
        return EXIT.OK
      }
      case "repos": {
        const epic = name ?? this.config.worktreeNameOf(RealPath.of(process.cwd()))
        if (!epic) throw new EpicCommandError("repos:  which epic?  (not run in an epic's worktree)")
        const states = this.repoStates(epic)
        if (flags.json) CLI.out(JSON.stringify(states, null, 2))
        else for (const line of repoLines(states)) CLI.out(line)
        return EXIT.OK
      }
      case "merge-main": {
        const nearest = EpicCheckout.nearest({ marker: ".git" })
        // run in a merge kept open in a temporary worktree:  its checkout's (epic `spell-main` J11)
        const checkout = MainMerge.ownerOf(nearest) ?? nearest
        // one merge at a time on the machine (`Turns`);  never moving aside a file another running agent claims
        const as = stringFlag(flags.as)
        const claimOf = Worktrees.claimsIn(checkout, as)
        const reports = Turns.take(`merge`, `epic worktree merge-main (${basename(checkout)})`, () =>
          MainMerge.runAll(checkout, mergeModeOf(flags), (root) => new MainMerge({ root, claimOf, by: as }))
        )
        // one repo:  its report as before;  a multi-repo top:  one per repo, `repo` in each
        const single = reports.length === 1 && !reports[0]!.repo
        if (flags.json) CLI.out(JSON.stringify(single ? reports[0] : reports, null, 2))
        else
          for (const report of reports)
            for (const line of report.error ? [`${report.repo}:  FAILED:  ${report.error}`] : mergeMainLines(report))
              CLI.out(report.repo && !report.error ? `${report.repo}:  ${line}` : line)
        const failed = (report: MergeMainReport) =>
          report.result === "conflicts" || report.error || report.installed?.ok === false
        return reports.some(failed) ? EXIT.ERRORS : EXIT.OK
      }
      case "patch": {
        const here = EpicCheckout.nearest({ marker: ".git" })
        const checkouts = flags.all ? CheckoutPatches.allCheckouts(here) : CheckoutPatches.checkoutsAt(here)
        const reports = new CheckoutPatches({ dryRun: Boolean(flags.dryRun) }).patchAll(checkouts)
        if (flags.json) CLI.out(JSON.stringify(reports, null, 2))
        else for (const line of CheckoutPatches.lines(reports)) CLI.out(line)
        return reports.some((report) => report.failed.length) ? EXIT.ERRORS : EXIT.OK
      }
      default:
        throw new EpicCommandError(
          `unknown verb '${verb}':  list, status, path, move, remove, repos, merge-main or patch`
        )
    }
  }

  /**
   * Make worktree `name` (branch `name`, from the local base branch) as the plugin's worktree hook makes one for Claude
   * Code's `EnterWorktree`, in the repo of the current folder;  its folder.
   * - the SAME code:  it runs the hook ([worktree.mjs](../../hooks/worktree.mjs) `create`), so links, the install and the
   *   other-repo refusal are all the hook's;  its progress goes to stderr
   * - for an agent with no worktree hook (Codex, epic `epic-friend` P12), which then works from that folder
   * - `base`:  the branch to cut it from (`--from`), not the base branch;  a helper's is its epic's by itself (the hook)
   * - throws `EpicCommandError` when the hook fails, with its last words
   */
  static create(name: string, cwd = process.cwd(), base?: string): string {
    const result = spawnSync(process.execPath, [WORKTREE_HOOK, "create"], {
      cwd,
      input: JSON.stringify({ name, cwd, ...(base ? { base } : {}) }),
      encoding: "utf8",
      stdio: ["pipe", "pipe", "inherit"]
    })
    const folder = result.stdout?.trim().split("\n").at(-1)
    if (result.status !== 0 || !folder)
      throw new EpicCommandError(
        `create:  the worktree hook couldn't make ${name} (exit ${result.status})`,
        EXIT.ERRORS
      )
    return folder
  }

  /**
   * The running agent claiming a file in `checkout` (its epic's list, `AgentList.claimOf()`), agent `as` left out:
   * a merge never moves aside a file another agent is changing (epic `epic-engine` T77).
   * - NEVER throws:  a list that won't read claims nothing
   */
  static claimsIn(checkout: string, as?: string): ClaimOf {
    try {
      const list = new AgentList(checkout)
      return (path) => list.claimOf(path, { except: as })
    } catch {
      return () => undefined
    }
  }
  ////////////////
  // ## Moving worktrees to the new place
  ////////////////

  /**
   * Move worktree `name` from the OLD place (`.claude/worktrees/<name>`)
   * to the new one (`worktreesFolder`, beside the repo:  epic `epic-eject` P8).
   * - returns what it did, or would do (`dryRun`)
   * - refuses (`EpicCommandError`):
   *   - while a live session works in it:  a busy worktree stays put until its `/isolate done`
   *   - when the config hasn't moved the place, or the new folder is taken
   * - the steps:
   *   0. its servers stopped (`CheckoutServers.stop()`):  they serve the old folder
   *   1. `git worktree move`
   *   2. its shared links made again (`Shared.link()`):  they're relative, so the move breaks them
   *   3. its saved-session folder linked to main's (`linkSessionFolders`)
   * - its window file, if any (`<windowsFolder>/ongoing/<name>.code-workspace`), still names the old folder:
   *   the report says so;  `epic window close <name>`, then `open <name>`, makes the worktree-only window
   */
  move(name: string, { dryRun = false }: { dryRun?: boolean } = {}): MoveReport {
    const config = this.config
    const [place, old] = config.worktreesFolders
    if (!old) throw new EpicCommandError(`worktreesFolder is still ${place}:  set it beside the repo first`)
    const from = join(old, name)
    const to = config.newWorktreeFolder(name)
    if (!existsSync(join(from, ".git"))) throw new EpicCommandError(`no worktree ${name} in ${old}`)
    if (existsSync(to)) throw new EpicCommandError(`${to} is taken`)
    const busy = this.sessions.live(this.main).find((session) => RealPath.isIn(session.cwd, from))
    if (busy)
      throw new EpicCommandError(`a session works in ${name} (pid ${busy.pid}):  it moves at its /epic done, not now`)
    const window = config.worktreeWindowFile(name)
    const report: MoveReport = { name, from, to, links: [], sessionFolder: null, window: existsSync(window) }
    if (dryRun) return report
    // its servers serve the old folder, which goes:  stopped first (epic `epic-engine` I53)
    CheckoutServers.stop(from)
    mkdirSync(dirname(to), { recursive: true })
    const moved = Git.run(["worktree", "move", from, to], this.main)
    if (!moved.ok) throw new EpicCommandError(`git worktree move ${from} ${to} failed:  ${moved.err}`)
    const shared = new Shared({ checkout: to })
    report.links = shared.link(to, Shared.configOf(to).links).map(({ path, action }) => `${path} ${action}`)
    if (config.linkSessionFolders) report.sessionFolder = SessionFolders.link(to, this.main).action
    return report
  }

  ////////////////
  // ## Removing a worktree
  ////////////////

  /**
   * Remove worktree `target` (its name, or its folder), its web servers stopped FIRST (epic `epic-engine` I53);
   * returns what it did, a line each.
   * - Why:  `git worktree remove` left the page server and the editor's vite running, and nothing ever stopped them
   *   once their folder was gone (`CheckoutServers`)
   * - the steps, in the main checkout:
   *   1. its servers stopped (`CheckoutServers.stop()`)
   *   2. `git worktree remove [--force]`:  git refuses a worktree with changes, unless `force`
   *   3. its saved-session link taken away, if it's one to main's (`SessionFolders.unlink()`), as the worktree hook does
   *   4. the ports written down for its servers forgotten (`PortBook.forget()`)
   * - NOT its branch, unless `branches`:  the caller deletes it (`git branch -d`), as it would after
   *   `git worktree remove`
   * - refuses (`EpicCommandError`) the main checkout, a folder that isn't one of the repo's worktrees, and git's refusal
   * - what `/isolate done` (`/epic done`) and `/worktrees`' clean-up (`Stock`) run;  the `WorktreeRemove` hook stops
   *   the servers itself
   */
  remove(target: string, { force = false, branches = false }: { force?: boolean; branches?: boolean } = {}): string[] {
    const top = this.config.top
    const epic = top && (target.includes("/") ? top.worktreeNameOf(target) : target)
    if (top && epic && existsSync(join(top.worktreesFolder, epic, ".git")))
      return this.removeEpic(epic, { force, branches })
    const named = this.named().find((it) => it.name === target)
    // git's own spelling of it:  an unrepaired worktree's is its old path, through a compat link (I59)
    const path = named?.path ?? Worktrees.listOf(this.main).find((it) => RealPath.same(it.path, target))?.path
    if (!path) throw new EpicCommandError(`no worktree ${target} in this repo:  epic worktree list names them`)
    const main = named?.main ?? this.main
    if (RealPath.same(path, main)) throw new EpicCommandError(`${path} is the main checkout:  never removed`)
    // an OLD-LAYOUT worktree's child checkouts (epic-engine's P49):  refused, even forced, while one holds work of its
    // own;  else each removed first, from its old clone, as they're inside this one
    const config = new EpicConfig(main)
    const said = config.leftBehindSaid(path, config.leftBehind(path))
    if (said) throw new EpicCommandError(`kept ${path}:  ${said}`)
    const found = config.oldCheckouts(path)
    const lines: string[] = []
    const stopped = CheckoutServers.said(CheckoutServers.stop(path))
    if (stopped) lines.push(`${stopped}`)
    const branch = named?.branch ?? Worktrees.listOf(main).find((it) => it.path === path)?.branch
    for (const { repo, main: clone, worktree } of found)
      lines.push(...Worktrees.removeOne(worktree, clone, { force }).map((line) => `${repo}:  ${line}`))
    lines.push(...Worktrees.removeOne(path, main, { force, sessions: this.main }))
    // the ports written down for its servers are free again (`PortBook`, epic `epic-engine` P82)
    new PortBook().forget(path)
    if (branches && branch && branch !== "(detached)") lines.push(Worktrees.deleteBranch(main, branch))
    return lines
  }

  /**
   * Remove epic `name`'s worktree of a MULTI-REPO top (epic `epic-engine` P10):  every child repo's in it, then the
   * top's;  the servers in the whole folder stopped FIRST, once.
   * - every repo checked first, unless `force`:  uncommitted changes in ANY keep them ALL (`EpicCommandError`)
   * - `branches`:  then each repo's branch `<name>`, when merged (`git branch -d`:  an unmerged one stays, said)
   */
  removeEpic(
    name: string,
    { force = false, branches = false }: { force?: boolean; branches?: boolean } = {}
  ): string[] {
    const checkouts = this.config.repoCheckouts(name).filter(({ worktree }) => existsSync(join(worktree, ".git")))
    if (!force)
      for (const { repo, worktree } of checkouts)
        if (Git.run(["status", "--porcelain"], worktree).out)
          throw new EpicCommandError(`${repo} has uncommitted changes (${worktree}):  nothing removed`)
    const lines: string[] = []
    const stopped = CheckoutServers.said(CheckoutServers.stop(checkouts[0]!.worktree))
    if (stopped) lines.push(stopped)
    // the children first:  they're inside the top's
    for (const { repo, main, worktree } of [...checkouts.slice(1).reverse(), checkouts[0]!]) {
      const branch = Git.run(["branch", "--show-current"], worktree).out
      lines.push(
        ...Worktrees.removeOne(worktree, main, { force, sessions: this.main }).map((line) => `${repo}:  ${line}`)
      )
      if (branches && branch) lines.push(`${repo}:  ${Worktrees.deleteBranch(main, branch)}`)
    }
    return lines
  }

  /**
   * `git worktree remove [--force] <path>` in main checkout `main`, then its saved-session link, if it's one to
   * `sessions`' (the main checkout whose folder they're saved in);  a line each.  Throws git's refusal.
   * - git couldn't EMPTY the folder (its window's language servers still writing into it, r22):  not a refusal;
   *   what's left is deleted, or moved to the epic home's trash (`LeftoverFolders`), and git's record pruned
   */
  static removeOne(path: string, main: string, { force = false, sessions = main } = {}): string[] {
    const removed = Git.run(["worktree", "remove", ...(force ? ["--force"] : []), path], main)
    const leftover = !removed.ok && LeftoverFolders.isLeftover(removed.err)
    if (!removed.ok && !leftover) throw new EpicCommandError(`git worktree remove ${path} failed:  ${removed.err}`)
    const lines = [`removed ${path}`]
    if (leftover) {
      const cleared = LeftoverFolders.clear(path, { home: EpicHome.folder() })
      Git.run(["worktree", "prune"], main)
      const said = LeftoverFolders.said(path, cleared)
      if (said) lines.push(said)
    }
    if (SessionFolders.unlink(path, sessions).action === "removed") lines.push("  and its session-folder link")
    return lines
  }

  /**
   * Delete `branch` in `main`, when merged:  a line saying what happened;  unmerged work always stays.
   * - `git branch -d`, never a blind `-D`
   * - a base branch that takes only pull requests:  `mergedThroughPullRequest()` decides, then `-D`
   *   - why:  `-d` refuses a squash-merged branch, and passes one that's merely pushed (it checks the upstream)
   */
  static deleteBranch(main: string, branch: string): string {
    const config = new EpicConfig(main)
    if (config.baseBranchProtected) {
      const why = Worktrees.mergedThroughPullRequest(main, branch, config.baseBranch, CodeHost.of(config))
      if (!why)
        return `kept branch ${branch}:  not in ${config.baseBranch}, and no merged ${CodeHost.of(config).words.pullRequest} has its last commit`
      const forced = Git.run(["branch", "-D", branch], main)
      return forced.ok ? `deleted branch ${branch} (${why})` : `kept branch ${branch}:  ${forced.err.split("\n")[0]}`
    }
    const deleted = Git.run(["branch", "-d", branch], main)
    return deleted.ok ? `deleted branch ${branch}` : `kept branch ${branch}:  ${deleted.err.split("\n")[0]}`
  }

  /**
   * Why `branch` counts as merged into `base`, in a repo whose base takes only pull requests;  `undefined` if it doesn't:
   * - all its commits in `base`, local or `origin`'s
   * - or a pull or merge request `host` reports merged whose last commit holds the branch's tip:
   *   so a commit made since the merge keeps the branch
   * - runs its command (`gh`, `glab`) only when git alone can't say;  missing or offline:  `undefined`, and the branch
   *   stays
   */
  static mergedThroughPullRequest(
    main: string,
    branch: string,
    base: string,
    host: CodeHostClient
  ): string | undefined {
    const within = (into: string) => Git.run(["merge-base", "--is-ancestor", branch, into], main).ok
    if (within(base) || within(`refs/remotes/origin/${base}`)) return `in ${base}`
    const merged = host.mergedPullRequests(branch, base, main).find((pull) => within(pull.head))
    return merged && `${host.words.pullRequest} ${host.words.number(merged.number)} merged`
  }

  /** `move --idle`:  move every worktree in the old place that no session works in;  a report each. */
  moveIdle({ dryRun = false }: { dryRun?: boolean } = {}): MoveReport[] {
    const old = this.config.worktreesFolders[1]
    if (!old) return []
    return this.idle(this.sessions.live(this.main))
      .filter(({ path }) => RealPath.from(old, path))
      .map(({ path }) => this.move(basename(path), { dryRun }))
  }

  ////////////////
  // ## Where sessions work
  ////////////////

  /**
   * Each worktree in the worktrees' folders:  `{ name, path, branch }`.
   * - the folders:  `.claude/worktrees/`, or beside the repo and the old place too (`EpicConfig.worktreesFolders`)
   * - and each peer's own (`EpicConfig.peers`:  `../spell-x.worktrees/`), `main` its checkout:
   *   so `/worktrees` lists a peer's `/isolate` worktrees too
   * - `path` as git lists it:  an unrepaired worktree's old path, after a move behind a compat link, matches its
   *   folder all the same (`RealPath`, epic `epic-engine` I59)
   */
  named(): { name: string; path: string; branch: string; main?: string }[] {
    const config = this.config
    // this repo's own:  `main` left out, it's `this.main`
    const own = Worktrees.namedIn(this.main, config.worktreesFolders).map(({ main: _, ...it }) => it)
    // each PEER's (beside the kit;  epic-engine's P49, Q50 D):  its own lone worktrees, in its own folder
    const peers = config.peers
      .filter(({ main }) => existsSync(join(main, ".git")))
      .flatMap(({ main }) => Worktrees.namedIn(main, new EpicConfig(main).worktreesFolders))
    const top = config.top
    if (!top) return [...own, ...peers]
    // a multi-repo top:  also each child repo's worktrees in its OWN old places (from before its top's)
    const children = top.repos
      .map((repo) => join(this.main, repo))
      .filter((main) => existsSync(join(main, ".git")))
      .flatMap((main) => Worktrees.namedIn(main, new EpicConfig(main).worktreesFolders.slice(1)))
    return [...own, ...children, ...peers]
  }

  /** The worktrees of the repo at `main` in `roots`:  `{ name, path, branch, main }`, detached ones left out. */
  static namedIn(main: string, roots: string[]): { name: string; path: string; branch: string; main: string }[] {
    return Worktrees.listOf(main)
      .filter((it) => roots.some((root) => RealPath.from(root, it.path)) && it.branch !== "(detached)")
      .map((it) => ({ name: basename(it.path), path: it.path, branch: it.branch, main }))
  }

  /**
   * Each repo's checkout in epic `name`'s worktree (`EpicConfig.repoCheckouts()`;  one, in a single repo), as it
   * stands:  `RepoState`.
   * - `ahead`:  commits on branch `name` its base branch lacks;  `behind`:  the other way;  0 with no branch
   * - `dirty`:  `git status --short` lines in its worktree;  `made`:  the worktree is there
   */
  repoStates(name: string): RepoState[] {
    return this.config.repoCheckouts(name).map(({ repo, main, worktree }) => {
      const config = new EpicConfig(main)
      const base = config.baseBranch
      const made = existsSync(join(worktree, ".git"))
      const named = config.branchOf(name)
      const branch = Git.run(["rev-parse", "--verify", "--quiet", `refs/heads/${named}`], main).ok ? named : null
      const count = (range: string) => (branch ? Number(Git.run(["rev-list", "--count", range], main).out || 0) : 0)
      const dirty = made ? Git.run(["status", "--short"], worktree).out.split("\n").filter(Boolean) : []
      return {
        repo,
        worktree,
        made,
        branch,
        base,
        ahead: count(`${base}..${named}`),
        behind: count(`${named}..${base}`),
        dirty
      }
    })
  }

  /**
   * The main TOP checkout when main checkout `main` is a multi-repo top or a child repo of one (`EpicConfig.top`);
   * else `main`.  A config that won't read:  `main`.
   */
  static topOf(main: string): string {
    try {
      return new EpicConfig(main).top?.main ?? main
    } catch {
      return main
    }
  }

  /** Each worktree in the worktrees' folder that no session in `sessions` works in. */
  idle(sessions: LiveSession[]): IdleWorktree[] {
    return this.named()
      .filter(({ path }) => !sessions.some((session) => RealPath.isIn(session.cwd, path)))
      .map(({ path, branch }) => ({ path, branch }))
  }

  /**
   * The live sessions that started in this repo (its main checkout or a worktree inside it), by registry file.
   * - a session's `cwd` may be an old spelling of the checkout (started before a move behind a compat link)
   */
  repoSessions(): RunningSession[] {
    return [...this.sessions.running().values()].filter((record) => RealPath.isIn(record.cwd, this.main))
  }

  ////////////////
  // ## Where a name stands
  ////////////////

  /**
   * Where session / worktree / plan `name` stands, for `/park`, `/unpark`, `/wait-for` (was `status.py <name>`).
   * - `name` resolves as `/wtf <name>` does:
   *   worktree `.claude/worktrees/<name>`, branch `<name>`, epic page `epics/<name>/`,
   *   and the sessions titled `<name>` or that worked in that worktree
   * - `ids`:  its session ids when already known:  finding them reads every transcript, so `park wait` finds them once
   */
  nameStatus(name: string, ids?: string[]): NameStatus {
    const main = this.main
    const config = this.config
    const worktree = config.worktreeFolder(name)
    const named = config.branchOf(name)
    const branch = Git.run(["rev-parse", "--verify", "--quiet", `refs/heads/${named}`], main).ok ? named : null
    // a multi-repo top:  every repo's commits on branch `name` (epic `epic-engine` P10)
    const ahead = config.top
      ? this.repoStates(name).reduce((sum, state) => sum + state.ahead, 0)
      : branch
        ? Number(Git.run(["rev-list", "--count", `${config.baseBranch}..${branch}`], main).out || 0)
        : 0
    const reflog = branch ? Git.run(["reflog", "show", "--format=%H", `refs/heads/${branch}`], main).out : ""
    const moved = reflog.split("\n").filter(Boolean).length > 1
    const merged = !!branch && moved && ahead === 0
    const plan = this.planStatus(name, worktree)
    const live = this.repoSessions()
    if (ids === undefined) {
      ids = this.sessions.named(name).map((it) => it.id)
      for (const record of live)
        if (!ids.includes(record.sessionId) && this.goesBy(record, name)) ids.push(record.sessionId)
    }
    const pids = new Map(live.map((record) => [record.sessionId, record.pid]))
    // a STANDING epic (epic `epic-workflow`) merges after every phase, and is never finished
    const file = plan.folder ? this.planFile(name, worktree) : null
    const standing = !!file && existsSync(file) && Worktrees.planFacts(file).standing
    const why = standing ? null : merged ? "merged into main" : plan.done ? "plan all done" : null
    return {
      name,
      worktree: existsSync(worktree) ? worktree : null,
      branch,
      ahead,
      merged,
      plan: plan.folder,
      planDone: plan.done,
      sessions: ids.map((id) => ({
        id,
        title: this.sessions.title(id),
        running: pids.has(id),
        pid: pids.get(id) ?? null
      })),
      finished: !!why,
      why
    }
  }

  /**
   * Epic page `name`:  its folder, and whether every phase is finished (done or dropped), from `planSummaries()`.
   * - its live copy:  the worktree's when it has one, else the main checkout's (`planFile()`)
   */
  planStatus(name: string, worktree: string): { folder: string | null; done: boolean } {
    const file = this.planFile(name, worktree)
    if (!file) return { folder: null, done: false }
    const phases = this.planSummaries([file]).get(file)?.phases ?? []
    return {
      folder: dirname(file),
      done: phases.length > 0 && phases.every((phase) => PhaseStatuses.isFinished(phase.status))
    }
  }

  /**
   * Epic page `name`'s live copy:  the worktree's when it has one, else the main checkout's;  or `null`.
   * - in each:  `<name>.plan.html`, else an old `<name>.html` that is an epic page (`<body class="... plan-doc">`)
   *   - epic pages were renamed on 2026-10-04, and worktrees cut before keep the old name until they merge `main`
   *   - `src/tools/pages.js` `planDocIn()` is the same
   * - which folder:  `epicsDir()`, old layout included
   */
  planFile(name: string, worktree: string): string | null {
    for (const root of [worktree, this.main]) {
      const folder = join(Worktrees.epicsDir(root), name)
      const file = join(folder, `${name}.plan.html`)
      if (existsSync(file)) return file
      const old = join(folder, `${name}.html`)
      if (existsSync(old) && /<body\b[^>]*\bclass="[^"]*\bplan-doc\b/.test(readFileSync(old, "utf8"))) return old
    }
    return null
  }

  /**
   * The summaries of the epic pages at `files` (absolute),
   * the ones not read yet in ONE `plan-doc summaries` run.
   * - a file it can't read is left out
   * - runs the `epic` tool of THIS code's checkout when it's installed, else the main checkout's:
   *   a worktree's copy needn't be installed, and the tool reads by path from any checkout
   * - `<epic-*>` docs only:  the tool refuses a doc in the old markup,
   *   which comes back `{ error }` and is left out, as is any other doc it can't read
   * - SIDE EFFECT:  cached in `PLAN_SUMMARIES` for the rest of the run
   *   - pass every file up front to read them in one go (the tool takes ~0.5s to start)
   */
  planSummaries(files: string[]): Map<string, PlanSummary> {
    const todo = files.filter((file) => !PLAN_SUMMARIES.has(file))
    // the first whose install has `tsx`, as Node's resolver finds it:  a hoisted install (the top `spell`'s, epic
    // `epic-engine` P10) has no `<root>/node_modules/tsx` (I60)
    const root = [EpicCheckout.CODE_ROOT, this.main].find((it) => tsxImports(it).length)
    if (todo.length && root) {
      // the docs tools, and the tsconfig they run on:  spell-epic's `src/tools/` (epic `epic-eject` J14);  else a
      // spell-app checkout's package, `epics` since epic `people-and-orgs` P16, `docs` on a checkout from before
      const [tools, tsconfig] = [
        [join(root, "src", "tools"), join(root, "tsconfig.json")],
        ...["epics", "docs"].map((name) => [
          join(root, "packages", name, "tools"),
          join(root, "packages", name, "tsconfig.json")
        ])
      ].find(([folder]) => existsSync(join(folder!, "plan-doc.js"))) ?? [
        join(root, "tools"),
        join(root, "tsconfig.json")
      ]
      // `--all`:  every phase, to tell a finished epic (`planStatus()`);  an older tool ignores the flag
      const args = [...tsxImports(root), join(tools!, "plan-doc.js"), "summaries", "--all", ...todo]
      const run = spawnSync(process.execPath, args, {
        cwd: root,
        encoding: "utf8",
        env: { ...process.env, TSX_TSCONFIG_PATH: tsconfig }
      })
      try {
        const found = JSON.parse(run.stdout) as Record<string, PlanSummary | { error: string }>
        for (const [file, summary] of Object.entries(found))
          if (!("error" in summary)) PLAN_SUMMARIES.set(file, summary)
      } catch {
        // the tool failed:  every plan reads as not done
      }
    }
    return new Map(files.filter((file) => PLAN_SUMMARIES.has(file)).map((file) => [file, PLAN_SUMMARIES.get(file)!]))
  }

  /**
   * Whether running session `record` goes by `name`:
   * its title (its icon left out:  `🚧 <name>`), its registry name, or its id's start.
   */
  private goesBy(record: RunningSession, name: string): boolean {
    const title = this.sessions.title(record.sessionId)
    return (title !== null && bareTitle(title) === name) || record.name === name || record.sessionId.startsWith(name)
  }

  ////////////////
  // ## Statics:  any checkout, any epic page
  ////////////////

  /**
   * The checkout holding `cwd` (`CheckoutPlace`):  its root, label, branch, and where `cwd` is inside it.
   * - static:  any folder, in any repo
   */
  static checkoutOf(cwd: string): CheckoutPlace {
    const checkout = checkoutOf(cwd)
    if (!checkout) return { label: "(not in git)", branch: "", inside: cwd }
    const { root } = checkout
    const label = RealPath.same(root, checkout.main) ? "main checkout" : `worktree ${basename(root)}`
    const branch = Git.run(["branch", "--show-current"], cwd).out || "(detached)"
    const inside = relative(root, cwd)
    return { root, label, branch, inside }
  }

  /**
   * Every worktree of the repo at `root`, main checkout first:  `{ path, branch }` (`(detached)` without one).
   * - static:  any repo
   */
  static listOf(root: string): { path: string; branch: string }[] {
    const found: { path: string; branch: string }[] = []
    for (const line of Git.run(["worktree", "list", "--porcelain"], root).out.split("\n")) {
      if (line.startsWith("worktree ")) found.push({ path: line.slice(9), branch: "(detached)" })
      else if (line.startsWith("branch ") && found.length)
        found.at(-1)!.branch = line.slice(7).replace(/^refs\/heads\//, "")
    }
    return found
  }

  /**
   * What epic page `file`'s state is read from (`spell/epic/list/EpicState` `EpicFacts`),
   * from its skeleton's markup, with no parsing library (`PlanFacts`).
   * - `phases`:  each `<epic-phase status>`
   * - `updated`, `future`, `standing`:  `<epic-page updated future standing>`
   * - `urgent`:  the ids of the items that need Owen (`<epic-item state>`, `needsOwen()`:  red and orange chips)
   * - a doc still in the old markup (one restored from an old backup) reads as empty:
   *   the `epic` tool refuses it until it's converted (epic `epic-components` P15)
   * - static:  one file, wherever it is
   */
  static planFacts(file: string): PlanFacts {
    const html = readFileSync(file, "utf8")
    const tags = (name: string) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "g"))].map((match) => match[0])
    const attribute = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1]
    const page = tags("epic-page")[0] ?? ""
    const urgent = tags("epic-item")
      .filter((tag) => needsOwen(attribute(tag, "state"), attribute(tag, "status")))
      .map((tag) => attribute(tag, "id") ?? "")
      .filter(Boolean)
    return {
      phases: tags("epic-phase").map((tag) => attribute(tag, "status") ?? "todo"),
      updated: attribute(page, "updated") ?? null,
      future: /\sfuture\b/.test(page),
      standing: /\sstanding\b/.test(page),
      urgent
    }
  }

  /**
   * The folder checkout `root`'s epic pages are in:  `epics/` in its repo's epic folder (`EpicConfig.contentOf()`,
   * epic `epic-eject` P12), shared by every checkout.
   * - a checkout with epic pages of its OWN first (a worktree on older code, until it merges `main`):  a real folder,
   *   not a link, at `epics`, `packages/docs/content/epics` or `packages/docs/epics`
   * - static:  any checkout
   */
  static epicsDir(root: string): string {
    const own = ["epics", "packages/docs/content/epics", "packages/docs/epics"].map((path) => join(root, path))
    const real = own.find((dir) => lstatSync(dir, { throwIfNoEntry: false })?.isDirectory())
    return real ?? join(EpicConfig.contentOf(root), "epics")
  }

  /**
   * The sessions as a text table, then the worktrees no session is in, then a blank line:
   * `epic worktree list`, and the top of `epic status`'s report.
   * - the table's columns:  title, agent, id, status, where, worktree, branch, folder
   * - `<- this` marks the one that ran it
   * - static:  pure
   */
  static table(sessions: LiveSession[], idle: IdleWorktree[]): string[] {
    const head = ["session", "agent", "id", "status", "where", "worktree", "branch", "folder"]
    const rows = sessions.map((session) => [
      `${session.name}${session.this ? "  <- this" : ""}`,
      session.agent ?? "",
      session.id.slice(0, 8),
      `${session.state}${session.waitingFor ? ` (${session.waitingFor})` : ""}`,
      session.where ?? "?",
      session.checkout,
      session.branch,
      session.folder
    ])
    const widths = head.map((_, column) => Math.max(...[head, ...rows].map((row) => row[column]!.length)))
    const lines = [head, widths.map((width) => "-".repeat(width)), ...rows].map((row) =>
      row
        .map((cell, column) => cell.padEnd(widths[column]!))
        .join("  ")
        .trimEnd()
    )
    if (idle.length) lines.push("", "No session in:", ...idle.map((it) => `  ${it.path}  [${it.branch}]`))
    return [...lines, ""]
  }
}

/** What `new Worktrees()` takes. */
export type WorktreesProps = {
  /** the repo's main checkout */
  main?: string
  /** the sessions, for which work in which worktree */
  sessions?: Sessions
}

/** The flags of `epic worktree` that take no value. */
const SWITCHES = ["json", "continue", "abort", "idle", "dryRun", "force", "branches", "all"]

/** `--continue` or `--abort`, else a merge (`MergeMode`):  `epic worktree merge-main`'s and `epic merge`'s. */
export function mergeModeOf(flags: Record<string, unknown>): MergeMode {
  if (flags.continue && flags.abort) throw new EpicCommandError("--continue or --abort, not both")
  return flags.continue ? "continue" : flags.abort ? "abort" : "start"
}

/**
 * `planSummaries()`'s cache:  `{ file:  summary }`, for this process.
 * - module-wide:  every `Worktrees` in one run reads a page once
 */
const PLAN_SUMMARIES = new Map<string, PlanSummary>()

/** `move`'s lines for one worktree:  the move, its links, its session folder, its window file. */
function moveLines(report: MoveReport, dryRun: boolean): string[] {
  const { name, from, to, links, sessionFolder, window } = report
  return [
    `${dryRun ? "would move" : "moved"} ${name}:  ${from} -> ${to}`,
    ...(links.length ? [`  shared links:  ${links.join(", ")}`] : []),
    ...(sessionFolder ? [`  session folder:  ${sessionFolder}`] : []),
    ...(window
      ? [`  its window file names the old folder:  epic window close ${name}, then epic window open ${name}`]
      : [])
  ]
}

/** `repos`' report, for a person:  a line per repo. */
function repoLines(states: RepoState[]): string[] {
  return states.map(({ repo, worktree, made, branch, base, ahead, behind, dirty }) =>
    !made
      ? `${repo}:  no worktree (${worktree})`
      : `${repo}:  ${branch ?? "no branch"}, ${ahead} ahead of ${base}, ${behind} behind` +
        (dirty.length ? `, ${dirty.length} uncommitted` : "")
  )
}

/** `merge-main`'s report, for a person. */
function mergeMainLines(report: MergeMainReport): string[] {
  const lines = mergeResultLines(report)
  const { ditched = [], ditchedTo, baseCatchUp, leftAlone = [], aside, result } = report
  // another agent's work in progress (epic `epic-engine` I406):  said only when the merge went on around it
  const around = result === "up-to-date" || !leftAlone.length
  return [
    ...(baseCatchUp ? [baseCatchUp] : []),
    lines[0]!,
    ...(around
      ? []
      : [`  left ${leftAlone.length} uncommitted file(s) alone${aside ? ", merging in a temporary worktree" : ""}`]),
    ...(ditched.length
      ? [
          `  moved ${ditched.length} generated file(s) aside, into ${ditchedTo}:`,
          ...ditched.map((file) => `    ${file}`)
        ]
      : []),
    ...lines.slice(1)
  ]
}

/** `merge-main`'s report, for a person:  what the merge itself did. */
function mergeResultLines(report: MergeMainReport): string[] {
  const { branch, result, conflicts, untracked, regenerated, review, unstaged, installed } = report
  const { renamed = [], renameSkipped, carriedOn } = report
  // an old-layout worktree crossed over (`MainMerge.carryOn()`, epic-engine's P49)
  const crossed = !carriedOn
    ? []
    : carriedOn.ok
      ? [`  crossed ${carriedOn.repos.join(", ")} over into the folders:  \`${carriedOn.command}\``]
      : [
          `  \`${carriedOn.command}\` FAILED crossing ${carriedOn.repos.join(", ")} over:  see what it said, then run it again`
        ]
  const install = installed ? [`  ${MainMerge.installedLine(installed)}`] : []
  if (result === "up-to-date") return [`${branch}:  main is already in it`, ...crossed]
  if (result === "fast-forward") return [`${branch}:  fast-forwarded to main`, ...install, ...crossed]
  if (result === "aborted")
    return [
      `${branch}:  merge dropped${report.keptOpen ? `, and its temporary worktree ${report.keptOpen}` : ""};  nothing changed`
    ]
  if (result === "conflicts" && report.keptOpen) {
    return [
      `${branch}:  taking main in stopped on conflicts, in a temporary worktree kept open for them:  ${report.keptOpen}`,
      "  settle these there, `git add` them, then `epic worktree merge-main --continue`;  " +
        "`epic worktree merge-main --abort` drops it, changing nothing:",
      ...conflicts.map((file) => `  ${file}`)
    ]
  }
  if (result === "conflicts") {
    return [
      `${branch}:  stopped mid-merge;  resolve these, \`git add\` them, then \`epic worktree merge-main --continue\`:`,
      ...conflicts.map((file) => `  ${file}`)
    ]
  }
  return [
    `${branch}:  merged main`,
    ...(untracked.length ? [`  untracked ${untracked.length} file(s) now git-ignored (kept on disk)`] : []),
    ...regenerated.map(({ name, files }) => `  regenerated ${name}:  ${files.length} file(s)`),
    ...review.flatMap(({ file, keys }) => [
      `  REVIEW ${file}:  neither side had these values`,
      ...keys.map((key) => `    ${key}`)
    ]),
    ...(unstaged.length ? ["  changed by regenerating, NOT committed:", ...unstaged.map((file) => `    ${file}`)] : []),
    ...install,
    // Spell UI's old names the branch still wrote (`MainMerge.renameOldNames()`, epic `epic-engine` I143)
    ...(renamed.length
      ? [
          `  renamed old names in ${renamed.length} file(s), committed on their own (spell ui rename):`,
          ...renamed.flatMap(({ file, renames }) => renames.map((rename) => `    ${file}   ${rename}`))
        ]
      : []),
    ...(renameSkipped ? [`  spell ui rename skipped:  ${renameSkipped}`] : []),
    ...crossed
  ]
}

/** The plugin's worktree hook, which `create()` runs:  `epic/hooks/worktree.mjs`. */
const WORKTREE_HOOK = EngineFiles.path("hooks/worktree.mjs")
