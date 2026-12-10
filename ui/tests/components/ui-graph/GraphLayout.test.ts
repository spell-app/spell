import { describe, expect, test } from "vite-plus/test"

import {
  GRAPH_METRICS,
  GraphLayout,
  type GraphData,
  type GraphLayoutResult,
  type GraphPlacedEdge,
  type GraphPlacedNode,
  type GraphPoint
} from "spell/ui/components/ui-graph"

////////////////
// ## Fixtures
////////////////

/** A chain of three, and a shortcut from the first to the last:  the shortcut spans two layers. */
const CHAIN: GraphData = {
  nodes: [{ id: "a" }, { id: "b" }, { id: "c" }],
  edges: [
    { id: "ab", from: { node: "a" }, to: { node: "b" } },
    { id: "bc", from: { node: "b" }, to: { node: "c" } },
    { id: "ac", from: { node: "a" }, to: { node: "c" } }
  ]
}

/** A made-up pipeline whose middle node holds a graph of its own, wired to its ports. */
const NESTED: GraphData = {
  nodes: [
    { id: "source", label: "Source", ports: [{ id: "out", kind: "out" }] },
    {
      id: "filter",
      label: "Filter",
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
    { id: "sink", label: "Sink", ports: [{ id: "in", kind: "in" }] }
  ],
  edges: [
    { from: { node: "source", port: "out" }, to: { node: "filter", port: "in" } },
    { from: { node: "filter", port: "out" }, to: { node: "sink", port: "in" } }
  ]
}

/** A made-up build:  two named groups, a group the graph doesn't list, and a node with no group. */
const STAGES: GraphData = {
  groups: [
    { id: "source", label: "Sources" },
    { id: "build", label: "Build" }
  ],
  nodes: [
    { id: "repo", group: "source" },
    { id: "test", group: "build" },
    { id: "compile", group: "build" },
    { id: "bundle", group: "build" },
    { id: "lint", group: "extra" },
    { id: "notes" }
  ],
  edges: [
    { from: { node: "repo" }, to: { node: "compile" } },
    { from: { node: "compile" }, to: { node: "bundle" } },
    { from: { node: "bundle" }, to: { node: "test" } },
    { from: { node: "repo" }, to: { node: "lint" } }
  ]
}

/** The placed node at `path`. */
function nodeAt(layout: GraphLayoutResult, path: string): GraphPlacedNode {
  const placed = layout.nodes.find((each) => each.path === path)
  if (!placed) throw new Error(`no node at ${path}`)
  return placed
}

/** The placed nodes' paths, by layer:  nodes sharing an `x` are one layer. */
function layersOf(layout: GraphLayoutResult): string[][] {
  const byX = new Map<number, string[]>()
  for (const placed of layout.nodes) byX.set(placed.x, [...(byX.get(placed.x) ?? []), placed.path])
  return [...byX.entries()].sort(([a], [b]) => a - b).map(([, paths]) => paths.sort())
}

/** An edge's runs, each `[from, to]`. */
function runsOf(points: readonly GraphPoint[]): [GraphPoint, GraphPoint][] {
  return points.slice(1).map((point, index) => [points[index], point])
}

/** Whether the level or upright run `from` => `to` goes inside `box`, its border not counted. */
function crossesBox(from: GraphPoint, to: GraphPoint, box: GraphPlacedNode): boolean {
  const [left, right] = [Math.min(from.x, to.x), Math.max(from.x, to.x)]
  const [top, bottom] = [Math.min(from.y, to.y), Math.max(from.y, to.y)]
  return right > box.x && left < box.x + box.width && bottom > box.y && top < box.y + box.height
}

////////////////
// ## Tests
////////////////

describe("GraphLayout.of()", () => {
  test("puts each node one layer right of what points at it", () => {
    const layout = GraphLayout.of(CHAIN)
    expect(layersOf(layout)).toEqual([["a"], ["b"], ["c"]])
    const [a, b, c] = ["a", "b", "c"].map((path) => nodeAt(layout, path))
    expect(a.x).toBeLessThan(b.x)
    expect(b.x).toBeLessThan(c.x)
  })

  test("breaks a cycle, so every node still gets a layer and every edge is drawn", () => {
    const layout = GraphLayout.of({
      nodes: [{ id: "a" }, { id: "b" }, { id: "c" }],
      edges: [
        { from: { node: "a" }, to: { node: "b" } },
        { from: { node: "b" }, to: { node: "c" } },
        { from: { node: "c" }, to: { node: "a" } }
      ]
    })
    expect(layout.nodes).toHaveLength(3)
    expect(layersOf(layout).flat().sort()).toEqual(["a", "b", "c"])
    expect(layersOf(layout).length).toBeGreaterThan(1)
    expect(layout.edges).toHaveLength(3)
    // The edge turned round still starts at its own `from`:  its points run c => a.
    const back = layout.edges.find((edge) => edge.fromPath === "c")!
    expect(back.toPath).toBe("a")
    expect(back.points[0].x).toBeGreaterThan(back.points.at(-1)!.x)
  })

  test("routes every edge square, a long one round the box it passes", () => {
    const layout = GraphLayout.of(CHAIN)
    const b = nodeAt(layout, "b")
    for (const edge of layout.edges) {
      expect(edge.routed).toBe(true)
      // Square:  every run is level or upright.
      for (const [from, to] of runsOf(edge.points)) expect(from.x === to.x || from.y === to.y).toBe(true)
    }
    // The shortcut a => c passes b's layer, under or over b, never through it.
    const long = layout.edges.find((edge) => edge.id === "ac")!
    for (const [from, to] of runsOf(long.points)) expect(crossesBox(from, to, b)).toBe(false)
    // Its label sits on its longest run, the one past b.
    expect(long.labelAt!.x).toBeGreaterThan(b.x)
    expect(long.labelAt!.x).toBeLessThan(b.x + b.width)
  })

  test("names edges by their graph's path and id, `#<index>` without one", () => {
    const layout = GraphLayout.of({
      nodes: [{ id: "a" }, { id: "b" }],
      edges: [{ from: { node: "a" }, to: { node: "b" } }]
    })
    expect(layout.edges[0].id).toBe("#0")
    expect(layout.edges[0].path).toBe("##0")
  })

  test("lays a node open in place out round its child graph, its children inside it", () => {
    const children = NESTED.nodes[1].children as GraphData
    const closed = GraphLayout.of(NESTED)
    const open = GraphLayout.of(NESTED, { openChildren: new Map([["filter", children]]) })

    expect(closed.nodes.map((placed) => placed.path)).toEqual(["source", "filter", "sink"])
    const filter = nodeAt(open, "filter")
    expect(filter.isOpen).toBe(true)
    expect(filter.width).toBeGreaterThan(nodeAt(closed, "filter").width)

    for (const path of ["filter/trim", "filter/dedupe"]) {
      const child = nodeAt(open, path)
      expect(child.depth).toBe(1)
      expect(child.x).toBeGreaterThan(filter.x)
      expect(child.y).toBeGreaterThan(filter.y)
      expect(child.x + child.width).toBeLessThan(filter.x + filter.width)
      expect(child.y + child.height).toBeLessThan(filter.y + filter.height)
    }
    // An end with no `node` is the container's own port.
    const fromPort = open.edges.find((edge) => edge.toPath === "filter/trim:a")!
    expect(fromPort.fromPath).toBe("filter:in")
  })

  test("draws the enclosing node's ports as pins on the graph's sides", () => {
    const filter = NESTED.nodes[1]
    const layout = GraphLayout.of(filter.children as GraphData, { prefix: "filter", boundary: filter.ports })
    expect(layout.pins.map((pin) => [pin.path, pin.side])).toEqual([
      ["filter:in", "left"],
      ["filter:out", "right"]
    ])
    const [left, right] = layout.pins
    expect(left.x).toBeLessThan(right.x)
    expect(layout.nodes.map((placed) => placed.path)).toEqual(["filter/trim", "filter/dedupe"])
  })

  test("sizes boxes with the text widths it's given", () => {
    const graph: GraphData = { nodes: [{ id: "a", label: "A long label for a box" }] }
    const narrow = GraphLayout.of(graph, { textWidth: (text, size) => text.length * size * 0.3 })
    const wide = GraphLayout.of(graph, { textWidth: (text, size) => text.length * size * 0.9 })
    expect(wide.nodes[0].width).toBeGreaterThan(narrow.nodes[0].width)
  })
})

describe("GraphLayout.of():  `portTop`, a closed box's header row", () => {
  /** A box with three ports down each side, wired to a box either side. */
  const SIDES: GraphData = {
    nodes: [
      { id: "a", ports: [{ id: "o", kind: "out" }] },
      {
        id: "m",
        ports: [
          ...["i1", "i2", "i3"].map((id) => ({ id, label: id, kind: "in" })),
          ...["o1", "o2", "o3"].map((id) => ({ id, label: id, kind: "out" }))
        ]
      },
      { id: "z", ports: [{ id: "i", kind: "in" }] }
    ],
    edges: [
      ...["i1", "i2", "i3"].map((port) => ({ from: { node: "a", port: "o" }, to: { node: "m", port } })),
      ...["o1", "o2", "o3"].map((port) => ({ from: { node: "m", port }, to: { node: "z", port: "i" } }))
    ]
  }
  const metrics = { ...GRAPH_METRICS, portTop: 40 }

  for (const engine of [undefined, "layered"] as const)
    test(`keeps the ports below it, the box that much taller (${engine ?? "own steps"})`, () => {
      const plain = GraphLayout.of(SIDES, { engine }).nodes.find((placed) => placed.path === "m")!
      const topped = GraphLayout.of(SIDES, { engine, metrics }).nodes.find((placed) => placed.path === "m")!
      expect(topped.height).toBe(plain.height + 40)
      for (const port of topped.ports) expect(port.y - topped.y).toBeGreaterThan(40)
      // a box with no ports down its sides is as tall as before
      const a = GraphLayout.of({ nodes: [{ id: "a" }] }, { engine, metrics }).nodes[0]
      expect(a.height).toBe(GRAPH_METRICS.nodeHeight)
    })

  for (const engine of [undefined, "layered"] as const)
    test(`takes no room above side ports with no names:  the box as tall as with none (${engine ?? "own steps"})`, () => {
      const unnamed: GraphData = {
        ...SIDES,
        nodes: SIDES.nodes.map((node) => ({ ...node, ports: node.ports?.map(({ label: _, ...port }) => port) }))
      }
      const plain = GraphLayout.of(unnamed, { engine }).nodes.find((placed) => placed.path === "m")!
      const topped = GraphLayout.of(unnamed, { engine, metrics }).nodes.find((placed) => placed.path === "m")!
      expect(topped.height).toBe(plain.height)
      expect(topped.ports.map((port) => port.y)).toEqual(plain.ports.map((port) => port.y))
    })
})

describe("GraphLayout.of(), `layered`:  ports keep the side they're given", () => {
  test("an in port stays on the left and an out port on the right, whichever way their lines go;  others go with their lines", () => {
    const graph: GraphData = {
      nodes: [
        { id: "a", ports: [{ id: "in", side: "left" }, { id: "free" }] },
        { id: "b", ports: [{ id: "out", kind: "out" }, { id: "x" }] }
      ],
      // lines the "wrong" way round:  out of a's in port, into b's out port
      edges: [
        { from: { node: "a", port: "in" }, to: { node: "b", port: "out" } },
        { from: { node: "a", port: "free" }, to: { node: "b", port: "x" } }
      ]
    }
    const layout = GraphLayout.of(graph, { engine: "layered" })
    const side = (node: string, port: string) => nodeAt(layout, node).ports.find((each) => each.port.id === port)!.side
    expect(side("a", "in")).toBe("left")
    expect(side("b", "out")).toBe("right")
    expect(side("a", "free")).toBe("right")
    expect(side("b", "x")).toBe("left")
  })
})

describe("GraphLayout.of() in group boxes", () => {
  /** Whether `inner` lies inside `outer`. */
  const inside = (inner: { x: number; y: number; width: number; height: number }, outer: typeof inner) =>
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height

  for (const engine of [undefined, "layered"] as const) {
    test(`a box per group, in the graph's order, then groups it doesn't list;  each node in its box (${engine ?? "own steps"})`, () => {
      const layout = GraphLayout.of(STAGES, { engine })
      expect(layout.groups.map((group) => [group.id, group.label])).toEqual([
        ["source", "Sources"],
        ["build", "Build"],
        ["extra", "extra"]
      ])
      const [source, build, extra] = layout.groups
      for (const [path, group] of [
        ["repo", source],
        ["compile", build],
        ["bundle", build],
        ["test", build],
        ["lint", extra]
      ] as const)
        expect(inside(nodeAt(layout, path), group)).toBe(true)
      // the node in no group in none;  nodes keep their own paths and depth
      expect(layout.groups.some((group) => inside(nodeAt(layout, "notes"), group))).toBe(false)
      expect(layout.nodes.map((placed) => placed.path).sort()).toEqual([
        "bundle",
        "compile",
        "lint",
        "notes",
        "repo",
        "test"
      ])
      expect(layout.nodes.every((placed) => placed.depth === 0)).toBe(true)
      // the boxes one width, so they line up
      expect(new Set(layout.groups.map((group) => Math.round(group.width))).size).toBe(1)
    })

    test(`an edge between groups is cut at each box's border, its pieces one edge (${engine ?? "own steps"})`, () => {
      const layout = GraphLayout.of(STAGES, { engine })
      const pieces = layout.edges.filter((edge) => edge.edge === STAGES.edges![0])
      // repo (source) to compile (build):  out of repo's box, between the boxes, into compile's
      expect(pieces.map((edge) => edge.piece)).toEqual(expect.arrayContaining(["start", "end", undefined]))
      expect(new Set(pieces.map((edge) => edge.path)).size).toBe(1)
      const [source, build] = layout.groups
      const start = pieces.find((edge) => edge.piece === "start")!
      const end = pieces.find((edge) => edge.piece === "end")!
      expect(start.points.at(-1)!.x).toBeCloseTo(source.x + source.width, 0)
      expect(end.points[0].x).toBeCloseTo(build.x, 0)
      // an edge inside one group:  one piece
      expect(layout.edges.filter((edge) => edge.edge === STAGES.edges![1]).map((edge) => edge.piece)).toEqual([
        undefined
      ])
    })

    test(`an edge cut at boxes' borders draws its arrowhead once, on the piece at that end (${engine ?? "own steps"})`, () => {
      for (const arrow of ["end", "start"] as const) {
        const edges = STAGES.edges!.map((edge, index) => (index === 0 ? { ...edge, arrow } : edge))
        const layout = GraphLayout.of({ ...STAGES, edges }, { engine })
        const pieces = layout.edges.filter((edge) => edge.edge === edges[0])
        expect(pieces.filter((edge) => edge.arrow).map((edge) => [edge.piece, edge.arrow])).toEqual([[arrow, arrow]])
        // no other edge has one
        expect(layout.edges.filter((edge) => edge.edge !== edges[0] && edge.arrow)).toEqual([])
      }
    })
  }

  test('`arrange: "layers"` ignores groups;  with no node in a group, no boxes', () => {
    expect(GraphLayout.of(STAGES, { arrange: "layers" }).groups).toEqual([])
    expect(GraphLayout.of(CHAIN).groups).toEqual([])
    expect(GraphLayout.of(CHAIN, { arrange: "groups" }).groups).toEqual([])
  })
})

/** Two rows that snake:  the second runs right to left (its ports' sides turned round, its edge turned round too). */
const SNAKE: GraphData = {
  rows: ["one", "two"],
  nodes: [
    { id: "a", row: "one", ports: [{ id: "out", side: "right" }] },
    {
      id: "b",
      row: "one",
      ports: [
        { id: "in", side: "left" },
        { id: "out", side: "right" }
      ]
    },
    {
      id: "c",
      row: "two",
      ports: [
        { id: "in", side: "right" },
        { id: "out", side: "left" }
      ]
    },
    { id: "d", row: "two", ports: [{ id: "in", side: "right" }] }
  ],
  edges: [
    { id: "ab", from: { node: "a", port: "out" }, to: { node: "b", port: "in" } },
    { id: "bc", from: { node: "b", port: "out" }, to: { node: "c", port: "in" } },
    // drawn from d to c, so the layered layout puts d left of c
    { id: "dc", from: { node: "d", port: "in" }, to: { node: "c", port: "out" } }
  ]
}

describe("GraphLayout.of():  rows", () => {
  for (const engine of [undefined, "layered"] as const) {
    test(`each row laid out on its own, top to bottom, \`rowGap\` apart (${engine ?? "own"})`, () => {
      const layout = GraphLayout.of(SNAKE, { engine })
      const at = (id: string) => layout.nodes.find((node) => node.node.id === id)!
      const [a, b, c, d] = ["a", "b", "c", "d"].map(at)
      expect(a.x).toBeLessThan(b.x)
      expect(d.x).toBeLessThan(c.x)
      const rowOne = Math.max(a.y + a.height, b.y + b.height)
      expect(Math.min(c.y, d.y)).toBeGreaterThanOrEqual(rowOne + GRAPH_METRICS.rowGap - 0.5)
      // every node at the level's depth:  a row draws nothing
      expect(layout.nodes.map((node) => node.depth)).toEqual([0, 0, 0, 0])
      expect(layout.nodes.map((node) => node.path).sort()).toEqual(["a", "b", "c", "d"])
    })
  }

  test("an edge between rows runs out past them on its ports' side, down, and in", () => {
    const layout = GraphLayout.of(SNAKE, { engine: "layered" })
    const bc = layout.edges.find((edge) => edge.id === "bc")!
    const [b, c] = ["b", "c"].map((id) => layout.nodes.find((node) => node.node.id === id)!)
    expect(bc.routed).toBe(true)
    expect(bc.points[0].x).toBeCloseTo(b.x + b.width, 0)
    expect(bc.points.at(-1)!.x).toBeCloseTo(c.x + c.width, 0)
    const out = bc.points[1].x
    expect(out).toBeGreaterThan(Math.max(b.x + b.width, c.x + c.width))
    expect(bc.points.every((point) => point.x <= out + 0.01)).toBe(true)
    expect(layout.width).toBeGreaterThan(out)
  })

  test("a row's own edges keep their ids;  rows not listed come after, nodes with none last", () => {
    const layout = GraphLayout.of({
      rows: ["b"],
      nodes: [{ id: "x" }, { id: "y", row: "a" }, { id: "z", row: "b" }],
      edges: [{ from: { node: "y" }, to: { node: "y" } }]
    })
    const y = (id: string) => layout.nodes.find((node) => node.node.id === id)!.y
    expect(y("z")).toBeLessThan(y("y"))
    expect(y("y")).toBeLessThan(y("x"))
    expect(layout.edges.map((edge) => edge.path)).toEqual([
      GraphLayout.of({ nodes: [{ id: "y" }], edges: [{ from: { node: "y" }, to: { node: "y" } }] }).edges[0].path
    ])
  })
})

describe("GraphLayout.pathFor()", () => {
  test("leaves and enters sideways, one curve per segment", () => {
    const d = GraphLayout.pathFor({
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 50 }
      ],
      fromSide: "right",
      toSide: "left"
    })
    expect(d).toBe("M0 0C50 0 50 50 100 50")
  })
})

describe("GraphLayout.arrowFor()", () => {
  const straight = {
    points: [
      { x: 0, y: 50 },
      { x: 100, y: 50 }
    ],
    fromSide: "right",
    toSide: "left"
  } as const

  /** An arrowhead's corners:  its tip, then its broad edge's two. */
  function corners(d: string): { x: number; y: number }[] {
    return [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) }))
  }

  /** How far `point` is from an edge's drawn line. */
  function offLine(edge: Parameters<typeof GraphLayout.lineOf>[0], point: { x: number; y: number }): number {
    const line = GraphLayout.lineOf(edge)
    let least = Infinity
    for (let i = 1; i < line.length; i++) {
      const [p, q] = [line[i - 1], line[i]]
      const [dx, dy] = [q.x - p.x, q.y - p.y]
      const t = Math.max(0, Math.min(1, ((point.x - p.x) * dx + (point.y - p.y) * dy) / (dx * dx + dy * dy || 1)))
      least = Math.min(least, Math.hypot(p.x + dx * t - point.x, p.y + dy * t - point.y))
    }
    return least
  }

  test("none without an `arrow`", () => {
    expect(GraphLayout.arrowFor({ ...straight, edge: { from: {}, to: {} } })).toBe("")
  })

  test("`end`:  into its `to` port, its tip at the dot's rim, `arrowSize` (10) long and 0.8 of it wide", () => {
    const edge = { from: { node: "a" }, to: { node: "b", port: "in" }, arrow: "end" } as const
    expect(GraphLayout.arrowFor({ ...straight, edge, arrow: "end" })).toBe("M96.5 50L86.5 46L86.5 54Z")
  })

  test("`start`:  into its `from` node, pointing back the way the line leaves", () => {
    const edge = { from: { node: "a" }, to: { node: "b" }, arrow: "start" } as const
    expect(GraphLayout.arrowFor({ ...straight, edge, arrow: "start" })).toBe("M0 50L10 54L10 46Z")
  })

  test("its size is the metrics' `arrowSize`", () => {
    const edge = { from: { node: "a" }, to: { node: "b" }, arrow: "end" } as const
    const d = GraphLayout.arrowFor({ ...straight, edge, arrow: "end" }, { arrowSize: 20, portRadius: 3.5 })
    expect(d).toBe("M100 50L80 42L80 58Z")
  })

  test("none on a line shorter than 3 arrowheads;  one from 3 on", () => {
    const edge = { from: { node: "a" }, to: { node: "b" }, arrow: "end" } as const
    const line = (length: number) => ({
      ...straight,
      points: [
        { x: 0, y: 0 },
        { x: length, y: 0 }
      ],
      edge,
      arrow: "end" as const
    })
    expect(GraphLayout.arrowFor(line(29))).toBe("")
    expect(GraphLayout.arrowFor(line(30))).not.toBe("")
    expect(GraphLayout.arrowFor(line(29), { arrowSize: 5, portRadius: 3.5 })).not.toBe("")
  })

  test("follows a line that curves into its end:  leaning with it, the line through its tip and its broad edge's middle", () => {
    // out of a port sideways, then straight down:  the arrowhead at the port sits on the bend
    const curve = {
      points: [
        { x: 0, y: 0 },
        { x: 20, y: 40 }
      ],
      fromSide: "right",
      toSide: "top",
      edge: { from: { node: "a", port: "out" }, to: { node: "b" }, arrow: "start" },
      arrow: "start"
    } as const
    const [tip, left, right] = corners(GraphLayout.arrowFor(curve))
    const middle = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 }
    expect(offLine(curve, tip)).toBeLessThan(0.15)
    expect(offLine(curve, middle)).toBeLessThan(0.15)
    // 10 long, 8 wide, its broad edge square to its length:  the line has as much room either side
    expect(Math.hypot(tip.x - middle.x, tip.y - middle.y)).toBeCloseTo(10, 0)
    expect(Math.hypot(left.x - right.x, left.y - right.y)).toBeCloseTo(8, 0)
    expect(Math.hypot(left.x - tip.x, left.y - tip.y)).toBeCloseTo(Math.hypot(right.x - tip.x, right.y - tip.y), 0)
    // leaning down with the curve, not flat along the port's side
    expect(middle.y - tip.y).toBeGreaterThan(0.5)
  })

  test("a square route turning a corner just before its end:  slid back onto its last straight run, square to it", () => {
    // down, a rounded corner, then a short run right into a port:  too short for the arrowhead
    const edge = {
      points: [
        { x: 0, y: 0 },
        { x: 0, y: 60 },
        { x: 12, y: 60 }
      ],
      fromSide: "bottom",
      toSide: "left",
      routed: true,
      edge: { from: { node: "a" }, to: { node: "b", port: "in" }, arrow: "end" },
      arrow: "end"
    } as const
    // the corner's rounding (6) starts at y 54:  the tip there, pointing down, the base 10 above it
    expect(GraphLayout.arrowFor(edge)).toBe("M0 54L4 44L-4 44Z")
    // a run long enough keeps it at the end, as before
    const long = { ...edge, points: [edge.points[0], edge.points[1], { x: 40, y: 60 }] }
    expect(GraphLayout.arrowFor(long)).toBe("M36.5 60L26.5 56L26.5 64Z")
    // and at the start, the same:  the first run too short, the head on the next, pointing back to the start
    const start = {
      ...edge,
      points: [
        { x: 12, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: 60 }
      ],
      edge: { from: { node: "a" }, to: { node: "b" }, arrow: "start" },
      arrow: "start"
    } as const
    expect(GraphLayout.arrowFor(start)).toBe("M0 6L-4 16L4 16Z")
  })

  test("on a square route and an ELK curve's handles:  the line through its tip and its broad edge's middle", () => {
    const corner = {
      points: [
        { x: 0, y: 0 },
        { x: 60, y: 0 },
        { x: 60, y: 6 }
      ],
      fromSide: "right",
      toSide: "top",
      routed: true,
      edge: { from: { node: "a" }, to: { node: "b" }, arrow: "end" },
      arrow: "end"
    } as const
    const spline = {
      points: [
        { x: 0, y: 0 },
        { x: 40, y: 0 },
        { x: 40, y: 40 },
        { x: 50, y: 60 }
      ],
      fromSide: "right",
      toSide: "left",
      curve: "bezier",
      edge: { from: { node: "a" }, to: { node: "b" }, arrow: "end" },
      arrow: "end"
    } as const
    for (const edge of [corner, spline]) {
      const [tip, left, right] = corners(GraphLayout.arrowFor(edge))
      expect(offLine(edge, tip)).toBeLessThan(0.15)
      expect(offLine(edge, { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 })).toBeLessThan(0.15)
    }
  })
})

describe("GraphLayout.labelPlaceOf()", () => {
  const edge = (points: GraphPoint[]) => ({ points, fromSide: "right" as const, toSide: "left" as const, routed: true })

  test("a level line:  the label above it, centred, a gap clear of it", () => {
    const at = GraphLayout.labelPlaceOf(
      edge([
        { x: 0, y: 50 },
        { x: 200, y: 50 }
      ]),
      9
    )
    expect(at.anchor).toBe("middle")
    expect(at.x).toBeCloseTo(100)
    expect(at.y).toBeLessThanOrEqual(50 - 6)
  })

  test("an upright line:  the label to its right, level with the middle, never across it", () => {
    const at = GraphLayout.labelPlaceOf(
      edge([
        { x: 80, y: 0 },
        { x: 80, y: 300 }
      ]),
      9
    )
    expect(at.anchor).toBe("start")
    expect(at.x).toBeGreaterThanOrEqual(80 + 6)
    expect(at.y).toBeGreaterThan(150)
    expect(at.y - 9).toBeLessThan(150)
  })

  test("a sloping line:  above it, leaning away from it", () => {
    const down = GraphLayout.labelPlaceOf(
      edge([
        { x: 0, y: 0 },
        { x: 100, y: 100 }
      ]),
      9
    )
    expect(down.anchor).toBe("start")
    const up = GraphLayout.labelPlaceOf(
      edge([
        { x: 0, y: 100 },
        { x: 100, y: 0 }
      ]),
      9
    )
    expect(up.anchor).toBe("end")
  })
})

describe("GraphLayout.of() in group boxes:  a line back to the group before", () => {
  // two racks:  b's bottom box feeds c's top box, which feeds b's top box back (the line goes the wrong way)
  const RACKS: GraphData = {
    groups: [{ id: "b" }, { id: "c" }],
    nodes: [
      {
        id: "top",
        group: "b",
        ports: [
          { id: "in", kind: "in" },
          { id: "out", kind: "out" }
        ]
      },
      { id: "feed", group: "b", ports: [{ id: "out", kind: "out" }] },
      {
        id: "hub",
        group: "c",
        ports: [
          { id: "in", kind: "in" },
          { id: "out", kind: "out" }
        ]
      },
      { id: "end", group: "c", ports: [{ id: "in", kind: "in" }] }
    ],
    edges: [
      { id: "feed-hub", from: { node: "feed", port: "out" }, to: { node: "hub", port: "in" } },
      { id: "hub-top", from: { node: "hub", port: "out" }, to: { node: "top", port: "in" } },
      { id: "top-end", from: { node: "top", port: "out" }, to: { node: "end", port: "in" } }
    ]
  }

  test("turns round the near ends of its boxes:  over the top from two boxes at the top, not under everything", () => {
    const layout = GraphLayout.of(RACKS, { engine: "layered" })
    // cut at the group boxes' borders:  every piece of it
    const line = layout.edges
      .filter((placed) => placed.edge.id === "hub-top")
      .flatMap((placed) => GraphLayout.lineOf(placed))
    const lowest = Math.max(...layout.nodes.map((placed) => placed.y + placed.height))
    const highest = Math.min(...layout.nodes.map((placed) => placed.y))
    expect(Math.max(...line.map((point) => point.y))).toBeLessThan(lowest)
    expect(Math.min(...line.map((point) => point.y))).toBeLessThan(highest)
  })
})

describe("GraphLayout.of() in group boxes:  a line cut at the borders is one line (I103)", () => {
  // two racks, three lines between them:  the lower right box's two from the upper left box, so one slants
  const RACKS: GraphData = {
    groups: [{ id: "left" }, { id: "right" }],
    nodes: [
      { id: "a", group: "left", ports: [{ id: "out", kind: "out" }] },
      { id: "b", group: "left", ports: [{ id: "out", kind: "out" }] },
      { id: "c", group: "right", ports: [{ id: "in", kind: "in" }] },
      { id: "d", group: "right", ports: [{ id: "in", kind: "in" }] },
      { id: "e", group: "right", ports: [{ id: "in", kind: "in" }] }
    ],
    edges: [
      { id: "ae", from: { node: "a", port: "out" }, to: { node: "e", port: "in" } },
      { id: "ad", label: "26×", from: { node: "a", port: "out" }, to: { node: "d", port: "in" } },
      { id: "bc", label: "100×", from: { node: "b", port: "out" }, to: { node: "c", port: "in" } }
    ]
  }

  for (const engine of [undefined, "layered"] as const) {
    test(`its pieces meet exactly, on the boxes' borders (${engine ?? "own steps"})`, () => {
      const layout = GraphLayout.of(RACKS, { engine })
      const [left, right] = layout.groups
      for (const id of ["ae", "ad", "bc"]) {
        const pieces = layout.edges.filter((edge) => edge.edge.id === id)
        const start = pieces.find((edge) => edge.piece === "start")!
        const between = pieces.find((edge) => edge.piece === undefined)!
        const end = pieces.find((edge) => edge.piece === "end")!
        expect(start.points.at(-1)).toEqual(between.points[0])
        expect(between.points.at(-1)).toEqual(end.points[0])
        expect(between.points[0].x).toBe(left.x + left.width)
        expect(between.points.at(-1)!.x).toBe(right.x)
      }
    })
  }

  test("each piece leaves and meets a border square to it:  the line runs on through it, no corner there (layered)", () => {
    const layout = GraphLayout.of(RACKS, { engine: "layered" })
    for (const edge of layout.edges) {
      // a piece's end on a border:  the start piece's last, the end piece's first, the piece between's both
      if (edge.piece !== "end") expect(edge.points.at(-2)!.y).toBe(edge.points.at(-1)!.y)
      if (edge.piece !== "start") expect(edge.points[1].y).toBe(edge.points[0].y)
    }
  })

  test("a line between two boxes in no group still ends on its port, 1 off the side no longer (layered)", () => {
    const layout = GraphLayout.of(
      { nodes: RACKS.nodes!.map(({ group: _, ...node }) => node), edges: RACKS.edges },
      { engine: "layered" }
    )
    for (const edge of layout.edges) {
      const from = layout.nodes.flatMap((placed) => placed.ports).find((port) => port.path === edge.fromPath)!
      const to = layout.nodes.flatMap((placed) => placed.ports).find((port) => port.path === edge.toPath)!
      expect(edge.points[0]).toEqual({ x: from.x, y: from.y })
      expect(edge.points.at(-1)).toEqual({ x: to.x, y: to.y })
    }
  })
})

describe("GraphLayout.onOutlines():  ports on a box's drawn shape (I104)", () => {
  // b has two ports a side:  off its middle, where a hexagon's slant is in from the box's side
  const PAIR: GraphData = {
    nodes: [
      {
        id: "a",
        ports: [
          { id: "x", kind: "out" },
          { id: "y", kind: "out" }
        ]
      },
      {
        id: "b",
        ports: [
          { id: "x", kind: "in" },
          { id: "y", kind: "in" },
          { id: "z", kind: "out" },
          { id: "w", kind: "out" }
        ]
      },
      {
        id: "c",
        ports: [
          { id: "z", kind: "in" },
          { id: "w", kind: "in" }
        ]
      }
    ],
    edges: ["x", "y"]
      .map((port) => ({ from: { node: "a", port }, to: { node: "b", port } }))
      .concat(["z", "w"].map((port) => ({ from: { node: "b", port }, to: { node: "c", port } })))
  }
  /** A hexagon's sides:  pointed `c` out at half its height, its corners `c` in from the box's. */
  const hexagon =
    (c: number) =>
    (placed: GraphPlacedNode, side: "left" | "right", y: number): number => {
      const inset = c * (Math.abs(y - (placed.y + placed.height / 2)) / (placed.height / 2))
      return side === "left" ? placed.x + inset : placed.x + placed.width - inset
    }
  const portsOf = (layout: GraphLayoutResult) => layout.nodes.flatMap((placed) => placed.ports)

  for (const engine of [undefined, "layered"] as const) {
    test(`a side port moves onto the outline at its height, its lines' ends with it (${engine ?? "own steps"})`, () => {
      const laid = GraphLayout.of(PAIR, { engine })
      const shaped = GraphLayout.onOutlines(laid, hexagon(12))
      for (const placed of shaped.nodes) {
        const was = laid.nodes.find((each) => each.path === placed.path)!
        for (const port of placed.ports) {
          const before = was.ports.find((each) => each.path === port.path)!
          // on the slant at its height:  in by its share of the half-height off the middle
          const inset = port.side === "left" ? port.x - placed.x : placed.x + placed.width - port.x
          expect(inset).toBeCloseTo(12 * (Math.abs(port.y - (placed.y + placed.height / 2)) / (placed.height / 2)), 6)
          expect(inset).toBeGreaterThan(1)
          // its height kept:  a column of ports stays level
          expect(port.y).toBe(before.y)
        }
      }
      for (const edge of shaped.edges) {
        const from = portsOf(shaped).find((port) => port.path === edge.fromPath)!
        const to = portsOf(shaped).find((port) => port.path === edge.toPath)!
        expect(edge.points[0]).toEqual({ x: from.x, y: from.y })
        expect(edge.points.at(-1)).toEqual({ x: to.x, y: to.y })
      }
    })
  }

  test("on a rectangle nothing moves:  the same layout back", () => {
    const laid = GraphLayout.of(PAIR)
    expect(GraphLayout.onOutlines(laid, (placed, side) => (side === "left" ? placed.x : placed.x + placed.width))).toBe(
      laid
    )
  })
})

describe("GraphLayout.labelPlacesOf():  a label clear of the other lines (I103)", () => {
  // a level line and one slanting up across it, crossing at both their middles
  const level: GraphPlacedEdge = {
    edge: { id: "level", from: { node: "a" }, to: { node: "b" } },
    id: "level",
    path: "#level",
    fromPath: "a",
    toPath: "b",
    points: [
      { x: 0, y: 100 },
      { x: 200, y: 100 }
    ],
    fromSide: "right",
    toSide: "left",
    depth: 0,
    routed: true
  }
  const slant: GraphPlacedEdge = {
    ...level,
    edge: { id: "slant", from: { node: "c" }, to: { node: "d" } },
    id: "slant",
    path: "#slant",
    points: [
      { x: 0, y: 200 },
      { x: 200, y: 0 }
    ]
  }
  /** The box a label's text takes, `width` wide at `size`, from its place. */
  const boxOf = (place: { x: number; y: number; anchor: string }, width: number, size: number) => {
    const left = place.anchor === "start" ? place.x : place.anchor === "end" ? place.x - width : place.x - width / 2
    return { left, right: left + width, top: place.y - size * 0.72, bottom: place.y + size * 0.2 }
  }

  test("a label whose middle is clear stays there;  one on another line moves along its own, clear of both", () => {
    const widths = new Map([
      [level, 24],
      [slant, 30]
    ])
    const places = GraphLayout.labelPlacesOf([level, slant], widths, 10)
    // alone, each at its middle (`labelPlaceOf()`)
    expect(GraphLayout.labelPlacesOf([level], new Map([[level, 24]]), 10).get(level)).toEqual(
      GraphLayout.labelPlaceOf(level, 10)
    )
    for (const [edge, other] of [
      [level, slant],
      [slant, level]
    ] as const) {
      const box = boxOf(places.get(edge)!, widths.get(edge)!, 10)
      // no point of the other line inside it
      const line = GraphLayout.lineOf(other)
      for (let t = 0; t <= 1; t += 0.01) {
        const x = line[0].x + (line.at(-1)!.x - line[0].x) * t
        const y = line[0].y + (line.at(-1)!.y - line[0].y) * t
        expect(x > box.left && x < box.right && y > box.top && y < box.bottom).toBe(false)
      }
    }
    // an edge with no label has no place
    expect(GraphLayout.labelPlacesOf([level, slant], new Map([[slant, 30]]), 10).has(level)).toBe(false)
  })
})

describe("GraphLayout.labelPlacesOf():  a label on the stretch of its line that's its own, beside its box", () => {
  /** A line from `a` (0, 100) to a box's left side at (200, `y`):  along a trunk to x 100, then across to its box. */
  const lineTo = (y: number): GraphPlacedEdge => ({
    edge: { id: `to${y}`, from: { node: "a" }, to: { node: `b${y}` }, label: "60×" },
    id: `to${y}`,
    path: `#to${y}`,
    fromPath: "a",
    toPath: `b${y}`,
    points: [
      { x: 0, y: 100 },
      { x: 100, y: 100 },
      { x: 100, y },
      { x: 200, y }
    ],
    fromSide: "right",
    toSide: "left",
    depth: 0
  })
  // a fan of four from one port, running together along x 0–100 and up or down x 100
  const ys = [40, 80, 120, 160]
  const fan = ys.map(lineTo)
  const boxes = ys.map((y) => ({ x: 200, y: y - 15, width: 60, height: 30 }))
  /** The box a label's text takes, `width` wide at `size`, from its place. */
  const boxOf = (place: { x: number; y: number; anchor: string }, width: number, size: number) => {
    const left = place.anchor === "start" ? place.x : place.anchor === "end" ? place.x - width : place.x - width / 2
    return { left, right: left + width, top: place.y - size * 0.72, bottom: place.y + size * 0.2 }
  }
  const meet = (a: ReturnType<typeof boxOf>, b: ReturnType<typeof boxOf>) =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
  const onBox = (label: ReturnType<typeof boxOf>, box: { x: number; y: number; width: number; height: number }) =>
    meet(label, { left: box.x, right: box.x + box.width, top: box.y, bottom: box.y + box.height })

  test("lines sharing a trunk:  each label on its own stretch, by its box, none on another or on a box", () => {
    const widths = new Map(fan.map((edge) => [edge, 24]))
    const places = GraphLayout.labelPlacesOf(fan, widths, 10, boxes)
    const labelled = fan.map((edge) => boxOf(places.get(edge)!, 24, 10))
    fan.forEach((edge, index) => {
      const label = labelled[index]
      // past the trunk, on its own stretch into its box, just above its line
      expect(label.left).toBeGreaterThan(100)
      expect(label.right).toBeLessThanOrEqual(200)
      expect(label.right).toBeGreaterThan(160)
      expect(label.bottom).toBeLessThanOrEqual(ys[index])
      expect(label.bottom).toBeGreaterThan(ys[index] - 10)
      for (const box of boxes) expect(onBox(label, box)).toBe(false)
      labelled.forEach((other, at) => at === index || expect(meet(label, other)).toBe(false))
    })
  })

  test("a line that shares no stretch keeps its place beside its middle", () => {
    const lone = lineTo(160)
    expect(GraphLayout.labelPlacesOf([lone], new Map([[lone, 24]]), 10, [boxes[3]]).get(lone)).toEqual(
      GraphLayout.labelPlaceOf(lone, 10)
    )
  })

  test("a label never sits on a box:  one whose middle would moves along its line, off it", () => {
    const level = lineTo(100)
    const middle = boxOf(GraphLayout.labelPlaceOf(level, 10), 24, 10)
    // a box just above the middle of the line, where its label would go
    const box = { x: middle.left - 10, y: middle.top - 20, width: middle.right - middle.left + 20, height: 22 }
    expect(onBox(middle, box)).toBe(true)
    const place = GraphLayout.labelPlacesOf([level], new Map([[level, 24]]), 10, [box]).get(level)!
    expect(onBox(boxOf(place, 24, 10), box)).toBe(false)
  })
})
