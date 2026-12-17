import { describe, expect, it, onTestFinished } from "vite-plus/test"

import { ElementFixture } from "spell/test-helpers/ElementFixture"

import "spell/ui/components/ui-button"
import "spell/ui/components/ui-dropdown"
import "spell/ui/components/ui-input"
import "spell/ui/components/ui-menu"
import "spell/ui/components/ui-select"
import "spell/ui/components/ui-tab"

/**
 * One control height per room and size (epic `spell-main` P12):  every button, icon button, select, dropdown, input
 * and segmented switch is the control height of its room (default or compact) and size, on the 4px grid, in whole
 * pixels;  and each size's text is a whole pixel.
 * - Measured at 13px text (the editor), 15px (some themes) and 16px (sites), and at 16px with a page's own small,
 *   tiny and mini ratios (0.75, 0.625, 0.5).
 * - The segmented header's text is 13px whatever the page's:  it takes the 13px rows.
 */

const SIZES = ["mini", "tiny", "small", "medium", "large", "big", "huge", "massive"] as const
type Size = (typeof SIZES)[number]
type Room = "default" | "compact"

/** The heights, default and compact, by the page's text size and the control's size:  the plan's table. */
const HEIGHTS: Record<number, Record<Size, [number, number]>> = {
  13: {
    mini: [20, 20],
    tiny: [20, 20],
    small: [24, 20],
    medium: [28, 24],
    large: [32, 28],
    big: [36, 32],
    huge: [40, 36],
    massive: [44, 40]
  },
  15: {
    mini: [28, 20],
    tiny: [32, 24],
    small: [36, 28],
    medium: [40, 32],
    large: [44, 36],
    big: [48, 40],
    huge: [52, 44],
    massive: [56, 48]
  },
  16: {
    mini: [28, 20],
    tiny: [32, 24],
    small: [36, 28],
    medium: [40, 32],
    large: [44, 36],
    big: [48, 40],
    huge: [52, 44],
    massive: [56, 48]
  }
}

/** Each size's text, by the page's text size (a page's own small, tiny and mini ratios as `16-page`). */
const TEXT: Record<string, Record<Size, number>> = {
  13: { mini: 8, tiny: 10, small: 11, medium: 13, large: 15, big: 16, huge: 20, massive: 26 },
  15: { mini: 9, tiny: 11, small: 13, medium: 15, large: 17, big: 19, huge: 23, massive: 30 },
  16: { mini: 10, tiny: 12, small: 14, medium: 16, large: 18, big: 20, huge: 24, massive: 32 },
  "16-page": { mini: 8, tiny: 10, small: 12, medium: 16, large: 18, big: 20, huge: 24, massive: 32 }
}

/** The page's text size and its own ratios, if any. */
const PAGES = [
  { name: "13", base: 13, ratios: "" },
  { name: "15", base: 15, ratios: "" },
  { name: "16", base: 16, ratios: "" },
  { name: "16-page", base: 16, ratios: "--ui-size-small: 0.75; --ui-size-tiny: 0.625; --ui-size-mini: 0.5;" }
]

/** Each control kind:  its markup at a size and room, and the box that's measured. */
const CONTROLS: { kind: string; html: (size: Size, room: Room) => string; box: string }[] = [
  {
    kind: "button",
    html: (size, room) => `<ui-button size="${size}" ${room === "compact" ? 'padding="compact"' : ""}>Go</ui-button>`,
    box: "[part~=button]"
  },
  {
    kind: "button with an icon",
    html: (size, room) =>
      `<ui-button icon="plus" size="${size}" ${room === "compact" ? 'padding="compact"' : ""}>Add</ui-button>`,
    box: "[part~=button]"
  },
  {
    kind: "select",
    html: (size, room) =>
      `<ui-select size="${size}" ${room === "compact" ? 'padding="compact"' : ""} aria-label="Pick" value="a">` +
      `<ui-item value="a">Alpha</ui-item><ui-item value="b">Beta</ui-item></ui-select>`,
    box: ".ui.select"
  },
  {
    kind: "dropdown",
    html: (size, room) =>
      `<ui-dropdown selection size="${size}" ${room === "compact" ? 'padding="compact"' : ""} placeholder="Pick">` +
      `<ui-item value="a">Alpha</ui-item></ui-dropdown>`,
    box: ".ui.dropdown"
  },
  {
    kind: "input",
    html: (size, room) =>
      `<ui-input size="${size}" ${room === "compact" ? "compact" : ""} placeholder="Search" aria-label="Search"></ui-input>`,
    box: ".ui.input > input"
  }
]

/** Renders a row of the controls on a page of text size `base`, and returns each one's height and text size. */
async function measure(page: (typeof PAGES)[number], html: string, box: string) {
  const host = await ElementFixture.render<HTMLElement>(
    `<div style="--ui-font-size: ${page.base}px; ${page.ratios}">${html}</div>`
  )
  onTestFinished(() => host.remove())
  await ElementFixture.settle(host)
  const control = host.firstElementChild!
  const root = control.shadowRoot!.querySelector<HTMLElement>(box)!
  const rect = root.getBoundingClientRect()
  return { height: rect.height, font: parseFloat(getComputedStyle(root).fontSize) }
}

describe("control heights (epic `spell-main` P12)", () => {
  for (const page of PAGES) {
    const heights = HEIGHTS[page.base]!
    for (const control of CONTROLS) {
      for (const room of ["default", "compact"] as const) {
        it.each(SIZES)(`${control.kind}, ${room}, at ${page.name}px text:  %s`, async (size) => {
          const { height, font } = await measure(page, control.html(size, room), control.box)
          expect({ height, font }).toEqual({
            height: heights[size][room === "default" ? 0 : 1],
            font: TEXT[page.name]![size]
          })
        })
      }
    }

    it.each(SIZES)(`icon-only button at ${page.name}px text:  %s`, async (size) => {
      const { height } = await measure(
        page,
        `<ui-button icon="plus" size="${size}" aria-label="Add"></ui-button>`,
        "[part~=button]"
      )
      // a bare icon keeps its finger's target:  at least 24px
      expect(height).toBe(Math.max(24, heights[size][0]))
    })

    it.each(SIZES)(`segmented switch at ${page.name}px text:  %s (the compact room)`, async (size) => {
      const { height } = await measure(
        page,
        `<ui-menu appearance="segmented" size="${size}" aria-label="Show">` +
          `<ui-item link="#a" selected>Alpha</ui-item><ui-item link="#b">Beta</ui-item></ui-menu>`,
        ".ui.menu"
      )
      expect(height).toBe(heights[size][1])
    })

    it.each(SIZES)(`segmented header at ${page.name}px text:  %s (13px rows)`, async (size) => {
      const { height, font } = await measure(
        page,
        `<ui-tabs appearance="segmented header" size="${size}" aria-label="Show">` +
          `<ui-tab label="Run">Run</ui-tab><ui-tab label="Edit">Edit</ui-tab></ui-tabs>`,
        ".ui.menu"
      )
      expect({ height, font }).toEqual({ height: HEIGHTS[13]![size][1], font: 13 })
    })
  }

  it("a theme's heights win:  28px and 24px, each size 4px a step", async () => {
    const page = { name: "glass", base: 13, ratios: "--ui-control-height: 28px; --ui-control-height-compact: 24px;" }
    const small = await measure(page, `<ui-button size="small">Go</ui-button>`, "[part~=button]")
    const large = await measure(page, `<ui-button size="large" padding="compact">Go</ui-button>`, "[part~=button]")
    expect([small.height, large.height]).toEqual([24, 28])
  })
})
