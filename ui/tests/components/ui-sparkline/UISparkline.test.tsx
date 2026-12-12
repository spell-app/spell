import { beforeAll, describe, expect, it, vi } from "vite-plus/test"

import { UI } from "spell/ui/runtime"
import { expectAccessible } from "spell/test-helpers/A11y"
import { ElementFixture } from "spell/test-helpers/ElementFixture"
import type { DOMSparklineElement as SparklineDOMElement, UISparkline } from "spell/ui/components/ui-sparkline"

import "spell/ui/components/ui-sparkline"

/** Element-markup rewrites of every example, by path. */
const EXAMPLES = import.meta.glob<string>("/src/components/ui-sparkline/examples/elements/*.html", {
  query: "?raw",
  import: "default",
  eager: true
})

/** The sparkline's DOM element, with its properties (made by its vocabulary). */
type DOMSparklineElement = SparklineDOMElement & { values?: unknown; key?: string; range?: string }

/** The research's weekly visits. */
const VISITS = "12 18 15 22 30 26 41 38 35 44 52 49"

beforeAll(async () => {
  await UI.load()
})

/** Render one sparkline. */
async function sparkline(html: string) {
  const host = await ElementFixture.render<DOMSparklineElement>(html)
  await ElementFixture.tick()
  return host
}

/** `host`'s shadow root, queried. */
function all(host: Element, selector: string): Element[] {
  return [...host.shadowRoot!.querySelectorAll(selector)]
}

/** The spoken label. */
function spoken(host: Element): string | null {
  return host.shadowRoot!.querySelector("[role=figure]")!.getAttribute("aria-label")
}

/** The component. */
function component(host: DOMSparklineElement): UISparkline {
  return host.component as UISparkline
}

////////////////
// ## Kinds
////////////////

describe("<ui-sparkline> kinds", () => {
  it("draws a line, one run, with the last value marked and written beside it", async () => {
    const host = await sparkline(`<ui-sparkline values="${VISITS}"></ui-sparkline>`)
    const path = all(host, "path.line")[0]!.getAttribute("d")!
    expect(path.match(/M/g)).toHaveLength(1)
    expect(path.match(/L/g)).toHaveLength(11)
    expect(all(host, "circle.mark.last")).toHaveLength(1)
    expect(host.shadowRoot!.querySelector("[part~=value]")!.textContent).toBe("49")
    // 12 values:  6em wide, 1em tall
    const svg = host.shadowRoot!.querySelector("svg")!
    expect([svg.getAttribute("width"), svg.getAttribute("height")]).toEqual(["6em", "1em"])
  })

  it("draws bars from zero (from a little under their lowest when asked), and win and loss up and down from the middle", async () => {
    const heightsOf = (host: DOMSparklineElement) =>
      all(host, "rect.bar").map((bar) => Number(bar.getAttribute("height")))
    // 1 2 4, all above zero:  from zero all the same, so the last bar is 4 times the first (Owen, epic `ui-chart` Q29)
    const bars = await sparkline(`<ui-sparkline kind="bars" values="1 2 4"></ui-sparkline>`)
    const heights = heightsOf(bars)
    expect(heights).toHaveLength(3)
    expect(heights[0]! * 4).toBeCloseTo(heights[2]!, 0)
    expect(all(bars, "rect.bar.last")).toHaveLength(1)
    // `bars`:  from a quarter of the range under 1, 0.25, so heights of 0.75, 1.75 and 3.75
    const ownRange = heightsOf(await sparkline(`<ui-sparkline kind="bars" values="1 2 4" range="bars"></ui-sparkline>`))
    expect(ownRange[0]! * 5).toBeCloseTo(ownRange[2]!, 0)

    const results = await sparkline(`<ui-sparkline kind="win-loss" values="3 -1 0 7"></ui-sparkline>`)
    const rects = all(results, "rect.bar")
    expect(rects.map((rect) => rect.classList.contains("negative"))).toEqual([false, true, false, false])
    expect(Number(rects[0]!.getAttribute("height"))).toBe(Number(rects[3]!.getAttribute("height")))
    expect(results.shadowRoot!.querySelector("[part~=value]")).toBeNull()
  })

  it("draws negative values under a hairline at zero, and breaks the line at a gap", async () => {
    const host = await sparkline(`<ui-sparkline values="4 -2 - 3 5"></ui-sparkline>`)
    expect(all(host, "line.zero")).toHaveLength(1)
    const path = all(host, "path.line")[0]!.getAttribute("d")!
    expect(path.match(/M/g)).toHaveLength(2)
  })
})

////////////////
// ## Marks and range
////////////////

describe("<ui-sparkline> marks and range", () => {
  it("marks the first, every tying highest and the lowest;  none marks nothing", async () => {
    const host = await sparkline(`<ui-sparkline values="5 9 1 9" marks="first, highest lowest"></ui-sparkline>`)
    expect(all(host, "circle.highest")).toHaveLength(2)
    expect(all(host, "circle.lowest")).toHaveLength(1)
    expect(all(host, "circle.first")).toHaveLength(1)
    expect(host.shadowRoot!.querySelector("[part~=value]")).toBeNull()

    const none = await sparkline(`<ui-sparkline values="5 9 1" marks="none"></ui-sparkline>`)
    expect(all(none, "circle.mark")).toHaveLength(0)
  })

  it("shades a normal range", async () => {
    const host = await sparkline(`<ui-sparkline values="0 10" normal-range="2.5 7.5" height="2"></ui-sparkline>`)
    const band = all(host, "rect.band")[0]!
    // 2em tall is 32 units, 3.25 at each edge for a whole dot:  7.5 is at 9.6, 2.5 at 22.4
    expect(Number(band.getAttribute("y"))).toBeCloseTo(9.6, 1)
    expect(Number(band.getAttribute("height"))).toBeCloseTo(12.8, 1)
  })

  it("draws in a range written out, so sparklines sharing one compare", async () => {
    const own = await sparkline(`<ui-sparkline values="5 10" marks="none"></ui-sparkline>`)
    const shared = await sparkline(`<ui-sparkline values="5 10" range="0 20" marks="none"></ui-sparkline>`)
    const ys = (host: Element) =>
      all(host, "path.line")[0]!
        .getAttribute("d")!
        .match(/,([\d.]+)/g)
    expect(ys(own)).toEqual([",12.8", ",3.3"])
    expect(ys(shared)).toEqual([",10.4", ",8"])
  })
})

////////////////
// ## Values from a script
////////////////

describe("<ui-sparkline> values", () => {
  it("draws again when a script sets new values, and reads one number from each thing with key", async () => {
    const host = await sparkline(`<ui-sparkline label="Visits"></ui-sparkline>`)
    expect(host.matches(":state(empty)")).toBe(true)
    expect(spoken(host)).toBe("Visits:  no values yet.")
    host.values = [3, 4, 8]
    await ElementFixture.settle()
    expect(all(host, "path.line")).toHaveLength(1)
    expect(host.matches(":state(empty)")).toBe(false)
    host.key = "visits"
    host.values = [{ visits: 2 }, { visits: 6 }]
    await ElementFixture.settle()
    expect(component(host).numbers).toEqual([2, 6])
    expect(host.text).toBe("▁█ 2, 6")
    expect(host.svg).toMatch(/^<svg/)
  })
})

////////////////
// ## Screen readers, hover and keys
////////////////

describe("<ui-sparkline> accessibility", () => {
  it("says its facts in plain words, gaps too", async () => {
    const host = await sparkline(`<ui-sparkline label="Weekly visits" values="${VISITS}"></ui-sparkline>`)
    expect(spoken(host)).toBe("Weekly visits:  12 values, first 12, last 49.  Highest 52, lowest 12.")
    const gaps = await sparkline(`<ui-sparkline values="3 - 5"></ui-sparkline>`)
    expect(spoken(gaps)).toBe("Tiny line chart:  3 values, first 3, last 5.  Highest 5, lowest 3.  1 missing.")
    const results = await sparkline(`<ui-sparkline kind="win-loss" values="1 -1 1"></ui-sparkline>`)
    expect(spoken(results)).toBe("Tiny line chart:  3 results, 2 above zero and 1 below.")
  })

  it("tips each value, and says so as it's pointed at:  the nearest along the line", async () => {
    const host = await sparkline(`<ui-sparkline values="12 18 15"></ui-sparkline>`)
    const hits = all(host, ".hit")
    expect(hits.map((hit) => hit.getAttribute("aria-label"))).toEqual(["1 of 3:  12", "2 of 3:  18", "3 of 3:  15"])
    const hovered = vi.fn()
    host.addEventListener("ui-hovered", (event) => hovered((event as CustomEvent).detail))
    hits[1]!.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, composed: true }))
    expect(hovered).toHaveBeenCalledWith(expect.objectContaining({ index: 1, value: 18 }))
    await ElementFixture.settle()
    expect(all(host, "circle.reached")).toHaveLength(1)
  })

  it("steps from value to value with the arrow keys", async () => {
    const host = await sparkline(`<ui-sparkline values="12 18 15"></ui-sparkline>`)
    const [first, second] = all(host, ".hit") as HTMLElement[]
    await vi.waitFor(() => expect(first!.getAttribute("tabindex")).toBe("0"))
    first!.focus()
    first!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, composed: true }))
    expect(host.shadowRoot!.activeElement).toBe(second)
    expect(component(host).reachedAt).toBe(1)
  })

  it("passes axe", async () => {
    const host = await sparkline(`<p>Visits <ui-sparkline label="Visits" values="${VISITS}"></ui-sparkline> a week</p>`)
    await expectAccessible(host)
  })

  it.each(Object.entries(EXAMPLES))("example %s passes axe", async (_path, html) => {
    const host = await ElementFixture.render(`<div>${html}</div>`)
    await expectAccessible(host)
  })
})
