import { execFileSync } from "node:child_process"
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { basename, dirname, join, posix, relative, sep } from "node:path"

import {
  DIST,
  DOC_FILES,
  KEPT_FIELDS,
  PackageBuild,
  type BuildReport,
  type PackedPackage,
  type PublishCheck,
  type PublishedRepo,
  type SourceManifest
} from "spell/cli/publish"

/****************
 * ### PublishedPackage
 * One repo's npm package:  its staging folder (`dist-packs/stage/<name>/`), exactly what ships, then packed.
 * - `stage()`:  the build (`PackageBuild`), its bins, its docs and other files, and the PUBLISHED `package.json`
 *   (`manifest()`);  the checkout's own `package.json` never changes (the kit's stays `private`, with its
 *   `workspaces`, for yarn).
 * - `pack()`:  `npm pack` of the staging folder, into `dist-packs/`.
 * - `checks()`:  what the packed file list and the published `package.json` must hold.
 ****************/
export class PublishedPackage {
  /** What the build reported, once `stage()` ran. */
  built?: BuildReport

  /** Does it ship its own copy of the kit's element code on purpose (the `spell-ui` bundle, Q63)? */
  holdsElementCode = false

  constructor(
    readonly repo: PublishedRepo,
    /** its staging folder, absolute */
    readonly stageDir: string,
    /** the one version every package publishes at */
    readonly version: string,
    /**
     * the published `dependencies` of each name, beyond its own:  the kit's names every other package
     * (`npm install spell` brings everything)
     */
    readonly extraDependencies: Record<string, string> = {},
    /** the yarn `catalog:` versions, by package (the kit's `.yarnrc.yml`) */
    readonly catalog: Record<string, string> = {},
    /**
     * the kit's folders, built into this ONE package (epic `repo-split` P20, Q62):  each into `dist/<folder>/`
     * (`spell/ui/core` => `dist/ui/core.js`), its `files` into `<folder>/`, its commands in `<folder>/package.json`
     */
    readonly folders: PublishedRepo[] = []
  ) {}

  /** The package's name. */
  get name(): string {
    return this.repo.name
  }

  /** Build and fill the staging folder, emptied first.  Throws on a compile error. */
  async stage(): Promise<BuildReport> {
    rmSync(this.stageDir, { recursive: true, force: true })
    mkdirSync(this.stageDir, { recursive: true })
    this.built = await new PackageBuild(this.repo, this.stageDir, this.version).build()
    for (const folder of this.folders) this.addReport(await this.stageFolder(folder))
    this.writeBins()
    for (const file of readdirSync(this.repo.root)) {
      if (DOC_FILES.test(file)) cpSync(join(this.repo.root, file), join(this.stageDir, file))
    }
    copyFiles(this.repo, this.stageDir)
    writeFileSync(join(this.stageDir, "package.json"), `${JSON.stringify(this.manifest(), null, 2)}\n`)
    return this.built
  }

  /**
   * One of the kit's folders, built into the ONE package:  its code into `dist/<folder>/`, its `files` into
   * `<folder>/`, and a `<folder>/package.json` naming its commands (`"spell": { "commands" }`), which the published
   * kit finds by its `"spell": { "folders" }` (`kitFolders()`), and its `"pageServer"`, at the built paths:
   * the folder's own settings stay readable (the epic server's route modules, `repoSettings()`).
   */
  private async stageFolder(folder: PublishedRepo): Promise<BuildReport> {
    const name = basename(folder.root)
    const folderStage = join(this.stageDir, name)
    const report = await new PackageBuild(folder, folderStage, this.version, join(this.stageDir, DIST, name)).build()
    copyFiles(folder, folderStage)
    this.writeFolderBins(folder, folderStage)
    const fromFolder = (path: string) => builtPath(path).replace(/^(\.\/)?dist\//, `../${DIST}/${name}/`)
    const entry = folder.manifest.spell as Record<string, string> | undefined
    const shipped = Object.entries(entry ?? {})
      .map(([key, path]) => [key, fromFolder(path)] as const)
      .filter(([, path]) => existsSync(join(folderStage, path)))
    const manifest = {
      name: folder.manifest.name,
      version: this.version,
      private: true,
      type: "module",
      ...(shipped.length && { spell: Object.fromEntries(shipped) }),
      ...(folder.manifest.pageServer
        ? { pageServer: shippedPageServer(folder.manifest.pageServer, fromFolder, folderStage) }
        : {})
    }
    mkdirSync(folderStage, { recursive: true })
    writeFileSync(join(folderStage, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`)
    return report
  }

  /**
   * A folder's own commands, each where the folder's `package.json` has it (`epic/bin/epic`), importing its built
   * module:  so `spell` alone is enough to run `epic`, as a link on the `PATH` or from `spell epic` (epic `epic-engine`
   * P66).  A command the checkout has no `bin` entry for isn't written.
   * - It runs the checkout's own instead when `SPELL_KIT` or the project's `.spell/kit.json5` names one
   *   (`checkoutToRun()`, as `writeBins()`;  epic `repo-split` T71:  `epic` from npm's `spell` ignored the file).
   */
  private writeFolderBins(folder: PublishedRepo, folderStage: string): void {
    const own = (folder.manifest.bin ?? {}) as Record<string, string>
    for (const [name, module] of Object.entries(folder.settings.bin ?? {})) {
      if (!own[name]) continue
      const file = join(folderStage, own[name])
      const built = join(this.stageDir, DIST, basename(folder.root), `${module}.js`)
      mkdirSync(dirname(file), { recursive: true })
      const fromBin = (path: string) => relative(dirname(file), path).split(sep).join("/")
      const kitCheckout = join(this.stageDir, DIST, "cli", "kitCheckout.js")
      const ownPath = posix.join(basename(folder.root), posix.normalize(own[name]))
      writeFileSync(
        file,
        `#!/usr/bin/env node\n// \`${name}\`:  runs the built \`${module}\` (written by \`spell publish\`);\n` +
          "// a checkout of spell's instead, when SPELL_KIT or the project's .spell/kit.json5 names one\n" +
          `import { checkoutToRun } from "${fromBin(kitCheckout)}"\n` +
          `await import(checkoutToRun(${JSON.stringify(ownPath)}, import.meta.url) ?? "${fromBin(built)}")\n`
      )
      chmodSync(file, 0o755)
    }
  }

  /** `report`'s counts added to the package's own. */
  private addReport(report: BuildReport): void {
    const built = this.built!
    built.compiled += report.compiled
    built.modules += report.modules
    built.copied += report.copied
    built.declarations += report.declarations
    built.warnings.push(...report.warnings)
  }

  ////////////////
  // ## The published package.json
  ////////////////

  /**
   * The `package.json` npm publishes:  the checkout's, made for an install with no checkout.
   * - Kept:  `KEPT_FIELDS` (name, description, license, `peerDependencies` ...).
   * - `version`:  the one version.
   * - `dependencies`:  `workspace:*` => the one version, `catalog:` => the catalog's, plus `extraDependencies` and
   *   `"spellPublish": { "pinnedBy" }`, minus `"optionalPeers"`.
   * - `peerDependencies`:  the checkout's, plus each of `"optionalPeers"`, marked optional, at its `dependencies` version;
   *   then each of `"peerRanges"` at its range (`withPeerRanges()`)
   * - `exports`:  every name to its built file and declarations (`publishedExports()`).
   * - `bin`, `files`:  what `stage()` wrote.
   * - `sideEffects`, `"spell"` (its commands and hooks) and `"pageServer"`:  their `src/` paths made `dist/` ones.
   * - Dropped:  `private`, `workspaces`, `scripts` (the `postinstall` with them), `devDependencies`,
   *   `resolutions`, `publishConfig`, and the checkout's own settings (`spellTypes`, `spellPack`, `spellPublish` ...).
   */
  manifest(): Record<string, unknown> {
    const source = this.repo.manifest
    const out: Record<string, unknown> = {}
    for (const field of KEPT_FIELDS) if (source[field] !== undefined) out[field] = source[field]
    out.version = this.version
    const exports = { ...publishedExports(source, this.distFiles()), ...this.folderExports() }
    if (exports["."]) Object.assign(out, { main: "./dist/index.js", types: "./dist/index.d.ts" })
    out.exports = exports
    const bins = Object.keys(this.repo.settings.bin ?? {})
    if (bins.length) out.bin = Object.fromEntries(bins.map((name) => [name, `./${this.binPath(name)}`]))
    out.files = this.stagedEntries()
    const sideEffects = source.sideEffects
    const folderNames = this.folders.map((folder) => basename(folder.root))
    if (Array.isArray(sideEffects))
      out.sideEffects = [
        ...sideEffects.flatMap((entry: string) => builtPathOrNone(entry, folderNames)),
        ...this.publishedSideEffects()
      ]
    else if (sideEffects !== undefined) out.sideEffects = sideEffects
    out.dependencies = this.dependencies()
    this.addOptionalPeers(out)
    if (source.spell) out.spell = this.shippedSpellEntry(source.spell as Record<string, string>)
    if (this.folders.length)
      out.spell = { ...(out.spell as object), folders: this.folders.map((f) => basename(f.root)) }
    if (source.pageServer) out.pageServer = mapStrings(source.pageServer, builtPath)
    for (const field of ["peerDependencies", "optionalDependencies"] as const) {
      if (out[field]) out[field] = this.resolvedVersions(out[field] as Record<string, string>)
    }
    const ranges = this.repo.settings.peerRanges
    if (ranges) out.peerDependencies = withPeerRanges(out.peerDependencies as Record<string, string>, ranges, this.name)
    return out
  }

  /** The files `"spellPublish": { "sideEffects" }` adds, the package's own and each folder's, at their built paths. */
  private publishedSideEffects(): string[] {
    const own = (this.repo.settings.sideEffects ?? []).map((file) => builtPath(`./src/${file}`))
    const folders = this.folders.flatMap((folder) =>
      (folder.settings.sideEffects ?? []).map((file) =>
        builtPath(`./src/${file}`).replace(/^\.\/dist\//, `./${DIST}/${basename(folder.root)}/`)
      )
    )
    return [...own, ...folders]
  }

  /**
   * The folders' own extra names (`"spellPublish": { "exports" }`), under the folder:  Spell UI's short names,
   * `./ui/ui-*` => `dist/ui/components/ui-*`'s `index.js`.
   */
  private folderExports(): Record<string, unknown> {
    const exports: Record<string, unknown> = {}
    for (const folder of this.folders) {
      const name = basename(folder.root)
      for (const [key, module] of Object.entries(folder.settings.exports ?? {})) {
        exports[`./${name}${key.slice(1)}`] = {
          types: `./${DIST}/${name}/${module}.d.ts`,
          default: `./${DIST}/${name}/${module}.js`
        }
      }
    }
    return exports
  }

  /**
   * The `"spell"` entry (its commands and hooks), at their built files:  only those the package ships (Spell UI's
   * commands are its repo's tools, left out, so its published package adds none).
   */
  private shippedSpellEntry(entry: Record<string, string>): Record<string, string> | undefined {
    const shipped = Object.entries(entry)
      .map(([key, path]) => [key, builtPath(path)] as const)
      .filter(([, path]) => existsSync(join(this.stageDir, path)))
    return shipped.length ? Object.fromEntries(shipped) : undefined
  }

  /** The published `dependencies`:  what npm always installs. */
  private dependencies(): Record<string, string> {
    const all = this.resolvedVersions({
      ...this.repo.manifest.dependencies,
      ...this.extraDependencies,
      ...this.pinnedDependencies()
    })
    return omit(all, this.repo.settings.optionalPeers ?? [])
  }

  /**
   * `"spellPublish": { "pinnedBy" }`, each at the version its package depends on, as installed here.
   * - Throws when that package doesn't depend on it:  the list is stale.
   */
  private pinnedDependencies(): Record<string, string> {
    const resolve = createRequire(join(this.repo.root, "package.json")).resolve
    return Object.fromEntries(
      Object.entries(this.repo.settings.pinnedBy ?? {}).map(([name, pinner]) => {
        const { dependencies } = JSON.parse(readFileSync(resolve(`${pinner}/package.json`), "utf8")) as SourceManifest
        const version = dependencies?.[name]
        if (!version) throw new TypeError(`PublishedPackage:  ${pinner} doesn't depend on ${name}:  fix "pinnedBy"`)
        return [name, version.replace(/^=/, "")]
      })
    )
  }

  /**
   * `"spellPublish": { "optionalPeers" }` written into `out`, the published `package.json`:  npm doesn't install an
   * optional peer by itself.
   * - Throws when one isn't a dependency:  the list is stale.
   */
  private addOptionalPeers(out: Record<string, unknown>): void {
    const names = this.repo.settings.optionalPeers ?? []
    if (!names.length) return
    const dependencies = this.repo.manifest.dependencies ?? {}
    const peers = { ...(out.peerDependencies as Record<string, string> | undefined) }
    const meta = { ...(out.peerDependenciesMeta as Record<string, unknown> | undefined) }
    for (const name of names) {
      const version = dependencies[name]
      if (!version)
        throw new TypeError(`PublishedPackage:  "optionalPeers" names ${name}, not a dependency of ${this.name}`)
      peers[name] = version
      meta[name] = { optional: true }
    }
    Object.assign(out, { peerDependencies: peers, peerDependenciesMeta: meta })
  }

  /** `versions` with yarn's `workspace:` and `catalog:` made versions npm reads. */
  private resolvedVersions(versions: Record<string, string>): Record<string, string> {
    return Object.fromEntries(
      Object.entries(versions).map(([name, version]) => {
        if (version.startsWith("workspace:")) return [name, this.version]
        if (version.startsWith("catalog:")) {
          const resolved = this.catalog[name]
          if (!resolved)
            throw new TypeError(`PublishedPackage:  ${this.name}'s ${name} is "catalog:", not in the catalog`)
          return [name, resolved]
        }
        return [name, version]
      })
    )
  }

  /** The built files, from the staging folder (`dist/util/index.js` ...). */
  private distFiles(): string[] {
    const dist = join(this.stageDir, DIST)
    if (!existsSync(dist)) return []
    return readdirSync(dist, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => posix.join(DIST, posix.relative(dist.split("\\").join("/"), entry.parentPath), entry.name))
  }

  /** The staging folder's top-level files and folders, but `package.json`:  `package.json`'s `files` (npm adds only `README.md` by itself, not `README-vscode.md`). */
  private stagedEntries(): string[] {
    return readdirSync(this.stageDir).filter((entry) => entry !== "package.json")
  }

  ////////////////
  // ## Bins
  ////////////////

  /**
   * Each `bin`, at `binPath()`:  a file that imports its module's build, run when imported.
   * - One whose checkout bin plain node runs (`bin/spell.mjs`) runs THAT instead when `SPELL_KIT` names a checkout
   *   (`checkoutToRun()`, epic `repo-split` T69);  a `.ts` one (`spell-types`) doesn't:  node can't run it from there.
   */
  private writeBins(): void {
    for (const [name, module] of Object.entries(this.repo.settings.bin ?? {})) {
      const path = this.binPath(name)
      const file = join(this.stageDir, path)
      const own = this.ownBin(name)
      const built = `"../${DIST}/${module}.js"`
      const run =
        own && /\.m?js$/.test(own)
          ? `import { checkoutToRun } from "../${DIST}/cli/kitCheckout.js"\n` +
            `await import(checkoutToRun(${JSON.stringify(own)}, import.meta.url) ?? ${built})\n`
          : `await import(${built})\n`
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(
        file,
        `#!/usr/bin/env node\n// \`${name}\`:  runs ${this.name}'s built \`${module}\` (written by \`spell publish\`)\n${run}`
      )
      chmodSync(file, 0o755)
    }
  }

  /** The checkout's own path of bin `name`, from its root (`bin/spell.mjs`);  `undefined` when it has none. */
  private ownBin(name: string): string | undefined {
    const own = (this.repo.manifest.bin as Record<string, string> | undefined)?.[name]
    return own ? posix.normalize(own) : undefined
  }

  /**
   * Where bin `name` goes, from the package's root:  where the checkout's own is (`bin/spell.mjs`, `bin/epic`), so a
   * tool that runs it by path finds it, a `.ts` one as `.js` (node runs no TypeScript from `node_modules`);
   * else `bin/<name>.js`.
   */
  private binPath(name: string): string {
    return this.ownBin(name)?.replace(/\.ts$/, ".js") ?? `bin/${name}.js`
  }

  ////////////////
  // ## Packing and checks
  ////////////////

  /** `npm pack` the staging folder into `packsDir`:  the packed file and its list.  Throws when npm fails. */
  pack(packsDir: string): PackedPackage {
    const json = execFileSync("npm", ["pack", this.stageDir, "--json", "--pack-destination", packsDir], {
      // its JSON lists every file:  thousands, past the default 1 MB
      maxBuffer: 1 << 28,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    })
    const [result] = JSON.parse(json) as NpmPackResult[]
    if (!result) throw new Error(`PublishedPackage.pack():  npm pack printed nothing for ${this.name}`)
    return {
      name: result.name,
      version: result.version,
      tgz: join(packsDir, result.filename),
      size: result.size,
      unpackedSize: result.unpackedSize,
      files: result.files.map((entry) => entry.path)
    }
  }

  /**
   * What `packed` and the published `package.json` must hold:
   * - built files only:  no TypeScript but declarations, no `src/` (C20)
   * - nothing a checkout needs:  no `private`, `workspaces`, `devDependencies`, `postinstall`, `workspace:`, `catalog:`
   * - every `exports` file there
   * - no copy of the kit's element code in another package:  `class DOMElement` only in `spell` (C22)
   * - the build placed every import
   */
  checks(packed: PackedPackage): PublishCheck[] {
    const manifest = JSON.parse(readFileSync(join(this.stageDir, "package.json"), "utf8")) as Record<string, unknown>
    const check = (name: string, problems: string[]): PublishCheck => ({
      pkg: this.name,
      check: name,
      ok: !problems.length,
      ...(problems.length && { detail: problems.slice(0, 5).join(";  ") + (problems.length > 5 ? " ..." : "") })
    })
    // a shipped data folder's spell projects (`spaces/`) keep their `.ts`:  the code is `dist/` and `bin/`
    const typescript = packed.files.filter(
      (file) => /^(dist|bin)\//.test(file) && /\.(tsx?|mts)$/.test(file) && !file.endsWith(".d.ts")
    )
    const checkoutOnly = ["private", "workspaces", "devDependencies", "scripts", "resolutions"].filter(
      (field) => field in manifest
    )
    const yarnVersions = Object.entries((manifest.dependencies ?? {}) as Record<string, string>)
      .filter(([, version]) => /^(workspace|catalog):/.test(version))
      .map(([name]) => name)
    const missing = exportTargets(manifest.exports)
      .filter((target) => !target.includes("*"))
      .filter((target) => !packed.files.includes(target.replace(/^\.\//, "")))
    const elementCopies =
      this.name === "spell" || this.holdsElementCode
        ? []
        : packed.files.filter(
            (file) =>
              file.endsWith(".js") &&
              /\bclass DOMElement\b|\bDOMElement = class\b/.test(readFileSync(join(this.stageDir, file), "utf8"))
          )
    return [
      check("built code only (no TypeScript in dist/ or bin/ but declarations, no code in src/)", [
        ...typescript,
        ...packed.files.filter((file) => file.startsWith("src/") && CODE_IN_SRC.test(file))
      ]),
      check("no checkout-only fields or yarn versions", [...checkoutOnly, ...yarnVersions]),
      check("every exports file is packed", missing),
      check("no copy of the kit's element code (one DOMElement)", elementCopies),
      check("every import placed", this.built?.warnings ?? []),
      check(
        "no brotli copies (servers compress as they send)",
        packed.files.filter((file) => file.endsWith(".br"))
      )
    ]
  }
}

/**
 * A repo's `files`, copied from its root into `stage`, whole folders and all:
 * - but what its `filesExclude` names, a folder's own path too (no empty folder left)
 * - and never a brotli copy (`x.js.br`):  a server compresses as it sends (epic `repo-split` P32)
 */
function copyFiles(repo: PublishedRepo, stage: string): void {
  const excluded = repo.settings.filesExclude ?? []
  for (const file of repo.settings.files ?? []) {
    mkdirSync(dirname(join(stage, file)), { recursive: true })
    cpSync(join(repo.root, file), join(stage, file), {
      recursive: true,
      filter: (source) => {
        if (source.endsWith(".br")) return false
        const path = relative(repo.root, source).split(sep).join(posix.sep)
        return !excluded.some((glob) => posix.matchesGlob(path, glob) || posix.matchesGlob(`${path}/x`, glob))
      }
    })
  }
}

/**
 * Code in a package's `src/`:  never shipped.  A doc there may be (spell-epic's skills link
 * `${CLAUDE_PLUGIN_ROOT}/src/AGENTS.md`).
 */
const CODE_IN_SRC = /\.(tsx?|mts|jsx?|mjs)$/

/** One package's line of `npm pack --json`. */
type NpmPackResult = {
  name: string
  version: string
  filename: string
  size: number
  unpackedSize: number
  files: { path: string }[]
}

////////////////
// ## Paths and exports
////////////////

/**
 * A checkout path made its published one:  `./src/x/y.ts` => `./dist/x/y.js`, `src/tools/_assets` =>
 * `dist/tools/_assets`;  any other path as it is.
 */
export function builtPath(path: string): string {
  const match = /^(\.\/)?src\/(.*)$/.exec(path)
  if (!match) return path
  const rest = match[2]!
  if (rest.endsWith(".d.ts")) return `${match[1] ?? ""}${DIST}/${rest}`
  return `${match[1] ?? ""}${DIST}/${rest.replace(/\.(mts|mjs)$/, ".mjs").replace(/\.(tsx?|jsx?)$/, ".js")}`
}

/**
 * A `sideEffects` entry, published:  a `src/` path made a `dist/` one, a bare glob kept, any other path dropped.
 * - A folder's `src/` too, into its `dist/<folder>/`:  `./ui/src/index.ts` => `./dist/ui/index.js`,
 *   and a whole folder (`./epic/**`) => `./dist/epic/**`.
 *   Without them a bundler dropped `import "spell/ui"` as a no-op, and no element was defined (epic `repo-split` P22).
 */
export function builtPathOrNone(entry: string, folders: string[] = []): string[] {
  if (!entry.startsWith("./")) return [entry]
  if (entry.startsWith("./src/")) return [builtPath(entry)]
  const [, folder, rest] = /^\.\/([^/]+)\/(.*)$/.exec(entry) ?? []
  if (!folder || !folders.includes(folder)) return []
  if (rest === "**") return [`./${DIST}/${folder}/**`]
  if (!rest?.startsWith("src/")) return []
  return [builtPath(`./${rest}`).replace(/^\.\/dist\//, `./${DIST}/${folder}/`)]
}

/**
 * `peers` with each of `ranges` at its range, not the kit's exact pin (`"solid-js": "^2.0.4"`;  epic `solid-2-final`
 * P24):  the published package asks for any Solid 2 from the kit's on, while the kit stays on its one.
 * - Throws when a range names a package that isn't one of `pkg`'s peers:  the list is stale.
 */
export function withPeerRanges(
  peers: Record<string, string> | undefined,
  ranges: Record<string, string>,
  pkg: string
): Record<string, string> {
  const ranged = { ...peers }
  for (const [name, range] of Object.entries(ranges)) {
    if (!ranged[name]) throw new TypeError(`PublishedPackage:  "peerRanges" names ${name}, not a peer of ${pkg}`)
    ranged[name] = range
  }
  return ranged
}

/** `versions` without `names`. */
function omit(versions: Record<string, string>, names: string[]): Record<string, string> {
  return Object.fromEntries(Object.entries(versions).filter(([name]) => !names.includes(name)))
}

/**
 * A folder's `"pageServer"` settings as the published package runs them (epic `repo-split` P26):  its paths the built ones,
 * and only what ships.
 * - `routes`:  only the route modules packed:  Spell UI's `tools/` is left out, so its palette routes would fail to load
 * - `bundles`:  none:  an install builds nothing, and a bundle's sources (`site/`) don't ship
 * - `stage`:  the folder's staging folder, the paths' base
 */
function shippedPageServer(settings: unknown, map: (text: string) => string, stage: string): unknown {
  const { routes, bundles: _bundles, ...rest } = mapStrings(settings, map) as Record<string, unknown>
  const shipped = Array.isArray(routes) ? routes.filter((route) => existsSync(join(stage, String(route)))) : undefined
  return { ...rest, ...(shipped?.length && { routes: shipped }) }
}

/** `value` with `map` applied to every string in it, however deep. */
function mapStrings(value: unknown, map: (text: string) => string): unknown {
  if (typeof value === "string") return map(value)
  if (Array.isArray(value)) return value.map((item) => mapStrings(item, map))
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapStrings(item, map)]))
  }
  return value
}

/**
 * The published `exports`:  every name the checkout's `exports` gives, to the built file and its declarations.
 * - `./*` (and `./*.ts`, plain node's):  `./dist/*.js`, `./dist/*.d.ts`.
 * - Every folder with an `index` gets its own entry (`./util` => `./dist/util/index.js`):  node's `exports` add no
 *   `index`, so `./*` alone would look for `dist/util.js`.
 * - An explicit entry of the checkout's (`./toolchain/lint/imports`) keeps its name, at its built file.
 * - `./*.json`, `./*.css`, `./*.d.ts`, `./*.mjs`, `./*.js`:  those files as they are (spell-epic's hooks import
 *   `spell/epic/window.mjs`).
 * - Entries outside `src/` (a `vite.config.ts`) are dropped:  they don't ship.
 * - The repo's own extra names (`"spellPublish": { "exports" }`):  Spell UI's short names, `./ui-*`.
 * - Only `types` and `default`:  the `<package>-source` condition is the checkout's.
 */
export function publishedExports(source: SourceManifest, distFiles: string[]): Record<string, unknown> {
  const exports: Record<string, unknown> = {}
  const shipped = new Set(distFiles)
  for (const [key, value] of Object.entries(source.exports ?? {})) {
    if (key.includes("*") || key === "./package.json") continue
    const file = defaultTarget(value)
    if (!file?.startsWith("./src/")) continue
    const built = builtPath(file)
    if (!shipped.has(built.slice(2))) continue
    exports[key] = /\.(m?js)$/.test(built)
      ? withTypes(built, shipped)
      : file.endsWith(".d.ts")
        ? { types: built }
        : built
  }
  for (const file of distFiles) {
    const index = /^dist\/(.+)\/index\.js$/.exec(file) ?? (file === "dist/index.js" ? [file, ""] : null)
    if (!index) continue
    const key = index[1] ? `./${index[1]}` : "."
    exports[key] ??= withTypes(`./${file}`, shipped)
  }
  for (const [key, module] of Object.entries(source.spellPublish?.exports ?? {})) {
    const types = `./${DIST}/${module}.d.ts`
    exports[key] = { types, default: `./${DIST}/${module}.js` }
  }
  return {
    ...exports,
    "./*.json": "./dist/*.json",
    "./*.css": "./dist/*.css",
    "./*.d.ts": "./dist/*.d.ts",
    "./*.mjs": "./dist/*.mjs",
    "./*.js": "./dist/*.js",
    "./*.ts": { types: "./dist/*.d.ts", default: "./dist/*.js" },
    "./*": { types: "./dist/*.d.ts", default: "./dist/*.js" },
    "./package.json": "./package.json"
  }
}

/** An `exports` value for built file `built`:  with its declarations when they ship. */
function withTypes(built: string, shipped: Set<string>): unknown {
  const types = built.replace(/\.m?js$/, ".d.ts")
  return shipped.has(types.slice(2)) ? { types, default: built } : built
}

/** The file an `exports` value names for a bundler:  its `default`, else its one path. */
function defaultTarget(value: unknown): string | undefined {
  if (typeof value === "string") return value
  if (Array.isArray(value)) return defaultTarget(value[0])
  if (value && typeof value === "object") return defaultTarget((value as Record<string, unknown>).default)
  return undefined
}

/** Every file an `exports` map names, its conditions' too. */
function exportTargets(value: unknown): string[] {
  if (typeof value === "string") return [value]
  if (Array.isArray(value)) return value.flatMap(exportTargets)
  if (value && typeof value === "object") return Object.values(value).flatMap(exportTargets)
  return []
}
