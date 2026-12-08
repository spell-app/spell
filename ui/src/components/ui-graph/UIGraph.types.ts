/**
 * The types and constants of the graph family:  the data contract (`GraphData`, `GraphNode`, `GraphEdge` ...),
 * the layout's shapes and its metrics, shared by `GraphLayout` and the component.
 * - Data only:  nothing here runs.
 * - GENERIC:  any node / edge graph from plain data.
 *   A subclass may draw one domain's graphs (a netlist, a pipeline ...);  `ui` knows nothing about them.
 */

import type { TooltipContent } from "spell/ui/runtime/runtime.types"

////////////////
// ## The data contract
////////////////

/** A graph `<ui-graph>` draws:  its nodes, and the edges between them (or their ports). */
export type GraphData = {
  nodes: GraphNode[]
  edges?: GraphEdge[]
  /**
   * The group boxes its nodes' `group`s make, in order (the order they're laid out in, where the edges don't decide),
   * each with its header;  a group not listed comes after these, its id its header.
   */
  groups?: GraphGroup[]
  /**
   * The rows its nodes' `row`s make, top to bottom:  each row laid out on its own, left to right by its edges (its
   * group boxes too), the rows centred under each other, `rowGap` apart;  a row not listed comes after these, sorted.
   * Nodes with no `row` go in a last row.  An edge between rows runs out beside them and down the gap between.
   */
  rows?: string[]
}

/** A group box:  its id (what nodes' `group` names) and its header. */
export type GraphGroup = { id: string; label?: string }

/** How a graph's nodes are arranged.  Above its type:  the vocabulary lists them. */
export const GraphArrangements = ["auto", "layers", "groups"] as const
export type GraphArrangement = (typeof GraphArrangements)[number]

/** What a node's `children` may be:  a graph, or a function giving one (or a promise of one), called on first open. */
export type GraphChildren = GraphData | (() => GraphData | Promise<GraphData>)

/** One node of a graph. */
export type GraphNode = {
  /** Unique among its graph's nodes (not across levels:  a node in a child graph is known by its `path`). */
  id: string
  /** The box's text;  none:  its `id`. */
  label?: string
  /** A word for what sort of node it is:  its `<g>` is also class and part `kind-<word>`, for a page's own style. */
  kind?: string
  /** Where edges attach:  drawn on the box's sides. */
  ports?: GraphPort[]
  /** A graph inside it, shown when it's opened:  in place, in a modal or instead of the graph (`child-view`). */
  children?: GraphChildren
  /** How THIS node's children open;  none:  the element's `child-view`. */
  childView?: GraphChildView
  /** Starts open (`inline` only). */
  open?: boolean
  /**
   * Opened in place, drawn with a frame (the default):  a header and padding round its insides.  `false`:  none, its
   * insides alone, as a row of their own (its box, label and toggle up to the page's style).
   */
  frame?: boolean
  /**
   * The group box it's drawn in (`arrange` `auto` or `groups`):  an open box, headed by the group's label, holding its
   * group's nodes and the edges between them, laid out among the other nodes;  edges to the rest cross its border.
   */
  group?: string
  /** Room above and below it in its layer (between two nodes, the larger);  none:  the metrics' `nodeGap`. */
  spacing?: number
  /** The row it goes in (the graph's `rows`):  rows stack top to bottom, each laid out on its own. */
  row?: string
  /** Hover text, in the page's shared tooltip;  the graph's `tooltip`, when it gives one, wins. */
  title?: string
  /** Anything the page wants to keep with the node:  never read by the graph. */
  data?: unknown
}

/** A place on a node's side where edges attach. */
export type GraphPort = {
  /** Unique among its node's ports. */
  id: string
  /** Text beside it;  none:  no text. */
  label?: string
  /**
   * Which side it's on.
   * - None:  `kind` `in` / `input` => `left`, `out` / `output` => `right`;  else the side most of its edges come from.
   */
  side?: GraphPortSide
  /** A word for what sort of port it is:  class and part `kind-<word>`. */
  kind?: string
  /** Anything the page wants to keep with the port:  never read by the graph. */
  data?: unknown
}

/**
 * One end of an edge:  a node, and optionally one of its ports.
 * - `node` `""` (or left out) is the ENCLOSING node, the one whose `children` this graph is:  `port` names ITS port.
 *   Drawn on the container's side when opened in place, and as a pin on the graph's edge in a modal or drill view.
 */
export type GraphEnd = {
  node?: string
  port?: string
}

/** One edge, from one end to the other. */
export type GraphEdge = {
  /** Unique among its graph's edges;  none:  its index, `#3`. */
  id?: string
  from: GraphEnd
  to: GraphEnd
  /** A word for what sort of edge it is:  class and part `kind-<word>`. */
  kind?: string
  /** Text at the edge's middle. */
  label?: string
  /**
   * An arrowhead on its line (part `arrow`, filled in the line's colour), pointing the way it goes:  `end`, at its `to`
   * end, pointing into that port (or node);  `start`, at its `from` end, pointing into that one.  None:  no arrowhead.
   * - It follows the line as drawn:  where the line curves into its end, the arrowhead leans with it, the line through
   *   the middle of its broad edge.
   * - Its size is the metrics' `arrowSize`;  a line shorter than 3 of them draws none.
   */
  arrow?: GraphArrow
  /** Anything the page wants to keep with it. */
  data?: unknown
}

/** Which end of an edge has an arrowhead (its `arrow`).  Above its type:  the `graph` attribute names them. */
export const GraphArrows = ["end", "start"] as const
export type GraphArrow = (typeof GraphArrows)[number]

/** A port's side.  Above its type:  the layout lists them. */
export const GraphPortSides = ["left", "right", "top", "bottom"] as const
export type GraphPortSide = (typeof GraphPortSides)[number]

/** How a node's children are shown when it opens.  Above its type:  the vocabulary lists them. */
export const GraphChildViews = ["inline", "modal", "drill"] as const
export type GraphChildView = (typeof GraphChildViews)[number]

/**
 * `tooltip` of `<ui-graph>`:  a node's, a port's or an edge's tip, asked each time one shows;  `undefined`:  none.
 * - What it gives shows in the page's shared tooltip (`UI.dataTooltips`), by the pointer:  a text, or rich content
 *   (`{ title, rows?, list?, note? }`).
 */
export type GraphTooltip = (hit: GraphSelection) => TooltipContent | undefined

/** What's selected:  a node, an edge or a port, by `path` (a node's ids from the top, joined by `/`). */
export type GraphSelection = {
  kind: "node" | "edge" | "port"
  /** The item's own `id` (an edge without one:  `#<index>`). */
  id: string
  /**
   * Where it is:  the node's path (`cpu/alu`), the edge's graph path then `#` and its id (`cpu#e3`),
   * a port's node path then `:` and its id (`cpu/alu:a`).
   */
  path: string
}

////////////////
// ## Layout
////////////////

/** A point in the drawing's user units. */
export type GraphPoint = { readonly x: number; readonly y: number }

/** A port, placed:  absolute, on its node's side. */
export type GraphPlacedPort = GraphPoint & {
  readonly port: GraphPort
  readonly side: GraphPortSide
  /** Its node's path, then `:` and its id. */
  readonly path: string
}

/** A node, placed:  absolute user units, `x` / `y` its top left corner. */
export type GraphPlacedNode = {
  readonly node: GraphNode
  /** Its ids from the top, joined by `/`. */
  readonly path: string
  /** How deep it is:  `0` for the shown graph's own nodes. */
  readonly depth: number
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly ports: readonly GraphPlacedPort[]
  /** It has children (loaded or not). */
  readonly hasChildren: boolean
  /** It's open in place:  a container, its child graph drawn inside it. */
  readonly isOpen: boolean
  /** Its children are loading. */
  readonly isLoading?: boolean
}

/** An edge, placed:  absolute points, from its start to its end, drawn as a smooth path through them. */
export type GraphPlacedEdge = {
  readonly edge: GraphEdge
  /** Its id, `#<index>` without one. */
  readonly id: string
  /** Its graph's path (`""` at the top), then `#`, then its id. */
  readonly path: string
  /** The paths of what it joins:  a node's path, or a port's (`node:port`). */
  readonly fromPath: string
  readonly toPath: string
  readonly points: readonly GraphPoint[]
  /** Which side of its start it leaves from, and which side of its end it enters by. */
  readonly fromSide: GraphPortSide
  readonly toSide: GraphPortSide
  readonly depth: number
  /** Routed square through the gaps between layers and rows (never under a box):  drawn with rounded corners. */
  readonly routed?: boolean
  /** Where its label goes:  the middle of its longest run. */
  readonly labelAt?: GraphPoint
  /**
   * `bezier` (`engine` `layered`):  `points` are a start, then three per cubic (two handles and its end), drawn as
   * they are;  none:  as `routed` says.
   */
  readonly curve?: "bezier"
  /**
   * A piece of an edge cut at a group box's border:  `start`, from its start to the box's side;  `end`, from a box's
   * side to its end.  Its `id`, `path` and `edge` are the whole edge's;  only the piece between has its label.
   */
  readonly piece?: "start" | "end"
  /**
   * The arrowhead this line draws (its edge's `arrow`):  only on the line that reaches that end, so an edge cut at a
   * group box's border draws one, on the piece at its `to` (`end`) or its `from` (`start`).
   */
  readonly arrow?: GraphArrow
}

/** A group box, placed:  an open box behind its group's nodes, its header at the top. */
export type GraphPlacedGroup = {
  readonly id: string
  readonly label: string
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  /** How deep its graph is:  `0` for the shown graph. */
  readonly depth: number
}

/** A boundary pin:  an enclosing node's port, drawn on the graph's own edge (modal and drill views). */
export type GraphPlacedPin = GraphPoint & {
  readonly port: GraphPort
  readonly side: GraphPortSide
  readonly path: string
}

/** A graph laid out:  what `<ui-graph>` draws, every level flattened, in user units. */
export type GraphLayoutResult = {
  readonly width: number
  readonly height: number
  /** Every node, parents before their children. */
  readonly nodes: readonly GraphPlacedNode[]
  readonly edges: readonly GraphPlacedEdge[]
  /** The enclosing node's ports, at the top level's sides. */
  readonly pins: readonly GraphPlacedPin[]
  /** The group boxes, when nodes have `group`s, outermost first. */
  readonly groups: readonly GraphPlacedGroup[]
}

/** What `GraphLayout` is told besides the graph. */
export type GraphLayoutOptions = {
  metrics?: GraphMetrics
  /** A text's width in user units at `fontSize`;  default:  estimated from its length. */
  textWidth?: (text: string, fontSize: number) => number
  /** A node's text;  default:  its label, else its id. */
  label?: (node: GraphNode) => string
  /** The child graph of each node open in place, by path. */
  openChildren?: ReadonlyMap<string, GraphData>
  /** Paths of nodes whose children are loading. */
  loading?: ReadonlySet<string>
  /** The enclosing node's ports:  drawn as pins on the graph's sides. */
  boundary?: readonly GraphPort[]
  /** The shown graph's own path, `""` at the top:  what its nodes' paths start with. */
  prefix?: string
  /** How nodes are arranged:  `auto` and `groups`, in group boxes when they have a `group`;  `layers`, groups ignored. */
  arrange?: GraphArrangement
  /** Who lays each level of layers out (`GraphEngine`);  none:  `GraphLayout`'s own steps. */
  engine?: GraphEngine
}

/**
 * Who lays a graph's levels out, beyond `GraphLayout`'s own steps.
 * - `layered`:  each level of layers laid out as ELK's layered algorithm lays it out (`GraphLayered`:  its layers,
 *   order, Brandes-Köpf places and spline curves, seed 1), an open box's inside laid out first and the box fitted round
 *   it;  a group box too.
 */
export type GraphEngine = "layered"

/** Sizes the layout works in, in user units. */
export const GRAPH_METRICS = {
  fontSize: 12,
  portFontSize: 10,
  /** Estimated advance of one character, per font size. */
  charWidth: 0.6,
  paddingX: 12,
  nodeHeight: 32,
  minNodeWidth: 48,
  /** Space between ports along a side. */
  portSpacing: 18,
  /**
   * A closed box's room above its left and right ports:  its own header row (a name, a second line), which the
   * ports' names then never sit over;  `0`, the ports spread down the whole side.  A box whose side ports have no
   * `label` takes none:  with no names to keep clear, they spread down the whole side and the box stays its
   * `nodeHeight`.
   */
  portTop: 0,
  portRadius: 3.5,
  /**
   * An arrowhead's length (an edge's `arrow`);  its width is 0.8 of it.  A line shorter than 3 of them draws none.
   */
  arrowSize: 10,
  /** Space between layers. */
  layerGap: 56,
  /** Space between nodes in a layer. */
  nodeGap: 18,
  /** Space between rows, when nodes have a `row`. */
  rowGap: 40,
  /** A container's header (its label and toggle), and the padding round its child graph. */
  headerHeight: 26,
  containerPadding: 14,
  /** Room for the toggle button, right of a label. */
  toggleWidth: 18,
  margin: 24
} as const

export type GraphMetrics = { readonly [K in keyof typeof GRAPH_METRICS]: number }
