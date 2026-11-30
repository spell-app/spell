import path from "node:path"
import { describe, expect, test } from "vite-plus/test"

import { AppIcons } from "spell/app/app/tools/AppIcons"

/**
 * `AppIcons`, the icons the editor's code names, built into its bundle (epic `solid-2-final` J48).
 */
describe("AppIcons", () => {
  test("namesIn():  an attribute's, a key's, Spell's, a <ui-icon>'s, a constant's and a table's names;  nothing else", () => {
    const text = [
      `<ui-button icon="info circle">`,
      `const row = { icon: "layer group" }`,
      `{ "icon": "cube" }`,
      `to "show inspector" with title "Inspector", icon "crosshairs"`,
      `<ui-icon class="x" name="trash alternate outline" />`,
      `const GROUP_ICON = "paint brush"`,
      `const SCOPE_ICONS: Record<string, string> = { type: "shapes", list: 'list' }`,
      `const words = "plus"`
    ].join("\n")
    expect(AppIcons.namesIn(text)).toEqual([
      "info circle",
      "layer group",
      "cube",
      "crosshairs",
      "trash alternate outline",
      "paint brush",
      "shapes",
      "list"
    ])
  })

  test("iconsFor():  each file once, under every name that leads there, in the order given, Fomantic's names first;  an unknown name left out", async () => {
    const icons = await AppIcons.iconsFor(["info circle", "circle info", "crosshairs", "no such icon here"])
    expect(icons.map(({ names }) => names)).toEqual([["info circle", "circle info"], ["crosshairs"]])
    expect(icons.every(({ svg }) => svg.startsWith("<svg"))).toBe(true)
  })

  test("iconsIn():  the editor's own icons are found, Spell UI's among them", async () => {
    const icons = await AppIcons.iconsIn(path.resolve(import.meta.dirname, "../../../.."))
    const names = icons.flatMap((icon) => icon.names)
    // the top bar's Inspect App (the editor's Spell), the Inspector's info, a dropdown's chevron (Spell UI's own)
    expect(names).toEqual(expect.arrayContaining(["crosshairs", "info circle", "chevron down"]))
  })
})
