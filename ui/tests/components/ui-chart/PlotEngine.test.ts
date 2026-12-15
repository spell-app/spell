import { describe, expect, it, vi } from "vite-plus/test"

import { ChartStandIns } from "spell/util/diagram/MermaidThemes"
import { PlotEngine } from "spell/ui/components/ui-chart/PlotEngine"
import type { ChartRow, DrawnChart } from "spell/ui/components/ui-chart"

/** Two years of sales, a row a month and region:  dates as ISO text, as a place hands them over. */
const SALES: ChartRow[] = [2024, 2025].flatMap((year) =>
  Array.from({ length: 12 }, (_, month) =>
    ["east", "west"].map((region) => ({
      month: `${year}-${String(month + 1).padStart(2, "0")}-01`,
      year,
      region,
      amount: 100000 + month * 5000
    }))
  ).flat()
)

/** Two regions, the first's bar reaching the end of the axis:  its value is written past it. */
const ENDS: ChartRow[] = [
  { region: "east", amount: 200000 },
  { region: "west", amount: 100000 }
]

/** `spec` drawn by Plot, at `width` (and `height`, when given). */
function draw(spec: Record<string, unknown>, rows: ChartRow[] = SALES, width = 640, height?: number) {
  return PlotEngine.instance.draw({ spec, rows, width, height, document, colors: ChartStandIns }) as DrawnChart & {
    drawing: Element & { scale(name: string): { domain: unknown[]; range: number[] } }
  }
}

/** The texts of `drawing`'s group Plot names `label`. */
function textsOf(drawing: Element, label: string): string[] {
  return [...drawing.querySelectorAll(`[aria-label="${label}"] text`)].map((text) => text.textContent ?? "")
}

describe("PlotEngine", () => {
  it("shows each year's own months in a chart for each year, with no warning about dates", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const { drawing } = draw(
      {
        marks: [{ type: "barY", x: "month", y: "amount", reduce: "sum", fill: "region", fx: "year" }],
        x: { format: "abbreviated months" }
      },
      SALES,
      1000
    )
    expect(drawing.scale("x").domain).toHaveLength(12)
    expect(textsOf(drawing, "x-axis tick label").slice(0, 3)).toEqual(["Jan", "Feb", "Mar"])
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it("widens the left margin for wide labels up, and thins labels across that would print over each other", () => {
    const { drawing } = draw({ marks: [{ type: "barY", x: "month", y: "amount", reduce: "sum" }] }, SALES, 320)
    // "200,000":  7 letters, more than Plot's own 40px
    expect(drawing.scale("x").range[0]).toBeGreaterThanOrEqual(52)
    expect(textsOf(drawing, "x-axis tick label").length).toBeLessThan(24)
  })

  it("makes a chart of bars lying down as tall as its bars need, and room for their values after them", () => {
    const { drawing } = draw(
      {
        x: { format: "money" },
        marks: [
          { type: "barX", y: "region", x: "amount", reduce: "sum" },
          { type: "text", y: "region", x: "amount", reduce: "sum", text: "amount", dx: 8, textAnchor: "start" }
        ]
      },
      ENDS
    )
    // two bands of 36px, and 60 for the axis and the top
    expect(drawing.getAttribute("height")).toBe("132")
    expect(textsOf(drawing, "text")).toEqual(["$200,000", "$100,000"])
    expect(drawing.scale("x").range[1]).toBeLessThan(640 - 20)
  })

  it("draws one series in the single colour, and names a labelled line in the colours' legend", () => {
    const { drawing } = draw({
      marks: [
        { type: "barY", x: "region", y: "amount", reduce: "sum", fill: "region" },
        { type: "ruleY", data: [{ y: 1000000 }], y: "y", strokeDasharray: "6 4", label: "Goal" }
      ]
    })
    expect(drawing.querySelector("[class*='-swatches']")!.textContent).toContain("Goal")
    const single = draw({ marks: [{ type: "barY", x: "region", y: "amount", reduce: "sum" }] }).drawing
    expect(single.querySelector('[aria-label="bar"]')!.getAttribute("fill")).toBe(ChartStandIns.single)
  })
})
