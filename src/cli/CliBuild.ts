import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync
} from "node:fs"
import { dirname, join, relative } from "node:path"
import { pathToFileURL } from "node:url"
import type { BuildOptions, Plugin } from "esbuild"

import { sourceFileFor, sourceNames } from "spell/toolchain/sourceNames"

/****************
 * ### CliBuild
 * The PREBUILT `spell`:  the command line built ahead of time, so `spell` starts without compiling its TypeScript
 * (epic `solid-2-final` P39).
 * - `bin/spell.mjs` runs it when it's current, else the source through `tsx`, as before, and has this rebuild it in
 *   the background:  so a start is never slower than running the source.
 * - Where:  `node_modules/.cache/spell-cli/`, each checkout its own (a worktree builds its own).
 *   - `build.json`, the record (`CliBuildRecord`):  which build is current, the files it was built from, with their
 *     times, and which built file stands for which source file
 *   - one folder per build (`b-<time>`):  a running `spell` may still load a piece of the one before, so older
 *     folders go only once they're 10 minutes old
 * - Current while every file it was built from has the time it had:  an edit, a `git checkout`, a new command or
 *   route named in a folder manifest (each manifest is one of its files) makes it stale.
 * - What's built:  every one of our files the command line reaches, EACH ON ITS OWN, at its own path
 *   (`src/cli/main.ts` => `src/cli/main.mjs`), its imports made to point at the others' built files (`ownImports()`)
 *   - from:  the command line (`src/cli/main.ts`), every folder's command list and hooks (`"spell": { "commands",
 *     "hooks" }`), every folder's page server routes (`"pageServer": { "routes" }`)
 *   - one file each, not a bundle:  node runs each module in the order it always does (esbuild's split bundle ran a
 *     side-effect import after what needed it), and a module imported by its path finds its one built copy
 *   - packages from `node_modules` stay outside, found where they're installed
 * - Built as `tsx` runs the source:  standard decorators lowered, React's JSX (Ink's screens), class names kept;
 *   `import.meta.url`, `.filename` and `.dirname` stay each source file's own.
 * - Plain node runs this file (types stripped):  node's modules, esbuild and `sourceNames()` only, each import
 *   with its extension.  `bin/spell.mjs` reads the record by hand:  it runs before anything is loaded.
 * - Run as a program, it builds once:  `node src/cli/CliBuild.ts [kit] [--quiet]`, as `bin/spell.mjs` starts it.
 ****************/
export class CliBuild {
  /** the kit checkout's root, its links resolved */
  readonly kitRoot: string

  /** where its builds go:  `<kit>/node_modules/.cache/spell-cli/` */
  readonly folder: string

  constructor(kitRoot: string) {
    this.kitRoot = realpathSync(kitRoot)
    this.folder = join(this.kitRoot, CLI_BUILD_FOLDER)
  }

  /** the record of the current build;  `undefined`:  never built, or unreadable */
  get record(): CliBuildRecord | undefined {
    try {
      return JSON.parse(readFileSync(join(this.folder, RECORD_FILE), "utf8")) as CliBuildRecord
    } catch {
      return undefined
    }
  }

  /**
   * Whether the prebuilt `spell` can run, and if not why:  `current`, `missing`, or `stale` with the first file
   * that changed.
   * - The same check `bin/spell.mjs` makes by hand.
   */
  status(): CliBuildStatus {
    const record = this.record
    if (!record || !existsSync(join(this.folder, record.build))) return { state: "missing" }
    const changed = changedInput(record)
    const built = { builtAt: record.builtAt, inputs: record.inputs.length, ms: record.ms }
    return changed
      ? { state: "stale", changed: relative(this.kitRoot, changed), ...built }
      : { state: "current", ...built }
  }

  /**
   * Build it now, and make it current;  returns its record.
   * - throws esbuild's error when a file won't compile:  the current build, if any, stays
   * - SIDE EFFECT:  removes older builds, once 10 minutes old
   */
  async build(): Promise<CliBuildRecord> {
    const started = Date.now()
    const { build } = await import("esbuild")
    // first:  which of our files the command line reaches, as a bundler would follow its imports
    const reach = await build({ ...this.options(this.baseEntries()), outdir: this.folder, write: false, bundle: true })
    const code = Object.keys(reach.metafile!.inputs)
      .map((input) => join(this.kitRoot, input))
      .filter((file) => CODE_FILE.test(file) && !file.includes("/node_modules/") && existsSync(file))
    const name = `b-${started}`
    const outdir = join(this.folder, name)
    // then each one on its own, at its own path, its imports made to point at the others' built files
    const compiled = new Set(code)
    await build({
      ...this.options(code),
      outdir,
      bundle: true,
      plugins: [ownImports(this.kitRoot, compiled, outdir), ownMeta(this.kitRoot)]
    })
    const inputs = [...new Set([...code, ...this.manifests(), join(this.kitRoot, "src", "cli", "CliBuild.ts")])]
      .filter((file) => existsSync(file))
      .sort()
    const entries: Record<string, string> = {}
    for (const file of code) entries[file] = builtPathOf(this.kitRoot, file)
    const record: CliBuildRecord = {
      build: name,
      builtAt: started,
      ms: Date.now() - started,
      inputs,
      times: inputs.map((file) => statSync(file).mtimeMs),
      entries
    }
    const temporary = join(this.folder, `${RECORD_FILE}.${process.pid}`)
    writeFileSync(temporary, JSON.stringify(record))
    renameSync(temporary, join(this.folder, RECORD_FILE))
    rmSync(join(this.folder, FAILED_FILE), { force: true })
    this.removeOldBuilds(name)
    return record
  }

  ////////////////
  // ## What's built
  ////////////////

  /** The command line, every folder's command list, hooks and page server routes, as files. */
  private baseEntries(): string[] {
    const entries = [join(this.kitRoot, "src", "cli", "main.ts")]
    for (const folder of this.folders()) {
      const manifest = readManifest(join(folder, "package.json"))
      for (const file of [manifest.spell?.commands, manifest.spell?.hooks, ...(manifest.pageServer?.routes ?? [])]) {
        if (file && existsSync(join(folder, file))) entries.push(realpathSync(join(folder, file)))
      }
    }
    return entries
  }

  /** The kit and each of its folders (`workspaces`), as folders. */
  private folders(): string[] {
    const workspaces = readManifest(join(this.kitRoot, "package.json")).workspaces ?? []
    return [this.kitRoot, ...workspaces.map((folder) => join(this.kitRoot, folder))].filter((folder) =>
      existsSync(join(folder, "package.json"))
    )
  }

  /** Each folder's manifest:  a command or route it names makes the build stale. */
  private manifests(): string[] {
    return this.folders().map((folder) => join(folder, "package.json"))
  }

  /** esbuild's settings for `entries` (see the class's docstring):  following our imports, leaving packages out. */
  private options(entries: string[]): BuildOptions {
    return {
      entryPoints: entries,
      outbase: this.kitRoot,
      absWorkingDir: this.kitRoot,
      entryNames: "[dir]/[name]",
      outExtension: { ".js": ".mjs" },
      format: "esm",
      platform: "node",
      target: "es2022",
      keepNames: true,
      packages: "external",
      metafile: true,
      logLevel: "silent",
      jsx: "automatic",
      jsxImportSource: "react",
      tsconfigRaw: { compilerOptions: { useDefineForClassFields: true, experimentalDecorators: false } },
      plugins: [sourceNames(), queriesOutside(), ownMeta(this.kitRoot)]
    }
  }

  /** Remove builds but `keep`, once 10 minutes old:  a `spell` still running may load a piece of one. */
  private removeOldBuilds(keep: string): void {
    for (const name of readdirSync(this.folder)) {
      const at = Number(/^b-(\d+)$/.exec(name)?.[1])
      if (name === keep || !at || Date.now() - at < OLD_BUILD_MS) continue
      rmSync(join(this.folder, name), { recursive: true, force: true })
    }
  }
}

/** Where a checkout's prebuilt `spell` goes, from its root. */
export const CLI_BUILD_FOLDER = join("node_modules", ".cache", "spell-cli")

/** The record of the current build, in `CLI_BUILD_FOLDER`. */
const RECORD_FILE = "build.json"

/** What the last build that failed said, in `CLI_BUILD_FOLDER`:  gone once one succeeds. */
const FAILED_FILE = "failed.json"

/** How old a build must be before a newer one removes it. */
const OLD_BUILD_MS = 10 * 60 * 1000

/** Our code, as a build compiles it. */
const CODE_FILE = /\.(tsx?|mts|jsx?|mjs)$/

/** What a path with no extension may be, in the order a bundler tries them. */
const ENDINGS = ["", ".ts", ".tsx", ".mts", ".js", ".mjs", "/index.ts", "/index.tsx", "/index.js"]

/** Where source file `file` is built, from a build's folder:  `src/cli/main.ts` => `src/cli/main.mjs`. */
function builtPathOf(kitRoot: string, file: string): string {
  return relative(kitRoot, file).replace(/\.[cm]?[jt]sx?$/, ".mjs")
}

/**
 * The record of a build (`build.json`).
 * - `inputs` and `times` line up:  each file, and its time (`mtimeMs`) when it was built
 */
export type CliBuildRecord = {
  /** its folder's name, in `CLI_BUILD_FOLDER` */
  build: string
  /** when it began, `Date.now()` */
  builtAt: number
  /** how long it took */
  ms: number
  /** every file it was built from, by real path */
  inputs: string[]
  /** each input's `mtimeMs`, in `inputs`' order */
  times: number[]
  /** source file (real path) => its built file, from the build's folder */
  entries: Record<string, string>
}

/** What `CliBuild.status()` says. */
export type CliBuildStatus =
  | { state: "missing" }
  | { state: "current" | "stale"; builtAt: number; inputs: number; ms: number; changed?: string }

/** A folder manifest's parts a build reads. */
type FolderManifest = {
  workspaces?: string[]
  spell?: { commands?: string; hooks?: string }
  pageServer?: { routes?: string[] }
}

/**
 * Each import of one of our files, made to point at its built file, so node runs the build with no help:
 * - one of ours the build compiles (`compiled`):  its built file, by a relative path (`../server/index.mjs`)
 * - one of ours it doesn't (a JSON file, a stylesheet with a query):  the source file, by its address
 * - a package's, or node's:  left as written
 * - Every import is left outside:  each file is built on its own, so ESM runs them in the order it always does.
 */
function ownImports(kitRoot: string, compiled: Set<string>, outdir: string): Plugin {
  return {
    name: "spell-cli-imports",
    setup(build) {
      build.onResolve({ filter: /.*/ }, ({ path, importer, kind }) => {
        if (kind === "entry-point") return undefined
        const [specifier, query] = path.split("?", 2) as [string, string | undefined]
        const isOurName = /^spell(-[a-z]+)?(\/|$)/.test(specifier)
        const isRelative = specifier.startsWith(".")
        if (!isOurName && !isRelative) return { path, external: true }
        const file = isOurName ? sourceFileFor(specifier, importer) : withEnding(join(dirname(importer), specifier))
        if (!file) return { path, external: true }
        if (!compiled.has(file) || query) {
          return { path: `${pathToFileURL(file).href}${query ? `?${query}` : ""}`, external: true }
        }
        const from = dirname(join(outdir, builtPathOf(kitRoot, importer)))
        const to = relative(from, join(outdir, builtPathOf(kitRoot, file)))
          .split("\\")
          .join("/")
        return { path: to.startsWith(".") ? to : `./${to}`, external: true }
      })
    }
  }
}

/** The file `path` names, as a bundler finds it, by its real path;  `undefined`:  none. */
function withEnding(path: string): string | undefined {
  for (const ending of ENDINGS) {
    const file = `${path}${ending}`
    if (existsSync(file) && statSync(file).isFile()) return realpathSync(file)
  }
  return undefined
}

/** `file`, a `package.json`, read. */
function readManifest(file: string): FolderManifest {
  return JSON.parse(readFileSync(file, "utf8")) as FolderManifest
}

/** The first of `record`'s inputs whose time changed, or that's gone;  `undefined`:  none. */
function changedInput(record: CliBuildRecord): string | undefined {
  return record.inputs.find((file, index) => statSync(file, { throwIfNoEntry: false })?.mtimeMs !== record.times[index])
}

/**
 * An import with a query (`x.css?inline`, `x.svg?raw`, Vite's) left outside, by its full address:  node can't load
 * one, under `tsx` or not, so it fails as it did, only if it runs.
 */
function queriesOutside(): Plugin {
  return {
    name: "spell-cli-queries",
    setup(build) {
      build.onResolve({ filter: /\?/ }, ({ path, resolveDir }) => {
        if (!path.startsWith(".")) return { path, external: true }
        const [file, query] = path.split("?", 2) as [string, string]
        return { path: `${pathToFileURL(join(resolveDir, file)).href}?${query}`, external: true }
      })
    }
  }
}

/**
 * Each of the kit's source files keeps its own `import.meta.url`, `.filename` and `.dirname`:  code finds files
 * beside itself with them, and the built pieces are elsewhere.
 * - And its `import.meta.resolve()` finds what the SOURCE would:  `spell/parser/core` is the core's `src/core/index.ts`,
 *   never its built copy, so a child process run on the source (`spell run`'s runner, through `tsx`) gets source
 *   paths (epic `solid-2-final` P39, data I164)
 */
function ownMeta(kitRoot: string): Plugin {
  return {
    name: "spell-cli-meta",
    setup(build) {
      build.onLoad({ filter: /\.[cm]?[jt]sx?$/ }, ({ path }) => {
        if (!path.startsWith(kitRoot) || path.includes("/node_modules/")) return undefined
        const code = readFileSync(path, "utf8")
        const loader = /\.[cm]?tsx$/.test(path)
          ? "tsx"
          : /\.[cm]?ts$/.test(path)
            ? "ts"
            : /x$/.test(path)
              ? "jsx"
              : "js"
        if (!code.includes("import.meta.")) return { contents: code, loader }
        const meta: Record<string, string> = { url: pathToFileURL(path).href, filename: path, dirname: dirname(path) }
        const contents = code
          .replace(/\bimport\.meta\.(url|filename|dirname)\b/g, (_, key: string) => JSON.stringify(meta[key]))
          // what a name resolves to, as the source would find it:  never a built copy (`bin/spell.mjs`'s `SOURCE_RESOLVE`)
          .replace(
            /\bimport\.meta\.resolve\(/g,
            `globalThis[Symbol.for("spell.cli.resolve")](${JSON.stringify(meta.url)}, `
          )
        return { contents, loader }
      })
    }
  }
}

////////////////
// ## Run as a program
////////////////

if (import.meta.main) {
  const args = process.argv.slice(2)
  const quiet = args.includes("--quiet")
  const kit = args.find((arg) => !arg.startsWith("-")) ?? join(import.meta.dirname, "..", "..")
  const lock = join(kit, CLI_BUILD_FOLDER, "build.lock")
  try {
    mkdirSync(dirname(lock), { recursive: true })
    writeFileSync(lock, String(process.pid))
    const record = await new CliBuild(kit).build()
    if (!quiet) console.log(`spell built in ${record.ms}ms, from ${record.inputs.length} files`)
  } catch (error) {
    writeFileSync(join(kit, CLI_BUILD_FOLDER, FAILED_FILE), JSON.stringify({ at: Date.now(), error: String(error) }))
    if (!quiet) console.error(error)
    process.exitCode = 1
  } finally {
    rmSync(lock, { force: true })
  }
}
