import { execFileSync, spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import JSON5 from "json5"

import { SRV } from "spell/server"
import { BrowserPage } from "spell/element-tools/BrowserPage"
import { CLI } from "spell/cli"
import { DependencyCheck, npmFindings, type DependencyFinding } from "spell/cli/commands/deps"
import type { PackedPackage, PublishCheck } from "spell/cli/publish"

/****************
 * ### ScratchInstall
 * The packed packages, installed the way someone outside would, in the system's temp folder, far from any checkout,
 * and tried out.  Twice, because there are two ways in (epic `epic-engine` P66):
 * - LEAN:  `spell` alone, as `npx spell@next epic init` gets it:
 *   1. it's small enough:  `LEAN_LIMITS`, so the install can't quietly grow again
 *   2. `npx spell help` runs
 *   3. `spell epic init` in a scratch git repo starts the epic server, under a scratch `HOME`, on a free port;
 *      an epic page and the epics pack answer (epic `epic-engine` I246);  every route module loaded;
 *      an edit saves and formats the page
 *   4. a command that needs a package left out prints the line to paste
 *   5. the shipped guides are there, every one their list names (epic `epic-engine` P79)
 * - WHOLE:  every `.tgz`, plus the add-ons that line names (epic `repo-split` P19's Verify):
 *   1. node imports `spell/util` and `spell/parser/parser`
 *   2. a page Vite builds, importing `spell/ui/ui-button` and `spell/element`, draws a `<ui-button>` in headless Chromium,
 *      with ONE element base:  the button's class extends the page's own `E.DOMElement`, and the built page holds one
 *      `class DOMElement`
 *   3. `npx spell help` runs, and the command the lean install couldn't;  and `npx epic --help`, the plugin's own
 *      guides (`guidesMissing()`) and the epic checks above, when `spell-epic` is among them
 * - And a SOLID APP, when `spell-ui` is among them (epic `solid-2-final` P24):  someone else's Solid 2 app, with its
 *   OWN Solid (`SOLID_APP_VERSION`), not the kit's, installing the packed `spell-ui`:
 *   1. npm says nothing of peers:  `spell-ui`'s Solid range takes the app's Solid
 *   2. ONE `solid-js` and ONE `@solidjs/web` installed, the app's
 *   3. a page Vite builds draws a `<ui-button>` with Solid's own `render()`, in headless Chromium,
 *      and the built page holds ONE Solid:  each Solid package's modules from one folder
 * - Both are held to `DependencyCheck`'s rules (epic `epic-engine` P67):  what someone outside gets, deprecated or
 *   audited, which the lockfile can't show.  The publish fails on what isn't on the known-open list.
 * - Third-party packages come from the npm registry:  it needs the network.
 * - Each package's name is pinned to its `.tgz` (`overrides`), so the packages' dependencies on each other
 *   (`spell` on `spell-ui` ...) find the packed ones, never the registry's.
 * - Vite is the whole install's `vite-plus`;  Chromium is the checkout's Playwright.
 * - The folder is removed when every check passes;  else kept, and named, to look into.
 ****************/
export class ScratchInstall {
  /** The scratch folder, holding the two projects. */
  readonly dir: string

  /** The project the steps are working in now. */
  private project: string

  /** What the last `npm install` wrote to its error stream:  its warnings, at `--loglevel=warn`. */
  private lastWarnings = ""

  /** What the audits of the installs so far found. */
  private readonly findings: DependencyFinding[] = []

  constructor(readonly packed: PackedPackage[]) {
    this.dir = mkdtempSync(join(tmpdir(), "spell-publish-"))
    this.project = this.dir
  }

  /** Install, then run the checks;  every result, passed or failed.  NEVER throws. */
  async run(): Promise<PublishCheck[]> {
    const checks = [...(await this.lean()), ...(await this.whole()), ...(await this.solidApp())]
    if (checks.every((check) => check.ok))
      checks.push(
        this.step("the dependencies:  nothing deprecated, no unlisted critical or high", () => this.dependencies())
      )
    // retried:  the scratch epic server, just stopped, can still be writing its log (ENOTEMPTY)
    if (checks.every((check) => check.ok))
      rmSync(this.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    else checks.push({ check: "scratch project kept, to look into", ok: true, detail: this.dir })
    return checks
  }

  /** `spell` alone, as `npx spell@next epic init` installs it. */
  private async lean(): Promise<PublishCheck[]> {
    const install = this.step("lean:  npm install of spell alone", () =>
      this.install(
        "lean",
        this.packed.filter((pkg) => pkg.name === SPELL)
      )
    )
    if (!install.ok) return [install]
    const spellEpic = (...args: string[]) => ["--no-install", SPELL, "epic", ...args]
    return [
      install,
      this.step("lean:  audited", () => this.audit()),
      this.step("lean:  small enough", () => this.leanSize()),
      this.step("lean:  npx spell help runs", () => this.spellHelp()),
      this.step("lean:  the shipped guides and their list", () => this.shippedGuides()),
      await this.asyncStep("lean:  the epic server starts, and an epic page saves", () => this.epicServer(spellEpic)),
      this.step("lean:  a command needing a left-out package prints the line to paste", () => this.addOnMessage())
    ]
  }

  /** Every `.tgz`, plus the add-ons the lean install's message names. */
  private async whole(): Promise<PublishCheck[]> {
    const addOns = this.addOns()
    const install = this.step("whole:  npm install of every .tgz and the add-ons", () =>
      this.install("whole", this.packed, addOns)
    )
    if (!install.ok) return [install]
    const checks = [
      install,
      this.step("whole:  audited", () => this.audit()),
      this.step("whole:  node imports spell/util and spell/parser/parser", () => this.nodeImports()),
      await this.asyncStep("whole:  a Vite page draws <ui-button>, with one DOMElement", () => this.page()),
      this.step("whole:  npx spell help runs", () => this.spellHelp()),
      this.step("whole:  a command needing an add-on runs", () => this.addOnCommand())
    ]
    if (this.packed.some((pkg) => pkg.name === "spell-epic")) {
      checks.push(this.step("whole:  npx epic --help runs (spell-epic's bin, on spell's code)", () => this.epicHelp()))
      checks.push(this.step("whole:  the plugin holds its own guides", () => this.pluginGuides()))
      const epic = (...args: string[]) => ["--no-install", "epic", ...args]
      checks.push(
        await this.asyncStep("whole:  the epic server starts and serves an epic page", () => this.epicServer(epic))
      )
    }
    return checks
  }

  /**
   * Someone else's Solid 2 app, on its own Solid, installing the packed `spell-ui` alone;  none when it isn't packed.
   * - Built with the whole install's Vite:  the app itself installs only Solid and `spell-ui`.
   */
  private async solidApp(): Promise<PublishCheck[]> {
    const ui = this.packed.filter((pkg) => pkg.name === SPELL_UI)
    if (!ui.length) return []
    const vite = join(this.dir, "whole", "node_modules", ".bin", "vp")
    const solid = { "solid-js": SOLID_APP_VERSION, "@solidjs/web": SOLID_APP_VERSION }
    let warnings = ""
    const install = this.step(
      `solid app:  npm install of spell-ui beside the app's own Solid ${SOLID_APP_VERSION}`,
      () => {
        const installed = this.install("solid-app", ui, solid, { loglevel: "warn" })
        warnings = this.lastWarnings
        return installed
      }
    )
    if (!install.ok) return [install]
    return [
      install,
      this.step("solid app:  npm warns of no peer", () => {
        const peerWarnings = warnings.split("\n").filter((line) => /peer|ERESOLVE/i.test(line))
        if (peerWarnings.length) throw new Error(peerWarnings.slice(0, 5).join(";  "))
        return warnings.trim() ? `other warnings:  ${warnings.trim().split("\n").length} lines` : "no warnings"
      }),
      this.step("solid app:  one solid-js and one @solidjs/web installed, the app's", () => this.oneSolidInstalled()),
      await this.asyncStep("solid app:  a Vite page draws <ui-button> with Solid's render(), on one Solid", () =>
        this.solidPage(vite)
      )
    ]
  }

  ////////////////
  // ## The steps
  ////////////////

  /**
   * `npm install` `packages` and `addOns` in a new project `name`, which becomes the one the steps work in;
   * each packed name pinned to its file.
   */
  private install(
    name: string,
    packages: PackedPackage[],
    addOns: Record<string, string> = {},
    { loglevel = "error" }: { loglevel?: "error" | "warn" } = {}
  ): string {
    this.project = join(this.dir, name)
    mkdirSync(this.project, { recursive: true })
    const dependencies = { ...addOns, ...Object.fromEntries(packages.map((pkg) => [pkg.name, `file:${pkg.tgz}`])) }
    const overrides = Object.fromEntries(packages.map((pkg) => [pkg.name, `$${pkg.name}`]))
    writeJson(join(this.project, "package.json"), {
      name: "spell-scratch",
      private: true,
      type: "module",
      dependencies,
      overrides
    })
    const run = spawnSync("npm", ["install", "--no-audit", "--no-fund", `--loglevel=${loglevel}`], {
      cwd: this.project,
      encoding: "utf8",
      timeout: 600_000,
      maxBuffer: 1 << 26,
      env: { ...process.env, EPIC_CHECKOUT: undefined, npm_config_update_notifier: "false" }
    })
    this.lastWarnings = run.stderr ?? ""
    if (run.status !== 0)
      throw new Error(`npm install:  ${(run.stderr || run.stdout || String(run.error)).trim().slice(-1500)}`)
    return `${packages.length} packed, ${Object.keys(addOns).length} add-ons, in ${this.project}`
  }

  /** What npm says of the install just made, kept for `dependencies()`. */
  private audit(): string {
    const findings = npmFindings(this.project)
    this.findings.push(...findings)
    return `${findings.length} findings`
  }

  /** Every audit's findings against the rules, together:  an entry is stale only when no install shows it. */
  private dependencies(): string {
    const report = DependencyCheck.forKit(CLI.findCheckout(CLI.KIT_MARKER)).report("npm", this.findings)
    const lines = [...report.problems, ...report.stale.map((entry) => `stale on the known-open list:  ${entry}`)]
    if (lines.length) throw new Error(lines.join(";  "))
    return `${report.knownOpen} known-open;  ${report.advisories} advisories, ${report.deprecated} deprecated in all`
  }

  /** The lean install's packages and megabytes, against `LEAN_LIMITS`;  throws when it's over either. */
  private leanSize(): string {
    const { packages } = JSON.parse(readFileSync(join(this.project, "node_modules", ".package-lock.json"), "utf8")) as {
      packages: Record<string, unknown>
    }
    const count = Object.keys(packages).length
    const megabytes = Math.round(Number(this.exec("du", ["-sk", "node_modules"]).split(/\s/)[0]) / 1024)
    const size = `${count} packages, ${megabytes} MB (limits:  ${LEAN_LIMITS.packages}, ${LEAN_LIMITS.megabytes} MB)`
    if (count > LEAN_LIMITS.packages || megabytes > LEAN_LIMITS.megabytes) throw new Error(size)
    return size
  }

  /**
   * The guides that ship with Spell (epic `epic-engine` P79):  the installed `spell`'s `guides/guides.json5`, and every
   * page it lists there;  nothing from the epic repo (no epic page, saga or docs home among them).
   * - none listed in the kit (no `guides/guides.json5` yet):  says so, and passes
   */
  private shippedGuides(): string {
    const installed = join(this.project, "node_modules", SPELL, "guides")
    const listFile = join(installed, "guides.json5")
    if (!existsSync(join(CLI.KIT_ROOT, "guides", "guides.json5"))) return "no shipped guides yet"
    if (!existsSync(listFile)) throw new Error("guides/guides.json5 is missing from the package")
    const list = JSON5.parse(readFileSync(listFile, "utf8")) as { guides: { path: string }[] }
    const missing = list.guides.filter((guide) => !existsSync(join(installed, guide.path.replace(/^guides\//, ""))))
    if (missing.length) throw new Error(`listed but not shipped:  ${missing.map((guide) => guide.path).join(", ")}`)
    const strays = ["epics", "sagas", "pages"].filter((folder) =>
      existsSync(join(this.project, "node_modules", SPELL, folder))
    )
    if (strays.length) throw new Error(`the epic repo's folders shipped:  ${strays.join(", ")}`)
    return `${list.guides.length} guides`
  }

  /**
   * The epic plugin's own guides (epic `epic-engine` P79):  every page of the checkout's `epic/guides/` in the
   * installed `spell-epic`'s `guides/`, which VS Code's Epic Docs tab and the `/guides/` engine route serve.
   */
  private pluginGuides(): string {
    const source = join(CLI.KIT_ROOT, "epic", "guides")
    const missing = guidesMissing(source, join(this.project, "node_modules", "spell-epic", "guides"))
    if (missing.length) throw new Error(`not shipped:  ${missing.join(", ")}`)
    return `${guidePages(source).length} guides`
  }

  /** The add-ons as the published `spell` lists them:  its optional `peerDependencies`. */
  private addOns(): Record<string, string> {
    const spell = this.packed.find((pkg) => pkg.name === SPELL)
    if (!spell) return {}
    const manifest = JSON.parse(this.exec("tar", ["-xzOf", spell.tgz, "package/package.json"])) as {
      peerDependencies?: Record<string, string>
      peerDependenciesMeta?: Record<string, { optional?: boolean }>
    }
    return Object.fromEntries(
      Object.entries(manifest.peerDependencies ?? {}).filter(
        ([name]) => manifest.peerDependenciesMeta?.[name]?.optional
      )
    )
  }

  /** `npx spell projects`, which needs a package left out:  it must fail saying what to install. */
  private addOnMessage(): string {
    let output: string
    try {
      output = this.exec("npx", ["--no-install", SPELL, "projects"])
    } catch (error) {
      output = (error as Error).message
    }
    const line = /npm install spell@\S+ .*/.exec(output)?.[0]
    if (!line) throw new Error(`no line to paste:  ${output.slice(0, 300)}`)
    return `${line.slice(0, 60)} ...`
  }

  /** `npx spell projects`, the command the lean install couldn't run. */
  private addOnCommand(): string {
    return `${this.exec("npx", ["--no-install", SPELL, "projects"]).split("\n").length} lines`
  }

  /** Node imports two names, from the installed packages' built files. */
  private nodeImports(): string {
    const script = [
      'const util = await import("spell/util")',
      'const parser = await import("spell/parser/parser")',
      "console.log(`spell/util: ${Object.keys(util).length} exports;  spell/parser/parser: ${Object.keys(parser).length}`)"
    ].join("\n")
    return this.exec(process.execPath, ["--input-type=module", "-e", script]).trim()
  }

  /** `npx spell help`, from the installed `spell`. */
  private spellHelp(): string {
    const help = this.exec("npx", ["--no-install", "spell", "help"])
    if (!/Usage|spell/.test(help)) throw new Error(`printed no help:  ${help.slice(0, 200)}`)
    return `${help.split("\n").length} lines`
  }

  /** `npx epic --help`, from the installed `spell-epic`:  its bin runs `spell`'s built epic command. */
  private epicHelp(): string {
    const help = this.exec("npx", ["--no-install", "epic", "--help"])
    if (!/epic/.test(help)) throw new Error(`printed no help:  ${help.slice(0, 200)}`)
    return `${help.split("\n").length} lines`
  }

  /**
   * `epic init` in a scratch git repo, under a scratch `HOME` and on a free port:  the epic server starts from the
   * install, then an epic page and the epics pack answer.  The server is stopped again, whatever happens.
   * - `--no-plugin`:  no Claude Code, no editor, no network;  `--no-commit`, `--no-remote`:  nothing to push
   * - `command`:  `npx`'s arguments for an epic command, so each install tries the way its people will
   * - an item added afterwards saves and formats the page;  the server's log says no route module failed
   */
  private async epicServer(command: (...args: string[]) => string[]): Promise<string> {
    const home = join(this.project, "epic-home")
    const repo = join(this.project, "epic-repo")
    for (const folder of [home, repo]) mkdirSync(folder, { recursive: true })
    const port = await SRV.freePort()
    // no git settings handed down (a publish started from a hook, or with another index):  the repo is its own
    const env = {
      HOME: home,
      CLAUDE_CONFIG_DIR: join(home, ".claude"),
      SPELL_EPIC_PORT: String(port),
      GIT_DIR: undefined,
      GIT_INDEX_FILE: undefined,
      GIT_WORK_TREE: undefined
    }
    const epic = (...args: string[]) => this.exec("npx", command(...args), { cwd: repo, env })
    this.exec("git", ["init", "-q"], { cwd: repo, env })
    this.exec(
      "git",
      [
        "-c",
        "user.name=Scratch",
        "-c",
        "user.email=scratch@example.com",
        "commit",
        "-q",
        "--allow-empty",
        "-m",
        "scratch"
      ],
      { cwd: repo, env }
    )
    try {
      epic("init", "--no-plugin", "--no-remote", "--no-commit", "--name", "Scratch", "--color", "teal")
      epic("create", "hello", "--title", "Hello")
      const base = `http://127.0.0.1:${port}`
      const page = await answerOf(`${base}/epics/hello/hello.plan.html`)
      if (!page.includes("<epic-page")) throw new Error("its epic page holds no <epic-page>")
      const pack = await answerOf(`${base}/_epic/pack/epics.pack.js`)
      epic("add", "hello#I", "A scratch issue")
      const saved = await answerOf(`${base}/epics/hello/hello.plan.html`)
      if (!saved.includes("A scratch issue")) throw new Error("an item added didn't reach its epic page")
      const log = readFileSync(join(home, ".spell-epic", "server.log"), "utf8")
      const failed = /route module \S+ failed to load[^\n]*/.exec(log)?.[0]
      if (failed) throw new Error(failed)
      return `port ${port}:  an epic page, ${page.length} bytes;  the epics pack, ${pack.length} bytes;  an item saved`
    } finally {
      try {
        epic("server", "stop")
      } catch {
        // already stopped, or never started:  the check above says which
      }
    }
  }

  /**
   * A page importing `spell-ui` and `spell/element`, built by the installed Vite, served, and opened in headless
   * Chromium:  it draws a `<ui-button>`, whose class extends the page's own `E.DOMElement`.
   */
  private async page(): Promise<string> {
    const page = join(this.project, "page")
    mkdirSync(page, { recursive: true })
    writeFileSync(join(page, "index.html"), PAGE_HTML)
    writeFileSync(join(page, "main.js"), PAGE_SCRIPT)
    this.exec(
      "npx",
      ["--no-install", "vp", "build", "page", "--outDir", "../page-dist", "--emptyOutDir", "--minify", "false"],
      { timeout: 300_000 }
    )
    const built = join(this.project, "page-dist")
    const definitions = readdirSync(built, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".js"))
      .map((entry) => readFileSync(join(entry.parentPath, entry.name), "utf8").match(DOM_ELEMENT_CLASS)?.length ?? 0)
      .reduce((sum, count) => sum + count, 0)
    if (definitions !== 1) throw new Error(`the built page defines DOMElement ${definitions} times`)

    // the kit's own web server, on a free port (epic `coherence` P29:  its own little server before)
    const server = new SRV.WebServer({ mounts: [{ prefix: "/", dir: built }] })
    const { url } = await server.listen({ port: 0 })
    try {
      return await BrowserPage.with(async (browser) => {
        const errors: string[] = []
        const onProblem = (text: string) => errors.push(text)
        const tab = await BrowserPage.open(browser, `${url}/`, { onProblem, consoleTypes: [], settle: false })
        await tab.waitForFunction(() => (window as unknown as { scratchResult?: unknown }).scratchResult, null, {
          timeout: 20_000
        })
        const result = await tab.evaluate(() => (window as unknown as { scratchResult: ScratchResult }).scratchResult)
        if (errors.length) throw new Error(`page errors:  ${errors.join(";  ")}`)
        if (!result.defined || !result.oneBase || !result.drawn) throw new Error(JSON.stringify(result))
        return `<ui-button> defined, extends the page's DOMElement, drew ${result.drawn};  1 class DOMElement`
      })
    } finally {
      await server.close()
    }
  }

  /** Every `solid-js` and `@solidjs/web` the Solid app installed:  exactly one each, at `SOLID_APP_VERSION`. */
  private oneSolidInstalled(): string {
    const found = readdirSync(join(this.project, "node_modules"), { recursive: true, encoding: "utf8" })
      .filter((path) => /(^|\/)(solid-js|@solidjs\/web)\/package\.json$/.test(path))
      .map((path) => {
        const { name, version } = JSON.parse(readFileSync(join(this.project, "node_modules", path), "utf8")) as {
          name: string
          version: string
        }
        return { name, version, path }
      })
      .filter((pkg) => pkg.name === "solid-js" || pkg.name === "@solidjs/web")
    const problems = ["solid-js", "@solidjs/web"].flatMap((name) => {
      const copies = found.filter((pkg) => pkg.name === name)
      if (copies.length !== 1)
        return [`${name}:  ${copies.length} copies (${copies.map((pkg) => pkg.path).join(", ")})`]
      if (copies[0]!.version !== SOLID_APP_VERSION) return [`${name}:  ${copies[0]!.version}, not the app's`]
      return []
    })
    if (problems.length) throw new Error(problems.join(";  "))
    return `solid-js and @solidjs/web ${SOLID_APP_VERSION}, one copy each`
  }

  /**
   * The Solid app's page:  Solid's own `render()` draws a `<ui-button>` from `spell-ui/ui-button`, built by `vite`
   * (unminified), served and opened in headless Chromium.
   * - ONE Solid in the built page:  each Solid package's modules all come from one folder, by the path Vite writes
   *   above each module of an unminified build (`// ../node_modules/solid-js/dist/solid.js`)
   */
  private async solidPage(vite: string): Promise<string> {
    const page = join(this.project, "page")
    mkdirSync(page, { recursive: true })
    writeFileSync(join(page, "index.html"), SOLID_PAGE_HTML)
    writeFileSync(join(page, "main.js"), SOLID_PAGE_SCRIPT)
    this.exec(vite, ["build", "page", "--outDir", "../page-dist", "--emptyOutDir", "--minify", "false"], {
      timeout: 300_000
    })
    const built = join(this.project, "page-dist")
    const scripts = readdirSync(built, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".js"))
      .map((entry) => readFileSync(join(entry.parentPath, entry.name), "utf8"))
    const solidCopies = solidFolders(scripts)
    const twice = Object.entries(solidCopies).filter(([, folders]) => folders.size !== 1)
    if (twice.length)
      throw new Error(
        twice.map(([name, folders]) => `${name} from ${[...folders].join(", ") || "nowhere"}`).join(";  ")
      )
    const server = new SRV.WebServer({ mounts: [{ prefix: "/", dir: built }] })
    const { url } = await server.listen({ port: 0 })
    try {
      return await BrowserPage.with(async (browser) => {
        const errors: string[] = []
        const tab = await BrowserPage.open(browser, `${url}/`, {
          onProblem: (text: string) => errors.push(text),
          consoleTypes: [],
          settle: false
        })
        await tab.waitForFunction(() => (window as unknown as { scratchResult?: unknown }).scratchResult, null, {
          timeout: 20_000
        })
        const result = await tab.evaluate(() => (window as unknown as { scratchResult: ScratchResult }).scratchResult)
        if (errors.length) throw new Error(`page errors:  ${errors.join(";  ")}`)
        if (!result.defined || !result.drawn) throw new Error(JSON.stringify(result))
        return `<ui-button> drawn by the app's render(), ${result.drawn};  one ${Object.keys(solidCopies).join(", one ")}`
      })
    } finally {
      await server.close()
    }
  }

  ////////////////
  // ## Helpers
  ////////////////

  /**
   * Run `command` in the current project (or `cwd`);  its output.  Throws with its stderr when it fails.
   * - `env`:  added to this process's;  the checkout's own `epic` variables never reach it
   */
  private exec(
    command: string,
    args: string[],
    {
      timeout = 120_000,
      cwd = this.project,
      env = {}
    }: { timeout?: number; cwd?: string; env?: NodeJS.ProcessEnv } = {}
  ): string {
    try {
      return execFileSync(command, args, {
        cwd,
        encoding: "utf8",
        timeout,
        stdio: ["ignore", "pipe", "pipe"],
        env: { ...process.env, EPIC_CHECKOUT: undefined, npm_config_update_notifier: "false", ...env }
      })
    } catch (error) {
      const { stderr, stdout } = error as { stderr?: string; stdout?: string }
      throw new Error(`${command} ${args.join(" ")}:  ${(stderr || stdout || String(error)).trim().slice(-1500)}`)
    }
  }

  /** One check, from `work`'s result or failure. */
  private step(check: string, work: () => string): PublishCheck {
    try {
      return { check, ok: true, detail: work() }
    } catch (error) {
      return { check, ok: false, detail: (error as Error).message }
    }
  }

  /** `step()`, for async work. */
  private async asyncStep(check: string, work: () => Promise<string>): Promise<PublishCheck> {
    try {
      return { check, ok: true, detail: await work() }
    } catch (error) {
      return { check, ok: false, detail: (error as Error).message }
    }
  }
}

/** The one package everything else is built on, and the only one `npx spell@next epic init` installs. */
/**
 * The pages (`.html`) of the guides folder `source` that `installed` doesn't hold, by their path in it.
 * - for a packed plugin:  its own guides, checked by `ScratchInstall`
 */
export function guidesMissing(source: string, installed: string): string[] {
  return guidePages(source).filter((page) => !existsSync(join(installed, page)))
}

/** Every page (`.html`) under the guides folder `folder`, by its path in it;  `[]` for none. */
function guidePages(folder: string): string[] {
  if (!existsSync(folder)) return []
  return readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((page) => page.endsWith(".html"))
    .sort()
}

const SPELL = "spell"

/** The Solid components package, Spell UI on its own:  the Solid app installs it alone. */
const SPELL_UI = "spell-ui"

/**
 * The Solid the scratch Solid app installs of its own:  the kit's floor (`"peerRanges"`, `^2.0.4`), as an app on
 * Solid 2.0 would.  Raise it with the range.
 */
const SOLID_APP_VERSION = "2.0.4"

/** The Solid packages a page must hold one copy of. */
const SOLID_PACKAGES = ["solid-js", "@solidjs/web", "@solidjs/signals"]

/**
 * The folder each Solid package's modules came from, in built scripts, by the path Vite writes above each module of
 * an unminified build:  `// ../node_modules/solid-js/dist/solid.js` => `solid-js`:  `../node_modules/solid-js`.
 * - A package the page doesn't use has none.
 */
export function solidFolders(scripts: string[]): Record<string, Set<string>> {
  const folders = Object.fromEntries(SOLID_PACKAGES.map((name) => [name, new Set<string>()]))
  for (const script of scripts) {
    for (const [, folder, name] of script.matchAll(/^\/\/ (\S*node_modules\/((?:@solidjs\/)?[\w.-]+))\/\S+$/gm)) {
      folders[name!]?.add(folder!)
    }
  }
  return folders
}

/**
 * The most the lean install may hold, as `du` and npm's own lockfile count it.
 * - 140 MB since 0.8.10:  the built editor ships in it (about 20 MB, epic `repo-split` P26),
 *   so `spell server` runs from an npm install;  it measured 131 MB then.
 * - 150 MB since 0.8.16 (Owen, 2026-11-19):  it measured 141 MB, the epic docs' pictures and the bundles grown;
 *   trimming it is epic `epic-engine` T109.
 * - 200 MB since 0.8.18 (Owen, 2026-11-20:  "200 MB is fine"):  it measured 159 MB, with the Mermaid and ELK diagram engines.
 * - 160 MB and 32 packages since 0.8.19 (epic `repo-split` P32, Owen's plan):  it measured 155 MB and 29 packages,
 *   183 MB before:  no brotli copies, the editor's icons and sounds read from Spell UI's, ONE build of Mermaid and ELK
 *   (`ui/engines/`), no frozen test projects;  KEPT on purpose:  the declarations (`dist-types`, Spell UI's
 *   `jsx.d.ts`:  a TypeScript project importing `spell` needs them), the README pictures (the epic server shows the
 *   docs offline), and no source maps (none ship)
 * - 175 MB since the Lucide icon pack (epic `back2react` P9):  its 2,506 SVGs add about 10 MB (`du`), so it measured
 *   167 MB, 4% over;  raised with some room, a calm call
 */
const LEAN_LIMITS = { packages: 32, megabytes: 175 }

/**
 * A definition of the element base class in built JavaScript, as esbuild or Rolldown write it, minified or not:
 * `class DOMElement` or `DOMElement = class`.
 */
const DOM_ELEMENT_CLASS = /\bclass DOMElement\b|\bDOMElement = class\b/g

/** What `url` answers;  throws unless it's a 200. */
async function answerOf(url: string): Promise<string> {
  const reply = await fetch(url)
  if (!reply.ok) throw new Error(`${url} answered ${reply.status}`)
  return reply.text()
}

/** What the scratch page reports, on `window.scratchResult`. */
type ScratchResult = { defined: boolean; oneBase: boolean; drawn: string; error?: string }

/** The scratch page. */
const PAGE_HTML = `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>spell scratch</title></head>
  <body>
    <ui-button id="button">Hello</ui-button>
    <script type="module" src="./main.js"></script>
  </body>
</html>
`

/**
 * The scratch page's script:  ONE family, `spell/ui/ui-button`, and `spell/element`, then whether the button is
 * defined, its class extends the page's `E.DOMElement`, and it drew something in its shadow root.
 * - One family, not all of `spell/ui`:  a bundler drops Spell UI's settings unless `core` is a side effect, and only
 *   a family alone showed it (epic `repo-split` P22).
 */
const PAGE_SCRIPT = `import "spell/ui/ui-button"
import { E } from "spell/element"

const report = (result) => (window.scratchResult = result)
try {
  await customElements.whenDefined("ui-button")
  const button = document.getElementById("button")
  await button.ready
  report({
    defined: true,
    oneBase: customElements.get("ui-button").prototype instanceof E.DOMElement,
    drawn: button.shadowRoot ? button.shadowRoot.innerHTML.length + " characters in its shadow root" : ""
  })
} catch (error) {
  report({ defined: false, oneBase: false, drawn: "", error: String(error) })
}
`

/** The Solid app's page:  a place for its drawing, and its script. */
const SOLID_PAGE_HTML = `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>spell-ui in a Solid app</title></head>
  <body>
    <div id="app"></div>
    <script type="module" src="./main.js"></script>
  </body>
</html>
`

/**
 * The Solid app's script:  its OWN Solid's `render()` draws a `<ui-button>` from `spell-ui/ui-button`, its label a
 * signal, then whether the button is defined and drew something in its shadow root.
 * - Plain JavaScript, no JSX:  the app needs no Solid compiler to build.
 */
const SOLID_PAGE_SCRIPT = `import { createSignal } from "solid-js"
import { render } from "@solidjs/web"
import "spell-ui/ui-button"

const report = (result) => (window.scratchResult = result)
const [label] = createSignal("Hello from Solid")
try {
  render(() => {
    const button = document.createElement("ui-button")
    button.id = "button"
    button.textContent = label()
    return button
  }, document.getElementById("app"))
  await customElements.whenDefined("ui-button")
  const button = document.getElementById("button")
  await button.ready
  report({
    defined: true,
    oneBase: true,
    drawn: button.shadowRoot ? button.shadowRoot.innerHTML.length + " characters in its shadow root" : ""
  })
} catch (error) {
  report({ defined: false, oneBase: false, drawn: "", error: String(error) })
}
`

/** Write `value` as JSON. */
function writeJson(file: string, value: unknown): void {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`)
}
