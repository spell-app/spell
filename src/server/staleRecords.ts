import { existsSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs"
import { join } from "node:path"

import { isProcessAlive } from "./Heartbeat"

/**
 * The files a server leaves at its checkout's root, and the sweep that clears the ones of a server that's gone
 * (epic `spell-main` T1:  Spell's checkout held 89 of them, 2 of a server still running).
 *
 * ## Files
 * - one GROUP per server:  its tag is what follows `.spell-server.` up to the kind,
 *   `.spell-server.<worktree>-<hash>.json`, `.token.json`, `.code.json`, `.restart.json`, `.editor.json`,
 *   `.start.lock`, `.log` and `.editor.log`;  the kit's own server has no tag (`.spell-server.json`)
 * - the records (`.json`, `.start.lock`) say their pid (`pid`, and `restart`'s `pids`)
 *
 * ## What goes
 * - a group with ANY live pid in it:  nothing, never.  A pid that is alive but is no longer the server
 *   (reused by another program) keeps its group, too:  a file left too long beats one taken from a running server
 * - else its records, once none was written in the last `START_GRACE_MS`:  a server being started writes its log first,
 *   its record when its routes are up, and the sweep must not take either
 * - and its logs once none was written in the last `LOG_KEPT_MS`:  a log tells why a server ended, so it stays
 *   a day after the record goes
 * - a server removes its OWN records as it stops (`PidFile.removeIfOurs()`);  this is for the ones that crashed,
 *   were killed, or ran on code from before
 */
export function sweepStaleRecords(root: string, now = Date.now()): string[] {
  const removed: string[] = []
  for (const files of groupsOf(root).values()) {
    if (files.some((file) => pidsOf(join(root, file)).some((pid) => isProcessAlive(pid)))) continue
    const mtimes = new Map(files.map((file) => [file, mtimeOf(join(root, file))]))
    const newest = Math.max(...mtimes.values())
    for (const file of files) {
      const isLog = file.endsWith(".log")
      const quiet = isLog ? LOG_KEPT_MS : START_GRACE_MS
      if (now - (isLog ? mtimes.get(file)! : newest) < quiet) continue
      try {
        rmSync(join(root, file), { force: true })
        removed.push(file)
      } catch {
        // gone, or not ours to remove:  the next sweep looks again
      }
    }
  }
  return removed
}

/** How long a group's newest record must be quiet before its records go, in ms:  a start in progress writes them. */
export const START_GRACE_MS = 60_000

/** How long a stopped server's log stays, in ms:  a day. */
export const LOG_KEPT_MS = 24 * 60 * 60 * 1000

/** The server files at `root`, grouped by the server they belong to (its tag, "" for the kit's own). */
function groupsOf(root: string): Map<string, string[]> {
  const groups = new Map<string, string[]>()
  if (!existsSync(root)) return groups
  for (const file of readdirSync(root)) {
    const match = SERVER_FILE.exec(file)
    if (!match) continue
    const tag = match[1] ?? ""
    groups.set(tag, [...(groups.get(tag) ?? []), file])
  }
  return groups
}

/**
 * A server file's name:  `.spell-server`, then the tag, then a kind.
 * - the tag ends before the kind, so `.spell-server.my-app-1a2b3c4d.token.json` is `my-app-1a2b3c4d`'s, and
 *   `.spell-server.token.json`, `.code.json`, `.editor.json` the kit's own
 */
const SERVER_FILE = /^\.spell-server(?:\.(.+?))??(?:\.(?:token|code|restart|editor))?\.(?:json|log|start\.lock)$/

/** The pids a record file names (`pid`, `pids`);  none for a log, or a file that isn't JSON.  NEVER throws. */
function pidsOf(file: string): number[] {
  if (file.endsWith(".log")) return []
  try {
    const record = JSON.parse(readFileSync(file, "utf8")) as { pid?: unknown; pids?: unknown }
    const pids = [record.pid, ...(Array.isArray(record.pids) ? record.pids : [])]
    return pids.filter((pid): pid is number => typeof pid === "number" && Number.isInteger(pid) && pid > 0)
  } catch {
    return []
  }
}

/** A file's modification time, ms;  now when it can't be read (so it counts as just written, and stays). */
function mtimeOf(file: string): number {
  try {
    return statSync(file).mtimeMs
  } catch {
    return Date.now()
  }
}
