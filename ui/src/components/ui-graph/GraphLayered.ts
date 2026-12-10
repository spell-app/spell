import type { GraphPoint } from "./UIGraph.types"

/****************
 * ### `GraphLayered`
 * `GraphLayout`'s `engine` `layered`:  one graph laid out the way ELK's `layered` algorithm lays it out, with these
 * options (`SPLINES`, `NODES_AND_EDGES` model order, Brandes-Köpf, seed 1), so the same graph comes out with the same
 * layers, the same order and much the same picture.
 * - WRITTEN FRESH from ELK's published behaviour (its docs, and its output checked phase by phase), not from its code.
 * - The phases, per connected part of the graph, in ELK's order:
 *   1. the graph's own ports (`externals`) become boxes in a first and last layer of their own;  their lines turned
 *      to run left to right
 *   2. cycles broken greedily (Eades), the ties between equal candidates drawn from the seeded random numbers
 *   3. layers by network simplex (shortest lines in all), then balanced (a box with as many lines in as out moves to
 *      the emptiest layer it can)
 *   4. a dummy per layer a long line crosses;  each box's ports put on the side their lines go (in left, out right)
 *   5. each layer sorted by model order (the order boxes and lines were given), then crossings cut by barycentre
 *      sweeps:  seven tries, the first from the model order, the rest from random orders, the fewest crossings kept;
 *      then a greedy switch of neighbours on small graphs
 *   6. ports spread down their sides;  y by Brandes-Köpf (four alignments, balanced to the middle two)
 *   7. x by layer, each gap between layers as wide as the lines turning in it need (ELK's spline router:  a port's
 *      lines up and down share a run, runs that would cross take slots of their own)
 *   8. each line one cubic B-spline through its runs' control points, as cubic Béziers;  a short line between
 *      neighbours a single sloppy S, kept off the boxes beside it
 *   9. the parts packed (in rows;  with externals, parts fed from the left in a column on the left, and so on), padded
 *      and sized;  the externals moved out to the border, their lines' ends with them
 * - The random numbers are java.util.Random's published generator, so a seed gives the choices ELK's seed gives.
 * - Checked against ELK itself (elkjs 0.12) on six real levels of up to a few hundred boxes:  every box, port and curve
 *   point the same.
 * - Not done:  lines from a box to itself (dropped), ports on the top or bottom (taken as left or right).
 * - GENERIC:  numbers and ids in, positions and curves out.
 ****************/

// ## Inputs and outputs

export type LayeredSide = "west" | "east"

export type LayeredInput = {
  nodes: {
    id: string
    width: number
    height: number
    /** `fixed`:  it stays on its `side` (ELK's `FIXED_SIDE`), a line the wrong way taken round the box */
    ports: { id: string; side: LayeredSide; at?: number; fixed?: boolean }[]
    /** a box whose ports stay where they are (an open box, laid out first):  their sides, order and `at` (its y) */
    fixed?: boolean
    /** room at the top of its sides no port goes in (its header row, as ELK's `spacing.portsSurrounding` top) */
    portTop?: number
  }[]
  /** the graph's own ports, in order:  a `west` one feeds the graph from the left, an `east` one leaves on the right */
  externals: { id: string; side: LayeredSide }[]
  /** `node` missing:  one of the `externals`;  `port` missing:  the box itself */
  edges: { id: string; from: { node?: string; port?: string }; to: { node?: string; port?: string } }[]
  spacing?: Partial<LayeredSpacing>
  padding?: { top: number; left: number; bottom: number; right: number }
  /** the least size, padding included (an open box's header) */
  minWidth?: number
  minHeight?: number
  seed?: number
  /**
   * a layer far taller than the drawing is wide folded into several layers side by side, its boxes in model order,
   * so the drawing comes out about as wide as a screen (as ELK's layer-width bounds do);  off:  ELK's own layers
   */
  wrap?: boolean
  /** each phase's layers, by name, and once placed their boxes (tests, and checking against ELK's own trace) */
  trace?: (
    phase: string,
    layers: string[][],
    boxes?: { x: number; y: number; width: number; height: number }[][]
  ) => void
}

export type LayeredSpacing = {
  nodeNode: number
  nodeNodeBetweenLayers: number
  edgeEdge: number
  edgeNode: number
  edgeNodeBetweenLayers: number
  edgeEdgeBetweenLayers: number
  portPort: number
  component: number
}

export type LayeredResult = {
  width: number
  height: number
  /** each box's top left, and where each of its ports meets its lines (the graph's coordinates, as everything here) */
  nodes: Map<string, { x: number; y: number; ports: Map<string, { side: LayeredSide; x: number; y: number }> }>
  externals: Map<string, { side: LayeredSide; x: number; y: number }>
  /** per edge:  a start, then three points per cubic curve (two controls and its end) */
  edges: Map<string, GraphPoint[]>
  /** the boxes' ids, layer by layer, top to bottom (no dummies) */
  layers: string[][]
}

const SPACING: LayeredSpacing = {
  nodeNode: 20,
  nodeNodeBetweenLayers: 20,
  edgeEdge: 10,
  edgeNode: 10,
  edgeNodeBetweenLayers: 10,
  edgeEdgeBetweenLayers: 10,
  portPort: 10,
  component: 20
}

// ## The random numbers:  java.util.Random's published generator (48 bits, linear congruential)

export class LayeredRandom {
  private hi = 0
  private lo = 0
  constructor(seed: number | bigint) {
    this.setSeed(seed)
  }
  setSeed(seed: number | bigint) {
    const s = BigInt.asUintN(48, BigInt(seed) ^ 0x5deece66dn)
    this.hi = Number(s >> 24n)
    this.lo = Number(s & 0xffffffn)
  }
  next(bits: number): number {
    // state * 0x5DEECE66D + 0xB, mod 2^48, in two 24-bit halves (exact in doubles)
    const { hi, lo } = this
    const t = lo * 0xece66d + 0xb
    this.lo = t % 0x1000000
    this.hi = (hi * 0xece66d + lo * 0x5de + Math.floor(t / 0x1000000)) % 0x1000000
    return Math.floor((this.hi * 0x1000000 + this.lo) / 2 ** (48 - bits)) | 0
  }
  nextInt(n: number): number {
    if ((n & -n) === n) return Math.floor((n * this.next(31)) / 2 ** 31)
    let bits: number
    let value: number
    do {
      bits = this.next(31)
      value = bits % n
    } while (bits - value + (n - 1) > 0x7fffffff)
    return value
  }
  nextBoolean(): boolean {
    return this.next(1) !== 0
  }
  nextFloat(): number {
    return this.next(24) / 0x1000000
  }
  nextDouble(): number {
    return (this.next(26) * 2 ** 27 + this.next(27)) * 2 ** -53
  }
  nextLong(): bigint {
    const high = this.next(32)
    const low = this.next(32)
    return BigInt.asIntN(64, (BigInt(high) << 32n) + BigInt(low))
  }
}

// ## The graph while it's laid out

// sides, in ELK's order (their order sorts ports:  clockwise from the top left)
const NORTH = 1
const EAST = 2
const SOUTH = 3
const WEST = 4

type Kind = "normal" | "external" | "longEdge"

class LNode {
  ports: LPort[] = []
  layer = -1
  /** an index, per phase */
  id = 0
  /** its place in its layer, once ordered */
  index = 0
  x = 0
  y = 0
  modelOrder?: number
  /** `longEdge`:  the box and port a line going the wrong way leaves or meets it at (`invertPorts()`) */
  inverted?: LPort
  /** a box of a layer folded into several (`wrapTallLayers()`):  which fold, and its column in it */
  fold?: { id: number; column: number }
  /** room at the top of its sides no port goes in (`LayeredInput`'s `portTop`) */
  portTop = 0
  /** `external`:  a first or last layer of its own */
  constraint?: "first" | "last"
  /** the ports' sides are fixed (an open box, a dummy, an external);  `order`:  their order too */
  fixedSides = false
  fixedOrder = false
  /** `longEdge`:  the port its line ends at */
  longEdgeTarget?: LPort
  targetOrders?: Map<LNode, number>
  constructor(
    readonly kind: Kind,
    readonly origin: string,
    public width: number,
    public height: number
  ) {}
  addPort(side: number, origin?: string, at?: number, fixedSide = false): LPort {
    const port = new LPort(this, side, origin, at, fixedSide)
    this.ports.push(port)
    return port
  }
  /** each edge in, then each edge out, port by port */
  *connected(): Generator<LEdge> {
    for (const port of this.ports) {
      yield* port.incoming
      yield* port.outgoing
    }
  }
  *outgoing(): Generator<LEdge> {
    for (const port of this.ports) yield* port.outgoing
  }
  *incoming(): Generator<LEdge> {
    for (const port of this.ports) yield* port.incoming
  }
}

class LPort {
  incoming: LEdge[] = []
  outgoing: LEdge[] = []
  id = 0
  /** where its lines meet it, within its box, once placed */
  x = 0
  y = 0
  longEdgeTargetNode?: LNode | null
  constructor(
    readonly node: LNode,
    public side: number,
    readonly origin?: string,
    readonly at?: number,
    /** it stays on its side (`LayeredInput`'s port `fixed`) */
    readonly fixedSide = false
  ) {}
  get degree() {
    return this.incoming.length + this.outgoing.length
  }
}

class LEdge {
  source: LPort | null = null
  target: LPort | null = null
  reversed = false
  /** an edge to an external, set aside while the rest is layered:  the port it's put back on */
  hiddenOpposite?: LPort
  constructor(
    source: LPort,
    target: LPort,
    readonly modelOrder: number,
    readonly origin: string
  ) {
    this.setSource(source)
    this.setTarget(target)
  }
  setSource(port: LPort | null) {
    if (this.source) remove(this.source.outgoing, this)
    this.source = port
    port?.outgoing.push(this)
  }
  setTarget(port: LPort | null) {
    if (this.target) remove(this.target.incoming, this)
    this.target = port
    port?.incoming.push(this)
  }
  /** turned round:  each end moves to the end of its port's list */
  reverse() {
    const [source, target] = [this.source, this.target]
    this.setSource(null)
    this.setTarget(null)
    this.setSource(target)
    this.setTarget(source)
    this.reversed = !this.reversed
  }
  other(port: LPort): LPort {
    return this.source === port ? this.target! : this.source!
  }
}

function remove<T>(list: T[], item: T) {
  const index = list.indexOf(item)
  if (index >= 0) list.splice(index, 1)
}

/** A stable merge sort that compares as Java's (GWT's) does:  short runs by insertion, a run left as is when ordered. */
export function mergeSort<T>(list: T[], compare: (a: T, b: T) => number) {
  const temp = list.slice()
  const insertion = (array: T[], low: number, high: number) => {
    for (let i = low + 1; i < high; i++)
      for (let j = i; j > low && compare(array[j - 1], array[j]) > 0; j--) {
        const t = array[j]
        array[j] = array[j - 1]
        array[j - 1] = t
      }
  }
  const sort = (from: T[], to: T[], low: number, high: number, offset: number) => {
    if (high - low < 7) return insertion(to, low, high)
    const fromLow = low + offset
    const fromHigh = high + offset
    const fromMid = fromLow + ((fromHigh - fromLow) >> 1)
    sort(to, from, fromLow, fromMid, -offset)
    sort(to, from, fromMid, fromHigh, -offset)
    if (compare(from[fromMid - 1], from[fromMid]) <= 0) {
      let i = fromLow
      while (low < high) to[low++] = from[i++]
      return
    }
    let [a, top] = [fromLow, fromMid]
    while (low < high) {
      if (top >= fromHigh || (a < fromMid && compare(from[a], from[top]) <= 0)) to[low++] = from[a++]
      else to[low++] = from[top++]
    }
  }
  sort(temp, list, 0, list.length, 0)
}

/** Sorted in place by insertion (ELK's model order comparators aren't transitive:  the way they're applied counts). */
function insertionSort<T>(list: T[], compare: (a: T, b: T) => number) {
  for (let i = 1; i < list.length; i++) {
    const item = list[i]
    let j = i
    while (j > 0 && compare(list[j - 1], item) > 0) {
      list[j] = list[j - 1]
      j--
    }
    list[j] = item
  }
}

// ## 1. The graph, imported

type Graph = { nodes: LNode[]; edges: LEdge[] }

function importGraph(input: LayeredInput): Graph {
  const nodes: LNode[] = []
  const ports = new Map<string, LPort>()
  const byId = new Map<string, LNode>()
  for (const external of input.externals) {
    // a box of no width, as tall as a line (ELK's port size), its port at its middle
    const node = new LNode("external", external.id, 0, 1)
    node.constraint = external.side === "west" ? "first" : "last"
    node.fixedSides = node.fixedOrder = true
    ports.set(`:${external.id}`, node.addPort(external.side === "west" ? EAST : WEST, external.id))
    nodes.push(node)
  }
  input.nodes.forEach((each, index) => {
    const node = new LNode("normal", each.id, each.width, each.height)
    node.modelOrder = index
    node.fixedSides = node.fixedOrder = !!each.fixed
    node.portTop = each.portTop ?? 0
    for (const port of each.ports)
      ports.set(
        `${each.id}:${port.id}`,
        node.addPort(port.side === "west" ? WEST : EAST, port.id, port.at, !!port.fixed)
      )
    byId.set(each.id, node)
    nodes.push(node)
  })
  const edges: LEdge[] = []
  const portOf = (end: { node?: string; port?: string }, role: "from" | "to") => {
    if (end.node === undefined) return end.port === undefined ? undefined : ports.get(`:${end.port}`)
    if (end.port !== undefined) return ports.get(`${end.node}:${end.port}`)
    // a line to the box itself:  a port of its own, as ELK makes one
    return byId.get(end.node)?.addPort(byId.get(end.node)!.fixedSides ? (role === "from" ? EAST : WEST) : 0)
  }
  input.edges.forEach((each, index) => {
    const source = portOf(each.from, "from")
    const target = portOf(each.to, "to")
    if (!source || !target || source.node === target.node) return
    edges.push(new LEdge(source, target, index, each.id))
  })
  return { nodes, edges }
}

/** The connected parts, each in the order a depth-first walk from its first box reaches its boxes. */
function componentsOf(nodes: LNode[]): LNode[][] {
  const seen = new Set<LNode>()
  const parts: LNode[][] = []
  const walk = (node: LNode, part: LNode[]) => {
    if (seen.has(node)) return
    seen.add(node)
    part.push(node)
    for (const port of node.ports) {
      for (const edge of port.incoming) walk(edge.source!.node, part)
      for (const edge of port.outgoing) walk(edge.target!.node, part)
    }
  }
  for (const node of nodes)
    if (!seen.has(node)) {
      const part: LNode[] = []
      walk(node, part)
      parts.push(part)
    }
  return parts
}

// ## 2. Lines turned:  to and from the externals, then round cycles

function reverseExternalEdges(nodes: LNode[]) {
  for (const node of nodes) {
    if (!node.constraint) continue
    for (const port of [...node.ports]) {
      // a first-layer external only starts lines;  a last-layer one only ends them
      if (node.constraint === "last")
        for (const edge of [...port.outgoing]) if (!edge.target!.node.constraint) edge.reverse()
      if (node.constraint === "first")
        for (const edge of [...port.incoming]) if (!edge.source!.node.constraint) edge.reverse()
    }
  }
}

/** Eades' greedy cycle breaking:  sinks to the right, sources to the left, else the box most out than in (a tie:  a random one). */
function breakCycles(nodes: LNode[], random: LayeredRandom) {
  const indeg: number[] = []
  const outdeg: number[] = []
  const mark: number[] = []
  const sources: LNode[] = []
  const sinks: LNode[] = []
  nodes.forEach((node, index) => {
    node.id = index
    indeg[index] = outdeg[index] = mark[index] = 0
    for (const port of node.ports) {
      for (const edge of port.incoming) if (edge.source!.node !== node) indeg[index]++
      for (const edge of port.outgoing) if (edge.target!.node !== node) outdeg[index]++
    }
    if (outdeg[index] === 0) sinks.push(node)
    else if (indeg[index] === 0) sources.push(node)
  })
  const update = (node: LNode) => {
    for (const port of node.ports)
      for (const edge of [...port.incoming, ...port.outgoing]) {
        const other = edge.other(port)
        const end = other.node
        if (end === node || mark[end.id] !== 0) continue
        if (edge.target === other) {
          indeg[end.id]--
          if (indeg[end.id] <= 0 && outdeg[end.id] > 0) sources.push(end)
        } else {
          outdeg[end.id]--
          if (outdeg[end.id] <= 0 && indeg[end.id] > 0) sinks.push(end)
        }
      }
  }
  let left = 1
  let right = -1
  let unprocessed = nodes.length
  while (unprocessed > 0) {
    while (sinks.length) {
      const sink = sinks.shift()!
      mark[sink.id] = right--
      update(sink)
      unprocessed--
    }
    while (sources.length) {
      const source = sources.shift()!
      mark[source.id] = left++
      update(source)
      unprocessed--
    }
    if (unprocessed > 0) {
      let best = -Infinity
      let candidates: LNode[] = []
      for (const node of nodes) {
        if (mark[node.id] !== 0) continue
        const outflow = outdeg[node.id] - indeg[node.id]
        if (outflow >= best) {
          if (outflow > best) {
            candidates = []
            best = outflow
          }
          candidates.push(node)
        }
      }
      const chosen = candidates[random.nextInt(candidates.length)]
      mark[chosen.id] = left++
      update(chosen)
      unprocessed--
    }
  }
  const shift = nodes.length + 1
  for (let i = 0; i < nodes.length; i++) if (mark[i] < 0) mark[i] += shift
  for (const node of nodes)
    for (const port of [...node.ports])
      for (const edge of [...port.outgoing]) if (mark[node.id] > mark[edge.target!.node.id]) edge.reverse()
}

// ## 3. Layers:  network simplex

type NNode = {
  origin: LNode
  layer: number
  incoming: NEdge[]
  outgoing: NEdge[]
  id: number
  treeNode: boolean
  unknown: NEdge[]
}
type NEdge = { source: NNode; target: NNode; id: number; tree: boolean }

const connectedOf = (node: NNode) => [...node.incoming, ...node.outgoing]
const otherOf = (edge: NEdge, node: NNode) => (edge.source === node ? edge.target : edge.source)

/** Gansner et al.'s network simplex, as ELK runs it (every line weight 1, length at least 1), then balanced. */
function networkSimplex(nodes: NNode[], iterationLimit: number, previousCounts: number[] | undefined) {
  if (!nodes.length) return
  for (const node of nodes) node.layer = 0
  const removeSubtrees = nodes.length >= 40
  const stack: [NNode, NEdge][] = []
  if (removeSubtrees) {
    const leaves = nodes.filter((node) => connectedOf(node).length === 1)
    while (leaves.length) {
      const node = leaves.shift()!
      const connected = connectedOf(node)
      if (!connected.length) continue
      const edge = connected[0]
      const other = otherOf(edge, node)
      if (node.outgoing.length) remove(other.incoming, edge)
      else remove(other.outgoing, edge)
      if (connectedOf(other).length === 1) leaves.push(other)
      stack.unshift([node, edge])
      remove(nodes, node)
    }
  }
  // initialise
  for (const node of nodes) node.treeNode = false
  const sources: NNode[] = []
  const edges: NEdge[] = []
  nodes.forEach((node, index) => {
    node.id = index
    if (!node.incoming.length) sources.push(node)
    edges.push(...node.outgoing)
  })
  edges.forEach((edge, index) => {
    edge.id = index
    edge.tree = false
  })
  const cut: number[] = edges.map(() => 0)
  const visited: boolean[] = edges.map(() => false)
  const poId: number[] = nodes.map(() => 0)
  const lowestPoId: number[] = nodes.map(() => 0)
  const treeEdges = new Set<NEdge>()
  let postOrder = 1
  const postorder = (node: NNode): number => {
    let lowest = Infinity
    for (const edge of connectedOf(node))
      if (edge.tree && !visited[edge.id]) {
        visited[edge.id] = true
        lowest = Math.min(lowest, postorder(otherOf(edge, node)))
      }
    poId[node.id] = postOrder
    lowestPoId[node.id] = Math.min(lowest, postOrder++)
    return lowestPoId[node.id]
  }
  const inHead = (node: NNode, edge: NEdge) => {
    const { source, target } = edge
    const p = poId[node.id]
    if (lowestPoId[source.id] <= p && p <= poId[source.id] && lowestPoId[target.id] <= p && p <= poId[target.id])
      return !(poId[source.id] < poId[target.id])
    return poId[source.id] < poId[target.id]
  }
  const cutvalues = () => {
    const leafs: NNode[] = []
    for (const node of nodes) {
      node.unknown = connectedOf(node).filter((edge) => edge.tree)
      if (node.unknown.length === 1) leafs.push(node)
    }
    for (let node of leafs) {
      while (node.unknown.length === 1) {
        const determine = node.unknown[0]
        cut[determine.id] = 1
        const { source, target } = determine
        for (const edge of connectedOf(node)) {
          if (edge === determine) continue
          if (edge.tree) {
            if (source === edge.source || target === edge.target) cut[determine.id] -= cut[edge.id] - 1
            else cut[determine.id] += cut[edge.id] - 1
          } else if (node === source) cut[determine.id] += edge.source === node ? 1 : -1
          else cut[determine.id] += edge.source === node ? -1 : 1
        }
        remove(source.unknown, determine)
        remove(target.unknown, determine)
        node = source === node ? determine.target : determine.source
      }
    }
  }
  const tightTree = (node: NNode): number => {
    let count = 1
    node.treeNode = true
    for (const edge of connectedOf(node)) {
      if (visited[edge.id]) continue
      visited[edge.id] = true
      const other = otherOf(edge, node)
      if (edge.tree) count += tightTree(other)
      else if (!other.treeNode && edge.target.layer - edge.source.layer === 1) {
        edge.tree = true
        treeEdges.add(edge)
        count += tightTree(other)
      }
    }
    return count
  }
  // a feasible tree:  longest path from the sources, then tight edges grown into a spanning tree
  const incident = nodes.map((node) => node.incoming.length)
  const roots = [...sources]
  while (roots.length) {
    const node = roots.shift()!
    for (const edge of node.outgoing) {
      edge.target.layer = Math.max(edge.target.layer, node.layer + 1)
      if (--incident[edge.target.id] === 0) roots.push(edge.target)
    }
  }
  if (edges.length) {
    visited.fill(false)
    while (tightTree(nodes[0]) < nodes.length) {
      let minSlack = Infinity
      let chosen: NEdge | undefined
      for (const edge of edges)
        if (edge.source.treeNode !== edge.target.treeNode) {
          const slack = edge.target.layer - edge.source.layer - 1
          if (slack < minSlack) {
            minSlack = slack
            chosen = edge
          }
        }
      let slack = chosen!.target.layer - chosen!.source.layer - 1
      if (chosen!.target.treeNode) slack = -slack
      for (const node of nodes) if (node.treeNode) node.layer += slack
      visited.fill(false)
    }
    visited.fill(false)
    postorder(nodes[0])
    cutvalues()
  }
  const leaveEdge = () => {
    for (const edge of treeEdges) if (edge.tree && cut[edge.id] < -1e-10) return edge
    return undefined
  }
  let leave = leaveEdge()
  for (let iteration = 0; leave && iteration < iterationLimit; iteration++) {
    let enter: NEdge | undefined
    let best = Infinity
    for (const edge of edges)
      if (inHead(edge.source, leave) && !inHead(edge.target, leave)) {
        const slack = edge.target.layer - edge.source.layer - 1
        if (slack < best) {
          best = slack
          enter = edge
        }
      }
    leave.tree = false
    treeEdges.delete(leave)
    enter!.tree = true
    treeEdges.add(enter!)
    let delta = enter!.target.layer - enter!.source.layer - 1
    if (!inHead(enter!.target, leave)) delta = -delta
    for (const node of nodes) if (!inHead(node, leave)) node.layer += delta
    postOrder = 1
    visited.fill(false)
    postorder(nodes[0])
    cutvalues()
    leave = leaveEdge()
  }
  if (removeSubtrees)
    for (const [node, edge] of stack) {
      const placed = otherOf(edge, node)
      if (edge.target === node) {
        placed.outgoing.push(edge)
        node.layer = placed.layer + 1
      } else {
        placed.incoming.push(edge)
        node.layer = placed.layer - 1
      }
      nodes.push(node)
    }
  // normalised, then balanced:  a box with as many lines in as out moves to the emptiest layer its lines allow
  const lowest = Math.min(...nodes.map((node) => node.layer))
  const highest = Math.max(...nodes.map((node) => node.layer))
  const filling = new Array<number>(highest - lowest + 1).fill(0)
  for (const node of nodes) {
    node.layer -= lowest
    filling[node.layer]++
  }
  if (previousCounts)
    for (let i = 0; i < previousCounts.length && i < filling.length; i++) filling[i] += previousCounts[i]
  for (const node of nodes) {
    if (node.incoming.length !== node.outgoing.length) continue
    let minIn = Infinity
    let minOut = Infinity
    for (const edge of connectedOf(node)) {
      const span = edge.target.layer - edge.source.layer
      if (edge.target === node && span < minIn) minIn = span
      else if (span < minOut) minOut = span
    }
    if (minIn === Infinity) minIn = -1
    if (minOut === Infinity) minOut = -1
    let to = node.layer
    for (let i = node.layer - minIn + 1; i < node.layer + minOut; i++) if (filling[i] < filling[to]) to = i
    if (filling[to] < filling[node.layer]) {
      filling[node.layer]--
      filling[to]++
      node.layer = to
    }
  }
}

/** Layers for one part:  the externals set aside, network simplex on the rest (each connected piece, biggest first). */
function assignLayers(part: LNode[]): LNode[][] {
  const hidden: LNode[] = []
  const rest: LNode[] = []
  for (const node of part) {
    if (!node.constraint) {
      rest.push(node)
      continue
    }
    for (const port of node.ports)
      for (const edge of [...port.incoming, ...port.outgoing]) {
        const outgoing = edge.source!.node === node
        edge.hiddenOpposite = outgoing ? edge.target! : edge.source!
        if (outgoing) edge.setTarget(null)
        else edge.setSource(null)
        // the edge stays in the external's own list
        if (outgoing) edge.source = port
        else edge.target = port
      }
    hidden.push(node)
  }
  // connected pieces, biggest first (a piece bigger than the first so far goes in front)
  const seen = new Set<LNode>()
  const pieces: LNode[][] = []
  const walk = (node: LNode, piece: LNode[]) => {
    seen.add(node)
    piece.push(node)
    for (const port of node.ports)
      for (const edge of [...port.incoming, ...port.outgoing]) {
        if (!edge.source || !edge.target || edge.hiddenOpposite) continue
        const other = edge.other(port).node
        if (!seen.has(other)) walk(other, piece)
      }
  }
  for (const node of rest)
    if (!seen.has(node)) {
      const piece: LNode[] = []
      walk(node, piece)
      if (!pieces.length || pieces[0].length < piece.length) pieces.unshift(piece)
      else pieces.push(piece)
    }
  const layers: LNode[][] = []
  let previous: number[] | undefined
  for (const piece of pieces) {
    const nnodes = new Map<LNode, NNode>()
    const list: NNode[] = piece.map((origin) => {
      const node: NNode = { origin, layer: 0, incoming: [], outgoing: [], id: 0, treeNode: false, unknown: [] }
      nnodes.set(origin, node)
      return node
    })
    for (const origin of piece)
      for (const edge of origin.outgoing()) {
        if (edge.hiddenOpposite || edge.target!.node === origin) continue
        const nedge: NEdge = { source: nnodes.get(origin)!, target: nnodes.get(edge.target!.node)!, id: 0, tree: false }
        nedge.source.outgoing.push(nedge)
        nedge.target.incoming.push(nedge)
      }
    networkSimplex(list, 7 * 4 * Math.round(Math.sqrt(piece.length)), previous)
    for (const node of list) {
      while (layers.length <= node.layer) layers.push([])
      layers[node.layer].push(node.origin)
    }
    if (pieces.length > 1) previous = layers.map((layer) => layer.length)
  }
  // the externals, in a first and a last layer of their own, their lines put back
  const first = hidden.filter((node) => node.constraint === "first")
  const last = hidden.filter((node) => node.constraint === "last")
  for (const node of hidden)
    for (const port of node.ports)
      for (const edge of [...port.incoming, ...port.outgoing]) {
        const opposite = edge.hiddenOpposite
        if (!opposite) continue
        edge.hiddenOpposite = undefined
        if (edge.source === port) {
          edge.target = null
          edge.setTarget(opposite)
        } else {
          edge.source = null
          edge.setSource(opposite)
        }
      }
  if (first.length) layers.unshift(first)
  if (last.length) layers.push(last)
  const kept = layers.filter((layer) => layer.length)
  kept.forEach((layer, index) => layer.forEach((node) => (node.layer = index)))
  return kept
}

/** The height over width a drawing is folded towards:  a laptop's graph pane, about. */
const WRAP_ASPECT = 0.6
/** The fewest boxes in a layer that may be folded. */
const WRAP_LEAST = 6
/** A guess at the room between two layers, before the lines are routed. */
const WRAP_LAYER_GAP = 80

/**
 * A layer far taller than the drawing is wide (24 like parts side by side, all fed from one place) folded into `k`
 * layers next to each other, its boxes in model order down each, `k` the one bringing the drawing's height over width
 * nearest `WRAP_ASPECT`;  the layers after it move along.  Lines to and from the new layers run between their boxes,
 * as any long line does.  Never a first or last layer (the graph's own ports).
 */
function wrapTallLayers(layers: LNode[][], spacing: LayeredSpacing) {
  const heightOf = (layer: LNode[]) =>
    layer.reduce((sum, node) => sum + node.height, 0) + Math.max(0, layer.length - 1) * spacing.nodeNode
  const widthOf = (layer: LNode[]) => Math.max(0, ...layer.map((node) => node.width))
  for (let round = 0; round < 4; round++) {
    const width =
      layers.reduce((sum, layer) => sum + widthOf(layer), 0) + Math.max(0, layers.length - 1) * WRAP_LAYER_GAP
    const height = Math.max(0, ...layers.map(heightOf))
    if (!width || height <= width * WRAP_ASPECT * 1.5) return
    const index = layers.findIndex((layer) => heightOf(layer) === height)
    const layer = layers[index]
    if (layer.length < WRAP_LEAST || layer.some((node) => node.constraint)) return
    const step = widthOf(layer) + WRAP_LAYER_GAP
    let best = 1
    let bestScore = Infinity
    for (let k = 1; k <= Math.ceil(Math.sqrt(layer.length)); k++) {
      const score = Math.abs(Math.log(height / k / (width + (k - 1) * step) / WRAP_ASPECT))
      if (score < bestScore) [best, bestScore] = [k, score]
    }
    if (best === 1) return
    const sorted = [...layer].sort((a, b) => (a.modelOrder ?? 0) - (b.modelOrder ?? 0))
    const size = Math.ceil(sorted.length / best)
    const folded = Array.from({ length: best }, (_, k) => sorted.slice(k * size, (k + 1) * size)).filter(
      (each) => each.length
    )
    const id = round
    folded.forEach((column, c) => column.forEach((node) => (node.fold = { id, column: c })))
    layers.splice(index, 1, ...folded)
    layers.forEach((each, l) => each.forEach((node) => (node.layer = l)))
  }
}

// ## 4. Long lines split;  ports on their sides, in ELK's list order

function splitLongEdges(layers: LNode[][], dummies: LNode[]) {
  for (let index = 0; index < layers.length - 1; index++) {
    for (const node of layers[index])
      for (const port of node.ports)
        for (const edge of [...port.outgoing]) {
          const targetLayer = edge.target!.node.layer
          if (targetLayer === index || targetLayer === index + 1) continue
          // as tall as the line is thick
          const dummy = new LNode("longEdge", edge.origin, 0, 1)
          dummy.fixedSides = dummy.fixedOrder = true
          dummy.layer = index + 1
          dummy.longEdgeTarget = edge.target!.node.kind === "longEdge" ? edge.target!.node.longEdgeTarget : edge.target!
          layers[index + 1].push(dummy)
          dummies.push(dummy)
          const input = dummy.addPort(WEST)
          const output = dummy.addPort(EAST)
          const target = edge.target!
          edge.setTarget(input)
          const next = new LEdge(output, target, edge.modelOrder, edge.origin)
          next.reversed = edge.reversed
        }
  }
}

/**
 * A box's ports on the side their lines go, as ELK sides ports it was given no side for:  more out than in on the right,
 * else the left (so a port with no lines goes left);  a fixed box keeps its own, and so does a port fixed to its side.
 */
function assignPortSides(layers: LNode[][]) {
  for (const layer of layers)
    for (const node of layer) {
      if (node.fixedSides) continue
      for (const port of node.ports)
        if (!port.fixedSide) port.side = port.incoming.length - port.outgoing.length < 0 ? EAST : WEST
      node.fixedSides = true
    }
}

/**
 * A line into a right-hand port, or out of a left-hand one (a port with as many lines in as out stays on the left):
 * a dummy in the box's own layer takes it round, the line to the box then running within the layer.
 */
function invertPorts(layers: LNode[][], dummies: LNode[]) {
  for (const layer of layers) {
    const added: LNode[] = []
    for (const node of layer) {
      if (node.kind !== "normal") continue
      const make = (edge: LEdge, port: LPort, east: boolean) => {
        const dummy = new LNode("longEdge", edge.origin, 0, 0)
        dummy.fixedSides = dummy.fixedOrder = true
        dummy.layer = node.layer
        const input = dummy.addPort(WEST)
        const output = dummy.addPort(EAST)
        const target = east ? port : edge.target!
        edge.setTarget(input)
        const next = new LEdge(output, target, edge.modelOrder, edge.origin)
        next.reversed = edge.reversed
        dummy.longEdgeTarget = target.node.kind === "longEdge" ? target.node.longEdgeTarget : target
        dummy.inverted = port
        added.push(dummy)
        dummies.push(dummy)
      }
      for (const port of node.ports.filter((each) => each.side === EAST && each.incoming.length))
        for (const edge of [...port.incoming]) if (edge.source!.node !== node) make(edge, port, true)
      for (const port of node.ports.filter((each) => each.side === WEST && each.outgoing.length))
        for (const edge of [...port.outgoing]) if (edge.target!.node !== node) make(edge, port, false)
    }
    layer.push(...added)
  }
}

/**
 * A line going the wrong way round a box whose ports are where they are (an open box, a group box:  `at` given)
 * turns round the box's nearer end:  above it from a port in its top half, else below (I94:  a line back to the rack
 * before, from a box at the top of its rack to one at the top of the other, ran under the whole drawing).
 */
function turnAtNearerEnds(layers: LNode[][]) {
  for (const layer of layers) {
    const turning = layer.filter((node) => node.inverted?.at !== undefined && layer.includes(node.inverted.node))
    if (!turning.length) continue
    const rest = layer.filter((node) => !turning.includes(node))
    for (const dummy of turning) {
      const port = dummy.inverted!
      const box = port.node
      const above = port.at! < box.height / 2
      const at = rest.indexOf(box)
      rest.splice(above ? at : at + 1, 0, dummy)
    }
    layer.splice(0, layer.length, ...rest)
  }
}

/** Ports listed clockwise:  by side, the west ones from the bottom (ELK's range quirk kept:  it skips the last port). */
function sortPortLists(layers: LNode[][]) {
  for (const layer of layers)
    for (const node of layer) {
      const ports = node.ports
      if (node.fixedOrder && node.kind === "normal") {
        mergeSort(
          ports,
          (a, b) => a.side - b.side || (a.side === WEST ? (b.at ?? 0) - (a.at ?? 0) : (a.at ?? 0) - (b.at ?? 0))
        )
        continue
      }
      mergeSort(ports, (a, b) => a.side - b.side)
      if (ports.length <= 1) continue
      for (const side of [SOUTH, WEST]) {
        let low = 0
        while (low < ports.length - 1 && ports[low].side < side) low++
        let high = low
        if (ports[low].side < side + 1) high = ports.length - 1
        if (high <= low + 2) continue
        const n = (high - low) >> 1
        for (let i = 0; i < n; i++) {
          const t = ports[low + i]
          ports[low + i] = ports[high - i - 1]
          ports[high - i - 1] = t
        }
      }
    }
}

// ## 5. Order:  by model order, then by barycentre sweeps

/** The sets a non-transitive comparator keeps, so its answers stay consistent within one sort. */
class Associations<T> {
  bigger = new Map<T, Set<T>>()
  smaller = new Map<T, Set<T>>()
  /** ELK's checks, its quirk kept:  the fourth looks in the wrong set */
  known(a: T, b: T): number {
    const { bigger, smaller } = this
    if (bigger.has(a)) {
      if (bigger.get(a)!.has(b)) return 1
    } else bigger.set(a, new Set())
    if (bigger.has(b)) {
      if (bigger.get(b)!.has(a)) return -1
    } else bigger.set(b, new Set())
    if (smaller.has(a)) {
      if (smaller.get(a)!.has(b)) return -1
    } else smaller.set(a, new Set())
    if (smaller.has(b)) {
      if (bigger.get(b)!.has(a)) return 1
    } else smaller.set(b, new Set())
    return 0
  }
  update(big: T, small: T) {
    const set = (map: Map<T, Set<T>>, key: T) => map.get(key) ?? map.set(key, new Set()).get(key)!
    const bigBigger = set(this.bigger, big)
    const smallBigger = set(this.bigger, small)
    const bigSmaller = set(this.smaller, big)
    const smallSmaller = set(this.smaller, small)
    bigBigger.add(small)
    smallSmaller.add(big)
    for (const verySmall of smallBigger) {
      bigBigger.add(verySmall)
      const s = set(this.smaller, verySmall)
      s.add(big)
      for (const each of bigSmaller) s.add(each)
    }
    for (const veryBig of bigSmaller) {
      smallSmaller.add(veryBig)
      const s = set(this.bigger, veryBig)
      s.add(small)
      for (const each of smallBigger) s.add(each)
    }
  }
}

const MAX_INT = 2147483647

/** A box's place by model order:  boxes by the order given;  a dummy by its line's (ELK's NODES_AND_EDGES). */
function nodeComparator(previousLayer: LNode[]) {
  const known = new Associations<LNode>()
  const firstIn = (node: LNode) => node.ports.find((port) => port.incoming.length)
  const firstOut = (node: LNode) => node.ports.find((port) => port.outgoing.length)
  const edgeOrder = (node: LNode) => {
    const port = firstIn(node)
    return port ? port.incoming[0].modelOrder : MAX_INT
  }
  const sourcePort = (node: LNode) => {
    for (const port of node.ports)
      if (port.incoming.length && port.incoming[0].source!.node.layer === node.layer - 1)
        return port.incoming[0].source!
    return undefined
  }
  const helper = (n1: LNode, n2: LNode): number => {
    const ends = (dummy: LNode) => [firstIn(dummy)!.incoming[0].source!.node, firstOut(dummy)!.outgoing[0].target!.node]
    if (n1.kind === "longEdge" && n2.kind === "normal") {
      const [source, target] = ends(n1)
      if (source.layer !== n1.layer && target.layer !== n1.layer) return 0
      if (source === n2 || target === n2) {
        known.update(n1, n2)
        return 1
      }
      return compare(source, n2)
    }
    if (n1.kind === "normal" && n2.kind === "longEdge") {
      const [source, target] = ends(n2)
      if (source.layer !== n1.layer && target.layer !== n1.layer) return 0
      if (source === n1 || target === n1) {
        known.update(n2, n1)
        return -1
      }
      return compare(n1, source)
    }
    if (n1.kind === "longEdge" && n2.kind === "longEdge") {
      const reference = (dummy: LNode) => {
        const [source, target] = ends(dummy)
        return source.layer === dummy.layer ? source : target.layer === dummy.layer ? target : dummy
      }
      const [r1, r2] = [reference(n1), reference(n2)]
      return r1 === n1 && r2 === n2 ? 0 : compare(r1, r2)
    }
    return 0
  }
  const byEdges = (n1: LNode, n2: LNode) => {
    if (edgeOrder(n1) > edgeOrder(n2)) {
      known.update(n1, n2)
      return 1
    }
    known.update(n2, n1)
    return -1
  }
  const compare = (n1: LNode, n2: LNode): number => {
    const already = known.known(n1, n2)
    if (already) return already
    if (n1.modelOrder === undefined || n2.modelOrder === undefined) {
      const p1 = sourcePort(n1)
      const p2 = sourcePort(n2)
      if (p1 && p2) {
        const [a, b] = [p1.node, p2.node]
        if (a === b) {
          for (const port of a.ports) {
            if (port === p1) {
              known.update(n2, n1)
              return -1
            }
            if (port === p2) {
              known.update(n1, n2)
              return 1
            }
          }
          return byEdges(n1, n2)
        }
        for (const node of previousLayer) {
          if (node === a) {
            known.update(n2, n1)
            return -1
          }
          if (node === b) {
            known.update(n1, n2)
            return 1
          }
        }
      }
      if (!!p1 !== !!p2) {
        const helped = helper(n1, n2)
        if (helped) {
          if (helped > 0) known.update(n1, n2)
          else known.update(n2, n1)
          return helped
        }
        if (n1.modelOrder === undefined || n2.modelOrder === undefined) return byEdges(n1, n2)
      }
      if (!p1 && !p2) {
        const helped = helper(n1, n2)
        if (helped) {
          if (helped > 0) known.update(n1, n2)
          else known.update(n2, n1)
          return helped
        }
      }
    }
    if (n1.modelOrder !== undefined && n2.modelOrder !== undefined) {
      if (n1.modelOrder > n2.modelOrder) {
        known.update(n1, n2)
        return 1
      }
      known.update(n2, n1)
      return -1
    }
    known.update(n2, n1)
    return -1
  }
  return compare
}

/** The box (not a dummy) a port's first line ends at. */
function targetNodeOf(port: LPort): LNode | null {
  let edge = port.outgoing[0]
  let node: LNode
  do {
    node = edge.target!.node
    if (node.longEdgeTarget) return node.longEdgeTarget.node
    if (node.kind !== "normal") {
      const next = node.outgoing().next()
      if (next.done) return null
      edge = next.value
    }
  } while (node.kind !== "normal")
  return node
}

function targetOrdersOf(node: LNode): Map<LNode, number> {
  if (node.targetOrders) return node.targetOrders
  const orders = new Map<LNode, number>()
  for (const port of node.ports) {
    if (!port.outgoing.length) continue
    const target = targetNodeOf(port)
    port.longEdgeTargetNode = target
    if (!target) continue
    const edge = port.outgoing[0]
    if (!edge.reversed) orders.set(target, Math.min(edge.modelOrder, orders.get(target) ?? MAX_INT))
  }
  node.targetOrders = orders
  return orders
}

/** A box's ports by model order:  ins by where their lines come from, outs by their lines' order. */
function portComparator(previousLayer: LNode[], targetOrders: Map<LNode, number>) {
  const known = new Associations<LPort>()
  const update = (big: LPort, small: LPort, reverse: number) =>
    reverse < 0 ? known.update(small, big) : known.update(big, small)
  const inLayer = (layer: LNode[], a: LNode, b: LNode) => {
    for (const node of layer) {
      if (node === a) return -1
      if (node === b) return 1
    }
    return 0
  }
  return (p1: LPort, p2: LPort): number => {
    const already = known.known(p1, p2)
    if (already) return already
    if (p1.side !== p2.side) {
      const result = p1.side - p2.side
      if (result > 0) update(p1, p2, 1)
      else update(p2, p1, 1)
      return result
    }
    let reverse = 1
    if (p1.incoming.length && p2.incoming.length) {
      if (p1.side === WEST || p1.side === NORTH || p1.side === SOUTH) reverse = -reverse
      const s1 = p1.incoming[0].source!
      const s2 = p2.incoming[0].source!
      const [a, b] = [s1.node, s2.node]
      if (a === b)
        for (const port of a.ports) {
          if (port === s1) {
            update(p2, p1, reverse)
            return -reverse
          }
          if (port === s2) {
            update(p1, p2, reverse)
            return reverse
          }
        }
      if (a.kind === "longEdge" && b.kind === "longEdge" && a.layer === b.layer && a.layer === p1.node.layer) {
        const order = inLayer(previousLayer, a, b)
        if (order) {
          if (p1.side === EAST) reverse = -reverse
          if (order > 0) {
            update(p1, p2, reverse)
            return reverse
          }
          update(p2, p1, reverse)
          return -reverse
        }
      }
      const order = inLayer(previousLayer, a, b)
      if (order > 0) {
        update(p1, p2, reverse)
        return reverse
      }
      if (order < 0) {
        update(p2, p1, reverse)
        return -reverse
      }
    }
    if (p1.outgoing.length && p2.outgoing.length) {
      if (p1.side === WEST || p1.side === SOUTH) reverse = -reverse
      const t1 = p1.longEdgeTargetNode
      const t2 = p2.longEdgeTargetNode
      let o1 = p1.outgoing[0].modelOrder
      let o2 = p2.outgoing[0].modelOrder
      if (t1 && t1 === t2) {
        if (o1 > o2) {
          update(p1, p2, reverse)
          return reverse
        }
        update(p2, p1, reverse)
        return -reverse
      }
      if (t1 && targetOrders.has(t1)) o1 = targetOrders.get(t1)!
      if (t2 && targetOrders.has(t2)) o2 = targetOrders.get(t2)!
      if (o1 > o2) {
        update(p1, p2, reverse)
        return reverse
      }
      update(p2, p1, reverse)
      return -reverse
    }
    if (p1.incoming.length && p2.outgoing.length) {
      update(p1, p2, reverse)
      return 1
    }
    if (p1.outgoing.length && p2.incoming.length) {
      update(p2, p1, reverse)
      return -1
    }
    update(p2, p1, reverse)
    return -reverse
  }
}

function sortByModelOrder(layers: LNode[][]) {
  layers.forEach((layer, index) => {
    const previous = layers[Math.max(0, index - 1)]
    insertionSort(layer, nodeComparator(previous))
    for (const node of layer)
      if (!node.fixedOrder) mergeSort(node.ports, portComparator(previous, targetOrdersOf(node)))
    insertionSort(layer, nodeComparator(previous))
  })
}

// ### Crossings counted, as ELK counts them (a port with several lines counts as one hyperedge)

class CrossingCounter {
  /** a layer pair with a port of several lines:  counted by hyperedges */
  hyper: boolean[] = []
  private position: number[] = []
  constructor(order: LNode[][]) {
    order.forEach((layer, l) => {
      for (const node of layer)
        for (const port of node.ports)
          if (port.degree > 1) {
            if (port.side === EAST) this.hyper[l] = true
            else if (port.side === WEST && l > 0) this.hyper[l - 1] = true
          }
    })
  }
  count(order: LNode[][]): number {
    if (!order.length) return 0
    let crossings = this.inLayer(order[0], WEST) + this.inLayer(order[order.length - 1], EAST)
    for (let l = 0; l + 1 < order.length; l++) {
      crossings += this.hyper[l]
        ? this.hyperedges(order[l], order[l + 1]) + this.inLayer(order[l], EAST) + this.inLayer(order[l + 1], WEST)
        : this.between(order[l], order[l + 1])
    }
    return crossings
  }
  /** Lines within a layer on one side:  each crosses the lines leaving the ports it spans. */
  private inLayer(nodes: LNode[], side: number): number {
    const ports: LPort[] = []
    for (const node of nodes) {
      const on = sideOf(node, side)
      if (side === WEST) on.reverse()
      ports.push(...on)
    }
    ports.forEach((port, index) => (this.position[port.id] = index))
    return this.countOn(ports, true)
  }
  /** Lines between two layers:  ports numbered round the pair anticlockwise, crossings counted with a tree. */
  private between(left: LNode[], right: LNode[]): number {
    const ports: LPort[] = []
    const position = this.position
    for (const node of left) for (const port of node.ports) if (port.side === EAST) ports.push(port)
    for (let i = right.length - 1; i >= 0; i--)
      for (const port of right[i].ports) if (port.side === WEST) ports.push(port)
    ports.forEach((port, index) => (position[port.id] = index))
    return this.countOn(ports, false)
  }
  private countOn(ports: LPort[], inLayerOnly: boolean): number {
    const position = this.position
    const size = ports.length
    const sums = new Array<number>(size + 1).fill(0)
    const per = new Array<number>(size).fill(0)
    const rank = (index: number) => {
      let sum = 0
      for (let i = index; i > 0; i -= i & -i) sum += sums[i]
      return sum
    }
    const add = (index: number, by: number) => {
      per[index] += by
      for (let i = index + 1; i <= size; i += i & -i) sums[i] += by
    }
    let crossings = 0
    let total = 0
    for (const port of ports) {
      const at = position[port.id]
      if (per[at]) {
        total -= per[at]
        add(at, -per[at])
      }
      const ends: number[] = []
      let between = 0
      for (const edge of [...port.incoming, ...port.outgoing]) {
        if (inLayerOnly && edge.source!.node.layer !== edge.target!.node.layer) {
          between++
          continue
        }
        const end = position[edge.other(port).id]
        if (end > at) {
          crossings += rank(end)
          ends.unshift(end)
        }
      }
      crossings += total * between
      for (const end of ends) add(end, 1)
      total += ends.length
    }
    return crossings
  }
  private hyperedges(left: LNode[], right: LNode[]): number {
    const position = this.position
    let sources = 0
    for (const node of left)
      for (const port of node.ports)
        if (port.outgoing.some((edge) => edge.target!.node.layer !== node.layer)) position[port.id] = sources++
    let targets = 0
    for (const node of right) {
      let others = 0
      for (let i = node.ports.length - 1; i >= 0; i--) {
        const port = node.ports[i]
        if (port.incoming.some((edge) => edge.source!.node.layer !== node.layer)) position[port.id] = targets + others++
      }
      targets += others
    }
    type Hyperedge = {
      ports: LPort[]
      upperLeft: number
      lowerLeft: number
      upperRight: number
      lowerRight: number
      created: number
    }
    const of = new Map<LPort, Hyperedge>()
    const set = new Set<Hyperedge>()
    let created = 0
    const make = () =>
      ({ ports: [], upperLeft: 0, lowerLeft: 0, upperRight: 0, lowerRight: 0, created: created++ }) as Hyperedge
    for (const node of left)
      for (const source of node.ports)
        for (const edge of source.outgoing) {
          const target = edge.target!
          if (target.node.layer === node.layer) continue
          const a = of.get(source)
          const b = of.get(target)
          if (!a && !b) {
            const h = make()
            set.add(h)
            h.ports.push(source, target)
            of.set(source, h)
            of.set(target, h)
          } else if (!a) {
            b!.ports.push(source)
            of.set(source, b!)
          } else if (!b) {
            a.ports.push(target)
            of.set(target, a)
          } else if (a !== b) {
            for (const port of b.ports) of.set(port, a)
            a.ports.push(...b.ports)
            set.delete(b)
          }
        }
    const hyperedges = [...set]
    const leftLayer = left[0].layer
    for (const h of hyperedges) {
      h.upperLeft = sources
      h.upperRight = targets
      for (const port of h.ports) {
        const at = position[port.id]
        if (port.node.layer === leftLayer) {
          if (at < h.upperLeft) h.upperLeft = at
          if (at > h.lowerLeft) h.lowerLeft = at
        } else {
          if (at < h.upperRight) h.upperRight = at
          if (at > h.lowerRight) h.lowerRight = at
        }
      }
    }
    mergeSort(hyperedges, (a, b) => a.upperLeft - b.upperLeft || a.upperRight - b.upperRight || a.created - b.created)
    // inversions of the right ends, in that order
    let crossings = 0
    const seen: number[] = []
    for (const h of hyperedges) {
      for (const value of seen) if (value > h.upperRight) crossings++
      seen.push(h.upperRight)
    }
    for (const side of ["left", "right"] as const) {
      type Corner = { h: Hyperedge; at: number; opposite: number; upper: boolean }
      const corners: Corner[] = []
      for (const h of hyperedges) {
        const [upper, lower] = side === "left" ? [h.upperLeft, h.lowerLeft] : [h.upperRight, h.lowerRight]
        corners.push({ h, at: upper, opposite: lower, upper: true }, { h, at: lower, opposite: upper, upper: false })
      }
      mergeSort(
        corners,
        (a, b) =>
          a.at - b.at ||
          a.opposite - b.opposite ||
          a.h.created - b.h.created ||
          (a.upper === b.upper ? 0 : a.upper ? -1 : 1)
      )
      let open = 0
      for (const corner of corners)
        if (corner.upper) open++
        else crossings += --open
    }
    return crossings
  }
}

// ### Barycentre sweeps

type Snapshot = { nodes: LNode[][]; ports: LPort[][][] }
const snapshot = (order: LNode[][]): Snapshot => ({
  nodes: order.map((layer) => [...layer]),
  ports: order.map((layer) => layer.map((node) => [...node.ports]))
})
function restore(order: LNode[][], saved: Snapshot) {
  saved.nodes.forEach((layer, l) => {
    order[l] = [...layer]
    layer.forEach((node, n) => (node.ports = [...saved.ports[l][n]]))
  })
}

const sideOf = (node: LNode, side: number) => node.ports.filter((port) => port.side === side)

/** ELK's layer sweep:  seven tries (the first from the model order), the fewest crossings kept. */
function sweepCrossings(order: LNode[][], random: LayeredRandom) {
  const seed = random.nextLong()
  const nodeRelative = random.nextBoolean()
  let portCount = 0
  const positions: number[][] = []
  order.forEach((layer, l) => {
    positions[l] = []
    layer.forEach((node, n) => {
      node.id = n
      node.layer = l
      positions[l][n] = n
      for (const port of node.ports) port.id = portCount++
    })
  })
  const ranks = new Array<number>(portCount).fill(0)
  const portBary = new Array<number>(portCount).fill(0)
  const counter = new CrossingCounter(order)
  type State = { degree: number; summed: number; barycenter: number | null; visited: boolean }
  const states: State[][] = order.map((layer) =>
    layer.map(() => ({ degree: 0, summed: 0, barycenter: null, visited: false }))
  )
  const stateOf = (node: LNode) => states[node.layer][node.id]

  const portRanks = (layer: LNode[], input: boolean) => {
    let sum = 0
    for (const node of layer) {
      const typed = node.ports.filter((port) => (input ? port.incoming.length : port.outgoing.length))
      if (nodeRelative) {
        const incr = 1 / (typed.length + 1)
        if (input) {
          const north = typed.filter((port) => port.side === NORTH).length
          let northPos = sum + north * incr
          let rest = sum + 1 - incr
          for (const port of typed)
            if (port.side === NORTH) {
              ranks[port.id] = northPos
              northPos -= incr
            } else {
              ranks[port.id] = rest
              rest -= incr
            }
        } else {
          let pos = sum + incr
          for (const port of typed) {
            ranks[port.id] = pos
            pos += incr
          }
        }
        sum += 1
      } else {
        if (input) {
          const north = typed.filter((port) => port.side === NORTH).length
          let northPos = sum + north
          let rest = sum + typed.length
          for (const port of typed) ranks[port.id] = port.side === NORTH ? northPos-- : rest--
        } else {
          let pos = sum
          for (const port of typed) ranks[port.id] = ++pos
        }
        sum += typed.length
      }
    }
  }
  const distributePorts = (node: LNode, side: number) => {
    if (node.fixedOrder) return
    for (const s of [side, SOUTH, NORTH]) {
      let min = 0
      let max = 0
      const inLayer: LPort[] = []
      for (const port of sideOf(node, s)) {
        let sum = 0
        if ([...port.outgoing, ...port.incoming].some((edge) => edge.other(port).node.layer === node.layer)) {
          inLayer.push(port)
          continue
        }
        for (const edge of port.outgoing) sum += ranks[edge.target!.id]
        for (const edge of port.incoming) sum -= ranks[edge.source!.id]
        if (port.degree > 0) {
          portBary[port.id] = sum / port.degree
          min = Math.min(min, portBary[port.id])
          max = Math.max(max, portBary[port.id])
        }
      }
      const at = positions[node.layer][node.id] + 1
      const size = order[node.layer].length + 1
      for (const port of inLayer) {
        let sum = 0
        let count = 0
        for (const edge of [...port.incoming, ...port.outgoing]) {
          const other = edge.other(port).node
          if (other.layer === node.layer) {
            sum += positions[other.layer][other.id] + 1
            count++
          }
        }
        const bary = sum / count
        if (port.side === EAST) portBary[port.id] = bary < at ? min - bary : max + (size - bary)
        else if (port.side === WEST) portBary[port.id] = bary < at ? max + bary : min - (size - bary)
      }
    }
    mergeSort(node.ports, (a, b) => {
      if (a.side !== b.side) return a.side - b.side
      const [x, y] = [portBary[a.id], portBary[b.id]]
      return x === 0 && y === 0 ? 0 : x === 0 ? -1 : y === 0 ? 1 : x < y ? -1 : x > y ? 1 : 0
    })
  }
  const distributeWhileSweeping = (index: number, forward: boolean) => {
    order[index].forEach((node, i) => (positions[node.layer][node.id] = i))
    const free = order[index]
    const side = forward ? WEST : EAST
    if (forward ? index !== 0 : index !== order.length - 1) {
      const fixed = order[forward ? index - 1 : index + 1]
      portRanks(fixed, !forward)
      for (const node of free) distributePorts(node, side)
      portRanks(free, forward)
      for (const node of fixed) distributePorts(node, forward ? EAST : WEST)
    } else for (const node of free) distributePorts(node, side)
  }
  const barycenter = (node: LNode, forward: boolean) => {
    const state = stateOf(node)
    if (state.visited) return
    state.visited = true
    state.degree = 0
    state.summed = 0
    state.barycenter = null
    for (const port of node.ports)
      for (const edge of forward ? port.incoming : port.outgoing) {
        const fixed = forward ? edge.source! : edge.target!
        if (fixed.node.layer === node.layer) {
          if (fixed.node !== node) {
            barycenter(fixed.node, forward)
            state.degree += stateOf(fixed.node).degree
            state.summed += stateOf(fixed.node).summed
          }
        } else {
          state.summed += ranks[fixed.id]
          state.degree++
        }
      }
    if (state.degree > 0) {
      state.summed += random.next(24) * 2 ** -24 * 0.07000000029802322 - 0.03500000014901161
      state.barycenter = state.summed / state.degree
    }
  }
  const byBarycenter = (a: LNode, b: LNode) => {
    const [x, y] = [stateOf(a).barycenter, stateOf(b).barycenter]
    if (x !== null && y !== null) return x < y ? -1 : x > y ? 1 : 0
    return x !== null ? -1 : y !== null ? 1 : 0
  }
  const minimise = (index: number, forward: boolean, firstSweep: boolean) => {
    if (index !== (forward ? 0 : order.length - 1)) portRanks(order[index - (forward ? 1 : -1)], !forward)
    const nodes = [...order[index]]
    const preOrdered = !firstSweep || nodes[0].kind === "external"
    for (const node of nodes) stateOf(node).visited = false
    for (const node of nodes) barycenter(node, forward)
    if (preOrdered) {
      let last = -1
      nodes.forEach((node, i) => {
        const state = stateOf(node)
        if (state.barycenter === null) {
          let next = last + 1
          for (let j = i + 1; j < nodes.length; j++) {
            const known = stateOf(nodes[j]).barycenter
            if (known !== null) {
              next = known
              break
            }
          }
          state.barycenter = state.summed = (last + next) / 2
          state.degree = 1
        }
        last = state.barycenter
      })
    } else {
      let max = 0
      for (const node of nodes) if (stateOf(node).barycenter !== null) max = Math.max(max, stateOf(node).barycenter!)
      max += 2
      for (const node of nodes) {
        const state = stateOf(node)
        if (state.barycenter === null) {
          state.barycenter = state.summed = random.next(24) * 2 ** -24 * max - 1
          state.degree = 1
        }
      }
    }
    if (nodes.length > 1) mergeSort(nodes, byBarycenter)
    order[index] = nodes
  }
  const randomiseFirst = (forward: boolean) => {
    const index = forward ? 0 : order.length - 1
    const nodes = [...order[index]]
    for (const node of nodes) {
      const state = stateOf(node)
      state.barycenter = state.summed = random.nextDouble()
      state.degree = 1
    }
    if (nodes.length > 1) mergeSort(nodes, byBarycenter)
    order[index] = nodes
  }
  // ELK means to give the model order two tries, but its two flags share one key:  it gets one
  let initialTry = true
  let changed = false
  let currentBest: Snapshot | undefined
  const sweep = (forward: boolean, firstSweep: boolean) => {
    const start = forward ? 0 : order.length - 1
    distributeWhileSweeping(start, forward)
    for (let i = forward ? 1 : order.length - 2; forward ? i < order.length : i >= 0; i += forward ? 1 : -1) {
      minimise(i, forward, firstSweep && !initialTry)
      distributeWhileSweeping(i, forward)
    }
    changed = true
  }
  const count = () => counter.count(order)
  const once = (): number => {
    let forward = random.nextBoolean()
    const initial = count()
    if (initial === 0 && initialTry) return 0
    if (!initialTry) randomiseFirst(forward)
    else forward = true
    sweep(forward, true)
    initialTry = false
    let crossings = count()
    let old: number
    do {
      if (changed) currentBest = snapshot(order)
      if (crossings === 0) return 0
      forward = !forward
      old = crossings
      sweep(forward, false)
      crossings = count()
    } while (old > crossings)
    return old
  }
  random.setSeed(seed)
  let best = Infinity
  let bestOrder: Snapshot | undefined
  for (let i = 0; i < 7; i++) {
    const crossings = once()
    if (crossings < best) {
      best = crossings
      if (changed && currentBest) bestOrder = currentBest
      if (best === 0) break
    }
  }
  if (bestOrder) restore(order, bestOrder)
}

/** ELK's greedy switch, on small graphs:  neighbours in a layer swapped while that crosses fewer lines, both sides. */
function greedySwitch(order: LNode[][], random: LayeredRandom) {
  random.nextLong()
  order.forEach((layer, l) => layer.forEach((node, n) => ((node.layer = l), (node.id = n))))
  // where each port is, top to bottom, on the side facing the layer `facing` of it
  const rankIn = (layer: LNode[], side: number) => {
    const at = new Map<LPort, number>()
    let i = 0
    for (const node of layer) {
      const ports = sideOf(node, side)
      if (side === WEST) ports.reverse()
      for (const port of ports) at.set(port, i++)
    }
    return at
  }
  const endsOf = (node: LNode, side: number) => {
    const ends: LPort[] = []
    for (const port of sideOf(node, side))
      for (const edge of [...port.incoming, ...port.outgoing]) ends.push(edge.other(port))
    return ends
  }
  const crossingsBetween = (index: number, upper: LNode, lower: LNode) => {
    let crossings = 0
    for (const [side, facing] of [
      [WEST, index - 1],
      [EAST, index + 1]
    ] as const) {
      if (facing < 0 || facing >= order.length) continue
      const at = rankIn(order[facing], side === WEST ? EAST : WEST)
      const lowerEnds = endsOf(lower, side).map((port) => at.get(port) ?? 0)
      for (const port of endsOf(upper, side)) {
        const a = at.get(port) ?? 0
        for (const b of lowerEnds) if (a > b) crossings++
      }
    }
    return crossings
  }
  const sweepLayer = (index: number) => {
    let switched = false
    const layer = order[index]
    for (let i = 0; i + 1 < layer.length; i++)
      if (crossingsBetween(index, layer[i], layer[i + 1]) > crossingsBetween(index, layer[i + 1], layer[i])) {
        ;[layer[i], layer[i + 1]] = [layer[i + 1], layer[i]]
        switched = true
      }
    return switched
  }
  const untilSettled = (index: number) => {
    let improved = false
    while (sweepLayer(index)) improved = true
    return improved
  }
  const distribute = (index: number, forward: boolean) => {
    if (forward ? index === 0 : index === order.length - 1) return false
    const side = forward ? WEST : EAST
    const at = rankIn(order[forward ? index - 1 : index + 1], forward ? EAST : WEST)
    let improved = false
    for (const node of order[index]) {
      if (node.fixedOrder) continue
      const ports = sideOf(node, side)
      if (side === WEST) ports.reverse()
      const cross = (upper: LPort, lower: LPort) => {
        let n = 0
        for (const e of [...upper.incoming, ...upper.outgoing])
          for (const f of [...lower.incoming, ...lower.outgoing])
            if ((at.get(e.other(upper)) ?? 0) > (at.get(f.other(lower)) ?? 0)) n++
        return n
      }
      let again = true
      while (again) {
        again = false
        for (let i = 0; i + 1 < ports.length; i++)
          if (cross(ports[i], ports[i + 1]) > cross(ports[i + 1], ports[i])) {
            ;[ports[i], ports[i + 1]] = [ports[i + 1], ports[i]]
            again = improved = true
          }
      }
      // written back in list order (west ports listed from the bottom)
      const listed = side === WEST ? [...ports].reverse() : ports
      let k = 0
      node.ports = node.ports.map((port) => (port.side === side ? listed[k++] : port))
    }
    return improved
  }
  let forward = random.nextBoolean()
  let improved = true
  while (improved) {
    improved = sweepLayer(forward ? 0 : order.length - 1)
    improved = distribute(forward ? 0 : order.length - 1, forward) || improved
    for (let i = forward ? 1 : order.length - 2; forward ? i < order.length : i >= 0; i += forward ? 1 : -1) {
      improved = untilSettled(i) || improved
      improved = distribute(i, forward) || improved
    }
    forward = !forward
  }
}

// ## The phases, per part

const nameOf = (node: LNode) => {
  if (node.kind === "normal") return node.origin
  for (const port of node.ports)
    for (const edge of [...port.incoming, ...port.outgoing])
      return `${node.kind === "external" ? "ext" : "long_edge"}:${edge.origin}`
  return node.origin
}

type Part = {
  layers: LNode[][]
  dummies: LNode[]
  externals: Set<number>
  routed?: Routed
  curves?: Map<LEdge, Point[]>
}

function orderPart(
  part: LNode[],
  random: LayeredRandom,
  greedy: boolean,
  trace?: LayeredInput["trace"],
  wrap?: LayeredSpacing
): Part {
  const show = (phase: string, layers: LNode[][]) =>
    trace?.(
      phase,
      layers.map((layer) => layer.map(nameOf))
    )
  reverseExternalEdges(part)
  breakCycles(part, random)
  const layers = assignLayers(part)
  if (wrap) wrapTallLayers(layers, wrap)
  show("layers", layers)
  const dummies: LNode[] = []
  splitLongEdges(layers, dummies)
  show("LongEdgeSplitter", layers)
  assignPortSides(layers)
  invertPorts(layers, dummies)
  show("InvertedPortProcessor", layers)
  sortPortLists(layers)
  sortByModelOrder(layers)
  show("SortByInputModelProcessor", layers)
  const single = layers.length === 1 && layers[0].length === 1
  if (single) show("LayerSweepCrossingMinimizer", layers)
  if (layers.length && !single) {
    sweepCrossings(layers, random)
    show("LayerSweepCrossingMinimizer", layers)
    if (greedy) {
      greedySwitch(layers, random)
      show("GreedySwitch", layers)
    }
  }
  turnAtNearerEnds(layers)
  layers.forEach((layer, l) => layer.forEach((node, n) => ((node.layer = l), (node.id = n))))
  const externals = new Set<number>()
  for (const node of part) if (node.kind === "external") externals.add(node.constraint === "first" ? WEST : EAST)
  return { layers, dummies, externals }
}

/** One graph laid out as ELK's `layered` would. */
export function layoutLayered(input: LayeredInput): LayeredResult {
  const spacing = { ...SPACING, ...input.spacing }
  const graph = importGraph(input)
  const random = new LayeredRandom(input.seed ?? 1)
  const greedy = 40 > graph.nodes.length
  // each part laid out in full before the next (ELK's order:  the random numbers run on from one to the next)
  const parts = componentsOf(graph.nodes).map((nodes) => {
    const part = orderPart(nodes, random, greedy, input.trace, input.wrap ? spacing : undefined)
    placePart(part, spacing, random, input.trace)
    return part
  })
  return placeParts(input, graph, parts, spacing)
}

// ## 6. Places:  ports on their boxes, then y by Brandes-Köpf

/**
 * Each port where its lines meet it, as ELK places ports of size 1:  a side's ports spread evenly down it, in list order
 * (clockwise:  the right side top down, the left bottom up);  a fixed box keeps its own, a dummy's sit at its top.
 */
function placePorts(layers: LNode[][]) {
  for (const layer of layers)
    for (const node of layer) {
      if (node.kind === "external") {
        for (const port of node.ports) [port.x, port.y] = [0, node.height / 2]
        continue
      }
      if (node.kind === "longEdge") {
        for (const port of node.ports) [port.x, port.y] = [0, 0]
        continue
      }
      for (const side of [EAST, WEST]) {
        const ports = node.ports.filter((port) => port.side === side)
        if (side === WEST) ports.reverse()
        const top = node.portTop
        const gap = (node.height - top - ports.length) / (ports.length + 1)
        ports.forEach((port, index) => {
          // a port is a unit square outside the box, its lines meeting its outer side
          port.x = side === EAST ? node.width + 1 : -1
          port.y = node.fixedOrder && port.at !== undefined ? port.at : top + gap * (index + 1) + index + 0.5
        })
      }
    }
}

type Neighbor = { node: LNode; edge: LEdge }

type Spacings = { vertical: (a: LNode, b: LNode) => number; nodeNode: number }

function spacingsOf(spacing: LayeredSpacing): Spacings {
  // ELK's table, by the two boxes' kinds
  const table: Record<string, number> = {
    "normal normal": spacing.nodeNode,
    "normal longEdge": spacing.edgeNode,
    "normal external": spacing.edgeNode,
    "longEdge longEdge": spacing.edgeEdge,
    "longEdge external": spacing.edgeEdge,
    "external external": spacing.portPort
  }
  return {
    vertical: (a, b) => table[`${a.kind} ${b.kind}`] ?? table[`${b.kind} ${a.kind}`],
    nodeNode: spacing.nodeNode
  }
}

/** One of Brandes-Köpf's four layouts:  blocks aligned rightwards or leftwards, packed downwards or upwards. */
class Aligned {
  root: LNode[] = []
  align: LNode[] = []
  innerShift: number[] = []
  blockSize: number[] = []
  sink: LNode[] = []
  shift: number[] = []
  y: (number | null)[] = []
  /** blocks a straightened line already uses;  blocks of dummies only */
  su: boolean[] = []
  od: boolean[] = []
  constructor(
    count: number,
    readonly down: boolean,
    readonly right: boolean
  ) {
    this.su = new Array(count).fill(false)
    this.od = new Array(count).fill(true)
    this.y = new Array(count).fill(null)
  }
  /** the span its boxes take, top of the highest to bottom of the lowest block */
  size(layers: LNode[][]): number {
    let min = Infinity
    let max = -Infinity
    for (const layer of layers)
      for (const node of layer) {
        const y = this.y[node.id]!
        min = Math.min(min, y)
        max = Math.max(max, y + this.blockSize[this.root[node.id].id])
      }
    return max - min
  }
}

/** The vertical places, as ELK's `BKNodePlacer` (balanced, its straightening of lines between blocks on). */
function placeVertically(layers: LNode[][], spacings: Spacings) {
  let count = 0
  layers.forEach((layer, l) =>
    layer.forEach((node, index) => {
      node.id = count++
      node.layer = l
      node.index = index
    })
  )
  // neighbours left and right:  the boxes in the next layers each line goes to, in their layer's order
  const lefts: Neighbor[][] = []
  const rights: Neighbor[][] = []
  for (const layer of layers)
    for (const node of layer) {
      const left: Neighbor[] = []
      const right: Neighbor[] = []
      for (const edge of node.incoming())
        if (edge.source!.node.layer !== node.layer) left.push({ node: edge.source!.node, edge })
      for (const edge of node.outgoing())
        if (edge.target!.node.layer !== node.layer) right.push({ node: edge.target!.node, edge })
      mergeSort(left, (a, b) => Math.sign(a.node.index - b.node.index))
      mergeSort(right, (a, b) => Math.sign(a.node.index - b.node.index))
      lefts[node.id] = left
      rights[node.id] = right
    }
  const marked = markConflicts(layers, lefts)
  const layouts = [
    new Aligned(count, true, true),
    new Aligned(count, false, true),
    new Aligned(count, true, false),
    new Aligned(count, false, false)
  ]
  for (const bal of layouts) {
    alignVertically(layers, bal, lefts, rights, marked)
    shiftInsideBlocks(layers, bal)
  }
  for (const bal of layouts) compact(layers, bal, spacings)
  let chosen: { y: number[]; innerShift: number[] } | undefined
  const balanced = balance(layers, layouts, count)
  if (fitsOrder(layers, balanced)) chosen = balanced
  if (!chosen) {
    let size = Infinity
    for (const bal of layouts) {
      const layout = { y: bal.y as number[], innerShift: bal.innerShift }
      if (fitsOrder(layers, layout) && (!chosen || size > bal.size(layers))) {
        chosen = layout
        size = bal.size(layers)
      }
    }
  }
  chosen ??= { y: layouts[0].y as number[], innerShift: layouts[0].innerShift }
  for (const layer of layers) for (const node of layer) node.y = chosen.y[node.id] + chosen.innerShift[node.id]
}

/** A dummy whose line comes from a dummy in the layer before:  part of a long line's inner run. */
const innerSegment = (node: LNode) =>
  node.kind === "longEdge" &&
  [...node.incoming()].some(
    (edge) => edge.source!.node.kind === "longEdge" && edge.source!.node.layer === node.layer - 1
  )

/** Type-1 conflicts:  a short line crossing a long line's inner run is marked, so the long line stays straight. */
function markConflicts(layers: LNode[][], lefts: Neighbor[][]): Set<LEdge> {
  const marked = new Set<LEdge>()
  for (let i = 1; i < layers.length - 1; i++) {
    const layer = layers[i + 1]
    let k0 = 0
    let l = 0
    for (let l1 = 0; l1 < layer.length; l1++) {
      const inner = innerSegment(layer[l1])
      if (l1 !== layer.length - 1 && !inner) continue
      const k1 = inner ? lefts[layer[l1].id][0].node.index : layers[i].length - 1
      for (; l <= l1; l++) {
        const node = layer[l]
        if (innerSegment(node)) continue
        for (const { node: upper, edge } of lefts[node.id]) if (upper.index < k0 || upper.index > k1) marked.add(edge)
      }
      k0 = k1
    }
  }
  return marked
}

/** Blocks:  each box joined to its median neighbour, unless that line is marked or crosses one already joined. */
function alignVertically(
  layers: LNode[][],
  bal: Aligned,
  lefts: Neighbor[][],
  rights: Neighbor[][],
  marked: Set<LEdge>
) {
  for (const layer of layers)
    for (const node of layer) {
      bal.root[node.id] = bal.align[node.id] = node
      bal.innerShift[node.id] = 0
    }
  for (const layer of bal.right ? layers : [...layers].reverse()) {
    let r = bal.down ? -1 : MAX_INT
    for (const node of bal.down ? layer : [...layer].reverse()) {
      const neighbors = bal.right ? lefts[node.id] : rights[node.id]
      if (!neighbors.length) continue
      const d = neighbors.length
      const low = Math.floor((d + 1) / 2) - 1
      const high = Math.ceil((d + 1) / 2) - 1
      for (let m = bal.down ? low : high; bal.down ? m <= high : m >= low; m += bal.down ? 1 : -1) {
        if (bal.align[node.id] !== node) continue
        const { node: u, edge } = neighbors[m]
        if (marked.has(edge) || !(bal.down ? r < u.index : r > u.index)) continue
        bal.align[u.id] = node
        bal.root[node.id] = bal.root[u.id]
        bal.align[node.id] = bal.root[node.id]
        const root = bal.root[node.id].id
        bal.od[root] = bal.od[root] && node.kind === "longEdge"
        r = u.index
      }
    }
  }
}

/** The line joining two boxes in a block (the first of either's lines that reaches the other). */
function edgeBetween(a: LNode, b: LNode): LEdge {
  for (const edge of a.connected()) if (edge.target!.node === b || edge.source!.node === b) return edge
  throw new Error("no line between a block's boxes")
}

/** Within each block, each box shifted so the lines joining them run straight;  the block's size. */
function shiftInsideBlocks(layers: LNode[][], bal: Aligned) {
  const roots: LNode[] = []
  for (const layer of layers) for (const node of layer) if (bal.root[node.id] === node) roots.push(node)
  // ELK visits blocks by their first box, layer by layer
  const seen = new Set<LNode>()
  for (const layer of layers)
    for (const node of layer) {
      const root = bal.root[node.id]
      if (seen.has(root)) continue
      seen.add(root)
      let above = 0
      let below = root.height
      bal.innerShift[root.id] = 0
      let current = root
      for (let next = bal.align[current.id]; next !== root; next = bal.align[current.id]) {
        const edge = edgeBetween(current, next)
        const diff = bal.right ? edge.source!.y - edge.target!.y : edge.target!.y - edge.source!.y
        const shift = bal.innerShift[current.id] + diff
        bal.innerShift[next.id] = shift
        above = Math.max(above, -shift)
        below = Math.max(below, shift + next.height)
        current = next
      }
      current = root
      do {
        bal.innerShift[current.id] += above
        current = bal.align[current.id]
      } while (current !== root)
      bal.blockSize[root.id] = above + below
    }
  void roots
}

type ClassNode = {
  node: LNode
  shift: number | null
  indegree: number
  outgoing: { target: ClassNode; separation: number }[]
}

/** Blocks packed:  each as close to its neighbour as it may come, classes of blocks then shifted apart. */
function compact(layers: LNode[][], bal: Aligned, spacings: Spacings) {
  for (const layer of layers)
    for (const node of layer) {
      bal.sink[node.id] = node
      bal.shift[node.id] = bal.down ? Infinity : -Infinity
    }
  const classes = new Map<LNode, ClassNode>()
  const classOf = (node: LNode) => {
    let found = classes.get(node)
    if (!found) classes.set(node, (found = { node, shift: null, indegree: 0, outgoing: [] }))
    return found
  }
  const order = bal.right ? layers : [...layers].reverse()
  const strategy = new Straightening(bal, layers, spacings)
  bal.y.fill(null)
  const place = (root: LNode) => {
    if (bal.y[root.id] !== null) return
    let initial = true
    bal.y[root.id] = 0
    let current = root
    let thresh = bal.down ? -Infinity : Infinity
    do {
      const layer = layers[current.layer]
      if ((bal.down && current.index > 0) || (!bal.down && current.index < layer.length - 1)) {
        const neighbor = layer[current.index + (bal.down ? -1 : 1)]
        const neighborRoot = bal.root[neighbor.id]
        place(neighborRoot)
        thresh = strategy.threshold(thresh, root, current)
        if (bal.sink[root.id] === root) bal.sink[root.id] = bal.sink[neighborRoot.id]
        if (bal.sink[root.id] === bal.sink[neighborRoot.id]) {
          const spacing = spacings.vertical(current, neighbor)
          const at = bal.y[root.id]!
          const neighborAt = bal.y[neighborRoot.id]! + bal.innerShift[neighbor.id]
          if (bal.down) {
            const position = neighborAt + neighbor.height + spacing - bal.innerShift[current.id]
            bal.y[root.id] = initial ? Math.max(position, thresh) : Math.max(at, Math.max(position, thresh))
          } else {
            const position = neighborAt - spacing - current.height - bal.innerShift[current.id]
            bal.y[root.id] = initial ? Math.min(position, thresh) : Math.min(at, Math.min(position, thresh))
          }
          initial = false
        } else {
          const spacing = spacings.nodeNode
          const from = classOf(bal.sink[root.id])
          const to = classOf(bal.sink[neighborRoot.id])
          const required = bal.down
            ? bal.y[root.id]! +
              bal.innerShift[current.id] -
              bal.y[neighborRoot.id]! -
              bal.innerShift[neighbor.id] -
              neighbor.height -
              spacing
            : bal.y[root.id]! +
              bal.innerShift[current.id] +
              current.height +
              spacing -
              (bal.y[neighborRoot.id]! + bal.innerShift[neighbor.id])
          to.indegree++
          from.outgoing.push({ target: to, separation: required })
        }
      } else thresh = strategy.threshold(thresh, root, current)
      current = bal.align[current.id]
    } while (current !== root)
    strategy.finished.add(root)
  }
  for (const layer of order)
    for (const node of bal.down ? layer : [...layer].reverse()) if (bal.root[node.id] === node) place(node)
  // the classes, in order of their dependencies
  const queue = [...classes.values()].filter((each) => each.indegree === 0)
  while (queue.length) {
    const each = queue.shift()!
    each.shift ??= 0
    for (const { target, separation } of each.outgoing) {
      const shift = each.shift + separation
      target.shift =
        target.shift === null ? shift : bal.down ? Math.min(target.shift, shift) : Math.max(target.shift, shift)
      if (--target.indegree === 0) queue.push(target)
    }
  }
  for (const each of classes.values()) bal.shift[each.node.id] = each.shift ?? 0
  for (const layer of order)
    for (const node of layer) {
      bal.y[node.id] = bal.y[bal.root[node.id].id]
      if (node !== bal.root[node.id]) continue
      const shift = bal.shift[bal.sink[node.id].id]
      if ((bal.down && shift < Infinity) || (!bal.down && shift > -Infinity)) bal.y[node.id] = bal.y[node.id]! + shift
    }
  strategy.postProcess()
}

type Pick = { free: LNode; isRoot: boolean; edge: LEdge | null; hasEdges: boolean }

/** ELK's simple threshold strategy:  a block that may move toward a line's other end, straightening it, does. */
class Straightening {
  finished = new Set<LNode>()
  queue: Pick[] = []
  stack: Pick[] = []
  constructor(
    readonly bal: Aligned,
    readonly layers: LNode[][],
    readonly spacings: Spacings
  ) {}
  threshold(old: number, root: LNode, current: LNode): number {
    const isRoot = root === current
    const isLast = this.bal.align[current.id] === root
    if (!isRoot && !isLast) return old
    let t = old
    if (isRoot) t = this.bound(root, true)
    if (!Number.isFinite(t) && !Number.isNaN(t) && isLast) t = this.bound(current, false)
    return t
  }
  private bound(node: LNode, isRoot: boolean): number {
    const { bal } = this
    const invalid = bal.down ? -Infinity : Infinity
    const pick = this.pick({ free: node, isRoot, edge: null, hasEdges: false })
    if (!pick.edge && pick.hasEdges) {
      this.queue.push(pick)
      return invalid
    }
    if (!pick.edge) return invalid
    const left = pick.edge.source!
    const right = pick.edge.target!
    const toRoot = isRoot ? bal.right : !bal.right
    const rootPort = toRoot ? right : left
    const otherPort = toRoot ? left : right
    const threshold =
      bal.y[bal.root[otherPort.node.id].id]! +
      bal.innerShift[otherPort.node.id] +
      otherPort.y -
      bal.innerShift[rootPort.node.id] -
      rootPort.y
    bal.su[bal.root[left.node.id].id] = true
    bal.su[bal.root[right.node.id].id] = true
    return threshold
  }
  private pick(pp: Pick): Pick {
    const { bal } = this
    const incoming = pp.isRoot ? bal.right : !bal.right
    let hasEdges = false
    for (const edge of incoming ? pp.free.incoming() : pp.free.outgoing()) {
      const root = bal.root[pp.free.id].id
      if (!bal.od[root] && edge.source!.node.layer === edge.target!.node.layer) continue
      if (bal.su[root]) continue
      hasEdges = true
      const other = edge.source!.node === pp.free ? edge.target!.node : edge.source!.node
      if (this.finished.has(bal.root[other.id])) {
        pp.hasEdges = true
        pp.edge = edge
        return pp
      }
    }
    pp.hasEdges = hasEdges
    pp.edge = null
    return pp
  }
  postProcess() {
    const { bal } = this
    while (this.queue.length) {
      const pp = this.queue.shift()!
      const pick = this.pick(pp)
      if (!pick.edge) continue
      if (!bal.od[bal.root[pp.free.id].id] && pick.edge.source!.node.layer === pick.edge.target!.node.layer) continue
      if (!this.move(pp)) this.stack.push(pp)
    }
    while (this.stack.length) this.move(this.stack.pop()!)
  }
  private move(pp: Pick): boolean {
    const { bal, layers } = this
    const spacingOf = this.spacings.vertical
    const edge = pp.edge!
    const fix = edge.source!.node === pp.free ? edge.target! : edge.source!
    const block = edge.source!.node === pp.free ? edge.source! : edge.target!
    const at = (port: LPort) => bal.y[port.node.id]! + bal.innerShift[port.node.id] + port.y
    const delta = at(block) - at(fix)
    const top = (node: LNode) => bal.y[bal.root[node.id].id]! + bal.innerShift[node.id]
    let available: number
    const start = block.node
    let current = start
    if (delta > 0 && delta < Number.MAX_VALUE) {
      available = delta
      do {
        current = bal.align[current.id]
        const upper = current.index > 0 ? layers[current.layer][current.index - 1] : undefined
        if (upper)
          available = Math.min(available, top(current) - (top(upper) + upper.height + spacingOf(current, upper)))
      } while (current !== start)
      shiftBlock(bal, start, -available)
      return available > 0
    }
    if (delta < 0 && -delta < Number.MAX_VALUE) {
      available = -delta
      do {
        current = bal.align[current.id]
        const lower =
          current.index < layers[current.layer].length - 1 ? layers[current.layer][current.index + 1] : undefined
        if (lower)
          available = Math.min(available, top(lower) - (top(current) + current.height + spacingOf(current, lower)))
      } while (current !== start)
      shiftBlock(bal, start, available)
      return available > 0
    }
    return false
  }
}

function shiftBlock(bal: Aligned, start: LNode, delta: number) {
  let current = start
  do {
    bal.y[current.id] = bal.y[current.id]! + delta
    current = bal.align[current.id]
  } while (current !== start)
}

/** The four layouts lined up on the narrowest, each box at the mean of its two middle places. */
function balance(layers: LNode[][], layouts: Aligned[], count: number): { y: number[]; innerShift: number[] } {
  const widths = layouts.map((bal) => bal.size(layers))
  let narrowest = 0
  widths.forEach((width, i) => {
    if (widths[narrowest] > width) narrowest = i
  })
  const mins = layouts.map(() => MAX_INT)
  const maxes = layouts.map(() => -MAX_INT - 1)
  layouts.forEach((bal, i) => {
    for (const layer of layers)
      for (const node of layer) {
        const y = bal.y[node.id]! + bal.innerShift[node.id]
        mins[i] = Math.min(mins[i], y)
        maxes[i] = Math.max(maxes[i], y + node.height)
      }
  })
  const shifts = layouts.map((bal, i) => (bal.down ? mins[narrowest] - mins[i] : maxes[narrowest] - maxes[i]))
  const y = new Array<number>(count).fill(0)
  for (const layer of layers)
    for (const node of layer) {
      const ys = layouts.map((bal, i) => bal.y[node.id]! + bal.innerShift[node.id] + shifts[i]).sort((a, b) => a - b)
      y[node.id] = (ys[1] + ys[2]) / 2
    }
  return { y, innerShift: new Array<number>(count).fill(0) }
}

/** No box overlaps the one above it in its layer. */
function fitsOrder(layers: LNode[][], layout: { y: number[]; innerShift: number[] }): boolean {
  for (const layer of layers) {
    let bottom = -Infinity
    for (const node of layer) {
      const top = layout.y[node.id] + layout.innerShift[node.id]
      if (!(top > bottom && top + node.height > bottom)) return false
      bottom = top + node.height
    }
  }
  return true
}

/**
 * A folded layer's boxes (`wrapTallLayers()`) put in a grid:  row by row across its columns, in model order down each
 * column (like parts read in order, as a list does);  the lines passing a column run in the gaps between its rows (a line to a box in the
 * gap above the box's row, a line from one in the gap below it, the rest under the last row), each gap as tall as its
 * lines need.  The other layers' places squeezed to the grid's height, keeping their order and spacing.
 */
function gridFolds(layers: LNode[][], spacing: LayeredSpacing) {
  const folds = new Map<number, LNode[][]>()
  for (const layer of layers)
    for (const node of layer)
      if (node.fold) {
        const columns = folds.get(node.fold.id) ?? []
        folds.set(node.fold.id, columns)
        ;(columns[node.fold.column] ??= []).push(node)
      }
  for (const columns of folds.values()) {
    const layerIndexes = columns.map((column) => column[0].layer)
    const inFold = new Set(layerIndexes)
    for (const column of columns) column.sort((a, b) => (a.modelOrder ?? 0) - (b.modelOrder ?? 0))
    const rows = Math.max(...columns.map((column) => column.length))
    const rowHeight = Math.max(...columns.flat().map((node) => node.height))
    const all = layerIndexes.flatMap((index) => layers[index])
    const oldTop = Math.min(...all.map((node) => node.y))
    const oldBottom = Math.max(...all.map((node) => node.y + node.height))
    // each passing line's gap:  its row's, above a box it goes to, below one it comes from;  else after the last row
    const cell = new Map<LNode, { column: number; row: number }>()
    columns.forEach((column, c) => column.forEach((node, r) => cell.set(node, { column: c, row: r })))
    const sourceOf = (dummy: LNode): LNode => {
      let node = dummy
      for (let steps = 0; node.kind === "longEdge" && steps < layers.length; steps++) {
        const before = node.ports.flatMap((port) => port.incoming)[0]?.source?.node
        if (!before) break
        node = before
      }
      return node
    }
    const gaps: LNode[][][] = columns.map(() => Array.from({ length: rows + 1 }, () => []))
    columns.forEach((_, c) => {
      for (const node of layers[layerIndexes[c]]) {
        if (node.kind !== "longEdge") continue
        const to = node.longEdgeTarget && cell.get(node.longEdgeTarget.node)
        const from = cell.get(sourceOf(node))
        const gap = to && to.column > c ? to.row : from && from.column < c ? from.row + 1 : rows
        gaps[c][gap].push(node)
      }
    })
    const lineGap = spacing.edgeEdge
    const gapHeights = Array.from({ length: rows + 1 }, (_, g) => {
      const most = Math.max(...gaps.map((column) => column[g].length))
      return most ? (most + 1) * lineGap : g === 0 || g === rows ? 0 : spacing.nodeNode
    })
    let y = oldTop
    for (let g = 0; g <= rows; g++) {
      for (const column of gaps)
        column[g].sort((a, b) => a.y - b.y).forEach((dummy, i) => (dummy.y = y + (i + 1) * lineGap))
      y += gapHeights[g]
      if (g === rows) break
      for (const column of columns) if (column[g]) column[g].y = y + (rowHeight - column[g].height) / 2
      y += rowHeight
    }
    const newBottom = y
    for (const index of layerIndexes) {
      layers[index].sort((a, b) => a.y - b.y)
      layers[index].forEach((node, i) => (node.index = i))
    }
    // the other layers squeezed to the grid's height, in order, kept apart
    const scale = oldBottom > oldTop ? (newBottom - oldTop) / (oldBottom - oldTop) : 1
    const spacings = spacingsOf(spacing)
    layers.forEach((layer, index) => {
      if (inFold.has(index)) return
      let previous: LNode | undefined
      for (const node of layer) {
        const middle = oldTop + (node.y + node.height / 2 - oldTop) * scale
        node.y = middle - node.height / 2
        if (previous) node.y = Math.max(node.y, previous.y + previous.height + spacings.vertical(previous, node))
        previous = node
      }
    })
  }
}

// ## 7. x by layer, and the lines:  ELK's spline router

/** Its ports stick out a unit either side (ELK's ports are a unit square, outside the box). */
const marginsOf = (node: LNode) =>
  node.kind === "normal"
    ? {
        left: node.ports.some((port) => port.side === WEST) ? 1 : 0,
        right: node.ports.some((port) => port.side === EAST) ? 1 : 0
      }
    : { left: 0, right: 0 }

/** Where a port's lines meet it, in the part's own coordinates. */
const anchorOf = (port: LPort) => ({ x: port.node.x + port.x, y: port.node.y + port.y })

type EdgeInfo = {
  startY: number
  endY: number
  normalSource: boolean
  normalTarget: boolean
  invertedLeft: boolean
  invertedRight: boolean
}

type Dependency = { source: Segment; target: Segment; weight: number }

/** A run of one line (or of a port's fan of lines) between two layers, with its vertical slot. */
class Segment {
  edges: LEdge[] = []
  leftPorts = new Set<LPort>()
  rightPorts = new Set<LPort>()
  info = new Map<LEdge, EdgeInfo>()
  x = 0
  width = 0
  center = 0
  top = 0
  bottom = 0
  straight = false
  rank = 0
  mark = 0
  inweight = 0
  outweight = 0
  outgoing: Dependency[] = []
  incoming: Dependency[] = []
  xDelta = 0
  westOfFirst = false
  handled = false
  sourcePort?: LPort
  targetPort?: LPort
  add(edge: LEdge) {
    this.edges.push(edge)
    this.info.set(edge, {
      startY: anchorOf(edge.source!).y,
      endY: anchorOf(edge.target!).y,
      normalSource: edge.source!.node.kind === "normal",
      normalTarget: edge.target!.node.kind === "normal",
      invertedLeft: edge.source!.side === WEST,
      invertedRight: edge.target!.side === EAST
    })
  }
  /** its span, and the band its slot is judged by:  a tenth of the way from each end toward the middle */
  span(sourceY: number, targetMin: number, targetMax: number) {
    const k = 0.09999999999999998
    if (sourceY < targetMin) {
      this.center = 0.5 * (sourceY + targetMin)
      this.top = k * this.center + 0.9 * sourceY
      this.bottom = k * this.center + 0.9 * targetMin
    } else {
      this.center = 0.5 * (sourceY + targetMax)
      this.top = k * this.center + 0.9 * targetMax
      this.bottom = k * this.center + 0.9 * sourceY
    }
  }
}

const depend = (source: Segment, target: Segment, weight: number) => {
  const dependency = { source, target, weight }
  source.outgoing.push(dependency)
  target.incoming.push(dependency)
}

const between = (value: number, a: number, b: number) => {
  const e = 1e-8
  if (Math.abs(a - value) < e || Math.abs(b - value) < e) return true
  return a - value > e ? value - b > e : b - value > e
}

/** Which of two overlapping runs goes left of the other:  the one fewer of the other's ports would cross. */
function dependBetween(a: Segment, b: Segment) {
  if (a.top > b.bottom || b.top > a.bottom) return
  let countA = 0
  let countB = 0
  for (const port of a.rightPorts) if (between(anchorOf(port).y, b.top, b.bottom)) countA++
  for (const port of a.leftPorts) if (between(anchorOf(port).y, b.top, b.bottom)) countA--
  for (const port of b.rightPorts) if (between(anchorOf(port).y, a.top, a.bottom)) countB++
  for (const port of b.leftPorts) if (between(anchorOf(port).y, a.top, a.bottom)) countB--
  if (countA < countB) depend(a, b, countB - countA)
  else if (countB < countA) depend(b, a, countA - countB)
  else {
    depend(b, a, 0)
    depend(a, b, 0)
  }
}

/** The runs' dependencies made acyclic, greedily (Eades again, ties drawn from the random numbers). */
function breakSegmentCycles(segments: Segment[], random: LayeredRandom) {
  const sources: Segment[] = []
  const sinks: Segment[] = []
  let nextMark = -1
  for (const segment of segments) {
    segment.mark = nextMark--
    segment.inweight = segment.incoming.reduce((sum, d) => sum + d.weight, 0)
    segment.outweight = segment.outgoing.reduce((sum, d) => sum + d.weight, 0)
    if (segment.outweight === 0) sinks.push(segment)
    else if (segment.inweight === 0) sources.push(segment)
  }
  const update = (segment: Segment) => {
    for (const d of segment.outgoing)
      if (d.target.mark < 0 && d.weight > 0) {
        d.target.inweight -= d.weight
        if (d.target.inweight <= 0 && d.target.outweight > 0) sources.push(d.target)
      }
    for (const d of segment.incoming)
      if (d.source.mark < 0 && d.weight > 0) {
        d.source.outweight -= d.weight
        if (d.source.outweight <= 0 && d.source.inweight > 0) sinks.push(d.source)
      }
  }
  const unprocessed = new Set(segments)
  const base = segments.length
  let nextLeft = base + 1
  let nextRight = base - 1
  while (unprocessed.size) {
    while (sinks.length) {
      const sink = sinks.shift()!
      unprocessed.delete(sink)
      sink.mark = nextRight--
      update(sink)
    }
    while (sources.length) {
      const source = sources.shift()!
      unprocessed.delete(source)
      source.mark = nextLeft++
      update(source)
    }
    let maxOutflow = -MAX_INT - 1
    let candidates: Segment[] = []
    for (const segment of unprocessed) {
      const outflow = segment.outweight - segment.inweight
      if (outflow < maxOutflow) continue
      if (outflow > maxOutflow) {
        candidates = []
        maxOutflow = outflow
      }
      candidates.push(segment)
    }
    if (candidates.length) {
      const chosen = candidates[random.nextInt(candidates.length)]
      unprocessed.delete(chosen)
      chosen.mark = nextLeft++
      update(chosen)
    }
  }
  for (const segment of segments) if (segment.mark < base) segment.mark += base + 1
  for (const source of segments)
    for (let i = 0; i < source.outgoing.length; i++) {
      const d = source.outgoing[i]
      const target = d.target
      if (source.mark <= target.mark) continue
      source.outgoing.splice(i--, 1)
      remove(target.incoming, d)
      if (d.weight > 0) {
        d.source = target
        target.outgoing.push(d)
        d.target = source
        source.incoming.push(d)
      }
    }
}

/** Slots:  each run one right of every run it depends on;  runs that end on the right pushed as far right as they go. */
function numberSegments(segments: Segment[]) {
  const sources: Segment[] = []
  const rightward: Segment[] = []
  for (const segment of segments) {
    segment.rank = 0
    segment.inweight = segment.incoming.length
    segment.outweight = segment.outgoing.length
    if (segment.inweight === 0) sources.push(segment)
    if (segment.outweight === 0 && segment.leftPorts.size === 0) rightward.push(segment)
  }
  let maxRank = -1
  while (sources.length) {
    const segment = sources.shift()!
    for (const d of segment.outgoing) {
      d.target.rank = Math.max(d.target.rank, segment.rank + 1)
      maxRank = Math.max(maxRank, d.target.rank)
      if (--d.target.inweight === 0) sources.push(d.target)
    }
  }
  if (maxRank < 0) return
  for (const segment of rightward) segment.rank = maxRank
  while (rightward.length) {
    const segment = rightward.shift()!
    for (const d of segment.incoming) {
      const source = d.source
      if (source.leftPorts.size) continue
      source.rank = Math.min(source.rank, segment.rank - 1)
      if (--source.outweight === 0) rightward.push(source)
    }
  }
}

/** A box's x within its layer:  toward the side most of its lines leave by, kept clear of its ports. */
function placeLayer(layer: LNode[], x: number, width: number) {
  let maxLeft = 0
  let maxRight = 0
  for (const node of layer) {
    const margins = marginsOf(node)
    maxLeft = Math.max(maxLeft, margins.left)
    maxRight = Math.max(maxRight, margins.right)
  }
  for (const node of layer) {
    let inports = 0
    let outports = 0
    for (const port of node.ports) {
      if (port.incoming.length) inports++
      if (port.outgoing.length) outports++
    }
    const ratio = inports + outports === 0 ? 0.5 : outports / (inports + outports)
    let at = (width - node.width) * ratio
    if (ratio > 0.5) at -= maxRight * 2 * (ratio - 0.5)
    else if (ratio < 0.5) at += maxLeft * 2 * (0.5 - ratio)
    const margins = marginsOf(node)
    if (at < margins.left) at = margins.left
    if (at > width - margins.right - node.width) at = width - margins.right - node.width
    node.x = x + at
  }
}

type Routed = {
  width: number
  height: number
  top: number
  chains: { edge: LEdge; chain: LEdge[] }[]
  segments: Map<LEdge, Segment>
}

/**
 * ELK's `SplineEdgeRouter`:  between each two layers, a run per line (one per port fanning out to several, where its
 * lines all go up or all down), each run in a slot, the slots setting the gap between the layers;  then each box's x.
 */
function routeSplines(layers: LNode[][], spacing: LayeredSpacing, random: LayeredRandom): Routed {
  // the layers' widths and the graph's height (ELK's LayerSizeAndGraphHeightCalculator)
  let minY = Infinity
  let maxY = -Infinity
  const widths = layers.map((layer) => {
    let width = 0
    for (const node of layer) {
      const margins = marginsOf(node)
      width = Math.max(width, node.width + margins.left + margins.right)
    }
    if (layer.length) {
      minY = Math.min(minY, layer[0].y)
      maxY = Math.max(maxY, layer[layer.length - 1].y + layer[layer.length - 1].height)
    }
    return width
  })
  if (minY === Infinity) minY = maxY = 0
  const segmentOf = new Map<LEdge, Segment>()
  const successor = new Map<LEdge, LEdge>()
  const startEdges: LEdge[] = []
  if (!layers.length) return { width: 0, height: maxY - minY, top: minY, chains: [], segments: segmentOf }
  const isExternal = (node: LNode) => node.kind === "external"
  const leftExternal = layers[0].every(isExternal)
  const rightExternal = layers[layers.length - 1].every(isExternal)
  let x = 0
  let left: number | null = null
  for (let right: number | null = 0; ;) {
    const leftPorts = new Set<LPort>()
    const rightPorts = new Set<LPort>()
    const remaining: LEdge[] = []
    const segments: Segment[] = []
    const take = (port: LPort) => {
      for (const edge of port.outgoing) {
        remaining.push(edge)
        const target = edge.target!.node
        if (target.kind !== "normal") {
          const next = target.outgoing().next()
          if (!next.done) successor.set(edge, next.value)
        }
        if (edge.source!.node.kind === "normal" || edge.source!.node.kind === "external") startEdges.push(edge)
        if (target.layer === right) rightPorts.add(edge.target!)
        else if (target.layer === left) leftPorts.add(edge.target!)
        else remove(remaining, edge)
      }
    }
    if (left !== null)
      for (const node of layers[left])
        for (const port of node.ports.filter((each) => each.side === EAST)) {
          leftPorts.add(port)
          take(port)
        }
    if (right !== null)
      for (const node of layers[right])
        for (const port of node.ports.filter((each) => each.side === WEST)) {
          rightPorts.add(port)
          take(port)
        }
    // a port's fan:  its lines that all go up (or all down), turned the same way, share one run
    const fans = (side: "left" | "right", reversed: boolean) => {
      for (const single of side === "left" ? leftPorts : rightPorts) {
        const y = anchorOf(single).y
        const up: { left: boolean; edge: LEdge }[] = []
        const down: { left: boolean; edge: LEdge }[] = []
        for (const edge of [...single.incoming, ...single.outgoing]) {
          if (edge.reversed !== reversed || !remaining.includes(edge)) continue
          const other = edge.target === single ? edge.source! : edge.target!
          const otherY = anchorOf(other).y
          if (Math.abs(otherY - y) < 0.2) continue
          ;(otherY < y ? up : down).push({ left: leftPorts.has(other), edge })
        }
        for (const fan of [up, down]) {
          if (fan.length <= 1) continue
          const segment = new Segment()
          ;(side === "left" ? segment.leftPorts : segment.rightPorts).add(single)
          let min = Infinity
          let max = -Infinity
          for (const { left: onLeft, edge } of fan) {
            const other = edge.source === single ? edge.target! : edge.source!
            ;(onLeft ? segment.leftPorts : segment.rightPorts).add(other)
            const otherY = anchorOf(other).y
            min = Math.min(min, otherY)
            max = Math.max(max, otherY)
          }
          segment.span(y, min, max)
          for (const { edge } of fan) {
            segment.add(edge)
            segmentOf.set(edge, segment)
          }
          segments.push(segment)
          for (const { edge } of fan) remove(remaining, edge)
        }
      }
    }
    fans("left", true)
    fans("left", false)
    fans("right", true)
    fans("right", false)
    for (const edge of remaining) {
      const segment = new Segment()
      if (!leftPorts.has(edge.source!) && !rightPorts.has(edge.source!))
        throw new Error("a line's source is in neither layer")
      ;(leftPorts.has(edge.source!) ? segment.leftPorts : segment.rightPorts).add(edge.source!)
      ;(leftPorts.has(edge.target!) ? segment.leftPorts : segment.rightPorts).add(edge.target!)
      segment.add(edge)
      const sourceY = anchorOf(edge.source!).y
      const targetY = anchorOf(edge.target!).y
      segment.span(sourceY, targetY, targetY)
      segment.straight = Math.abs(sourceY - targetY) < 0.2
      segmentOf.set(edge, segment)
      segments.push(segment)
    }
    for (let i = 0; i < segments.length; i++)
      for (let j = i + 1; j < segments.length; j++) dependBetween(segments[i], segments[j])
    breakSegmentCycles(segments, random)
    numberSegments(segments)
    const slots = segments.reduce((most, segment) => (segment.straight ? most : Math.max(most, segment.rank + 1)), 0)
    let xDelta = 0
    let rightX = x
    const specialLeft = left === null || (leftExternal && left === 0)
    const specialRight = right === null || (rightExternal && right === layers.length - 1)
    if (slots > 0) {
      let increment = 0
      if (left !== null) increment += spacing.edgeNodeBetweenLayers
      increment += (slots - 1) * spacing.edgeEdgeBetweenLayers
      if (right !== null) increment += spacing.edgeNodeBetweenLayers
      // room for the steepest line into the right layer to curve (ELK's sloppy splines)
      if (right !== null) {
        let steepest = 0
        for (const node of layers[right])
          for (const edge of node.incoming())
            steepest = Math.max(steepest, Math.abs(anchorOf(edge.target!).y - anchorOf(edge.source!).y))
        increment = Math.max(
          increment,
          0.2 * Math.min(1, spacing.edgeEdgeBetweenLayers / spacing.nodeNodeBetweenLayers) * steepest
        )
      }
      if (increment < spacing.nodeNodeBetweenLayers && !specialLeft && !specialRight) {
        xDelta = (spacing.nodeNodeBetweenLayers - increment) / 2
        increment = spacing.nodeNodeBetweenLayers
      }
      rightX += increment
    } else if (!specialLeft && !specialRight) rightX += spacing.nodeNodeBetweenLayers
    if (right !== null) placeLayer(layers[right], rightX, widths[right])
    for (const segment of segments) {
      segment.x = x
      segment.width = rightX - x
      segment.xDelta = xDelta
      segment.westOfFirst = left === null
    }
    x = rightX
    if (right !== null) x += widths[right]
    if (right === null) break
    left = right
    right = right + 1 < layers.length ? right + 1 : null
  }
  const chains = startEdges.map((edge) => {
    const chain: LEdge[] = []
    for (let current: LEdge | undefined = edge; current; current = successor.get(current)) {
      chain.push(current)
      const segment = segmentOf.get(current)!
      segment.sourcePort = current.source!
      segment.targetPort = current.target!
    }
    return { edge, chain }
  })
  return { width: x, height: maxY - minY, top: minY, chains, segments: segmentOf }
}

// ## 8. The curves:  control points per run, then one cubic B-spline per line (ELK's FinalSplineBendpointsCalculator)

type Point = { x: number; y: number }

/** A point on a Bézier curve of any degree, by Bernstein polynomials. */
function bezierAt(t: number, points: Point[]): Point {
  const n = points.length - 1
  let x = 0
  let y = 0
  let binomial = 1
  for (let j = 0; j <= n; j++) {
    const factor = binomial * (1 - t) ** (n - j) * t ** j
    x += points[j].x * factor
    y += points[j].y * factor
    binomial = (binomial * (n - j)) / (j + 1)
  }
  return { x, y }
}

type Box = { x: number; y: number; width: number; height: number }

const strictlyInside = (box: Box, p: Point) =>
  p.x > box.x && p.x < box.x + box.width && p.y > box.y && p.y < box.y + box.height

/** Two segments cross (each strictly between its ends, give or take 1e-5). */
function segmentsCross(a1: Point, a2: Point, b1: Point, b2: Point): boolean {
  const [vx, vy] = [a2.x - a1.x, a2.y - a1.y]
  const [wx, wy] = [b2.x - b1.x, b2.y - b1.y]
  const d = wx * vy - vx * wy
  if (Math.abs(d) <= 1e-5) return false
  const s = (1 / d) * ((a1.x - b1.x) * vy - (a1.y - b1.y) * vx)
  const t = (1 / d) * -(-(a1.x - b1.x) * wy + (a1.y - b1.y) * wx)
  const within = (v: number) => v > 0 && Math.abs(v) > 1e-5 && v < 1 && Math.abs(v - 1) > 1e-5
  return within(s) && within(t)
}

/** A segment meets a box:  crosses one of its sides (a segment wholly inside doesn't count). */
function segmentMeetsBox(box: Box, p1: Point, p2: Point): boolean {
  if (strictlyInside(box, p1) && strictlyInside(box, p2)) return false
  const corners = [
    { x: box.x, y: box.y },
    { x: box.x + box.width, y: box.y },
    { x: box.x + box.width, y: box.y + box.height },
    { x: box.x, y: box.y + box.height }
  ]
  return corners.some((corner, i) => segmentsCross(corner, corners[(i + 1) % 4], p1, p2))
}

/** The Bézier pieces of the clamped, uniform cubic B-spline with these control points:  a start, then three per piece. */
function bsplineToBezier(input: Point[]): Point[] {
  const points = input.slice()
  while (points.length < 4) points.unshift(points[0])
  const n = points.length
  // knots as ELK keeps them (each end three times, not four):  control point j's polar label is knots j, j+1, j+2
  const inner = n - 3
  const knots = [0, 0, 0]
  for (let i = 1; i < inner; i++) knots.push(i / inner)
  knots.push(1, 1, 1)
  // the blossom of the piece over [knots[l], knots[l + 1]] at (u1, u2, u3), by de Boor's scheme
  const blossom = (l: number, us: number[]): Point => {
    // the piece's four control points:  labels (l-2..l), (l-1..l+1), (l..l+2), (l+1..l+3)
    let row = [points[l - 2], points[l - 1], points[l], points[l + 1]]
    for (let r = 1; r <= 3; r++) {
      const next: Point[] = []
      for (let j = r; j <= 3; j++) {
        // between control points l-3+j-1 and l-3+j, in level r:  their labels' knots at l-3+j .. l+j-r+1
        const lo = knots[l - 3 + j]
        const hi = knots[l + j - r + 1]
        const a = hi === lo ? 0 : (us[r - 1] - lo) / (hi - lo)
        const [p, q] = [row[j - r], row[j - r + 1]]
        next.push({ x: (1 - a) * p.x + a * q.x, y: (1 - a) * p.y + a * q.y })
      }
      row = next
    }
    return row[0]
  }
  const out: Point[] = [points[0]]
  for (let l = 2; l < knots.length - 3; l++) {
    const [a, b] = [knots[l], knots[l + 1]]
    if (b - a <= 1e-6) continue
    out.push(blossom(l, [a, a, b]), blossom(l, [a, b, b]), blossom(l, [b, b, b]))
  }
  out[out.length - 1] = points[n - 1]
  return out
}

/** Each line's curve, in the part's own coordinates:  a start, then three points per cubic. */
function finishSplines(part: Part, spacing: LayeredSpacing): Map<LEdge, Point[]> {
  const routed = part.routed!
  const bends = new Map<LEdge, Point[]>()
  const bendsOf = (edge: LEdge) => bends.get(edge) ?? bends.set(edge, []).get(edge)!
  // once long lines are joined:  their dummies gone from the layers, each chain one line from its first box to its last
  const kept = part.layers.map((layer) => layer.filter((node) => node.kind !== "longEdge"))
  const keptIndex = new Map<LNode, number>()
  kept.forEach((layer) => layer.forEach((node, i) => keptIndex.set(node, i)))
  const joined = new Map<LEdge, { head: boolean; source: LPort; target: LPort }>()
  for (const { chain } of routed.chains)
    chain.forEach((edge, i) =>
      joined.set(edge, { head: i === 0, source: chain[0].source!, target: chain[chain.length - 1].target! })
    )
  const degree = (node: LNode, incoming: boolean) =>
    node.ports.reduce((sum, port) => sum + (incoming ? port.incoming : port.outgoing).length, 0)
  const boxOf = (node: LNode): Box => {
    const margins = marginsOf(node)
    return {
      x: node.x - margins.left,
      y: node.y,
      width: node.width + margins.left + margins.right,
      height: node.height
    }
  }
  const handled = new Set<Segment>()
  for (const segment of routed.segments.values()) {
    if (handled.has(segment)) continue
    handled.add(segment)
    const startX = segment.x
    const endX = segment.x + segment.width
    for (const edge of segment.edges) {
      if (segment.straight && segment.edges.length <= 1) {
        bendsOf(segment.edges[0]).push({ x: startX + (endX - startX) / 2, y: segment.center })
        continue
      }
      const info = segment.info.get(edge)!
      const sy = info.startY
      const ty = info.endY
      const centerX =
        startX +
        (segment.westOfFirst ? 0 : spacing.edgeNodeBetweenLayers) +
        segment.xDelta +
        segment.rank * spacing.edgeEdgeBetweenLayers
      const hyper = segment.edges.length > 1
      if (info.invertedLeft || info.invertedRight || !(info.normalSource || info.normalTarget) || hyper) {
        // conservative:  straight out, along its slot, straight in
        const sourceX = info.invertedLeft ? endX : startX
        const targetX = info.invertedRight ? startX : endX
        bendsOf(edge).push({ x: sourceX, y: sy }, { x: centerX, y: sy })
        if (hyper) bendsOf(edge).push({ x: centerX, y: segment.center })
        bendsOf(edge).push({ x: centerX, y: ty }, { x: targetX, y: ty })
        continue
      }
      // sloppy:  one control point between the layers, pulled toward the busier end;  straight runs only where the
      // short cut would clip a neighbouring box
      const down = sy < ty
      const midX = (startX + endX) / 2
      const ends = joined.get(edge)
      const inDegree = ends?.head ? degree(ends.target.node, true) : 1
      const outDegree = ends?.head ? degree(ends.source.node, false) : 1
      const centerY = (ty + sy) / 2 + (ty - sy) * (0.4 * Math.sign(outDegree - inDegree))
      const v1 = anchorOf(segment.sourcePort!)
      const v2 = { x: midX, y: centerY }
      const v3 = anchorOf(segment.targetPort!)
      const half = bezierAt(0.5, [v1, v2, v3])
      const clear = (
        node: LNode,
        normal: boolean,
        check: (index: number, length: number) => number | undefined,
        from: Point,
        to: Point
      ) => {
        if (!normal) return false
        const layer = kept[node.layer]
        const neighbor = check(keptIndex.get(node) ?? 0, layer.length)
        if (neighbor === undefined) return true
        const box = boxOf(layer[neighbor])
        return !(segmentMeetsBox(box, from, to) || (strictlyInside(box, from) && strictlyInside(box, to)))
      }
      const source = segment.sourcePort!.node
      const target = segment.targetPort!.node
      const cutSource = clear(
        source,
        info.normalSource,
        (i, n) => (down ? (i < n - 1 ? i + 1 : undefined) : i > 0 ? i - 1 : undefined),
        v1,
        half
      )
      const cutTarget = clear(
        target,
        info.normalTarget,
        (i, n) => (down ? (i > 0 ? i - 1 : undefined) : i < n - 1 ? i + 1 : undefined),
        half,
        v3
      )
      if (cutSource && cutTarget) bendsOf(edge).push(v2)
      if (!cutSource) bendsOf(edge).push({ x: startX, y: sy }, { x: midX, y: sy })
      if (!cutTarget) bendsOf(edge).push({ x: midX, y: ty }, { x: endX, y: ty })
    }
  }
  const curves = new Map<LEdge, Point[]>()
  for (const { edge, chain } of routed.chains) {
    const all: Point[] = [anchorOf(edge.source!)]
    let last: Point | undefined
    let addMid = false
    for (const current of chain) {
      const points = bends.get(current) ?? []
      if (!points.length) continue
      if (addMid) {
        all.push({ x: (last!.x + points[0].x) / 2, y: (last!.y + points[0].y) / 2 })
        addMid = false
      } else addMid = true
      last = points[points.length - 1]
      all.push(...points)
    }
    all.push(anchorOf(chain[chain.length - 1].target!))
    curves.set(edge, bsplineToBezier(all))
  }
  return curves
}

/** One part placed:  ports, y, x, its lines' runs and curves. */
function placePart(part: Part, spacing: LayeredSpacing, random: LayeredRandom, trace?: LayeredInput["trace"]) {
  const show = (phase: string) =>
    trace?.(
      phase,
      part.layers.map((layer) => layer.map(nameOf)),
      part.layers.map((layer) =>
        layer.map((node) => ({ x: node.x, y: node.y, width: node.width, height: node.height }))
      )
    )
  placePorts(part.layers)
  placeVertically(part.layers, spacingsOf(spacing))
  gridFolds(part.layers, spacing)
  show("BKNodePlacer")
  part.routed = routeSplines(part.layers, spacing, random)
  show("SplineEdgeRouter")
  part.curves = finishSplines(part, spacing)
}

// ## 9. The parts put together (ELK's component placers), padded, sized

type Placed = { part: Part; x: number; y: number }

/** Parts placed in rows, the next row once one would pass the width:  the widest part's, or the area's square root x 1.6. */
function placeInRows(parts: Part[], spacing: number, place: (part: Part, x: number, y: number) => void) {
  let widest = 0
  let area = 0
  for (const part of parts) {
    widest = Math.max(widest, part.routed!.width)
    area += part.routed!.width * part.routed!.height
  }
  const rowWidth = Math.max(widest, Math.sqrt(area) * 1.600000023841858)
  let x = 0
  let y = 0
  let highest = 0
  let broadest = spacing
  for (const part of parts) {
    const { width, height } = part.routed!
    if (x + width > rowWidth) {
      x = 0
      y += highest + spacing
      highest = 0
    }
    place(part, x, y)
    broadest = Math.max(broadest, x + width)
    highest = Math.max(highest, height)
    x += width + spacing
  }
  return { width: broadest, height: y + highest }
}

/** Where each part goes, and the size of them all. */
function placeAll(
  parts: Part[],
  external: boolean,
  spacing: number
): { placed: Placed[]; width: number; height: number } {
  const placed: Placed[] = []
  const place = (part: Part, x: number, y: number) => placed.push({ part, x, y: y - part.routed!.top })
  if (!parts.length) return { placed, width: 0, height: 0 }
  if (!external) {
    if (parts.length === 1) {
      place(parts[0], 0, 0)
      return { placed, width: parts[0].routed!.width, height: parts[0].routed!.height }
    }
    // smallest first (ELK sorts by area when no part has a priority)
    const sorted = parts.slice()
    mergeSort(sorted, (a, b) => Math.sign(a.routed!.width * a.routed!.height - b.routed!.width * b.routed!.height))
    const size = placeInRows(sorted, spacing, place)
    return { placed, ...size }
  }
  // grouped by the sides their externals are on:  loose parts in rows, the rest stacked, in one group
  const bySides = (west: boolean, east: boolean) =>
    parts.filter((part) => part.externals.has(WEST) === west && part.externals.has(EAST) === east)
  const stack = (list: Part[], at: (part: Part, offset: number) => void) => {
    let height = 0
    let width = 0
    for (const part of list) {
      at(part, height)
      height += part.routed!.height + spacing
      width = Math.max(width, part.routed!.width)
    }
    if (width > 0) width += spacing
    return { width, height }
  }
  type Key = "none" | "west" | "east" | "both"
  const queued: [Part, number, number, Key][] = []
  let sizeC = { width: 0, height: 0 }
  const rows = bySides(false, false)
  if (rows.length) {
    const size = placeInRows(rows, spacing, (part, x, y) => queued.push([part, x, y, "none"]))
    sizeC = { width: size.width + spacing, height: size.height + spacing }
  }
  const sizeW = stack(bySides(true, false), (part, y) => queued.push([part, 0, y, "west"]))
  const sizeE = stack(bySides(false, true), (part, y) => queued.push([part, 0, y, "east"]))
  const sizeWE = stack(bySides(true, true), (part, y) => queued.push([part, 0, y, "both"]))
  const colLeft = sizeW.width
  const colMid = sizeC.width
  const colRight = sizeE.width
  const rowMid = Math.max(sizeW.height, sizeC.height, sizeE.height)
  const rowWe = sizeWE.height
  const offsets: Record<Key, [number, number]> = {
    none: [colLeft, rowWe],
    west: [0, rowWe],
    east: [colLeft + colMid, rowWe],
    both: [0, 0]
  }
  for (const [part, x, y, key] of queued) place(part, x + offsets[key][0], y + offsets[key][1])
  const width = Math.max(colLeft + colMid + colRight, sizeWE.width)
  const height = rowMid + rowWe
  return { placed, width: width - spacing, height: height - spacing }
}

function placeParts(input: LayeredInput, graph: Graph, parts: Part[], spacing: LayeredSpacing): LayeredResult {
  void graph
  const padding = input.padding ?? { top: 0, left: 0, bottom: 0, right: 0 }
  const {
    placed,
    width: innerWidth,
    height: innerHeight
  } = placeAll(parts, input.externals.length > 0, spacing.component)
  const width = Math.max(innerWidth + padding.left + padding.right, input.minWidth ?? 0)
  const height = Math.max(innerHeight + padding.top + padding.bottom, input.minHeight ?? 0)
  const result: LayeredResult = { width, height, nodes: new Map(), externals: new Map(), edges: new Map(), layers: [] }
  for (const { part, x: dx, y: dy } of placed) {
    const ox = dx + padding.left
    const oy = dy + padding.top
    // an external sits on the border (ELK moves its dummy there before the lines are drawn)
    const borderX = (node: LNode) => (node.constraint === "first" ? 0 : width)
    for (const layer of part.layers)
      for (const node of layer) {
        if (node.kind === "normal") {
          const ports = new Map<string, { side: LayeredSide; x: number; y: number }>()
          for (const port of node.ports)
            if (port.origin !== undefined)
              ports.set(port.origin, {
                side: port.side === WEST ? "west" : "east",
                x: node.x + port.x + ox,
                y: node.y + port.y + oy
              })
          result.nodes.set(node.origin, { x: node.x + ox, y: node.y + oy, ports })
        } else if (node.kind === "external")
          result.externals.set(node.origin, {
            side: node.constraint === "first" ? "west" : "east",
            x: borderX(node),
            y: node.y + node.height / 2 + oy
          })
      }
    for (const [edge, curve] of part.curves!) {
      const points = curve.map((p) => ({ x: p.x + ox, y: p.y + oy }))
      const source = edge.source!.node
      const target = part.routed!.chains.find((each) => each.edge === edge)!.chain.at(-1)!.target!.node
      if (source.kind === "external") points[0] = { x: borderX(source), y: points[0].y }
      if (target.kind === "external") points[points.length - 1] = { x: borderX(target), y: points[points.length - 1].y }
      result.edges.set(edge.origin, edge.reversed ? points.reverse() : points)
    }
    result.layers.push(
      ...part.layers.map((layer) => layer.filter((node) => node.kind === "normal").map((node) => node.origin))
    )
  }
  return result
}
