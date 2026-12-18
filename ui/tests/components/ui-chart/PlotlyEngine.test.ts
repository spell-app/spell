import { describe, expect, it } from "vite-plus/test"

import { ChartStandIns } from "spell/util/diagram/MermaidThemes"
import { PlotlyEngine } from "spell/ui/components/ui-chart/PlotlyEngine"
import { PlotlyFigure } from "spell/ui/components/ui-chart/PlotlyFigure"
import type { ChartRow } from "spell/ui/components/ui-chart"
import { SourceError } from "spell/ui/runtime/runtime.types"

/** A figure as Python's Plotly Express writes it:  its template's colours on each trace, and the template itself. */
const PYTHON_BARS = {
  data: [
    { type: "bar", name: "east", x: ["Jan", "Feb", "Mar"], y: [3, 7, 4], marker: { color: "#636efa" } },
    { type: "bar", name: "west", x: ["Jan", "Feb", "Mar"], y: [2, 5, 6], marker: { color: "#EF553B" } }
  ],
  layout: {
    title: { text: "Sales" },
    template: { layout: { colorway: ["#636efa", "#EF553B"], paper_bgcolor: "white", font: { color: "#2a3f5f" } } }
  }
}

/** `spec` drawn by Plotly, with `rows` (its own, when none). */
function draw(spec: Record<string, unknown>, rows: ChartRow[] = PlotlyFigure.rowsOf(spec), height?: number) {
  return PlotlyEngine.instance.draw({ spec, rows, width: 480, height, document, colors: ChartStandIns })
}

/** Every colour `drawing` is painted with:  its colour attributes', and its styles'. */
function coloursOf(drawing: Element): Set<string> {
  const colours = new Set<string>()
  for (const element of [drawing, ...drawing.querySelectorAll("*")]) {
    for (const name of ["fill", "stroke", "color", "stop-color"]) {
      const value = element.getAttribute(name)
      if (value) colours.add(value)
    }
    for (const match of (element.getAttribute("style") ?? "").matchAll(/(?:fill|stroke|color):\s*([^;]+)/g))
      colours.add(match[1]!.trim())
  }
  return colours
}

/** The stand-ins as Plotly writes them, `rgb(254, 0, 1)`, and what paints nothing. */
const ALLOWED = new Set([
  ...[
    ...ChartStandIns.series,
    ChartStandIns.ink,
    ChartStandIns.grid,
    ChartStandIns.background,
    ChartStandIns.single
  ].map(
    (hex) =>
      `rgb(${Number.parseInt(hex.slice(1, 3), 16)}, ${Number.parseInt(hex.slice(3, 5), 16)}, ${Number.parseInt(hex.slice(5, 7), 16)})`
  ),
  "none",
  "transparent",
  // text over a bar or a slice
  "rgb(255, 255, 255)",
  "currentColor"
])

describe("PlotlyEngine", () => {
  it("draws Python's figure as ONE svg, its bars marked with their rows, Plotly's hover layers left out", async () => {
    const { drawing, drawn, markRows } = await draw(PYTHON_BARS)
    expect(drawing.localName).toBe("svg")
    expect(drawing.getAttribute("viewBox")).toBe("0 0 480 400")
    const bars = [...drawing.querySelectorAll("[data-row]")]
    expect(bars.map((bar) => `${bar.getAttribute("data-mark")}:${bar.getAttribute("data-row")}`)).toEqual([
      "0:0",
      "0:1",
      "0:2",
      "1:0",
      "1:1",
      "1:2"
    ])
    expect(drawing.querySelector(".hoverlayer, .draglayer, .zoomlayer, .legendtoggle")).toBeNull()
    // each trace a mark, its rows each point's:  the element's tips say "west -- Feb:  5"
    expect(drawn?.marks).toEqual([
      { type: "barY", x: "x", y: "y", label: "east" },
      { type: "barY", x: "x", y: "y", label: "west" }
    ])
    expect(drawn?.title).toBe("Sales")
    expect(markRows?.[1]?.[1]).toEqual({ series: "west", x: "Feb", y: 5 })
    expect(drawing.textContent).toContain("Sales")
  })

  it("paints with the stand-in colours only:  its template's colours stand for the series'", async () => {
    const figures = [
      PYTHON_BARS,
      {
        data: [
          { type: "scatter", mode: "lines+markers", y: [3, 7, 4] },
          { type: "scatter", y: [1, 2, 3] }
        ]
      },
      { data: [{ type: "pie", labels: ["a", "b", "c"], values: [5, 2, 3], textinfo: "label+percent" }] },
      { data: [{ type: "bar", orientation: "h", y: ["a", "b"], x: [2, 4], text: ["2", "4"] }], layout: {} }
    ]
    for (const figure of figures) {
      const { drawing } = await draw(figure)
      const painted = [...coloursOf(drawing)].filter((colour) => !ALLOWED.has(colour))
      expect(painted, JSON.stringify(figure.data[0])).toEqual([])
    }
    const { drawing } = await draw(PYTHON_BARS)
    const fills = [...drawing.querySelectorAll('[data-mark="1"]')].map((bar) => (bar as SVGElement).style.fill)
    expect(new Set(fills)).toEqual(new Set(["rgb(254, 0, 2)"]))
  })

  it("keeps a colour the figure sets itself", async () => {
    const { drawing } = await draw({ data: [{ type: "bar", y: [1, 2], marker: { color: "#123456" } }] })
    expect((drawing.querySelector("[data-row]") as SVGElement).style.fill).toBe("rgb(18, 52, 86)")
  })

  it("gives a line alone dots no one sees, one a point, and marks a pie's slices in their own order", async () => {
    const line = await draw({ data: [{ type: "scatter", mode: "lines", x: [1, 2, 3], y: [3, 1, 2] }] })
    expect([...line.drawing.querySelectorAll("circle[data-row]")].map((dot) => dot.getAttribute("data-row"))).toEqual([
      "0",
      "1",
      "2"
    ])
    const pie = await draw({ data: [{ type: "pie", labels: ["a", "b", "c"], values: [1, 5, 2] }] })
    const slices = [...pie.drawing.querySelectorAll("[data-row]")].map((slice) => slice.getAttribute("data-row"))
    expect(slices.toSorted((a, b) => String(a).localeCompare(String(b)))).toEqual(["0", "1", "2"])
    expect(pie.drawn?.marks).toEqual([{ type: "pie", x: "label", y: "value" }])
  })

  it("puts rows from elsewhere into the traces by their series, a new series a trace of its own", async () => {
    const spec = { data: [{ type: "scatter", name: "a", mode: "markers", x: [], y: [] }] }
    const rows = [
      { series: "a", x: 1, y: 2 },
      { series: "b", x: 1, y: 3 },
      { series: "a", x: 2, y: 4 }
    ]
    const { drawing, markRows } = await draw(spec, rows)
    expect(markRows).toEqual([[rows[0], rows[2]], [rows[1]]])
    expect(drawing.querySelectorAll('[data-mark="0"]')).toHaveLength(2)
    expect(drawing.querySelectorAll('[data-mark="1"]')).toHaveLength(1)
  })

  it("adds rows that keep coming in place, with Plotly's own call", async () => {
    const spec = { data: [{ type: "scatter", name: "a", mode: "markers" }] }
    const first = [{ series: "a", x: 1, y: 2 }]
    const request = { spec, width: 480, document, colors: ChartStandIns }
    const before = await PlotlyEngine.instance.draw({ ...request, rows: first })
    const added = [{ series: "a", x: 2, y: 3 }]
    const after = await PlotlyEngine.instance.add(before, { ...request, rows: [...first, ...added] }, added)
    expect(after?.drawing.querySelectorAll("[data-row]")).toHaveLength(2)
    expect(after?.markRows?.[0]).toHaveLength(2)
    // a new series, or a drawing it no longer holds:  drawn again
    const fresh = [{ series: "b", x: 1, y: 1 }]
    expect(await PlotlyEngine.instance.add(after!, { ...request, rows: [...first, ...added, ...fresh] }, fresh)).toBe(
      undefined
    )
    expect(await PlotlyEngine.instance.add(before, { ...request, rows: [...first, ...added] }, added)).toBe(undefined)
  })

  it("throws a SourceError saying why for a figure it can't draw", async () => {
    await expect(draw({ data: "nope" })).rejects.toThrow(SourceError)
    await expect(draw({ data: [{ type: "heatmap", z: [[1]] }] })).rejects.toThrow(/heatmap.*isn't one of them/)
    await expect(draw({ data: [], layout: [] })).rejects.toThrow(/"layout" is an object/)
  })

  it("reads Plotly.py's packed numbers as numbers", () => {
    const packed = {
      dtype: "f8",
      bdata: btoa(String.fromCharCode(...new Uint8Array(new Float64Array([1.5, 2]).buffer)))
    }
    expect(PlotlyFigure.rowsOf({ data: [{ type: "bar", x: ["a", "b"], y: packed }] })).toEqual([
      { series: "trace 0", x: "a", y: 1.5 },
      { series: "trace 0", x: "b", y: 2 }
    ])
  })
})
