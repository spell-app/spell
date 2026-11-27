/**
 * "Run Project":  runs a spell project in a webview beside its code, re-running each time the project compiles.
 * - The webview's code is `app`'s runner bundle (`yarn build:runner` => `dist-runner/`,
 *   from `src/app/runner/`), with Lato straight from its `static/`.
 * - Server compiles, NOT us:  `spell/compileProject`, answered by `spell/projectCompiled` with the javascript.
 * - Also re-runs when the project's `<Project>.spell.js` changes on disk, e.g. compiled by the web app.
 * - Sends its words with each run, `<Project>.en.js` beside its source:  the Thing Explorer's labels,
 *   and what the core says as it runs, e.g. its tests' lines, in the program's language.
 * - Runs the project's tests (the Run Tests command, the panel's own button, and after a run that starts no app),
 *   and shows each failed check in the editor, on its line:  `spell/testDiagnostics` -- see `showTestResults()`.
 * - Sends the compiled javascript of each project it imports, when the runner asks (`loadImport`):
 *   the server's `spell/compiledImport`.
 * - Sends the javascript of each code file it calls (`call native`), when the runner asks (`loadNative`):
 *   the server's `spell/codeFile`, which takes its types out.
 * - Sends a site's own theme file, `shop.theme.json5` beside its Spell, when the runner asks (`loadThemeFile`):
 *   the webview has no page server to fetch it from.
 */
import { existsSync, mkdirSync } from "fs"
import JSON5 from "json5"
import { resolve, sep } from "path"
import * as vscode from "vscode"
import type { Diagnostic, LanguageClient } from "vscode-languageclient/node"

/****************
 * ### `RunnerPanel`
 * One webview per project, keyed by project id.
 * - Webview says `ready`, or Restart is pressed:  ask the server to compile.
 * - Every `spell/projectCompiled` for its project:  post `run` to the webview, with the javascript.
 * - Saving one of the project's spell files compiles too, unless `spell.compileOnSave` already does.
 * - So does saving one of its code files (`call native`'s `clipboard.ts`):  the run asks for it afresh.
 * - `<Project>.spell.js` changing on disk runs it too, unless it has parse errors -- see `compiledChanged()`.
 * - A failed compile sends nothing, so the last good app keeps running.
 * - Runs the same javascript only ONCE, unless asked to -- a compile both notifies AND rewrites the file.
 * - Remembers how the runner shows the project (console, tab, Type Explorer)
 *   in the project's `settings.json5`, and sends it back on `ready`.  See `readSettings()`.
 ****************/
export class RunnerPanel {
  /**
   * The editor languages a spell source file is:  one, for both its shapes (epic `language` P40).
   */
  static readonly LANGUAGES: readonly string[] = ["spell"]

  /** Is `document` a spell source file -- see `LANGUAGES`? */
  static isSpellDocument(document: vscode.TextDocument | undefined): document is vscode.TextDocument {
    return !!document && RunnerPanel.LANGUAGES.includes(document.languageId)
  }

  /** Open panels, by project id. */
  static panels = new Map<string, RunnerPanel>()

  /** Client for the language server. */
  declare client: LanguageClient
  /** Webview panel we draw in. */
  declare panel: vscode.WebviewPanel
  /** Project id, as `LSP.ProjectInfo.project`. */
  declare project: string
  /** One of the project's spell files, to name the project in requests. */
  declare uri: string
  /** The project's folder, `ProjectInfo.folderUri`:  a code file saved inside it runs the project again. */
  declare folderUri: string
  /** The project's `settings.json5`, beside its project file -- see `readSettings()`. */
  declare settingsUri: vscode.Uri
  /** The project's words, `<Project>.en.js`, beside its spell files, one per language -- see `sendWords()`. */
  declare wordsUris: vscode.Uri[]
  /** Its settings, as last read or saved. */
  #settings: ProjectSettings = {}
  /** Pending write of `#settings` -- see `saveSettings()`. */
  #settingsTimer: ReturnType<typeof setTimeout> | undefined
  /** Javascript we last ran -- see `run()`. */
  #lastRun: string | undefined
  /** Run the next `spell/projectCompiled` even if it's what we last ran:  Restart, or the webview is new. */
  #forceRun = false
  /** Run the tests after the next run:  Run Tests asked for them before the webview ran anything. */
  #testsOnRun = false

  /**
   * Each failed check of the last test run, on its line:  a set of their own, `spell tests`,
   * so the language server's diagnostics, sent after every edit, leave them be.
   * - Cleared for a file when it's edited, and replaced by the next test run.
   */
  static testDiagnostics: vscode.DiagnosticCollection

  constructor(client: LanguageClient, repoRoot: string, info: ProjectInfo, uri: string) {
    this.client = client
    this.project = info.project
    this.uri = uri
    this.folderUri = info.folderUri
    this.settingsUri = vscode.Uri.joinPath(vscode.Uri.parse(info.folderUri), SETTINGS_FILE)
    this.wordsUris = info.wordsUris.map((uri) => vscode.Uri.parse(uri))
    const runner = vscode.Uri.file(resolve(repoRoot, "app/dist-runner"))
    const statics = vscode.Uri.file(resolve(repoRoot, "app/static"))
    this.panel = vscode.window.createWebviewPanel(
      "spell.runner",
      `Run ${info.project.split("/").pop()}`,
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      { enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [runner, statics] }
    )
    this.panel.webview.html = RunnerPanel.html(this.panel.webview, runner, statics)
    this.panel.webview.onDidReceiveMessage((message: FromRunnerMessage) => {
      if (message.type === "ready") {
        void this.readSettings().then((settings) => {
          this.post({ type: "settings", settings })
          void this.compile()
        })
      } else if (message.type === "restart") void this.compile()
      else if (message.type === "saveSettings") this.saveSettings(message.settings)
      else if (message.type === "details") void this.sendDetails(message.path)
      else if (message.type === "refreshScopes") void this.sendScopes()
      else if (message.type === "open") void RunnerPanel.open(message.href)
      else if (message.type === "setDescription") void this.setDescription(message)
      else if (message.type === "loadImport") void this.sendImport(message.projectId)
      else if (message.type === "loadNative") void this.sendNative(message.module)
      else if (message.type === "loadThemeFile") void this.sendThemeFile(message.fileName)
      else if (message.type === "testResults") void this.showTestResults(message.tests)
    })
    const watcher = RunnerPanel.watch(vscode.Uri.parse(info.compiledUri))
    watcher.onDidChange((uri) => void this.compiledChanged(uri))
    watcher.onDidCreate((uri) => void this.compiledChanged(uri))
    this.panel.onDidDispose(() => {
      watcher.dispose()
      RunnerPanel.panels.delete(this.project)
    })
    RunnerPanel.panels.set(this.project, this)
  }

  /**
   * Set up "Run Project" -- call once, from `activate()`, before the client starts.
   * - SIDE EFFECT: registers the `spell.runProject` command, and listeners for compiles and saves.
   */
  static register(context: vscode.ExtensionContext, client: LanguageClient, repoRoot: string): void {
    RunnerPanel.testDiagnostics = vscode.languages.createDiagnosticCollection(TEST_DIAGNOSTICS)
    context.subscriptions.push(
      RunnerPanel.testDiagnostics,
      vscode.commands.registerCommand("spell.runProject", () => RunnerPanel.show(client, repoRoot)),
      vscode.commands.registerCommand("spell.runTests", () => RunnerPanel.runTests(client, repoRoot)),
      // an edit may fix it, or move its line:  the next test run says
      vscode.workspace.onDidChangeTextDocument(({ document, contentChanges }) => {
        if (RunnerPanel.isSpellDocument(document) && contentChanges.length)
          RunnerPanel.testDiagnostics.delete(document.uri)
      }),
      client.onNotification("spell/projectCompiled", ({ project, compiled }: ProjectCompiled) => {
        const panel = RunnerPanel.panels.get(project)
        panel?.run(compiled, panel.#forceRun)
      }),
      vscode.workspace.onDidSaveTextDocument((document) => RunnerPanel.saved(client, document))
    )
  }

  /**
   * Run the active spell file's project beside it, or bring its panel forward if it's already running.
   * - Answers its panel, and whether it's new;  `undefined`, saying why, if it can't run.
   */
  static async show(
    client: LanguageClient,
    repoRoot: string
  ): Promise<{ panel: RunnerPanel; isNew: boolean } | undefined> {
    const document = vscode.window.activeTextEditor?.document
    if (!RunnerPanel.isSpellDocument(document)) return undefined
    const spellApp = resolve(repoRoot, "app")
    if (!existsSync(resolve(spellApp, "dist-runner/runner.js"))) {
      void vscode.window.showErrorMessage(`Spell:  no runner bundle.  Run \`yarn build:runner\` in '${spellApp}'.`)
      return undefined
    }
    const uri = document.uri.toString()
    const info = await client.sendRequest<ProjectInfo | null>("spell/project", { uri })
    if (!info) {
      void vscode.window.showErrorMessage("Spell:  this file isn't in a spell project.")
      return undefined
    }
    const open = RunnerPanel.panels.get(info.project)
    if (open) {
      open.panel.reveal(undefined, true)
      return { panel: open, isNew: false }
    }
    return { panel: new RunnerPanel(client, repoRoot, info, uri), isNew: true }
  }

  /**
   * "Run Tests":  run the active spell file's project's tests, in its panel -- opening it if it isn't running.
   * - A new panel runs them after its first run;  a running one, now.
   */
  static async runTests(client: LanguageClient, repoRoot: string): Promise<void> {
    const shown = await RunnerPanel.show(client, repoRoot)
    if (!shown) return
    if (shown.isNew) shown.panel.#testsOnRun = true
    else shown.panel.post({ type: "runTests" })
  }

  /**
   * Spell `document` was saved:
   * - its project's panel compiles, unless nothing else will -- `spell.compileOnSave` makes the server compile
   *   every save itself, and we hear `spell/projectCompiled` anyway
   * - every OTHER panel fetches fresh scopes:  it may be a file of a project it imports
   * - a code file instead (`clipboard.ts`):  its project's panel compiles -- see `codeFileSaved()`
   */
  static async saved(client: LanguageClient, document: vscode.TextDocument): Promise<void> {
    if (!RunnerPanel.panels.size) return
    if (!RunnerPanel.isSpellDocument(document)) return RunnerPanel.codeFileSaved(document)
    const compileOnSave = vscode.workspace.getConfiguration("spell").get<boolean>("compileOnSave")
    const info = await client.sendRequest<ProjectInfo | null>("spell/project", { uri: document.uri.toString() })
    for (const panel of RunnerPanel.panels.values()) {
      if (panel.project !== info?.project) void panel.sendScopes()
      else if (!compileOnSave) void panel.compile()
    }
  }

  /**
   * `document` was saved, and isn't spell:  if it's a code file in a running project's folder, that project compiles,
   * and the run that follows asks for the code file afresh (from-console I37).
   * - The program's text is the same, so it runs again only because the compile forces it (`compile()`).
   */
  static codeFileSaved(document: vscode.TextDocument): void {
    // its own compiled javascript, `Clip.spell.js`, is no code file
    if (!CODE_FILE.test(document.uri.path) || document.uri.path.endsWith(".spell.js")) return
    // by path on disk:  the server's URIs and VS Code's encode a name's `@` differently
    const saved = document.uri.fsPath
    for (const panel of RunnerPanel.panels.values()) {
      const folder = vscode.Uri.parse(panel.folderUri).fsPath
      if (saved.startsWith(folder.endsWith(sep) ? folder : folder + sep)) void panel.compile()
    }
  }

  /**
   * Ask the server to compile our project -- we re-run when its `spell/projectCompiled` comes back.
   * - Says so in the status bar if it didn't compile, as nothing re-runs then.
   */
  async compile(): Promise<void> {
    // The server notifies BEFORE it answers, so this covers exactly our own compile's notification.
    this.#forceRun = true
    try {
      const { ok } = await this.client.sendRequest<{ ok: boolean }>("spell/compileProject", { uri: this.uri })
      if (!ok) vscode.window.setStatusBarMessage("Spell:  project didn't compile -- still running the last one", 5000)
    } finally {
      this.#forceRun = false
    }
  }

  /**
   * Our `<Project>.spell.js` at `uri` changed on disk:  run it, unless it has parse errors.
   * - Catches compiles from anywhere, e.g. the web app.  Our own compiles rewrite it too -- `run()` skips those.
   * - NOTE: spots parse errors by the `PARSE ERROR` comment they compile to.
   *   Whoever compiled it, that's all the file can tell us.
   */
  async compiledChanged(uri: vscode.Uri): Promise<void> {
    const compiled = new TextDecoder().decode(await vscode.workspace.fs.readFile(uri))
    if (compiled.includes(PARSE_ERROR_MARKER)) return
    this.run(compiled)
  }

  /**
   * Run `compiled`, the project's javascript, in the webview, with its words -- then send its Type Explorer the scopes.
   * - With its tests too, when Run Tests opened the panel (`runTests()`).
   * - The webview keeps the program's things across runs, e.g. the game in progress:  only its Restart starts afresh.
   * - Skipped if it's what we last ran, unless `force`.
   */
  run(compiled: string, force = false): void {
    if (!force && compiled === this.#lastRun) return
    this.#lastRun = compiled
    const runTests = this.#testsOnRun
    this.#testsOnRun = false
    void this.readWords().then((words) => {
      // a newer run came while its words were read:  that one's what to run
      if (compiled !== this.#lastRun) return
      this.post(runTests ? { type: "run", compiled, words, runTests } : { type: "run", compiled, words })
      void this.sendScopes()
    })
  }

  /**
   * The project's words, as text:  `<Project>.en.js`, which compiling wrote beside its spell files.
   * - One per language its files are in, the one it speaks first (epic `spanish` P19).
   * - None, e.g. compiled before words had a file:  `undefined`, and the Thing Explorer shows names as they are.
   * - NEVER throws.
   */
  async readWords(): Promise<string[] | undefined> {
    const texts = await Promise.all(
      this.wordsUris.map((uri) =>
        vscode.workspace.fs.readFile(uri).then(
          (bytes) => new TextDecoder().decode(bytes),
          () => undefined
        )
      )
    )
    const words = texts.filter((text) => text !== undefined)
    return words.length ? words : undefined
  }

  /**
   * Show each failed check of `tests`, how the project's tests went, in the editor, on its line --
   * from the language server, which finds the lines (`spell/testDiagnostics`).
   * - Every file of the project:  one whose tests now pass is cleared.
   * - Can't, e.g. the server's busy restarting:  the status bar says so, as they're a convenience.
   */
  async showTestResults(tests: TestReport[]): Promise<void> {
    try {
      const files = await this.client.sendRequest<FileDiagnostics[]>("spell/testDiagnostics", { uri: this.uri, tests })
      const { protocol2CodeConverter } = this.client
      for (const { uri, diagnostics } of files) {
        RunnerPanel.testDiagnostics.set(vscode.Uri.parse(uri), await protocol2CodeConverter.asDiagnostics(diagnostics))
      }
    } catch (error) {
      vscode.window.setStatusBarMessage(`Spell:  couldn't show the tests' results in the editor -- ${error}`, 5000)
    }
  }

  /**
   * Send the webview the compiled javascript of project `projectId`, which ours imports, e.g. `@spell/library/people`:
   * the language server's `spell/compiledImport`, which compiles it first if it has none yet.
   * - Asked for on every run, so a library compiled since shows at once.
   * - Can't:  sends why instead, which the runner shows as the run's error.
   */
  async sendImport(projectId: string): Promise<void> {
    const params = { uri: this.uri, projectId }
    const compiled = await this.client.sendRequest<string | null>("spell/compiledImport", params).catch(() => null)
    if (compiled) this.post({ type: "imported", projectId, compiled })
    else this.post({ type: "imported", projectId, error: `Couldn't load project '${projectId}':  does it compile?` })
  }

  /**
   * Send the webview the javascript of the code file ours calls as `module` (`call native`),
   * e.g. `@spell/native/owen@spell/clipboard/clipboard.ts`:  the language server's `spell/codeFile`, its types taken out.
   * - Asked for on every run, so an edit to it shows on the next.
   * - Can't:  sends why instead, which the runner shows as the run's error.
   */
  async sendNative(module: string): Promise<void> {
    const params = { uri: this.uri, module }
    const javascript = await this.client.sendRequest<string | null>("spell/codeFile", params).catch(() => null)
    if (javascript !== null) this.post({ type: "native", module, javascript })
    else {
      const codeFile = module.slice(module.lastIndexOf("/") + 1)
      this.post({
        type: "native",
        module,
        error: `Couldn't load ${codeFile}:  is it there, and is it valid TypeScript?`
      })
    }
  }

  /**
   * Send the webview the text of the project's theme file `fileName` (`shop.theme.json5`), beside its Spell:
   * a site wearing `with theme "shop"`.
   * - None there:  neither text nor error, so the runner looks among Spell UI's own themes.
   * - Only a theme file's name, in the project's own folder:  anything else is refused, as the program asks.
   * - Read afresh each time, so an edit to it shows on the next run.
   */
  async sendThemeFile(fileName: string): Promise<void> {
    if (!THEME_FILE.test(fileName)) {
      this.post({ type: "themeFile", fileName, error: `'${fileName}' isn't a theme file's name` })
      return
    }
    const uri = vscode.Uri.joinPath(vscode.Uri.parse(this.folderUri), fileName)
    try {
      const text = new TextDecoder().decode(await vscode.workspace.fs.readFile(uri))
      this.post({ type: "themeFile", fileName, text })
    } catch (error) {
      if (error instanceof vscode.FileSystemError && error.code === "FileNotFound") {
        this.post({ type: "themeFile", fileName })
      } else this.post({ type: "themeFile", fileName, error: `Couldn't read ${fileName}:  ${error}` })
    }
  }

  /** Send the webview the project's live scope tree, from the server's `spell/scopes`, for its Type Explorer. */
  async sendScopes(): Promise<void> {
    const tree = await this.client.sendRequest<unknown>("spell/scopes", { uri: this.uri })
    if (tree) this.post({ type: "scopes", tree })
  }

  /**
   * Make `text` the docstring of what's declared on `line` of `uri` -- then send fresh scopes to show it.
   * - The server works out the edit (`spell/setDescription`);  WE apply it, so it's in the editor, undoable, unsaved.
   */
  async setDescription({ uri, line, file, text }: SetDescriptionParams): Promise<void> {
    const edit = await this.client.sendRequest<object | null>("spell/setDescription", { uri, line, file, text })
    if (!edit) {
      void vscode.window.showWarningMessage("Spell:  couldn't find that declaration to describe -- has it moved?")
      return
    }
    await vscode.workspace.applyEdit(await this.client.protocol2CodeConverter.asWorkspaceEdit(edit))
    await this.sendScopes()
  }

  /**
   * Our project's `settings.json5`, read afresh -- how it's shown in the runner, and more to come.
   * - `{}` if it's missing or won't parse:  it's a convenience, so it just starts afresh.
   */
  async readSettings(): Promise<ProjectSettings> {
    try {
      const text = new TextDecoder().decode(await vscode.workspace.fs.readFile(this.settingsUri))
      this.#settings = JSON5.parse(text) as ProjectSettings
    } catch {
      this.#settings = {}
    }
    return this.#settings
  }

  /**
   * Remember the `changed` sections of our project's settings -- each replaces that section whole.
   * - Writes `settings.json5` a moment after the last change, so a flurry of clicks writes once.
   * - NOTE: written from what we hold, so a hand edit made while the runner's open is overwritten.
   */
  saveSettings(changed: ProjectSettings): void {
    this.#settings = { ...this.#settings, ...changed }
    clearTimeout(this.#settingsTimer)
    this.#settingsTimer = setTimeout(() => void this.writeSettings(), SETTINGS_DELAY)
  }

  /** Write `settings.json5` from what we hold -- errors just show in the status bar, as it's a convenience. */
  private async writeSettings(): Promise<void> {
    const text = `${SETTINGS_HEADER}\n${JSON5.stringify(this.#settings, null, 2)}\n`
    try {
      await vscode.workspace.fs.writeFile(this.settingsUri, new TextEncoder().encode(text))
    } catch (error) {
      vscode.window.setStatusBarMessage(`Spell:  couldn't save ${SETTINGS_FILE} -- ${error}`, 5000)
    }
  }

  /** Send the webview the details of its Type Explorer's node or member `path`, from the server's `spell/scopeDetails`. */
  async sendDetails(path: string): Promise<void> {
    const details = await this.client.sendRequest<unknown>("spell/scopeDetails", { uri: this.uri, path })
    this.post({ type: "details", path, details })
  }

  /** Send `message` to the webview. */
  post(message: ToRunnerMessage): void {
    void this.panel.webview.postMessage(message)
  }

  /**
   * Open link `href` from the webview in an editor, e.g. `file:///…/Card.spell#L12` at line 12.
   * - Beside the runner:  in the column of a spell editor, if one's showing.
   */
  static async open(href: string): Promise<void> {
    const uri = vscode.Uri.parse(href)
    const line = Number(/^L(\d+)$/.exec(uri.fragment)?.[1] ?? 1) - 1
    const column = vscode.window.visibleTextEditors.find(({ document }) =>
      RunnerPanel.isSpellDocument(document)
    )?.viewColumn
    await vscode.window.showTextDocument(uri.with({ fragment: "" }), {
      viewColumn: column ?? vscode.ViewColumn.One,
      selection: new vscode.Range(line, 0, line, 0)
    })
  }

  /**
   * Watch file `uri`, even outside the workspace's folders.
   * - SIDE EFFECT: makes its folder if there's none yet, since a watcher on a missing folder never fires:
   *   compiled output goes in `build/` at the repo root (epic `people-and-orgs` P11), which a fresh checkout hasn't got.
   * - SIDE EFFECT: caller MUST `dispose()` it.
   */
  static watch(uri: vscode.Uri): vscode.FileSystemWatcher {
    const folder = vscode.Uri.joinPath(uri, "..")
    mkdirSync(folder.fsPath, { recursive: true })
    const name = uri.path.split("/").pop()!
    return vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(folder, name))
  }

  /**
   * Webview HTML:  Lato from `statics`, then the runner bundle from `runner`.
   * - The runner and the programs draw in Solid on `spell-ui`.
   * - `<ui-root icons="fomantic">` around `#runner-root`:
   *   the runner's icon names are Fomantic's (as the web app's `index.html`).
   *   Its packs load from `runner`'s `icon-packs/`, beside `spell-ui`'s chunks.
   * - CSP allows, all from `runner` (inside `localResourceRoots`):
   *   - `blob:` scripts:  how the runner imports its copy of the spell runtime and the project's javascript
   *   - scripts:  the bundle's lazy chunks
   *     - `spell-ui`'s families and runtime, emoji data, each icon pack's `pack.js`
   *   - fetching:  the runtime's source, for its copy, and the icons' SVG files
   *   - inline styles:  `core.installStyles()` adds them, and `<ui-*>` elements set inline styles
   *     (their sheets are constructable, adopted by their shadow roots)
   */
  static html(webview: vscode.Webview, runner: vscode.Uri, statics: vscode.Uri): string {
    const source = webview.cspSource
    const csp = [
      "default-src 'none'",
      `script-src ${source} blob:`,
      // the runner fetches its own copy of the spell runtime -- see `loadRuntime()` in `app`
      `connect-src ${source}`,
      `style-src ${source} 'unsafe-inline'`,
      `font-src ${source} data:`,
      `img-src ${source} data: https:`
    ].join("; ")
    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" content="${csp}" />
    <link rel="stylesheet" href="${url(statics, "lato/index.css")}" />
    <link rel="stylesheet" href="${url(runner, "runner.css")}" />
    <style>
      body {
        font-family: Lato, Arial, sans-serif;
        background: white;
      }
    </style>
  </head>
  <body>
    <ui-root icons="fomantic" display="immediately"><div id="runner-root"></div></ui-root>
    <script type="module" src="${url(runner, "runner.js")}"></script>
  </body>
</html>`

    /** Webview URL of file `path` under `base`. */
    function url(base: vscode.Uri, path: string): string {
      return webview.asWebviewUri(vscode.Uri.joinPath(base, path)).toString()
    }
  }
}

/** A theme file's name, alone, as a site names its theme:  `shop.theme.json5`, never a path. */
const THEME_FILE = /^[^/\\]+\.theme\.json5$/

/**
 * A code file a spell project can call (`call native`), by its ending.
 * - SEE:  spell's `NativeCode.languageOf()`, which the extension doesn't bundle:  keep the two the same.
 */
const CODE_FILE = /\.(m?[jt]s|py)$/

/** Name of the set of diagnostics the tests' failed checks show in:  the Problems panel says it. */
const TEST_DIAGNOSTICS = "spell tests"

/** Start of what a line which doesn't parse compiles to:  a comment, `PARSE ERROR: Don't understand "foo"`. */
const PARSE_ERROR_MARKER = "/* PARSE ERROR:"

////////////////
// ## Protocol types
//  NOTE: restated from `app` (`runner.types.ts`), which this project can't import -- change both together.
////////////////

/** Answer to `spell/project`, as `LSP.ProjectInfo` -- just what we read. */
type ProjectInfo = {
  /** Project id, e.g. `@spell/examples/Solitaire`. */
  project: string
  /** URI of its compiled javascript, `<Project>.spell.js`. */
  compiledUri: string
  /** URI of its folder, where its spell files and `settings.json5` are. */
  folderUri: string
  /** URIs of its words, `<Project>.en.js`, one per language its files are in, the one it speaks first. */
  wordsUris: string[]
}

/** `spell/projectCompiled` notification, as `LSP.ProjectCompiled`. */
type ProjectCompiled = {
  /** Project id, as `ProjectInfo.project`. */
  project: string
  /** Project's javascript. */
  compiled: string
}

/**
 * Message to the runner webview, as `ToRunnerMessage` in `src/app/runner/runner.types.ts`.
 * - `tree` is an `LSP.ScopeNode`, passed through as is.
 */
type ToRunnerMessage =
  | { type: "run"; compiled: string; words?: string[]; runTests?: boolean }
  | { type: "runTests" }
  | { type: "imported"; projectId: string; compiled?: string; error?: string }
  | { type: "native"; module: string; javascript?: string; error?: string }
  | { type: "themeFile"; fileName: string; text?: string; error?: string }
  | { type: "scopes"; tree: unknown }
  | { type: "settings"; settings: ProjectSettings }
  | { type: "details"; path: string; details: unknown }

/** Message from the runner webview, as `FromRunnerMessage` in `src/app/runner/runner.types.ts`. */
type FromRunnerMessage =
  | { type: "ready" }
  | { type: "restart" }
  | { type: "open"; href: string }
  | ({ type: "setDescription" } & SetDescriptionParams)
  | { type: "saveSettings"; settings: ProjectSettings }
  | { type: "details"; path: string }
  | { type: "refreshScopes" }
  | { type: "loadImport"; projectId: string }
  | { type: "loadNative"; module: string }
  | { type: "loadThemeFile"; fileName: string }
  | { type: "testResults"; tests: TestReport[] }

/**
 * How one test went, as `LSP.TestReport`:  passed through to `spell/testDiagnostics` as is.
 * - Just what we read:  nothing.
 */
type TestReport = Record<string, unknown>

/** A file's diagnostics, as `LSP.FileDiagnostics`, answering `spell/testDiagnostics`. */
type FileDiagnostics = {
  /** The file's URI. */
  uri: string
  /** Its diagnostics, as the protocol has them:  none clears the ones it had. */
  diagnostics: Diagnostic[]
}

/** Params of `spell/setDescription`, as `LSP.SetDescriptionParams` -- `file` for the file's own docstring. */
type SetDescriptionParams = { uri: string; line?: number; file?: boolean; text: string }

/**
 * A project's `settings.json5`, as `ProjectSettings` in app's `runner.types.ts`:
 * its top-level sections, which we just hold and write, NOT read.
 */
type ProjectSettings = Record<string, unknown>

/** Name of a project's settings file, beside its project file.  Git-ignored, and not one of its files in the editor. */
const SETTINGS_FILE = "settings.json5"

/** First line of `settings.json5`, saying what it is. */
const SETTINGS_HEADER =
  "// How this project shows in the spell runner -- written by the spell extension.  Safe to delete."

/** How long after the last change to write `settings.json5`, in msec. */
const SETTINGS_DELAY = 500
