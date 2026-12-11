import { spawn } from "node:child_process"
import { existsSync } from "node:fs"
import { createRequire } from "node:module"
import { constants } from "node:os"
import { dirname, join } from "node:path"

// By its file, not the server's barrel:  every `spell` command loads this, and needs no linkedom
import { Processes } from "spell/server/Processes"
import { RealPath } from "spell/server/RealPath"
import { CLI } from "spell/cli"

/**
 * Running another program from a command:  a repo's own tool script (`runTool()`), any program (`runChild()`), or
 * spell-epic's `epic` command (`runEpic()`).
 * - Node built-ins only:  every repo's commands use these, and `spell` must start fast.
 */

/**
 * Run tool `spec` of the nearest checkout from the current folder (`findCheckout(spec.tool)`),
 * with `args` verbatim and this terminal attached.  Resolves to its exit code.
 * - a child `node`, under `tsx` and the run-time alias hook when `spec.tsx` is set:
 *   the tool's own `tsconfig.json` then maps its `$/...` imports into the TOOL's checkout,
 *   which may be a worktree while `spell` runs from main
 * - `env`:  added to this process's
 */
export function runTool(_spec: CLI.ToolSpec, args: string[], env: NodeJS.ProcessEnv = {}): Promise<number> {
  const root = CLI.findCheckout(_spec.tool)
  const spec = builtTool(_spec, root)
  return runChild(process.execPath, [...toolArgs(spec, root), ...args], {
    cwd: spec.cwd ? join(root, spec.cwd) : process.cwd(),
    env: {
      ...process.env,
      ...(spec.tsx ? { TSX_TSCONFIG_PATH: join(root, spec.tsx) } : {}),
      ...(spec.tool.startsWith(`${ENGINE}/`) ? engineEnv(root) : {}),
      ...env
    }
  })
}

/**
 * `spec` as it runs from `root`:  as written in a checkout;
 * in an npm install of `spell` (no `src/`, its code built into `dist/`), the built `.js` under plain `node`, no `tsx`:
 * - `src/server/page/cli.ts` => `dist/server/page/cli.js`;  a big folder's, `app/src/x.ts` => `dist/app/x.js`
 * - why:  the published package ships no source and no `tsconfig`, so `spell server` couldn't start there
 *   (epic `repo-split` P26);  the epic engine's tools do the same through its `EngineFiles`
 */
export function builtTool(spec: CLI.ToolSpec, root: string): CLI.ToolSpec {
  if (existsSync(join(root, SOURCE_FOLDER)) || !existsSync(join(root, BUILT_FOLDER))) return spec
  const built = builtPath(spec.tool)
  if (!built || !existsSync(join(root, built))) return spec
  const { tsx: _tsx, ...plain } = spec
  return { ...plain, tool: built }
}

/** A checkout's source file's place in the published package:  `dist/...`, `.js`;  `undefined` when not source. */
function builtPath(tool: string): string | undefined {
  const parts = tool.split("/")
  const at = parts.indexOf(SOURCE_FOLDER)
  if (at < 0 || at > 1 || !/\.tsx?$/.test(tool)) return undefined
  return [BUILT_FOLDER, ...parts.slice(0, at), ...parts.slice(at + 1)].join("/").replace(/\.tsx?$/, ".js")
}

/** A checkout's source folder, and the published package's built one. */
const SOURCE_FOLDER = "src"
const BUILT_FOLDER = "dist"

/**
 * What an engine tool run through checkout `root`'s spell-epic needs to work on THAT checkout, as `epic` tells
 * its tools:  `EPIC_CHECKOUT`, its data.
 */
export function engineEnv(root: string): NodeJS.ProcessEnv {
  return { EPIC_CHECKOUT: root }
}

/**
 * `node`'s arguments before the tool's own, for `spec` in checkout `root`:  the `tsx` loader if any, the script.
 * - the script by its REAL path:  one through a link runs only when it's its own `argv[1]`
 *   (`import.meta.url`, which node gives as the real path, against `process.argv[1]`)
 */
export function toolArgs(spec: CLI.ToolSpec, root: string): string[] {
  const script = RealPath.of(join(root, spec.tool))
  return spec.tsx ? ["--import", tsxLoader(), script] : [script]
}

/**
 * The kit's own `tsx` loader:  a worktree's tool runs before the worktree has a `node_modules`.
 * - Looked up when asked, never as this file loads:  an npm install has no `tsx`, and every command loads this file.
 */
export function tsxLoader(): string {
  return import.meta.resolve("spell/toolchain/tsx")
}

/**
 * Run `command` with `args` as a child, with this terminal attached, and resolve to its exit code.
 * - `Ctrl-C` reaches the child from the terminal itself, so this process ignores it until the child is done:
 *   a foreground server (`spell server local`) gets to stop cleanly, and we exit with its code
 * - `SIGTERM` / `SIGHUP` sent to us alone are passed on
 * - killed by a signal:  `128 +` its number, as a shell reports it;  failed to start:  `EXIT.ERRORS`, saying why
 * - as spell-epic's `EpicTools.runChild()`, which the kit can't import (it's a repo above)
 */
export function runChild(
  command: string,
  args: string[],
  options: { cwd?: string; env?: NodeJS.ProcessEnv } = {}
): Promise<number> {
  // Windows:  `npx`, `code` ... are `.cmd` files, which only a shell starts
  const call = Processes.call(command, args)
  const child = spawn(call.command, call.args, { ...options, stdio: "inherit", shell: call.shell })
  const ignore = () => {}
  const pass = (signal: NodeJS.Signals) => child.kill(signal)
  process.on("SIGINT", ignore)
  for (const signal of PASSED_SIGNALS) process.on(signal, pass)
  return new Promise((done) => {
    child.on("error", (error) => {
      process.stderr.write(`${command}:  ${error.message}\n`)
      finish(CLI.EXIT.ERRORS)
    })
    child.on("exit", (code, signal) => finish(code ?? 128 + (signal ? constants.signals[signal] : 0)))

    /** Stop listening for signals, and resolve to `code`. */
    function finish(code: number) {
      process.off("SIGINT", ignore)
      for (const signal of PASSED_SIGNALS) process.off(signal, pass)
      done(code)
    }
  })
}

/** The signals `runChild()` passes on to its child (`SIGINT` reaches it from the terminal). */
const PASSED_SIGNALS: NodeJS.Signals[] = ["SIGTERM", "SIGHUP"]

////////////////
// ## The `epic` command
////////////////

/** The epic engine's folder in the kit:  `epic/` (spell-epic's repo until epic `repo-split` P20). */
export const ENGINE = "epic"

/**
 * The `epic` command to run, the first there is:
 * 1. the engine's `bin/epic` (`epic/bin/epic`) in the nearest checkout that has one (`findCheckout()`, else the kit
 *    `spell` runs from)
 * 2. the published `spell-epic`'s, installed beside the published `spell` (`publishedEpicBin()`)
 * 3. plain `epic`, on the `PATH`
 * - `from`:  where to look from, default the current folder
 */
export function epicBin(from = process.cwd()): string {
  const bin = join(ENGINE, "bin", "epic")
  const found = join(CLI.findCheckout(bin, from), bin)
  if (existsSync(found)) return found
  return publishedEpicBin() ?? "epic"
}

/**
 * The published `spell-epic`'s `bin/epic`, as Node finds the package from the kit `kit`
 * (`npm install spell spell-epic`);  `undefined` when none is installed.
 * - a `spell-epic` installed by hand, for a `spell` whose own `epic/bin/epic` `epicBin()` didn't find
 */
export function publishedEpicBin(kit = CLI.KIT_ROOT): string | undefined {
  try {
    const found = join(
      dirname(createRequire(join(kit, "package.json")).resolve(`${EPIC_PACKAGE}/package.json`)),
      "bin",
      "epic"
    )
    return existsSync(found) ? found : undefined
  } catch {
    return undefined
  }
}

/**
 * `spell epic <args>` (epic `epic-friend` P13):  the epic tool, wherever it is, so `npx spell@next epic init` is the
 * one command a new repo needs.
 * - the nearest `epic/bin/epic`, or an installed `spell-epic`'s (`epicBin()`'s first two):  run under this `node`
 *   - the published `spell` ships its own (epic `epic-engine` P66):  so `npx spell@next epic init` needs nothing more
 *     from npm, where it fetched `spell-epic`, and with it a second `spell`
 * - else `npx -y spell-epic@<spell's version>`:  fetched at the version of the `spell` running, never another
 * - NEVER the `epic` on the `PATH`:  it may be another checkout's, at another version
 * - resolves to its exit code
 */
export function runSpellEpic(args: string[], from = process.cwd()): Promise<number> {
  const bin = epicBin(from)
  if (bin !== "epic") return runEpic(args, bin)
  return runChild("npx", ["-y", `${EPIC_PACKAGE}@${spellVersion()}`, ...args])
}

/** The version of the `spell` running:  its `package.json`'s;  `latest` when it can't be read. */
export function spellVersion(kit = CLI.KIT_ROOT): string {
  try {
    return (createRequire(import.meta.url)(join(kit, "package.json")) as { version?: string }).version ?? "latest"
  } catch {
    return "latest"
  }
}

/** The epic tool's npm package:  `spell-epic`, its bin `epic`. */
const EPIC_PACKAGE = "spell-epic"

/**
 * Run `epic <args>`, with this terminal attached;  resolves to its exit code.
 * - spell-epic's command, which runs ITS code on the caller's checkout's data
 * - `bin`:  which `epic` (`epicBin()`);  a path runs under this `node`, plain `epic` from the `PATH`
 */
export function runEpic(args: string[], bin = epicBin()): Promise<number> {
  return bin === "epic" ? runChild(bin, args) : runChild(process.execPath, [bin, ...args])
}
