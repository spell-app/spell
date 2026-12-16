import { spawn, type ChildProcess } from "child_process"
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { delimiter, dirname, resolve } from "path"
import { fileURLToPath, pathToFileURL } from "url"

import environment from "spell/app/spaces/server/node/environment"
import { P } from "spell/parser/parser"
import { buildTsx } from "spell/parser/spell/node/buildTsx"
import { SP } from "spell/parser/spell"
import { LSP } from "spell/app/lsp"
import { CLI } from "spell/app/cli"

/** cli's own folder, `src/cli/` -- NOT `environment.srcDir`, which is spell's. */
const CLI_SRC_DIR = resolve(fileURLToPath(import.meta.url), "..", "..")

/** Extension of Solid TypeScript (`ts/solid`), which `runCode()` builds before running. */
const TSX = ".tsx"

/** Extension of Python (`py`), which `runCode()` runs under Python -- see `runPython()`. */
const PY = ".py"

/** `spell_core`'s folder, the Python core:  a uv project, spell-parser's `py/core`. */
const SPELL_CORE_PY_DIR = resolve(environment.packageFolder("spell/parser/py"), "core")

/**
 * Run `code`, project `name` compiled to Python, as `python -m spell_core.run` (epic `python-target` P9).
 * - Through `uv`, in `spell_core`'s own project, so its Python and `spell_core` are there.
 * - `projects`:  what it imports, by id:  each a `.py` module's file URL, e.g. `.../cards.py`.
 *   Their folders go on the import path, so `from cards import Card` finds it.
 * - `seed`:  its random numbers start from it, as the javascript's do.
 * - `pauses`:  `false` and a pause doesn't wait, e.g. in the core contract, where only what's printed matters.
 * - `dom`:  when it ends, print what it drew, as the javascript's fake page does (`spell_core.run --page`).
 * - `env`:  more of its environment, e.g. the page server's address and token, for its places (`pageServerEnv()`).
 * - It prints straight to stdout and stderr:  no `RunReport` (nothing is skipped).
 */
async function runPython(
  name: string,
  code: string,
  {
    projects,
    capture,
    seed,
    pauses = true,
    dom = false,
    messages,
    env: more = {}
  }: {
    projects: Record<string, string>
    capture: boolean
    seed?: number
    pauses?: boolean
    dom?: boolean
    messages?: Record<string, string>
    env?: Record<string, string>
  }
): Promise<ChildResult> {
  const folder = mkdtempSync(resolve(tmpdir(), "spell-run-"))
  try {
    const entry = resolve(folder, `${name}.spell${PY}`)
    writeFileSync(entry, code)
    const imports = Object.values(projects).map((url) => dirname(fileURLToPath(url)))
    const args = ["run", "--quiet", "--project", SPELL_CORE_PY_DIR, "python", "-m", "spell_core.run", entry]
    if (seed !== undefined) args.push("--seed", String(seed))
    if (!pauses) args.push("--no-pauses")
    if (dom) args.push("--page")
    // what the core says in the language the program speaks:  a words file of messages alone, as `load_words()` reads one
    if (messages) {
      const words = resolve(folder, `${name}.py.words.json5`)
      writeFileSync(words, JSON.stringify({ types: {}, messages }))
      args.push("--words", words)
    }
    const env = { ...process.env, ...more, PYTHONPATH: [...new Set(imports)].join(delimiter) }
    const stdio: ("ignore" | "pipe" | "inherit")[] = capture
      ? ["ignore", "pipe", "pipe"]
      : ["inherit", "inherit", "inherit"]
    return await collected(spawn("uv", args, { stdio, env }))
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

/**
 * `spell run [project]`:  compile one project and run it under node -- its `print`s show as they happen.
 * - What needs a browser, e.g. `start the game`, is skipped there (see `runProject.ts`),
 *   and the project then opens in a browser instead, until `Ctrl-C`.  See `runInBrowser()`.
 * - `--browser`:  open it in a browser anyway;  `--no-browser`:  never.
 * - `--seed <n>`:  the same random numbers every run, e.g. the same deal -- see `checkSeed()`.
 * - `--target ts | py`:  run as that target compiles it, e.g. Python's web app on Quart -- see `runTarget()`.
 * - Returns the program's exit code.
 */
export async function runCommand(session: CLI.CliSession, args: string[], options: CLI.RunOptions): Promise<number> {
  const resolvedProjects = await session.projects(args)
  if (resolvedProjects.length > 1) throw new CLI.CliError("Run one project at a time -- `spell test` takes several")
  return runProjectAs("run", session, resolvedProjects[0]!, options)
}

/**
 * `spell test [projects...]`:  compile each project, then run each `test ...` function it declares, and report.
 * - `--name <text>`:  only tests whose names contain it, e.g. `deck`.
 * - `--seed <n>`:  the same random numbers every run -- see `checkSeed()`.
 * - `--watch`:  again whenever a project changes -- that's `spell watch --test`, see `watchCommand()`.
 * - Returns `EXIT.ERRORS` if any test failed, or any project didn't compile or load.
 */
export async function testCommand(session: CLI.CliSession, args: string[], options: CLI.TestOptions): Promise<number> {
  if (options.watch) return CLI.watchCommand(session, args, { ...options, test: true })
  let exitCode: number = CLI.EXIT.OK
  for (const resolved of await session.projects(args)) {
    if ((await runProjectAs("test", session, resolved, options)) !== CLI.EXIT.OK) exitCode = CLI.EXIT.ERRORS
  }
  return exitCode
}

/**
 * Compile `resolved`'s project and run it -- or its tests -- in a fresh node process, `runProject.ts`.
 * - Its compiled javascript goes to a temp file:  running writes nothing into the project.
 *   Projects it imports need their `<Project>.spell.js`, compiling any which have none.
 * - Errors in the spell are listed, but it runs anyway:  a line which doesn't parse compiles to a comment.
 * - The child shares our terminal, so its output streams straight through.
 * - Returns the child's exit code.
 */
async function runProjectAs(
  mode: CLI.RunSpec["mode"],
  session: CLI.CliSession,
  resolved: CLI.ResolvedProject,
  options: CLI.TestOptions & CLI.RunOptions
): Promise<number> {
  checkSeed(options.seed)
  const project = resolved.kind === "file" ? resolved.file.project : resolved.project
  // `--target ts | py`:  run as that target compiles it -- see `runTarget()`
  const target = mode === "run" ? CLI.targetNamed((options as CLI.RunOptions).target) : undefined
  const status = new CLI.StatusReporter(session.isInteractive)
  const row = status.start(`Compiling ${project.projectId}`)
  let problems: CLI.Problem[]
  try {
    await session.compileImports(project, status)
    await project.compile(undefined, { save: false, targets: target ? [target.name] : undefined })
    problems = session.report(status, row, project)
  } catch (error) {
    status.done(row, "failed", error instanceof Error ? error.message : String(error))
    return CLI.EXIT.ERRORS
  } finally {
    // a clean compile is just progress:  clear it off, so the program's output stands alone
    status.finish({ clear: status.rows.every((it) => it.state === "ok") })
  }

  if (target) {
    const exitCode = await CLI.runTarget(session, project, target, options)
    return problems.length && exitCode === CLI.EXIT.OK ? CLI.EXIT.ERRORS : exitCode
  }
  const { exitCode, skipped } = await runCompiled(mode, project, options)
  const wantsBrowser = mode === "run" && options.browser !== false && (options.browser || skipped.length > 0)
  if (wantsBrowser && exitCode === CLI.EXIT.OK) return CLI.runInBrowser(session, project)
  return problems.length && exitCode === CLI.EXIT.OK ? CLI.EXIT.ERRORS : exitCode
}

/**
 * Throw if `seed`, from `--seed`, isn't a whole number from 1 to 2,147,483,646:
 * the seeds `core.seedRandom()` gives a stream of random numbers for.
 * - Left out is fine:  random, as in a browser.
 */
function checkSeed(seed: number | undefined): void {
  if (seed === undefined || (Number.isInteger(seed) && seed >= 1 && seed <= LARGEST_SEED)) return
  throw new CLI.CliError(`--seed takes a whole number from 1 to ${LARGEST_SEED}, not ${seed}`)
}

/**
 * Each place's deployment named `deployment`:  `SP.SpellProject.deploymentsPicked()`, the page server's way too;
 * `deployment` picked by `SP.SpellProject.deploymentToRun()`, production's when none is named.
 * - throws `CliError` for a deployment no place in the project's file has (`SP.UnlistedDeploymentError`), in its words
 */
function deploymentsPicked(project: SP.SpellProject, deployment: string): NonNullable<CLI.RunSpec["deployments"]> {
  try {
    return project.deploymentsPicked(deployment)
  } catch (error) {
    if (error instanceof SP.UnlistedDeploymentError) throw new CLI.CliError(error.message)
    throw error
  }
}

/** The largest seed `core.seedRandom()` takes:  one under its generator's modulus, 2 ** 31 - 1. */
const LARGEST_SEED = 2147483646

/**
 * Run `project`, or its tests, as last compiled (its `outputFile.contents`),
 * in `runProject.ts`, a fresh node process.  See `runProjectAs()`.
 * - Its javascript goes to a temp file, removed after.
 * - `capture`:  collect the child's output, rather than streaming it to our terminal -- e.g. for `spell watch --test`.
 * - `reports`:  for `test`, how each test went too (`ChildResult.tests`), for the lines its failures are on
 * - Resolves to its exit code;  with `capture`, what it wrote -- see `ChildResult`;
 *   and, for `run`, what it skipped which needs a browser -- see `CLI.RunReport`.
 */
export async function runCompiled(
  mode: CLI.RunSpec["mode"],
  project: SP.SpellProject,
  options: CLI.TestOptions,
  { capture = false, reports = false }: { capture?: boolean; reports?: boolean } = {}
): Promise<ChildResult> {
  const name = project.projectName ?? project.projectId
  const code = project.outputFile.contents ?? ""
  // in the language it speaks:  its app's file's, else its first file's (`SP.SpellDeclarations.speakingFirst()`)
  const messages = SP.SpellWords.messagesFor(project.wordsLanguages[0]!)
  const sourceMap = project.sourceMapFileFor(SP.targetFor(SP.RUNNING_TARGET)).contents ?? undefined
  const deployment = SP.SpellProject.deploymentToRun(
    project.contents?.places,
    (options as CLI.RunOptions).deployment ?? (process.env[SP.DEPLOYMENT_VARIABLE] || undefined)
  )
  const deployments = deployment === undefined ? undefined : deploymentsPicked(project, deployment)
  return runCode(mode, name, code, {
    ...options,
    ...(deployments && { deployments }),
    deployment: deployment ?? "",
    projects: importedOutputs(project),
    natives: nativeFilesOf(project, "js"),
    capture,
    messages,
    reports,
    sourceMap
  })
}

/**
 * Run `code`, project `name` compiled for any target, in `runProject.ts` -- see `runCompiled()`.
 * - `extension`:  of the temp file it runs from, `.mjs`.
 *   A `.tsx` (the `ts/solid` target's Solid TypeScript) is built first, to a `.mjs`:
 *   its decorators lowered and its JSX compiled by Solid's compiler -- see `buildTsx()`.
 * - `projects`:  what it imports, by id -- see `importedOutputs()`.
 * - `dom`:  in a fake page, printing what it draws -- see `CLI.RunSpec`.
 * - `seed`:  its random numbers start from it -- see `CLI.RunSpec`.
 * - `pauses`:  `false`, a pause doesn't wait -- Python only, so far (`runPython()`).
 * - `messages`:  what the core says, in the language the program speaks, e.g. a test's lines -- see `CLI.RunSpec`.
 * - `env`:  more of its environment -- Python only, so far (`runPython()`).
 * - `offline`:  no server is ever asked -- see `CLI.RunSpec`.  Javascript only, so far.
 * - A `.py` (the `py` target's Python) runs under Python instead -- see `runPython()`.
 * - Used by the core contract test, `contract.test.ts`, to run each target's code the same way.
 */
export async function runCode(
  mode: CLI.RunSpec["mode"],
  name: string,
  code: string,
  {
    extension = ".mjs",
    projects = {},
    natives,
    capture = false,
    dom,
    pauses,
    messages,
    reports,
    sourceMap,
    env,
    offline,
    deployments,
    deployment,
    ...options
  }: CLI.TestOptions & {
    extension?: string
    projects?: Record<string, string>
    /** the code files its Spell calls (`call native`), by module -- see `nativeFilesOf()` */
    natives?: Record<string, string>
    capture?: boolean
    dom?: boolean
    pauses?: boolean
    messages?: Record<string, string>
    reports?: boolean
    /** the program's source map (its `.spell.js.map`):  inlined into the temp file, so a stack names spell lines */
    sourceMap?: string
    env?: Record<string, string>
    offline?: boolean
    /** each place's deployment picked for this run, by the place's name -- see `CLI.RunSpec` */
    deployments?: CLI.RunSpec["deployments"]
    /** the name of the deployment picked for this run, `""` for none -- see `CLI.RunSpec` */
    deployment?: string
  } = {}
): Promise<ChildResult> {
  if (extension === PY) {
    return runPython(name, code, { projects, capture, seed: options.seed, pauses, dom, messages, env })
  }
  const folder = mkdtempSync(resolve(tmpdir(), "spell-run-"))
  try {
    // the map beside a compiled file isn't beside this temp one;  a built TypeScript file's lines are its own
    code = P.SourceMarks.inline(code, extension === TSX ? undefined : sourceMap)
    if (extension === TSX) {
      code = await buildTsx(code, { filename: `${name}.spell${TSX}` })
      extension = ".mjs"
    }
    const entry = resolve(folder, `${name}.spell${extension}`)
    writeFileSync(entry, code)
    const spec: CLI.RunSpec = {
      mode,
      name,
      entry: pathToFileURL(entry).href,
      projects,
      ...(natives && { natives }),
      core: pathToFileURL(sourceOrBuilt(resolve(environment.coreDir, "index.ts"))).href,
      verbose: options.verbose,
      filter: options.name,
      dom,
      seed: options.seed,
      messages,
      reports,
      offline,
      ...(deployments && { deployments }),
      ...(deployment !== undefined && { deployment })
    }
    return await runChild(spec, capture)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

/**
 * How a `runProject.ts` child went -- see `runCompiled()`.
 * - `output`:  what it wrote to stdout and stderr, together, in the order it wrote them
 * - `stdout`:  only what it wrote to stdout, the program's own output:
 *   e.g. for the core contract, which compares only this.
 *   A dump of a thing (`print the card`) goes to stderr, see `SC.SpellConsole.printDump()`.
 * - `stderr`:  only what it wrote to stderr:  warnings, errors, dumps
 * - The three are empty without `capture`.
 * - `tests`:  how each test went, when asked for (`runCompiled()`'s `reports`)
 */
export type ChildResult = {
  exitCode: number
  output: string
  stdout: string
  stderr: string
  skipped: string[]
  tests?: LSP.TestReport[]
}

/**
 * URL of the compiled javascript of each project `project` imports -- and what THEY import -- by id.
 * - For the child's `@spell/project/<id>` imports -- see `hooks.mjs` -- and `runInBrowser()`.
 */
export function importedOutputs(
  project: SP.SpellProject,
  outputs: Record<string, string> = {}
): Record<string, string> {
  for (const imported of LSP.ScopeExplorer.importedProjects(project)) {
    if (outputs[imported.projectId]) continue
    outputs[imported.projectId] = pathToFileURL(imported.outputFile.location.serverPath).href
    importedOutputs(imported, outputs)
  }
  return outputs
}

/**
 * The code files `project`'s Spell calls with `call native`, and those of each project it imports, in `language`:
 * by the module compiled code imports each as, each its file's URL.
 * - javascript:  `@spell/native/owen@spell/clipboard/clipboard.ts` => `file:///.../clipboard.ts`
 * - Python:  the same key, its `.py` file's URL:  its folder goes on Python's import path
 */
export function nativeFilesOf(
  project: SP.SpellProject,
  language: "js" | "py",
  found: Record<string, string> = {},
  seen = new Set<string>()
): Record<string, string> {
  if (seen.has(project.projectId)) return found
  seen.add(project.projectId)
  for (const { file } of project.codeFiles) {
    const path = file.location.filePath ?? ""
    if (SP.NativeCode.languageOf(path) !== language) continue
    found[SP.NativeCode.moduleFor(project.projectId, path)] = pathToFileURL(file.location.serverPath).href
  }
  for (const imported of LSP.ScopeExplorer.importedProjects(project)) nativeFilesOf(imported, language, found, seen)
  return found
}

/**
 * Run `runProject.ts` for `spec` in a child node process, sharing our terminal,
 * or, with `capture`, collecting its output.
 * - Resolves to its exit code, what it captured, and what it skipped.
 * - `run` gets an IPC channel, for its `CLI.RunReport`.
 * - `tsx` compiles the runner and spell's runtime with spell-app's `tsconfig.node.json` (standard decorators lowered,
 *   Ink's JSX), whatever the current folder.
 * - NOTE: `--verbose` reaches the child as `spec.verbose`:  ITS console isn't guarded, see `consoleGuard.ts`.
 */
function runChild(spec: CLI.RunSpec, capture: boolean): Promise<ChildResult> {
  const runner = resolve(CLI_SRC_DIR, "runner")
  const args = [
    // node 26's DEP0205 isn't the program's output:  tsx 4.20 and `hooks.mjs` call `module.register()`, and tsx 4.23,
    // which calls `module.registerHooks()`, breaks the kit's package-name folder imports (epic `old-console-redo` I8)
    "--disable-warning=DEP0205",
    // no page, so no page's storage:  node 25+ has a `sessionStorage` of its own, which made each run a new guest
    // (`personOnThisPage()`:  under `spell run`, the one guest, so a run comes out the same each time)
    "--no-experimental-webstorage",
    "--import",
    import.meta.resolve("spell/toolchain/tsx"),
    "--import",
    pathToFileURL(resolve(runner, "hooks.mjs")).href,
    sourceOrBuilt(resolve(runner, "runProject.ts"))
  ]
  // the checkout's settings;  the published package has none, and nothing to compile but the project
  const tsconfig = resolve(CLI_SRC_DIR, "..", "..", "tsconfig.node.json")
  const env = {
    ...process.env,
    SPELL_RUN: JSON.stringify(spec),
    ...(existsSync(tsconfig) && { TSX_TSCONFIG_PATH: tsconfig })
  }
  const stdio: ("ignore" | "pipe" | "inherit" | "ipc")[] = capture
    ? ["ignore", "pipe", "pipe"]
    : ["inherit", "inherit", "inherit"]
  if (spec.mode === "run" || spec.reports) stdio.push("ipc")
  return collected(spawn(process.execPath, args, { stdio, env }))
}

/**
 * `file` (a `.ts` source) as it is in the checkout, else its built `.js`:  the published `spell` ships only that
 * (`dist/app/cli/runner/runProject.js`;  epic `repo-split` P22).
 */
function sourceOrBuilt(file: string): string {
  return existsSync(file) ? file : file.replace(/\.ts$/, ".js")
}

/** What `child` writes -- see `ChildResult` -- once it exits;  what it skipped, if it says (`CLI.RunReport`). */
function collected(child: ChildProcess): Promise<ChildResult> {
  return new Promise((done) => {
    let output = ""
    let stdout = ""
    let stderr = ""
    let skipped: string[] = []
    let tests: LSP.TestReport[] | undefined
    child.stdout?.on("data", (data) => {
      output += data
      stdout += data
    })
    child.stderr?.on("data", (data) => {
      output += data
      stderr += data
    })
    child.on("message", (report: CLI.RunReport | CLI.TestsReport) => {
      if ("skipped" in report) skipped = report.skipped
      if ("tests" in report) tests = report.tests
    })
    child.on("exit", (code, signal) =>
      done({ exitCode: code ?? (signal ? 130 : CLI.EXIT.ERRORS), output, stdout, stderr, skipped, tests })
    )
    child.on("error", (error) =>
      done({
        exitCode: CLI.EXIT.ERRORS,
        output: output + error.message,
        stdout,
        stderr: stderr + error.message,
        skipped
      })
    )
  })
}
