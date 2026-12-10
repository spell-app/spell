/**
 * Tests of `writeOrCheck()`'s outputs set aside (`SPELL_BUILT_OUT`, `builtOutputPath()`;  epic `spell-main` T8):
 * `spell built check` runs a data-only generator in the checkout, its outputs written elsewhere.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test"

import { builtOutputPath, writeOrCheck } from "spell/element-tools/generatedFiles"

let root: string
let out: string
beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "generated-root-")))
  out = realpathSync(mkdtempSync(join(tmpdir(), "generated-out-")))
})
afterEach(() => {
  delete process.env.SPELL_BUILT_OUT
  delete process.env.SPELL_BUILT_ROOT
  for (const folder of [root, out]) rmSync(folder, { recursive: true, force: true })
})

describe("writeOrCheck(), outputs set aside", () => {
  test("unset:  each file where it is, only what changed", () => {
    const file = join(root, "data/a.json")
    expect(builtOutputPath(file)).toBe(file)
    writeOrCheck([[file, "{}\n"]], { command: "data", isCheck: false })
    expect(readFileSync(file, "utf8")).toBe("{}\n")
  })

  test("set:  every output under the folder, by its path from the checkout;  none in the checkout", () => {
    mkdirSync(join(root, "data"))
    writeFileSync(join(root, "data/same.json"), "{}\n")
    process.env.SPELL_BUILT_OUT = out
    process.env.SPELL_BUILT_ROOT = root
    const stale = writeOrCheck(
      [
        [join(root, "data/same.json"), "{}\n"],
        [join(root, "data/new.json"), "[]\n"]
      ],
      { command: "data", isCheck: false }
    )
    expect(stale.map((file) => file.split("/").at(-1))).toEqual(["new.json"])
    expect(readFileSync(join(out, "data/same.json"), "utf8")).toBe("{}\n")
    expect(readFileSync(join(out, "data/new.json"), "utf8")).toBe("[]\n")
    expect(existsSync(join(root, "data/new.json"))).toBe(false)
  })

  test("set, a file outside the checkout:  throws, writing nothing", () => {
    process.env.SPELL_BUILT_OUT = out
    process.env.SPELL_BUILT_ROOT = root
    expect(() => builtOutputPath(join(tmpdir(), "elsewhere.json"))).toThrow(/isn't in the checkout/)
  })
})
