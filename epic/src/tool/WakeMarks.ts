import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

// By their files, with their `.ts`:  plain `node` loads this file (the `woken` hook)
import { EpicConfig } from "spell/epic/config/EpicConfig.ts"
import { EpicHome } from "spell/epic/config/EpicHome.ts"
import { TITLE_ICONS } from "spell/epic/command/command.types.ts"

/****************
 * ### `WakeMarks`
 * A note that a Send on an epic's page is starting a NEW session for it, so that session is titled `🚧 <epic>` the
 * moment it starts (epic `epic-engine` I286), and its inbox poller waits there for the Send (I520).
 * - Why:  a session the page server opened in an epic's window showed only "Claude Code" in its tab, and Owen
 *   couldn't tell what it was doing.  Claude Code titles a session only through a hook's `sessionTitle`
 *   (`UserPromptSubmit` or `SessionStart`), and a session the page opens gets no prompt:  so its start does it.
 * - `mark(epic)`:  written by the page server as it opens the session (`ReviewStart.wake()`), two files, `{ at }`:
 *   - `<epic home>/wakes/<epic>.json`, the title's
 *   - `<epic home>/wakes/<epic>.listen.json`, the inbox poller's
 *   - two, as the two `SessionStart` hooks run side by side:  each takes its own
 * - `claim(cwd)`:  the plugin's `SessionStart` hook (`hooks/woken.mjs`) asks it for the session starting in `cwd`:
 *   the mark of the epic whose worktree that is, fresh (`FRESH_MS`), is taken (deleted) and its title answered
 *   - only the FIRST session to start there is titled:  a tab Owen opens there himself later is left alone
 * - `claimListen(cwd)`:  the inbox poller's `SessionStart` hook (`monitors/listen.mjs --start`) asks the same of its
 *   own mark:  only a session a Send opened keeps a poller running from its start (I520)
 *   - why:  in VS Code, a session's first prompt waits until its `SessionStart` hooks end, background ones too;
 *     a poller started there for every session held the first prompt until the next Send
 * - Its position:  node's own modules and the epic config, by their files, so plain `node` loads it.
 * - NEVER throws:  a mark that can't be written or read only leaves a session untitled.
 ****************/
export class WakeMarks {
  /** The marks' folder:  `<epic home>/wakes`. */
  static get folder(): string {
    return EpicHome.subfolder("wakes")
  }

  /** Mark that a session is starting for epic `epic`, now. */
  static mark(epic: string, now = Date.now()): void {
    try {
      mkdirSync(WakeMarks.folder, { recursive: true })
      const mark = JSON.stringify({ at: new Date(now).toISOString() })
      writeFileSync(WakeMarks.fileOf(epic), mark)
      writeFileSync(WakeMarks.listenFileOf(epic), mark)
    } catch (error) {
      console.error(`WakeMarks:  can't mark ${epic}'s wake:`, error)
    }
  }

  /**
   * The title for the session starting in `cwd`, taking its epic's fresh mark;  `undefined` for none.
   * - SIDE EFFECT:  deletes the mark it takes, and a stale one it finds
   */
  static claim(cwd: string, now = Date.now()): string | undefined {
    const epic = WakeMarks.take(cwd, WakeMarks.fileOf, now)
    return epic ? `${TITLE_ICONS.active} ${epic}` : undefined
  }

  /**
   * Is the session starting in `cwd` one a Send opened?  Takes its epic's fresh inbox-poller mark (I520).
   * - SIDE EFFECT:  deletes the mark it takes, and a stale one it finds
   */
  static claimListen(cwd: string, now = Date.now()): boolean {
    return WakeMarks.take(cwd, WakeMarks.listenFileOf, now) !== undefined
  }

  /** The title's mark of epic `epic`. */
  static fileOf(epic: string): string {
    return join(WakeMarks.folder, `${epic}.json`)
  }

  /** The inbox poller's mark of epic `epic`. */
  static listenFileOf(epic: string): string {
    return join(WakeMarks.folder, `${epic}.listen.json`)
  }

  /**
   * Take mark `fileOf(epic)` of the epic whose worktree holds `cwd`:  deleted, and the epic answered when it was
   * fresh;  `undefined` for none, a stale one, or a folder in no worktree.
   */
  private static take(cwd: string, fileOf: (epic: string) => string, now: number): string | undefined {
    try {
      const epic = EpicConfig.of(cwd).worktreeNameOf(cwd)
      if (!epic) return undefined
      const file = fileOf(epic)
      if (!existsSync(file)) return undefined
      const { at } = JSON.parse(readFileSync(file, "utf8")) as { at?: string }
      rmSync(file, { force: true })
      const age = now - Date.parse(at ?? "")
      return age >= 0 && age <= FRESH_MS ? epic : undefined
    } catch {
      return undefined
    }
  }
}

/** How long a mark waits for its session, ms:  a window launched from scratch can take most of a minute. */
const FRESH_MS = 3 * 60_000
