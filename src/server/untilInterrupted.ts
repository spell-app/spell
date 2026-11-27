/**
 * Run a server until `Ctrl-C`.
 */
import type { Server } from "node:http"

/**
 * Options for `untilInterrupted()`.
 * - `exit`:  END THE PROCESS once stopped (`process.exit()`, its `exitCode`), whatever is still open:  a server that's
 *   told to stop always ends, so whoever stopped it never has to kill it
 *   - why (epic `epic-engine` I503):  a page server whose route module left a file watcher open (the app's
 *     `DiskStorage`) closed its port and lived on, forever, when the one that stopped it gave up before its `SIGKILL`;
 *     fifteen of main's piled up, none of them answering, so nothing found them again
 * - `limitMs`:  with `exit`, how long `onStop()` and the close may take before the process ends anyway
 *   (default `STOP_LIMIT_MS`, 8s:  under `PidFile.stop()`'s 10s before `SIGKILL`)
 */
export type UntilInterruptedOptions = { exit?: boolean; limitMs?: number }

/**
 * Resolve once `SIGINT` (`Ctrl-C`) or `SIGTERM` arrives, after `onStop()` and closing `server`.
 * - drops open connections (SSE streams, keep-alives), or `close()` would wait for them forever
 * - `exit`:  then the process ends (above);  without it, it ends only once nothing else keeps it running
 */
export function untilInterrupted(
  server: Server,
  onStop?: () => unknown,
  { exit = false, limitMs = STOP_LIMIT_MS }: UntilInterruptedOptions = {}
): Promise<void> {
  return new Promise((done) => {
    process.once("SIGINT", stop)
    process.once("SIGTERM", stop)

    /** stop once:  hook, connections, server;  then, with `exit`, the process */
    async function stop() {
      process.off("SIGINT", stop)
      process.off("SIGTERM", stop)
      // a stop that hangs (a route module's) still ends the process:  unref'd, so it never holds it up itself
      if (exit) setTimeout(endProcess, limitMs).unref()
      try {
        await onStop?.()
      } catch (error) {
        console.error("stopping the server failed:", error)
      }
      server.closeAllConnections()
      server.close(() => {
        done()
        // the caller's own lines after its `await` first
        if (exit) setImmediate(endProcess)
      })
    }
  })
}

/** End this process now, with the exit code it has (0 when none was set). */
function endProcess(): void {
  process.exit(process.exitCode ?? 0)
}

/** How long a stop may take, with `exit`, before the process ends anyway, ms. */
export const STOP_LIMIT_MS = 8_000
