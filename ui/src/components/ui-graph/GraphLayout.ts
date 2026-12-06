import {
  GRAPH_METRICS,
  type GraphData,
  type GraphEdge,
  type GraphEnd,
  type GraphGroup,
  type GraphLayoutOptions,
  type GraphLayoutResult,
  type GraphLook,
  type GraphMetrics,
  type GraphNode,
  type GraphPlacedColumn,
  type GraphPlacedEdge,
  type GraphPlacedNode,
  type GraphPlacedPin,
  type GraphPlacedPort,
  type GraphPoint,
  type GraphPort,
  type GraphPortSide
} from "./UIGraph.types"

/****************
 * ### `GraphLayout`
 * Lays a graph out left to right, in layers (a small Sugiyama):  pure, numbers in, boxes and paths out.
 * - The steps, per level:
 *   1. each node's size, from its label and ports;  a node open in place is laid out first, and grows round it
 *   2. cycles broken (depth first, back edges turned round), then layers by longest path, sources pulled right
 *   3. a dummy point per layer a long edge crosses, so it routes round the boxes
 *   4. order within each layer by barycentre sweeps (each box moved towards its neighbours' mean), ports counted
 *   5. x by layer;  y pulled towards each box's neighbours, then pushed apart so nothing overlaps
 *   6. edges ROUTED square:  out of a port into the gap beside its layer (a gutter), down or up the gutter, across
 *      each layer at a gap (a dummy's place, or a row gap beside a box), into the far port from its own side.  So
 *      no edge runs under a box, a back edge goes round its node, and edges sharing a gutter get lanes of their own.
 * - `groups` arrangement (`arrange`, or `auto` when nodes have a `group`):  a column per group instead of layers by
 *   edges, its nodes stacked top to bottom by `order`, a header above;  edges routed the same way.
 * - Edges come out as points;  `pathFor()` turns them into an SVG path with rounded corners.
 * - The enclosing node's ports (`boundary`) are pins in the first and last layers:
 *   a container's own ports sit where its child graph's pins are.
 * - Measured:  200 nodes and 400 edges in one level lay out in tens of milliseconds (`UIGraph`'s docs page).
 * - GENERIC:  imports only the family's types.
 ****************/
export class GraphLayout {
  /** `graph` laid out, every open level flattened into absolute boxes. */
  static of(graph: GraphData, options: GraphLayoutOptions = {}): GraphLayoutResult {
    const layout = new GraphLayout(options)
    const prefix = options.prefix ?? ""
    const level = layout.level(graph, prefix, options.boundary ?? [])
    const nodes: GraphPlacedNode[] = []
    const edges: GraphPlacedEdge[] = []
    const columns: GraphPlacedColumn[] = []
    const { margin } = layout.metrics
    layout.flatten(level, margin, margin, 0, nodes, edges, undefined, columns)
    const pins: GraphPlacedPin[] = level.pins.map((pin) => ({
      port: pin.port,
      side: pin.side,
      path: `${prefix}:${pin.port.id}`,
      x: pin.x + margin,
      y: pin.y + margin
    }))
    return {
      width: level.width + 2 * margin,
      height: level.height + 2 * margin,
      nodes,
      edges,
      pins,
      columns,
      crossings: layout.crossings
    }
  }

  /** `d` of an edge's `<path>`:  cubic curves through its points, leaving and entering along its sides. */
  static pathFor(
    edge: Pick<GraphPlacedEdge, "points" | "fromSide" | "toSide" | "routed" | "curve" | "room" | "tension">
  ): string {
    const { points, fromSide, toSide } = edge
    if (points.length < 2) return ""
    if (edge.curve === "spline") return GraphLayout.splinePath(points, fromSide, toSide, edge.tension ?? 0.5)
    if (edge.routed && (edge.curve === "soft" || edge.curve === "flow" || edge.curve === "rounded"))
      return GraphLayout.curvedPath(points, edge.curve, edge.room)
    if (edge.routed) return GraphLayout.squarePath(points)
    let d = `M${round(points[0].x)} ${round(points[0].y)}`
    for (let i = 1; i < points.length; i++) {
      const p = points[i - 1]
      const q = points[i]
      const reach = Math.max(16, Math.abs(q.x - p.x) / 2, Math.abs(q.y - p.y) / 4)
      const forward = Math.sign(q.x - p.x) || 1
      const [c1x, c1y] = i === 1 ? GraphLayout.toward(p, fromSide, reach) : [p.x + forward * reach, p.y]
      const [c2x, c2y] = i === points.length - 1 ? GraphLayout.toward(q, toSide, reach) : [q.x - forward * reach, q.y]
      d += `C${round(c1x)} ${round(c1y)} ${round(c2x)} ${round(c2y)} ${round(q.x)} ${round(q.y)}`
    }
    return d
  }

  /** A square path through `points`, its corners rounded. */
  private static squarePath(points: readonly GraphPoint[]): string {
    const at = simplify(points)
    let d = `M${round(at[0].x)} ${round(at[0].y)}`
    for (let i = 1; i < at.length; i++) {
      const p = at[i - 1]
      const q = at[i]
      const next = at[i + 1]
      if (!next) {
        d += `L${round(q.x)} ${round(q.y)}`
        break
      }
      const r = Math.min(8, Math.hypot(q.x - p.x, q.y - p.y) / 2, Math.hypot(next.x - q.x, next.y - q.y) / 2)
      const toward = (from: GraphPoint, to: GraphPoint, by: number) => {
        const length = Math.hypot(to.x - from.x, to.y - from.y) || 1
        return { x: from.x + ((to.x - from.x) * by) / length, y: from.y + ((to.y - from.y) * by) / length }
      }
      const a = toward(q, p, r)
      const b = toward(q, next, r)
      d += `L${round(a.x)} ${round(a.y)}Q${round(q.x)} ${round(q.y)} ${round(b.x)} ${round(b.y)}`
    }
    return d
  }

  /**
   * EXPLORATION (`GraphLook.curve`):  a square route drawn as S-curves, one for each run down a gap.
   * - Each run between two straight runs is a cubic from a point on the run before to a point on the run after,
   *   its handles level, so the line leaves and arrives flat:  an S where it goes on the same way, a C where it turns
   *   back (round a box).
   * - How far back along each straight run a curve may start:  `room` (the layout's, per corner:  the gap's own width,
   *   so a curve never cuts into a layer's boxes), and how far it wants:  `soft` a little, by how far it drops;
   *   `flow` all the room there is, as ELK's splines.
   * - A corner with no straight run beside it (a top or bottom port) is rounded, as `squarePath()`.
   */
  private static curvedPath(points: readonly GraphPoint[], curve: "soft" | "flow" | "rounded", room?: readonly number[]): string {
    const at = simplify(points)
    const n = at.length
    if (n < 3) return GraphLayout.squarePath(at)
    const isLevel = (k: number) => k >= 0 && k + 1 < n && Math.abs(at[k + 1].y - at[k].y) < 0.5
    const isUpright = (k: number) => k >= 0 && k + 1 < n && Math.abs(at[k + 1].x - at[k].x) < 0.5
    const length = (k: number) => Math.hypot(at[k + 1].x - at[k].x, at[k + 1].y - at[k].y)
    // a run down a gap with a level run either side:  curved
    const curved = (k: number) => isUpright(k) && isLevel(k - 1) && isLevel(k + 1)
    // what a level run lends each curve at its ends:  half each when both ends curve;  the stub at a port kept
    const lend = (k: number) => {
      const ends = (curved(k - 1) ? 1 : 0) + (curved(k + 1) ? 1 : 0)
      if (!ends) return 0
      const stub = k === 0 || k === n - 2 ? 6 : 0
      return Math.max(0, length(k) - stub) / ends
    }
    const roomAt = (corner: number) => (room?.length === n ? room[corner] : undefined) ?? Infinity
    let d = `M${round(at[0].x)} ${round(at[0].y)}`
    for (let i = 1; i < n - 1; i++) {
      if (curved(i)) {
        // corners i and i + 1:  the run at[i] -> at[i + 1], level runs i - 1 before and i + 1 after
        const p = at[i]
        const q = at[i + 1]
        const drop = Math.abs(q.y - p.y)
        const want =
          curve === "soft" ? Math.max(8, Math.min(28, drop * 0.5)) : curve === "rounded" ? Math.max(20, Math.min(40, drop)) : Infinity
        const a = Math.max(0, Math.min(want, lend(i - 1), roomAt(i)))
        const b = Math.max(0, Math.min(want, lend(i + 1), roomAt(i + 1)))
        const inward = Math.sign(p.x - at[i - 1].x) || 1
        const outward = Math.sign(at[i + 2].x - q.x) || 1
        const from = { x: p.x - inward * a, y: p.y }
        const to = { x: q.x + outward * b, y: q.y }
        let c1: GraphPoint
        let c2: GraphPoint
        if (drop > a + b && a > 0.5 && b > 0.5) {
          // a tall drop:  a quarter round at each end, the run straight between, so the line keeps to its lane down
          // the gap (one cubic would sweep across it, over the boxes beside a long run)
          const down = Math.sign(q.y - p.y)
          const k = 0.448
          d += `L${round(from.x)} ${round(from.y)}`
          d += `C${round(p.x - inward * a * k)} ${round(p.y)} ${round(p.x)} ${round(p.y + down * a * k)} ${round(p.x)} ${round(p.y + down * a)}`
          d += `L${round(q.x)} ${round(q.y - down * b)}`
          d += `C${round(q.x)} ${round(q.y - down * b * k)} ${round(q.x + outward * b * k)} ${round(q.y)} ${round(to.x)} ${round(to.y)}`
          i++
          continue
        }
        if (inward === outward) {
          // an S:  handles to the run's x, so it is steepest there
          c1 = { x: p.x, y: p.y }
          c2 = { x: q.x, y: q.y }
          if (a < 0.5 || b < 0.5) {
            c1 = { x: from.x + inward * Math.max(a, b) * 0.6, y: p.y }
            c2 = { x: to.x - outward * Math.max(a, b) * 0.6, y: q.y }
          }
        } else {
          // a C, turning back:  its widest at the run
          const reach = Math.max(a, b)
          c1 = { x: from.x + inward * reach * 1.33, y: p.y }
          c2 = { x: to.x - outward * reach * 1.33, y: q.y }
        }
        d += `L${round(from.x)} ${round(from.y)}`
        d += `C${round(c1.x)} ${round(c1.y)} ${round(c2.x)} ${round(c2.y)} ${round(to.x)} ${round(to.y)}`
        i++
        continue
      }
      // a plain corner, rounded
      const p = at[i - 1]
      const q = at[i]
      const next = at[i + 1]
      const r = Math.min(8, Math.hypot(q.x - p.x, q.y - p.y) / 2, Math.hypot(next.x - q.x, next.y - q.y) / 2)
      const toward = (from: GraphPoint, to: GraphPoint, by: number) => {
        const length = Math.hypot(to.x - from.x, to.y - from.y) || 1
        return { x: from.x + ((to.x - from.x) * by) / length, y: from.y + ((to.y - from.y) * by) / length }
      }
      const a = toward(q, p, r)
      const b = toward(q, next, r)
      d += `L${round(a.x)} ${round(a.y)}Q${round(q.x)} ${round(q.y)} ${round(b.x)} ${round(b.y)}`
    }
    d += `L${round(at[n - 1].x)} ${round(at[n - 1].y)}`
    return d
  }

  /**
   * EXPLORATION (`GraphLook.curve` `spline`):  ONE smooth curve through `points` (a port, the places a long line
   * passes each layer at, the far port):  a cubic between each two, their handles along each point's tangent, so
   * nothing steps.
   * - At a port the tangent is level, out of its side (or up and down from a top or bottom one), reaching half way
   *   to the next point:  a line between next layers is one S, as ELK's splines.
   * - Between, the tangent runs from the point before to the point after (Catmull-Rom), `tension` 0 the roundest,
   *   1 a straight line to each point.
   */
  private static splinePath(points: readonly GraphPoint[], fromSide: GraphPortSide, toSide: GraphPortSide, tension: number): string {
    const segments = GraphLayout.splineSegments(points, fromSide, toSide, tension)
    if (!segments.length) return ""
    let d = `M${round(segments[0][0].x)} ${round(segments[0][0].y)}`
    for (const [, c1, c2, q] of segments)
      d += `C${round(c1.x)} ${round(c1.y)} ${round(c2.x)} ${round(c2.y)} ${round(q.x)} ${round(q.y)}`
    return d
  }

  /** The cubics of `splinePath()`:  each its start, two handles and end. */
  static splineSegments(
    points: readonly GraphPoint[],
    fromSide: GraphPortSide,
    toSide: GraphPortSide,
    tension: number
  ): [GraphPoint, GraphPoint, GraphPoint, GraphPoint][] {
    const at = simplify(points)
    const n = at.length
    if (n < 2) return []
    const out = (side: GraphPortSide): GraphPoint =>
      side === "left" ? { x: -1, y: 0 } : side === "right" ? { x: 1, y: 0 } : side === "top" ? { x: 0, y: -1 } : { x: 0, y: 1 }
    const endTangent = (side: GraphPortSide, from: GraphPoint, to: GraphPoint, sign: 1 | -1): GraphPoint => {
      const dir = out(side)
      const along = dir.x !== 0 ? (to.x - from.x) * dir.x : (to.y - from.y) * dir.y
      // half way across to the next point when the line goes on that way (less, tauter);  a turn back loops out a little
      const reach = along > 0 ? (2.5 - 2 * tension) * Math.max(20, along) : 60
      return { x: dir.x * reach * sign, y: dir.y * reach * sign }
    }
    // between, the tangent's way runs from the point before to the point after;  each handle's length is its own
    // chord's share, so a short span by a long one doesn't loop, and stays within that span's width
    const k = 1 - tension
    const ways = at.map((p, i): GraphPoint | undefined => {
      if (i === 0 || i === n - 1) return undefined
      const x = at[i + 1].x - at[i - 1].x
      const y = at[i + 1].y - at[i - 1].y
      const length = Math.hypot(x, y) || 1
      return { x: x / length, y: y / length }
    })
    const handle = (i: number, toward: number, chord: GraphPoint): GraphPoint => {
      const p = at[i]
      if (i === 0) {
        const tangent = endTangent(fromSide, p, at[1], 1)
        return { x: p.x + tangent.x / 3, y: p.y + tangent.y / 3 }
      }
      if (i === n - 1) {
        const tangent = endTangent(toSide, p, at[n - 2], -1)
        return { x: p.x - tangent.x / 3, y: p.y - tangent.y / 3 }
      }
      const way = ways[i]!
      const reach = Math.hypot(chord.x, chord.y) * ((2 * k) / 3) * toward
      const x = p.x + way.x * reach
      const low = Math.min(p.x, p.x + chord.x * toward)
      const high = Math.max(p.x, p.x + chord.x * toward)
      return { x: Math.min(high, Math.max(low, x)), y: p.y + way.y * reach }
    }
    const segments: [GraphPoint, GraphPoint, GraphPoint, GraphPoint][] = []
    for (let i = 0; i + 1 < n; i++) {
      const p = at[i]
      const q = at[i + 1]
      const chord = { x: q.x - p.x, y: q.y - p.y }
      segments.push([p, handle(i, 1, chord), handle(i + 1, -1, chord), q])
    }
    return segments
  }

  /** A control point `reach` out of `point`, on `side`. */
  private static toward(point: GraphPoint, side: GraphPortSide, reach: number): [number, number] {
    switch (side) {
      case "left":
        return [point.x - reach, point.y]
      case "right":
        return [point.x + reach, point.y]
      case "top":
        return [point.x, point.y - reach]
      case "bottom":
        return [point.x, point.y + reach]
    }
  }

  /** The middle of an edge's path, for its label. */
  static middleOf(edge: Pick<GraphPlacedEdge, "points" | "labelAt">): GraphPoint {
    if (edge.labelAt) return edge.labelAt
    const { points } = edge
    if (points.length % 2 === 1) return points[(points.length - 1) / 2]
    const p = points[points.length / 2 - 1]
    const q = points[points.length / 2]
    return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }
  }

  /** A port's side:  its own, else its kind's, else where most of its edges are drawn from. */
  static sideOf(port: GraphPort, votes: { asSource: number; asTarget: number } | undefined): GraphPortSide {
    if (port.side) return port.side
    const kind = port.kind?.toLowerCase()
    if (kind === "in" || kind === "input") return "left"
    if (kind === "out" || kind === "output") return "right"
    if (!votes) return "right"
    return votes.asTarget > votes.asSource ? "left" : "right"
  }

  private readonly metrics: GraphMetrics
  private readonly options: GraphLayoutOptions
  /** EXPLORATION:  the lines crossing, every level's, counted as each is ordered (`crossingsOf()`). */
  private crossings = 0
  /** EXPLORATION:  the level being routed draws its lines between layers as single curves (`spline`). */
  private splining = false

  private constructor(options: GraphLayoutOptions) {
    this.options = options
    this.metrics = options.metrics ?? GRAPH_METRICS
  }

  private textWidth(text: string, fontSize: number): number {
    return this.options.textWidth?.(text, fontSize) ?? text.length * fontSize * this.metrics.charWidth
  }

  private labelOf(node: GraphNode): string {
    return this.options.label?.(node) ?? node.label ?? node.id
  }

  ////////////////
  // ## One level
  ////////////////

  /** One graph laid out, its coordinates relative to its own top left. */
  private level(
    graph: GraphData,
    prefix: string,
    boundary: readonly GraphPort[],
    boundarySides?: ReadonlyMap<GraphPort, GraphPortSide>
  ): Level {
    const m = this.metrics
    const nodes = graph.nodes ?? []
    const byId = new Map<string, Unit>()
    const units: Unit[] = []
    const edges = graph.edges ?? []

    // Votes for each port's side:  how often it starts an edge, and ends one.
    const votes = new Map<string, { asSource: number; asTarget: number }>()
    const vote = (end: GraphEnd, key: "asSource" | "asTarget") => {
      if (end.port === undefined) return
      const id = `${end.node ?? ""}:${end.port}`
      const tally = votes.get(id) ?? { asSource: 0, asTarget: 0 }
      tally[key]++
      votes.set(id, tally)
    }
    for (const edge of edges) {
      vote(edge.from, "asSource")
      vote(edge.to, "asTarget")
    }

    // 1. Sizes.
    for (const node of nodes) {
      if (!node || typeof node.id !== "string" || byId.has(node.id)) continue
      const path = prefix ? `${prefix}/${node.id}` : node.id
      const unit = this.box(node, path, (port) => GraphLayout.sideOf(port, votes.get(`${node.id}:${port.id}`)))
      byId.set(node.id, unit)
      units.push(unit)
    }

    // Pins:  the enclosing node's ports.  Inside, a left pin STARTS edges, so it's drawn facing right.
    const pins = new Map<string, Unit>()
    for (const port of boundary) {
      const inside = votes.get(`:${port.id}`)
      const side = boundarySides?.get(port) ?? GraphLayout.sideOf(port, inside && flip(inside))
      const pin: Unit = {
        kind: "pin",
        width: 0,
        height: m.portSpacing,
        layer: 0,
        order: 0,
        x: 0,
        y: 0,
        ports: [],
        pin: { port, side: side === "left" || side === "top" ? "left" : "right" }
      }
      pins.set(port.id, pin)
      units.push(pin)
    }

    // Resolve each edge's ends.
    const links: Link[] = []
    edges.forEach((edge, index) => {
      if (!edge?.from || !edge?.to) return
      const from = this.endOf(edge.from, "from", byId, pins, prefix)
      const to = this.endOf(edge.to, "to", byId, pins, prefix)
      if (!from || !to) return
      const id = edge.id ?? `#${index}`
      links.push({ edge, id, from, to, reversed: false, chain: [] })
    })

    // 2. Layers:  by the edges, or a column per group.
    const grouped = this.options.arrange !== "layers" && nodes.some((node) => node && node.group !== undefined)
    // EXPLORATION (`GraphLook.loose`):  nodes with no edges set aside, packed in a grid under the rest at the end
    // (and in groups of one column only:  the column keeps the rest, in order)
    const oneColumn = grouped && new Set(nodes.map((node) => node?.group)).size === 1
    let loose: Unit[] = []
    if ((!grouped || oneColumn) && this.options.look?.loose === "grid") {
      const linked = new Set<Unit>()
      for (const link of links) linked.add(link.from.unit).add(link.to.unit)
      loose = units.filter((unit) => unit.kind === "node" && !linked.has(unit))
      if (loose.length < 2) loose = []
      for (const unit of loose) units.splice(units.indexOf(unit), 1)
    }
    const columnOf = grouped ? this.assignColumns(units, links, graph) : undefined
    if (!grouped) this.assignLayers(units, links)
    // EXPLORATION (`GraphLook.ports` `facing`):  each port on the side its lines go to, now the layers are known
    if (!grouped && this.options.look?.ports === "facing") {
      this.facePorts(units, links)
      for (const link of links) {
        link.from = this.endOf(link.edge.from, "from", byId, pins, prefix) ?? link.from
        link.to = this.endOf(link.edge.to, "to", byId, pins, prefix) ?? link.to
      }
    }

    // 3. Dummies along long edges.
    const layerCount = Math.max(0, ...units.map((unit) => unit.layer)) + 1
    for (const link of links) {
      const [a, b] = link.reversed ? [link.to, link.from] : [link.from, link.to]
      link.chain = [a.unit]
      for (let layer = a.unit.layer + 1; layer < b.unit.layer; layer++) {
        const dummy: Unit = { kind: "dummy", width: 0, height: 4, layer, order: 0, x: 0, y: 0, ports: [] }
        units.push(dummy)
        link.chain.push(dummy)
      }
      link.chain.push(b.unit)
    }

    const layers: Unit[][] = Array.from({ length: layerCount }, () => [])
    for (const unit of units) layers[unit.layer].push(unit)
    layers.forEach((layer) => layer.forEach((unit, order) => (unit.order = order)))

    // Neighbours, for the sweeps:  each segment of each chain, with the y offset it attaches at on each side.
    GraphLayout.linkNeighbours(links, units)

    // 4. Order:  in columns, the nodes by `order` then label, the dummies under them.
    this.order(layers)
    // EXPLORATION (`GraphLook.order`):  the order that crosses the fewest lines, as ELK's layered does
    if (!grouped && this.options.look?.order === "crossings") this.minimiseCrossings(layers, links, units)
    if (!grouped) this.crossings += GraphLayout.crossingsOf(layers)
    if (grouped) {
      const rank = (unit: Unit) => (unit.kind === "node" ? 0 : 1)
      const label = (unit: Unit) => (unit.node ? this.labelOf(unit.node) : "")
      for (const layer of layers) {
        layer.sort(
          (a, b) =>
            rank(a) - rank(b) ||
            (rank(a) === 0
              ? (a.node!.order ?? Infinity) - (b.node!.order ?? Infinity) ||
                label(a).localeCompare(label(b), undefined, { numeric: true })
              : a.order - b.order)
        )
        layer.forEach((unit, order) => (unit.order = order))
      }
    }

    // 5. Coordinates.
    const headers = columnOf?.map((column) => (column?.label ? this.textWidth(column.label, m.portFontSize) + 16 : 0))
    const placed = this.place(
      layers,
      links,
      grouped,
      headers,
      grouped ? graph.rows : undefined
    )
    let { width, height } = placed
    const { layerX, layerWidth } = placed

    // 6. Routes.
    this.splining = !grouped && this.options.look?.curve === "spline"
    const routes = this.route(links, layers, layerX, layerWidth)

    const columns: LevelColumn[] = []
    if (columnOf)
      columnOf.forEach((column, index) => {
        if (!column || !layers[index]?.some((unit) => unit.kind === "node")) return
        columns.push({
          id: column.id,
          label: column.label ?? "",
          x: layerX[index] - 10,
          y: 0,
          width: layerWidth[index] + 20,
          height
        })
      })

    if (loose.length) {
      const hasRest = units.some((unit) => unit.kind === "node")
      const grid = this.packLoose(loose, hasRest ? width : 0, hasRest ? height : m.nodeGap)
      width = Math.max(width, grid.width)
      height = grid.bottom + m.nodeGap
      units.push(...loose)
    }

    // Points per edge.
    const placedEdges: LevelEdge[] = []
    links.forEach((link, index) => {
      const { points, labelAt, room, curve } = routes[index]
      const look = this.options.look
      placedEdges.push({
        edge: link.edge,
        id: link.id,
        points,
        routed: routes[index].routed ?? true,
        // a `spline` look's lines within one column (groups) are routed, drawn as `flow`
        curve: routes[index].routed === false ? undefined : (curve ?? (look?.curve === "spline" || look?.curve === "layered" ? (look.curve === "layered" ? "rounded" : "flow") : look?.curve)),
        tension: curve === "spline" ? (look?.tension ?? 0.5) : undefined,
        room,
        labelAt,
        fromSide: link.from.side,
        toSide: link.to.side,
        fromPath: link.from.path,
        toPath: link.to.path,
        fromPin: link.from.unit.kind === "pin" ? link.from.unit.pin!.port.id : undefined,
        toPin: link.to.unit.kind === "pin" ? link.to.unit.pin!.port.id : undefined
      })
    })

    const levelPins = [...pins.values()].map((pin) => ({
      port: pin.pin!.port,
      side: pin.pin!.side,
      x: pin.pin!.side === "left" ? 0 : width,
      y: pin.y + pin.height / 2
    }))

    return {
      width,
      height,
      units: units.filter((unit) => unit.kind === "node"),
      edges: placedEdges,
      pins: levelPins,
      columns,
      prefix
    }
  }

  /**
   * EXPLORATION (`GraphLook.loose`):  nodes with no edges in a grid from `top`, as wide as `restWidth` (what's laid out
   * above) or a little wider than tall when that's narrower:  in columns, top to bottom then left to right, in their
   * order, each column as wide as its widest.
   */
  private packLoose(loose: Unit[], restWidth: number, top: number): { width: number; bottom: number } {
    const m = this.metrics
    const gapX = m.nodeGap
    const gapY = Math.max(8, m.nodeGap / 2)
    const cellWidth = Math.max(...loose.map((unit) => unit.width))
    const cellHeight = Math.max(...loose.map((unit) => unit.height))
    const area = loose.length * (cellWidth + gapX) * (cellHeight + gapY)
    const target = Math.max(restWidth, Math.sqrt(area * 2.4))
    const columns = Math.max(1, Math.min(loose.length, Math.floor((target + gapX) / (cellWidth + gapX))))
    const rows = Math.ceil(loose.length / columns)
    let x = 0
    let bottom = top
    for (let column = 0; column * rows < loose.length; column++) {
      const cell = loose.slice(column * rows, (column + 1) * rows)
      const width = Math.max(...cell.map((unit) => unit.width))
      let y = top + (restWidth ? m.nodeGap : 0)
      for (const unit of cell) {
        unit.x = x + (width - unit.width) / 2
        unit.y = y
        y += unit.height + gapY
        unit.layer = -1
      }
      bottom = Math.max(bottom, y - gapY)
      x += width + gapX
    }
    return { width: x - gapX, bottom }
  }

  /** The bounds of what a level draws:  its boxes, and its edges but those to its pins. */
  private static insideOf(level: Level): { x: number; y: number; width: number; height: number } {
    const xs: number[] = []
    const ys: number[] = []
    for (const unit of level.units) {
      xs.push(unit.x, unit.x + unit.width)
      ys.push(unit.y, unit.y + unit.height)
    }
    for (const edge of level.edges) {
      if (edge.fromPin !== undefined || edge.toPin !== undefined) continue
      for (const point of edge.points) {
        xs.push(point.x)
        ys.push(point.y)
      }
    }
    if (!xs.length) return { x: 0, y: 0, width: level.width, height: level.height }
    const [x, y] = [Math.min(...xs), Math.min(...ys)]
    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
  }

  /** A node's box:  a leaf sized to its label and ports, or a container round its laid out child graph. */
  private box(node: GraphNode, path: string, sideOf: (port: GraphPort) => GraphPortSide): Unit {
    const m = this.metrics
    const label = this.labelOf(node)
    const ports = (node.ports ?? []).filter((port) => port && typeof port.id === "string")
    const sides = new Map(ports.map((port) => [port, sideOf(port)]))
    const on = (side: GraphPortSide) => ports.filter((port) => sides.get(port) === side)
    const portLabelWidth = (side: GraphPortSide) =>
      Math.max(0, ...on(side).map((port) => (port.label ? this.textWidth(port.label, m.portFontSize) + 6 : 0)))
    const hasChildren = node.children !== undefined
    const childGraph = this.options.openChildren?.get(path)
    const labelWidth = this.textWidth(label, m.fontSize) + 2 * m.paddingX + (hasChildren ? m.toggleWidth : 0)

    const unit: Unit = {
      kind: "node",
      node,
      path,
      width: 0,
      height: 0,
      layer: 0,
      order: 0,
      x: 0,
      y: 0,
      ports: [],
      hasChildren,
      isLoading: this.options.loading?.has(path)
    }

    if (childGraph) {
      const child = this.level(childGraph, path, ports, sides)
      unit.child = child
      // Round what's drawn inside (its boxes, and the edges between them), not the room the child graph keeps for its
      // pins and for edges going round:  the same padding on every side, under the header.  No frame:  none of either.
      const framed = node.frame !== false
      const header = framed ? m.headerHeight : 0
      const padding = framed ? m.containerPadding : 0
      const inside = GraphLayout.insideOf(child)
      unit.width = Math.max(framed ? labelWidth : 0, inside.width + 2 * padding)
      unit.height = header + inside.height + 2 * padding
      const offset = { x: (unit.width - inside.width) / 2 - inside.x, y: header + padding - inside.y }
      for (const pin of child.pins) {
        const side = pin.side
        unit.ports.push({
          port: pin.port,
          side,
          dx: side === "left" ? 0 : unit.width,
          dy: Math.min(unit.height, Math.max(header, offset.y + pin.y))
        })
      }
      unit.childOffset = offset
      this.spread(unit, on("top"), "top")
      this.spread(unit, on("bottom"), "bottom")
      return unit
    }

    const tall = Math.max(on("left").length, on("right").length)
    const wide = Math.max(on("top").length, on("bottom").length)
    unit.height = Math.max(m.nodeHeight, (tall + 1) * m.portSpacing)
    unit.width = Math.max(
      m.minNodeWidth,
      labelWidth + portLabelWidth("left") + portLabelWidth("right"),
      (wide + 1) * m.portSpacing
    )
    for (const side of ["left", "right", "top", "bottom"] as const) this.spread(unit, on(side), side)
    return unit
  }

  /** Place `ports` evenly along `unit`'s `side`. */
  private spread(unit: Unit, ports: GraphPort[], side: GraphPortSide) {
    ports.forEach((port, index) => {
      const along = (index + 1) / (ports.length + 1)
      if (side === "left" || side === "right")
        unit.ports.push({ port, side, dx: side === "left" ? 0 : unit.width, dy: along * unit.height })
      else unit.ports.push({ port, side, dx: along * unit.width, dy: side === "top" ? 0 : unit.height })
    })
  }

  /** Where an edge's end attaches;  `undefined` for an end naming nothing in this graph. */
  private endOf(
    end: GraphEnd,
    role: "from" | "to",
    byId: Map<string, Unit>,
    pins: Map<string, Unit>,
    prefix: string
  ): End | undefined {
    if (!end.node) {
      const pin = end.port !== undefined ? pins.get(end.port) : undefined
      if (!pin) return undefined
      return {
        unit: pin,
        dx: 0,
        dy: pin.height / 2,
        side: pin.pin!.side === "left" ? "right" : "left",
        path: `${prefix}:${end.port}`
      }
    }
    const unit = byId.get(end.node)
    if (!unit) return undefined
    const port = end.port !== undefined ? unit.ports.find((each) => each.port.id === end.port) : undefined
    if (port) return { unit, dx: port.dx, dy: port.dy, side: port.side, path: `${unit.path}:${port.port.id}` }
    return role === "from"
      ? { unit, dx: unit.width, dy: unit.height / 2, side: "right", path: unit.path! }
      : { unit, dx: 0, dy: unit.height / 2, side: "left", path: unit.path! }
  }

  /** Layers:  cycles broken, longest path from the sources, sources pulled next to what they feed;  pins at the sides. */
  private assignLayers(units: Unit[], links: Link[]) {
    const nodes = units.filter((unit) => unit.kind === "node")
    const out = new Map<Unit, Link[]>(nodes.map((unit) => [unit, []]))
    const inDegree = new Map<Unit, number>(nodes.map((unit) => [unit, 0]))
    const between = links.filter((link) => link.from.unit.kind === "node" && link.to.unit.kind === "node")

    for (const link of between) out.get(link.from.unit)!.push(link)
    if (this.options.look?.layering === "greedy") this.breakCyclesGreedily(nodes, between)
    else this.breakCyclesDepthFirst(nodes, out)
    this.layerByLongestPath(units, nodes, links, between, inDegree)
  }

  /** Cycles broken depth first, iteratively:  an edge back to a node still on the stack is turned round. */
  private breakCyclesDepthFirst(nodes: Unit[], out: Map<Unit, Link[]>) {
    const state = new Map<Unit, 1 | 2>()
    for (const root of nodes) {
      if (state.has(root)) continue
      const stack: [Unit, number][] = [[root, 0]]
      state.set(root, 1)
      const outs = (unit: Unit) => out.get(unit)!
      while (stack.length) {
        const top = stack[stack.length - 1]
        const list = outs(top[0])
        if (top[1] >= list.length) {
          state.set(top[0], 2)
          stack.pop()
          continue
        }
        const link = list[top[1]++]
        const next = link.to.unit
        if (next === top[0]) continue
        const seen = state.get(next)
        if (seen === 1) link.reversed = true
        else if (!seen) {
          state.set(next, 1)
          stack.push([next, 0])
        }
      }
    }
  }

  /**
   * EXPLORATION (`GraphLook.layering`):  cycles broken by turning round the fewest edges (Eades, Lin and Smyth's
   * greedy order):  sinks to the end, sources to the front, else the node with the most more out than in;  an edge
   * that runs backwards in that order is turned round.  An edge out of a right side into a left side counts double,
   * so the way ports face is kept where it can be.
   */
  private breakCyclesGreedily(nodes: Unit[], between: Link[]) {
    const weight = (link: Link) => (link.from.side === "right" && link.to.side === "left" ? 2 : 1)
    const outs = new Map<Unit, Link[]>(nodes.map((unit) => [unit, []]))
    const ins = new Map<Unit, Link[]>(nodes.map((unit) => [unit, []]))
    for (const link of between) {
      if (link.from.unit === link.to.unit) continue
      outs.get(link.from.unit)!.push(link)
      ins.get(link.to.unit)!.push(link)
    }
    const left = new Set(nodes)
    const front: Unit[] = []
    const back: Unit[] = []
    const live = (list: Link[], end: "from" | "to") => list.filter((link) => left.has(link[end].unit))
    const remove = (unit: Unit) => left.delete(unit)
    while (left.size) {
      let changed = true
      while (changed) {
        changed = false
        for (const unit of [...left])
          if (!live(outs.get(unit)!, "to").length) {
            back.unshift(unit)
            remove(unit)
            changed = true
          }
        for (const unit of [...left])
          if (!live(ins.get(unit)!, "from").length) {
            front.push(unit)
            remove(unit)
            changed = true
          }
      }
      if (!left.size) break
      let best: Unit | undefined
      let bestScore = -Infinity
      for (const unit of left) {
        const score =
          live(outs.get(unit)!, "to").reduce((sum, link) => sum + weight(link), 0) -
          live(ins.get(unit)!, "from").reduce((sum, link) => sum + weight(link), 0)
        if (score > bestScore) [best, bestScore] = [unit, score]
      }
      front.push(best!)
      remove(best!)
    }
    const rank = new Map([...front, ...back].map((unit, index) => [unit, index]))
    for (const link of between) link.reversed = rank.get(link.from.unit)! > rank.get(link.to.unit)!
  }

  /** Layers by longest path, sources pulled right next to what they feed, pins at the sides;  `GraphLook.layering`'s greedy pulls each node tight. */
  private layerByLongestPath(units: Unit[], nodes: Unit[], links: Link[], between: Link[], inDegree: Map<Unit, number>) {
    // Longest path, in topological order.
    const succ = new Map<Unit, Unit[]>(nodes.map((unit) => [unit, []]))
    const pred = new Map<Unit, Unit[]>(nodes.map((unit) => [unit, []]))
    for (const link of between) {
      const [a, b] = link.reversed ? [link.to.unit, link.from.unit] : [link.from.unit, link.to.unit]
      if (a === b) continue
      succ.get(a)!.push(b)
      pred.get(b)!.push(a)
      inDegree.set(b, inDegree.get(b)! + 1)
    }
    const queue = nodes.filter((unit) => inDegree.get(unit) === 0)
    const topo: Unit[] = []
    for (let i = 0; i < queue.length; i++) {
      const unit = queue[i]
      topo.push(unit)
      for (const next of succ.get(unit)!) {
        next.layer = Math.max(next.layer, unit.layer + 1)
        inDegree.set(next, inDegree.get(next)! - 1)
        if (inDegree.get(next) === 0) queue.push(next)
      }
    }
    // Sources pulled right, next to the nearest node they feed.
    for (let i = topo.length - 1; i >= 0; i--) {
      const unit = topo[i]
      const nexts = succ.get(unit)!
      if (pred.get(unit)!.length === 0 && nexts.length)
        unit.layer = Math.max(unit.layer, Math.min(...nexts.map((next) => next.layer)) - 1)
    }
    // EXPLORATION:  each node moved, within what its edges allow, to where its edges are shortest
    if (this.options.look?.layering === "greedy")
      for (let round = 0; round < 4; round++)
        for (const unit of topo) {
          const before = pred.get(unit)!
          const after = succ.get(unit)!
          if (!before.length || !after.length) continue
          const low = Math.max(...before.map((each) => each.layer)) + 1
          const high = Math.min(...after.map((each) => each.layer)) - 1
          if (high <= low) continue
          const cost = (layer: number) =>
            before.reduce((sum, each) => sum + layer - each.layer, 0) + after.reduce((sum, each) => sum + each.layer - layer, 0)
          let best = unit.layer
          for (let layer = low; layer <= high; layer++) if (cost(layer) < cost(best)) best = layer
          unit.layer = best
        }

    // Pins:  left ones before every node, right ones after.
    const pins = units.filter((unit) => unit.kind === "pin")
    const hasLeft = pins.some((pin) => pin.pin!.side === "left")
    if (hasLeft) for (const unit of nodes) unit.layer++
    const last = Math.max(0, ...nodes.map((unit) => unit.layer))
    for (const pin of pins) pin.layer = pin.pin!.side === "left" ? 0 : last + (nodes.length ? 1 : 0)

    // Links between pins and nodes go forward or are turned round.
    for (const link of links)
      if (link.from.unit.kind === "pin" || link.to.unit.kind === "pin")
        link.reversed = link.from.unit.layer > link.to.unit.layer
  }

  /** Each segment of each chain, with the y offset it attaches at on each side, as `up` and `down` (afresh). */
  private static linkNeighbours(links: Link[], units: Unit[]) {
    for (const unit of units) {
      unit.up = undefined
      unit.down = undefined
    }
    for (const link of links) {
      const [a, b] = link.reversed ? [link.to, link.from] : [link.from, link.to]
      for (let i = 0; i + 1 < link.chain.length; i++) {
        const u = link.chain[i]
        const v = link.chain[i + 1]
        if (u.layer === v.layer) continue
        const uOffset = i === 0 ? a.dy : u.height / 2
        const vOffset = i + 1 === link.chain.length - 1 ? b.dy : v.height / 2
        ;(u.down ??= []).push({ unit: v, mine: uOffset, theirs: vOffset })
        ;(v.up ??= []).push({ unit: u, mine: vOffset, theirs: uOffset })
      }
    }
  }

  /** Where a segment meets `unit`, along its layer:  its place, and how far down its side (0 to 1). */
  private static at(unit: Unit, offset: number): number {
    return unit.order + offset / Math.max(1, unit.height)
  }

  /**
   * EXPLORATION:  how many times the segments between each pair of next layers cross, by where they attach
   * (`at()`):  two cross when their ends are in opposite orders on the two sides.
   */
  static crossingsOf(layers: Unit[][]): number {
    let total = 0
    for (let i = 0; i + 1 < layers.length; i++) {
      const segments: [number, number][] = []
      for (const unit of layers[i])
        for (const each of unit.down ?? [])
          if (each.unit.layer === i + 1)
            segments.push([GraphLayout.at(unit, each.mine), GraphLayout.at(each.unit, each.theirs)])
      for (let a = 0; a < segments.length; a++)
        for (let b = a + 1; b < segments.length; b++)
          if ((segments[a][0] - segments[b][0]) * (segments[a][1] - segments[b][1]) < 0) total++
    }
    return total
  }

  /**
   * EXPLORATION (`GraphLook.order`):  each layer ordered to cross as few lines as possible, as ELK's layered does.
   * - Sweeps down and up, each unit moved to the median (then, another try, the mean) of where its neighbours
   *   attach;  the order with the fewest crossings kept, from several starts.
   * - Then neighbours swapped while a swap crosses fewer (transpose).
   * - Then each box's ports on a side put in the order of what they reach, and the swaps tried again.
   */
  private minimiseCrossings(layers: Unit[][], links: Link[], units: Unit[]) {
    const snapshot = () => layers.map((layer) => [...layer])
    const restore = (saved: Unit[][]) =>
      saved.forEach((layer, index) => {
        layers[index] = layer
        layer.forEach((unit, order) => (unit.order = order))
      })
    const sweep = (layer: Unit[], side: "up" | "down", median: boolean) => {
      const key = new Map<Unit, number>()
      for (const unit of layer) {
        const near = (unit[side] ?? []).map((each) => GraphLayout.at(each.unit, each.theirs)).sort((a, b) => a - b)
        if (!near.length) key.set(unit, unit.order)
        else if (median) {
          const mid = near.length >> 1
          key.set(unit, near.length % 2 ? near[mid] : (near[mid - 1] + near[mid]) / 2)
        } else key.set(unit, near.reduce((sum, each) => sum + each, 0) / near.length)
      }
      layer.sort((a, b) => key.get(a)! - key.get(b)! || a.order - b.order)
      layer.forEach((unit, order) => (unit.order = order))
    }
    let best = snapshot()
    let bestCount = GraphLayout.crossingsOf(layers)
    for (const median of [true, false]) {
      restore(best)
      for (let round = 0; round < 24; round++) {
        if (round % 2 === 0) for (let i = 1; i < layers.length; i++) sweep(layers[i], "up", median)
        else for (let i = layers.length - 2; i >= 0; i--) sweep(layers[i], "down", median)
        const count = GraphLayout.crossingsOf(layers)
        if (count < bestCount) [best, bestCount] = [snapshot(), count]
      }
    }
    restore(best)
    this.transpose(layers)
    this.orderPorts(layers, links, units)
    GraphLayout.linkNeighbours(links, units)
    this.transpose(layers)
  }

  /** Next units in a layer swapped while the swap crosses fewer lines, up and down. */
  private transpose(layers: Unit[][]) {
    const crossingsBetween = (a: Unit, b: Unit) => {
      // a above b:  a segment of a's and one of b's cross when a's far end is below b's
      let count = 0
      for (const side of ["up", "down"] as const)
        for (const p of a[side] ?? [])
          for (const q of b[side] ?? [])
            if (GraphLayout.at(p.unit, p.theirs) > GraphLayout.at(q.unit, q.theirs)) count++
      return count
    }
    for (let pass = 0; pass < 8; pass++) {
      let better = false
      for (const layer of layers)
        for (let i = 0; i + 1 < layer.length; i++) {
          const [a, b] = [layer[i], layer[i + 1]]
          if (crossingsBetween(b, a) < crossingsBetween(a, b)) {
            layer[i] = b
            layer[i + 1] = a
            b.order = i
            a.order = i + 1
            better = true
          }
        }
      if (!better) break
    }
  }

  /**
   * Each leaf box's ports on its left and right sides in the order of where their lines go (the mean place of what
   * they reach), so its lines leave it without crossing;  a port with no line keeps its place after those.
   */
  private orderPorts(layers: Unit[][], links: Link[], units: Unit[]) {
    const reach = new Map<string, number[]>()
    const note = (unit: Unit, side: GraphPortSide, path: string, place: number) => {
      const key = `${unit.path}|${side}|${path}`
      ;(reach.get(key) ?? reach.set(key, []).get(key)!).push(place)
    }
    for (const link of links) {
      const chain = link.reversed ? [...link.chain].reverse() : link.chain
      const [from, to] = [link.from, link.to]
      const next = chain[1]
      const before = chain[chain.length - 2]
      if (next && from.unit.kind === "node") note(from.unit, from.side, from.path, next.order + (next === to.unit ? to.dy / Math.max(1, to.unit.height) : 0.5))
      if (before && to.unit.kind === "node") note(to.unit, to.side, to.path, before.order + (before === from.unit ? from.dy / Math.max(1, from.unit.height) : 0.5))
    }
    void layers
    for (const unit of units) {
      if (unit.kind !== "node" || unit.child) continue
      for (const side of ["left", "right"] as const) {
        const ports = unit.ports.filter((port) => port.side === side)
        if (ports.length < 2) continue
        const slots = ports.map((port) => port.dy).sort((a, b) => a - b)
        const placeOf = (port: (typeof ports)[number]) => {
          const list = reach.get(`${unit.path}|${side}|${unit.path}:${port.port.id}`)
          return list?.length ? list.reduce((sum, each) => sum + each, 0) / list.length : Infinity
        }
        const sorted = [...ports].sort((a, b) => placeOf(a) - placeOf(b) || a.dy - b.dy)
        sorted.forEach((port, index) => (port.dy = slots[index]))
      }
    }
    // the ends of each line follow their ports
    for (const link of links)
      for (const end of [link.from, link.to]) {
        if (end.unit.kind !== "node") continue
        const port = end.unit.ports.find((each) => `${end.unit.path}:${each.port.id}` === end.path)
        if (port) end.dy = port.dy
      }
  }

  /** Order within each layer:  barycentre sweeps, down then up, keeping the best. */
  private order(layers: Unit[][]) {
    const position = (unit: Unit, offset: number) => unit.order + offset / Math.max(1, unit.height)
    const sweep = (layer: Unit[], side: "up" | "down") => {
      const centre = new Map<Unit, number>()
      for (const unit of layer) {
        const near = unit[side]
        if (!near?.length) centre.set(unit, unit.order)
        else centre.set(unit, near.reduce((sum, each) => sum + position(each.unit, each.theirs), 0) / near.length)
      }
      layer.sort((a, b) => centre.get(a)! - centre.get(b)! || a.order - b.order)
      layer.forEach((unit, order) => (unit.order = order))
    }
    for (let round = 0; round < 6; round++) {
      if (round % 2 === 0) for (let i = 1; i < layers.length; i++) sweep(layers[i], "up")
      else for (let i = layers.length - 2; i >= 0; i--) sweep(layers[i], "down")
    }
  }

  /**
   * x by layer, y pulled towards neighbours without overlapping;  the level's size, and each layer's x and width.
   * - `grouped`:  each column's nodes stacked from the top under its header (`headers`, each one's width), as a rack
   *   is drawn;  only pins are pulled towards what they reach.
   */
  private place(
    layers: Unit[][],
    links: Link[],
    grouped = false,
    headers?: number[],
    rowOrder?: string[]
  ): { width: number; height: number; layerX: number[]; layerWidth: number[] } {
    const m = this.metrics
    const gapAfter = (unit: Unit, next?: Unit) => GraphLayout.gapBetween(unit, next, m.nodeGap)

    // x:  each layer as wide as its widest box (or header), boxes centred in it;  busier gaps are wider.
    const crossings = new Array(layers.length).fill(0)
    for (const link of links) for (let i = 0; i + 1 < link.chain.length; i++) crossings[link.chain[i].layer]++
    const layerX: number[] = []
    const layerWidth: number[] = []
    let x = 0
    layers.forEach((layer, index) => {
      const width = Math.max(0, headers?.[index] ?? 0, ...layer.map((unit) => unit.width))
      for (const unit of layer) unit.x = x + (width - unit.width) / 2
      layerX.push(x)
      layerWidth.push(width)
      x += width + m.layerGap + Math.min(60, Math.sqrt(crossings[index]) * 6)
    })

    const pull = (layer: Unit[], side: "up" | "down") => {
      const wanted = layer.map((unit) => {
        const near = [...(unit[side] ?? []), ...(unit[side === "up" ? "down" : "up"] ?? [])]
        if (!near.length) return unit.y
        return near.reduce((sum, each) => sum + each.unit.y + each.theirs - each.mine, 0) / near.length
      })
      GraphLayout.separate(layer, wanted, gapAfter)
    }

    // y:  stacked, then (layers) pulled towards the neighbours' attachment points, in a few sweeps.
    // Room above for headers (none without labels:  a row's gap, for edges going round the top).
    const top = grouped ? (headers?.some((width) => width > 0) ? m.headerHeight + 8 : m.nodeGap) : 0
    for (const layer of layers) {
      let y = top
      layer.forEach((unit, index) => {
        unit.y = y
        y += unit.height + gapAfter(unit, layer[index + 1])
      })
    }
    // Rows (a grid):  each row starts at one height across the columns, as tall as its tallest cell.
    const rowOf = (unit: Unit) => (unit.kind === "node" ? unit.node!.row : undefined)
    const rowIds = [
      ...new Set(
        layers
          .flat()
          .map(rowOf)
          .filter((row): row is string => row !== undefined)
      )
    ]
    if (grouped && rowIds.length) {
      const listed = (rowOrder ?? []).filter((row) => rowIds.includes(row))
      const rest = rowIds
        .filter((row) => !listed.includes(row))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      const rows = [...listed, ...rest]
      const cellHeight = (layer: Unit[], row: string) => {
        const cell = layer.filter((unit) => rowOf(unit) === row)
        return cell.reduce((sum, unit, index) => sum + unit.height + gapAfter(unit, cell[index + 1]), 0)
      }
      const rowY = new Map<string, number>()
      let y = top
      for (const row of rows) {
        rowY.set(row, y)
        y += Math.max(0, ...layers.map((layer) => cellHeight(layer, row))) + m.rowGap
      }
      const below = y
      for (const layer of layers) {
        const at = new Map(rowY)
        const hasRows = layer.some((unit) => rowOf(unit) !== undefined)
        let rest = hasRows ? below : top
        const placed = layer.filter((unit) => unit.kind === "node")
        placed.forEach((unit, index) => {
          const row = rowOf(unit)
          const next = placed.slice(index + 1).find((each) => rowOf(each) === row)
          if (row === undefined) {
            unit.y = rest
            rest += unit.height + gapAfter(unit, next)
          } else {
            unit.y = at.get(row)!
            at.set(row, unit.y + unit.height + gapAfter(unit, next))
          }
        })
      }
      // A long edge's dummies:  at the height its neighbours pull it to, moved to the nearest free gap in its column
      // (not stacked under the rows, which sent edges on long jogs down and back).
      const dummies = layers.map((layer) => layer.filter((unit) => unit.kind === "dummy"))
      for (let round = 0; round < 4; round++)
        layers.forEach((layer, index) => {
          const taken = layer
            .filter((unit) => unit.kind === "node")
            .map((unit) => [unit.y - 8, unit.y + unit.height + 8])
          for (const dummy of dummies[index]) {
            const near = [...(dummy.up ?? []), ...(dummy.down ?? [])]
            let y = near.length
              ? near.reduce((sum, each) => sum + each.unit.y + each.theirs - each.mine, 0) / near.length
              : dummy.y
            for (let tries = 0; tries < taken.length + 1; tries++) {
              const hit = taken.find(([low, high]) => y + dummy.height > low && y < high)
              if (!hit) break
              y = y + dummy.height / 2 - hit[0] < hit[1] - y ? hit[0] - dummy.height : hit[1]
            }
            dummy.y = Math.max(0, y)
            taken.push([dummy.y - 3, dummy.y + dummy.height + 3])
          }
        })
    }
    if (grouped) {
      const pinsOnly = (layer: Unit[]) => layer.length > 0 && layer.every((unit) => unit.kind === "pin")
      for (let round = 0; round < 2; round++)
        for (const layer of layers) if (pinsOnly(layer)) pull(layer, round % 2 ? "up" : "down")
      for (const layer of layers)
        if (pinsOnly(layer)) {
          const shift = Math.max(0, top - Math.min(...layer.map((unit) => unit.y)))
          for (const unit of layer) unit.y += shift
        }
    } else {
      const tallest = Math.max(
        0,
        ...layers.map((layer) =>
          layer.reduce((sum, unit, index) => sum + unit.height + gapAfter(unit, layer[index + 1]), 0)
        )
      )
      for (const layer of layers) {
        const used = layer.reduce((sum, unit, index) => sum + unit.height + gapAfter(unit, layer[index + 1]), 0)
        for (const unit of layer) unit.y += (tallest - used) / 2
      }
      const look = this.options.look
      if (look?.place === "balanced") GraphLayout.balance(layers, gapAfter)
      else
        for (let round = 0; round < 8; round++) {
          if (round % 2 === 0) for (let i = 1; i < layers.length; i++) pull(layers[i], "up")
          else for (let i = layers.length - 2; i >= 0; i--) pull(layers[i], "down")
        }
      if (look?.curve === "spline") GraphLayout.straighten(layers, links, gapAfter, look.straighten ?? 1)
    }

    // Normalised to start at 0, with a row's gap above and below for edges going round.
    const all = layers.flat()
    const least = Math.min(0, ...all.map((unit) => unit.y)) - (grouped ? 0 : m.nodeGap)
    for (const unit of all) unit.y -= least
    const width = Math.max(0, ...all.map((unit) => unit.x + unit.width))
    const height = Math.max(0, ...all.map((unit) => unit.y + unit.height)) + m.nodeGap
    return { width, height, layerX, layerWidth }
  }

  /**
   * EXPLORATION (`GraphLook.ports` `facing`):  a closed box's left and right ports each moved to the side most of its
   * lines' other ends lie (a later layer:  right;  an earlier one:  left;  the same layer:  no vote), then each side's
   * ports spread evenly down it again, in their order.
   */
  private facePorts(units: Unit[], links: Link[]) {
    const votes = new Map<string, number>()
    const vote = (end: End, other: End) => {
      const port = end.path.includes(":") ? end.path : undefined
      if (!port || end.unit.kind !== "node" || other.unit.layer === end.unit.layer) return
      votes.set(port, (votes.get(port) ?? 0) + Math.sign(other.unit.layer - end.unit.layer))
    }
    for (const link of links) {
      vote(link.from, link.to)
      vote(link.to, link.from)
    }
    for (const unit of units) {
      if (unit.kind !== "node" || unit.child || unit.node?.ports?.some((port) => port.side)) continue
      let moved = false
      for (const each of unit.ports) {
        if (each.side !== "left" && each.side !== "right") continue
        const tally = votes.get(`${unit.path}:${each.port.id}`) ?? 0
        const side = tally > 0 ? "right" : tally < 0 ? "left" : each.side
        if (side !== each.side) {
          each.side = side
          moved = true
        }
      }
      if (!moved) continue
      for (const side of ["left", "right"] as const) {
        const list = unit.ports.filter((each) => each.side === side)
        list.forEach((each, at) => {
          each.dx = side === "left" ? 0 : unit.width
          each.dy = ((at + 1) / (list.length + 1)) * unit.height
        })
      }
    }
  }

  /**
   * EXPLORATION (`GraphLook.place` `balanced`):  each unit's height down its layer, as Brandes and Köpf place them.
   * - Four times over (layers left to right, or right to left;  packed from the top, or from the bottom):  each unit
   *   joined in one block with the median of its neighbours in the layer before, where no joined pair crosses another
   *   and a long line's own run (dummy to dummy) wins over a segment crossing it;  a block's attachment points level,
   *   so a line through it runs straight.
   * - Each four packed tight, block by block;  then lined up with the shortest of them and each unit put at the mean
   *   of its middle two heights.  Finally, units kept apart in their layer.
   */
  private static balance(layers: Unit[][], gapAfter: (unit: Unit, next?: Unit) => number) {
    const ids = new Map<Unit, number>()
    layers.flat().forEach((unit, index) => ids.set(unit, index))
    const key = (a: Unit, b: Unit) => `${ids.get(a)}>${ids.get(b)}`
    const index = new Map<Unit, number>()
    for (const layer of layers) layer.forEach((unit, at) => index.set(unit, at))
    // segments crossing a long line's inner run (dummy to dummy) give way to it
    const marked = new Set<string>()
    for (const layer of layers) {
      const segments = layer.flatMap((unit) => (unit.down ?? []).map((each) => [unit, each.unit] as const))
      const inner = segments.filter(([a, b]) => a.kind === "dummy" && b.kind === "dummy")
      if (!inner.length) continue
      for (const [a, b] of segments) {
        if (a.kind === "dummy" && b.kind === "dummy") continue
        if (inner.some(([c, d]) => (index.get(a)! - index.get(c)!) * (index.get(b)! - index.get(d)!) < 0)) marked.add(key(a, b))
      }
    }
    type Frame = { flipY: boolean; backwards: boolean }
    const frames: Frame[] = [
      { flipY: false, backwards: false },
      { flipY: false, backwards: true },
      { flipY: true, backwards: false },
      { flipY: true, backwards: true }
    ]
    const results = frames.map(({ flipY, backwards }) => {
      // in this frame:  layers in sweep order, each top to bottom;  offsets measured from the frame's top
      const sweep = (backwards ? [...layers].reverse() : layers).map((layer) => (flipY ? [...layer].reverse() : layer))
      const at = new Map<Unit, number>()
      for (const layer of sweep) layer.forEach((unit, position) => at.set(unit, position))
      const offset = (unit: Unit, by: number) => (flipY ? unit.height - by : by)
      const gap = (above: Unit, below: Unit) => (flipY ? gapAfter(below, above) : gapAfter(above, below))
      const root = new Map<Unit, Unit>()
      const align = new Map<Unit, Unit>()
      const rel = new Map<Unit, number>()
      for (const unit of ids.keys()) {
        root.set(unit, unit)
        align.set(unit, unit)
        rel.set(unit, 0)
      }
      for (const layer of sweep) {
        let r = -1
        for (const v of layer) {
          const near = ((backwards ? v.down : v.up) ?? [])
            .map((each) => ({ ...each, place: at.get(each.unit)! + offset(each.unit, each.theirs) / Math.max(1, each.unit.height) }))
            .sort((a, b) => a.place - b.place)
          if (!near.length) continue
          const d = near.length
          const medians = d % 2 ? [near[(d - 1) / 2]] : [near[d / 2 - 1], near[d / 2]]
          for (const each of medians) {
            if (align.get(v) !== v) break
            const w = each.unit
            if (marked.has(backwards ? key(v, w) : key(w, v))) continue
            if (align.get(w) !== w && root.get(w) === w) continue
            const position = at.get(w)!
            if (position <= r) continue
            // w's block's last unit is w itself (blocks grow one layer at a time):  v joins below it
            if (align.get(w) !== root.get(w)) continue
            align.set(w, v)
            root.set(v, root.get(w)!)
            align.set(v, root.get(v)!)
            rel.set(v, rel.get(w)! + offset(w, each.theirs) - offset(v, each.mine))
            r = position
          }
        }
      }
      // packed tight from the frame's top, block by block
      const above = new Map<Unit, Unit>()
      for (const layer of sweep) layer.forEach((unit, position) => position && above.set(unit, layer[position - 1]))
      const blockY = new Map<Unit, number>()
      const placeBlock = (block: Unit) => {
        if (blockY.has(block)) return
        blockY.set(block, 0)
        let y = 0
        let w = block
        do {
          const p = above.get(w)
          if (p) {
            const pr = root.get(p)!
            placeBlock(pr)
            y = Math.max(y, blockY.get(pr)! + rel.get(p)! + p.height + gap(p, w) - rel.get(w)!)
          }
          w = align.get(w)!
        } while (w !== block)
        blockY.set(block, y)
      }
      const ys = new Map<Unit, number>()
      for (const unit of ids.keys()) {
        const block = root.get(unit)!
        placeBlock(block)
        const y = blockY.get(block)! + rel.get(unit)!
        ys.set(unit, flipY ? -(y + unit.height) : y)
      }
      return ys
    })
    // lined up with the shortest:  top-packed by their tops, bottom-packed by their bottoms
    const extent = (ys: Map<Unit, number>) => {
      let low = Infinity
      let high = -Infinity
      for (const [unit, y] of ys) {
        low = Math.min(low, y)
        high = Math.max(high, y + unit.height)
      }
      return { low, high }
    }
    const extents = results.map(extent)
    const shortest = extents.reduce((best, each, at) => (each.high - each.low < extents[best].high - extents[best].low ? at : best), 0)
    results.forEach((ys, at) => {
      const shift = frames[at].flipY ? extents[shortest].high - extents[at].high : extents[shortest].low - extents[at].low
      for (const [unit, y] of ys) ys.set(unit, y + shift)
    })
    for (const layer of layers) {
      const wanted = layer.map((unit) => {
        const four = results.map((ys) => ys.get(unit)!).sort((a, b) => a - b)
        return (four[1] + four[2]) / 2
      })
      GraphLayout.separate(layer, wanted, gapAfter)
    }
  }

  /**
   * EXPLORATION (`GraphLook.straighten`):  each long line's places in the layers it passes moved towards the straight
   * line between its two ends, `by` of the way, within the room between the units above and below each (its order
   * kept, so no box is crossed), so its one curve bends little.
   */
  private static straighten(layers: Unit[][], links: Link[], gapAfter: (unit: Unit, next?: Unit) => number, by: number) {
    for (let round = 0; round < 4; round++)
      for (const link of links) {
        if (link.chain.length <= 2) continue
        const [a, b] = link.reversed ? [link.to, link.from] : [link.from, link.to]
        const ya = a.unit.y + a.dy
        const yb = b.unit.y + b.dy
        const n = link.chain.length - 1
        for (let i = 1; i < n; i++) {
          const dummy = link.chain[i]
          if (dummy.kind !== "dummy") continue
          const target = ya + ((yb - ya) * i) / n - dummy.height / 2
          const want = dummy.y + (target - dummy.y) * by
          const layer = layers[dummy.layer]
          const above = layer[dummy.order - 1]
          const below = layer[dummy.order + 1]
          const low = above ? above.y + above.height + gapAfter(above, dummy) : -Infinity
          const high = below ? below.y - gapAfter(dummy, below) - dummy.height : Infinity
          dummy.y = low > high ? (low + high) / 2 : Math.min(high, Math.max(low, want))
        }
      }
  }

  /** Columns:  a layer per group, in the graph's `groups` order, then the rest, then nodes with none;  pins at the sides. */
  private assignColumns(units: Unit[], links: Link[], graph: GraphData): (GraphGroup | undefined)[] {
    const nodes = units.filter((unit) => unit.kind === "node")
    const used = new Set(nodes.map((unit) => unit.node!.group).filter((group): group is string => group !== undefined))
    const order: GraphGroup[] = []
    for (const group of graph.groups ?? [])
      if (used.has(group.id) && !order.some((each) => each.id === group.id)) order.push(group)
    for (const id of used) if (!order.some((each) => each.id === id)) order.push({ id, label: id })
    const ungrouped = nodes.some((unit) => unit.node!.group === undefined)
    const pins = units.filter((unit) => unit.kind === "pin")
    const offset = pins.some((pin) => pin.pin!.side === "left") ? 1 : 0
    for (const unit of nodes) {
      const index = order.findIndex((each) => each.id === unit.node!.group)
      unit.layer = offset + (index < 0 ? order.length : index)
    }
    const last = offset + order.length + (ungrouped ? 1 : 0) - 1
    for (const pin of pins) pin.layer = pin.pin!.side === "left" ? 0 : last + 1
    for (const link of links) link.reversed = link.from.unit.layer > link.to.unit.layer
    const columns: (GraphGroup | undefined)[] = []
    order.forEach((group, index) => (columns[offset + index] = group))
    if (ungrouped) columns[offset + order.length] = { id: "", label: "" }
    return columns
  }

  /**
   * Each link's route, square, in draw order (from its start to its end):  never under a box.
   * - Out of its start port into the gutter on that side;  each dummy is a gap its layer leaves free, crossed
   *   level;  the end port is entered from its side's gutter, crossing the end's layer at a row gap first if need be
   *   (a back edge, an edge within one column).
   * - Within one layer (a column):  round whichever side, left or right, is less busy along its length.
   * - Lanes:  the vertical runs that overlap in a gutter are spread across it, so parallel edges don't lie on one
   *   another;  runs that don't overlap share a lane.
   */
  private route(
    links: Link[],
    layers: Unit[][],
    layerX: number[],
    layerWidth: number[]
  ): { points: GraphPoint[]; labelAt?: GraphPoint; room?: number[]; curve?: GraphLook["curve"]; routed?: boolean }[] {
    const m = this.metrics
    const count = layers.length
    const gutterX = (g: number) => {
      if (count === 0) return 0
      if (g <= 0) return layerX[0] - m.layerGap / 2
      if (g >= count) return layerX[count - 1] + layerWidth[count - 1] + m.layerGap / 2
      return (layerX[g - 1] + layerWidth[g - 1] + layerX[g]) / 2
    }
    const gutterRoom = (g: number) =>
      g <= 0 || g >= count ? m.layerGap * 0.6 : (layerX[g] - layerX[g - 1] - layerWidth[g - 1]) * 0.7
    const gapAfter = (unit: Unit, next?: Unit) => GraphLayout.gapBetween(unit, next, m.nodeGap)

    /** A free y to cross `layer` at, near `y` (and near `unit`, when it's in that layer). */
    const crossingY = (layer: number, y: number, unit?: Unit) => {
      const list = layers[layer] ?? []
      const gaps: number[] = []
      if (list.length) gaps.push(list[0].y - m.nodeGap / 2)
      list.forEach((each, index) => gaps.push(each.y + each.height + gapAfter(each, list[index + 1]) / 2))
      const near = unit && unit.layer === layer ? unit.y + unit.height / 2 : y
      return gaps.reduce((best, gap) => (Math.abs(gap - near) < Math.abs(best - near) ? gap : best), gaps[0] ?? y)
    }

    type Run = { route: number; index: number; g: number; low: number; high: number; first?: boolean; last?: boolean }
    const runs: Run[] = []
    /**
     * `link`'s route.  An edge whose ends are in one layer (a column's) must cross it once:  near its END (its long
     * run in the start's gutter) or near its START (its long run in the end's gutter);  `nearStart` picks.
     */
    const routeOf = (link: Link, route: number, nearStart: boolean, into: Run[]): GraphPoint[] => {
      const chain = link.reversed ? [...link.chain].reverse() : link.chain
      const { from, to } = link
      const start = { x: from.unit.x + from.dx, y: from.unit.y + from.dy }
      const end = { x: to.unit.x + to.dx, y: to.unit.y + to.dy }
      const points: GraphPoint[] = [start]
      const firstRun = into.length
      let g = from.side === "left" ? from.unit.layer : from.unit.layer + 1
      let y = start.y
      /** Down or up the gutter `g` to `ny`. */
      const along = (ny: number) => {
        points.push({ x: gutterX(g), y })
        into.push({ route, index: points.length - 1, g, low: Math.min(y, ny), high: Math.max(y, ny) })
        points.push({ x: gutterX(g), y: ny })
        y = ny
      }
      /** Across layer `layer` at `ny`, to its other gutter. */
      const across = (layer: number, ny: number) => {
        along(ny)
        g = g === layer ? layer + 1 : layer
      }
      for (const dummy of chain.slice(1, -1)) {
        const layer = dummy.layer
        while (g !== layer && g !== layer + 1) {
          const crossing = g < layer ? g : g - 1
          across(crossing, crossingY(crossing, y))
        }
        across(layer, dummy.y + dummy.height / 2)
      }
      const need = to.side === "left" ? to.unit.layer : to.unit.layer + 1
      while (g !== need) {
        const crossing = g < need ? g : g - 1
        const near = crossing === from.unit.layer && (nearStart || crossing !== to.unit.layer) ? from.unit : to.unit
        across(
          crossing,
          crossingY(crossing, y, crossing === to.unit.layer || crossing === from.unit.layer ? near : undefined)
        )
      }
      along(end.y)
      points.push(end)
      if (into[firstRun]) into[firstRun].first = true
      if (into.length > firstRun) into[into.length - 1].last = true
      return points
    }

    /** How busy `candidate`'s runs would make their gutters:  the length they share with the runs already there. */
    const busy = (candidate: Run[]) => {
      let load = 0
      for (const run of candidate)
        for (const other of runs)
          if (other.g === run.g) load += Math.max(0, Math.min(run.high, other.high) - Math.max(run.low, other.low) + 4)
      return load
    }

    // Edges between layers first;  then the ones within a layer (a column), longest first, each round the
    // less busy side.
    const routes: GraphPoint[][] = new Array(links.length)
    const within = (link: Link) => link.from.unit.layer === link.to.unit.layer && link.chain.length <= 2
    // EXPLORATION (`GraphLook.curve` `spline`):  a line between layers is its ports and the places it passes each
    // layer at, for ONE curve through them (`splinePath()`):  no gutters, no lanes
    const splined = new Set<number>()
    // EXPLORATION (`GraphLook.curve` `layered`):  a line that shares no port with another is drawn as ELK's layered
    // splines are:  level through each layer it passes, one S across each gap;  lines fanning from (or into) one port
    // keep their shared run down the gap, its turns rounded
    const free = new Set<number>()
    const sharers = new Map<string, number>()
    for (const link of links) for (const end of [link.from, link.to]) sharers.set(end.path, (sharers.get(end.path) ?? 0) + 1)
    const layered = this.options.look?.curve === "layered"
    links.forEach((link, route) => {
      if (within(link)) return
      if (layered && (sharers.get(link.from.path) ?? 0) < 2 && (sharers.get(link.to.path) ?? 0) < 2) {
        const chain = link.reversed ? [...link.chain].reverse() : link.chain
        const forward = link.from.unit.layer <= link.to.unit.layer
        const through = chain.slice(1, -1).flatMap((dummy) => {
          const y = dummy.y + dummy.height / 2
          const left = { x: layerX[dummy.layer], y }
          const right = { x: layerX[dummy.layer] + layerWidth[dummy.layer], y }
          return forward ? [left, right] : [right, left]
        })
        routes[route] = [
          { x: link.from.unit.x + link.from.dx, y: link.from.unit.y + link.from.dy },
          ...through,
          { x: link.to.unit.x + link.to.dx, y: link.to.unit.y + link.to.dy }
        ]
        free.add(route)
        splined.add(route)
        return
      }
      if (this.splining) {
        routes[route] = this.splineThrough(link, layers, layerX, layerWidth)
        splined.add(route)
      } else routes[route] = routeOf(link, route, false, runs)
    })
    const span = (link: Link) => Math.abs(link.from.unit.y + link.from.dy - (link.to.unit.y + link.to.dy))
    const inLayer = links.map((link, route) => ({ link, route })).filter(({ link }) => within(link))
    inLayer.sort((a, b) => span(b.link) - span(a.link))
    for (const { link, route } of inLayer) {
      const nearEnd: Run[] = []
      const nearStart: Run[] = []
      const a = routeOf(link, route, false, nearEnd)
      const b = routeOf(link, route, true, nearStart)
      const pickStart = busy(nearStart) < busy(nearEnd)
      routes[route] = pickStart ? b : a
      runs.push(...(pickStart ? nearStart : nearEnd))
    }

    // Lanes:  per gutter, runs that overlap side by side;  runs that don't share a lane.
    const byGutter = new Map<number, Run[]>()
    for (const run of runs) {
      if (run.high - run.low < 0.5) continue
      const list = byGutter.get(run.g)
      if (list) list.push(run)
      else byGutter.set(run.g, [run])
    }
    const look = this.options.look ?? {}
    // EXPLORATION (`GraphLook.bundle`):  runs leaving one port (or reaching one) share a lane
    const sharing = new Map<string, number>()
    for (const link of links) {
      sharing.set(`f:${link.from.path}`, (sharing.get(`f:${link.from.path}`) ?? 0) + 1)
      sharing.set(`t:${link.to.path}`, (sharing.get(`t:${link.to.path}`) ?? 0) + 1)
    }
    const bundleOf = (run: Run): string | undefined => {
      if (!look.bundle) return undefined
      const link = links[run.route]
      const from = `f:${link.from.path}`
      const to = `t:${link.to.path}`
      const fromCount = run.first ? sharing.get(from)! : 0
      const toCount = run.last ? sharing.get(to)! : 0
      if (fromCount < 2 && toCount < 2) return undefined
      return `${run.g}|${fromCount >= toCount ? from : to}`
    }
    if (look.hug !== undefined) {
      this.hugLanes(byGutter, links, layers, routes, look.hug, bundleOf, count)
      byGutter.clear()
    }
    for (const [g, list] of byGutter) {
      if (look.bundle) {
        // a bundle's runs as one, for the packing:  the span of them all
        const groups = new Map<string, Run[]>()
        const singles: Run[][] = []
        for (const run of list) {
          const key = bundleOf(run)
          if (key === undefined) singles.push([run])
          else (groups.get(key) ?? groups.set(key, []).get(key)!).push(run)
        }
        const packs = [...singles, ...groups.values()].map((runs) => ({
          runs,
          low: Math.min(...runs.map((run) => run.low)),
          high: Math.max(...runs.map((run) => run.high))
        }))
        packs.sort((a, b) => a.low - b.low || a.high - b.high)
        const lastHigh: number[] = []
        const laneOf = packs.map((pack) => {
          let lane = lastHigh.findIndex((high) => high + 6 < pack.low)
          if (lane < 0) lane = lastHigh.push(pack.high) - 1
          else lastHigh[lane] = pack.high
          return lane
        })
        const step = Math.min(7, gutterRoom(g) / Math.max(1, lastHigh.length))
        packs.forEach((pack, index) => {
          const dx = (laneOf[index] - (lastHigh.length - 1) / 2) * step
          for (const run of pack.runs) {
            const points = routes[run.route]
            for (const at of [run.index, run.index + 1]) points[at] = { x: points[at].x + dx, y: points[at].y }
          }
        })
        continue
      }
      list.sort((a, b) => a.low - b.low || a.high - b.high)
      const lastHigh: number[] = []
      const laneOf = list.map((run) => {
        let lane = lastHigh.findIndex((high) => high + 6 < run.low)
        if (lane < 0) lane = lastHigh.push(run.high) - 1
        else lastHigh[lane] = run.high
        return lane
      })
      const step = Math.min(7, gutterRoom(g) / Math.max(1, lastHigh.length))
      list.forEach((run, index) => {
        const dx = (laneOf[index] - (lastHigh.length - 1) / 2) * step
        const points = routes[run.route]
        for (const at of [run.index, run.index + 1]) points[at] = { x: points[at].x + dx, y: points[at].y }
      })
    }

    // EXPLORATION (`GraphLook.curve`):  each corner's room for a curve, along its level run:  to the edge of the gap
    // it's in (not across a layer's boxes), or the whole run when it ends at a port
    const gapOf = (x: number): [number, number] => {
      for (let g = 0; g <= count; g++) {
        const left = g === 0 ? -Infinity : layerX[g - 1] + layerWidth[g - 1]
        const right = g === count ? Infinity : layerX[g]
        if (x >= left - 0.5 && x <= right + 0.5) return [left, right]
      }
      return [x, x]
    }
    const roomOf = (clean: GraphPoint[]): number[] =>
      clean.map((q, i) => {
        if (i === 0 || i === clean.length - 1) return 0
        const p = clean[i - 1]
        const next = clean[i + 1]
        // the level run beside this corner, and the far end of it
        const level = Math.abs(p.y - q.y) < 0.5 ? { far: p, atEnd: i - 1 === 0 } : { far: next, atEnd: i + 1 === clean.length - 1 }
        const run = Math.abs(level.far.x - q.x)
        if (level.atEnd) return run
        const [left, right] = gapOf(q.x)
        return Math.min(run, level.far.x < q.x ? q.x - left : right - q.x)
      })
    return routes.map((points, index) => {
      const clean = splined.has(index) ? points : simplify(points)
      let best = 0
      let labelAt: GraphPoint | undefined
      for (let i = 1; i < clean.length; i++) {
        const p = clean[i - 1]
        const q = clean[i]
        const length = Math.abs(q.x - p.x) + Math.abs(q.y - p.y)
        if (length > best) {
          best = length
          labelAt = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }
        }
      }
      return { points: clean, labelAt, room: look.curve === "soft" || look.curve === "flow" || look.curve === "rounded" ? roomOf(clean) : undefined }
    }).map((each, index) => {
      if (free.has(index)) return { ...each, routed: false, room: undefined }
      if (!splined.has(index)) return each
      // its label:  half way along its longest cubic
      const link = links[index]
      const segments = GraphLayout.splineSegments(each.points, link.from.side, link.to.side, look.tension ?? 0.5)
      const longest = segments.reduce((best, seg) => (Math.hypot(seg[3].x - seg[0].x, seg[3].y - seg[0].y) > Math.hypot(best[3].x - best[0].x, best[3].y - best[0].y) ? seg : best), segments[0])
      const labelAt = longest && {
        x: (longest[0].x + 3 * longest[1].x + 3 * longest[2].x + longest[3].x) / 8,
        y: (longest[0].y + 3 * longest[1].y + 3 * longest[2].y + longest[3].y) / 8
      }
      return { ...each, labelAt, curve: "spline" as const, room: undefined }
    })
  }

  /**
   * EXPLORATION (`GraphLook.curve` `spline`):  the fewest points a line's one curve can go through without crossing a
   * box.
   * - First its two ports alone:  one cubic.  Crossing a box, the places it passes the layers between at (the gaps the
   *   order keeps for it), then as many of those dropped again as can be while it stays clear.
   * - Still crossing:  it goes through each such layer level, from the layer's one side to its other.
   * - An end whose port faces away from where the line goes (a line into a right side from the left) first goes round
   *   its box, over or under it, whichever is nearer.
   */
  private splineThrough(link: Link, layers: Unit[][], layerX: number[], layerWidth: number[]): GraphPoint[] {
    const tension = this.options.look?.tension ?? 0.5
    const chain = link.reversed ? [...link.chain].reverse() : link.chain
    const { from, to } = link
    const start = { x: from.unit.x + from.dx, y: from.unit.y + from.dy }
    const end = { x: to.unit.x + to.dx, y: to.unit.y + to.dy }
    const dummies = chain.slice(1, -1)
    const middles = dummies.map((dummy) => ({ x: dummy.x, y: dummy.y + dummy.height / 2 }))
    const boxes = layers.flat().filter((unit) => unit.kind === "node")
    // round a box whose port faces away:  a point past its side, over or under it
    const round = (end: End, toward: GraphPoint): GraphPoint[] => {
      const dir = end.side === "left" ? -1 : end.side === "right" ? 1 : 0
      if (!dir || Math.sign(toward.x - (end.unit.x + end.dx)) === dir) return []
      const x = end.unit.x + end.dx + dir * 24
      const over = toward.y < end.unit.y + end.unit.height / 2
      const y = over ? end.unit.y - 14 : end.unit.y + end.unit.height + 14
      return [{ x, y }]
    }
    const first = middles[0] ?? end
    const last = middles[middles.length - 1] ?? start
    const head = round(from, first)
    const tail = round(to, last)
    const clear = (points: GraphPoint[]) => {
      const segments = GraphLayout.splineSegments(points, from.side, to.side, tension)
      for (const [p, c1, c2, q] of segments)
        for (let step = 1; step < 16; step++) {
          const t = step / 16
          const u = 1 - t
          const x = u * u * u * p.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * q.x
          const y = u * u * u * p.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * q.y
          if (Math.hypot(x - start.x, y - start.y) < 10 || Math.hypot(x - end.x, y - end.y) < 10) continue
          for (const box of boxes)
            if (x > box.x - 3 && x < box.x + box.width + 3 && y > box.y - 3 && y < box.y + box.height + 3) return false
        }
      return true
    }
    const make = (inner: GraphPoint[]) => [start, ...head, ...inner, ...tail, end]
    if (clear(make([]))) return make([])
    let inner = middles
    if (!clear(make(inner))) {
      // level through each layer it passes:  in at its one side, out at its other
      inner = dummies.flatMap((dummy) => {
        const y = dummy.y + dummy.height / 2
        const left = layerX[dummy.layer] - 4
        const right = layerX[dummy.layer] + layerWidth[dummy.layer] + 4
        // the chain is in draw order:  rightwards when the line goes to a later layer
        return from.unit.layer <= to.unit.layer ? [{ x: left, y }, { x: right, y }] : [{ x: right, y }, { x: left, y }]
      })
    }
    // drop the points it can do without, the one bending least first
    for (let tries = inner.length; tries > 0; tries--) {
      let dropped = false
      const order = inner
        .map((point, index) => {
          const before = inner[index - 1] ?? start
          const after = inner[index + 1] ?? end
          const t = (point.x - before.x) / ((after.x - before.x) || 1)
          return { index, bend: Math.abs(point.y - (before.y + (after.y - before.y) * t)) }
        })
        .sort((a, b) => a.bend - b.bend)
      for (const { index } of order) {
        const fewer = inner.filter((_, each) => each !== index)
        if (clear(make(fewer))) {
          inner = fewer
          dropped = true
          break
        }
      }
      if (!dropped) break
    }
    return make(inner)
  }

  /**
   * EXPLORATION (`GraphLook.hug`):  each gutter's runs kept `hug` from the boxes they pass, not in the gap's middle.
   * - A run hugs the side of the box it leaves (or, its last run, the box it reaches):  its x is `hug` past the
   *   furthest edge of that side's boxes along its length, so it follows the boxes' own width, not the widest box.
   * - Shorter runs first, so a longer one goes round them (nested, no crossings);  each next to the runs it overlaps,
   *   a lane's step out.  A bundle's runs move as one.
   */
  private hugLanes(
    byGutter: Map<number, { route: number; index: number; g: number; low: number; high: number; first?: boolean; last?: boolean }[]>,
    links: Link[],
    layers: Unit[][],
    routes: GraphPoint[][],
    hug: number,
    bundleOf: (run: { route: number; index: number; g: number; low: number; high: number; first?: boolean; last?: boolean }) => string | undefined,
    count: number
  ) {
    const step = 7
    for (const [g, list] of byGutter) {
      type Pack = { runs: typeof list; low: number; high: number; side: "left" | "right"; x: number }
      const groups = new Map<string, typeof list>()
      const packs: Pack[] = []
      const sideOf = (run: (typeof list)[number]): "left" | "right" => {
        const link = links[run.route]
        if (run.first) return link.from.side === "left" ? "right" : "left"
        if (run.last) return link.to.side === "left" ? "right" : "left"
        return g >= count ? "left" : "right"
      }
      for (const run of list) {
        const key = bundleOf(run)
        if (key === undefined) packs.push({ runs: [run], low: run.low, high: run.high, side: sideOf(run), x: 0 })
        else (groups.get(key) ?? groups.set(key, []).get(key)!).push(run)
      }
      for (const runs of groups.values())
        packs.push({
          runs,
          low: Math.min(...runs.map((run) => run.low)),
          high: Math.max(...runs.map((run) => run.high)),
          side: sideOf(runs[0]),
          x: 0
        })
      // the boxes beside the gap along a pack's length:  the left layer's right edges, the right layer's left edges
      const edgeOf = (pack: Pack) => {
        const layer = pack.side === "left" ? layers[g - 1] : layers[g]
        const boxes = (layer ?? []).filter(
          (unit) => unit.kind === "node" && unit.y < pack.high + 4 && unit.y + unit.height > pack.low - 4
        )
        if (!boxes.length) {
          const x = routes[pack.runs[0].route][pack.runs[0].index].x
          return pack.side === "left" ? x - hug : x + hug
        }
        return pack.side === "left"
          ? Math.max(...boxes.map((unit) => unit.x + unit.width))
          : Math.min(...boxes.map((unit) => unit.x))
      }
      packs.sort((a, b) => a.high - a.low - (b.high - b.low) || a.low - b.low)
      const placed: Pack[] = []
      for (const pack of packs) {
        const overlaps = placed.filter(
          (other) => other.side === pack.side && other.low < pack.high + 6 && other.high > pack.low - 6
        )
        const edge = edgeOf(pack)
        pack.x =
          pack.side === "left"
            ? Math.max(edge + hug, ...overlaps.map((other) => other.x + step))
            : Math.min(edge - hug, ...overlaps.map((other) => other.x - step))
        placed.push(pack)
        for (const run of pack.runs) {
          const points = routes[run.route]
          for (const at of [run.index, run.index + 1]) points[at] = { x: pack.x, y: points[at].y }
        }
      }
    }
  }

  /** Put each unit of `layer` as near its `wanted` y as it can, in order, without overlaps. */
  private static separate(layer: Unit[], wanted: number[], gapAfter: (unit: Unit, next?: Unit) => number) {
    // Blocks of units pushed together sit at the mean of what they want (pool adjacent violators).
    type Block = { start: number; end: number; top: number; height: number; weight: number; sum: number }
    const blocks: Block[] = []
    layer.forEach((unit, index) => {
      const height = unit.height + gapAfter(unit, layer[index + 1])
      let block: Block = { start: index, end: index, top: wanted[index], height, weight: 1, sum: wanted[index] }
      while (blocks.length) {
        const previous = blocks[blocks.length - 1]
        if (previous.top + previous.height <= block.top) break
        blocks.pop()
        const sum = previous.sum + block.sum - block.weight * previous.height
        const weight = previous.weight + block.weight
        block = {
          start: previous.start,
          end: block.end,
          top: sum / weight,
          height: previous.height + block.height,
          weight,
          sum
        }
      }
      blocks.push(block)
    })
    for (const block of blocks) {
      let y = block.top
      for (let i = block.start; i <= block.end; i++) {
        layer[i].y = y
        y += layer[i].height + gapAfter(layer[i], layer[i + 1])
      }
    }
  }

  /** The room between `unit` and the next one down its layer:  the larger of their `spacing`s;  a dummy's, small. */
  private static gapBetween(unit: Unit, next: Unit | undefined, nodeGap: number): number {
    if (unit.kind === "dummy") return 6
    const spacing = (each: Unit | undefined) =>
      each?.kind === "node" ? (each.node!.spacing ?? nodeGap) : each?.kind === "dummy" ? 0 : nodeGap
    return next ? Math.max(spacing(unit), spacing(next)) : spacing(unit)
  }

  ////////////////
  // ## Flattening
  ////////////////

  /** `level`'s boxes and edges, moved to `x`, `y`, into `nodes` and `edges`;  open nodes' levels after them. */
  private flatten(
    level: Level,
    x: number,
    y: number,
    depth: number,
    nodes: GraphPlacedNode[],
    edges: GraphPlacedEdge[],
    container?: { unit: Unit; x: number; y: number },
    columns?: GraphPlacedColumn[]
  ) {
    for (const column of level.columns) columns?.push({ ...column, x: column.x + x, y: column.y + y, depth })
    for (const unit of level.units) {
      const ux = x + unit.x
      const uy = y + unit.y
      const ports: GraphPlacedPort[] = unit.ports.map((port) => ({
        port: port.port,
        side: port.side,
        path: `${unit.path}:${port.port.id}`,
        x: ux + port.dx,
        y: uy + port.dy
      }))
      nodes.push({
        node: unit.node!,
        path: unit.path!,
        depth,
        x: ux,
        y: uy,
        width: unit.width,
        height: unit.height,
        ports,
        hasChildren: !!unit.hasChildren,
        isOpen: !!unit.child,
        isLoading: unit.isLoading
      })
      if (unit.child && unit.childOffset)
        this.flatten(
          unit.child,
          ux + unit.childOffset.x,
          uy + unit.childOffset.y,
          depth + 1,
          nodes,
          edges,
          { unit, x: ux, y: uy },
          columns
        )
    }
    const graphPath = level.prefix
    for (const edge of level.edges) {
      const points = edge.points.map((point) => ({ x: point.x + x, y: point.y + y }))
      // A pin inside a container reaches out to the container's own port, on its side:  its route kept inside the
      // container (the child graph's pin columns lie past its sides).
      if (container && (edge.fromPin !== undefined || edge.toPin !== undefined)) {
        const { x: left, y: top } = container
        const [right, bottom] = [left + container.unit.width, top + container.unit.height]
        for (const point of points) {
          point.x = Math.min(right, Math.max(left, point.x))
          point.y = Math.min(bottom, Math.max(top, point.y))
        }
      }
      if (container) {
        const portAt = (id: string) => container.unit.ports.find((port) => port.port.id === id)
        const from = edge.fromPin !== undefined ? portAt(edge.fromPin) : undefined
        const to = edge.toPin !== undefined ? portAt(edge.toPin) : undefined
        if (from) points.unshift({ x: container.x + from.dx, y: container.y + from.dy })
        if (to) points.push({ x: container.x + to.dx, y: container.y + to.dy })
      }
      // a pin's edge, moved and clamped above:  its room no longer fits its points
      const room = container && (edge.fromPin !== undefined || edge.toPin !== undefined) ? undefined : edge.room
      edges.push({
        edge: edge.edge,
        id: edge.id,
        path: `${graphPath}#${edge.id}`,
        fromPath: edge.fromPath,
        toPath: edge.toPath,
        points,
        fromSide: container && edge.fromPin !== undefined ? "right" : edge.fromSide,
        toSide: container && edge.toPin !== undefined ? "left" : edge.toSide,
        depth,
        routed: edge.routed,
        curve: edge.curve,
        tension: edge.tension,
        room,
        labelAt: edge.labelAt && { x: edge.labelAt.x + x, y: edge.labelAt.y + y }
      })
    }
  }
}

/** One box, dummy or pin in a level, while it's laid out. */
type Unit = {
  kind: "node" | "dummy" | "pin"
  node?: GraphNode
  path?: string
  width: number
  height: number
  layer: number
  order: number
  x: number
  y: number
  ports: { port: GraphPort; side: GraphPortSide; dx: number; dy: number }[]
  hasChildren?: boolean
  isLoading?: boolean
  child?: Level
  childOffset?: GraphPoint
  pin?: { port: GraphPort; side: "left" | "right" }
  up?: Neighbour[]
  down?: Neighbour[]
}

/** A unit in the next layer an edge segment reaches, and where it attaches on each. */
type Neighbour = { unit: Unit; mine: number; theirs: number }

/** Where an edge attaches to a unit. */
type End = { unit: Unit; dx: number; dy: number; side: GraphPortSide; path: string }

/** An edge while it's laid out. */
type Link = { edge: GraphEdge; id: string; from: End; to: End; reversed: boolean; chain: Unit[] }

/** An edge of a level, relative to it. */
type LevelEdge = {
  edge: GraphEdge
  id: string
  points: GraphPoint[]
  fromSide: GraphPortSide
  toSide: GraphPortSide
  fromPath: string
  toPath: string
  fromPin?: string
  toPin?: string
  routed?: boolean
  labelAt?: GraphPoint
  curve?: GraphLook["curve"]
  room?: number[]
  tension?: number
}

/** A column of a level, relative to it. */
type LevelColumn = { id: string; label: string; x: number; y: number; width: number; height: number }

/** One graph laid out, relative to its own top left. */
type Level = {
  width: number
  height: number
  units: Unit[]
  edges: LevelEdge[]
  pins: { port: GraphPort; side: "left" | "right"; x: number; y: number }[]
  columns: LevelColumn[]
  prefix: string
}

/** A port's votes seen from inside:  a boundary port that edges START from inside is an input, on the left. */
function flip(votes: { asSource: number; asTarget: number }) {
  return { asSource: votes.asTarget, asTarget: votes.asSource }
}

/** `points` without repeats or points in the middle of a straight run. */
function simplify(points: readonly GraphPoint[]): GraphPoint[] {
  const out: GraphPoint[] = []
  for (const point of points) {
    const last = out[out.length - 1]
    if (last && Math.abs(last.x - point.x) < 0.01 && Math.abs(last.y - point.y) < 0.01) continue
    const before = out[out.length - 2]
    if (
      before &&
      last &&
      ((Math.abs(before.x - last.x) < 0.01 && Math.abs(last.x - point.x) < 0.01) ||
        (Math.abs(before.y - last.y) < 0.01 && Math.abs(last.y - point.y) < 0.01))
    )
      out[out.length - 1] = point
    else out.push(point)
  }
  return out
}

/** A coordinate, to a tenth. */
function round(value: number): number {
  return Math.round(value * 10) / 10
}
