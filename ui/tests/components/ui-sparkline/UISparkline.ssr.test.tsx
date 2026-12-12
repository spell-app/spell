/// <reference types="node" />

import { beforeAll, describe, expect, it } from "vite-plus/test"

import { StaticRender } from "spell/ui/static"
import { UISparkline } from "spell/ui/components/ui-sparkline/UISparkline"
import { SparkDrawing, type SparkSettings } from "spell/ui/components/ui-sparkline/SparkDrawing"

/** `<ui-sparkline>` drawn on a server, with no browser:  the static render (`spell/ui/static`), and its shape. */
describe("<ui-sparkline> on a server", () => {
  beforeAll(() => {
    StaticRender.define(UISparkline)
  })

  it("draws its line, its last mark and its number, and says its facts, with no script", () => {
    const html = StaticRender.fragment(
      `<p>Visits <ui-sparkline label="Visits" values="12 18 15 22 30 26 41 38 35 44 52 49"></ui-sparkline></p>`
    )
    expect(html).toContain(`aria-label="Visits:  12 values, first 12, last 49.  Highest 52, lowest 12."`)
    expect(html).toMatch(/<svg[^>]*viewBox="0 0 96 16"/)
    expect(html).toMatch(/<path[^>]*class="line"[^>]*d="M3.3,12.8L/)
    expect(html).toMatch(/<circle[^>]*class="mark last"/)
    expect(html).toContain(">49</span>")
    // no boxes to point at:  nothing points on a server
    expect(html).not.toContain(`class="hit"`)
  })

  it("is small:  a 12-point drawing is a few hundred characters of SVG", () => {
    const html = StaticRender.fragment(`<ui-sparkline values="12 18 15 22 30 26 41 38 35 44 52 49"></ui-sparkline>`)
    const svg = /<svg[\s\S]*<\/svg>/.exec(html)![0]
    expect(svg.length).toBeLessThan(500)
  })
})

describe("SparkDrawing.shapeOf()", () => {
  const settings: SparkSettings = { kind: "line", range: [0, 10], marks: [], width: 3, height: 1 }

  it("puts a line's points edge to edge, bottom to top in its range", () => {
    const shape = SparkDrawing.shapeOf([0, 5, 10], { ...settings, range: [0, 10] })
    expect(shape.line).toBe("M3.3,12.8L24,8L44.8,3.3")
    expect(shape.hits.map((hit) => [hit.x, hit.width])).toEqual([
      [0, 13.625],
      [13.625, 20.75],
      [34.375, 13.625]
    ])
  })

  it("breaks the line at a gap, a lone point a dot", () => {
    expect(SparkDrawing.shapeOf([1, undefined, 3, 4], settings).line).toBe("M3.3,11.8h0M30.9,9.9L44.8,9")
  })

  it("marks every tie, and keeps each point's marks together", () => {
    const shape = SparkDrawing.shapeOf([9, 1, 9], { ...settings, marks: ["last", "highest"] })
    expect(shape.marks.map((mark) => [mark.at, mark.kinds])).toEqual([
      [0, ["highest"]],
      [2, ["last", "highest"]]
    ])
  })

  it("draws bars from zero on the baseline, a negative one down, and win and loss apart, all one height", () => {
    const bars = SparkDrawing.shapeOf([2, -2], { ...settings, kind: "bars", range: [-2, 2] })
    expect(bars.bars!.map((bar) => [bar.y, bar.height, bar.isNegative])).toEqual([
      [2, 5.4, false],
      [7.4, 5.4, true]
    ])
    expect(bars.zero).toBe(7.4)
    const results = SparkDrawing.shapeOf([5, -1, 0], { ...settings, kind: "win-loss" })
    expect(results.bars!.map((bar) => [bar.y, bar.height])).toEqual([
      [2, 5.3],
      [8.8, 5.3],
      [6.3, 1]
    ])
    expect(results.zero).toBeUndefined()
  })

  it("shades the normal range, cut to the box", () => {
    expect(SparkDrawing.shapeOf([0, 10], { ...settings, normalRange: [5, 20] }).band).toEqual({ y: 0, height: 8 })
  })
})
