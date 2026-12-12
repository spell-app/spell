import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

// By their files, with `.ts`:  plain `node` may load this file, as it does `Git`
import { Git } from "./Git.ts"
import type { KeptBaseReport } from "./server.types.ts"

/****************
 * ### `KeptBaseWriter`
 * Writes generated files that people then edit by hand, merging each new write into their edits.
 *
 * ```ts
 * const writer = new KeptBaseWriter({ target: "out/app", basesFolder: "out/.bases" })
 * writer.write("src/App.tsx", text)   // => { path: "src/App.tsx", action: "written" | "merged" | "clashed" | ... }
 * ```
 *
 * - For each file it keeps the LAST text it wrote, in `basesFolder`, as the merge's base:
 *   the new text and the file as it stands are merged against it, as git merges two branches (`Git.mergeFile()`).
 * - What `write(path, text)` does:
 *   - no file, no base:  writes it (`written`)
 *   - no file, but a base:  someone deleted it, so it stays deleted (`deleted`)
 *   - the file already holds `text`:  `unchanged`
 *   - the file is as last written:  overwritten (`written`)
 *   - the file was edited:  merged (`merged`);  a clash leaves git's conflict markers in it (`clashed`)
 *   - a file with no base (made by hand, or by an older run) is merged against an empty base:  it clashes unless equal
 *   - always keeps `text` as the new base, except for a deleted file
 * - Position:  node only, beside `Git`;  imports nothing else.
 * - `report` lists every `write()` of this writer, in order.
 ****************/
export class KeptBaseWriter {
  /** folder the files are written under:  STATIC for the object's life */
  readonly target: string

  /** folder of the kept last-written copies, one per file, at the same paths */
  readonly basesFolder: string

  /** what each `write()` did so far */
  readonly report: KeptBaseReport[] = []

  constructor({ target, basesFolder }: { target: string; basesFolder: string }) {
    this.target = target
    this.basesFolder = basesFolder
  }

  /**
   * Write `text` to `path` (relative to `target`), merging into what's there;  what it did.
   * - SIDE EFFECT:  writes the file and its base, making their folders
   * - throws a `GitError` when git can't merge
   */
  write(path: string, text: string): KeptBaseReport {
    const file = join(this.target, path)
    const keptBase = join(this.basesFolder, path)
    const base = existsSync(keptBase) ? readFileSync(keptBase, "utf8") : undefined
    const ours = existsSync(file) ? readFileSync(file, "utf8") : undefined
    const action = this.actionFor(file, text, base, ours)
    if (action !== "deleted") saveText(keptBase, text)
    const done: KeptBaseReport = { path, action }
    this.report.push(done)
    return done
  }

  /** Do what `write()` says for this file, and name it. */
  private actionFor(
    file: string,
    text: string,
    base: string | undefined,
    ours: string | undefined
  ): KeptBaseReport["action"] {
    if (ours === undefined) {
      if (base !== undefined) return "deleted"
      saveText(file, text)
      return "written"
    }
    if (ours === text) return "unchanged"
    if (ours === base) {
      saveText(file, text)
      return "written"
    }
    const merge = Git.mergeFile(ours, base ?? "", text)
    saveText(file, merge.text)
    return merge.clashed ? "clashed" : "merged"
  }
}

/** Write `text` to `file`, making its folder. */
function saveText(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
}
