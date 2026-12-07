import { describe, expect, test } from "vite-plus/test"

import { GraphLayout, type GraphData } from "spell/ui/components/ui-graph"
import {
  LayeredRandom,
  layoutLayered,
  type LayeredInput,
  type LayeredResult
} from "spell/ui/components/ui-graph/GraphLayered"

////////////////
// ## Fixtures
////////////////

/**
 * A box 100 by 40 with an `in` port on its left and an `out` port on its right (or only the one, for an end:  a port
 * with no lines goes on the left, as ELK sides it).
 */
const box = (id: string, only?: "in" | "out"): LayeredInput["nodes"][number] => ({
  id,
  width: 100,
  height: 40,
  ports: [
    { id: "in", side: "west" as const },
    { id: "out", side: "east" as const }
  ].filter((port) => !only || port.id === only)
})

const line = (id: string, from: string, to: string): LayeredInput["edges"][number] => ({
  id,
  from: { node: from, port: "out" },
  to: { node: to, port: "in" }
})

/** Three in a chain, and a shortcut from the first to the last:  the shortcut crosses the middle layer. */
const CHAIN: LayeredInput = {
  nodes: [box("a", "out"), box("b"), box("c", "in")],
  externals: [],
  edges: [line("ab", "a", "b"), line("bc", "b", "c"), line("ac", "a", "c")]
}

/** One box fanning out to two, which join again. */
const DIAMOND: LayeredInput = {
  nodes: [box("a", "out"), box("b"), box("c"), box("d", "in")],
  externals: [],
  edges: [line("ab", "a", "b"), line("ac", "a", "c"), line("bd", "b", "d"), line("cd", "c", "d")]
}

const cubicsOf = (points: { x: number; y: number }[]) => (points.length - 1) / 3

const nodeAt = (result: LayeredResult, id: string) => result.nodes.get(id)!

////////////////
// ## The engine
////////////////

describe("GraphLayered", () => {
  test("its random numbers are java.util.Random's, so a seed makes ELK's choices", () => {
    expect(new LayeredRandom(42).next(32)).toBe(-1170105035)
    expect(new LayeredRandom(0).next(32)).toBe(-1155484576)
    expect(new LayeredRandom(0).nextDouble()).toBe(0.730967787376657)
    const random = new LayeredRandom(42)
    expect([0, 0, 0, 0, 0].map(() => random.nextInt(10))).toEqual([0, 3, 8, 4, 0])
  })

  test("layers a chain left to right, a dummy for each layer a long line crosses", () => {
    const phases: [string, string[][]][] = []
    const result = layoutLayered({ ...CHAIN, trace: (phase, layers) => phases.push([phase, layers]) })

    expect(result.layers).toEqual([["a"], ["b"], ["c"]])
    const split = phases.find(([phase]) => phase === "LongEdgeSplitter")![1]
    expect(split[1]).toContain("long_edge:ac")
    expect(nodeAt(result, "a").x).toBeLessThan(nodeAt(result, "b").x)
    expect(nodeAt(result, "b").x).toBeLessThan(nodeAt(result, "c").x)
  })

  test("runs ELK's phases in ELK's order", () => {
    const phases: string[] = []
    layoutLayered({ ...DIAMOND, trace: (phase) => phases.push(phase) })
    expect(phases).toEqual([
      "layers",
      "LongEdgeSplitter",
      "InvertedPortProcessor",
      "SortByInputModelProcessor",
      "LayerSweepCrossingMinimizer",
      "GreedySwitch",
      "BKNodePlacer",
      "SplineEdgeRouter"
    ])
  })

  test("places a fan and its join level with each other (Brandes-Köpf, balanced)", () => {
    const result = layoutLayered({ ...DIAMOND, spacing: { nodeNode: 28 } })
    const [a, b, c, d] = ["a", "b", "c", "d"].map((id) => nodeAt(result, id))

    expect(result.layers).toEqual([["a"], ["b", "c"], ["d"]])
    expect(b.y).toBeLessThan(c.y)
    expect(c.y - (b.y + 40)).toBeCloseTo(28)
    expect(a.y).toBeCloseTo(d.y)
  })

  test("`wrap`:  folds a layer far taller than the drawing is wide into a grid of columns, in model order", () => {
    // a feed fanning out to 24 alike boxes that all join again:  one column of 24 without `wrap`
    const parts = Array.from({ length: 24 }, (_, i) => box(`p${i}`))
    const input: LayeredInput = {
      nodes: [box("feed", "out"), ...parts, box("join", "in")],
      externals: [],
      edges: parts.flatMap((part) => [line(`f${part.id}`, "feed", part.id), line(`${part.id}j`, part.id, "join")])
    }
    const tall = layoutLayered(input)
    expect(tall.layers.length).toBe(3)
    expect(tall.height).toBeGreaterThan(tall.width * 2)

    const folded = layoutLayered({ ...input, wrap: true })
    expect(folded.layers.length).toBeGreaterThan(3)
    expect(folded.height).toBeLessThan(folded.width)
    // a grid:  each row's boxes level across the columns, read down each column in model order
    const xs = [...new Set(parts.map((part) => nodeAt(folded, part.id).x))].sort((a, b) => a - b)
    const columns = xs.map((x) => parts.filter((part) => nodeAt(folded, part.id).x === x).map((part) => part.id))
    expect(columns[0].slice(0, 3)).toEqual(["p0", "p1", "p2"])
    for (const column of columns.slice(1))
      column.forEach((id, row) => expect(nodeAt(folded, id).y).toBeCloseTo(nodeAt(folded, columns[0][row]).y))
    // every line still runs from its start port to its end port
    for (const part of parts) {
      const points = folded.edges.get(`${part.id}j`)!
      expect(points[0].x).toBeCloseTo(nodeAt(folded, part.id).ports.get("out")!.x)
      expect(points.at(-1)!.x).toBeCloseTo(nodeAt(folded, "join").ports.get("in")!.x)
    }
  })

  test("keeps the order the boxes and lines came in, where crossings don't decide it", () => {
    const flipped = layoutLayered({ ...DIAMOND, nodes: [box("a", "out"), box("c"), box("b"), box("d", "in")] })
    expect(flipped.layers[1]).toEqual(["c", "b"])
  })

  test("draws each line as cubic curves from its start port to its end port", () => {
    const result = layoutLayered(CHAIN)
    for (const [id, points] of result.edges) {
      expect(Number.isInteger(cubicsOf(points)), id).toBe(true)
      const [from, to] = id === "ab" ? ["a", "b"] : id === "bc" ? ["b", "c"] : ["a", "c"]
      const start = nodeAt(result, from).ports.get("out")!
      const end = nodeAt(result, to).ports.get("in")!
      expect(points[0]).toEqual({ x: start.x, y: start.y })
      expect(points.at(-1)).toEqual({ x: end.x, y: end.y })
      // a port is a unit square outside its box:  its lines meet its outer side
      expect(start.x).toBe(nodeAt(result, from).x + 101)
      expect(end.x).toBe(nodeAt(result, to).x - 1)
    }
  })

  test("a line between two boxes level with each other runs straight", () => {
    const result = layoutLayered({
      nodes: [box("a", "out"), box("b", "in")],
      externals: [],
      edges: [line("ab", "a", "b")]
    })
    const points = result.edges.get("ab")!
    for (const point of points) expect(point.y).toBeCloseTo(points[0].y)
  })

  test("widens a gap between layers for the lines that turn in it", () => {
    const spacing = { nodeNodeBetweenLayers: 20, edgeNodeBetweenLayers: 30 }
    const pair = layoutLayered({
      nodes: [box("a", "out"), box("b", "in")],
      externals: [],
      edges: [line("ab", "a", "b")],
      spacing
    })
    const fan = layoutLayered({ ...DIAMOND, spacing })
    const gap = (result: LayeredResult, left: string, right: string) =>
      nodeAt(result, right).x - (nodeAt(result, left).x + 100)
    // a straight line:  the spacing, and the unit ports either side
    expect(gap(pair, "a", "b")).toBeCloseTo(22)
    // a fan turning in the gap:  room to turn, clear of the boxes either side
    expect(gap(fan, "a", "b")).toBeCloseTo(62)
  })

  test("turns one line of a cycle round to run left to right, each line still drawn from its own start", () => {
    const result = layoutLayered({
      nodes: [box("a"), box("b")],
      externals: [],
      edges: [line("ab", "a", "b"), line("ba", "b", "a")]
    })
    expect(result.layers.flat().sort()).toEqual(["a", "b"])
    expect(result.layers).toHaveLength(2)
    for (const [id, from, to] of [
      ["ab", "a", "b"],
      ["ba", "b", "a"]
    ]) {
      const points = result.edges.get(id)!
      const start = nodeAt(result, from).ports.get("out")!
      const end = nodeAt(result, to).ports.get("in")!
      expect(points[0]).toEqual({ x: start.x, y: start.y })
      expect(points.at(-1)).toEqual({ x: end.x, y: end.y })
    }
  })

  test("puts the graph's own ports on its sides, the lines from them reaching the border", () => {
    const result = layoutLayered({
      nodes: [box("a")],
      externals: [
        { id: "feed", side: "west" },
        { id: "drain", side: "east" }
      ],
      edges: [
        { id: "in", from: { port: "feed" }, to: { node: "a", port: "in" } },
        { id: "out", from: { node: "a", port: "out" }, to: { port: "drain" } }
      ],
      padding: { top: 40, left: 14, bottom: 14, right: 14 }
    })
    const feed = result.externals.get("feed")!
    const drain = result.externals.get("drain")!
    expect(feed.x).toBe(0)
    expect(drain.x).toBe(result.width)
    expect(result.edges.get("in")![0].x).toBe(0)
    expect(result.edges.get("out")!.at(-1)!.x).toBe(result.width)
    expect(nodeAt(result, "a").y).toBeGreaterThanOrEqual(40)
  })

  test("packs parts that don't touch side by side, never overlapping", () => {
    const result = layoutLayered({
      nodes: [box("a"), box("b"), box("c"), box("d")],
      externals: [],
      edges: [line("ab", "a", "b"), line("cd", "c", "d")]
    })
    const [a, c] = [nodeAt(result, "a"), nodeAt(result, "c")]
    const overlap = a.x < c.x + 100 && c.x < a.x + 100 && a.y < c.y + 40 && c.y < a.y + 40
    expect(overlap).toBe(false)
  })

  test("comes out the same every time for one seed", () => {
    const once = layoutLayered(DIAMOND)
    const again = layoutLayered(DIAMOND)
    expect([...again.edges]).toEqual([...once.edges])
    expect([...again.nodes].map(([id, node]) => [id, node.x, node.y])).toEqual(
      [...once.nodes].map(([id, node]) => [id, node.x, node.y])
    )
  })
})

////////////////
// ## As `GraphLayout`'s engine
////////////////

/** A pipeline whose middle node holds a graph of its own, wired to its ports. */
const NESTED: GraphData = {
  nodes: [
    { id: "source", ports: [{ id: "out", kind: "out" }] },
    {
      id: "filter",
      ports: [
        { id: "in", kind: "in" },
        { id: "out", kind: "out" }
      ],
      children: {
        nodes: [
          {
            id: "trim",
            ports: [
              { id: "a", kind: "in" },
              { id: "b", kind: "out" }
            ]
          },
          {
            id: "dedupe",
            ports: [
              { id: "a", kind: "in" },
              { id: "b", kind: "out" }
            ]
          }
        ],
        edges: [
          { from: { port: "in" }, to: { node: "trim", port: "a" } },
          { from: { node: "trim", port: "b" }, to: { node: "dedupe", port: "a" } },
          { from: { node: "dedupe", port: "b" }, to: { port: "out" } }
        ]
      }
    },
    { id: "sink", ports: [{ id: "in", kind: "in" }] }
  ],
  edges: [
    { from: { node: "source", port: "out" }, to: { node: "filter", port: "in" } },
    { from: { node: "filter", port: "out" }, to: { node: "sink", port: "in" } }
  ]
}

describe("GraphLayout, engine `layered`", () => {
  test("lays a level out with the engine and draws its lines as Bézier curves", () => {
    const layout = GraphLayout.of(NESTED, { engine: "layered" })
    const [source, filter, sink] = ["source", "filter", "sink"].map((path) =>
      layout.nodes.find((node) => node.path === path)!
    )
    expect(source.x).toBeLessThan(filter.x)
    expect(filter.x).toBeLessThan(sink.x)
    for (const edge of layout.edges) {
      expect(edge.curve).toBe("bezier")
      expect(GraphLayout.pathFor(edge)).toMatch(/^M[^LQ]*C/)
    }
  })

  test("an open box holds its child graph clear of its border, its ports where its lines meet", () => {
    const children = NESTED.nodes[1].children as GraphData
    const layout = GraphLayout.of(NESTED, {
      engine: "layered",
      openChildren: new Map([["filter", children]])
    })
    const filter = layout.nodes.find((node) => node.path === "filter")!
    for (const path of ["filter/trim", "filter/dedupe"]) {
      const child = layout.nodes.find((node) => node.path === path)!
      expect(child.x).toBeGreaterThan(filter.x)
      expect(child.y).toBeGreaterThan(filter.y)
      expect(child.x + child.width).toBeLessThan(filter.x + filter.width)
      expect(child.y + child.height).toBeLessThan(filter.y + filter.height)
    }
    // the line into the box meets the line inside it at the box's port (the unit port's outer side, and its border)
    const outside = layout.edges.find((edge) => edge.toPath === "filter:in")!
    const inside = layout.edges.find((edge) => edge.fromPath === "filter:in")!
    expect(inside.points[0].x).toBeCloseTo(filter.x)
    expect(outside.points.at(-1)!.x).toBeCloseTo(filter.x - 1)
    expect(inside.points[0].y).toBeCloseTo(outside.points.at(-1)!.y)
  })
})
