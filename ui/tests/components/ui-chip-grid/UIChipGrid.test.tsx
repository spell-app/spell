import { beforeEach, describe, expect, it } from "vite-plus/test"

import { UI } from "spell/ui/runtime"
import { E } from "spell/ui/core"
import { ElementFixture } from "spell/test-helpers/ElementFixture"

import "spell/ui/components/ui-chip-grid"
import "spell/ui/components/ui-label"
import type { DOMChipGridElement } from "spell/ui/components/ui-chip-grid/UIChipGrid"

/** A chip of three parts, its own shadow DOM:  `<span part="name">` ... */
class TestChip extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return
    const root = this.attachShadow({ mode: "open" })
    const parts = ["name", "region", "version"]
    root.innerHTML =
      `<style>span { display: inline-block; box-sizing: content-box; white-space: nowrap; overflow: hidden; ` +
      `text-overflow: ellipsis; font: 13px sans-serif }` +
      parts
        .map(
          (part, index) =>
            `.${part} { width: var(--ui-chip-grid-col-${index + 1}, auto); ` +
            `max-width: var(--ui-chip-grid-col-${index + 1}-max, none); ` +
            `display: var(--ui-chip-grid-col-${index + 1}-display, inline-block) }`
        )
        .join(" ") +
      `</style>` +
      parts.map((part) => `<span class="${part}" part="${part}">${this.getAttribute(part) ?? ""}</span>`).join("")
  }
}
customElements.define("test-chip", TestChip)

/** A chip's part, drawn. */
const partOf = (chip: Element, part: string) => chip.shadowRoot!.querySelector<HTMLElement>(`[part=${part}]`)!

/** A grid of `chips` (`[name, region, version]`), with `attributes`;  settled after its first measure. */
async function grid(attributes: string, chips: string[][], around = "") {
  const markup = chips
    .map(
      ([name, region, version]) =>
        `<div><test-chip name="${name}" region="${region}" version="${version}"></test-chip></div>`
    )
    .join("")
  const wrapper = await ElementFixture.render(
    `<div ${around}><ui-chip-grid ${attributes}>${markup}</ui-chip-grid></div>`
  )
  const host = wrapper.querySelector<DOMChipGridElement>("ui-chip-grid")!
  await settle()
  return host
}

/** Two frames:  the grid measures the frame after a change. */
async function settle() {
  await E.nextFrame()
  await E.nextFrame()
}

/** `text`'s width in `chip`'s `part` font, rounded up. */
const widthIn = (chip: Element, part: string, text: string) => E.TextMeasure.widest([text], partOf(chip, part))!

const CHIPS = [
  ["billing", "us-east", "4.2.0"],
  ["search-indexer", "eu-west", "12.0.1"],
  ["mail", "us-east-2", "1.9.3"]
]

beforeEach(async () => {
  await UI.load()
})

describe("<ui-chip-grid>", () => {
  it("takes no box of its own", async () => {
    const host = await grid('parts="name"', CHIPS)
    expect(getComputedStyle(host).display).toBe("contents")
  })

  it("gives each part named in `parts` its column's widest text, through shadow DOM", async () => {
    const host = await grid('parts="name region"', CHIPS)
    const chips = [...host.querySelectorAll("test-chip")]
    const name = widthIn(chips[0], "name", "search-indexer")
    const region = widthIn(chips[0], "region", "us-east-2")
    expect(getComputedStyle(host).getPropertyValue("--ui-chip-grid-col-1").trim()).toBe(`${name}px`)
    for (const chip of chips) {
      expect(partOf(chip, "name").getBoundingClientRect().width).toBeCloseTo(name, 0)
      expect(partOf(chip, "region").getBoundingClientRect().width).toBeCloseTo(region, 0)
    }
    // a part not named:  as wide as its own text
    expect(getComputedStyle(host).getPropertyValue("--ui-chip-grid-col-3").trim()).toBe("")
  })

  it("caps a column with `max`", async () => {
    const host = await grid('parts="name region" max="name 40px"', CHIPS)
    expect(getComputedStyle(host).getPropertyValue("--ui-chip-grid-col-1-max").trim()).toBe("40px")
    expect(partOf(host.querySelector("test-chip")!, "name").getBoundingClientRect().width).toBe(40)
  })

  it("measures `texts` when given, not the chips drawn", async () => {
    const host = await grid('parts="name"', [CHIPS[0]])
    const chip = host.querySelector("test-chip")!
    ;(host as unknown as { texts: unknown }).texts = { name: ["a much longer name than any drawn"] }
    await settle()
    expect(partOf(chip, "name").getBoundingClientRect().width).toBeCloseTo(
      widthIn(chip, "name", "a much longer name than any drawn"),
      0
    )
  })

  it("gives each group its own widths:  `texts` by group, and `chip-group` elements", async () => {
    const host = await grid('parts="name"', [])
    host.innerHTML =
      `<div chip-group="left"><test-chip name="a"></test-chip><test-chip name="a longer one"></test-chip></div>` +
      `<div chip-group="right"><test-chip name="bb"></test-chip></div>`
    await settle()
    const [left, , right] = [...host.querySelectorAll("test-chip")]
    const leftWidth = widthIn(left, "name", "a longer one")
    expect(getComputedStyle(host).getPropertyValue("--ui-chip-grid-left-col-1").trim()).toBe(`${leftWidth}px`)
    expect(partOf(left, "name").getBoundingClientRect().width).toBeCloseTo(leftWidth, 0)
    expect(partOf(right, "name").getBoundingClientRect().width).toBeCloseTo(widthIn(right, "name", "bb"), 0)
    ;(host as unknown as { texts: unknown }).texts = {
      left: { name: ["x"] },
      right: { name: ["a very long right name"] }
    }
    await settle()
    expect(partOf(right, "name").getBoundingClientRect().width).toBeCloseTo(
      widthIn(right, "name", "a very long right name"),
      0
    )
  })

  it("measures rows added later, as a list drawn in batches adds them", async () => {
    const host = await grid('parts="name"', [CHIPS[0]])
    const row = document.createElement("div")
    row.innerHTML = `<test-chip name="a name longer than billing"></test-chip>`
    host.append(row)
    await settle()
    const first = host.querySelector("test-chip")!
    expect(partOf(first, "name").getBoundingClientRect().width).toBeCloseTo(
      widthIn(first, "name", "a name longer than billing"),
      0
    )
  })

  it("hides a part with `narrow` while the box around it is narrower", async () => {
    const host = await grid('parts="name region" narrow="region 500px"', CHIPS, 'style="width: 400px"')
    await settle()
    const chip = host.querySelector("test-chip")!
    expect(getComputedStyle(partOf(chip, "region")).display).toBe("none")
    host.parentElement!.style.width = "600px"
    await settle()
    await settle()
    expect(getComputedStyle(partOf(chip, "region")).display).toBe("inline-block")
  })

  it("lines up Spell UI's labels:  their text and detail, in markup alone", async () => {
    const wrapper = await ElementFixture.render(
      `<div><ui-chip-grid parts="text detail">` +
        `<div><ui-label detail="0.8.16">spell</ui-label></div>` +
        `<div><ui-label detail="2.0.0">solid-js</ui-label></div>` +
        `</ui-chip-grid></div>`
    )
    await settle()
    const labels = [...wrapper.querySelectorAll("ui-label")]
    expect(labels.every((label) => label.matches(":state(in-chip-grid)"))).toBe(true)
    const widths = (part: string) =>
      labels.map((label) => label.shadowRoot!.querySelector(`[part=${part}]`)!.getBoundingClientRect().width)
    const [a, b] = widths("text")
    expect(a).toBeGreaterThan(0)
    expect(a).toBeCloseTo(b, 0)
    const [c, d] = widths("detail")
    expect(c).toBeCloseTo(d, 0)
  })

  it("leaves a label outside a grid as it was:  its text part takes no box", async () => {
    const label = await ElementFixture.render(`<ui-label detail="3">Mail</ui-label>`)
    expect(label.matches(":state(in-chip-grid)")).toBe(false)
    expect(getComputedStyle(label.shadowRoot!.querySelector("[part=text]")!).display).toBe("contents")
  })
})
