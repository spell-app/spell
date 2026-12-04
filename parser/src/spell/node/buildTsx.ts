import { transformAsync as compileSolidJsx } from "@solidjs/compiler"
import { build, buildSync, transform, type BuildOptions } from "esbuild"
import { dirname, basename } from "node:path"

/**
 * Compiled spell's Solid TypeScript (the `ts/solid` target, a `.spell.tsx`) built into JavaScript that runs:
 * the build a hand-written Solid app gets from Vite, in two steps.
 *   1. esbuild, as `vite.decorators.ts` (repo root) does:  strips the types and lowers standard decorators
 *      (`@prop`, `@drawn` ...), keeping the JSX and the class names (`keepNames`:  `Thing.type` reads them)
 *   2. Solid's compiler (`@solidjs/compiler`):  the JSX becomes Solid's DOM calls (`template()`, `insert()` ...),
 *      imported from `@solidjs/web`
 * - Returns an ES module's code, to run as a `.mjs`.  It imports `@spell/core`, `solid-js` and `@solidjs/web`:  the
 *   runner MUST resolve the last two to the copy `@spell/core` draws with (`cli`'s `hooks.mjs`), or the page gets
 *   two Solids, which fail silently.
 * - Why this order:  the app's own, where `vite.decorators.ts` runs before Solid's plugin.  Solid's compiler takes
 *   TypeScript too (keeping its types and decorators for esbuild), so the other order works as well.
 * - `filename`:  for error messages, e.g. `Solitaire.spell.tsx`.
 * - throws esbuild's or Solid's error when `code` isn't valid TSX.
 * - Used by `cli`'s `runCode()`, for a `.tsx`.  NODE-ONLY.
 */
export async function buildTsx(
  code: string,
  { filename = "compiled.tsx" }: { filename?: string } = {}
): Promise<string> {
  const lowered = await transform(code, {
    loader: "tsx",
    jsx: "preserve",
    target: "es2022",
    format: "esm",
    keepNames: true,
    sourcefile: filename
  })
  const drawn = await compileSolidJsx(lowered.code, {
    filename: filename.replace(/\.tsx$/, ".jsx"),
    generate: "dom",
    moduleName: "@solidjs/web"
  })
  return drawn.code
}

/**
 * A project's code file (`call native`, epic `from-console` P10) as javascript a browser runs:
 * a `.ts` or `.mts` with its types taken out, by esbuild;  anything else as it is.
 * - What the editor's runner imports for `@spell/native/<project>/clipboard.ts`:
 *   spaces' `GET /spaces/<project>/clipboard.ts?as=javascript`.
 * - `filename`:  its name, for the ending and for error messages, e.g. `clipboard.ts`.
 * - `path`:  where it is on disk.  Given, the file is BUNDLED with every file it imports by a relative path, even from
 *   another project's folder (`./words.ts`, `../shapes/measure.ts`):  a runner links it in from a `blob:` URL, where a
 *   relative import has nothing to resolve against.  A package it imports by name stays an import (`packages:
 *   "external"`), as the runner resolves those.  `code` is still what's bundled, so an unsaved draft of it runs.
 * - throws esbuild's error when `code` isn't valid TypeScript, or an import it names isn't there.
 * - NODE-ONLY.
 */
export async function codeFileAsJavascript(
  code: string,
  { filename, path }: { filename: string; path?: string }
): Promise<string> {
  if (path) {
    const built = await build(bundleOptions(code, path))
    return built.outputFiles![0]!.text
  }
  if (!/\.m?ts$/.test(filename)) return code
  const built = await transform(code, { loader: "ts", target: "es2022", format: "esm", sourcefile: filename })
  return built.code
}

/**
 * The code file at `path` on disk, bundled as `codeFileAsJavascript()` bundles it, at once:  for a compile writing it
 * beside its program (`cli`'s `writeCodeFilesBeside()`).
 * - NODE-ONLY.
 */
export function codeFileBundledSync(code: string, path: string): string {
  return buildSync(bundleOptions(code, path)).outputFiles![0]!.text
}

/**
 * Does `code` import another file by a relative path (`./words`, `../shapes/measure.ts`)?  Only then does it need
 * bundling to run anywhere but beside its imports.
 */
export function importsByPath(code: string): boolean {
  return /(?:^|[\s;])(?:import|export)\b[^'"`]*?\bfrom\s*["']\.{1,2}\/|\bimport\s*\(?\s*["']\.{1,2}\//m.test(code)
}

/** esbuild's options for bundling `code`, the code file at `path`:  see `codeFileAsJavascript()`. */
function bundleOptions(code: string, path: string): BuildOptions & { write: false } {
  const filename = basename(path)
  return {
    stdin: {
      contents: code,
      resolveDir: dirname(path),
      sourcefile: filename,
      loader: /\.m?ts$/.test(filename) ? "ts" : "js"
    },
    bundle: true,
    packages: "external",
    format: "esm",
    target: "es2022",
    platform: "neutral",
    write: false,
    logLevel: "silent"
  }
}
