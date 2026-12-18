// spell ui rename: leave this file (its docstrings quote the renames merge-main makes, old names on purpose)
import { spawnSync } from "node:child_process"
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { basename, dirname, join, matchesGlob, relative, resolve } from "node:path"

import { findUp } from "spell/util/node/findUp"
import { Git } from "spell/server/Git"
import { pathInside } from "spell/server/RealPath"
import { Bells } from "spell/epic/config/Bells"
import { EpicHome } from "spell/epic/config/EpicHome"
import { EpicConfig } from "spell/epic/config/EpicConfig"

import { BaseBranch } from "./BaseBranch"
import {
  EXIT,
  EpicCommandError,
  type Generator,
  type InstallRunner,
  type MergeMainReport,
  type PackagesInstalled,
  type SnapshotReview
} from "./command.types"
import { StrayFiles, type ClaimOf } from "./StrayFiles"

/**
 * A Vitest snapshot file:  its test is `<dir>/../<name>` less `.snap`.
 * - Under `tests/<package>/`, where each package's tests live (epic `people-and-orgs` P10;  in every repo since epic
 *   `repo-split`:  `tests/markdown/` in spell-parser, `tests/util/` in the kit);
 *   or under `packages/`, for a branch from before that move.
 */
const SNAPSHOTS = ["tests/*/**/__snapshots__/*.snap", "packages/*/**/__snapshots__/*.snap"]

/** Is `file` a Vitest snapshot file -- see `SNAPSHOTS`? */
const isSnapshot = (file: string) => SNAPSHOTS.some((glob) => matchesGlob(file, glob))

/**
 * Spell's own command that updates the snapshots of `tests` (relative to their package), run in the package.
 * - `--update` AFTER the files:  it takes an optional value, so before them it swallows the first one
 * - another repo's:  `MainMerge.snapshotUpdateOf()`
 */
const SNAPSHOT_UPDATE = (tests: string[]) => ["yarn", "vp", "test", "run", ...tests, "--update"]

/** The lockfiles, at a checkout's root, whose change means the merged packages need installing. */
const LOCKFILES = ["yarn.lock", "package-lock.json", "pnpm-lock.yaml", "bun.lock"]

/**
 * What a merge changed that means the packages need installing (`MainMerge.installAfter()`), as git pathspecs:
 * the root's lockfiles, and every `package.json` (a workspace's dependency, a bin;  epic `epic-engine` T89).
 */
const PACKAGE_FILES = [...LOCKFILES, ":(glob)**/package.json"]

/**
 * What rewrites each lockfile from the merged `package.json`, in a checkout that lists no generator of its own for it.
 * - `npm`'s and `pnpm`'s write the lockfile alone, and no package;  `reinstall()` installs once the merge is committed
 * - `yarn install` has no such mode that both its major versions take
 * - the scripts stay off:  packages' install scripts have no business running in the middle of a merge
 */
const LOCKFILE_REGENERATORS: Readonly<Record<string, string[]>> = {
  "yarn.lock": ["yarn", "install"],
  "package-lock.json": ["npm", "install", "--package-lock-only", "--ignore-scripts"],
  "pnpm-lock.yaml": ["pnpm", "install", "--lockfile-only", "--ignore-scripts"],
  "bun.lock": ["bun", "install", "--lockfile-only"]
}

/** The lockfiles whose tool reads git's conflict markers itself, and settles them:  never handed "ours" alone. */
const READS_CONFLICT_MARKERS: ReadonlySet<string> = new Set(["yarn.lock", "package-lock.json", "pnpm-lock.yaml"])

/** How each lock file's project runs a program its packages installed, first match wins;  none:  `npx`. */
const PACKAGE_RUNNERS: [file: string, runner: string[]][] = [
  ["yarn.lock", ["yarn"]],
  ["pnpm-lock.yaml", ["pnpm", "exec"]],
  ["bun.lock", ["bunx"]],
  ["bun.lockb", ["bunx"]]
]

/** The kit's own program, from its root:  where the rename step runs (`renameOldNames()`). */
const KIT_PROGRAM = "bin/spell.mjs"

/** The rename step's command, from the kit's root, the files appended:  `spell ui rename --write`. */
const RENAME = ["node", KIT_PROGRAM, "ui", "rename", "--write"]

/** The rename step's own commit, in each repo it changed. */
const RENAME_MESSAGE = "merge-main:  old Spell UI names renamed (spell ui rename)"

/** A merge made in a temporary worktree (`MainMerge.mergeAside()`):  the generated files it rebuilt, committed after. */
const REGENERATED_MESSAGE = "merge-main:  generated files rebuilt from the merged source"

/****************
 * ### `MainMerge`
 * `epic worktree merge-main`:  merge `main` into this checkout's branch,
 * REGENERATING every generated file both sides changed instead of merging it.
 * - `/isolate done`, `/unpark` and `/wait-for` use it.
 * - Why:  a generated file (a bundle, a snapshot) is a function of BOTH branches' source.
 *   So neither side's copy, and no line merge of the two, is right:  its generator, run on the merged source, is.
 * - The root `.gitattributes` marks the same files `merge=binary`, so git never interleaves two versions:
 *   it keeps ours and marks the file conflicted.
 *   `-diff` and `linguist-generated` there keep them out of diffs and PRs.
 * - "Both sides changed", not just "conflicted":
 *   a bundle with hashed chunk names leaves each side's chunks behind in a clean merge,
 *   and only its generator, which clears the folder, removes them.
 * - Generated output one side no longer commits:
 *   a file `main` changed, or in conflict, that the merged `.gitignore` ignores and one side's tree lacks,
 *   leaves the index and stays on disk (`untracked`).
 *   - e.g. the bundles the page server builds since 2026-10-07 (`spell bundle`)
 * - A root lockfile changed on both sides is rewritten by its own tool (`npm install --package-lock-only` ...), from
 *   the merged `package.json`, unless the checkout lists a generator of its own for it.
 * - Snapshots are regenerated by the repo's own test runner (`snapshotUpdateOf()`), then each entry is compared to both
 *   sides:  one NEITHER side had is new behaviour nobody reviewed, so it's reported (`review`), never hidden.
 *   - a repo with neither Vitest nor Vite+:  its snapshot files are ordinary files, to resolve by hand if they conflict
 * - Any OTHER file in conflict stops it mid-merge:
 *   Claude resolves those, `git add`s them, and runs it again with `--continue`.
 * - Uncommitted files never hold it up unless the merge changes one (epic `epic-engine` I406):
 *   several agents share an epic's worktree, and one's work in progress kept every other's finished work off `main`.
 *   - a file the merge changes:  refused, naming it and the agent claiming it
 *   - any other:  left exactly as it is;  a real merge then runs in a temporary worktree (`mergeAside()`)
 *   - a conflict there:  that worktree is KEPT OPEN (`OpenMerge`, epic `spell-main` J11), to settle in it and
 *     `--continue`, or `--abort`;  never settled here, over the others' unsaved files
 * - A merge (or fast-forward) that changed a lockfile or a `package.json` runs the checkout's install command after it
 *   (`installAfter()`);  `epic merge` runs it the same way in the main checkout (epic `epic-engine` T89).
 * - Then, in a Spell kit, Spell UI's old names the branch still writes are renamed, and committed on their own
 *   (`renameOldNames()`, epic `epic-engine` I143):  `runAll()` runs it once every repo is merged.
 * - Node built-ins and git only:  no spell imported.  The rename step RUNS the kit's `spell`, never loads it.
 ****************/
export class MainMerge {
  /** the checkout whose branch `main` merges into:  STATIC for the object's life */
  readonly root: string

  /** the generated outputs and their commands (tests pass their own) */
  readonly generators: Generator[]

  /** the command that updates the snapshots of `tests`;  `null`:  this repo has no runner we know */
  readonly snapshotUpdate: SnapshotUpdate | null

  /** the command that installs the packages, as words;  `[]`:  none */
  readonly install: string[]

  /** the rename step's command, as words, the files appended;  `[]`:  no step */
  readonly rename: string[]

  /** where the rename step runs:  the kit's root, holding `bin/spell.mjs`;  `undefined`:  no kit, no step */
  readonly kitRoot: string | undefined

  /**
   * the carry-on command, as words (`oldLayout.carryOn`):  crosses an OLD-LAYOUT worktree's child-repo branches into
   * the kit's folders once `main` is in (`carryOn()`);  `[]`:  none
   */
  readonly carryOnCommand: string[]

  /** the running agent claiming a file:  a file one claims is never moved aside (`StrayFiles.checkClaims()`) */
  readonly claimOf: ClaimOf

  /** who merges:  stamped on a merge kept open (`OpenMerge.by`) */
  readonly by: string

  /** what was uncommitted before the merge and left alone (`clearTheWay()`):  never staged, never renamed */
  private leftAlone = new Set<string>()

  /** the merge commit `run()` made;  `""`:  none yet */
  private mergeCommit = ""

  /**
   * - `root`:  the checkout (a worktree, usually)
   * - `generators`:  default the checkout's own list (`generatorsOf()`)
   * - `snapshotUpdate`:  default the repo's own runner (`snapshotUpdateOf()`)
   * - `install`:  default the checkout's `installCommand` (`.epic/config.json5`;  `npm install`)
   * - `rename`:  default `node bin/spell.mjs ui rename --write`
   * - `kitRoot`:  default the nearest folder at or above `root` with `bin/spell.mjs` (`kitRootOf()`):
   *   the merged checkout's own kit, so a worktree's child repo uses its worktree's kit, never main's
   * - `claimOf`:  the running agent claiming a file (`AgentList.claimOf()`);  default none
   * - `by`:  who merges;  default the agent running `epic` (`EpicHome.agentName()`)
   */
  constructor({
    root,
    generators,
    snapshotUpdate,
    install,
    rename = RENAME,
    kitRoot,
    carryOn,
    claimOf = () => undefined,
    by = EpicHome.agentName()
  }: MainMergeProps) {
    this.root = root
    this.generators = generators ?? MainMerge.generatorsOf(root)
    this.snapshotUpdate = snapshotUpdate === undefined ? MainMerge.snapshotUpdateOf(root) : snapshotUpdate
    this.install = install ?? EpicConfig.of(root).installCommand.split(/\s+/).filter(Boolean)
    this.rename = rename
    this.kitRoot = kitRoot ?? MainMerge.kitRootOf(root)
    this.carryOnCommand = carryOn ?? EpicConfig.of(root).oldLayout.carryOn.split(/\s+/).filter(Boolean)
    this.claimOf = claimOf
    this.by = by
  }

  /**
   * Make way for a merge that changes `changing` (the files `main` changed since the branch last took it):
   * - what's uncommitted in OTHER files is left alone, and listed (`leftAlone`):  several agents share a worktree, and
   *   one's work in progress never holds up another's merge (epic `epic-engine` I406)
   * - generated files among `changing` are moved aside (`StrayFiles`), into `ditched/<time>/<repo>/` in the epic home,
   *   never deleted
   *   - Why (Owen, 2026-10-25, epic `epic-engine` I124):  "if `people.lib.ts` etc are generated, YOU SHOULD DITCH THEM
   *     AUTOMATICALLY"
   * - throws `EpicCommandError`, naming each with the agent claiming it, when someone's changes are among `changing`:
   *   the merge would write over them;  nothing moved
   * - and when a running agent claims a generated one (`claimOf`, epic `epic-engine` T77):  it's still working on it
   */
  private clearTheWay(changing: ReadonlySet<string>): Pick<MergeMainReport, "ditched" | "ditchedTo" | "leftAlone"> {
    const { root, generators, claimOf } = this
    const touched = new StrayFiles(root, generators, changing)
    if (touched.handMade.length) {
      const list = touched.handMade.map(({ path }) => {
        const claim = claimOf(path)
        return `\n  ${path}${claim ? `:  ${claim.name} is changing it (${claim.claim})` : ""}`
      })
      throw new EpicCommandError(
        "merge-main:  uncommitted changes in files the merge changes;  commit them first, or wait for the agent " +
          `changing them;  nothing merged${list.join("")}`
      )
    }
    touched.checkClaims(claimOf, { ditch: false })
    const folder = join(StrayFiles.folderFor(), basename(root))
    const ditched = touched.generated.length ? touched.ditch({ folder, ditch: false }) : []
    this.leftAlone = new Set(new StrayFiles(root, generators).files.map(({ path }) => path))
    return {
      ...(ditched.length ? { ditched, ditchedTo: folder } : {}),
      ...(this.leftAlone.size ? { leftAlone: [...this.leftAlone] } : {})
    }
  }

  /**
   * Merge the base branch into `root`'s branch;  what it did (`MergeMainReport`).
   * - `mode`:  `start` (default) merges;  `continue` finishes a merge it stopped on other conflicts, here or kept open
   *   in a temporary worktree (`continueAside()`);  `abort` drops either (`abort()`)
   * - uncommitted files the merge doesn't change are left alone (`clearTheWay()`, epic `epic-engine` I406):
   *   - a fast-forward goes on around them
   *   - a real merge runs in a temporary worktree (`mergeAside()`), and the branch moves to it
   * - throws `EpicCommandError` for a merge that can't start or go on, saying what to do;  `start` while a merge is
   *   kept open (`openMerge()`) refuses, naming it
   */
  run(mode: MergeMode = "start"): MergeMainReport {
    const { root } = this
    const branch = Git.out(["branch", "--show-current"], root) ?? ""
    if (!branch) throw new EpicCommandError("merge-main:  not on a branch;  check out the worktree's branch first")
    // the branch merged in:  the repo's base branch (`.epic/config.json5`)
    const upstream = EpicConfig.of(root).baseBranch
    const report: MergeMainReport = {
      branch,
      result: "merged",
      conflicts: [],
      untracked: [],
      regenerated: [],
      review: [],
      unstaged: []
    }

    const merging = Git.run(["rev-parse", "-q", "--verify", "MERGE_HEAD"], root).ok
    // a merge kept open in a temporary worktree (epic `spell-main` J11)
    const open = MainMerge.openMerge(root)
    if (mode === "abort") return this.abort(report, open, merging)
    // ours, before the merge:  to see whether it changed a lockfile
    const before = Git.out(["rev-parse", "HEAD"], root) ?? ""
    if (mode === "continue") {
      if (!merging && open) return this.continueAside(open, report, before)
      if (!merging) throw new EpicCommandError("merge-main --continue:  no merge in progress")
    } else {
      if (open)
        throw new EpicCommandError(
          `merge-main:  a merge of ${open.upstream} into ${open.branch} is already open in ${open.folder}, ` +
            `started by ${open.by} at ${open.startedAt}:  settle it there, then \`epic worktree merge-main --continue\`, ` +
            "or drop it with `epic worktree merge-main --abort`;  nothing merged"
        )
      if (merging)
        throw new EpicCommandError("merge-main:  a merge is in progress;  `--continue` it, or `git merge --abort`")
      // nothing lands on a base branch that takes only pull requests:  it's only as new as what was pulled
      const config = EpicConfig.of(root)
      if (config.baseBranchProtected) report.baseCatchUp = BaseBranch.catchUp(config.main, upstream).line || undefined
      if (Git.run(["merge-base", "--is-ancestor", upstream, "HEAD"], root).ok)
        return { ...report, result: "up-to-date" }
      // what the merge changes:  every file `main` changed since the branch last took it
      const changing = new Set(Git.lines(["diff", "--name-only", "--no-renames", `HEAD...${upstream}`], root))
      Object.assign(report, this.clearTheWay(changing))
      if (Git.run(["merge-base", "--is-ancestor", "HEAD", upstream], root).ok) {
        MainMerge.fastForward(root, upstream, { verb: "merge-main" })
        return { ...report, result: "fast-forward", ...this.reinstall(before) }
      }
      if (this.leftAlone.size) return this.mergeAside(upstream, report, before)
      startMerge(root, upstream, branch)
    }

    const { unmerged, plan } = this.settle(root, report)
    if (report.conflicts.length) return { ...report, result: "conflicts" }
    const stopped =
      "the merge is still in progress:  fix it, then `epic worktree merge-main --continue`, or `git merge --abort`"
    this.regenerate({ where: root, plan, unmerged, report, stopped })

    ////////
    // Commit, then say what a person should look at
    const left = Git.lines(["diff", "--name-only", "--diff-filter=U"], root)
    if (left.length) throw new EpicCommandError(`merge-main:  still unmerged:  ${left.join(", ")}`, EXIT.ERRORS)
    report.review = reviewSnapshots(
      root,
      report.regenerated.flatMap((step) => step.files)
    )
    report.unstaged = changedFiles(root)
    mustGit(root, ["commit", "--no-edit"])
    this.mergeCommit = Git.out(["rev-parse", "HEAD"], root) ?? ""
    return { ...report, ...this.reinstall(before) }
  }

  /**
   * Fast-forward `root`'s branch to `target`:  merge-main's, and `epic merge`'s on the main checkout.
   * - `verb`:  the command, starting its error;  `name`:  what `target` is, in words (default `target` itself)
   * - git gets minutes (`LONG`):  under load a fast-forward of thousands of files took longer than 15s, and was
   *   killed half done (epic `epic-engine` I516)
   * - throws `EpicCommandError` when git fails or is stopped, saying why;  the branch didn't move
   *   - stopped part way:  the files git had already rewritten are put back first (`putBack()`), those it couldn't
   *     named, with how to put them back;  a refusal changed nothing
   * - stopped once the branch had moved:  done, as git only moves it last
   */
  static fastForward(root: string, target: string, { verb, name = target }: { verb: string; name?: string }): void {
    const run = Git.run(["merge", "--ff-only", "-q", target], root, LONG)
    const head = Git.out(["rev-parse", "HEAD"], root)
    if (run.ok || (head && head === Git.out(["rev-parse", "--verify", "-q", `${target}^{commit}`], root))) return
    // git refusing checks first and changes nothing;  only a run stopped part way has files to put back
    const files = run.stopped
      ? Git.run(["diff", "--name-only", "--no-renames", "-z", "HEAD", target], root, { trim: false }).out
      : ""
    const { putBack, left } = MainMerge.putBack(root, target, files.split("\0").filter(Boolean))
    const why = run.err || run.out || `exit ${run.code}`
    const lines = [`${verb}:  \`git merge --ff-only\` to ${name} didn't finish:  ${why}`, "The branch didn't move."]
    if (putBack.length) lines.push(`The ${putBack.length} file(s) git had already changed were put back as they were.`)
    if (left.length)
      lines.push(
        `These ${left.length} file(s) match neither the branch nor ${name}, so they were left as they are:  ` +
          "look at each, then `git checkout HEAD -- <file>` puts it back (delete one the branch doesn't have):",
        ...left.map((file) => `  ${file}`)
      )
    else lines.push("Nothing merged:  run it again.")
    throw new EpicCommandError(lines.join("\n"), EXIT.ERRORS)
  }

  /**
   * After a fast-forward to `target` that didn't finish:  each of `files` git had already rewritten, put back as the
   * branch has it, so the worktree is as it was;  `{ putBack, left }`.
   * - ONLY a file exactly as `target` has it (or gone, where `target` deletes it):  git's own work, so nothing is lost
   * - `left`:  one that matches neither side (half written, or someone's edit):  never touched
   * - a file `target` adds is deleted;  the index entries of what it put back are reset to `HEAD` too
   * - NEVER throws
   */
  static putBack(root: string, target: string, files: string[]): { putBack: string[]; left: string[] } {
    if (!files.length) return { putBack: [], left: [] }
    const [ours, theirs] = [blobsAt(root, "HEAD"), blobsAt(root, target)]
    const present = files.filter((file) => existsSync(join(root, file)))
    const hashes = present.length
      ? Git.lines(["hash-object", "--stdin-paths"], root, { input: `${present.join("\n")}\n` })
      : []
    const onDisk = new Map(present.map((file, i) => [file, hashes[i]]))
    const restore: string[] = []
    const remove: string[] = []
    const left: string[] = []
    for (const file of files) {
      const [now, was, then] = [onDisk.get(file), ours.get(file), theirs.get(file)]
      if (now === was) continue
      if (now === then) (was ? restore : remove).push(file)
      else left.push(file)
    }
    const pathspecs = (paths: string[]) => ({ input: paths.join("\0"), ...LONG })
    const literal = ["--literal-pathspecs"]
    const fromInput = ["--pathspec-from-file=-", "--pathspec-file-nul"]
    const checkedOut =
      restore.length > 0 && Git.run([...literal, "checkout", "HEAD", ...fromInput], root, pathspecs(restore)).ok
    const removed = remove.filter((file) => rmFile(root, file))
    const putBack = [...(checkedOut ? restore : []), ...removed]
    if (putBack.length) Git.run([...literal, "reset", "-q", "HEAD", ...fromInput], root, pathspecs(putBack))
    const notPutBack = [...restore, ...remove].filter((file) => !putBack.includes(file))
    return { putBack, left: [...left, ...notPutBack] }
  }

  /**
   * `run()`'s merge when the worktree has uncommitted files the merge doesn't change (`leftAlone`, epic `epic-engine`
   * I406):  merged in a TEMPORARY worktree, then the branch fast-forwarded to it here.
   * - Why:  several agents share one worktree;  a merge in place would rewrite files under them while they work, and
   *   a commit one made mid-merge would end it
   * - the fast-forward touches only the files the merge changed, none of them uncommitted (`clearTheWay()`)
   * - a generated file both sides changed is this branch's copy in the merge commit, then rebuilt HERE from the merged
   *   source, where the packages are installed, and committed on its own (`REGENERATED_MESSAGE`)
   *   - its rebuild reads the worktree as it is, others' uncommitted changes too;  an uncommitted file is never staged
   * - a conflict:  the temporary worktree is KEPT OPEN, in the epic home (`openPlace()`), and stamped (`OpenMerge`):
   *   `conflicts`, `keptOpen` naming it;  settled there, `--continue` lands it (`continueAside()`), `--abort` drops it
   *   (epic `spell-main` J11:  never settled here, over the others' unsaved files)
   * - otherwise the temporary worktree is always removed, a half-made one too (its `worktree add` failed or was stopped)
   */
  private mergeAside(upstream: string, report: MergeMainReport, before: string): MergeMainReport {
    const { root } = this
    const { folder: temp, stamp } = MainMerge.openPlace(root, report.branch)
    // a folder left behind with no stamp is no merge of anyone's:  cleared
    MainMerge.dropOpen(root, temp, stamp)
    mkdirSync(dirname(temp), { recursive: true })
    let plan: GeneratorStep[] = []
    let keep = false
    try {
      mustGit(root, ["worktree", "add", "-q", "--detach", temp, "HEAD"])
      startMerge(temp, upstream, report.branch)
      const settled = this.settle(temp, report)
      plan = settled.plan
      if (report.conflicts.length) {
        const open: OpenMerge = {
          root,
          branch: report.branch,
          head: before,
          upstream,
          theirs: Git.out(["rev-parse", "MERGE_HEAD"], temp) ?? "",
          folder: realpathSync(temp),
          conflicts: report.conflicts,
          untracked: report.untracked,
          by: this.by,
          startedAt: new Date().toISOString()
        }
        writeFileSync(stamp, `${JSON.stringify(open, null, 2)}\n`)
        keep = true
        return { ...report, result: "conflicts", aside: true, keptOpen: open.folder }
      }
      this.landAside(temp, settled.unmerged, report)
    } finally {
      if (!keep) MainMerge.dropOpen(root, temp, stamp)
    }
    return this.afterAside(plan, report, before)
  }

  /**
   * `--continue` of a merge kept open in a temporary worktree (`mergeAside()`, epic `spell-main` J11):  the same
   * steps as `run()`'s own `--continue`, there, then the branch moved to it and the temporary worktree removed.
   * - refuses, keeping it open, when the branch moved since it started (`OpenMerge.head`), or it's gone or no longer
   *   mid-merge:  `--abort` it, then merge again
   * - still in conflict:  `conflicts` again, `keptOpen` naming it;  conflict markers left in a file it stopped on
   *   (`OpenMerge.conflicts`), added though they are:  refused, naming them
   * - `clearTheWay()` again:  someone may have started on a file the merge changes since
   */
  private continueAside(open: OpenMerge, report: MergeMainReport, before: string): MergeMainReport {
    const { root } = this
    const { stamp } = MainMerge.openPlace(root, report.branch)
    const temp = open.folder
    const again = "`epic worktree merge-main --abort`, then merge-main again"
    if (before !== open.head)
      throw new EpicCommandError(
        `merge-main --continue:  ${open.branch} has moved since the merge in ${temp} was started ` +
          `(${open.head.slice(0, 9)} then, ${before.slice(0, 9)} now), so it can't go on:  ${again}`
      )
    if (!existsSync(join(temp, ".git")) || !Git.run(["rev-parse", "-q", "--verify", "MERGE_HEAD"], temp).ok)
      throw new EpicCommandError(
        `merge-main --continue:  the temporary worktree ${temp} is gone, or no longer mid-merge:  ${again}`
      )
    const changing = new Set(Git.lines(["diff", "--name-only", "--no-renames", "HEAD...MERGE_HEAD"], temp))
    Object.assign(report, this.clearTheWay(changing))
    const settled = this.settle(temp, report)
    // what the first pass took out of the index stays out:  the copy to here needs it (`landAside()`)
    report.untracked = [...new Set([...open.untracked, ...report.untracked])].sort()
    if (report.conflicts.length) return { ...report, result: "conflicts", aside: true, keptOpen: temp }
    const marked = open.conflicts.filter((file) => CONFLICT_MARKER.test(Git.run(["show", `:${file}`], temp).out))
    if (marked.length)
      throw new EpicCommandError(
        `merge-main --continue:  conflict markers are left in ${marked.join(", ")} (in ${temp}):  settle them, ` +
          "`git add` them, then --continue again;  nothing merged"
      )
    try {
      this.landAside(temp, settled.unmerged, report, { undo: `Merge ${open.upstream} into ${open.branch}\n` })
    } finally {
      // removed once the branch is on it;  else kept, settled, to --continue again
      if (this.mergeCommit && Git.out(["rev-parse", "HEAD"], root) === this.mergeCommit)
        MainMerge.dropOpen(root, temp, stamp)
    }
    return this.afterAside(settled.plan, report, before)
  }

  /**
   * `--abort`:  a merge kept open in a temporary worktree dropped (`dropOpen()`), or one stopped here undone
   * (`git merge --abort`);  `aborted`.  The branch is as it was.  Throws `EpicCommandError` with neither.
   */
  private abort(report: MergeMainReport, open: OpenMerge | undefined, merging: boolean): MergeMainReport {
    const { root } = this
    if (open) {
      MainMerge.dropOpen(root, open.folder, MainMerge.openPlace(root, report.branch).stamp)
      return { ...report, result: "aborted", keptOpen: open.folder }
    }
    if (!merging) throw new EpicCommandError("merge-main --abort:  no merge in progress")
    mustGit(root, ["merge", "--abort"])
    return { ...report, result: "aborted" }
  }

  /**
   * The merge in temporary worktree `temp`, settled:  committed there, and the branch fast-forwarded to it here.
   * - `unmerged`:  generated files still in conflict, this branch's copy committed (`afterAside()` rebuilds them)
   * - what the merge untracked stays on disk here, as a merge in place keeps it
   * - `undo`:  the merge's message;  given (`--continue`), a fast-forward that fails puts the merge back as it was,
   *   settled and mid-merge, so `--continue` can run again
   */
  private landAside(temp: string, unmerged: string[], report: MergeMainReport, { undo }: { undo?: string } = {}) {
    const { root } = this
    if (unmerged.length) {
      mustGit(temp, ["checkout", "--ours", "--", ...unmerged])
      mustGit(temp, ["add", "--", ...unmerged])
    }
    const theirs = Git.out(["rev-parse", "MERGE_HEAD"], temp) ?? ""
    mustGit(temp, ["commit", "-q", "--no-edit"])
    this.mergeCommit = Git.out(["rev-parse", "HEAD"], temp) ?? ""
    try {
      MainMerge.fastForward(root, this.mergeCommit, {
        verb: "merge-main",
        name: "the merge made in a temporary worktree"
      })
    } catch (error) {
      if (undo) {
        Git.run(["reset", "-q", "--soft", "HEAD^"], temp)
        Git.run(["update-ref", "MERGE_HEAD", theirs], temp)
        writeFileSync(Git.out(["rev-parse", "--path-format=absolute", "--git-path", "MERGE_MSG"], temp) ?? "", undo)
      }
      throw error
    }
    for (const file of report.untracked)
      if (!existsSync(join(root, file)) && existsSync(join(temp, file))) {
        mkdirSync(dirname(join(root, file)), { recursive: true })
        cpSync(join(temp, file), join(root, file))
      }
  }

  /** After `landAside()`:  what both sides changed rebuilt here, committed by path, so nobody's uncommitted file goes in. */
  private afterAside(plan: GeneratorStep[], report: MergeMainReport, before: string): MergeMainReport {
    const { root, leftAlone } = this
    const merged = this.mergeCommit
    const stopped = `the merge is committed with this branch's copy of what it rebuilds:  fix it, run it, and commit its output`
    const staged = this.regenerate({ where: root, plan, unmerged: [], report, stopped })
    report.review = reviewSnapshots(root, staged, `${merged}^1`, `${merged}^2`)
    if (staged.length) mustGit(root, ["commit", "-q", "-m", REGENERATED_MESSAGE, "--", ...staged])
    report.unstaged = changedFiles(root).filter((file) => !leftAlone.has(file))
    return { ...report, result: "merged", aside: true, ...this.reinstall(before) }
  }

  /**
   * Where checkout `root`'s merge of branch `branch` is kept open (`mergeAside()`):  the temporary worktree `folder`
   * and its `stamp` (`OpenMerge`), `merge-main/<repo>--<branch>` in the epic home.
   * - outside every checkout:  never an uncommitted file in one, nor read by its tools;  one per repo and branch, as
   *   git checks a branch out once
   */
  static openPlace(root: string, branch: string): { folder: string; stamp: string } {
    const name = `${basename(Git.mainRoot(root))}--${branch.replace(/[^\w.-]+/g, "-")}`
    const home = EpicHome.subfolder(OPEN_FOLDER)
    return { folder: join(home, name), stamp: join(home, `${name}.json`) }
  }

  /**
   * The merge kept open for checkout `root`'s branch (`mergeAside()`, epic `spell-main` J11);  `undefined`:  none.
   * - NEVER throws:  not on a branch, or a stamp that won't read, is none
   */
  static openMerge(root: string): OpenMerge | undefined {
    const branch = Git.out(["branch", "--show-current"], root) ?? ""
    if (!branch) return undefined
    return readOpen(MainMerge.openPlace(root, branch).stamp)
  }

  /**
   * The checkout whose merge is kept open in temporary worktree `folder`:  so `--continue` and `--abort` run there work
   * too;  `undefined`:  `folder` is none.  NEVER throws.
   */
  static ownerOf(folder: string): string | undefined {
    const home = EpicHome.subfolder(OPEN_FOLDER)
    if (!existsSync(home)) return undefined
    let real: string
    try {
      real = realpathSync(folder)
    } catch {
      return undefined
    }
    for (const name of readdirSync(home).filter((each) => each.endsWith(".json"))) {
      const open = readOpen(join(home, name))
      if (open && (real === open.folder || real.startsWith(`${open.folder}/`))) return open.root
    }
    return undefined
  }

  /** Remove temporary worktree `folder` of checkout `root`, and its `stamp`.  NEVER throws. */
  private static dropOpen(root: string, folder: string, stamp: string): void {
    if (existsSync(folder)) Git.run(["worktree", "remove", "--force", folder], root, LONG)
    rmSync(folder, { recursive: true, force: true })
    rmSync(stamp, { force: true })
    Git.run(["worktree", "prune"], root)
  }

  /**
   * A merge started in `where`:  what's left to settle.
   * - Generated output one side no longer commits (the page server's bundles, since 2026-10-07):
   *   a file `main` changed or in conflict, that the merged `.gitignore` ignores and ONE side's tree lacks,
   *   leaves the index, kept on disk (`report.untracked`).
   *   (A file both sides track, though ignored, stays.)
   *   ONLY `.gitignore`s, never this machine's `.git/info/exclude`:  a file listed there was untracked by every merge
   *   (the kit's `.ignore`, epic `epic-engine` P17, dropped from `main` twice);  `changedFiles()` reads both, as it
   *   only asks what's left uncommitted
   * - What to regenerate (`plan`):  every generated file conflicted or changed on both sides;
   *   anything else conflicted is in `report.conflicts`, and stops it
   * - `unmerged`:  the files in conflict, less the untracked ones
   */
  private settle(where: string, report: MergeMainReport): { unmerged: string[]; plan: GeneratorStep[] } {
    const { generators, snapshotUpdate } = this
    const base = Git.out(["merge-base", "HEAD", "MERGE_HEAD"], where) ?? ""
    const conflicted = Git.lines(["diff", "--name-only", "--diff-filter=U"], where)
    const theirs = Git.lines(["diff", "--name-only", base, "MERGE_HEAD"], where)
    const ignored = new Set(
      Git.lines(["ls-files", "--cached", "--ignored", "--exclude-per-directory=.gitignore"], where)
    )
    const dropped = [...new Set([...conflicted, ...theirs])].filter((file) => ignored.has(file))
    const [inOurs, inTheirs] = [inTree(where, "HEAD", dropped), inTree(where, "MERGE_HEAD", dropped)]
    report.untracked = dropped.filter((file) => !(inOurs.has(file) && inTheirs.has(file))).sort()
    if (report.untracked.length) mustGit(where, ["rm", "-q", "--cached", "--", ...report.untracked])
    const unmerged = conflicted.filter((file) => !report.untracked.includes(file))

    const ours = new Set(Git.lines(["diff", "--name-only", base, "HEAD"], where))
    const touched = [...new Set([...unmerged, ...theirs.filter((file) => !report.untracked.includes(file))])]
    const candidates = touched.filter((file) => unmerged.includes(file) || ours.has(file))
    const plan = MainMerge.generatorsFor(candidates, generators, snapshotUpdate, where)
    const planned = new Set(plan.flatMap((step) => step.files))
    report.conflicts = unmerged.filter((file) => !planned.has(file))
    return { unmerged, plan }
  }

  /**
   * Run `plan`'s generators in `where`, in table order, staging what each one wrote (`report.regenerated`);
   * the files staged, sorted.
   * - `unmerged`:  files still in conflict there, put back to ours first for a tool that reads its old output
   *   (the package managers read, and resolve, the markers themselves)
   * - never stages a file left uncommitted before the merge (`leftAlone`):  someone else's work
   * - throws `EpicCommandError` when one fails, `stopped` saying what state that leaves
   */
  private regenerate({ where, plan, unmerged, report, stopped }: RegenerateProps): string[] {
    for (const { generator, files } of plan) {
      for (const file of files) {
        if (unmerged.includes(file) && !READS_CONFLICT_MARKERS.has(file))
          Git.run(["checkout", "--ours", "--", file], where, LONG)
      }
      const run = spawnSync(generator.run[0]!, generator.run.slice(1), {
        cwd: join(where, generator.cwd),
        stdio: ["ignore", 2, 2]
      })
      if (run.status !== 0)
        throw new EpicCommandError(
          `merge-main:  \`${generator.run.join(" ")}\` (in ${generator.cwd}) failed;  ${stopped}`,
          EXIT.ERRORS
        )
      const written = changedFiles(where).filter(
        (file) => matchesAny(file, generator.outputs) && !this.leftAlone.has(file)
      )
      const staged = [...new Set([...files.filter((file) => unmerged.includes(file)), ...written])].sort()
      if (staged.length) mustGit(where, ["add", "-A", "--", ...staged])
      report.regenerated.push({ name: generator.name, files: staged })
    }
    return [...new Set(report.regenerated.flatMap((step) => step.files))].sort()
  }

  /** Install the merged packages when the merge changed them (`installAfter()`);  `before`:  `HEAD` before it. */
  private reinstall(before: string): Pick<MergeMainReport, "installed"> {
    const installed = MainMerge.installAfter(this.root, before, this.install)
    return installed ? { installed } : {}
  }

  /**
   * Install the packages in checkout `root` when its branch moved from `before` to `HEAD` changed them:
   * a root lockfile, or any `package.json` (`PACKAGE_FILES`).
   * - `install`:  the command, as words;  default the checkout's `installCommand` (`.epic/config.json5`)
   * - `run`:  runs it, at `root`, saying whether it worked;  tests pass their own
   * - Why, in a worktree (epic `epic-engine` I77):  a merge brought in main's `yarn.lock` (Solid rc.17) while rc.13
   *   stayed installed;  the packs built here came out on the old Solid, and main's pack check went red
   * - Why, in the main checkout (`epic merge`, T89):  a merge brought `@codemirror/lang-css` onto `main`, never
   *   installed there, and main's editor failed to resolve it
   * - `undefined` when nothing changed them, or there's no install command;  else what ran (`PackagesInstalled`)
   * - NEVER throws:  the merge is committed;  a failed install is reported (`ok: false`), to run by hand
   * - static:  any checkout, `epic merge`'s main one too
   */
  static installAfter(
    root: string,
    before: string,
    install = EpicConfig.of(root).installCommand.split(/\s+/).filter(Boolean),
    run: InstallRunner = runInstall
  ): PackagesInstalled | undefined {
    const changed = before ? Git.lines(["diff", "--name-only", before, "HEAD", "--", ...PACKAGE_FILES], root) : []
    if (!changed.length || !install.length) return undefined
    let ok = false
    try {
      ok = run(install, root)
    } catch {
      // a runner that couldn't start it:  failed, as one that exits non-zero
    }
    return { command: install.join(" "), root, changed, ok }
  }

  /**
   * What `installAfter()` did, in one line:  `epic worktree merge-main`'s and `epic merge`'s.
   * - worked:  `installed the packages:  \`yarn install\` (yarn.lock changed)`
   * - failed:  `` `yarn install` FAILED (yarn.lock changed):  `` then `fix`, what to do by hand
   * - static:  pure
   */
  static installedLine({ command, changed, ok }: PackagesInstalled, fix = "run it yourself"): string {
    const why = `${changed.join(", ")} changed`
    return ok ? `installed the packages:  \`${command}\` (${why})` : `\`${command}\` FAILED (${why}):  ${fix}`
  }

  /**
   * `epic worktree merge-main`, from checkout `root`:  a report per repo.
   * - a single repo:  `root`'s merge alone (`run()`), its errors thrown as before
   * - in an epic's worktree of a MULTI-REPO top (`EpicConfig.top`, epic `epic-engine` P10), from its top or any child
   *   repo's folder in it:  EVERY repo's, each its own base branch into its `<epic>` branch, the child repos lowest
   *   first (`repos`' order), the top last;  `repo` in each report
   *   - one that can't merge (uncommitted changes, a generator failing) has `error`, and the others go on:
   *     each says clearly whether it merged (repo-split's C5)
   *   - `continue`, `abort`:  only the repos with a merge in progress, here or kept open (`openMerge()`)
   * - `make`:  the merge of one checkout (tests pass their own generators)
   */
  static runAll(
    root: string,
    mode: MergeMode = "start",
    make: (root: string) => MainMerge = (root) => new MainMerge({ root })
  ): MergeMainReport[] {
    const top = EpicConfig.of(root).top
    const epic = top?.worktreeNameOf(root)
    if (!top || !epic) {
      const merge = make(root)
      const report = merge.run(mode)
      if (report.result === "conflicts" || report.result === "aborted") return [report]
      const renamed = report.result === "merged" ? merge.renameOldNames() : {}
      return [{ ...report, ...renamed, ...merge.carryOn() }]
    }
    // an old-layout child checkout found inside (`found`) isn't merged:  it crosses over instead (`carryOn()`)
    const checkouts = top
      .repoCheckouts(epic)
      .filter(({ worktree, found }) => !found && existsSync(join(worktree, ".git")))
    const merged: { merge: MainMerge; report: MergeMainReport }[] = []
    for (const { repo, worktree } of [...checkouts.slice(1), ...checkouts.slice(0, 1)]) {
      const inProgress = () =>
        Git.run(["rev-parse", "-q", "--verify", "MERGE_HEAD"], worktree).ok || MainMerge.openMerge(worktree)
      if (mode !== "start" && !inProgress()) continue
      const merge = make(worktree)
      try {
        merged.push({ merge, report: { ...merge.run(mode), repo } })
      } catch (error) {
        const branch = Git.out(["branch", "--show-current"], worktree) ?? ""
        merged.push({ merge, report: { ...emptyReport(branch), repo, error: (error as Error).message } })
      }
    }
    if (mode !== "start" && !merged.length) throw new EpicCommandError(`merge-main --${mode}:  no merge in progress`)
    // Renamed once EVERY repo is merged:  the kit's `spell` and Spell UI's old names are the merged ones then
    return merged.map(({ merge, report }) =>
      report.result === "merged" && !report.error ? { ...report, ...merge.renameOldNames() } : report
    )
  }

  /**
   * Rewrite the old Spell UI names the branch still writes (`<ui-docs-toc>` => `<ui-toc>`), after a merge:
   * `spell ui rename --write` over its files, from the kit's root, committed on their own (epic `epic-engine` I143).
   * - Why (Owen's pick on epic `epic-engine` Q27):  a branch cut before a rename keeps writing the old tag, which then
   *   draws an empty box where an example was
   * - its files:  the branch's diff against the base branch, ON THE MERGED TREE (`renameFiles()`):
   *   the files the branch added or changed, which `main`'s own rename sweep never saw;
   *   NOT the merge's diff (`main`'s changes), which `main` already swept
   * - committed as ONE commit of its own (`RENAME_MESSAGE`):  a tool's rewrite, reviewable apart from the merge;
   *   only the files it rewrote, so nothing generated goes in
   * - call after `run()` returned `merged`:  HEAD is the merge commit
   * - `{}` when there's no kit (`kitRoot`), nothing to read, or nothing renamed
   * - NEVER throws:  the merge is committed;  a kit with no `ui rename` (older), or a failure, is one line
   *   (`renameSkipped`)
   * - off in Bells & Whistles (`bells.renameOldNames`, epic `epic-engine` P86):  that line says so
   */
  renameOldNames(): Pick<MergeMainReport, "renamed" | "renameSkipped"> {
    const { root, rename, kitRoot } = this
    if (!rename.length || !kitRoot) return {}
    if (!Bells.isOn("renameOldNames", { cwd: root })) return { renameSkipped: Bells.offLine("renameOldNames") }
    const command = rename.slice(0, 4).join(" ")
    try {
      const files = this.renameFiles()
      if (!files.length) return {}
      const run = spawnSync(rename[0]!, [...rename.slice(1), ...files.map((file) => join(root, file))], {
        cwd: kitRoot,
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024
      })
      if (run.status !== 0) {
        const why = lastLine(`${run.stderr ?? ""}\n${run.stdout ?? ""}`) || run.error?.message || `exit ${run.status}`
        return { renameSkipped: `\`${command}\` failed, nothing renamed:  ${why}` }
      }
      // What it left for a person (a value it can't see):  passed on
      if (run.stderr) process.stderr.write(run.stderr)
      const listed = new Set(files)
      const renamed = renamedFiles(run.stdout)
        .map((each) => ({ ...each, path: relative(root, resolve(kitRoot, each.file)) }))
        .filter(({ path }) => listed.has(path))
      if (!renamed.length) return {}
      const paths = renamed.map(({ path }) => path)
      const commit = Git.run(["commit", "-q", "-m", RENAME_MESSAGE, "--", ...paths], root)
      if (!commit.ok) return { renameSkipped: `renamed, NOT committed (\`git commit\`:  ${lastLine(commit.err)})` }
      return { renamed: renamed.map(({ file, renames }) => ({ file, renames })) }
    } catch (error) {
      return { renameSkipped: `\`${command}\` failed, nothing renamed:  ${(error as Error).message}` }
    }
  }

  /**
   * Cross an OLD-LAYOUT worktree over, once `main` is merged in (epic-engine's P49, Q40 changed):  run the carry-on
   * command (`oldLayout.carryOn`, `spell rename branches`) from `root`, when a child-repo checkout found inside it
   * still holds work of its own (`EpicConfig.leftBehind()`, a peer's left out:  its own repo merges that).
   * - why after the merge:  the command merges each child branch, rewritten as repo-split's P20 history was, into the
   *   folder `main` brought (`ui/` ...);  it refuses before `main` is in
   * - `{}` with nothing to cross, or no command;  its output goes to stderr, as it runs
   * - NEVER throws:  the merge stands;  `carriedOn.ok` says whether it worked (a conflict it left says what to do)
   */
  carryOn(): Pick<MergeMainReport, "carriedOn"> {
    const { root, carryOnCommand } = this
    if (!carryOnCommand.length) return {}
    let repos: string[]
    try {
      repos = EpicConfig.of(root)
        .leftBehind(root)
        .filter((checkout) => !checkout.peer)
        .map(({ repo }) => repo)
    } catch {
      return {}
    }
    if (!repos.length) return {}
    const command = carryOnCommand.join(" ")
    const run = spawnSync(carryOnCommand[0]!, carryOnCommand.slice(1), { cwd: root, stdio: ["ignore", 2, 2] })
    return { carriedOn: { command, repos, ok: run.status === 0 } }
  }

  /**
   * The files the rename step reads:  what the merged branch differs from the base branch in (`<merge>^2..HEAD`).
   * - left out:  deleted files, generated ones (the generators' outputs, snapshots), anything reached through a
   *   link out of the checkout (the epic folder is NEVER touched), and what was uncommitted before (`leftAlone`):
   *   another agent's work in progress
   */
  private renameFiles(): string[] {
    const { root, generators } = this
    const realRoot = realpathSync(root)
    const generated = generators.flatMap((generator) => generator.outputs)
    const merge = this.mergeCommit || "HEAD"
    return Git.lines(["diff", "--name-only", "--diff-filter=d", `${merge}^2`, "HEAD"], root).filter((file) => {
      if (isSnapshot(file) || matchesAny(file, generated) || this.leftAlone.has(file)) return false
      const path = join(root, file)
      return existsSync(path) && Boolean(pathInside(realRoot, realpathSync(path)))
    })
  }

  /**
   * The kit's root for checkout `root`:  the nearest folder at or above it holding `bin/spell.mjs`;
   * `undefined` outside a Spell kit (a repo using the epic tooling alone), so no rename step
   */
  static kitRootOf(root: string): string | undefined {
    return findUp(root, KIT_PROGRAM)
  }

  /** where a checkout lists its generated files:  `<root>/.epic/generators.json5` (epic `epic-eject` T4) */
  static readonly GENERATORS_FILE = ".epic/generators.json5"

  /**
   * The generated outputs checkout `root` lists, IN ORDER (a later one may read an earlier one's output):
   * its `.epic/generators.json5`, `{ "generators": [{ name, outputs, cwd, run }, ...] }`.
   * - the checkout's OWN file, not the main checkout's:
   *   a branch that adds a generated file lists it, and its own merge knows it
   * - no file:  none, so only snapshots are regenerated
   * - Why a file:  the epic code is every repo's, and the generators are one repo's own
   *   (spell-app's bundles, its packs ...);  `spell pack create` adds a pack's line
   * - throws `SyntaxError` on a file that won't read, `TypeError` on an entry of the wrong shape:  each names the file
   */
  static generatorsOf(root: string): Generator[] {
    const file = join(root, MainMerge.GENERATORS_FILE)
    if (!existsSync(file)) return []
    const data = EpicConfig.parse(readFileSync(file, "utf8"), file) as { generators?: unknown }
    const list = data?.generators
    if (!Array.isArray(list)) throw new TypeError(`MainMerge:  ${file} must hold { "generators": [...] }`)
    return list.map((entry, index) => {
      const { name, outputs, cwd, run } = (entry ?? {}) as Record<string, unknown>
      const strings = (value: unknown) =>
        Array.isArray(value) && value.length > 0 && value.every((v) => typeof v === "string")
      if (typeof name !== "string" || typeof cwd !== "string" || !strings(outputs) || !strings(run))
        throw new TypeError(
          `MainMerge:  ${file}'s generator ${index + 1} must be { "name": "...", "outputs": [...], "cwd": "...", "run": [...] }`
        )
      return { name, outputs: outputs as string[], cwd, run: run as string[] }
    })
  }

  /**
   * The generators `files` need, in run order, each with the files it covers:
   * a root lockfile's own tool (`LOCKFILE_REGENERATORS`), `generators`' (a checkout's list, `generatorsOf()`), then one
   * snapshot update per package.
   * - a file no generator covers isn't in any step
   * - a lockfile `generators` covers is theirs
   * - `snapshotUpdate` `null`:  no snapshot steps
   * - `root`:  the checkout, where each snapshot's package folder is looked for (`packageFolder()`);  left out,
   *   `packages/<name>`
   * - static:  pure, but for looking in `root`
   */
  static generatorsFor(
    files: string[],
    generators: Generator[],
    snapshotUpdate: SnapshotUpdate | null = SNAPSHOT_UPDATE,
    root?: string
  ): { generator: Generator; files: string[] }[] {
    const steps = generators
      .map((generator) => ({ generator, files: files.filter((file) => matchesAny(file, generator.outputs)) }))
      .filter((step) => step.files.length)
    const listed = new Set(steps.flatMap((step) => step.files))
    const lockfiles = files
      .filter((file) => LOCKFILE_REGENERATORS[file] && !listed.has(file))
      .map((file) => ({
        generator: { name: file, outputs: [file], cwd: ".", run: LOCKFILE_REGENERATORS[file]! },
        files: [file]
      }))
    if (!snapshotUpdate) return [...lockfiles, ...steps]
    // By package, run in its folder (a snapshot under `tests/<name>/` is package `<name>`'s):  one run each
    const snapshots = new Map<string, string[]>()
    for (const snap of files.filter(isSnapshot)) {
      const cwd = MainMerge.packageFolder(snap.split("/")[1]!, root)
      snapshots.set(cwd, [...(snapshots.get(cwd) ?? []), snap])
    }
    for (const [cwd, snaps] of snapshots) {
      // each test's path from the package:  `src/x.test.ts`, `../../tests/<name>/src/x.test.ts`, `../tests/<name>/...`
      const tests = snaps.map((snap) => relative(cwd, join(dirname(dirname(snap)), basename(snap, ".snap"))))
      const name = `${cwd === "." ? "root" : basename(cwd)} snapshots`
      const generator = { name, outputs: snaps, cwd, run: snapshotUpdate(tests) }
      steps.push({ generator, files: snaps })
    }
    return [...lockfiles, ...steps]
  }

  /**
   * The command that updates Vitest snapshots in checkout `root`, from the test runner its `package.json` names:
   * - `vite-plus`:  `<runner> vp test run <tests> --update`, Spell's
   * - `vitest`:  `<runner> vitest run <tests> --update`
   * - neither (or no `package.json`):  `null`, so `merge-main` never runs a command the repo hasn't got
   * - `<runner>`:  how the repo's lock file runs an installed program (`PACKAGE_RUNNERS`):  `yarn`, `pnpm exec` ...,
   *   else `npx`
   */
  static snapshotUpdateOf(root: string): SnapshotUpdate | null {
    const packages = dependenciesOf(root)
    const runner = PACKAGE_RUNNERS.find(([file]) => existsSync(join(root, file)))?.[1] ?? ["npx"]
    if (packages.has("vite-plus")) return (tests) => [...runner, "vp", "test", "run", ...tests, "--update"]
    if (packages.has("vitest")) return (tests) => [...runner, "vitest", "run", ...tests, "--update"]
    return null
  }

  /**
   * Package `name`'s folder in checkout `root`, from its root:  where its snapshots are updated (its own
   * `vitest.config.ts`).
   * - `packages/<name>`:  a repo laid out as spell-app was, one workspace per folder of `packages/` (and left out
   *   `root`)
   * - `<name>`:  a repo that's ONE package, its parts folders at its root (epic `repo-split` P9 and P11:  the kit's
   *   `util/`, spell-parser's `markdown/`, spell-app's `lsp/`), when there's no `packages/<name>` but a `<name>`
   * - `.`, the repo's root, when neither is there
   */
  static packageFolder(name: string, root?: string): string {
    const old = `packages/${name}`
    if (!root || existsSync(join(root, old))) return old
    return existsSync(join(root, name)) ? name : "."
  }

  /**
   * A Vitest `.snap` file's entries:  `exports[`<key>`] = <value>;`, by key.
   * - each entry starts a line with `exports[`;  a value's own lines never do (Vitest escapes its backticks)
   * - static:  pure
   */
  static snapshotEntries(text: string): Map<string, string> {
    const entries = new Map<string, string>()
    for (const chunk of text.split(/^(?=exports\[`)/m).slice(1)) {
      const match = /^exports\[`((?:\\.|[^`\\])*)`\] = ([\s\S]*?);?\s*$/.exec(chunk)
      if (match) entries.set(match[1], match[2])
    }
    return entries
  }
}

/** A command that updates the snapshots of `tests` (paths from their package), as words. */
export type SnapshotUpdate = (tests: string[]) => string[]

/** A generator `generatorsFor()` picked, with the files it covers. */
type GeneratorStep = { generator: Generator; files: string[] }

/** What `MainMerge.regenerate()` takes:  see it. */
type RegenerateProps = {
  where: string
  plan: GeneratorStep[]
  unmerged: string[]
  report: MergeMainReport
  stopped: string
}

/** What `new MainMerge()` takes:  see its constructor. */
export type MainMergeProps = {
  root: string
  generators?: Generator[]
  snapshotUpdate?: SnapshotUpdate | null
  install?: string[]
  rename?: string[]
  kitRoot?: string
  carryOn?: string[]
  claimOf?: ClaimOf
  by?: string
}

/** What `MainMerge.run()` does:  merge, go on with a merge stopped on conflicts, or drop it. */
export type MergeMode = "start" | "continue" | "abort"

/**
 * A merge kept open in a temporary worktree, stopped on conflicts (`MainMerge.mergeAside()`, epic `spell-main` J11):
 * its stamp, beside it in the epic home (`MainMerge.openPlace()`).
 * - `root`, `branch`:  the checkout and branch it merges into;  `head`:  the branch's commit it started from, so a
 *   branch moved since is caught
 * - `upstream`:  the branch merged in;  `theirs`:  its commit
 * - `folder`:  the temporary worktree;  `conflicts`:  the files it stopped on;  `untracked`:  what it took out of the
 *   index (`MergeMainReport.untracked`)
 * - `by`:  who started it (the agent);  `startedAt`:  when, ISO
 */
export type OpenMerge = {
  root: string
  branch: string
  head: string
  upstream: string
  theirs: string
  folder: string
  conflicts: string[]
  untracked: string[]
  by: string
  startedAt: string
}

/** The epic home's folder of merges kept open (`MainMerge.openPlace()`). */
const OPEN_FOLDER = "merge-main"

/** A line git's conflict leaves:  `<<<<<<< ours`, `>>>>>>> theirs`. */
const CONFLICT_MARKER = /^(<{7}|>{7})( |$)/m

/** The stamp at `file` (`OpenMerge`);  `undefined`:  none, or one that won't read. */
function readOpen(file: string): OpenMerge | undefined {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as OpenMerge
  } catch {
    return undefined
  }
}

/**
 * `spell ui rename`'s report, its lines `<file>:  <rename>;  <rename> (x4)`, as each file and its renames,
 * every one with its count:  `<ui-docs-example> => <ui-example> (4)`.
 * - the total line (`rewrote 5 old names in 2 files`) has no `:  `, so it's left out
 */
function renamedFiles(out: string): { file: string; renames: string[] }[] {
  return out.split("\n").flatMap((line) => {
    const match = /^(.+?):  (.+)$/.exec(line.trimEnd())
    if (!match) return []
    const renames = match[2]!.split(";  ").map((rename) => {
      const counted = /^(.*) \(x(\d+)\)$/.exec(rename)
      return counted ? `${counted[1]} (${counted[2]})` : `${rename} (1)`
    })
    return [{ file: match[1]!, renames }]
  })
}

/** Every package `root`'s `package.json` depends on, dev too;  none without one, or one that won't read. */
function dependenciesOf(root: string): Set<string> {
  try {
    const { dependencies = {}, devDependencies = {} } = JSON.parse(
      readFileSync(join(root, "package.json"), "utf8")
    ) as {
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
    }
    return new Set([...Object.keys(dependencies), ...Object.keys(devDependencies)])
  } catch {
    return new Set()
  }
}

/** `MainMerge.installAfter()`'s runner:  `install` at `root`, its output to stderr;  whether it exited 0. */
function runInstall(install: string[], root: string): boolean {
  return spawnSync(install[0]!, install.slice(1), { cwd: root, stdio: ["ignore", 2, 2] }).status === 0
}

/** Delete `root`'s `file`;  whether it's gone.  NEVER throws. */
function rmFile(root: string, file: string): boolean {
  try {
    rmSync(join(root, file), { force: true })
    return true
  } catch {
    return false
  }
}

/** The last line of `text` with something on it. */
function lastLine(text: string): string {
  return (
    text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .at(-1) ?? ""
  )
}

/**
 * Each regenerated snapshot's entries whose value NEITHER side of the merge had, against what's staged.
 * - `ours`, `theirs`:  the two sides;  default `HEAD` and `MERGE_HEAD`, so call it before committing
 */
function reviewSnapshots(root: string, files: string[], ours = "HEAD", theirs = "MERGE_HEAD"): SnapshotReview[] {
  return files
    .filter(isSnapshot)
    .map((file) => {
      const [ourEntries, theirEntries, merged] = [`${ours}:${file}`, `${theirs}:${file}`, `:${file}`].map((rev) =>
        MainMerge.snapshotEntries(Git.run(["show", rev], root).out)
      )
      const keys = [...merged!].filter(
        ([key, value]) => ourEntries!.get(key) !== value && theirEntries!.get(key) !== value
      )
      return { file, keys: keys.map(([key]) => key) }
    })
    .filter((review) => review.keys.length)
}

/** A report of nothing done, for branch `branch`:  `runAll()`'s for a repo that failed. */
function emptyReport(branch: string): MergeMainReport {
  return { branch, result: "up-to-date", conflicts: [], untracked: [], regenerated: [], review: [], unstaged: [] }
}

/**
 * Tracked files changed, deleted or new (not ignored) in the working tree, against the index.
 * - ignored by git's STANDARD rules:  the `.gitignore`s, and this machine's own `.git/info/exclude`, where
 *   `epic init --local` lists the plans' links and `.epic/` (epic `epic-engine` P69):  else they'd read as uncommitted
 */
function changedFiles(root: string): string[] {
  const out = mustGit(root, ["ls-files", "-z", "--modified", "--others", "--exclude-standard"])
  return [...new Set(out.split("\0").filter(Boolean))]
}

/** Which of `files` commit `rev`'s tree has;  none asked:  none (`ls-tree` with no path lists every file). */
function inTree(root: string, rev: string, files: string[]): Set<string> {
  if (!files.length) return new Set()
  return new Set(Git.lines(["ls-tree", "-r", "--name-only", rev, "--", ...files], root))
}

/** `file` matches one of `globs`. */
function matchesAny(file: string, globs: string[]): boolean {
  return globs.some((glob) => matchesGlob(file, glob))
}

/**
 * `git merge` of `upstream` into `where`'s checkout, stopped before committing (`MainMerge.run()`).
 * - exits 1 on conflicts, which is fine:  MERGE_HEAD says it started
 * - throws `EpicCommandError` with git's message when it didn't start
 */
function startMerge(where: string, upstream: string, branch: string): void {
  const args = ["merge", "--no-commit", "--no-ff", "-m", `Merge ${upstream} into ${branch}`, upstream]
  const merge = Git.run(args, where, LONG)
  if (merge.stopped || !Git.run(["rev-parse", "-q", "--verify", "MERGE_HEAD"], where).ok)
    throw new EpicCommandError(
      `merge-main:  \`git merge ${upstream}\` failed:  ${merge.err || merge.out || `exit ${merge.code}`}`,
      EXIT.ERRORS
    )
}

/**
 * `git <args>`'s output;  throws a `EpicCommandError` with git's own message when it fails.
 * - its time limit is a long one's (`LONG`):  what it runs here rewrites files (`worktree add`, a commit's hooks ...)
 */
function mustGit(root: string, args: string[]): string {
  const run = Git.run(args, root, LONG)
  if (!run.ok)
    throw new EpicCommandError(
      `merge-main:  \`git ${args.join(" ")}\` failed:  ${run.err || run.out || `exit ${run.code}`}`,
      EXIT.ERRORS
    )
  return run.out
}

/** Every file's blob at `rev`, by path (`git ls-tree -r`);  a folder of another repo (a submodule) left out. */
function blobsAt(root: string, rev: string): Map<string, string> {
  const blobs = new Map<string, string>()
  for (const entry of Git.run(["ls-tree", "-r", "-z", "--full-tree", rev], root, { trim: false }).out.split("\0")) {
    const match = /^\d+ blob (\w+)\t(.+)$/s.exec(entry)
    if (match) blobs.set(match[2]!, match[1]!)
  }
  return blobs
}

/** A git run's time limit for a command that rewrites many files:  minutes, not seconds (epic `epic-engine` I516). */
const LONG = { timeout: Git.LONG_TIMEOUT }
