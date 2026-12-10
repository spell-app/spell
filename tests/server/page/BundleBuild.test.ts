import type { ChildProcess } from "node:child_process"
import { EventEmitter } from "node:events"
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { PassThrough } from "node:stream"
import { stripVTControlCharacters } from "node:util"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test"

import { SRV } from "spell/server"
import { BundleBuild, componentSetPath, componentSets, engineRoutePath } from "spell/server/page"
import { ask } from "spell/server/test/serve"

////////////////
// ## Fakes
////////////////

/** A build's child process:  output streams, `exit` when the test says. */
class FakeChild extends EventEmitter {
  stdout = new PassThrough()
  stderr = new PassThrough()
  pid = 4242
  kill = vi.fn()

  /** end the build with `code` */
  exit(code = 0): void {
    this.emit("exit", code, null)
  }
}

/** A `spawn` stub handing out `child`. */
function spawnOf(child: FakeChild) {
  return vi.fn(() => child as unknown as ChildProcess)
}

/** Silence the build's log:  every `console` method it writes with;  returns the spies, by method. */
function quiet() {
  const spy = (method: "log" | "info" | "warn" | "error") => vi.spyOn(console, method).mockImplementation(() => {})
  return { log: spy("log"), info: spy("info"), warn: spy("warn"), error: spy("error") }
}

/** The lines `spy` was called with, without their colours or the blank lines between groups. */
function linesOf(spy: ReturnType<typeof quiet>["log"]): string[] {
  return spy.mock.calls.map(([line]) => stripVTControlCharacters(String(line))).filter(Boolean)
}

/** Write `text` at `path` under `root`, making folders. */
function put(root: string, path: string, text: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true })
  writeFileSync(join(root, path), text)
}

/** The bundles' folders, as the repo root's `package.json` names them (`"pageServer": { "bundles": [...] }`). */
const BUNDLES = ["ui/site/_assets", "spell-brand/_assets/ui"]

/** Two component sets, whose `_assets/` are Spell UI's bundle's folder, as the repo root's `package.json` names them. */
const SETS = {
  ui: { name: "Spell UI", dir: "ui/docs", assets: "ui/site/_assets" },
  epics: { name: "Epic UI", dir: "epic/src/docs", assets: "ui/site/_assets" }
}

/** A checkout's `package.json` naming `BUNDLES` and `SETS`. */
const SETTINGS = JSON.stringify({ pageServer: { bundles: BUNDLES, componentSets: SETS } })

////////////////
// ## Tests
////////////////

describe("BundleBuild", () => {
  // its REAL path:  on macOS `tmpdir()` is a symlink, and the kit is found by package, by its real path
  const root = realpathSync(mkdtempSync(join(tmpdir(), "page-server-bundles-")))
  let web: SRV.WebServer | undefined
  let build: BundleBuild
  let child: FakeChild

  beforeAll(() => {
    put(root, "package.json", SETTINGS)
    // a fake kit in its install:  its `spell`, found by package (`kitSpell()`)
    put(
      root,
      "node_modules/spell/package.json",
      JSON.stringify({ name: "spell", exports: { "./package.json": "./package.json" } })
    )
    put(root, "node_modules/spell/bin/spell.mjs", "")
    put(root, "spell-brand/_assets/ui/brand-ui.js", "export const OLD = 1")
    put(root, "guides/page.html", "<p>page</p>")
  })

  /** what the build tells open pages, through the page server's live reload (`keep()`, `drop()`) */
  let live: { keep: ReturnType<typeof vi.fn>; drop: ReturnType<typeof vi.fn> }

  /** a page server's shape:  the wait before the static files, the sets' overlay;  `timeout` ms per wait */
  async function serve(timeout?: number): Promise<number> {
    child = new FakeChild()
    live = { keep: vi.fn(), drop: vi.fn() }
    const pages = () => live as unknown as SRV.LiveReload
    build = new BundleBuild({ root, timeout, spawn: spawnOf(child), live: pages })
    web = new SRV.WebServer({ root, mounts: [{ prefix: "/", dir: root }] })
    web.files.overlays.push((path) => componentSetPath(path, componentSets({ componentSets: SETS })))
    web.router.use(build.wait)
    return (await web.listen({ port: 0 })).port
  }

  afterEach(async () => {
    vi.restoreAllMocks()
    await web?.close()
    web = undefined
  })

  afterAll(() => rmSync(root, { recursive: true, force: true }))

  test("runs the checkout's OWN `spell`, the kit's (`spell bundle --stale`), in a process group of its own", () => {
    quiet()
    const spawn = spawnOf(new FakeChild())
    new BundleBuild({ root, spawn }).start()
    expect(spawn).toHaveBeenCalledWith(
      process.execPath,
      [join(root, "node_modules/spell/bin/spell.mjs"), "bundle", "--stale"],
      expect.objectContaining({ cwd: root, detached: true })
    )
  })

  test("builds nothing in a checkout without the CLI, and never waits there", async () => {
    const empty = mkdtempSync(join(tmpdir(), "srv-bundles-none-"))
    const spawn = spawnOf(new FakeChild())
    const none = new BundleBuild({ root: empty, spawn }).start()
    expect(spawn).not.toHaveBeenCalled()
    expect(none.isBuilding).toBe(false)
    expect(await none.untilBuilt()).toBe(true)
    rmSync(empty, { recursive: true, force: true })
  })

  // epic `spell-main` I17:  a headless agent's server for a project builds none of the kit's bundles
  test("a page server for a project only builds nothing:  not at start, nor when asked again, nor when watching", () => {
    const spawn = spawnOf(new FakeChild())
    const only = new BundleBuild({ root, spawn, projectOnly: true })
    only.start().watch()
    only.checkAgain("sources changed")
    expect(spawn).not.toHaveBeenCalled()
    expect(only.isBuilding).toBe(false)
    only.stop()
  })

  test("a project only, by default, is this process's mark (`SPELL_PROJECT_ONLY=1`, `--project-only`)", () => {
    vi.stubEnv("SPELL_PROJECT_ONLY", "1")
    expect(new BundleBuild({ root }).projectOnly).toBe(true)
    vi.stubEnv("SPELL_PROJECT_ONLY", "")
    expect(new BundleBuild({ root }).projectOnly).toBe(false)
    vi.unstubAllEnvs()
  })

  test("a request for a MISSING bundle file waits for the build;  a file that's there, or any other, doesn't", async () => {
    const port = await serve()
    quiet()
    build.start()
    let answered = false
    const waiting = ask(port, "GET", "/components/ui/_assets/site.js").then((answer) => ((answered = true), answer))
    expect((await ask(port, "GET", "/spell-brand/_assets/ui/brand-ui.js")).text).toBe("export const OLD = 1")
    expect((await ask(port, "GET", "/guides/page.html")).status).toBe(200)
    expect(answered).toBe(false)
    put(root, "ui/site/_assets/site.js", "export const NEW = 1")
    child.exit(0)
    expect(await waiting).toMatchObject({ status: 200, text: "export const NEW = 1" })
    expect(build.isBuilding).toBe(false)
  })

  // epic `editor` T178:  a page held by it says "Spell was just updated.  Getting this page ready…"
  test("a request waiting on the build tells every open page, once, until the build ends;  one that waits on nothing doesn't", async () => {
    const port = await serve()
    quiet()
    expect((await ask(port, "GET", "/components/ui/_assets/missing.js")).status).toBe(404)
    expect(live.keep).not.toHaveBeenCalled()
    build.start()
    const key = `${SRV.BUNDLES_WAITING_EVENT}:${root}`
    const first = ask(port, "GET", "/components/ui/_assets/site.js")
    const second = ask(port, "GET", "/components/ui/_assets/other.js")
    await vi.waitFor(() => expect(live.keep).toHaveBeenCalledTimes(1))
    expect(live.keep).toHaveBeenCalledWith(SRV.BUNDLES_WAITING_EVENT, { build: root, waiting: true }, key)
    expect(live.drop).not.toHaveBeenCalled()
    child.exit(0)
    await Promise.all([first, second])
    expect(live.keep).toHaveBeenCalledTimes(1)
    expect(live.drop).toHaveBeenCalledExactlyOnceWith(SRV.BUNDLES_WAITING_EVENT, { build: root, waiting: false }, key)
  })

  test("a wait gives up after `timeout` ms:  the request is answered as it stands", async () => {
    const port = await serve(20)
    quiet()
    build.start()
    expect((await ask(port, "GET", "/spell-brand/_assets/ui/missing-chunk.js")).status).toBe(404)
    expect(build.isBuilding).toBe(true)
  })

  // epic `epic-engine` T118:  the check, "current" and every file's size were most of the log
  test("logs the build's output, each line prefixed:  what was built shown, the chatter debug;  and a failed build", async () => {
    await serve()
    const spies = quiet()
    build.start()
    child.stdout.write("ui-root:  current\n-- tools/_assets/commands.js  63.1 KB  (gzip 22.0 KB)\n")
    child.stdout.write("built brand in 1.5s\n")
    child.stderr.write("building ui-site ...\n  site.js  4.4 KB  gz 1.2 KB\n!! import.meta is empty\n")
    await vi.waitFor(() => expect(linesOf(spies.warn)).toHaveLength(1))
    expect(linesOf(spies.info)).toEqual(["bundles:  built brand in 1.5s", "bundles:  building ui-site ..."])
    expect(linesOf(spies.warn)).toEqual(["bundles:  !! import.meta is empty"])
    expect(linesOf(spies.log)).toEqual([])
    child.exit(1)
    expect(await build.untilBuilt()).toBe(true)
    expect(linesOf(spies.error)).toEqual(["bundles:  the build failed (exit 1);  see above"])
  })

  test("SPELL_DEBUG=server:bundles shows the chatter too", async () => {
    await serve()
    const spies = quiet()
    vi.stubEnv("SPELL_DEBUG", "server:bundles")
    try {
      const debugged = new BundleBuild({ root, spawn: spawnOf(child) })
      debugged.start()
      child.stdout.write("ui-root:  current\n")
      await vi.waitFor(() => expect(linesOf(spies.log)).toHaveLength(2))
      expect(linesOf(spies.log)).toEqual(["bundles:  checking (spell bundle --stale)", "bundles:  ui-root:  current"])
    } finally {
      vi.unstubAllEnvs()
    }
  })

  // epic `epic-engine`, 2026-10-25:  a merge after the last build left every components page on the old code
  test("watch():  a source changed builds again once quiet;  while a build runs, once it ends", async () => {
    quiet()
    put(root, "sources/a.ts", "1")
    vi.spyOn(SRV.Bundle, "specs").mockReturnValue([SRV.BUNDLES[0]!])
    vi.spyOn(SRV.Bundle.prototype, "sourceRoots").mockReturnValue([join(root, "sources")])
    const first = new FakeChild()
    const spawn = spawnOf(first)
    const bundles = new BundleBuild({ root, spawn }).start().watch(50)
    await new Promise((done) => setTimeout(done, 100))
    put(root, "sources/a.ts", "2")
    await new Promise((done) => setTimeout(done, 300))
    // the first build still runs:  the check waits for it
    expect(spawn).toHaveBeenCalledTimes(1)
    first.exit(0)
    await vi.waitFor(() => expect(spawn).toHaveBeenCalledTimes(2), { timeout: 2000 })
    bundles.stop()
  })

  // epic `epic-engine` P54:  pages reporting a stale catalog while a build runs make ONE more run
  test("checkAgain():  now, or once the running build ends;  however many ask meanwhile, one more run", async () => {
    quiet()
    const first = new FakeChild()
    const spawn = spawnOf(first)
    const bundles = new BundleBuild({ root, spawn }).start()
    bundles.checkAgain("a page found its catalog stale")
    bundles.checkAgain("a page found its catalog stale")
    expect(spawn).toHaveBeenCalledTimes(1)
    first.exit(0)
    await vi.waitFor(() => expect(spawn).toHaveBeenCalledTimes(2))
    first.exit(0)
    await new Promise((done) => setTimeout(done, 50))
    expect(spawn).toHaveBeenCalledTimes(2)
    // none running:  at once
    bundles.checkAgain()
    expect(spawn).toHaveBeenCalledTimes(3)
    bundles.stop()
  })

  test("stop() ends the build's whole process group", async () => {
    await serve()
    quiet()
    const kill = vi.spyOn(process, "kill").mockImplementation(() => true)
    build.start().stop()
    expect(kill).toHaveBeenCalledWith(-4242, "SIGTERM")
  })
})

// epic `epic-engine` I364:  a lost engine stayed lost, until a source changed
describe("BundleBuild:  a page asking for a lost file has it built again", () => {
  let root: string
  let web: SRV.WebServer
  let bundles: BundleBuild
  let child: FakeChild
  let spawn: ReturnType<typeof spawnOf>
  let port: number
  const ASSETS = "epic/src/tools/_assets"

  beforeEach(async () => {
    quiet()
    root = realpathSync(mkdtempSync(join(tmpdir(), "page-server-repair-")))
    const pageServer = { bundles: [`${ASSETS}/spell-ui`], engineRoutes: { "/_epic/assets/": ASSETS } }
    put(root, "package.json", JSON.stringify({ pageServer }))
    put(
      root,
      "node_modules/spell/package.json",
      JSON.stringify({ name: "spell", exports: { "./package.json": "./package.json" } })
    )
    put(root, "node_modules/spell/bin/spell.mjs", "")
    put(root, "epic/package.json", JSON.stringify({ name: "spell-epic" }))
    symlinkSync(join(root, "epic"), join(root, "node_modules/spell-epic"))
    for (const file of ["spell-ui/main.js", "spell-ui/engine.js", "commands.js"]) put(root, `${ASSETS}/${file}`, file)
    const files = ["spell-ui/main.js", "spell-ui/engine.js", "commands.js"].map((file) => `src/tools/_assets/${file}`)
    put(root, `${ASSETS}/spell-ui/${SRV.BUNDLE_RECORD}`, JSON.stringify({ sources: "x", built: "", files }))
    child = new FakeChild()
    spawn = spawnOf(child)
    bundles = new BundleBuild({ root, spawn })
    web = new SRV.WebServer({ root, mounts: [{ prefix: "/", dir: root }] })
    web.files.overlays.push((path) => engineRoutePath(path, [["/_epic/assets/", `/${ASSETS}/`]]))
    web.router.use(bundles.wait)
    port = (await web.listen({ port: 0 })).port
  })

  afterEach(async () => {
    vi.spyOn(process, "kill").mockImplementation(() => true)
    bundles.stop()
    vi.restoreAllMocks()
    await web.close()
    rmSync(root, { recursive: true, force: true })
  })

  /** the check as the server starts, over */
  function started(): void {
    bundles.start()
    child.exit(0)
    spawn.mockClear()
  }

  test.each(["spell-ui/engine.js", "commands.js"])(
    "%s, at its engine route:  built, waited for, served",
    async (file) => {
      started()
      rmSync(join(root, ASSETS, file))
      const asked = ask(port, "GET", `/_epic/assets/${file}`)
      await vi.waitFor(() => expect(spawn).toHaveBeenCalledTimes(1))
      put(root, `${ASSETS}/${file}`, "built again")
      child.exit(0)
      expect(await asked).toMatchObject({ status: 200, text: "built again" })
    }
  )

  test("the whole folder, its record with it:  built", async () => {
    started()
    rmSync(join(root, ASSETS, "spell-ui"), { recursive: true })
    const asked = ask(port, "GET", "/_epic/assets/spell-ui/main.js")
    await vi.waitFor(() => expect(spawn).toHaveBeenCalledTimes(1))
    child.exit(1)
    expect((await asked).status).toBe(404)
  })

  test("a name no build made, none of the bundle's missing:  a 404, and no build", async () => {
    started()
    expect((await ask(port, "GET", "/_epic/assets/spell-ui/old-chunk.js")).status).toBe(404)
    expect(spawn).not.toHaveBeenCalled()
  })

  test("never in a server that doesn't build (`start()` not called, or stopped)", async () => {
    rmSync(join(root, ASSETS, "spell-ui/engine.js"))
    expect((await ask(port, "GET", "/_epic/assets/spell-ui/engine.js")).status).toBe(404)
    expect(spawn).not.toHaveBeenCalled()
  })
})

describe("BundleBuild.bundleFileFor()", () => {
  const repo = mkdtempSync(join(tmpdir(), "page-server-bundles-files-"))
  put(repo, "package.json", SETTINGS)
  const build = new BundleBuild({ root: repo })

  afterAll(() => rmSync(repo, { recursive: true, force: true }))

  test("this checkout's bundle folders, through the sets' overlay;  nothing else", () => {
    expect(build.folders).toEqual(BUNDLES)
    expect(build.bundleFileFor("/components/ui/_assets/ui-button.js")).toBe(join(repo, "ui/site/_assets/ui-button.js"))
    expect(build.bundleFileFor("/ui/site/_assets/site.css")).toBe(join(repo, "ui/site/_assets/site.css"))
    expect(build.bundleFileFor("/spell-brand/_assets/ui/a%20b.js")).toBe(join(repo, "spell-brand/_assets/ui/a b.js"))
    expect(build.bundleFileFor("/components/ui/__data/components.json5")).toBeUndefined()
    expect(build.bundleFileFor("/components/epics/_assets/site.js")).toBe(join(repo, "ui/site/_assets/site.js"))
    expect(build.bundleFileFor("/spell-brand/_assets/brand-pages.js")).toBeUndefined()
    expect(build.bundleFileFor("/worktrees/seo/components/ui/_assets/site.js")).toBeUndefined()
    expect(build.bundleFileFor("/spell-brand/_assets/ui/../../../x")).toBeUndefined()
    expect(build.bundleFileFor("/spell-brand/_assets/ui/%E0%A4%A")).toBeUndefined()
  })

  // epic `repo-split` P8:  settings read for a folder other than the kit's root (spell-app's) name Spell UI's bundle in
  // the repo beside it
  test("a bundle folder beside the checkout, at /_beside/ (folderUrl()), and through the sets' overlay", () => {
    const beside = mkdtempSync(join(tmpdir(), "page-server-bundles-beside-"))
    const app = join(beside, "spell-app")
    const sets = { ui: { name: "Spell UI", dir: "../ui/docs", assets: "../ui/site/_assets" } }
    put(app, "package.json", JSON.stringify({ pageServer: { bundles: ["../ui/site/_assets"], componentSets: sets } }))
    const there = new BundleBuild({ root: app })
    expect(there.bundleFileFor("/_beside/ui/site/_assets/site.js")).toBe(join(beside, "ui/site/_assets/site.js"))
    expect(there.bundleFileFor("/components/ui/_assets/site.js")).toBe(join(beside, "ui/site/_assets/site.js"))
    expect(there.bundleFileFor("/_beside/ui/docs/ui-button.html")).toBeUndefined()
    rmSync(beside, { recursive: true, force: true })
  })

  test("a checkout whose settings name no bundles has none", () => {
    const bare = new BundleBuild({ root: join(repo, "nowhere") })
    expect(bare.folders).toEqual([])
    expect(bare.bundleFileFor("/ui/site/_assets/site.css")).toBeUndefined()
  })
})
