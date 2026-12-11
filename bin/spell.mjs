#!/usr/bin/env node
/**
 * The `spell` command:  runs the kit's `src/cli/main.ts` from THIS checkout, PREBUILT when it can (epic
 * `solid-2-final` P39), else through `tsx`.
 * - Prebuilt:  `node_modules/.cache/spell-cli/`, built by `CliBuild` (`src/cli/CliBuild.ts`) on `yarn install` and
 *   whenever the command line's code changed:  no TypeScript compiled as it starts (`prebuiltMain()`, below).
 *   - Stale or missing:  this start runs the source through `tsx`, as before, and the build runs in the background,
 *     so a start is never slower than the source's.
 *   - `SPELL_SOURCE=1`:  always the source.  `spell cli status` says which runs, `spell cli build` builds it now.
 * - Run from inside ANOTHER checkout of the kit (a worktree), it hands off to that checkout's own `bin/spell.mjs`
 *   (`checkoutBin()`, below), so one checkout's code runs, whichever `spell` is on the `PATH` (epic `epic-engine` I282).
 * - `tsx` runs through the kit's loader, `registerTsx()` (`spell/toolchain/tsxLoader`):  it also finds a folder's name and one
 *   ending `.node`, which `tsx` alone no longer does (epic `repo-split` P33).
 * - `tsx` gets the kit's node settings explicitly, so they hold from ANY current folder,
 *   while relative paths on the command line still resolve against the caller's.
 *   - `tsx` takes ONE tsconfig for every file it runs:  the settings every repo's commands need are in it (JSX for
 *     spell-app's terminal screens, Ink's).
 *   - It's `tsconfig.tsx.json`, not `tsconfig.node.json` itself:  `tsx` applies a tsconfig only to the files it
 *     includes, and that one includes only the kit's folders (epic `repo-split` I69).
 * - It runs every installed repo's source (spell-parser's, spell-app's ...), each file imported by its package name
 *   (epic `repo-split` P14):  no alias hook.
 * - Every repo's commands:  `main.ts` reads each one's list (`"spell": { "commands" }` in its `package.json`).
 * - Run inside a PROJECT that installs `spell` from npm and doesn't run a checkout (no `.spell/kit.json5`, no
 *   `SPELL_KIT`), it hands off to that project's own `node_modules/spell` (epic `repo-split` T71):  the `PATH`'s
 *   `spell` is a checkout's, but the project gets the version it installed.
 * - Install on your `PATH` with `yarn cli:install`, at the kit's root -- see `scripts/install-cli.mjs`.
 * - NOTE: a symlink to this file works:  node runs the real path, so `import.meta.url` is in the kit.
 */
import { spawn } from "node:child_process"
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs"
import { createRequire, registerHooks } from "node:module"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import { registerTsx, SOURCE_ENDINGS, withSourceEnding } from "spell/toolchain/tsxLoader"

/** The kit's root:  this file is in its `bin/`. */
const kitRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..")

/**
 * What an import with no extension finds while the prebuilt `spell` runs, as `tsx` would:  ours (`spell/x`, `./peer`)
 * as `.ts`, `.tsx` or a folder's `index`;  a package's file with no `exports` (`semver/functions/major`) as `.js`.
 */
const PREBUILT_ENDINGS = [...SOURCE_ENDINGS, ".js", "/index.js"]

/** Set by this bin before it hands off to another `spell`:  that one runs itself, never handing back. */
const HANDED_OFF = Symbol.for("spell.bin.handedOff")

const handoff = globalThis[HANDED_OFF] ? undefined : (checkoutBin(process.cwd()) ?? (await installedBin(process.cwd())))
if (handoff) {
  globalThis[HANDED_OFF] = true
  await import(pathToFileURL(handoff).href)
} else {
  const prebuilt = prebuiltMain()
  if (prebuilt) await import(prebuilt)
  else {
    await registerTsx({ tsconfig: resolve(kitRoot, "tsconfig.tsx.json") })
    await import(pathToFileURL(resolve(kitRoot, "src/cli/main.ts")).href)
  }
}

/**
 * The `bin/spell.mjs` of the kit checkout `folder` is in, when it's NOT this one and can run its own:
 * `undefined` to run this checkout's.
 * - Why:  the `PATH`'s `spell` is the main checkout's.  Run in a worktree, it served main's `Router` over the
 *   worktree's route modules, and every `/api` request answered 500, "handler is not a function".
 * - The checkout:  the nearest folder up from `folder` whose `package.json` is named `spell` (a big folder's,
 *   `spell-ui` ..., is skipped).
 * - Only once it's installed (`node_modules/tsx`):  a fresh worktree, before its `yarn install`, runs this
 *   checkout's, which has its packages (`epic window` works there).
 * - NEVER throws:  anything unreadable runs this checkout's.
 */
function checkoutBin(folder) {
  try {
    for (let dir = resolve(folder); ; dir = dirname(dir)) {
      const manifest = join(dir, "package.json")
      if (existsSync(manifest) && JSON.parse(readFileSync(manifest, "utf8")).name === "spell") {
        const bin = join(dir, "bin", "spell.mjs")
        const isOther = realpathSync(dir) !== realpathSync(kitRoot)
        return isOther && existsSync(bin) && existsSync(join(dir, "node_modules", "tsx")) ? bin : undefined
      }
      if (dirname(dir) === dir) return undefined
    }
  } catch {
    return undefined
  }
}

/**
 * In a project that installs `spell` from npm and runs no checkout:  that install's bin (`projectBin()`);
 * else `undefined`.
 * - NEVER throws:  before this checkout's `yarn install` links `spell/...`, `undefined`
 */
async function installedBin(folder) {
  try {
    const { projectBin } = await import("spell/cli/projectBin.ts")
    return projectBin(folder, ["node_modules/spell/bin/spell.mjs"])
  } catch {
    return undefined
  }
}

/**
 * The prebuilt `spell`'s entry, as a URL, when it's current;  else `undefined`, to run the source through `tsx`.
 * - Reads `CliBuild`'s record by hand (`build.json`):  current while every file it was built from has the time it
 *   had then.  Stale or missing:  the build starts in the background (`buildSoon()`).
 * - Current:  it installs `prebuiltHooks()` first, so a module imported by its path (a folder's command list, a page
 *   server route) runs its prebuilt copy.
 * - Not under `SPELL_SOURCE`;  nor for `spell cli build`, which builds it itself.
 * - NEVER throws.
 */
function prebuiltMain() {
  try {
    const args = process.argv.slice(2)
    if (process.env.SPELL_SOURCE || (args[0] === "cli" && args[1] === "build")) return undefined
    const folder = join(kitRoot, "node_modules", ".cache", "spell-cli")
    const record = JSON.parse(readFileSync(join(folder, "build.json"), "utf8"))
    const stale = record.inputs.some(
      (file, index) => statSync(file, { throwIfNoEntry: false })?.mtimeMs !== record.times[index]
    )
    if (stale) return buildSoon(folder)
    const build = join(folder, record.build)
    const main = record.entries[join(realpathSync(kitRoot), "src", "cli", "main.ts")]
    if (!main || !existsSync(join(build, main))) return buildSoon(folder)
    prebuiltHooks(build, record.entries)
    return pathToFileURL(join(build, main)).href
  } catch {
    return buildSoon(join(kitRoot, "node_modules", ".cache", "spell-cli"))
  }
}

/**
 * Start `CliBuild` in the background, unless one is building (its `build.lock`, a live process) or the last one
 * failed in the last minute (`failed.json`);  returns `undefined`, so the source runs this time.
 * - Not under Vitest or CI:  a test's `spell` runs the source, and builds nothing.
 * - NEVER throws.
 */
function buildSoon(folder) {
  try {
    if (process.env.VITEST || process.env.CI) return undefined
    if (isAlive(Number(readText(join(folder, "build.lock"))))) return undefined
    const failed = readText(join(folder, "failed.json"))
    if (failed && Date.now() - JSON.parse(failed).at < 60_000) return undefined
    if (!existsSync(join(kitRoot, "node_modules", "esbuild"))) return undefined
    const builder = join(kitRoot, "src", "cli", "CliBuild.ts")
    spawn(process.execPath, [builder, kitRoot, "--quiet"], { detached: true, stdio: "ignore" }).unref()
  } catch {
    // the next start tries again
  }
  return undefined
}

/**
 * Node's module hooks, while the prebuilt `spell` runs:  ONE copy of each module, however it's imported.
 * - A source file the build has an entry for (`entries`, by real path) => its prebuilt copy:  `commandLists()`
 *   imports each folder's command list by path, the page server its routes.
 * - Any other TypeScript file (a module imported by a computed name, a project's library file) => compiled as it
 *   loads, by esbuild, as `tsx` would;  an import of ours with no extension (`spell/x`, `./peer`) finds its file.
 *   Its imports of a barrel still reach the prebuilt copy.
 * - A URL with a query (`?at=<time>`, "load it afresh") is left alone.
 * - A JSON file imported with no `with { type: "json" }` loads as JSON, as under `tsx`.
 * - `import.meta.resolve()` in the build finds the SOURCE file, never its built copy (`spell.cli.resolve`, which
 *   `CliBuild` writes in its place):  `spell run` hands the core's source to a child that runs it through `tsx`.
 */
function prebuiltHooks(build, entries) {
  const kit = realpathSync(kitRoot)
  // TypeScript source, by its URL (a local:  this runs before the module's own constants are set)
  const isTypeScript = (url) =>
    url.startsWith("file:") && /\.(m?ts|tsx)$/.test(url.split("?")[0]) && !url.includes("/node_modules/")
  // one a build may have a copy of:  a URL with a query (`?at=<time>`, "load it afresh") never does
  const isSource = (url) => isTypeScript(url) && !url.includes("?")
  let transformSync
  // while set, a resolve finds the source, never its built copy:  `import.meta.resolve()` in the build (`CliBuild`)
  let isSourceResolve = false
  globalThis[Symbol.for("spell.cli.resolve")] = (from, specifier) => {
    if (specifier.startsWith(".")) return new URL(specifier, from).href
    isSourceResolve = true
    try {
      return import.meta.resolve(specifier)
    } finally {
      isSourceResolve = false
    }
  }
  registerHooks({
    resolve(specifier, context, next) {
      let resolved
      try {
        resolved = next(specifier, context)
      } catch (error) {
        resolved = withSourceEnding(specifier, (name) => next(name, context), PREBUILT_ENDINGS)
        if (!resolved) throw error
      }
      if (isSourceResolve || !isSource(resolved.url)) return resolved
      const file = realpathSync(fileURLToPath(resolved.url))
      const entry = entries[file]
      if (entry) return { url: pathToFileURL(join(build, entry)).href, format: "module", shortCircuit: true }
      return { ...resolved, url: pathToFileURL(file).href }
    },
    load(url, context, next) {
      // a JSON file imported with no `with { type: "json" }`, as Vite and `tsx` allow
      if (url.startsWith("file:") && /\.json$/.test(url)) {
        return next(url, { ...context, importAttributes: { ...context.importAttributes, type: "json" } })
      }
      // TypeScript anywhere (a project's library file, `spell space lexicon`'s), as `tsx` compiles it
      if (!isTypeScript(url)) return next(url, context)
      transformSync ??= createRequire(join(kit, "package.json"))("esbuild").transformSync
      const file = fileURLToPath(url)
      const { code } = transformSync(readFileSync(file, "utf8"), {
        loader: /x$/.test(file) ? "tsx" : "ts",
        format: "esm",
        target: "es2022",
        keepNames: true,
        jsx: "automatic",
        jsxImportSource: "react",
        sourcefile: file,
        tsconfigRaw: { compilerOptions: { useDefineForClassFields: true, experimentalDecorators: false } }
      })
      return { format: "module", source: code, shortCircuit: true }
    }
  })
}

/** `file`'s text;  `undefined`:  none. */
function readText(file) {
  try {
    return readFileSync(file, "utf8")
  } catch {
    return undefined
  }
}

/** whether process `pid` runs */
function isAlive(pid) {
  if (!pid) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === "EPERM"
  }
}
