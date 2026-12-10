import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"

import { describe, expect, test } from "vite-plus/test"

import { BubblyValues } from "spell/app/app/components/spell-code/BubblyValues"

/** The look's sheet and its table, beside `BubblyValues`. */
const FOLDER = dirname(createRequire(import.meta.url).resolve("spell/app/app/components/spell-code/BubblyValues.ts"))
const SHEET = readFileSync(join(FOLDER, "bubbly.css"), "utf8")

describe("BubblyValues.of()", () => {
  test("works out each setting in each scheme:  `light-dark()`, `color-mix()`, `var()`", () => {
    const { settings, parts } = BubblyValues.of(SHEET)
    expect(settings["--bubbly-paper"]).toEqual({ light: "#ffffff", dark: "#1c1b22" })
    expect(settings["--bubbly-font-size"]).toEqual({ light: "16px", dark: "16px" })
    // 20% of the thing hue over white, 34% over the dark paper
    expect(parts.thing!["--bubbly-pill"]).toEqual({ light: "#e5def7", dark: "#3d315f" })
    expect(parts.action!["--bubbly-hue"]!.light).toBe("#2f9e5b")
  })

  test("each part of speech's tag ink:  the sheet's `.bubbly-tag` colour, from its block's hue (T116)", () => {
    const { tags } = BubblyValues.of(SHEET)
    // 75% of the action hue over the ink in light, 60% over the dark ink in dark
    expect(tags.action).toEqual({ light: "#328555", dark: "#75b793" })
    expect(Object.keys(tags)).toEqual(["structure", "thing", "action", "property", "plain", "control"])
    expect(() => BubblyValues.of(":root { --bubbly-hue: red; }")).toThrow(/bubbly-tag/)
  })

  test("its table beside the sheet is up to date:  `yarn tsx --import spell/toolchain/tsx scripts/bubbly-values.ts` writes it", () => {
    const table = JSON.parse(readFileSync(join(FOLDER, "bubbly.values.json"), "utf8"))
    expect(table).toEqual(BubblyValues.of(SHEET))
  })
})
