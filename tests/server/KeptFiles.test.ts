import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, test } from "vite-plus/test"

import { SRV } from "spell/server"
import { fakeMainCheckout, fakeWorktree } from "spell/server/test/checkouts"

/** Committed built files a server's build writes, kept as committed in the main checkout (epic `spell-main` P4). */
describe("KeptFiles", () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "kept-files-")))
  const main = fakeMainCheckout(join(dir))
  const worktree = fakeWorktree(main, join(dir, "w"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  test("in the main checkout:  a file the build changed is put back, and named;  one it left alone isn't", () => {
    const changed = join(main, "people.lib.ts")
    const same = join(main, "other.lib.ts")
    writeFileSync(changed, "as committed")
    writeFileSync(same, "as committed")
    const kept = SRV.KeptFiles.forCheckout(main, [changed, same, join(main, "new.lib.ts")])!
    writeFileSync(changed, "what a stale build writes")
    writeFileSync(join(main, "new.lib.ts"), "a file that wasn't there")
    expect(kept.putBack()).toEqual([changed])
    expect(readFileSync(changed, "utf8")).toBe("as committed")
    // one that wasn't there before is left as the build wrote it
    expect(readFileSync(join(main, "new.lib.ts"), "utf8")).toBe("a file that wasn't there")
  })

  test("in a worktree, or with no files:  nothing kept", () => {
    expect(SRV.KeptFiles.forCheckout(worktree, [join(worktree, "people.lib.ts")])).toBeUndefined()
    expect(SRV.KeptFiles.forCheckout(main, [])).toBeUndefined()
  })
})
