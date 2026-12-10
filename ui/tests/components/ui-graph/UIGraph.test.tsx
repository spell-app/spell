import { describe, expect, test } from "vite-plus/test"
import { userEvent } from "vite-plus/test/browser"

import { expectAccessible } from "spell/test-helpers/A11y"
import { ElementFixture } from "spell/test-helpers/ElementFixture"
import { E, UI } from "spell/ui/core"
import {
  GRAPH_METRICS,
  GraphLayout,
  UIGraph,
  type DOMGraphElement,
  type GraphData,
  type GraphEngine,
  type GraphLayoutResult,
  type GraphMetrics,
  type GraphPlacedNode,
  type GraphPort,
  type GraphSelection
} from "spell/ui/components/ui-graph"

import "spell/ui/components/ui-graph"

/** What a test page keeps with a port. */
type Wire = { gauge: number }

/**
 * A graph with bigger boxes and dots, and data on its ports:  what a subclass needs, with no cast.
 * - `metrics` returns other numbers than the defaults;  `elementSetup` sets only what it changes.
 */
class BigGraph extends UIGraph {
  @E.protoMerged static elementSetup: Partial<E.ElementSetup> = { delegatesFocus: false }

  override get metrics(): GraphMetrics {
    return { ...GRAPH_METRICS, nodeHeight: 60, portRadius: 7 }
  }

  override portLabel(port: GraphPort): string | undefined {
    return `${(port.data as Wire | undefined)?.gauge ?? "?"} mm`
  }
}
BigGraph.define("x-big-graph")

/** A graph that keeps its names readable:  its own fits zoom out no further than 1, an eased one no further than 0.9. */
class ReadableGraph extends UIGraph {
  override get minFitZoom(): number {
    return 1
  }

  override get minOpenFitZoom(): number {
    return 0.9
  }
}
ReadableGraph.define("x-readable-graph")

/** A graph whose arrowheads are long:  3 of them (120) longer than a line between layers. */
class LongArrowGraph extends UIGraph {
  override get metrics(): GraphMetrics {
    return { ...GRAPH_METRICS, arrowSize: 40 }
  }
}
LongArrowGraph.define("x-long-arrow-graph")

/** A graph laid out as ELK lays it out (`engine` `layered`). */
class LayeredGraph extends UIGraph {
  override get engine(): GraphEngine {
    return "layered"
  }
}
LayeredGraph.define("x-layered-graph")

/** A graph whose boxes it would draw as hexagons:  pointed 12 out at half their height (`outlineX()`). */
class HexagonGraph extends LayeredGraph {
  override outlineX(placed: GraphPlacedNode, side: "left" | "right", y: number): number {
    const inset = 12 * (Math.abs(y - (placed.y + placed.height / 2)) / (placed.height / 2))
    return side === "left" ? placed.x + inset : placed.x + placed.width - inset
  }
}
HexagonGraph.define("x-hexagon-graph")

/** A graph whose lines from one port run together along a trunk, till 40 short of their boxes:  each a fan's line. */
class TrunkGraph extends UIGraph {
  /** The last layout reshaped, by the one it was reshaped from:  the same each time asked. */
  private reshaped?: [GraphLayoutResult, GraphLayoutResult]

  override get layout(): GraphLayoutResult | undefined {
    const laid = super.layout
    if (!laid) return laid
    if (this.reshaped?.[0] !== laid) {
      const edges = laid.edges.map((placed) => {
        const [start, end] = [placed.points[0], placed.points.at(-1)!]
        const turn = end.x - 40
        const points = [start, { x: turn, y: start.y }, { x: turn, y: end.y }, end]
        return { ...placed, points, routed: true, curve: undefined, labelAt: undefined }
      })
      this.reshaped = [laid, { ...laid, edges }]
    }
    return this.reshaped[1]
  }
}
TrunkGraph.define("x-trunk-graph")

/** Element-markup rewrites of every example, by path. */
const EXAMPLES = import.meta.glob<string>("/src/components/ui-graph/examples/elements/*.html", {
  query: "?raw",
  import: "default",
  eager: true
})

/** A `<ui-graph>` DOM element, with its rich properties. */
type GraphElement = DOMGraphElement & { graph?: unknown; path?: string; selected?: unknown; tooltip?: unknown }

/** A made-up graph:  a clock driving a CPU whose children are given, and the memory it writes to. */
const GRAPH: GraphData = {
  nodes: [
    { id: "clock", label: "Clock", ports: [{ id: "t", kind: "out" }] },
    {
      id: "cpu",
      label: "CPU",
      ports: [
        { id: "clk", label: "clk", kind: "in" },
        { id: "bus", label: "bus", kind: "out" }
      ],
      children: {
        nodes: [
          { id: "alu", label: "ALU" },
          { id: "regs", label: "Registers" }
        ],
        edges: [
          { from: { port: "clk" }, to: { node: "alu" } },
          { from: { node: "alu" }, to: { node: "regs" } },
          { from: { node: "regs" }, to: { port: "bus" } }
        ]
      }
    },
    { id: "mem", label: "Memory", ports: [{ id: "a", label: "addr", kind: "in" }] }
  ],
  edges: [
    { from: { node: "clock", port: "t" }, to: { node: "cpu", port: "clk" } },
    { from: { node: "cpu", port: "bus" }, to: { node: "mem", port: "a" }, label: "bus" }
  ]
}

/** Render a graph of `GRAPH`;  returns it with its shadow root. */
async function graph(attributes = "") {
  const host = await ElementFixture.render<GraphElement>(
    `<ui-graph${attributes} graph='${JSON.stringify(GRAPH)}' style="width: 640px"></ui-graph>`
  )
  await ElementFixture.tick()
  return { host, root: host.shadowRoot! }
}

/** The labels of the nodes drawn, in order. */
function labels(root: ShadowRoot): string[] {
  return [...root.querySelectorAll("g.node > text.label")].map((text) => text.textContent ?? "")
}

/** Every `ui-changed` `host` sends from now on. */
function changes(host: Element): unknown[] {
  const details: unknown[] = []
  host.addEventListener("ui-changed", (event) => details.push((event as CustomEvent).detail))
  return details
}

describe("<ui-graph> drawing", () => {
  test("draws a box per node, a wire per edge, a dot per port", async () => {
    const { root } = await graph()
    expect(root.querySelector(".ui.graph")).toBeTruthy()
    expect(labels(root)).toEqual(["Clock", "CPU", "Memory"])
    expect(root.querySelectorAll("path.edge")).toHaveLength(2)
    expect(root.querySelectorAll("g.port")).toHaveLength(4)
    expect([...root.querySelectorAll("text.edge-label")].map((text) => text.textContent)).toEqual(["bus"])
    // The CPU has children, so a toggle.
    expect(root.querySelectorAll("g.toggle")).toHaveLength(1)
    expect(root.querySelector("svg")!.getAttribute("aria-label")).toBe("Graph:  3 nodes")
  })

  test("draws the edges' labels over every line and box, each in a group with its edge's classes", async () => {
    const { root } = await graph()
    const layer = root.querySelector("g.edge-labels")!
    const canvas = root.querySelector("svg > g")!
    // after the lines and the boxes, before the pins
    const children = [...canvas.children]
    const at = children.indexOf(layer)
    expect(children.slice(0, at).some((each) => each.matches("g.edge-group"))).toBe(true)
    expect(children.slice(0, at).some((each) => each.matches("g.node:not(.container)"))).toBe(true)
    expect(children.slice(at + 1).every((each) => !each.matches("g.edge-group, g.node"))).toBe(true)
    expect([...layer.querySelectorAll("g.edge-group > text.edge-label")].map((text) => text.textContent)).toEqual([
      "bus"
    ])
    // no line holds its label any more
    expect(canvas.querySelectorAll(":scope > g.edge-group text")).toHaveLength(0)
  })

  test("draws an edge's arrowhead (part `arrow`) only where it asks for one, in its edge's group", async () => {
    const host = await ElementFixture.render<GraphElement>(`<ui-graph style="width: 640px"></ui-graph>`)
    host.graph = {
      nodes: [{ id: "a" }, { id: "b" }, { id: "c" }],
      edges: [
        { id: "ab", from: { node: "a" }, to: { node: "b" }, arrow: "end" },
        { id: "bc", from: { node: "b" }, to: { node: "c" } }
      ]
    }
    await ElementFixture.tick()
    const root = host.shadowRoot!
    const arrows = [...root.querySelectorAll("g.edge-group > path.arrow")]
    expect(arrows).toHaveLength(1)
    expect(arrows[0].getAttribute("part")).toBe("arrow")
    expect(arrows[0].getAttribute("d")).toMatch(/^M.+Z$/)
    // filled in its line's colour
    const line = arrows[0].parentElement!.querySelector("path.edge")!
    expect(getComputedStyle(arrows[0]).fill).toBe(getComputedStyle(line).stroke)
  })

  test("an arrowhead sits on its line as drawn, curving into its end:  its tip and its broad edge's middle on it", async () => {
    const host = await ElementFixture.render<GraphElement>(`<ui-graph style="width: 640px"></ui-graph>`)
    // two lines into one port from either side of it:  each curves into its end
    host.graph = {
      nodes: [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d", ports: [{ id: "in", kind: "in" }] }],
      edges: [
        { id: "ad", from: { node: "a" }, to: { node: "d", port: "in" }, arrow: "end" },
        { id: "cd", from: { node: "c" }, to: { node: "d", port: "in" }, arrow: "end" },
        { id: "bd", from: { node: "b" }, to: { node: "d", port: "in" }, arrow: "end" }
      ]
    }
    await ElementFixture.tick()
    const arrows = [...host.shadowRoot!.querySelectorAll<SVGPathElement>("g.edge-group > path.arrow")]
    expect(arrows).toHaveLength(3)
    for (const arrow of arrows) {
      const line = arrow.parentElement!.querySelector<SVGPathElement>("path.edge")!
      const [tip, left, right] = [...arrow.getAttribute("d")!.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(
        ([, x, y]) => ({ x: Number(x), y: Number(y) })
      )
      const middle = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 }
      // the nearest point of the drawn path to each:  within a rounding
      const length = line.getTotalLength()
      const offLine = (point: { x: number; y: number }) => {
        let least = Infinity
        for (let at = 0; at <= length; at += 0.25) {
          const on = line.getPointAtLength(at)
          least = Math.min(least, Math.hypot(on.x - point.x, on.y - point.y))
        }
        return least
      }
      expect(offLine(tip)).toBeLessThan(0.3)
      expect(offLine(middle)).toBeLessThan(0.3)
    }
  })

  test("draws no arrowhead on a line shorter than 3 arrowheads (the metrics' `arrowSize`)", async () => {
    const graph: GraphData = {
      nodes: [{ id: "a" }, { id: "b" }],
      edges: [{ id: "ab", from: { node: "a" }, to: { node: "b" }, arrow: "end" }]
    }
    const long = await ElementFixture.render<GraphElement>(
      `<x-long-arrow-graph style="width: 640px"></x-long-arrow-graph>`
    )
    long.graph = graph
    await ElementFixture.tick()
    expect(long.shadowRoot!.querySelectorAll("path.arrow")).toHaveLength(0)
    const plain = await ElementFixture.render<GraphElement>(`<ui-graph style="width: 640px"></ui-graph>`)
    plain.graph = graph
    await ElementFixture.tick()
    expect(plain.shadowRoot!.querySelectorAll("path.arrow")).toHaveLength(1)
  })

  test("puts a closed node's toggle in its header row, not halfway down its side", async () => {
    const { root } = await graph()
    const cpu = root.querySelector<SVGGElement>('g.node[data-path="cpu"]')!
    const box = cpu.querySelector("rect.box")!
    const top = Number(box.getAttribute("y"))
    const toggle = cpu.querySelector("g.toggle")!.getAttribute("transform")!
    const cy = Number(/translate\([^ ]+ ([^)]+)\)/.exec(toggle)![1])
    expect(cy).toBeCloseTo(top + Math.min(GRAPH_METRICS.headerHeight, Number(box.getAttribute("height"))) / 2)
  })

  test("keeps a closed node's toggle inside its drawn shape, in from its outline (`outlineX()`)", async () => {
    const host = await ElementFixture.render<GraphElement>(
      `<x-hexagon-graph graph='${JSON.stringify(GRAPH)}' style="width: 640px"></x-hexagon-graph>`
    )
    await ElementFixture.tick()
    const cpu = host.layout!.nodes.find((placed) => placed.path === "cpu")!
    const toggle = host.shadowRoot!.querySelector('g.node[data-path="cpu"] g.toggle')!.getAttribute("transform")!
    const [cx, cy] = /translate\(([^ ]+) ([^)]+)\)/.exec(toggle)!.slice(1).map(Number)
    // as far in from the hexagon's slanted side, at the toggle's top, as a rectangle's toggle is from its side
    const half = GRAPH_METRICS.toggleWidth / 2
    const inset = 12 * (Math.abs(cy - half - (cpu.y + cpu.height / 2)) / (cpu.height / 2))
    expect(cx).toBeCloseTo(cpu.x + cpu.width - inset - half - 4)
  })

  test("counts the pins' names in what Fit shows", async () => {
    const host = await ElementFixture.render<GraphElement & { boundary?: unknown }>(
      `<ui-graph style="width: 640px"></ui-graph>`
    )
    host.boundary = [{ id: "p", label: "a very long name for a pin on the side", kind: "in" }]
    host.graph = { nodes: [{ id: "a" }], edges: [{ from: { port: "p" }, to: { node: "a" } }] }
    await ElementFixture.tick()
    const element = host as unknown as { component: UIGraph }
    const bounds = element.component.drawingBounds()
    const pin = element.component.layout!.pins[0]
    // half the name reaches out past the pin, on the drawing's side
    expect(bounds.x).toBeLessThan(pin.x - 60)
  })

  test("opens a node in place:  its children drawn inside it", async () => {
    const { host, root } = await graph()
    await host.open("cpu")
    await ElementFixture.tick()
    expect(labels(root)).toEqual(expect.arrayContaining(["CPU", "ALU", "Registers"]))
    expect(root.querySelector("g.node.container")?.getAttribute("data-path")).toBe("cpu")
    host.close("cpu")
    await ElementFixture.tick()
    expect(labels(root)).toEqual(["Clock", "CPU", "Memory"])
  })

  test("is accessible", async () => {
    const { host } = await graph()
    await expectAccessible(host)
  })

  test.each(Object.entries(EXAMPLES))("example %s is accessible", async (_path, html) => {
    const host = await ElementFixture.render(`<div>${html}</div>`)
    await ElementFixture.tick()
    await expectAccessible(host)
  })
})

describe("<ui-graph> tips", () => {
  /** The page's shared tooltip, once it shows. */
  async function shownTip(): Promise<HTMLElement> {
    await expect.poll(() => document.querySelector(".ui-tooltip-bubble")?.matches(":popover-open")).toBe(true)
    return document.querySelector<HTMLElement>(".ui-tooltip-bubble")!
  }

  test("a box's tip shows what `tooltip` gives for it, in the shared tooltip, asked only as it shows", async () => {
    await UI.load()
    const { host, root } = await graph()
    host.style.setProperty("--ui-tooltip-delay", "0ms")
    const asked: GraphSelection[] = []
    host.tooltip = (hit: GraphSelection) => {
      asked.push(hit)
      return hit.kind === "node" ? { title: hit.id, rows: [["path", hit.path]], note: "click:  select it" } : undefined
    }
    expect(asked).toEqual([])
    const box = root.querySelector("g.node[data-path=clock] text.label")!
    await userEvent.hover(box)
    const tip = await shownTip()
    expect(asked[0]).toMatchObject({ kind: "node", id: "clock", path: "clock" })
    expect(tip.querySelector(".title")!.textContent).toBe("clock")
    expect(tip.querySelector(".rows > dd")!.textContent).toBe("clock")
    expect(tip.querySelector(".note")!.textContent).toBe("click:  select it")
    expect(root.querySelectorAll("title")).toHaveLength(0)
    await userEvent.unhover(box)
    await userEvent.keyboard("{Escape}")
  })

  test("with no `tooltip`, a box's tip is its node's `title`;  the toggle's says what it does", async () => {
    await UI.load()
    const titled = { ...GRAPH, nodes: GRAPH.nodes.map((node) => ({ ...node, title: `About ${node.id}` })) }
    const { host, root } = await graph()
    host.style.setProperty("--ui-tooltip-delay", "0ms")
    host.graph = titled
    await ElementFixture.tick()
    const box = root.querySelector("g.node[data-path=clock] text.label")!
    await userEvent.hover(box)
    expect((await shownTip()).textContent).toBe("About clock")
    expect(root.querySelector("g.toggle")!.getAttribute("data-tooltip")).toBe("Open CPU")
    await userEvent.unhover(box)
    await userEvent.keyboard("{Escape}")
  })
})

describe("<ui-graph> subclass", () => {
  test("draws at the subclass's metrics, and keeps a port's data", async () => {
    const ports: GraphPort[] = [{ id: "p", kind: "out", data: { gauge: 2 } satisfies Wire }]
    const data: GraphData = { nodes: [{ id: "a", ports }, { id: "b" }], edges: [] }
    const host = await ElementFixture.render<GraphElement>(
      `<x-big-graph graph='${JSON.stringify(data)}' style="width: 640px"></x-big-graph>`
    )
    await ElementFixture.tick()
    const root = host.shadowRoot!
    expect(root.querySelector("g.node > rect")!.getAttribute("height")).toBe("60")
    expect(root.querySelector("circle.port-dot")!.getAttribute("r")).toBe("7")
    expect(root.querySelector("g.port text")!.textContent).toBe("2 mm")
  })
})

describe("<ui-graph> drilling", () => {
  test("a drill shows the node's children, sets `path` and sends `ui-changed`", async () => {
    const { host, root } = await graph(' child-view="drill"')
    const sent = changes(host)
    root.querySelector<SVGGElement>("g.toggle")!.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    await ElementFixture.tick()

    expect(host.path).toBe("cpu")
    expect(sent).toEqual([expect.objectContaining({ kind: "path", path: "cpu" })])
    expect(labels(root)).toEqual(["ALU", "Registers"])
    // The CPU's ports are pins on the drawing's sides, and the breadcrumbs lead back.
    expect(root.querySelectorAll("g.pin")).toHaveLength(2)
    expect(root.querySelector("ui-breadcrumbs")).toBeTruthy()
    expect(host.matches(":state(drilled)")).toBe(true)

    await host.drillTo()
    await ElementFixture.tick()
    expect(host.path).toBe("")
    expect(labels(root)).toEqual(["Clock", "CPU", "Memory"])
    expect(sent.at(-1)).toEqual(expect.objectContaining({ kind: "path", path: "" }))
  })

  test("setting `path` drills there, and sends nothing", async () => {
    const { host, root } = await graph()
    const sent = changes(host)
    host.setAttribute("path", "cpu")
    await ElementFixture.tick()
    await ElementFixture.tick()
    expect(labels(root)).toEqual(["ALU", "Registers"])
    expect(sent).toEqual([])
  })
})

describe("<ui-graph> selection", () => {
  test("a click selects a node:  `ui-selecting`, then `selected` and `ui-changed`", async () => {
    const { host, root } = await graph()
    const sent = changes(host)
    const memory = root.querySelector<SVGGElement>('g.node[data-path="mem"]')!
    memory.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    await ElementFixture.tick()
    expect(host.selected).toEqual({ kind: "node", id: "mem", path: "mem" })
    expect(sent).toEqual([expect.objectContaining({ value: { kind: "node", id: "mem", path: "mem" } })])
    expect(memory.classList.contains("selected")).toBe(true)
  })

  test("a canceled `ui-selecting` keeps the selection", async () => {
    const { host, root } = await graph()
    host.addEventListener("ui-selecting", (event) => event.preventDefault())
    root.querySelector('g.node[data-path="mem"]')!.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    await ElementFixture.tick()
    expect(host.selected).toBeUndefined()
  })
})

describe("<ui-graph> group boxes and fit", () => {
  /** A made-up build in two named groups. */
  const STAGES: GraphData = {
    groups: [
      { id: "source", label: "Sources" },
      { id: "build", label: "Build" }
    ],
    nodes: [
      { id: "repo", label: "Repo", group: "source" },
      { id: "compile", label: "Compile", group: "build" },
      { id: "bundle", label: "Bundle", group: "build" }
    ],
    edges: [
      { from: { node: "repo" }, to: { node: "compile" } },
      { from: { node: "compile" }, to: { node: "bundle" } }
    ]
  }

  /** Whether every node's box shows whole in the drawing's box. */
  function allShowing(root: ShadowRoot): boolean {
    const view = root.querySelector("svg")!.getBoundingClientRect()
    return [...root.querySelectorAll("g.node > rect")].every((rect) => {
      const box = rect.getBoundingClientRect()
      return box.left >= view.left && box.right <= view.right && box.top >= view.top && box.bottom <= view.bottom
    })
  }

  test("draws a box and a header per group, behind its nodes;  the line between them labelled once", async () => {
    const graph = { ...STAGES, edges: [{ ...STAGES.edges![0], label: "push" }, STAGES.edges![1]] }
    const host = await ElementFixture.render<GraphElement>(
      `<ui-graph graph='${JSON.stringify(graph)}' style="width: 640px"></ui-graph>`
    )
    await ElementFixture.tick()
    const root = host.shadowRoot!
    expect(root.querySelectorAll("g.group-box > rect.group-band")).toHaveLength(2)
    expect([...root.querySelectorAll("text.group-label")].map((text) => text.textContent)).toEqual(["Sources", "Build"])
    expect([...root.querySelectorAll("text.edge-label")].map((text) => text.textContent)).toEqual(["push"])
    // `arrange="layers"`:  no boxes.
    host.setAttribute("arrange", "layers")
    await ElementFixture.tick()
    expect(root.querySelectorAll("g.group-box")).toHaveLength(0)
  })

  test("a second layout of equal groups keeps the group boxes drawn, moved, not built again", async () => {
    const host = await ElementFixture.render<GraphElement>(
      `<ui-graph graph='${JSON.stringify(STAGES)}' style="width: 640px"></ui-graph>`
    )
    await ElementFixture.tick()
    const root = host.shadowRoot!
    const before = [...root.querySelectorAll("g.group-box")]
    expect(before).toHaveLength(2)
    // a new graph, equal but new objects, and one node more:  a new layout
    host.setAttribute(
      "graph",
      JSON.stringify({ ...STAGES, nodes: [...STAGES.nodes, { id: "test", label: "Test", group: "build" }] })
    )
    await ElementFixture.tick()
    const after = [...root.querySelectorAll("g.group-box")]
    expect(after).toHaveLength(2)
    expect(after.every((box, index) => box === before[index])).toBe(true)
  })

  test("the toolbar sits at the right of the bar over the drawing, Fit last", async () => {
    const { root } = await graph()
    const toolbar = root.querySelector(".top-bar > .toolbar")!
    expect(toolbar).toBeTruthy()
    expect(toolbar.lastElementChild!.classList.contains("group-start")).toBe(true)
    const bar = root.querySelector(".top-bar")!.getBoundingClientRect()
    expect(bar.bottom).toBeLessThanOrEqual(root.querySelector("svg")!.getBoundingClientRect().top + 1)
  })

  test("the Fit button has a tooltip;  in a pane too narrow for the toolbar, it scrolls, never wider than the graph", async () => {
    const { host, root } = await graph()
    const fit = root.querySelector<HTMLButtonElement>(".toolbar > .group-start")!
    expect(fit.dataset.tooltip).toBe("Fit the whole drawing to the view")
    host.style.width = "60px"
    await ElementFixture.tick()
    const toolbar = root.querySelector<HTMLElement>(".toolbar")!
    const outer = root.querySelector(".ui.graph")!.getBoundingClientRect()
    expect(toolbar.getBoundingClientRect().right).toBeLessThanOrEqual(outer.right + 1)
    expect(getComputedStyle(toolbar).overflowX).toBe("auto")
    // its buttons stay whole, one line
    expect(fit.getBoundingClientRect().height).toBeLessThan(40)
  })

  test("fits the drawing to the view, and again, eased, when a node opens in place", async () => {
    const { host, root } = await graph()
    expect(allShowing(root)).toBe(true)
    await host.open("cpu")
    await ElementFixture.tick()
    // The fit eases over 350ms.
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(labels(root)).toEqual(expect.arrayContaining(["ALU", "Registers"]))
    expect(allShowing(root)).toBe(true)
  })

  test("the Fit button shows all of it, below the least zoom a fit of its own keeps", async () => {
    const host = await ElementFixture.render<GraphElement>(
      `<x-readable-graph graph='${JSON.stringify(GRAPH)}' style="width: 200px"></x-readable-graph>`
    )
    await ElementFixture.tick()
    const root = host.shadowRoot!
    /** The zoom the drawing is shown at. */
    const zoom = () => Number(/scale\(([\d.]+)\)/.exec(root.querySelector("svg > g")!.getAttribute("transform")!)![1])
    // Too wide for 200px at zoom 1:  as it opens, it keeps zoom 1 and shows its middle.
    expect(zoom()).toBe(1)
    expect(allShowing(root)).toBe(false)
    // Its first size settled (a resize while fitted fits again, at the least zoom).
    await new Promise((resolve) => setTimeout(resolve, 100))
    root.querySelector<HTMLButtonElement>(".toolbar > .group-start")!.click()
    // The fit eases over 350ms.
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(zoom()).toBeLessThan(0.9)
    expect(allShowing(root)).toBe(true)
  })
})

describe("<ui-graph> lines and shapes", () => {
  /** A path's `d`'s first and last points. */
  const endsOf = (d: string) => {
    const numbers = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number)
    return { first: numbers.slice(0, 2), last: numbers.slice(-2) }
  }

  test("a line cut at group boxes' borders is drawn whole:  its pieces meet, its label once;  only the label masks it (I103)", async () => {
    // the lower right box's two lines from the upper left box:  one slants across the gap
    const racks: GraphData = {
      groups: [{ id: "left" }, { id: "right" }],
      nodes: [
        { id: "a", label: "A", group: "left", ports: [{ id: "out", kind: "out" }] },
        { id: "b", label: "B", group: "left", ports: [{ id: "out", kind: "out" }] },
        { id: "c", label: "C", group: "right", ports: [{ id: "in", kind: "in" }] },
        { id: "d", label: "D", group: "right", ports: [{ id: "in", kind: "in" }] },
        { id: "e", label: "E", group: "right", ports: [{ id: "in", kind: "in" }] }
      ],
      edges: [
        { id: "ae", from: { node: "a", port: "out" }, to: { node: "e", port: "in" } },
        { id: "ad", label: "26×", from: { node: "a", port: "out" }, to: { node: "d", port: "in" } },
        { id: "bc", label: "100×", from: { node: "b", port: "out" }, to: { node: "c", port: "in" } }
      ]
    }
    const host = await ElementFixture.render<GraphElement>(
      `<x-layered-graph graph='${JSON.stringify(racks)}' style="width: 640px"></x-layered-graph>`
    )
    await ElementFixture.tick()
    const root = host.shadowRoot!
    const layout = host.layout!
    for (const id of ["ae", "ad", "bc"]) {
      const pieces = layout.edges.filter((edge) => edge.id === id)
      const ds = [...root.querySelectorAll<SVGPathElement>("g.edge-group > path.edge")]
        .map((path) => path.getAttribute("d")!)
        .filter((d) => pieces.some((piece) => d === GraphLayout.pathFor(piece)))
      expect(ds).toHaveLength(3)
      const [start, between, end] = ["start", undefined, "end"].map((which) =>
        endsOf(GraphLayout.pathFor(pieces.find((piece) => piece.piece === which)!))
      )
      expect(start.last).toEqual(between.first)
      expect(between.last).toEqual(end.first)
    }
    expect([...root.querySelectorAll("text.edge-label")].map((text) => text.textContent)).toEqual(["26×", "100×"])
    // nothing but a label is painted in the background's colour over the lines
    const background = getComputedStyle(root.querySelector("text.edge-label")!).stroke
    const masks = [...root.querySelectorAll("svg *")].filter(
      (each) => getComputedStyle(each).stroke === background && getComputedStyle(each).strokeWidth !== "0px"
    )
    expect(masks.every((each) => each.matches("text.edge-label"))).toBe(true)
  })

  test("a fan of lines along one trunk:  each count beside the box its line enters, none stacked, none on a box", async () => {
    const targets = ["p", "q", "r", "s"]
    const fan: GraphData = {
      nodes: [
        { id: "a", label: "A", ports: [{ id: "out", kind: "out" }] },
        ...targets.map((id) => ({ id, label: id.toUpperCase(), ports: [{ id: "in", kind: "in" as const }] }))
      ],
      edges: targets.map((id) => ({ id, label: "60×", from: { node: "a", port: "out" }, to: { node: id, port: "in" } }))
    }
    const host = await ElementFixture.render<GraphElement>(
      `<x-trunk-graph graph='${JSON.stringify(fan)}' style="width: 640px"></x-trunk-graph>`
    )
    await ElementFixture.tick()
    const root = host.shadowRoot!
    const texts = [...root.querySelectorAll<SVGTextElement>("text.edge-label")]
    expect(texts.map((text) => text.textContent)).toEqual(targets.map(() => "60×"))
    const rects = texts.map((text) => text.getBoundingClientRect())
    const boxes = [...root.querySelectorAll("g.node rect.box")].map((box) => box.getBoundingClientRect())
    expect(boxes).toHaveLength(5)
    const meet = (a: DOMRect, b: DOMRect) =>
      a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
    rects.forEach((rect, index) => {
      rects.forEach((other, at) => at === index || expect(meet(rect, other)).toBe(false))
      for (const box of boxes) expect(meet(rect, box)).toBe(false)
    })
    // each on the stretch past the trunk, by the box its line enters, level with it
    host.layout!.edges.forEach((edge, index) => {
      const end = edge.points.at(-1)!
      const x = Number(texts[index].getAttribute("x"))
      const y = Number(texts[index].getAttribute("y"))
      expect(x).toBeGreaterThan(end.x - 40)
      expect(x).toBeLessThan(end.x)
      expect(Math.abs(y - end.y)).toBeLessThan(12)
    })
  })

  test("a box drawn as another shape has its side ports on it, its lines ending there (`outlineX()`, I104)", async () => {
    const data: GraphData = {
      nodes: [
        {
          id: "a",
          label: "A",
          ports: [
            { id: "x", kind: "out" },
            { id: "y", kind: "out" }
          ]
        },
        {
          id: "b",
          label: "B",
          ports: [
            { id: "x", kind: "in" },
            { id: "y", kind: "in" }
          ]
        }
      ],
      edges: ["x", "y"].map((port) => ({ from: { node: "a", port }, to: { node: "b", port } }))
    }
    const host = await ElementFixture.render<GraphElement>(
      `<x-hexagon-graph graph='${JSON.stringify(data)}' style="width: 640px"></x-hexagon-graph>`
    )
    await ElementFixture.tick()
    const root = host.shadowRoot!
    const layout = host.layout!
    const dots = [...root.querySelectorAll<SVGCircleElement>("circle.port-dot")].map((dot) => [
      Number(dot.getAttribute("cx")),
      Number(dot.getAttribute("cy"))
    ])
    for (const placed of layout.nodes)
      for (const port of placed.ports) {
        const inset = 12 * (Math.abs(port.y - (placed.y + placed.height / 2)) / (placed.height / 2))
        expect(port.x).toBeCloseTo(port.side === "left" ? placed.x + inset : placed.x + placed.width - inset, 6)
        expect(dots).toContainEqual([port.x, port.y])
      }
    for (const edge of layout.edges) {
      const ports = layout.nodes.flatMap((placed) => placed.ports)
      const { first, last } = endsOf(GraphLayout.pathFor(edge))
      const from = ports.find((port) => port.path === edge.fromPath)!
      const to = ports.find((port) => port.path === edge.toPath)!
      expect(first[0]).toBeCloseTo(from.x, 1)
      expect(last[0]).toBeCloseTo(to.x, 1)
    }
  })
})
