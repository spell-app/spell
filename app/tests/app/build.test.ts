import { execFileSync } from "node:child_process"
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, posix } from "node:path"

import { chromium } from "playwright"
import { createServer } from "vite-plus"
import { afterAll, beforeAll, describe, test, expect } from "vite-plus/test"

import { SRV } from "spell/server"
import { serveHandler } from "spell/server/test/serve"
import { absoluteImports } from "spell/app/app/runner"

/**
 * Production build smoke test.
 * - Rules defined as classes register under their CLASS NAME (`Rule.instantiate()`), so a minifier which
 *   mangles class names silently breaks every grammar -- and only in production.
 * - `vite.config.ts` sets `output.keepNames` to prevent that;  this fails if someone removes it.
 * - Standard decorators MUST be lowered by `vite.decorators.ts` -- vite's own transformer passes them
 *   through raw, which no browser can run.
 * - `core` MUST be in `spell-runtime.js` alone -- the runtime programs run on -- NOT in the app's chunks.
 *   - Nor in any chunk it loads:  a copy of it (`loadRuntime()`) shares those, and would share `core` with them.
 *     A browser loads the runtime and a copy to check.
 * - And `spell-runtime.js` holds no Solid or `spell-ui`:  compiled spell draws with the APP's Solid, from a
 *   shared chunk (epic `output-targets` P10).  Only `@solidjs/h` is its own, a thin layer over that Solid.
 * - No React anywhere:  not in the app's chunks (P9), nor in what programs run on (epic `output-targets` P11).
 * - `ui`'s icon packs and sounds beside the chunks holding `BuiltInPacks` and `BuiltInSounds`, where they look
 *   (`appConfig({ builtInFiles })`).
 * - Built with `--sourcemap` (the config writes none):  what a chunk holds comes from its map's `sources`.
 */
describe("production build", () => {
  /** The build, made once in `beforeAll()`. */
  let outDir = ""

  beforeAll(() => {
    outDir = mkdtempSync(join(tmpdir(), "spell-build-"))
    // `vp`, the install's Vite:  it has no `vite` command, and `npx vite` would fetch another
    execFileSync("vp", ["build", "--outDir", outDir, "--emptyOutDir", "--sourcemap", "--logLevel", "silent"], {
      // the package folder:  a root run has another working directory
      cwd: join(import.meta.dirname, "../../app"),
      stdio: "pipe"
    })
  }, 120_000)

  afterAll(() => rmSync(outDir, { recursive: true, force: true }))

  test("keeps rule class names, lowers decorators, keeps `core` in `spell-runtime.js`, emits icon packs and sounds", () => {
    {
      const assets = join(outDir, "assets")
      const files = readdirSync(assets).filter((file) => file.endsWith(".js"))
      const chunks = files.map((file) => readFileSync(join(assets, file), "utf8"))
      // the runtime programs run on -- its own entry, holding ALL of `core` (`resetRuntime` is its own);
      // none of the app's chunks may load a second one.  See `spellRuntime.ts`.
      const runtime = readFileSync(join(outDir, "spell-runtime.js"), "utf8")
      expect(runtime).toContain("resetRuntime")
      expect(chunks.filter((chunk) => chunk.includes("resetRuntime"))).toEqual([])
      expect(() => execFileSync("node", ["--check", join(outDir, "spell-runtime.js")], { stdio: "pipe" })).not.toThrow()
      expect(sources(join(outDir, "spell-runtime.js")).filter((source) => SOLID_OR_UI.test(source))).toEqual([])
      const js = [runtime, ...chunks].join("\n")
      // No raw decorator syntax survived (e.g. `@proto static alias = ...`)
      // NOTE: bare `@proto` DOES legitimately appear, in error message strings.
      expect(js).not.toMatch(/@proto\s+static\s+\w+\s*=/)
      // `DefinePropertyHas` is a REGISTERED rule, its name in the grammar worked out from its class name
      // (`define_property_has`, `P.Rule.ruleNameFor()`) -- that's what `keepNames` protects.
      // - Minified without it, it'd be e.g. `Ab=class extends ...` and the rule would register under a garbage name.
      // - Survives in one of three shapes:  `X = class`, `class X`, or, for a decorated class,
      //   esbuild's `__name(cls, "X")` helper, itself minified to e.g. ``Px(uS,`X`)``.
      //   - The minified class may be named with a `$`, e.g. ``E($m,`X`)``:  which name it gets moves with every build.
      const RULE = "DefinePropertyHas"
      expect(js).toMatch(
        new RegExp(String.raw`\b${RULE}\s*=\s*class\b|\bclass ${RULE}\b|\([\w$]+,\s*[\`"']${RULE}[\`"']\)`)
      )
      // no React anywhere:  the app has none (P9), and programs draw with Solid (epic `output-targets` P11)
      const withReact = [...files.map((file) => join(assets, file)), join(outDir, "spell-runtime.js")].filter((file) =>
        sources(file).some((source) => REACT.test(source))
      )
      expect(withReact).toEqual([])
      // icon packs where `BuiltInPacks` looks:  beside its own chunk
      const builtIns = files.filter((file) => sources(join(assets, file)).some((source) => BUILT_IN_PACKS.test(source)))
      expect(builtIns).toHaveLength(1)
      const packs = join(assets, dirname(builtIns[0]!), "icon-packs")
      for (const pack of ["fa7-free", "fa7-brands", "fomantic"]) {
        expect(existsSync(join(packs, pack, "pack.js")), pack).toBe(true)
      }
      // the built-in sounds where `BuiltInSounds` looks:  beside its own chunk (epic `mockup` P28)
      // - the language worker keeps its own copy, for their names in the suggestions (epic `solid-2-final` P18)
      const soundCode = files.filter(
        (file) =>
          !LANGUAGE_WORKER.test(file) && sources(join(assets, file)).some((source) => BUILT_IN_SOUNDS.test(source))
      )
      expect(soundCode).toHaveLength(1)
      // the language worker:  its own bundle, the parser in it or in the grammar's chunks it imports (epic
      // `solid-2-final` P20), rule names kept as the page's are
      const worker = files.find((file) => LANGUAGE_WORKER.test(file))
      expect(worker).toBeDefined()
      const workerJs = [worker!, ...importedChunks(assets, worker!, "static")]
        .map((file) => readFileSync(join(assets, file), "utf8"))
        .join("\n")
      expect(workerJs).toMatch(
        new RegExp(String.raw`\b${RULE}\s*=\s*class\b|\bclass ${RULE}\b|\([\w$]+,\s*[\`"']${RULE}[\`"']\)`)
      )
      expect(existsSync(join(assets, dirname(soundCode[0]!), "sound-library", "card-slide.ogg"))).toBe(true)
    }
  })

  /**
   * The editor's first screen (epic `solid-2-final` P6):  what `index.html` loads at once, its scripts and preloads and
   * every chunk they import statically, holds none of the pieces loaded on first use.
   * - Each mode's and box's view (`LazyPiece`), and VS Code's CSS service (`SpellCSS.load()`).
   * - Each dialog, every page but the editor's (`PageViews`), Spanish's grammar and Spell UI's Spanish dictionary
   *   (epic `solid-2-final` P11).
   * - A static import of one, from anything in the first load, would put it back:  this names the chunk.
   */
  test("the first screen holds no view loaded on first use, nor the CSS service", () => {
    const html = readFileSync(join(outDir, "index.html"), "utf8")
    const entries = [
      ...html.matchAll(/<(?:script[^>]*type="module"[^>]*src|link[^>]*rel="modulepreload"[^>]*href)="\/([^"]+\.js)"/g)
    ].map(([, file]) => file!)
    expect(entries.length).toBeGreaterThan(0)
    const eager = new Set(entries.flatMap((entry) => [entry, ...importedChunks(outDir, entry, "static")]))
    const held = [...eager].flatMap((file) =>
      sources(join(outDir, file))
        .filter((source) => ON_FIRST_USE.test(source))
        .map((source) => `${file}:  ${source.replace(/^.*\/(app|node_modules)\//, "$1/")}`)
    )
    expect(held).toEqual([])
    // and they ARE built, each its own lazy chunk
    const all = readdirSync(join(outDir, "assets")).filter((file) => file.endsWith(".js"))
    const built = all
      .flatMap((file) => sources(join(outDir, "assets", file)))
      .filter((source) => ON_FIRST_USE.test(source))
    expect(built.length).toBeGreaterThanOrEqual(8)
  })

  /**
   * The editor's own icons are built in (epic `solid-2-final` J48):  one lazy chunk of SVGs, loaded beside Spell UI,
   * not a request per icon;  the first screen holds none of it (`ON_FIRST_USE`, above).
   */
  test("the editor's icons:  one chunk, its SVGs filled in by the build", () => {
    const assets = join(outDir, "assets")
    const chunks = readdirSync(assets).filter(
      (file) =>
        file.endsWith(".js") && sources(join(assets, file)).some((source) => source.endsWith("/solid/appIcons.ts"))
    )
    expect(chunks).toHaveLength(1)
    const code = readFileSync(join(assets, chunks[0]!), "utf8")
    expect(code.split("<svg").length - 1).toBeGreaterThan(100)
  })

  /**
   * The editor page holds no grammar up front (epic `solid-2-final` P20):  the worker holds the editor's.
   * - The page's copy is ONE lazy chunk, loaded on first use (`SP.loadGrammar()`:  a Spell Console line, a project
   *   the worker can't load);  the worker's is its own build's.
   */
  test("the editor's first screen holds no grammar:  one lazy copy, and the worker its own", () => {
    const html = readFileSync(join(outDir, "index.html"), "utf8")
    const entries = [
      ...html.matchAll(/<(?:script[^>]*type="module"[^>]*src|link[^>]*rel="modulepreload"[^>]*href)="\/([^"]+\.js)"/g)
    ].map(([, file]) => file!)
    const eager = new Set(entries.flatMap((entry) => [entry, ...importedChunks(outDir, entry, "static")]))
    const holding = (files: Iterable<string>) =>
      [...files].filter((file) => sources(join(outDir, file)).some((source) => SPELL_RULES.test(source)))
    expect(holding(eager)).toEqual([])
    // built, and loaded later
    const later = new Set(entries.flatMap((entry) => importedChunks(outDir, entry)))
    expect(holding(later)).toHaveLength(1)
    // the worker's copy:  in its own file, or the chunks it imports up front
    const assets = join(outDir, "assets")
    const worker = readdirSync(assets).find((file) => LANGUAGE_WORKER.test(file))!
    const workerFiles = [worker, ...importedChunks(assets, worker, "static")].map((file) => `assets/${file}`)
    expect(holding(workerFiles).length).toBeGreaterThan(0)
  })

  test("Preview's page, `preview.html`, loads no editor:  no CodeMirror, Inspector, language service or parser", () => {
    const html = readFileSync(join(outDir, "preview.html"), "utf8")
    const entries = [
      ...html.matchAll(/<(?:script[^>]*type="module"[^>]*src|link[^>]*rel="modulepreload"[^>]*href)="\/([^"]+\.js)"/g)
    ].map(([, file]) => file!)
    expect(entries.length).toBeGreaterThan(0)
    // what it loads up front, then what it may load later (a layout's spell compiles in the page:  `LayoutSpell`)
    const eager = new Set(entries.flatMap((entry) => [entry, ...importedChunks(outDir, entry, "static")]))
    const held = (files: Iterable<string>, pattern: RegExp) =>
      [...files].flatMap((file) =>
        sources(join(outDir, file))
          .filter((source) => pattern.test(source))
          .map((source) => `${file}:  ${source.replace(/^.*\/(app|parser|node_modules)\//, "$1/")}`)
      )
    expect(held(eager, NOT_ON_THE_RUN_PAGE)).toEqual([])
    expect(held(eager, PARSER)).toEqual([])
    // nor later:  only a layout's spell brings the parser
    const later = new Set(entries.flatMap((entry) => importedChunks(outDir, entry)))
    expect(held(later, NOT_ON_THE_RUN_PAGE)).toEqual([])
    // it runs its program on the editor's own runtime, by its fixed name
    expect(existsSync(join(outDir, "spell-runtime.js"))).toBe(true)
  })

  test("what a runtime keeps per copy -- `core` and the runner -- is in `spell-runtime.js`, never in a chunk it loads", () => {
    // every chunk it loads, at once or lazily:  a copy shares them all (`loadRuntime()`)
    const loaded = importedChunks(outDir, "spell-runtime.js")
    expect(loaded.length).toBeGreaterThan(0)
    const perCopy = loaded.filter((file) => sources(join(outDir, file)).some((source) => PER_COPY.test(source)))
    expect(perCopy).toEqual([])
  })

  /**
   * The runtime and a copy of it, as `loadRuntime()` makes one, in a real browser:
   * - each has its OWN `core`, so the copy loaded last can't take over the first one's `defineElement()`
   * - both draw on the page's ONE Spell UI element core, and the Solid under it:  `E`'s decorators are its
   *   - not `h`:  `@solidjs/h` is a thin layer each runtime bundles, over that Solid
   * - a compiled program run on either (`runApp()`, as a runner runs one) gets its view's tag defined on the page
   *   (epic `from-console` I3:  the real path, not only a class made by hand)
   * - a view class declared on either gets its tag defined on the page;
   *   one of the other copy's gets none, and a warning
   */
  test("a copy of the runtime has its own `core`, and the page's one Spell UI and Solid", async () => {
    // a small program each, declaring a view, as a project's compile writes it
    const cardProgram = await compiledProgram(
      'a "card" is a view\n  its label is "ace"\n  to draw\n    <text>{its label}</>'
    )
    const pileProgram = await compiledProgram(
      'a "pile" is a view\n  its label is "stock"\n  to draw\n    <text>{its label}</>'
    )
    writeFileSync(join(outDir, "blank.html"), "<!doctype html><title>blank</title>")
    const served = await serveHandler(new SRV.StaticHandler({ mounts: [{ prefix: "/", dir: outDir }] }).handle)
    const browser = await chromium.launch()
    try {
      const page = await browser.newPage()
      const warnings: string[] = []
      page.on("console", (message) => {
        if (message.type() === "warning") warnings.push(message.text())
      })
      await page.goto(`${served.base}/blank.html`)
      const url = `${served.base}/spell-runtime.js`
      const copySource = absoluteImports(readFileSync(join(outDir, "spell-runtime.js"), "utf8"), url)
      const seen = await page.evaluate(
        async ([url, copySource, cardProgram, pileProgram]) => {
          type Runtime = {
            core: { defineElement(Class: unknown, project: string): string | undefined }
            View: new () => object
            E: { proto: unknown }
            runApp(compiled: string, options: { coreUrl: string; appRoot: HTMLElement }): Promise<string | undefined>
          }
          // not a bare `import()`:  Vitest would rewrite it into its own, which the page hasn't got
          // oxlint-disable-next-line no-implied-eval -- a fixed text, so Vitest leaves the `import()` in it alone
          const load = new Function("url", "return import(url)") as (url: string) => Promise<Runtime>
          const main = await load(url!)
          // the copy loads AFTER the main one, as the layout's did when it broke
          const blob = URL.createObjectURL(new Blob([copySource!], { type: "text/javascript" }))
          const copy = await load(blob)
          // a compiled program on each, its `@spell/core` that copy's own URL
          const mainRun = await main.runApp(cardProgram!, { coreUrl: url!, appRoot: document.createElement("div") })
          const copyRun = await copy.runApp(pileProgram!, { coreUrl: blob, appRoot: document.createElement("div") })
          const mainTag = main.core.defineElement(class Card extends main.View {}, "Probe")
          const copyTag = copy.core.defineElement(class Pile extends copy.View {}, "Probe")
          const foreignTag = main.core.defineElement(class Stray extends copy.View {}, "Probe")
          // the page hears of a view class in a microtask
          await new Promise((resolve) => setTimeout(resolve, 0))
          return {
            sameCore: main.core === copy.core,
            sameSpellUI: main.E.proto === copy.E.proto,
            mainTag,
            copyTag,
            foreignTag,
            mainDefined: !!mainTag && !!customElements.get(mainTag),
            copyDefined: !!copyTag && !!customElements.get(copyTag),
            mainRun: mainRun ?? "ran",
            copyRun: copyRun ?? "ran",
            mainProgramDefined: !!customElements.get("test-project-card"),
            copyProgramDefined: !!customElements.get("test-project-pile")
          }
        },
        [url, copySource, cardProgram, pileProgram]
      )
      expect(seen).toMatchObject({
        sameCore: false,
        sameSpellUI: true,
        mainTag: "probe-card",
        copyTag: "probe-pile",
        foreignTag: undefined,
        mainDefined: true,
        copyDefined: true,
        mainRun: "ran",
        copyRun: "ran",
        mainProgramDefined: true,
        copyProgramDefined: true
      })
      expect(warnings.filter((text) => text.includes("Stray is a view of another copy"))).toHaveLength(1)
    } finally {
      await browser.close()
      await served.close()
    }
  }, 60_000)
})

/**
 * The editor's dev server, `vp dev` in `app/` (`EditorServer`, `yarn start:dev`):  its page's entry loads.
 * - `index.html` loads `../src/app/index.tsx`;  the dev server asks for it as `/src/app/index.tsx`,
 *   outside its root, so `vite.config.ts`'s `repoSourceInDev()` finds it in the repo's `src/` (epic `spanish` J94).
 * - A copy of the runtime (`?layout-copy`) imports its own `core` and runner, and the page's Solid and Spell UI
 *   (`runtimeCopyInDev()`).
 */
describe("dev server", () => {
  test("serves the editor's page, `/edit/...`, and its entry, from the repo's `src/`;  a runtime copy's own `core`", async () => {
    // a cache of its own:  sharing `node_modules/.vite` would make a running editor's optimized deps outdated
    const cacheDir = mkdtempSync(join(tmpdir(), "spell-vite-"))
    const server = await createServer({
      configFile: join(import.meta.dirname, "../../app/vite.config.ts"),
      root: join(import.meta.dirname, "../../app"),
      cacheDir,
      logLevel: "silent",
      // any free port, and no proxy:  the page server's API isn't needed for the page itself
      server: { port: 0, strictPort: false, hmr: false, proxy: {} }
    })
    try {
      await server.listen()
      const base = server.resolvedUrls!.local[0]!
      const page = new URL("edit/@spell/examples/Solitaire", base)
      const html = await (await fetch(page)).text()
      const entry = /<script type="module" src="([^"]+index\.tsx)"/.exec(html)?.[1]
      expect(entry).toBeDefined()
      const response = await fetch(new URL(entry!, page))
      expect(response.status).toBe(200)
      expect(response.headers.get("content-type")).toMatch(/javascript/)
      expect(await response.text()).toContain("app/src/app/editor.ts")
      // the layout's copy of the runtime:  its imports of `core` and the runner are copies too, but not Solid's
      const copy = await (await fetch(new URL("/src/app/runner/spellRuntime.ts?layout-copy", base))).text()
      const imports = importsOf(copy)
      expect(imports.find((specifier) => specifier.includes("/parser/src/core/"))).toMatch(/\?layout-copy$/)
      expect(imports.find((specifier) => specifier.includes("/runner/runCompiled"))).toMatch(/\?layout-copy$/)
      // its element, which draws with the page's Solid and Spell UI:  never copies of them
      const element = imports.find((specifier) => specifier.includes("/runner/SpellElement"))!
      expect(element).toMatch(/\?layout-copy$/)
      const elementImports = importsOf(await (await fetch(new URL(element, base))).text())
      const shared = elementImports.filter(
        (specifier) => SOLID_OR_UI.test(specifier) || /\/(solid-js|@solidjs_web)\b/.test(specifier)
      )
      expect(shared.length).toBeGreaterThan(1)
      expect(shared.filter((specifier) => specifier.includes("-copy"))).toEqual([])
    } finally {
      await server.close()
      rmSync(cacheDir, { recursive: true, force: true })
    }
  }, 60_000)
})

/** Solid's packages and `spell-ui`, as they appear in a sourcemap's `sources`. */
const SOLID_OR_UI = /\/node_modules\/(solid-js|@solidjs\/(web|signals))\/|\/ui\/src\//

/** The modules a dev server's module imports statically:  `from "..."`. */
function importsOf(source: string): string[] {
  return [...source.matchAll(/\bfrom\s*["']([^"']+)["']/g)].map(([, specifier]) => specifier!)
}

/** What a runtime keeps per copy, as it appears in a sourcemap's `sources`:  `PER_COPY` in `vite.config.ts`. */
/**
 * Spell's grammar, as it appears in a sourcemap's `sources`:  the rules' English registrations and their assembly
 * (`rules/index.ts`).
 * - NOT every file of the rules' folder:  the barrel reads two word-rule classes (`Wording`, `Synonyms`) by their files.
 */
const SPELL_RULES = /\/parser\/src\/spell\/rules\/(index|.*\.en)\.ts$/

const PER_COPY = /\/(parser\/src\/core|app\/src\/app\/runner)\//

/** What the editor loads on first use, as it appears in a sourcemap's `sources`:  the views a `LazyPiece` loads, the CSS service. */
const ON_FIRST_USE =
  /\/app\/src\/app\/(solid\/(InspectorView|InspectorParts|PaletteView|AppAnatomyStack|DesignView|ChangeThisView|EditorToursView)\.tsx|solid\/appIcons\.ts|solid\/modals\/\w+\.tsx|pages\/(ProjectChooser|ThemeEditorPage|SiteEditorPage|PlaceReference|GuidesPage|PaletteGroupsPage)\.tsx)$|\/node_modules\/vscode-css-languageservice\/|\/parser\/src\/spell\/(languages\/es\/|rules\/.*\.es\.ts$)|\/ui\/src\/components\/components\.es\.ts$/

/**
 * What Preview's page (`preview.html`, was the run page) never loads, as it appears in a sourcemap's `sources`:  the editor, CodeMirror, the Inspector,
 * the language service.
 */
const NOT_ON_THE_RUN_PAGE =
  /\/app\/src\/app\/(editor\.ts|solid\/(Inspector|SpellPage)|ui\/codemirror\/)|\/app\/src\/lsp\/SpellLanguageService|\/node_modules\/@codemirror\//

/** The parser:  its rules, writers and tokenizer, and spell's grammar. */
const PARSER =
  /\/parser\/src\/(parser\/(rules|writers\/(?!SourceMarks)|tokenizer\/(?!.*\.types)|Parser\.ts)|spell\/rules\/)/

/** A static relative import in minified output, never a lazy one:  `from"./x.js"`, `import"./x.js"`. */
const STATIC_IMPORT = /(?:\bfrom|\bimport)\s*["'`](\.{1,2}\/[^"'`]+\.js)["'`]/g

/** A relative import in minified output, static or lazy:  `from"./x.js"`, `import"./x.js"`, ``import(`./x.js`)``. */
const RELATIVE_IMPORT = /(?:\bfrom|\bimport)\s*\(?\s*["'`](\.{1,2}\/[^"'`]+\.js)["'`]/g

/**
 * `entry`'s chunks, every one it imports, transitively, at once or lazily -- paths from `dir`, `entry` left out.
 * - Reads the minified output's relative imports (`RELATIVE_IMPORT`).
 * - `"static"`:  only what it imports at once (`STATIC_IMPORT`), what loads with it.
 */
function importedChunks(dir: string, entry: string, imports: "all" | "static" = "all"): string[] {
  const pattern = imports === "static" ? STATIC_IMPORT : RELATIVE_IMPORT
  const seen = new Set<string>([entry])
  const queue = [entry]
  for (let file = queue.shift(); file; file = queue.shift()) {
    for (const [, specifier] of readFileSync(join(dir, file), "utf8").matchAll(pattern)) {
      const imported = posix.join(posix.dirname(file), specifier!)
      if (seen.has(imported)) continue
      seen.add(imported)
      queue.push(imported)
    }
  }
  seen.delete(entry)
  return [...seen]
}

/**
 * Spell `source`, one file of a project, compiled as code a runner runs:
 * its `@spell/core` import whole, as a compile writes it for a project with no imports.
 * - Its views' tags are `test-project-<view>`:  the project `compiledSpellProject()` parses it in.
 */
async function compiledProgram(source: string): Promise<string> {
  // Spell UI's tags, which a drawing names bare (`<text>`)
  await import("spell/app/spaces/models/spellUIPack")
  const { compiledSpellProject } = await import("spell/parser/spell/test/parseSpellProject")
  const { code } = compiledSpellProject([{ path: "/Probe.spell", contents: source }])
  expect(code).not.toContain("PARSE ERROR")
  return `import { core, Thing, List, App, View, h } from "@spell/core"\n${code.replace(/^import .* from "@spell\/core".*$/gm, "")}`
}

/** React and what renders with it, as they appear in a sourcemap's `sources`. */
const REACT = /\/node_modules\/(react|react-dom|scheduler|semantic-ui-react)\//

/** `ui`'s `BuiltInPacks`, which looks for the packs beside its own chunk. */
const BUILT_IN_PACKS = /\/ui\/src\/icons\/BuiltInPacks\.ts$/

/** The editor's language worker's chunk (`languageWorker.ts`). */
const LANGUAGE_WORKER = /^languageWorker-[\w-]+\.js$/

/** `ui`'s `BuiltInSounds`, which looks for the sounds beside its own chunk. */
const BUILT_IN_SOUNDS = /\/ui\/src\/sounds\/BuiltInSounds\.ts$/

/** Source modules javascript file `file` was built from, from its sourcemap;  none for a chunk without one (a facade). */
function sources(file: string): string[] {
  const map = `${file}.map`
  return existsSync(map) ? (JSON.parse(readFileSync(map, "utf8")) as { sources: string[] }).sources : []
}
