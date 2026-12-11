/**
 * `spell/toolchain/tsx`:  the ONE way to run our TypeScript through `tsx`, for node's `--import`.
 *
 * ```sh
 * node --import spell/toolchain/tsx scripts/x.ts
 * tsx --import spell/toolchain/tsx scripts/x.ts     # tsx's own command (watch ...):  only the hook is added
 * ```
 *
 * - `tsx`, then a hook finding the names it no longer finds:  `registerTsx()` (`tsxLoader.ts`, beside this file).
 * - Never `--import tsx` alone:  since `tsx` 4.21 it can't load a folder's name or one ending `.node`.
 * - From a folder where `spell` isn't installed (a test's temporary one):  this file's address,
 *   `import.meta.resolve("spell/toolchain/tsx")`.
 */
import { registerTsx } from "./tsxLoader.ts"

await registerTsx()
