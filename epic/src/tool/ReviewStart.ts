/**
 * Starting a review from the epic page, and WAKING an epic nobody is listening for.
 *
 * Starting (epic `airplane` P12):  `POST /api/epics/review/start` (`reviewRoutes`), `start()`.
 * - Owen clicks the "No Claude session is reviewing" pill, or the review line.
 * - The page server looks for the ONE running Claude session titled for the epic (`🚧 <epic>`, or the epic's name
 *   as a word in its title:  `RunningEpics`' `sessionsTitledFor()`).
 * - Found one, and its inbox POLLER runs (`InboxPoller`, `listenerOf()`;  epic `epic-engine` I144):  it asks through the
 *   epic's inbox (`ReviewInbox.askReview()`), and the poller's `📬` line wakes the session.  Nothing typed.
 *   - or the session is mid-turn (`willHear()`, epic `epic-engine` I219):  no poller runs while a turn the last one
 *     woke goes on, but the turn's end starts one, which hears it.  Asked the same way.
 * - Found one with no poller:  it asks the VS Code window that session runs in (the spell extension's window bridge,
 *   `~/.spell-epic/windows/<pid>.json`, or the spell language extension's `~/.spell/windows/`) to open the session's
 *   tab with `/epic review <epic>` typed into its input.
 *   - The bridge can only TYPE a prompt (Claude Code's extension has no "send"):  Owen presses Enter.
 *   - VS Code types only into a session it OPENS:  with the session's tab open already it refuses ("Session is already
 *     open.  Your prompt was not applied").  The bridge sees the tab first and types nothing (`typed: false`):
 *     the page says so, and the command is on the clipboard (`tab-open`).
 * - None, or several:  sends nothing, and says which sessions it found.
 * - The page gear's asks start theirs the same way (`start(epic, planDoc, ask)`):  asked through the inbox
 *   (`ReviewInbox.askFromGear()`), else their command typed into the session's tab (`commandFor()`).
 *   - Tidy, `/epic tidy <epic>` (epic `epic-engine` T168)
 *   - Where are we?, `/wtf`;  Hush settled items, `/epic hush <epic>`;  Start fresh, `/epic fresh` (T174)
 *   - Merge and push (T174):  a prompt saying what to do, as no skill has a word for it
 *
 * Waking (epic `epic-workflow` P16):  Send, Review Now or Do Now pressed while NO session listens, `changeAndWake()`.
 * - The page server wakes the epic inside that request:  no process runs while Owen isn't working.
 * - Who, first match wins (`wake()`):
 *   1. the ONE running session titled for the epic:
 *      - its inbox poller runs:  nothing to do, the poller hears the Send and wakes it (`told`;  I144)
 *      - mid-turn, no poller yet:  the same (`told`), the poller its turn's end starts hears it (I219)
 *      - else the command typed into its tab, as `start()` does;  its tab open already, nothing (`tab-open`)
 *   - "titled for the epic":  or working in its worktree, not titled for another (`sessionsOf()`, I286);  ANY of
 *     them that will hear (its poller runs, or mid-turn) is told, so a busy session never gets a second one beside it
 *   2. the epic's worktree (`.claude/worktrees/<epic>`) has a window open:  a NEW session there, through that
 *      window's bridge, NOTHING typed (I286):  its start's poller hears the Send and wakes it, and the session-start
 *      hook titles it `🚧 <epic>` (`WakeMarks`);  the mark is also what keeps that poller running from the start:
 *      any other session's start runs none (I520)
 *      - straight to the bridge, not through `window launch`:  launch rewrote an open window's file and colours
 *        before epic `epic-eject` P10 (J48);  now it leaves an open window alone, so either way would do
 *   3. a worktree, its window closed:  `epic window launch <epic>`, as `/send` opens one (P4), nothing typed, as 2
 *   4. no worktree (an epic run in the main checkout, a future epic, a goal):  a new session in a main window
 *   5. no VS Code window at all:  nothing;  the page gives the command to type
 * - Never:  a new worktree;  two wakes for one epic (the inbox's `woken`, `ReviewInbox.claimWake()`);
 *   a wake while several sessions are titled for the epic, in airplane mode, or for a Send with nothing new (J47).
 * - Any page kind wakes its epic the same way:  a guide's or saga page's Send calls `wakeFor()` with the epic page of
 *   the epic it belongs to, so the epic page and its guides share one wake record.
 */
import { spawn } from "node:child_process"
import { existsSync, mkdirSync, openSync, readdirSync, readFileSync } from "node:fs"
import { homedir } from "node:os"
import { join, sep } from "node:path"
import { fileURLToPath } from "node:url"

import { clockTime } from "spell/util/time"
import { Processes } from "spell/server/Processes"
import { RealPath } from "spell/server/RealPath"
import { Bells } from "spell/epic/config/Bells"
import { EpicConfig } from "spell/epic/config/EpicConfig"
import { EpicHome } from "spell/epic/config/EpicHome"

import { AirplaneMode } from "spell/epic/tools/AirplaneMode"

import { RunningEpics, titleNames, type TitledSession } from "spell/epic/list/RunningEpics"
import type { PageAsk } from "spell/epic/review/review.types"
import { listenerOf } from "./InboxPoller.mjs"
import { WakeMarks } from "./WakeMarks"
import { ReviewInbox, type InboxWoken, type PageInbox, type WakeClaim, type WokenState } from "./ReviewInbox"

/** The window script beside this code, spell-epic's `src/window.mjs`:  `epic window launch` (`launch()`). */
const WINDOW_SCRIPT = fileURLToPath(new URL("../window.mjs", import.meta.url))

/** When a mid-turn session's poller wakes it (`willHear()`, I219):  the end of a sentence. */
const WHEN_TURN_ENDS = "once its turn ends, nothing typed."

/** A title of the epic tool's own, its icon first (`🚧 seo`, `✅ seo`):  a title some epic's. */
const TITLE_ICON = /^[^\p{L}\p{N}\s]+\s*\S/u

/** How long a window's bridge gets to answer, in ms. */
const BRIDGE_TIMEOUT = 5000

/**
 * What a start came to.
 * - `asked`:  the one session's inbox poller runs:  asked through the inbox, the poller wakes it (I144)
 * - `sent`:  typed into the one session's tab (or, an older bridge, asked to:  it can't tell)
 * - `tab-open`:  the session's tab is open, and VS Code types only into a session it opens:  nothing typed
 * - `none` / `several`:  nothing sent;  `sessions` the titles found (several:  the matching ones)
 * - `no-window`:  one session, but no window bridge for it (a terminal session, or no spell extension):
 *   type `command` there by hand
 */
export type StartResult = {
  state: "asked" | "sent" | "tab-open" | "none" | "several" | "no-window"
  command: string
  /** the matching sessions' titles */
  sessions: string[]
  /** what came of it, in words, for the page's notice */
  message: string
}

/**
 * What a wake came to (`ReviewStart.wake()`, `wakeFor()`), for the page's notice.
 * - did something, kept in the inbox for the cooldown:  `typed`, `opened`, `launched`, `told` (`WokenState`)
 * - did nothing:
 *   - `tab-open`:  the session's tab is open, so VS Code wouldn't type into it (I144)
 *   - `several`:  several sessions are titled for the epic (`sessions`):  guessing could type into the wrong tab
 *   - `no-window`:  the one session titled for it has no window bridge (a terminal session)
 *   - `no-vscode`:  no VS Code window is open to start a session in
 *   - `failed`:  a window's bridge didn't answer, or refused
 *   - `off`:  nobody listens, and Open a chat when no one is listening is off in Bells & Whistles (epic `epic-engine`
 *     P86):  no session started, the message says so
 * - didn't try (`wakeFor()`'s claim):  `airplane`, `nothing-new`, or `already` (woken at `at`, nobody listening since)
 */
export type WakeResult = {
  state:
    | WokenState
    | "several"
    | "no-window"
    | "tab-open"
    | "no-vscode"
    | "failed"
    | "off"
    | "airplane"
    | "nothing-new"
    | "already"
  command: string
  /** the sessions titled for the epic, when that's why */
  sessions: string[]
  /** what it did, as words to follow "Already ":  `typed /epic review x into 🚧 x`;  `""` when it did nothing */
  did: string
  /** what came of it, in words */
  message: string
  /** `already`:  when the wake it stands for happened (ISO) */
  at?: string
}

/** A Send's or Do Now's answer once the epic may have been woken:  the inbox, plus what the wake did. */
export type WokenInbox = PageInbox & { wake: WakeResult | null }

/**
 * Each ask's command, typed into the session's tab when no poller hears it (`commandFor()`).
 * - Merge and push:  no skill has a word for it, so the prompt says what to do;  pressing it is the go-ahead to push
 */
const ASK_COMMANDS: Record<PageAsk, (epic: string) => string> = {
  review: (epic) => `/epic review ${epic}`,
  tidy: (epic) => `/epic tidy ${epic}`,
  status: () => "/wtf",
  hush: (epic) => `/epic hush ${epic}`,
  fresh: () => "/epic fresh",
  push: (epic) =>
    `Merge and push (the epic page's gear):  merge the finished work into main (epic worktree merge-main, ` +
    `epic merge ${epic}), then push main to GitHub (git push origin main), and say what was pushed.`
}

/** What each ask is, in a notice:  `Asked 🚧 seo to start the review`. */
const ASK_WORDS: Record<PageAsk, string> = {
  review: "start the review",
  tidy: "tidy the epic page",
  status: "say where things are",
  hush: "hush the settled items",
  fresh: "start fresh",
  push: "merge and push"
}

/** What a `ReviewStart` may be given in place of the real world:  tests. */
export type ReviewStartOptions = {
  /** start `epic window launch` with `args`, in folder `cwd`, and let it run;  default:  detached `node` */
  launch?: (args: string[], cwd: string) => void
  /** is airplane mode on?  Default:  `AirplaneMode.isOn` */
  airplane?: () => boolean
  /** the inbox poller running for session process `pid`, else `undefined`;  default `listenerOf()` */
  pollerOf?: (pid: number) => number | undefined
  /** mark a session being started for epic `name` (`WakeMarks.mark()`);  default the real mark */
  markWake?: (name: string) => void
}

/** A window bridge's answer to `open-session`:  `typed` false when the session's tab was open (an older bridge:  none). */
type BridgeReply = { ok?: boolean; error?: string; typed?: boolean }

/** A window bridge's registry entry (`packages/vscode/src/WindowBridge.ts`). */
type WindowEntry = { pid: number; port: number; token: string; workspaceFile?: string | null; folders?: string[] }

export class ReviewStart {
  /** the page server's checkout (the main one, or a worktree) */
  readonly root: string

  /** the main checkout:  where the worktrees and window files are */
  readonly mainRoot: string

  /** the repo's `.epic/config.json5`:  where the worktrees are */
  readonly config: EpicConfig

  /** the real world, or a test's stand-ins */
  private readonly options: ReviewStartOptions

  constructor(root: string, options: ReviewStartOptions = {}) {
    this.root = root
    this.config = EpicConfig.of(root)
    this.mainRoot = this.config.main
    this.options = options
  }

  /**
   * Start `/epic review <epic>` (or a gear ask's command, `ask`) in the session titled for `epic`, or say why not.
   * - `planDoc`:  the epic's page, whose inbox asks the session's poller (I144);  none:  never asked that way
   * - SIDE EFFECT:  writes the inbox's `reviewAsked` (a gear ask:  `gearAsks`), or types into the session's tab
   */
  async start(epic: string, planDoc?: string, ask: PageAsk = "review"): Promise<StartResult> {
    const command = ReviewStart.commandFor(epic, ask)
    const found = this.sessionsOf(epic)
    const titles = found.map((session) => session.title)
    if (!found.length) {
      return {
        state: "none",
        command,
        sessions: [],
        message: `No running Claude session is titled for ${epic}:  nothing sent.  Type ${command} in its session.`
      }
    }
    if (found.length > 1) return { ...ReviewStart.several(epic, titles), state: "several" }
    const session = found[0]!
    const busy = session.status && session.status !== "idle" ? "  It starts once its turn ends." : ""
    if (planDoc && this.willHear(session)) {
      await ReviewInbox.updateAsync(ReviewInbox.pathFor(planDoc), (inbox) =>
        ask === "review" ? inbox.askReview() : inbox.askFromGear(ask)
      )
      const when = this.pollerOf(session.pid) ? `in a few seconds, nothing typed.${busy}` : WHEN_TURN_ENDS
      return {
        state: "asked",
        command,
        sessions: titles,
        message: `Asked ${session.title} to ${ASK_WORDS[ask]}:  its inbox poller wakes it ${when}`
      }
    }
    const window = this.windowOf(session.pid)
    if (!window) return { ...ReviewStart.noWindow(session, command), state: "no-window" }
    const reply = await ReviewStart.request(window, "open-session", {
      sessionId: session.sessionId,
      prompt: command,
      title: session.title
    })
    if (reply.typed === false) {
      return { state: "tab-open", command, sessions: titles, message: ReviewStart.tabOpen(session, command) }
    }
    return {
      state: "sent",
      command,
      sessions: titles,
      message:
        reply.typed === true
          ? `Typed ${command} into ${session.title}:  press Enter there.${busy}`
          : // an older bridge can't tell:  VS Code refuses a prompt for a session whose tab is open
            `Asked VS Code to type ${command} into ${session.title}:  press Enter there.${busy}  ` +
            `If VS Code says the session is already open, nothing was typed:  paste it there, it's copied.`
    }
  }

  ////////////////
  // ## Waking (P16)
  ////////////////

  /**
   * Change epic page `planDoc`'s inbox with `change` (a Send, a Do Now) under its lock, then wake its epic `epic`
   * if nobody listens (`wakeFor()`'s rules);  the inbox as the page reads it, plus `wake`, what the wake did.
   * - `change` returns whether the request handed over anything new (`ReviewInbox.hasUnsent`, read before the send)
   * - the change and the wake's claim share ONE lock:  two Sends at once wake once
   * - `wake`:  `null` when a session listens (it takes the work as always)
   * - throws what `change` throws
   */
  async changeAndWake(planDoc: string, epic: string, change: (inbox: ReviewInbox) => boolean): Promise<WokenInbox> {
    const file = ReviewInbox.pathFor(planDoc)
    let claim: WakeClaim = { state: "listening" }
    await ReviewInbox.updateAsync(file, (inbox) => {
      claim = inbox.claimWake({ fresh: change(inbox), airplane: this.isAirplane() })
    })
    const wake = await this.settle(file, epic, claim)
    return { ...ReviewInbox.read(file).forPage(), wake }
  }

  /**
   * Wake epic `epic` (epic page `planDoc`, whose inbox keeps the wake) after a Send or Do Now on ANY page of it
   * (a guide, a saga page) that handed over `fresh` work;  what the wake did, or `null` when a session listens.
   * - for a page whose request was written elsewhere (a guide's own inbox):  the epic page's is `changeAndWake()`
   * - SIDE EFFECT:  may type into a session, open a session or a window;  writes the epic's inbox (`woken`)
   */
  async wakeFor(planDoc: string, epic: string, { fresh }: { fresh: boolean }): Promise<WakeResult | null> {
    const file = ReviewInbox.pathFor(planDoc)
    let claim: WakeClaim = { state: "listening" }
    await ReviewInbox.updateAsync(file, (inbox) => {
      claim = inbox.claimWake({ fresh, airplane: this.isAirplane() })
    })
    return this.settle(file, epic, claim)
  }

  /**
   * Wake `epic` now, first match wins (the module's "Who");  what came of it.
   * - NEVER throws:  a bridge that fails is `failed`, in words
   * - SIDE EFFECT:  types into a session's tab, opens a session or a window
   */
  async wake(epic: string): Promise<WakeResult> {
    const command = ReviewStart.commandFor(epic)
    const result = (state: WakeResult["state"], did: string, message: string, sessions: string[] = []) => ({
      state,
      command,
      sessions,
      did,
      message
    })
    try {
      const found = this.sessionsOf(epic)
      // ANY of the epic's sessions that will hear it takes the work:  never a second one beside it (I286)
      const hearing = found.find((session) => this.willHear(session))
      if (hearing) {
        const did = `told ${hearing.title} through its inbox poller`
        const when = this.pollerOf(hearing.pid) ? "in a few seconds, nothing typed." : WHEN_TURN_ENDS
        return result("told", did, `${sentence(did)}:  it wakes ${when}`, [hearing.title])
      }
      if (found.length > 1)
        return {
          ...ReviewStart.several(
            epic,
            found.map((session) => session.title)
          ),
          did: ""
        }
      const session = found[0]
      if (session) {
        const window = this.windowOf(session.pid)
        if (!window) return { ...ReviewStart.noWindow(session, command), did: "" }
        const reply = await ReviewStart.request(window, "open-session", {
          sessionId: session.sessionId,
          prompt: command,
          title: session.title
        })
        if (reply.typed === false) return result("tab-open", "", ReviewStart.tabOpen(session, command), [session.title])
        // idle:  a mid-turn session was told above (`willHear()`)
        const did = `typed ${command} into ${session.title}`
        return result("typed", did, `${sentence(did)}:  press Enter there.`, [session.title])
      }
      if (!Bells.isOn("openChat", { cwd: this.mainRoot }))
        return result("off", "", `${Bells.offLine("openChat")}:  type ${command} in a new session.`)
      if (existsSync(this.worktreeOf(epic))) {
        const window = this.worktreeWindowOf(epic)
        // nothing typed (I286):  its inbox poller, which the session's start runs for this mark only (I520), hears the
        // Send and wakes it;  the mark titles it `🚧 <epic>` as it starts too (`WakeMarks`, the `woken` hook)
        this.markWake(epic)
        if (window) {
          await ReviewStart.request(window, "open-session", {})
          const did = `opened a new session in ${epic}'s window`
          return result("opened", did, `${sentence(did)}:  it takes your Send by itself, nothing to press.`)
        }
        this.launch(["launch", epic])
        const did = `opened ${epic}'s window`
        return result("launched", did, `${sentence(did)}:  its new session takes your Send by itself.`)
      }
      const main = this.mainWindow()
      if (!main) {
        return result("no-vscode", "", `No VS Code window is open:  type ${command} in a new session.`)
      }
      await ReviewStart.request(main, "open-session", { prompt: command })
      const did = `opened a new session in a main window, ${command} typed in`
      return result("opened", did, `${sentence(did)}:  press Enter there.`)
    } catch (error) {
      const why = (error as Error).message
      return result("failed", "", `Couldn't wake ${epic}:  ${why}.  Type ${command} in its session.`)
    }
  }

  /**
   * Act on `claim` (made under `file`'s lock):  wake when it's `due` and record what came of it;  else say why not.
   * - `null` when a session listens
   */
  private async settle(file: string, epic: string, claim: WakeClaim): Promise<WakeResult | null> {
    const command = ReviewStart.commandFor(epic)
    switch (claim.state) {
      case "listening":
        return null
      case "airplane":
        return {
          state: "airplane",
          command,
          sessions: [],
          did: "",
          message: "Airplane mode:  queued for when you land (/airplane land)."
        }
      case "nothing-new":
        return {
          state: "nothing-new",
          command,
          sessions: [],
          did: "",
          message: `Nothing new to hand over, so no session was woken:  type ${command} to start one.`
        }
      case "already":
        return ReviewStart.already(claim.woken, command)
      case "due": {
        const wake = await this.wake(epic)
        const kept = isWoken(wake.state) ? { state: wake.state, did: wake.did, message: wake.message } : null
        await ReviewInbox.updateAsync(file, (inbox) => inbox.recordWake(claim.at, kept))
        return wake
      }
    }
  }

  ////////////////
  // ## Sessions and windows
  ////////////////

  /** The live Claude sessions (`RunningEpics.liveSessions()`). */
  sessions(): TitledSession[] {
    return new RunningEpics(this.mainRoot).liveSessions()
  }

  /**
   * The live sessions of epic `epic`:  titled for it (`sessionsTitledFor()`), or working in its worktree
   * (epic `epic-engine` I286), as `epic window launch` counts them (`Window.epicSessions()`).
   * - why the worktree too:  a session Owen never titled shows Claude Code's own name (`language-74`), which names
   *   no epic;  counted by title alone, a Send while it worked opened a SECOND session beside it
   * - NOT a session in the worktree titled for another epic (`🚧 editor`)
   */
  sessionsOf(epic: string): TitledSession[] {
    const worktree = this.worktreeOf(epic)
    return this.sessions().filter(
      (session) =>
        titleNames(session.title, epic) || (RealPath.isIn(session.cwd, worktree) && !TITLE_ICON.test(session.title))
    )
  }

  /**
   * Mark that a session is being started for epic `epic`:  the session-start hook titles the first one that starts
   * in its worktree `🚧 <epic>` (`WakeMarks`).
   * - NEVER throws:  an unwritten mark only leaves the new session untitled
   */
  private markWake(epic: string): void {
    try {
      ;(this.options.markWake ?? ((name: string) => WakeMarks.mark(name)))(epic)
    } catch (error) {
      console.error("ReviewStart:  wake mark not written", error)
    }
  }

  /**
   * The window bridge entry of the VS Code window session process `pid` runs in:  the nearest of it and its
   * ancestors with a registry file;  `undefined` for none.
   */
  windowOf(pid: number): WindowEntry | undefined {
    const entries = ReviewStart.windows()
    if (!entries.size) return undefined
    const parents = Processes.parents()
    const seen = new Set<number>()
    for (let at = pid; at > 1 && !seen.has(at); at = parents.get(at) ?? 0) {
      const entry = entries.get(at)
      if (entry) return entry
      seen.add(at)
    }
    return undefined
  }

  /** Epic `epic`'s worktree:  `.claude/worktrees/<epic>` in the main checkout (`/epic` names it for the epic). */
  worktreeOf(epic: string): string {
    return this.config.worktreeFolder(epic)
  }

  /**
   * The open window of epic `epic`'s worktree, else `undefined`:  the one opened from its window file
   * (`<windowsFolder>/ongoing/<epic>.code-workspace`, `epic window open`), else one showing its folder.
   */
  worktreeWindowOf(epic: string): WindowEntry | undefined {
    const file = RealPath.of(this.config.worktreeWindowFile(epic))
    const folder = RealPath.of(this.worktreeOf(epic))
    const entries = [...ReviewStart.windows().values()]
    return (
      entries.find((entry) => entry.workspaceFile && RealPath.of(entry.workspaceFile) === file) ??
      entries.find((entry) => entry.folders?.some((each) => RealPath.of(each) === folder))
    )
  }

  /**
   * An open window of the MAIN checkout:  its first folder the main root, no worktree among its folders;
   * the oldest such window (the lowest pid), else `undefined`.
   * - NOTE:  the page server can't tell which window shows the page:  any main window will do
   */
  mainWindow(): WindowEntry | undefined {
    const main = RealPath.of(this.mainRoot)
    const worktrees = this.config.worktreesFolders.map((folder) => `${RealPath.of(folder)}${sep}`)
    return [...ReviewStart.windows().values()]
      .filter((entry) => entry.folders?.length && RealPath.of(entry.folders[0]!) === main)
      .filter(
        (entry) => !entry.folders!.some((folder) => worktrees.some((each) => RealPath.of(folder).startsWith(each)))
      )
      .sort((a, b) => a.pid - b.pid)[0]
  }

  /**
   * Every window bridge's registry entry, by pid, from each of `windowsDirs`:  spell-epic's first, so a window both
   * extensions' bridges run in answers through spell-epic's.
   */
  static windows(): Map<number, WindowEntry> {
    const entries = new Map<number, WindowEntry>()
    for (const dir of ReviewStart.windowsDirs) {
      if (!existsSync(dir)) continue
      for (const name of readdirSync(dir)) {
        if (!/^\d+\.json$/.test(name)) continue
        try {
          const entry = JSON.parse(readFileSync(join(dir, name), "utf8")) as WindowEntry
          if (Number.isInteger(entry.pid) && entry.port && entry.token && !entries.has(entry.pid))
            entries.set(entry.pid, entry)
        } catch {
          // half-written:  skip it
        }
      }
    }
    return entries
  }

  /**
   * The window bridges' registry folders, as `src/window.mjs` reads them (`Window.registries`, epic `epic-eject`
   * P7):  spell-epic's extension's (`$SPELL_EPIC_WINDOWS_DIR`, else the epic home's `windows/`), then the spell language
   * extension's (`$SPELL_WINDOWS_DIR`, else `~/.spell/windows`)
   */
  static get windowsDirs(): string[] {
    return [
      process.env.SPELL_EPIC_WINDOWS_DIR || EpicHome.subfolder("windows"),
      process.env.SPELL_WINDOWS_DIR || join(homedir(), ".spell", "windows")
    ]
  }

  /** Ask `window`'s bridge to run `op` with `body`;  its answer, or throws saying what went wrong. */
  static async request(window: WindowEntry, op: string, body: object): Promise<BridgeReply> {
    const response = await fetch(`http://127.0.0.1:${window.port}/${op}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${window.token}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(BRIDGE_TIMEOUT)
    }).catch((error: Error) => {
      throw new Error(`the session's window didn't answer (${error.message})`)
    })
    const reply = (await response.json().catch(() => ({}))) as BridgeReply
    if (!response.ok || !reply.ok) throw new Error(`the session's window refused:  ${reply.error ?? response.status}`)
    return reply
  }

  ////////////////
  // ## Helpers
  ////////////////

  /** The command an ask starts with, typed into the session's tab:  a review's `/epic review <epic>`, by default. */
  static commandFor(epic: string, ask: PageAsk = "review"): string {
    return ASK_COMMANDS[ask](epic)
  }

  /** The inbox poller running for session process `pid` (or the test's word for it), else `undefined`. */
  private pollerOf(pid: number): number | undefined {
    return (this.options.pollerOf ?? listenerOf)(pid)
  }

  /**
   * Will `session` hear what its epic's inbox asks, with nothing typed?
   * - its inbox poller runs (`pollerOf()`, I144)
   * - or it's mid-turn (busy, or waiting on a question):  the plugin's `Stop` hook starts a poller at its turn's end,
   *   whose first look finds the work (epic `epic-engine` I219;  Owen, 2026-11-04:  "Still seeing this message fairly
   *   frequently" -- the "tab is open ... paste" notice, while the session the last Send woke was still at work)
   * - NOT an idle session with no poller:  a process started without a turn's end (a window reloaded), until its
   *   first turn ends;  its start runs no poller (epic `epic-engine` I520:  VS Code held its first prompt until a Send)
   */
  private willHear(session: TitledSession): boolean {
    return Boolean(this.pollerOf(session.pid)) || Boolean(session.status && session.status !== "idle")
  }

  /** Is airplane mode on (or the test's word for it)? */
  private isAirplane(): boolean {
    return this.options.airplane ? this.options.airplane() : AirplaneMode.isOn
  }

  /**
   * Run `epic window launch` with `args`, from the main checkout, detached:  the request doesn't wait for the
   * window to come up (up to 30s).
   * - the window script beside THIS code (`WINDOW_SCRIPT`), on the main checkout (`EPIC_CHECKOUT`):  a repo set up
   *   by `epic init` has no `src/window.mjs` of its own (epic `epic-eject` P9)
   * - its output goes to `wake.log` in the bridges' registry folder, where a failed launch can be read
   */
  private launch(args: string[]) {
    if (this.options.launch) return this.options.launch(args, this.mainRoot)
    const dir = ReviewStart.windowsDirs[0]!
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    const log = openSync(join(dir, "wake.log"), "a")
    spawn(process.execPath, [WINDOW_SCRIPT, ...args], {
      cwd: this.mainRoot,
      env: { ...process.env, EPIC_CHECKOUT: this.mainRoot },
      detached: true,
      stdio: ["ignore", log, log]
    })
      .on("error", (error) => console.error("ReviewStart:  window launch failed", error))
      .unref()
  }

  /** Several sessions are titled for `epic` (`titles`):  nothing typed, and says which. */
  private static several(epic: string, titles: string[]) {
    return {
      state: "several" as const,
      command: ReviewStart.commandFor(epic),
      sessions: titles,
      message: `${titles.length} sessions are titled for ${epic} (${titles.join(", ")}):  nothing sent.`
    }
  }

  /** `session` is titled for the epic, but has no window bridge:  type `command` there by hand. */
  private static noWindow(session: TitledSession, command: string) {
    return {
      state: "no-window" as const,
      command,
      sessions: [session.title],
      message: `Found ${session.title}, but not its VS Code window:  type ${command} there.`
    }
  }

  /**
   * `session`'s tab is open, so VS Code wouldn't type `command` into it ("Session is already open"):  says so, plainly.
   * - the page has the command on the clipboard
   */
  private static tabOpen(session: TitledSession, command: string): string {
    return (
      `${session.title}'s tab is open, and VS Code types only into a session it opens:  nothing typed.  ` +
      `Paste ${command} there:  it's copied.`
    )
  }

  /** A wake inside the cooldown:  says what `woken` did, and when. */
  private static already(woken: InboxWoken, command: string): WakeResult {
    const did = woken.did || `woke it`
    return {
      state: "already",
      command,
      sessions: [],
      did,
      at: woken.at,
      // a session opened with nothing typed takes the Send by itself (I286):  nothing to press
      message: `Already ${did} at ${clockTime(new Date(woken.at))}${/typed/.test(did) ? ":  press Enter there." : "."}`
    }
  }
}

/** Is `state` a wake that did something, kept for the cooldown? */
function isWoken(state: WakeResult["state"]): state is WokenState {
  return state === "typed" || state === "opened" || state === "launched" || state === "told"
}

/** `words` with a capital first:  `typed ...` -> `Typed ...`. */
function sentence(words: string): string {
  return `${words[0]!.toUpperCase()}${words.slice(1)}`
}
