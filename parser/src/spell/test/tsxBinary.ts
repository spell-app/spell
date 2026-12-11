import { nodeBinary } from "spell/parser/spell/node/typecheck"

/**
 * Absolute path of the `tsx` executable that tests spawn.
 * - The first `node_modules/.bin/tsx` at or above `src/spell/` is `spell`'s own `tsx` -- see `nodeBinary()`.
 * - Start it with the kit's loader, `tsx --import spell/toolchain/tsx`:  `tsx` alone can't load a folder's name or
 *   one ending `.node` (epic `repo-split` P33).
 * - Throws when none exists, i.e. `yarn install` hasn't run.
 */
export function tsxBinary(): string {
  return nodeBinary("tsx")
}
