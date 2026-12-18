import { afterEach, describe, expect, test } from "vite-plus/test"

import { Clips } from "spell/epic/tools/Clips.js"

/**
 * The cut-off scan (`Clips`, epic `spell-main` P14), in a real browser's layout:  a focus ring under `overflow: hidden`
 * is found, at rest and in its focus state;  the same field with room for its ring is clean.
 */

/** A field wearing a 3px ring, in a box that hides what's past it:  `pad` px of room round the field. */
function fieldIn(pad: number, ring: "always" | "focus") {
  const host = document.createElement("div")
  host.dataset.test = ""
  host.innerHTML =
    `<style>.clip-box { overflow: hidden; padding: ${pad}px; width: 200px }` +
    `.clip-box input { display: block; width: 100%; box-sizing: border-box; border: 1px solid #888; outline: none }` +
    (ring === "always"
      ? `.clip-box input { box-shadow: 0 0 0 3px rgb(0 100 255) }`
      : `.clip-box input[data-clip-check-focus] { box-shadow: 0 0 0 3px rgb(0 100 255) }`) +
    `</style><div class="clip-box"><input aria-label="search"></div>`
  document.body.append(host)
  return host.querySelector("input")!
}

afterEach(() => {
  for (const host of document.querySelectorAll("[data-test]")) host.remove()
})

describe("Clips.scan()", () => {
  test("finds a ring cut off by the box round it, each side by how much", () => {
    fieldIn(0, "always")
    const cuts = Clips.scan()
    expect(cuts).toHaveLength(1)
    expect(cuts[0]!.path).toContain("input[search]")
    expect(cuts[0]!.by).toContain("div.clip-box")
    expect(cuts[0]!.cut).toEqual({ top: 3, right: 3, bottom: 3, left: 3 })
  })

  test("finds a ring that only shows in a focus state, looking round the focused element", () => {
    const input = fieldIn(0, "focus")
    expect(Clips.scan()).toEqual([])
    input.setAttribute("data-clip-check-focus", "")
    expect(Clips.scan(true).map((cut) => cut.path)).toEqual([expect.stringContaining("input[search]")])
  })

  test("passes a field with room for its ring", () => {
    const input = fieldIn(4, "always")
    input.setAttribute("data-clip-check-focus", "")
    expect(Clips.scan()).toEqual([])
    expect(Clips.scan(true)).toEqual([])
  })

  test("says each cut as its state, its path and what cut it", () => {
    fieldIn(0, "always")
    const [line] = Clips.report(Clips.scan().map((cut) => ({ state: "at rest", ...cut })))
    expect(line).toMatch(
      /^at rest:  .*input\[search\], cut top 3px, right 3px, bottom 3px, left 3px by .*div\.clip-box$/
    )
  })
})
