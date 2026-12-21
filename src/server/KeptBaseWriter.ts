import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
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
 * - For each file it keeps a BASE, in `basesFolder`:  the last text it wrote that the file agrees with.
 *   The new text and the file as it stands are merged against it, as git merges two branches (`Git.mergeFile()`).
 * - What `write(path, text)` does:
 *   - no file, no base:  writes it (`written`)
 *   - no file, but a base:  someone deleted it, so it stays deleted (`deleted`)
 *   - the file already holds `text`:  `unchanged`
 *   - the file is as last written:  overwritten (`written`)
 *   - the file was edited:  merged (`merged`);  a clash leaves git's conflict markers in it (`clashed`)
 *   - a file with no base (made by hand, or by an older run) is merged against an empty base:  it clashes unless equal
 * - The base afterwards:
 *   - `written`, `merged`, `unchanged`:  `text`, which the file now holds or has taken in
 *   - `deleted`:  as it was, so the file stays deleted
 *   - `clashed`:  as it was:  the file hasn't agreed to `text` yet.  `text` is kept apart instead, in
 *     `basesFolder`'s `.clashed/`, as the text the clash is with.
 * - After a clash, until someone settles it:
 *   - while the file still holds conflict markers, every write is `clashed` again, and touches nothing:
 *     never a second merge into the markers, never a clash passed over as agreed
 *   - once the markers are gone, the file is settled against the text it clashed with, whichever side each clash
 *     went to:  that text is the base from then on, and the write goes ahead as any other (above)
 *     - so taking the markers out IS settling it, as in git;  a file put back as it was before the clash has
 *       turned the clashing changes down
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
   * - SIDE EFFECT:  writes the file and its base, making their folders;  after a clash, the clash's text in place
   *   of the base
   * - throws a `GitError` when git can't merge
   */
  write(path: string, text: string): KeptBaseReport {
    const file = join(this.target, path)
    const keptBase = join(this.basesFolder, path)
    const keptClash = join(this.basesFolder, CLASHED_FOLDER, path)
    const ours = readIfThere(file)
    const action = this.stillClashed(keptClash, ours) ? "clashed" : this.merged(file, text, keptBase, keptClash, ours)
    const done: KeptBaseReport = { path, action }
    this.report.push(done)
    return done
  }

  /** Is `ours`, the file as it stands, still holding the markers of a clash nobody has settled (`keptClash` is there)? */
  private stillClashed(keptClash: string, ours: string | undefined): boolean {
    return ours !== undefined && existsSync(keptClash) && CONFLICT_MARKERS.every((marker) => marker.test(ours))
  }

  /**
   * `write()`, for a file with no clash waiting:  what it did.
   * - SIDE EFFECT:  the file, its base and its clash's text, as the class says ("The base afterwards")
   */
  private merged(
    file: string,
    text: string,
    keptBase: string,
    keptClash: string,
    ours: string | undefined
  ): KeptBaseReport["action"] {
    // a clash since settled:  the file agrees with the text it clashed with, its base from here on
    const settled = readIfThere(keptClash)
    if (settled !== undefined) {
      saveText(keptBase, settled)
      rmSync(keptClash)
    }
    const action = this.actionFor(file, text, readIfThere(keptBase), ours)
    if (action === "clashed") saveText(keptClash, text)
    else if (action !== "deleted") saveText(keptBase, text)
    return action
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

/**
 * The folder, in the bases folder, of each clash's text:  what a write that clashed tried to write, at the file's path.
 * - There while the clash waits to be settled;  then it's the file's base, and gone from here.
 */
const CLASHED_FOLDER = ".clashed"

/** Git's conflict markers, each on a line of its own (`git merge-file`):  a file holding all three isn't settled. */
const CONFLICT_MARKERS = [/^<{7} /m, /^={7}$/m, /^>{7} /m]

/** `file`'s text;  `undefined` when there's none. */
function readIfThere(file: string): string | undefined {
  return existsSync(file) ? readFileSync(file, "utf8") : undefined
}

/** Write `text` to `file`, making its folder. */
function saveText(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
}
