import { execFile } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { promisify } from "node:util"
import { afterAll, describe, expect, test } from "vite-plus/test"

import { SRV } from "spell/server"
import { fakeMainCheckout, fakeWorktree } from "spell/server/test/checkouts"

/** The kit:  its tests are in its `tests/`. */
const KIT = join(import.meta.dirname, "../..")

/** Write `text` at `path` under `root`, making folders. */
function put(root: string, path: string, text: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true })
  writeFileSync(join(root, path), text)
}

/**
 * An install as the top repo `spell` holds one (epic `repo-split` P8):  `yarn.lock` and `node_modules/` at `top`,
 * each package a folder of its own, linked in as `node_modules/<name>`.
 */
function install(top: string, packages: Record<string, string>): void {
  put(top, "yarn.lock", "# lock\n")
  for (const [name, folder] of Object.entries(packages)) {
    put(top, `${folder}/package.json`, JSON.stringify({ name }))
    mkdirSync(dirname(join(top, "node_modules", name)), { recursive: true })
    symlinkSync(join(top, folder), join(top, "node_modules", name))
  }
}

/** A bundle whose build is a `node -e` script:  it writes `out/entry.js`, or fails when `src/FAIL` exists. */
const SPEC: SRV.BundleSpec = {
  name: "demo",
  title: "a demo bundle",
  package: "@demo/pkg",
  cwd: ".",
  run: [
    process.execPath,
    "-e",
    `const fs = require("fs");  if (fs.existsSync("src/FAIL")) process.exit(3);  fs.mkdirSync("out", { recursive: true });  fs.writeFileSync("out/entry.js", "built")`
  ],
  output: "out",
  entry: "entry.js",
  sources: ["@demo/pkg/src", "@demo/pkg/config.ts", "@demo/pkg/missing.ts", "yarn.lock"]
}

describe("Bundle", () => {
  // the package `@demo/pkg` in its own folder, `pkg/`, beside the checkout, `app/`
  const root = mkdtempSync(join(tmpdir(), "assembler-bundle-"))
  install(root, { "@demo/pkg": "pkg" })
  mkdirSync(join(root, "app"))
  put(root, "pkg/src/a.ts", "a")
  put(root, "pkg/src/deep/b.tsx", "b")
  put(root, "pkg/src/a.test.ts", "test")
  put(root, "pkg/src/deep/b.browser.test.tsx", "test")
  put(root, "pkg/src/__snapshots__/a.test.ts.snap", "snap")
  put(root, "pkg/src/.hidden", "dot")
  put(root, "pkg/src/icons/icon-packs/pack/x.svg", "<svg/>")
  put(root, "pkg/config.ts", "config")
  const bundle = new SRV.Bundle(join(root, "app"), SPEC)

  afterAll(() => rmSync(root, { recursive: true, force: true }))

  test("its sources:  every file under them, sorted;  NEVER tests, snapshots, dot files or the icon packs", () => {
    // a package's by its name, the install's root's by their path:  the same wherever the repos are
    expect(bundle.sourceFiles()).toEqual([
      "@demo/pkg/config.ts",
      "@demo/pkg/src/a.ts",
      "@demo/pkg/src/deep/b.tsx",
      "yarn.lock"
    ])
    expect(bundle.outputDir).toBe(join(realpathSync(root), "pkg/out"))
  })

  test("stale until built, current after;  stale again when a source changes, or its entry goes", () => {
    expect(bundle.check()).toEqual({
      name: "demo",
      output: "../pkg/out",
      sources: bundle.sourcesHash(),
      stale: "never built"
    })
    const built = bundle.build({ stdio: "ignore" })
    expect(built).toMatchObject({ name: "demo", sources: bundle.sourcesHash() })
    expect(bundle.record()).toMatchObject({ sources: built.sources })
    expect(bundle.isStale).toBe(false)

    put(root, "pkg/src/a.test.ts", "a test changed")
    expect(bundle.isStale).toBe(false)
    put(root, "pkg/src/a.ts", "a changed")
    expect(bundle.check().stale).toBe("built from older sources")
    bundle.build({ stdio: "ignore" })
    expect(bundle.isStale).toBe(false)

    put(root, "pkg/missing.ts", "now there")
    expect(bundle.check().stale).toBe("built from older sources")
    bundle.build({ stdio: "ignore" })
    const later = new Date(Date.now() + 60_000)
    utimesSync(join(root, "pkg/out/entry.js"), later, later)
    // built by hand from the same sources (epic `epic-engine` I363):  the same bytes, written again
    expect(bundle.check().stale).toBeUndefined()
    put(root, "pkg/out/entry.js", "someone else's")
    utimesSync(join(root, "pkg/out/entry.js"), later, later)
    expect(bundle.check().stale).toBe("entry.js changed since")
    rmSync(join(root, "pkg/out/entry.js"))
    expect(bundle.check().stale).toBe("no entry.js")
  })

  test("a failed build throws, naming the command, and records nothing", () => {
    rmSync(join(root, "pkg/out"), { recursive: true, force: true })
    put(root, "pkg/src/FAIL", "")
    expect(() => bundle.build({ stdio: "ignore" })).toThrow(
      /^Bundle\.build\(\):  `.+` \(in \.\.\/pkg\) failed:  exit 3$/
    )
    expect(existsSync(bundle.recordFile)).toBe(false)
    expect(bundle.check().stale).toBe("never built")
  })
})

// epic `epic-engine` I364:  only the entry was looked for, so a missing engine or chunk was never built again
describe("Bundle.check():  every file the build made is required", () => {
  const root = mkdtempSync(join(tmpdir(), "assembler-bundle-made-"))
  install(root, { "@demo/made": "made" })
  mkdirSync(join(root, "app"))
  put(root, "made/src/a.ts", "a")
  put(root, "made/icons/x.svg", "<svg/>")
  const bundle = new SRV.Bundle(join(root, "app"), {
    ...SPEC,
    package: "@demo/made",
    sources: ["@demo/made/src"],
    generated: ["out", "beside.js", "never-written"],
    run: [
      process.execPath,
      "-e",
      `const fs = require("fs");
      fs.rmSync("out", { recursive: true, force: true });
      fs.mkdirSync("out/engines", { recursive: true });
      fs.mkdirSync("out/engines.building-123");
      for (const file of ["out/entry.js", "out/engines/code.js", "out/chunk-Bq3xZ9aP.js", "out/engines.building-123/left.js", "beside.js"])
        fs.writeFileSync(file, "built");
      fs.symlinkSync("../icons", "out/icon-packs")`
    ]
  })

  afterAll(() => rmSync(root, { recursive: true, force: true }))

  test.each([
    ["a lazy engine", "out/engines/code.js"],
    ["a chunk", "out/chunk-Bq3xZ9aP.js"],
    ["a whole folder", "out/engines", "out/engines/code.js"],
    ["a file beside its folder", "beside.js"],
    ["a link", "out/icon-packs"]
  ])("stale without %s, %s;  current once built again", (_what, path, named = path) => {
    bundle.build({ stdio: "ignore" })
    expect(bundle.isStale).toBe(false)
    rmSync(join(root, "made", path), { recursive: true, force: true })
    expect(bundle.check().stale).toBe(`no ${named}`)
    bundle.build({ stdio: "ignore" })
    expect(bundle.isStale).toBe(false)
  })

  test("not what another run was still building, nor a generated path it never wrote", () => {
    bundle.build({ stdio: "ignore" })
    rmSync(join(root, "made/out/engines.building-123"), { recursive: true })
    expect(bundle.isStale).toBe(false)
  })
})

/** An install holding Spell UI's and spell-epic's packages, each its own repo beside the checkout, `app/`. */
function top(): string {
  const dir = mkdtempSync(join(tmpdir(), "assembler-bundles-"))
  install(dir, { "spell-ui": "ui", "spell-epic": "epic" })
  mkdirSync(join(dir, "spell-app"))
  return dir
}

/** Every bundle's folder, as spell-app's root `package.json` would name them, the committed ones first. */
const BUNDLES = [
  "../ui/src/components/ui-root",
  "../ui/site/_assets",
  "../ui/engines",
  "../epic/src/components/__pack",
  "../epic/src/tools/_assets/spell-ui"
]

// epic `epic-engine` P54 (Owen, Q61:  "Only in a worktree")
describe("a committed bundle", () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "assembler-committed-")))
  install(dir, { "@demo/gen": "gen" })
  put(dir, "gen/src/a.ts", "a")
  const main = fakeMainCheckout(join(dir))
  const worktree = fakeWorktree(main, join(dir, "w"))
  /** its check passes while `gen/OK` exists */
  const SPEC_COMMITTED: SRV.BundleSpec = {
    ...SPEC,
    package: "@demo/gen",
    sources: ["@demo/gen/src"],
    committed: true,
    check: [process.execPath, "-e", `process.exit(require("fs").existsSync("OK") ? 0 : 1)`]
  }
  const inWorktree = new SRV.Bundle(worktree, SPEC_COMMITTED)
  const inMain = new SRV.Bundle(main, SPEC_COMMITTED)

  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  test("in a worktree:  stale with no record and a failing check;  built, its record in the install's cache", () => {
    expect(inWorktree.isWorktree).toBe(true)
    expect(inWorktree.buildsWhenStale).toBe(true)
    put(dir, "gen/out/entry.js", "old")
    expect(inWorktree.check().stale).toBe("never built here")
    inWorktree.build({ stdio: "ignore" })
    // never beside the file it writes:  that's committed
    expect(inWorktree.recordFile).toBe(join(dir, "node_modules/.cache/spell-bundles/demo.json"))
    expect(existsSync(join(dir, "gen/out", SRV.BUNDLE_RECORD))).toBe(false)
    expect(inWorktree.isStale).toBe(false)
    // a merge rewriting it says nothing;  its sources changing does
    const later = new Date(Date.now() + 60_000)
    utimesSync(join(dir, "gen/out/entry.js"), later, later)
    expect(inWorktree.isStale).toBe(false)
    put(dir, "gen/src/a.ts", "a changed")
    expect(inWorktree.check().stale).toBe("built from older sources")
    rmSync(inWorktree.recordFile)
  })

  test("in a worktree, no record:  a passing check is recorded as current", () => {
    put(dir, "gen/OK", "")
    expect(inWorktree.check().stale).toBeUndefined()
    expect(inWorktree.record()?.sources).toBe(inWorktree.sourcesHash())
    rmSync(join(dir, "gen/OK"))
    rmSync(inWorktree.recordFile)
  })

  test("in the main checkout:  never built by --stale;  its check says, with what to run", () => {
    expect(inMain.isWorktree).toBe(false)
    expect(inMain.buildsWhenStale).toBe(false)
    expect(inMain.check()).toMatchObject({ stale: "its check failed", fix: expect.stringMatching(/^run .+ in gen\/$/) })
    put(dir, "gen/OK", "")
    expect(inMain.check().stale).toBeUndefined()
    // no record:  the main checkout goes by its check alone
    expect(existsSync(inMain.recordFile)).toBe(false)
    rmSync(join(dir, "gen/out/entry.js"))
    expect(inMain.check()).toMatchObject({ stale: "no entry.js", fix: expect.stringContaining("run ") })
  })
})

// epic `spell-main` P4 (Owen, Q3:  A):  the main checkout's servers rewrite nothing git tracks
describe("a bundle that writes committed files beside its own (keeps)", () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "assembler-keeps-")))
  install(dir, { "@demo/pack": "pack" })
  put(dir, "pack/src/a.ts", "a")
  const main = fakeMainCheckout(join(dir))
  const worktree = fakeWorktree(main, join(dir, "w"))
  /** writes its git-ignored script and a committed catalog beside it, from the source */
  const SPEC_KEEPS: SRV.BundleSpec = {
    ...SPEC,
    package: "@demo/pack",
    sources: ["@demo/pack/src"],
    run: [
      process.execPath,
      "-e",
      `const fs = require("fs");  fs.mkdirSync("out", { recursive: true });  fs.writeFileSync("out/entry.js", "built");  ` +
        `fs.writeFileSync("out/demo.catalog.ts", "from " + fs.readFileSync("src/a.ts", "utf8"))`
    ],
    keeps: ["out/demo.catalog.ts"]
  }

  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  test("in the main checkout:  built, but a committed file it changed is put back, and named", () => {
    put(dir, "pack/out/demo.catalog.ts", "from an older a")
    const built = new SRV.Bundle(main, SPEC_KEEPS).build({ stdio: "ignore" })
    expect(readFileSync(join(dir, "pack/out/entry.js"), "utf8")).toBe("built")
    expect(readFileSync(join(dir, "pack/out/demo.catalog.ts"), "utf8")).toBe("from an older a")
    expect(built.kept).toEqual(["pack/out/demo.catalog.ts"])
  })

  test("in a worktree:  the rewrite stays, the fix to commit", () => {
    const built = new SRV.Bundle(worktree, SPEC_KEEPS).build({ stdio: "ignore" })
    expect(readFileSync(join(dir, "pack/out/demo.catalog.ts"), "utf8")).toBe("from a")
    expect(built.kept).toBeUndefined()
    // current:  nothing to put back in the main checkout either
    expect(new SRV.Bundle(main, SPEC_KEEPS).build({ stdio: "ignore" }).kept).toBeUndefined()
  })
})

describe("Bundle sources", () => {
  // the ONE package `spell` at the root, spell-epic its `epic/`:  the epics pack and the docs bundle write beside
  // each other's sources
  const root = realpathSync(mkdtempSync(join(tmpdir(), "assembler-generated-")))
  install(root, { spell: ".", "spell-epic": "epic" })
  put(root, "epic/src/tool/Tool.ts", "tool")
  put(root, "epic/src/components/__pack/epics.pack.js", "pack")
  put(root, "epic/src/docs/__data/components.json5", "{}")
  put(root, "epic/src/tools/_assets/spell-ui.js", "loader")
  put(root, "epic/src/tools/_assets/spell-ui/main.js", "bundle")
  put(root, "epic/src/tools/_assets/spell-comments.js", "comments")
  put(root, "epic/src/tools/_assets/emoji/cldr/a.js", "emoji")
  put(root, "epic/src/tools/_assets/spell-doc-runtime.js", "runtime")
  afterAll(() => rmSync(root, { recursive: true, force: true }))

  /** a bundle of `SRV.BUNDLES`, by name */
  const bundleOf = (name: string) =>
    new SRV.Bundle(
      root,
      SRV.BUNDLES.find((spec) => spec.name === name)!
    )

  test("never what any bundle generates, nor its own entry:  so no build makes another stale", () => {
    const epicFiles = (name: string) =>
      bundleOf(name)
        .sourceFiles()
        .filter((file) => file.startsWith("spell/epic/"))
    // the docs bundle's own classic loader, `spell-ui.js`, is committed:  a source of both
    expect(epicFiles("epics-pack")).toEqual([
      "spell/epic/src/tool/Tool.ts",
      "spell/epic/src/tools/_assets/spell-doc-runtime.js",
      "spell/epic/src/tools/_assets/spell-ui.js"
    ])
    expect(epicFiles("epic-docs")).toEqual(epicFiles("epics-pack"))
  })
})

describe("a build script's steps", () => {
  // the ONE package `spell` at the root, Spell UI's packs in its `ui/`, and a bundle's output folder, `site/out/`
  const root = mkdtempSync(join(tmpdir(), "assembler-bundle-steps-"))
  install(root, { spell: "." })
  put(root, "ui/src/icons/icon-packs/lucide/x.svg", "<svg/>")
  put(root, "ui/src/sounds/sound-library/click.ogg", "ogg")
  const out = join(root, "site/out")
  afterAll(() => rmSync(root, { recursive: true, force: true }))

  test("clearOutput() empties the folder but the built-in files' links;  linkBuiltInFiles() links them, relative", () => {
    put(root, "site/out/old-chunk.js", "old")
    put(root, "site/out/.bundle.json", "{}")
    SRV.Bundle.linkBuiltInFiles(out)
    SRV.Bundle.linkBuiltInFiles(out)
    SRV.Bundle.clearOutput(out)
    expect(readdirSync(out).toSorted()).toEqual(["icon-packs", "sound-library"])
    expect(readlinkSync(join(out, "icon-packs"))).toBe("../../ui/src/icons/icon-packs")
    expect(existsSync(join(out, "icon-packs/lucide/x.svg"))).toBe(true)
    expect(readlinkSync(join(out, "sound-library"))).toBe("../../ui/src/sounds/sound-library")
    expect(existsSync(join(out, "sound-library/click.ogg"))).toBe(true)
  })

  test("linkBuiltInFiles() points a link from another layout again", () => {
    rmSync(join(out, "icon-packs"))
    symlinkSync("../../../ui/src/icons/icon-packs", join(out, "icon-packs"))
    SRV.Bundle.linkBuiltInFiles(out)
    expect(readlinkSync(join(out, "icon-packs"))).toBe("../../ui/src/icons/icon-packs")
  })

  test("sizeReport():  the eager files (the entries and what they import statically), the totals, the lazy chunks", () => {
    put(root, "site/out/site.js", 'import "./shared.js";const lazy = () => import("./lazy.js")')
    put(root, "site/out/shared.js", "export const a = 1")
    put(root, "site/out/lazy.js", "export const b = 2")
    put(root, "site/out/site.css", "a{}")
    put(root, "site/out/font.woff2", "font")
    const lines = SRV.Bundle.sizeReport({ name: "site", folder: out, seconds: 1.23, entries: ["site.css", "site.js"] })
    expect(lines[0]).toMatch(/^site bundle \(1\.2s\):  .*site\/out\/$/)
    expect(lines.slice(1, -2).map((line) => line.trim().split(/\s+/)[0])).toEqual(["site.js", "shared.js", "site.css"])
    expect(lines.at(-2)).toMatch(/all 5 files/)
    expect(lines.at(-1)).toMatch(/^  biggest lazy:  (lazy\.js|font\.woff2) .*, (lazy\.js|font\.woff2) /)
    const only = SRV.Bundle.sizeReport({ name: "b", folder: out, seconds: 0, entries: ["site.js"], only: /\.js$/ })
    expect(only.at(-2)).toMatch(/all 3 files/)
  })

  // epic `solid-2-final` P1:  brotli is the size budgets' unit
  test("firstLoad():  the eager files' sizes raw, gzipped and brotli, summed;  the rest lazy", () => {
    const load = SRV.Bundle.firstLoad({ folder: out, entries: ["site.js"], only: /\.js$/ })
    expect(load.files.map((size) => size.file).sort()).toEqual(["shared.js", "site.js"])
    expect(load.lazy.map((size) => size.file)).toEqual(["lazy.js"])
    expect(load.raw).toBe(load.files[0]!.raw + load.files[1]!.raw)
    expect(load.brotli).toBe(load.files[0]!.brotli + load.files[1]!.brotli)
    const big = Buffer.from("spell ".repeat(2000))
    const sizes = SRV.Bundle.sizesOf(big)
    expect(sizes.raw).toBe(12_000)
    expect(sizes.brotli).toBeLessThan(sizes.gzip)
  })
})

describe("Bundle.all()", () => {
  const dir = top()
  const repo = join(dir, "spell-app")
  put(repo, "package.json", JSON.stringify({ pageServer: { bundles: BUNDLES } }))

  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  test("every bundle, or the ones named, in that order;  an unknown name says which there are", () => {
    expect(SRV.Bundle.all(repo).map((bundle) => bundle.name)).toEqual(["ui-root", "ui-site", "ui-engines", "epics-pack", "epic-docs"])
    expect(SRV.Bundle.all(repo, ["epics-pack", "ui-site"]).map((bundle) => bundle.outputDir)).toEqual([
      join(realpathSync(dir), "epic/src/components/__pack"),
      join(realpathSync(dir), "ui/site/_assets")
    ])
    expect(SRV.Bundle.all(repo).map((bundle) => bundle.output)).toEqual(BUNDLES)
    expect(() => SRV.Bundle.all(repo, ["nope"])).toThrow(
      "Bundle.all():  no bundle 'nope';  bundles:  ui-root, ui-site, ui-engines, epics-pack, epic-docs"
    )
  })
})

describe("Bundle.specs()", () => {
  const dir = top()

  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  /** A checkout under `dir` whose `package.json` is `json` (none:  no file) */
  function checkout(name: string, json?: unknown): string {
    if (json !== undefined) put(dir, `${name}/package.json`, JSON.stringify(json))
    return join(dir, name)
  }

  test("the folders the root's package.json names, in its order, each with the bundle that builds into it", () => {
    const only = checkout("only", { pageServer: { bundles: ["../ui/site/_assets", "../ui/src/components/ui-root"] } })
    expect(SRV.Bundle.specs(only).map((spec) => spec.name)).toEqual(["ui-site", "ui-root"])
  })

  test("none without a list, as the page server;  a folder no bundle builds into throws", () => {
    expect(SRV.Bundle.specs(checkout("none"))).toEqual([])
    expect(SRV.Bundle.specs(checkout("bare", { name: "x" }))).toEqual([])
    const odd = checkout("odd", { pageServer: { bundles: ["../spell-nope/_assets"] } })
    expect(() => SRV.Bundle.specs(odd)).toThrow("Bundle.specs():  no bundle builds into '../spell-nope/_assets'")
  })

  test("a checkout naming every bundle's folder gets every bundle, each once", () => {
    const every = checkout("every", { pageServer: { bundles: BUNDLES } })
    const outputs = SRV.Bundle.specs(every).map((spec) => spec.name)
    expect([...outputs].sort()).toEqual(SRV.BUNDLES.map((spec) => spec.name).sort())
    expect(new Set(outputs).size).toBe(outputs.length)
  })
})

// two page servers watch one worktree, its own and main's:  each starts a check when a source changes
describe("builds of one bundle take turns (epic `epic-engine` I363)", () => {
  const top = mkdtempSync(join(tmpdir(), "assembler-bundle-turns-"))
  install(top, { "@demo/pkg": "pkg" })
  put(top, "pkg/src/a.ts", "a")

  afterAll(() => rmSync(top, { recursive: true, force: true }))

  test("two that find it stale at once build it once;  the second finds it current", { timeout: 60_000 }, async () => {
    const write = `const fs = require("fs");  fs.appendFileSync("runs", "x");  setTimeout(() => {
      fs.mkdirSync("out", { recursive: true });  fs.writeFileSync("out/entry.js", "built")
    }, 1000)`
    const spec = { ...SPEC, run: [process.execPath, "-e", write] }
    // each a process of its own, as the servers' `spell bundle --stale`:  it waits till both have found it stale
    const check = `
      import { existsSync, writeFileSync } from "node:fs"
      import { SRV } from "spell/server"
      const [top, spec, me, other] = JSON.parse(process.env.TURN)
      const bundle = new SRV.Bundle(top, spec)
      if (!bundle.isStale) throw new Error("not stale to start with")
      writeFileSync(top + "/ready-" + me, "")
      while (!existsSync(top + "/ready-" + other)) await new Promise((done) => setTimeout(done, 20))
      bundle.buildIfStale({ stdio: "ignore" })
    `
    const run = (me: string, other: string) =>
      promisify(execFile)(process.execPath, ["--import", "spell/toolchain/tsx", "--input-type=module", "-e", check], {
        cwd: KIT,
        timeout: 50_000,
        env: {
          ...process.env,
          TSX_TSCONFIG_PATH: join(KIT, "tsconfig.node.json"),
          TURN: JSON.stringify([top, spec, me, other])
        }
      })
    await Promise.all([run("a", "b"), run("b", "a")])
    expect(readFileSync(join(top, "pkg/runs"), "utf8")).toBe("x")
    expect(new SRV.Bundle(top, spec).isStale).toBe(false)
  })
})

// the ONE list, as the kit's settings merge it:  Spell UI's part names its site's bundle, epic/'s its pack and docs
// bundle (spell-app's own test until epic `repo-split` P16)
describe("the kit's bundles", () => {
  test("the installed repos' settings name every bundle, each once", () => {
    const outputs = SRV.Bundle.specs(KIT).map((spec) => spec.name)
    expect([...outputs].sort()).toEqual(SRV.BUNDLES.map((spec) => spec.name).sort())
    expect(new Set(outputs).size).toBe(outputs.length)
  })
})
