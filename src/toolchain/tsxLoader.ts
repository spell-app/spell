import { registerHooks } from "node:module"

/****************
 * ### `registerTsx()`
 * Run our TypeScript in plain node:  `tsx`, plus a hook that finds the names `tsx` no longer finds.
 *
 * ```js
 * import { registerTsx } from "spell/toolchain/tsxLoader"
 * await registerTsx({ tsconfig: join(kit, "tsconfig.tsx.json") })
 * await import(pathToFileURL(join(kit, "src/cli/main.ts")).href)
 * ```
 *
 * - From the command line, its `--import` entry does the same:  `node --import spell/toolchain/tsx file.ts`
 *   (`tsx.ts`, beside this file), or `tsx --import spell/toolchain/tsx file.ts`.
 * - Why the hook:  our names point at `./src/*`, with no ending (the kit's `exports`), and `tsx` 4.21 and up
 *   adds `.ts` / `.tsx` to most, but no longer finds two kinds (epic `repo-split` P33):
 *   - a folder's name, its `index.ts`:  `spell/cli/publish` ("directory import")
 *   - a name ending `.node`, which looks like a native add-on:  `spell/parser/spell/node/packageVersion.node`
 * - The hook is registered AFTER `tsx`, so it runs first:  it asks `tsx`, and only when that finds nothing, tries
 *   each of `SOURCE_ENDINGS` (`withSourceEnding()`).
 * - `tsx` already loaded (its command, or `--import tsx`):  only the hook is added, never a second `tsx`.
 * - Each runs once a process, however often this is called.
 * - `tsconfig`:  the settings `tsx` compiles with;  default its own, `TSX_TSCONFIG_PATH` or the current folder's.
 * - Node's modules only:  plain `node` loads it, types stripped;  `tsx` itself is imported as this runs, so an
 *   install without it (the published `spell`'s, where it's an optional peer) can still load this file.
 ****************/
export async function registerTsx(options: { tsconfig?: string } = {}): Promise<void> {
  const state = loaderState()
  if (!state.tsx && !isTsxLoaded()) {
    const { register } = await import("tsx/esm/api")
    register(options.tsconfig ? { tsconfig: options.tsconfig } : {})
  }
  state.tsx = true
  if (state.hook) return
  state.hook = true
  registerHooks({
    resolve(specifier, context, next) {
      try {
        return next(specifier, context)
      } catch (error) {
        if (!RETRIED_ERRORS.has((error as { code?: string }).code ?? "")) throw error
        const found = withSourceEnding(specifier, (name) => next(name, context))
        if (!found) throw error
        return found
      }
    }
  })
}

/** The endings tried after one of our names with none, in order:  the file, then the folder's `index`. */
export const SOURCE_ENDINGS = [".ts", ".tsx", "/index.ts", "/index.tsx"]

/**
 * What `resolve` returns for `specifier` with the first of `endings` it finds;  `undefined`:  none.
 * - Never for a name that already has a code ending (`x.js`, `y.ts`), or a `node:` one.
 * - Shared by `registerTsx()`'s hook and the `spell` bin's prebuilt hooks (which add `.js`, for a package with
 *   no `exports`);  `sourceNames()` tries the same `SOURCE_ENDINGS`.
 * - NEVER throws.
 */
export function withSourceEnding<T>(
  specifier: string,
  resolve: (name: string) => T,
  endings: readonly string[] = SOURCE_ENDINGS
): T | undefined {
  if (CODE_ENDING.test(specifier) || specifier.startsWith("node:")) return undefined
  for (const ending of endings) {
    try {
      return resolve(`${specifier}${ending}`)
    } catch {
      // the next ending
    }
  }
  return undefined
}

/**
 * Whether `tsx` was loaded as node started:  its command (which starts node with `--import <tsx>/dist/loader.mjs`),
 * or `--import tsx` / `tsx/esm`, on the command line or in `NODE_OPTIONS`.
 */
function isTsxLoaded(): boolean {
  const args = [...process.execArgv, ...(process.env.NODE_OPTIONS ?? "").split(/\s+/)]
  return args.some((arg) => TSX_LOADER.test(arg))
}

/** What this process registered, kept on `globalThis`:  this file may load twice (by its name, and by its path). */
function loaderState(): { tsx?: boolean; hook?: boolean } {
  const global = globalThis as Record<symbol, { tsx?: boolean; hook?: boolean } | undefined>
  return (global[LOADER_STATE] ??= {})
}

/** Where `loaderState()` keeps it. */
const LOADER_STATE = Symbol.for("spell.toolchain.tsx")

/** The resolve errors the hook retries:  not found (an import's, a `require()`'s), and a folder's name. */
const RETRIED_ERRORS = new Set(["ERR_MODULE_NOT_FOUND", "ERR_UNSUPPORTED_DIR_IMPORT", "MODULE_NOT_FOUND"])

/** A name that already ends like code. */
const CODE_ENDING = /\.[cm]?[jt]sx?$/

/** `tsx`'s loader, as node's `--import` names it. */
const TSX_LOADER = /^(tsx|tsx\/esm)$|\/tsx\/dist\/(loader|esm\/index)\.mjs$/
