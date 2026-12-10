import { existsSync, readFileSync, writeFileSync } from "node:fs"

import { checkoutOf } from "./checkout.ts"

/**
 * COMMITTED built files a server's build writes, kept as committed in the MAIN checkout (epic `spell-main` P4,
 * Owen's Q3:  A):  the main checkout's servers rebuild nothing git tracks, as Spell UI's root catalog's rule already was
 * (`SRV.Bundle.buildsWhenStale`).
 * - Why:  a server running in the main checkout (the page server's startup library compile, its epics pack build)
 *   rewrote a stale built file there, and git showed a change nobody had made.
 * - How:  each file's bytes taken before the build, and put back after it when the build changed them;  the build's
 *   other output (git-ignored:  a compiled project's `build/`, the pack's script) stays, so pages still load.
 * - In a worktree:  nothing kept (`forCheckout()` is `undefined`):  the build's rewrite is the fix, to commit.
 *
 * ```ts
 * const kept = KeptFiles.forCheckout(root, [libFile])   // undefined in a worktree
 * build()
 * for (const file of kept?.putBack() ?? []) log.warn(`${file} is stale:  kept as committed;  ${KeptFiles.FIX}`)
 * ```
 */
export class KeptFiles {
  /** what to run, and where, for a file kept stale */
  static readonly FIX = "in a worktree, spell built check --fix, then commit"

  /** each file, absolute, and its bytes as they were;  `undefined`:  it wasn't there */
  private readonly before: Map<string, Buffer | undefined>

  /** Take `files`' bytes now (absolute paths). */
  constructor(files: string[]) {
    this.before = new Map(files.map((file) => [file, existsSync(file) ? readFileSync(file) : undefined]))
  }

  /** `files` kept, when `root` is a MAIN checkout;  `undefined` in a worktree, or with no files. */
  static forCheckout(root: string, files: string[]): KeptFiles | undefined {
    if (!files.length || checkoutOf(root)?.worktree !== undefined) return undefined
    return new KeptFiles(files)
  }

  /**
   * Put back each file the build changed;  the ones put back.
   * - a file that wasn't there before is left as it is
   */
  putBack(): string[] {
    const putBack: string[] = []
    for (const [file, bytes] of this.before) {
      if (!bytes || !existsSync(file) || readFileSync(file).equals(bytes)) continue
      writeFileSync(file, bytes)
      putBack.push(file)
    }
    return putBack
  }
}
