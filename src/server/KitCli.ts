import { spawn as nodeSpawn, type ChildProcess, type SpawnOptions } from "node:child_process"
import { existsSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import { createInterface } from "node:readline"

import type { ServerLog } from "./ServerLog"

/****************
 * ### `KitCli`
 * Running the checkout's OWN `spell` command as a child process, for the page server's builds:  spell-app's
 * `ProjectBuild` (`spell compile`, and its `SitePagesBuild`'s `spell compile --pages`) and the kit's `BundleBuild`
 * (`spell bundle --stale`).  The plumbing the two once wrote twice.
 * - `kitSpell()`:  where the checkout's own `spell` is
 * - `startKitSpell()`:  start it in the checkout, in a process group of its own, each line it prints handed on
 * - `stopGroup()`:  end a child's whole process group
 * - Functions, not a base class:  each build keeps its own way of holding requests, its own log lines, and its own
 *   rules for what an exit code means.
 * - Each build runs the CLI as a child, never imports it:  the CLI imports the server.
 ****************/

/**
 * The kit's `spell` command (`spell`'s `bin/spell.mjs`), as checkout `root`'s install resolves the kit:
 * the checkout's OWN, never the `spell` on `PATH` (maybe main's);  `undefined` when its install has no kit.
 * - By package, never a path into the kit (the root `AGENTS.md`, "Imports across repos"):  a test's temp folder,
 *   with no kit installed, runs nothing
 */
export function kitSpell(root: string): string | undefined {
  try {
    const kit = dirname(createRequire(join(root, "package.json")).resolve("spell/package.json"))
    return join(kit, "bin", "spell.mjs")
  } catch {
    return undefined
  }
}

/**
 * Start checkout `root`'s own `spell` (`kitSpell()`) with `args`, in `root`, in a process group of its own
 * (`detached`, so `stopGroup()` ends what it starts too);  `undefined` when it can't:  a checkout without the CLI
 * (a test's temp folder), or `spawn` threw (logged).
 * - its environment:  this process's, with `INIT_CWD` the checkout, without this server's `TSX_TSCONFIG_PATH` (the
 *   CLI registers its own `tsconfig.json`), and `env` laid over it (`undefined` drops a variable)
 * - `onLine`:  hears each line of its output and its errors;  none:  the caller reads them itself
 *   (`SitePagesBuild`, whose answers come on its output)
 * - `stdin`:  piped, for a child asked on it (`spell compile --pages`);  else ignored
 * - SIDE EFFECT:  its own group in `log` from its first line shown (`ServerLog.groupNext()`), and a debug line:
 *   `said`, default `spell <args>`
 * - `what`:  what it is, in the log's line when it can't start:  `couldn't start the compile:  ...`
 * - NEVER throws
 */
export function startKitSpell(
  args: string[],
  { root, log, what, said = `spell ${args.join(" ")}`, env = {}, stdin = false, onLine, spawn = nodeSpawn }: KitSpellRun
): ChildProcess | undefined {
  const cli = kitSpell(root)
  if (!cli || !existsSync(cli)) return undefined
  log.groupNext()
  log.debug(said)
  let child: ChildProcess
  try {
    child = spawn(process.execPath, [cli, ...args], {
      cwd: root,
      env: { ...process.env, INIT_CWD: root, TSX_TSCONFIG_PATH: undefined, ...env },
      stdio: [stdin ? "pipe" : "ignore", "pipe", "pipe"],
      detached: true
    })
  } catch (error) {
    log.error(`couldn't start the ${what}:`, error)
    return undefined
  }
  if (onLine) {
    for (const stream of [child.stdout, child.stderr]) {
      if (stream) createInterface({ input: stream }).on("line", onLine)
    }
  }
  return child
}

/**
 * End `child`'s whole process group (`SIGTERM`):  what it started too, e.g. yarn and vite under `spell bundle`;
 * just `child` when it leads no group.  NEVER throws.
 */
export function stopGroup(child: ChildProcess): void {
  try {
    process.kill(-child.pid!, "SIGTERM")
  } catch {
    try {
      child.kill("SIGTERM")
    } catch {
      // already gone
    }
  }
}

/** Starts a build's child process:  `node:child_process`'s `spawn`, or a test's stub. */
export type SpawnBuild = (command: string, args: string[], options: SpawnOptions) => ChildProcess

/**
 * `startKitSpell()`'s options.
 * - `root`:  the checkout, whose `spell` runs, in it
 * - `log`:  the build's own log
 * - `what`:  what it is, for the log:  `compile`, `build`
 * - `said`:  its debug line as it starts (default `spell <args>`)
 * - `env`:  laid over its environment
 * - `stdin`:  pipe its input (default ignored)
 * - `onLine`:  hears each line it prints, output and errors
 * - `spawn`:  starts it (default `node:child_process`'s);  tests pass a stub
 */
export type KitSpellRun = {
  root: string
  log: ServerLog
  what: string
  said?: string
  env?: NodeJS.ProcessEnv
  stdin?: boolean
  onLine?: (line: string) => void
  spawn?: SpawnBuild
}
