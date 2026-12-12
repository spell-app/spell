import { describe, expect, it } from "vite-plus/test"

import { ChartStandIns } from "spell/util/diagram/MermaidThemes"
import { D3Engine } from "spell/ui/components/ui-chart/D3Engine"
import type { ChartRow } from "spell/ui/components/ui-chart"
import { SourceError } from "spell/ui/runtime/runtime.types"

/** The chart pages' d3 example:  a bar chart, its columns named in the description. */
const BARS_MODULE = "/docs/examples/d3-bars.js"

/** Three rows to draw. */
const FRUIT: ChartRow[] = [
  { fruit: "Apples", sold: 42 },
  { fruit: "Pears", sold: 18 },
  { fruit: "Plums", sold: 27 }
]

/** `code` as a module's address, for a module of the test's own. */
function moduleOf(code: string): string {
  return URL.createObjectURL(new Blob([code], { type: "text/javascript" }))
}

/** `FRUIT` drawn by the module at `draw`. */
function draw(draw: string | undefined, height?: number) {
  return D3Engine.instance.draw({
    spec: { x: "fruit", y: "sold" },
    rows: FRUIT,
    width: 480,
    height,
    document,
    colors: ChartStandIns,
    draw
  })
}

/** What `draw()` threw, as a `SourceError`. */
async function problemOf(address: string | undefined): Promise<SourceError> {
  const error = await draw(address).then(
    () => undefined,
    (thrown: unknown) => thrown
  )
  expect(error).toBeInstanceOf(SourceError)
  return error as SourceError
}

describe("D3Engine", () => {
  it("draws with the page's module, handed d3, the rows, the size and an empty svg;  its bars carry their rows", async () => {
    const { drawing } = await draw(BARS_MODULE, 300)
    expect(drawing.localName).toBe("svg")
    expect(drawing.getAttribute("viewBox")).toBe("0 0 480 300")
    // never shown wider than it was drawn
    expect(drawing.getAttribute("style")).toBe("width: 480px")
    const bars = [...drawing.querySelectorAll("rect[data-row]")]
    expect(bars.map((bar) => bar.getAttribute("data-row"))).toEqual(["0", "1", "2"])
    expect(bars.every((bar) => bar.getAttribute("data-mark") === "0")).toBe(true)
    // the axes name the rows' fruit
    expect(drawing.textContent).toContain("Pears")
  })

  it("passes the stand-in colours through untouched, in a real browser", async () => {
    const { drawing } = await draw(BARS_MODULE)
    document.body.append(drawing)
    try {
      const bar = drawing.querySelector("rect[data-row]")!
      expect(bar.getAttribute("fill")).toBe(ChartStandIns.series[0])
      expect(getComputedStyle(bar).fill).toBe(rgbOf(ChartStandIns.series[0]!))
      const axis = drawing.querySelector("g[color]")!
      expect(axis.getAttribute("color")).toBe(ChartStandIns.ink)
      expect(getComputedStyle(axis.querySelector("text")!).fill).toBe(rgbOf(ChartStandIns.ink))
    } finally {
      drawing.remove()
    }
  })

  it("draws 400 high with no height, and takes the svg handed in when the module returns nothing", async () => {
    const address = moduleOf(
      "export function draw({ svg, rows }) { svg.append(...rows.map((_, at) => { const dot = svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'circle'); dot.setAttribute('data-row', at); return dot })) }"
    )
    const { drawing } = await draw(address)
    expect(drawing.getAttribute("height")).toBe("400")
    expect(drawing.querySelectorAll("circle[data-row]")).toHaveLength(3)
  })

  it("says why it can't draw:  no module, one that doesn't load, no function, a throw, no svg back", async () => {
    expect((await problemOf(undefined)).message).toContain('draw="./my-chart.js"')
    const missing = await problemOf("/docs/examples/no-such-chart.js")
    expect(missing.message).toContain("The d3 module /docs/examples/no-such-chart.js didn't load")
    expect(missing.kind).toBe("load")
    expect((await problemOf(moduleOf("export const chart = 1"))).message).toContain("has no function to draw with")
    const thrown = await problemOf(moduleOf("export default () => { throw new Error('no rows here') }"))
    expect(thrown.message).toContain("failed while drawing:  no rows here")
    expect(thrown.kind).toBe("render")
    expect(
      (await problemOf(moduleOf("export default ({ document }) => document.createElement('div')"))).message
    ).toContain("gave back <div>, not an <svg>")
  })
})

/** `#rrggbb` as the browser writes a computed colour. */
function rgbOf(hex: string): string {
  const [red, green, blue] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16))
  return `rgb(${red}, ${green}, ${blue})`
}
