import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, beforeAll, describe, expect, test, vi } from "vite-plus/test"

import { PublishedPackage, builtPath, builtPathOrNone, type PackedPackage, type PublishedRepo } from "spell/cli/publish"

/**
 * `PublishedPackage` on a made-up repo, `spell-fake`:  its staging folder, the published `package.json`, `npm pack`
 * and the checks.
 */
const ROOT = mkdtempSync(join(tmpdir(), "spell-fake-pkg-"))
afterAll(() => rmSync(ROOT, { recursive: true, force: true }))

// esbuild loads on the first build;  `npm pack` is a process of its own
vi.setConfig({ testTimeout: 60_000 })

const MANIFEST = {
  name: "spell-fake",
  version: "0.0.1",
  private: true,
  description: "a made-up repo",
  type: "module",
  workspaces: ["spell-*"],
  exports: {
    "./things": { "spell-fake-source": "./src/things/index.ts", default: "./src/things/index.ts" },
    "./vite.config.ts": "./vite.config.ts",
    "./*": { "spell-fake-source": ["./src/*.ts"], default: "./src/*" }
  },
  scripts: { postinstall: "node tools/links.ts" },
  dependencies: { spell: "workspace:*", "vite-plus": "catalog:", lodash: "^4.17.21" },
  devDependencies: { typescript: "^7.0.2" },
  sideEffects: ["./src/things/index.ts", "**/*.css", "./site/x.ts"],
  bin: { fake: "./bin/fake.mjs", "fake-types": "./bin/fake-types.ts" },
  spell: { commands: "./src/cli/commands.ts", hooks: "./src/cli/hooks.ts" },
  spellPublish: {
    bin: { fake: "cli/main", "fake-types": "cli/main" },
    files: ["templates"],
    sideEffects: ["things/setup.ts"]
  }
}

const REPO: PublishedRepo = {
  name: MANIFEST.name,
  root: join(ROOT, "repo"),
  manifest: MANIFEST,
  settings: MANIFEST.spellPublish
}

write("package.json", JSON.stringify(MANIFEST))
write("README.md", "# spell-fake\n")
write("src/things/index.ts", "export const thing = 1\n")
write("src/cli/main.ts", 'console.log("fake")\n')
write("src/cli/commands.ts", "export default () => {}\n")
write("src/cli/kitCheckout.ts", "export const checkoutToRun = () => undefined\n")
write("templates/page.html", "<p>page</p>\n")

const pkg = new PublishedPackage(REPO, join(ROOT, "stage"), "2.0.0", { "spell-ui": "2.0.0" }, { "vite-plus": "1.0.0" })
let manifest: Record<string, unknown>
let packed: PackedPackage
beforeAll(async () => {
  await pkg.stage()
  manifest = JSON.parse(readFileSync(join(ROOT, "stage", "package.json"), "utf8"))
  packed = pkg.pack(ROOT)
})

describe("PublishedPackage.manifest()", () => {
  test("the one version;  yarn's versions made npm's;  the extra dependencies added", () => {
    expect(manifest.version).toBe("2.0.0")
    expect(manifest.dependencies).toEqual({
      spell: "2.0.0",
      "vite-plus": "1.0.0",
      lodash: "^4.17.21",
      "spell-ui": "2.0.0"
    })
  })

  test("nothing only a checkout needs", () => {
    for (const field of ["private", "workspaces", "scripts", "devDependencies", "spellPublish"]) {
      expect(manifest).not.toHaveProperty(field)
    }
  })

  test("exports at the built files;  every folder's index its own name;  what doesn't ship dropped", () => {
    const exports = manifest.exports as Record<string, unknown>
    expect(exports["./things"]).toBe("./dist/things/index.js")
    expect(exports["./cli"]).toBeUndefined()
    expect(exports["./vite.config.ts"]).toBeUndefined()
    expect(exports["./*"]).toEqual({ types: "./dist/*.d.ts", default: "./dist/*.js" })
  })

  test("bins, files, sideEffects and the spell entry at their published paths", () => {
    expect(manifest.bin).toEqual({ fake: "./bin/fake.mjs", "fake-types": "./bin/fake-types.js" })
    expect(manifest.files).toEqual(["README.md", "bin", "dist", "templates"])
    expect(manifest.sideEffects).toEqual(["./dist/things/index.js", "**/*.css", "./dist/things/setup.js"])
    // `hooks` names a file that isn't there:  dropped
    expect(manifest.spell).toEqual({ commands: "./dist/cli/commands.js" })
  })

  // epic `repo-split` T69:  `SPELL_KIT` runs a checkout instead
  test("a bin node runs in a checkout hands off to SPELL_KIT's;  a .ts one runs the build alone", () => {
    expect(readFileSync(join(ROOT, "stage", "bin", "fake.mjs"), "utf8")).toContain(
      'await import(checkoutToRun("bin/fake.mjs", import.meta.url) ?? "../dist/cli/main.js")'
    )
    const types = readFileSync(join(ROOT, "stage", "bin", "fake-types.js"), "utf8")
    expect(types).toContain('await import("../dist/cli/main.js")')
    expect(types).not.toContain("checkoutToRun")
  })

  test("a folder's sideEffects go to its dist/<folder>/:  import \"spell/ui\" isn't dropped (epic repo-split P22)", () => {
    const folders = ["ui", "epic"]
    expect(builtPathOrNone("./ui/src/index.ts", folders)).toEqual(["./dist/ui/index.js"])
    expect(builtPathOrNone("./ui/src/components/*/index.ts", folders)).toEqual(["./dist/ui/components/*/index.js"])
    expect(builtPathOrNone("./epic/**", folders)).toEqual(["./dist/epic/**"])
    expect(builtPathOrNone("./ui/site/_src/site.ts", folders)).toEqual([])
    expect(builtPathOrNone("./app/**", folders)).toEqual([])
  })
})

describe("PublishedPackage.pack() / checks()", () => {
  test("npm packs exactly the staging folder, and every check passes", () => {
    expect(packed).toMatchObject({ name: "spell-fake", version: "2.0.0", tgz: join(ROOT, "spell-fake-2.0.0.tgz") })
    expect(packed.files.sort()).toEqual([
      "README.md",
      "bin/fake-types.js",
      "bin/fake.mjs",
      "dist/cli/commands.js",
      "dist/cli/kitCheckout.js",
      "dist/cli/main.js",
      "dist/things/index.js",
      "package.json",
      "templates/page.html"
    ])
    expect(pkg.checks(packed).filter((check) => !check.ok)).toEqual([])
  })
})

describe("builtPath()", () => {
  test("a src/ path made a dist/ one;  declarations and other paths as they are", () => {
    expect(builtPath("./src/x/y.tsx")).toBe("./dist/x/y.js")
    expect(builtPath("src/tools/_assets")).toBe("dist/tools/_assets")
    expect(builtPath("./src/window.mjs")).toBe("./dist/window.mjs")
    expect(builtPath("./src/types/index.d.ts")).toBe("./dist/types/index.d.ts")
    expect(builtPath("templates")).toBe("templates")
  })
})

describe("what npm doesn't install (epic-engine P66)", () => {
  const leanRoot = join(ROOT, "lean")
  const leanManifest = {
    name: "spell-lean",
    version: "0.0.1",
    type: "module",
    dependencies: { chalk: "^5", heavy: "^1", tool: "catalog:" },
    peerDependencies: { "solid-js": "2.0.0" },
    peerDependenciesMeta: { "solid-js": { optional: true } },
    spellPublish: { optionalPeers: ["heavy", "tool"], pinnedBy: { formatter: "pinner" } }
  }
  const lean = (settings: PublishedRepo["settings"] = leanManifest.spellPublish) =>
    new PublishedPackage(
      { name: "spell-lean", root: leanRoot, manifest: leanManifest, settings },
      join(ROOT, "lean-stage"),
      "2.0.0",
      {},
      { tool: "1.2.3" }
    )
  mkdirSync(join(ROOT, "lean-stage"), { recursive: true })
  mkdirSync(join(leanRoot, "node_modules", "pinner"), { recursive: true })
  writeFileSync(join(leanRoot, "package.json"), JSON.stringify(leanManifest))
  writeFileSync(
    join(leanRoot, "node_modules", "pinner", "package.json"),
    JSON.stringify({ name: "pinner", version: "1.0.0", dependencies: { formatter: "=0.70.0" } })
  )

  test("optionalPeers leave dependencies, as optional peers at their versions;  a peer already there stays", () => {
    const published = lean().manifest()
    expect(published.dependencies).toEqual({ chalk: "^5", formatter: "0.70.0" })
    expect(published.peerDependencies).toEqual({ "solid-js": "2.0.0", heavy: "^1", tool: "1.2.3" })
    expect(published.peerDependenciesMeta).toEqual({
      "solid-js": { optional: true },
      heavy: { optional: true },
      tool: { optional: true }
    })
  })

  test("pinnedBy:  the version the other package pins, without its =", () => {
    expect((lean().manifest().dependencies as Record<string, string>).formatter).toBe("0.70.0")
  })

  // epic `solid-2-final` P24:  any Solid 2 from the kit's on, while the kit itself stays on its one
  test("peerRanges:  a peer at its range, not the kit's exact pin;  an optional peer too", () => {
    const published = lean({ ...leanManifest.spellPublish, peerRanges: { "solid-js": "^2.0.0", heavy: "^1.2" } })
    expect(published.manifest().peerDependencies).toEqual({ "solid-js": "^2.0.0", heavy: "^1.2", tool: "1.2.3" })
    expect(leanManifest.peerDependencies["solid-js"]).toBe("2.0.0")
  })

  test("a stale list throws, naming what to fix", () => {
    expect(() => lean({ peerRanges: { gone: "^1" } }).manifest()).toThrow(/"peerRanges" names gone, not a peer/)
    expect(() => lean({ optionalPeers: ["gone"] }).manifest()).toThrow(/"optionalPeers" names gone/)
    expect(() => lean({ pinnedBy: { other: "pinner" } }).manifest()).toThrow(/pinner doesn't depend on other/)
  })
})

describe("a folder's own commands", () => {
  // epic `repo-split` T71:  `epic` from npm's `spell` ran the build alone, ignoring the project's .spell/kit.json5
  test("written where its package.json has them, runnable:  the checkout the project names, else the build", async () => {
    const root = join(ROOT, "kit")
    const folderRoot = join(root, "tool")
    mkdirSync(join(root, "src"), { recursive: true })
    mkdirSync(join(folderRoot, "src", "cli"), { recursive: true })
    writeFileSync(join(root, "src", "index.ts"), "export const kit = 1\n")
    writeFileSync(join(folderRoot, "src", "cli", "toolMain.ts"), "export const main = 1\n")
    const kitManifest = { name: "kit", version: "0.0.1", type: "module", spellPublish: {} }
    const folderManifest = { name: "kit-tool", version: "0.0.1", bin: { tool: "bin/tool" } }
    const folder: PublishedRepo = {
      name: "kit/tool",
      root: folderRoot,
      manifest: folderManifest,
      settings: { bin: { tool: "cli/toolMain" } }
    }
    const stage = join(ROOT, "kit-stage")
    const kit = new PublishedPackage(
      { name: "kit", root, manifest: kitManifest, settings: {} },
      stage,
      "2.0.0",
      {},
      {},
      [folder]
    )
    await kit.stage()
    const bin = join(stage, "tool", "bin", "tool")
    expect(readFileSync(bin, "utf8")).toContain(
      'import { checkoutToRun } from "../../dist/cli/kitCheckout.js"\n' +
        'await import(checkoutToRun("tool/bin/tool", import.meta.url) ?? "../../dist/tool/cli/toolMain.js")\n'
    )
    expect(statSync(bin).mode & 0o111).toBeTruthy()
  })
})

/** Write `content` to `path` in the made-up repo, making its folders. */
function write(path: string, content: string) {
  mkdirSync(dirname(join(REPO.root, path)), { recursive: true })
  writeFileSync(join(REPO.root, path), content)
}
