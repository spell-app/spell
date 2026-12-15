#!/usr/bin/env node
/**
 * The spell-epic plugin's inbox poller, `InboxPoller`, which keeps an epic's session listening to its epic page while
 * it's open (epic `epic-engine` P18, P19, I144).
 * - `--hook`:  the plugin's `asyncRewake` `Stop` hook (`hooks/hooks.json`), in every session:  exits 2 with the line
 *   - the hook's input names the session (`session_id`):  with the epic hub up, the poller hears the hub's note for
 *     it (`WakeNotes`, epic `epic-engine` T163) instead of looking at the inbox itself
 * - `--hook --start`:  its `SessionStart` hook (epic `epic-engine` I520), which ends at once unless the page server
 *   opened this session for a Send (`WakeMarks.claimListen()`):  then it listens for that Send, `START_WAIT_MS` at most
 *   - why:  in VS Code, a session's first prompt waits until its `SessionStart` hooks end, background ones too;
 *     a poller there for every session (I219) held the first prompt until the next Send
 *   - `WakeMarks.ts` loads with its types stripped, only at a start:  never into the `Stop` hook's long poller
 * - else:  the plugin's monitor (`monitors.json`), which Claude Code starts only in a terminal session
 * - Plain `node`, by path:  it must stay small (`InboxPoller`'s header says why).
 */
import { ClaudeSession } from "spell/epic/config/ClaudeSession.mjs"
import { InboxPoller, START_WAIT_MS } from "spell/epic/tool/InboxPoller.mjs"

const hook = process.argv.includes("--hook")
const start = hook && process.argv.includes("--start")
const input = hook && !ClaudeSession.isUnattended() ? ClaudeSession.hookInput() : {}
process.exitCode = start && !(await isSendStart(input.cwd)) ? 0 : await listen()

/** Run the poller:  as the hook (`untilMs` at a start) or the monitor;  resolves to its exit code. */
function listen() {
  const options = { mode: hook ? "hook" : "monitor", sessionId: input.session_id }
  return new InboxPoller(start ? { ...options, untilMs: START_WAIT_MS } : options).run()
}

/** Did the page server open the session starting in `cwd` for a Send?  NEVER throws:  false. */
async function isSendStart(cwd) {
  if (!cwd) return false
  try {
    const { WakeMarks } = await import("spell/epic/tool/WakeMarks.ts")
    return WakeMarks.claimListen(cwd)
  } catch (error) {
    console.error(`listen hook:  ${error.message}`)
    return false
  }
}
