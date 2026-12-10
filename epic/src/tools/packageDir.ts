import { pathToFileURL } from "node:url"

import { packageFolderFor, resolvedFile } from "spell/toolchain/sourceNames"

/****************
 * ### `packageDir()`
 * The folder of package `name` (its `package.json`'s), by its REAL path, as Node's resolver finds it from `from`:  a
 * workspace of the top `spell` install, wherever that put it (epic `epic-engine` P10).
 *
 * ```js
 * packageDir("spell-ui")                       // => "/Users/owen/www/spell/spell-ui"
 * packageDir("spell/server")                   // => "/Users/owen/www/spell/src/server"
 * packageDir("spell/parser/py")                // => "/Users/owen/www/spell/parser/src/py":  a folder of the kit
 * packageDir("spell-app", checkout)            // => "<checkout>/spell-app", from that checkout's install
 * ```
 *
 * - Never a sibling named by hand (`../spell-ui`, `.spell-app/packages/ui`):  spell-epic's other repos are packages,
 *   found as node finds them.
 * - `from`:  a file or folder to resolve from (default this file, so spell-epic's own dependencies);  a folder:  as if
 *   from a file in it.
 * - Found by the kit's `packageFolderFor()` (`spell/toolchain/sourceNames`), the one way a package's folder is found:
 *   by the package's `package.json` entry (every repo's `exports` names it);  a package without one, by its `"."`
 *   entry, resolved, then up to the `package.json` named `name`.
 * - A package's sub-path (`packageDir("spell/server")`):  that folder of its code, where the name points:  under its
 *   `src/`, or a folder of the kit's (`spell/parser/py`:  `parser/src/py`;  wrong until epic `coherence` P29, I22)
 * - `undefined` when it can't be found:  not installed, or neither entry.
 * - Node's modules only:  plain `node` loads it (`bundle-spell-ui.js`), types stripped.
 ****************/
export function packageDir(name: string, from: string = import.meta.filename): string | undefined {
  return packageFolderFor(name, from)
}

/**
 * `node --import` loaders for a child that runs TypeScript, as resolved from `from` (default spell-epic's own
 * install), each a file URL;  `[]` when `tsx` isn't installed:
 * - the kit's `tsx` loader (`spell/toolchain/tsx`):  every repo's files run by their package names, a folder's
 *   name too (epic `repo-split` P14, P33)
 *
 * ```js
 * spawnSync(process.execPath, [...tsxImports(), "src/tools/notes.ts", ...args])
 * ```
 */
export function tsxImports(from: string = import.meta.filename): string[] {
  const loader = packageDir("tsx", from) && resolvedFile("spell/toolchain/tsx", from)
  return loader ? ["--import", pathToFileURL(loader).href] : []
}

/** The kit's package names, newest first:  `spell` since epic `repo-split` P17 (Q54), `spell-kit` in a checkout from before. */
export const KIT_PACKAGES = ["spell", "spell-kit"]

/**
 * The folder of the first of `names` installed, as `packageDir()` finds it from `from`;  `undefined`:  none is.
 * - The kit by either name, `firstPackageDir(KIT_PACKAGES, checkout)`:  the main checkout's tools run against every
 *   worktree, and one cut before the rename installs `spell-kit`.
 */
export function firstPackageDir(names: string[], from?: string): string | undefined {
  for (const name of names) {
    const dir = packageDir(name, from)
    if (dir) return dir
  }
  return undefined
}
