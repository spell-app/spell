/**
 * `spell run <project> --target ts | py`:  a project run as another target compiles it, not as javascript
 * (epic `python-target`, closing T4:  `spell run` ran only javascript).
 * - `--target js` (or none):  as before, `runCommand()`'s own path.
 * - `--target ts`:  the Solid TypeScript (`ts/solid`), built and run under node, as the core contract runs it:
 *   its `print`s and tests in the terminal.
 *   - One that draws can't open in a browser yet:  the page runner points only `@spell/core` at its own copy,
 *     and the build imports Solid too (`solid-js`, `@solidjs/web`).  It says so, and runs what it can.
 * - `--target py`:  the Python (`py`):
 *   - one that draws is served as its web app on Quart (`<Project>.app.py`), and opens in a browser, until `Ctrl-C`
 *   - one that doesn't runs in the terminal, as `python -m spell_core.run`
 * - Nothing is written into the project:  every file goes in a temp folder, removed after.
 */
import { spawn, spawnSync, type ChildProcess } from "child_process"
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { basename, join, resolve } from "path"
import { fileURLToPath, pathToFileURL } from "url"

import { waitUntil } from "spell/util/timing"
import { SRV } from "spell/server"
import { pageServerRoot } from "spell/server/page/settings"
import environment from "spell/app/spaces/server/node/environment"
import { P } from "spell/parser/parser"
import { buildTsx, codeFileBundledSync, importsByPath } from "spell/parser/spell/node/buildTsx"
import { SP } from "spell/parser/spell"
import { PY } from "spell/parser/py"
import { LSP } from "spell/app/lsp"
import { CLI } from "spell/app/cli"

/** `--target`'s short names, e.g. `ts`:  each target's full name, `ts/solid`. */
const SHORT_NAMES: Record<string, string> = { js: "js/solid", ts: "ts/solid", py: "py" }

/** `app`, whose `yarn build:page` builds the page side a Python app's page loads:  `dist-page/`. */
const APP_DIR = resolve(environment.packagesDir, "app")

/** `spell_quart`'s uv project, which serves a Python app:  Python's web server, in spaces. */
const SPELL_QUART_DIR = resolve(environment.repoDir, "src", "spaces", "server", "py")

/**
 * The target `--target name` asks for:  `js`, `ts` or `py`, or a target's full name (`ts/solid`).
 * - `undefined` for none, or javascript:  `spell run`'s own path.
 * - throws `CLI.CliError` for a name no target has, or one that doesn't run, e.g. a library (`ts/lib`).
 */
export function targetNamed(name: string | undefined): SP.Target | undefined {
  if (name === undefined) return undefined
  const target = SP.TARGETS[SHORT_NAMES[name] ?? name]
  if (!target) throw new CLI.CliError(`--target takes js, ts or py, not "${name}"`)
  if (target.can.run === false) {
    throw new CLI.CliError(`"${target.name}" doesn't run:  it's compiled for other code to import (\`spell compile\`)`)
  }
  return target.name === SP.RUNNING_TARGET ? undefined : target
}

/**
 * Run `project`, compiled for `target` (`project.compile()` with it, just now):  see the file's docs.
 * - Returns the exit code.
 */
export async function runTarget(
  session: CLI.CliSession,
  project: SP.SpellProject,
  target: SP.Target,
  options: CLI.RunOptions
): Promise<number> {
  const name = project.projectName ?? project.projectId
  const folder = mkdtempSync(resolve(tmpdir(), "spell-run-"))
  try {
    const imports = await writeImports(project, target, folder)
    if (target.appSuffix && project.elementsFileFor(target)?.contents && options.browser !== false) {
      return await serveApp(session, project, target, folder, imports, options)
    }
    const extension = target.suffix.slice(target.suffix.lastIndexOf("."))
    const code = project.outputFileFor(target).contents ?? ""
    const projects = Object.fromEntries(Object.entries(imports).map(([id, it]) => [id, it.url]))
    // the code files its Spell calls (`call native`):  javascript's by module;  Python's folders on its import path
    const natives = CLI.nativeFilesOf(project, target.writer.nativeLanguage)
    if (target.writer.nativeLanguage === "py") Object.assign(projects, natives)
    const sourceMap = project.sourceMapFileFor(target).contents ?? undefined
    const env = pageServerEnv()
    const { exitCode, skipped } = await CLI.runCode("run", name, code, {
      ...options,
      extension,
      projects,
      natives,
      sourceMap,
      env
    })
    // what needed a browser, e.g. `start the game`:  skipped under node
    if (skipped.length && options.browser !== false) {
      session.err(`${name} draws:  its ${target.name} can't open in a browser yet -- \`--target js\` (or none) does`)
    }
    return exitCode
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

/**
 * One project a program imports, as written beside it for a target -- see `writeImports()`.
 * - `file`:  its code's file name, in that folder, e.g. `counter.py`
 * - `url`:  that file's URL
 * - `module`:  the module the program's drawing half imports it as, e.g. `@spell/project/@spell/test/counter`
 * - `elements`:  its drawing half's file name, in that folder, if it draws, e.g. `counter.elements.spell.js`
 */
export type WrittenImport = { file: string; url: string; module: string; elements?: string }

/**
 * SIDE EFFECT:  each project `project` imports, and each they import,
 * compiled for `target` and written into `folder`, as its code imports it.  Returns them by project id.
 * - Python:  a module of the project's name, `counter.py`, beside the program:  `from counter import Counter`;
 *   and its drawing half, `counter.elements.spell.js`, which the app serves.
 * - TypeScript:  built (`buildTsx()`) to `<Project>.spell.mjs`.
 * - `spell run --target` writes them into its temp folder;
 *   `spell compile` writes Python's into the program's build folder (`importsBeside()`).
 */
export async function writeImports(
  project: SP.SpellProject,
  target: SP.Target,
  folder: string,
  written: Record<string, WrittenImport> = {}
): Promise<Record<string, WrittenImport>> {
  for (const imported of LSP.ScopeExplorer.importedProjects(project)) {
    if (written[imported.projectId]) continue
    await imported.compile(undefined, { save: false, targets: [target.name] })
    const module = `${SP.SPELL_PROJECT_MODULE}${imported.projectId}`
    const name = imported.projectName ?? imported.projectId
    let code = imported.outputFileFor(target).contents ?? ""
    let file: string
    if (importsBeside(target)) file = `${PY.PyWriter.projectModule(module)}.py`
    else {
      code = await buildTsx(code, { filename: `${name}${target.suffix}` })
      file = `${name}.spell.mjs`
    }
    writeFileSync(join(folder, file), code)
    const entry: WrittenImport = { file, url: pathToFileURL(join(folder, file)).href, module }
    const elements = imported.elementsFileFor(target)?.contents
    if (elements && target.elementsSuffix) {
      entry.elements = `${PY.PyWriter.projectModule(module)}${target.elementsSuffix}`
      writeFileSync(join(folder, entry.elements), elements)
    }
    written[imported.projectId] = entry
    await writeImports(imported, target, folder, written)
  }
  return written
}

/**
 * SIDE EFFECT:  the code files `project`'s Spell calls (`call native`) in `language`, written into `folder`
 * (epic `from-console` P10):  `clipboard.py` beside the program, so `from clipboard import copy_text` finds it.
 * - Those of the projects it imports too (`CLI.nativeFilesOf()`).
 * - Returns each one's text, by its file name.
 * - A javascript or TypeScript one that imports another file by a relative path is written bundled with it, as the
 *   page server serves it (`codeFileAsJavascript()`):  the files it imports aren't written beside it.
 * - `spell compile --target py` writes them into the build folder;  `spell run --target py`'s web app into its temp folder.
 */
export function writeCodeFilesBeside(
  project: SP.SpellProject,
  language: P.NativeLanguage,
  folder: string
): Record<string, string> {
  const written: Record<string, string> = {}
  for (const url of Object.values(CLI.nativeFilesOf(project, language))) {
    const source = fileURLToPath(url)
    const file = basename(source)
    const code = readFileSync(source, "utf8")
    written[file] = language === "js" && importsByPath(code) ? codeFileBundledSync(code, source) : code
    writeFileSync(join(folder, file), written[file])
  }
  return written
}

/**
 * Does `target`'s code import other projects from files beside it?
 * - Python does, `from counter import Counter`:  so compiling writes each one there too (`writeImports()`).
 * - javascript and TypeScript import them by module name, `@spell/project/...`, which a runner or `tsc` resolves.
 */
export function importsBeside(target: SP.Target): boolean {
  return target.name === "py"
}

/**
 * Serve `project`'s web app (`target.appSuffix`, Python's on Quart) from `folder`, open it in a browser,
 * and wait for `Ctrl-C`.
 * - Writes the program, its drawing half, its code files (`clipboard.py`) and its app into `folder`,
 *   beside its imports.
 * - Builds the page side first if it's missing or older than what it's built from (`ensurePageBuilt()`).
 * - `--seed`:  every visitor is dealt the same game (`$SPELL_SEED`).
 * - Returns the exit code.
 */
async function serveApp(
  session: CLI.CliSession,
  project: SP.SpellProject,
  target: SP.Target,
  folder: string,
  imports: Record<string, WrittenImport>,
  options: CLI.RunOptions
): Promise<number> {
  const name = project.projectName ?? project.projectId
  const program = `${name}${target.suffix}`
  const elements = `${name}${target.elementsSuffix}`
  writeFileSync(join(folder, program), project.outputFileFor(target).contents ?? "")
  writeFileSync(join(folder, elements), project.elementsFileFor(target)?.contents ?? "")
  writeCodeFilesBeside(project, target.writer.nativeLanguage, folder)
  const projects = Object.fromEntries(
    Object.values(imports).flatMap((it) => (it.elements ? [[it.module, it.elements]] : []))
  )
  const app = join(folder, `${name}${target.appSuffix}`)
  writeFileSync(app, PY.quartApp({ projectName: name, program, elements, outputs: ".", projects }))
  await ensurePageBuilt(session)

  const port = await SRV.freePort()
  const url = `http://${SRV.LOCALHOST}:${port}/`
  const env = {
    ...process.env,
    ...pageServerEnv(),
    PORT: String(port),
    ...(options.seed !== undefined && { SPELL_SEED: String(options.seed) })
  }
  const child = spawn("uv", ["run", "--quiet", "--project", SPELL_QUART_DIR, "python", app], { env, stdio: "inherit" })
  try {
    if (!(await answers(url, child))) {
      session.err(`${name}'s app never answered at ${url}`)
      return CLI.EXIT.ERRORS
    }
    session.out(url)
    session.err(`${name} shows a UI:  running it in Python at ${url} -- Ctrl-C to stop`)
    SRV.openBrowser(url)
    return await untilDone(child)
  } finally {
    if (child.exitCode === null) child.kill()
  }
}

/** Does `url` answer, within 30 seconds, while `child` runs? */
async function answers(url: string, child: ChildProcess): Promise<boolean> {
  // Until it answers or `child` ends, looking every 0.5s;  gives up after 30s
  const found = await waitUntil(
    async () => {
      if (child.exitCode !== null) return "ended"
      try {
        return (await fetch(url)).ok && "answers"
      } catch {
        return undefined // not up yet
      }
    },
    { timeout: 30, every: 0.5 }
  )
  return found === "answers"
}

/** Wait for `Ctrl-C` (stopping `child`), or for `child` to end by itself:  the exit code. */
function untilDone(child: ChildProcess): Promise<number> {
  return new Promise((done) => {
    const stop = () => child.kill("SIGINT")
    process.once("SIGINT", stop)
    process.once("SIGTERM", stop)
    child.once("exit", (code, signal) => {
      process.off("SIGINT", stop)
      process.off("SIGTERM", stop)
      done(signal || code === 0 ? CLI.EXIT.OK : CLI.EXIT.ERRORS)
    })
  })
}

/**
 * Build the page side a Python app's page loads (`yarn build:page` in `app`, `dist-page/`),
 * when it's missing or older than the newest file it's built from:  the core, Spell UI, the app's runner.
 * - A few seconds;  shown as a status row.
 * - Throws `CLI.CliError` with the build's last lines if it fails.
 */
async function ensurePageBuilt(session: CLI.CliSession): Promise<void> {
  const built = resolve(APP_DIR, "dist-page", "spell-page.js")
  const sources = [
    environment.coreDir,
    join(environment.packageFolder("spell-ui"), "src"),
    resolve(environment.repoDir, "src", "app", "runner")
  ]
  if (existsSync(built) && statSync(built).mtimeMs >= Math.max(...sources.map(newestIn))) return
  const status = new CLI.StatusReporter(session.isInteractive)
  const row = status.start("Building the page side for the browser (yarn build:page)")
  try {
    const { status: code, stdout, stderr } = spawnSync("yarn", ["build:page"], { cwd: APP_DIR, encoding: "utf8" })
    if (code !== 0) {
      status.done(row, "failed")
      const output = `${stdout}${stderr}`.trim().split("\n").slice(-8).join("\n")
      throw new CLI.CliError(`yarn build:page failed:\n${output}`)
    }
    status.done(row, "ok", session.relative(resolve(APP_DIR, "dist-page")))
  } finally {
    status.finish()
  }
}

/** When the newest file under `folder` last changed (ms), `node_modules` left out. */
function newestIn(folder: string): number {
  let newest = 0
  for (const entry of readdirSync(folder, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile() || entry.parentPath.includes("node_modules")) continue
    newest = Math.max(newest, statSync(join(entry.parentPath, entry.name)).mtimeMs)
  }
  return newest
}

/**
 * Where a Python program finds the page server, for its places (epic `data` P40):
 * a data folder or a sheet on the server is read and written through its place routes, as a browser's page does.
 * - `SPELL_SERVER_URL`:  this checkout's running page server, `http://127.0.0.1:4747`
 * - `SPELL_SERVER_TOKEN`:  its write token, which the page server keeps beside its pid file for this machine's
 *   person (`SRV.PidFile.readToken()`), as the editor's dev server is handed it
 * - Either one already set in the environment wins:  a program pointed at another server.
 * - No page server running:  neither;  the program says why it can't reach its places, if it has any.
 */
export function pageServerEnv(): Record<string, string> {
  // the page server of the spaces this runs in (`SPELL_SPACES_DIR`):  a project's has its own
  const pidFile = SRV.PidFile.forPageServer(pageServerRoot(environment.repoDir), environment.spellSpacesDir)
  const info = pidFile.read()
  const token = pidFile.readToken()
  if (!info || token === undefined) return {}
  return {
    SPELL_SERVER_URL: process.env.SPELL_SERVER_URL ?? `http://${SRV.LOCALHOST}:${info.port}`,
    SPELL_SERVER_TOKEN: process.env.SPELL_SERVER_TOKEN ?? token
  }
}
