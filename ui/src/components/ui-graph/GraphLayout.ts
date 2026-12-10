import {
  GRAPH_METRICS,
  type GraphData,
  type GraphEdge,
  type GraphEnd,
  type GraphGroup,
  type GraphLayoutOptions,
  type GraphLayoutResult,
  type GraphMetrics,
  type GraphNode,
  type GraphPlacedGroup,
  type GraphPlacedEdge,
  type GraphPlacedNode,
  type GraphPlacedPin,
  type GraphPlacedPort,
  type GraphPoint,
  type GraphPort,
  type GraphPortSide
} from "./UIGraph.types"
import { layoutLayered, type LayeredInput } from "./GraphLayered"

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
 *      An edge from a box's side to the side of the box right under it (a row's end to the next row's start) turns
 *      down just past its port instead, into the gap between the two.
 * - Groups (`arrange` `auto` or `groups`, when nodes have a `group`):  each group an open box, its header the group's
 *   label, holding its nodes and the edges between them;  the level then laid out as any other, the group boxes
 *   among its nodes, as an open node is (`groupedLevel()`).  An edge between two groups (or a group and a pin) is cut at
 *   each box's border, through a port made on its side, its pieces one edge again when drawn (`piece`).
 * - Rows (nodes with a `row`):  each row laid out on its own, as a level of its own (its group boxes too), the rows
 *   stacked top to bottom `rowGap` apart, centred;  an edge between rows (or to a pin) routed square, out beside the
 *   rows and down the gap between them (`rowsLevel()`).
 * - Edges come out as points;  `pathFor()` turns them into an SVG path with rounded corners.
 * - The enclosing node's ports (`boundary`) are pins in the first and last layers:
 *   a container's own ports sit where its child graph's pins are.
 * - Measured:  200 nodes and 400 edges in one level lay out in tens of milliseconds (`UIGraph`'s docs page).
 * - `engine` `layered`:  each level of layers laid out by `GraphLayered` instead (ELK's layered algorithm, replicated),
 *   its sizes, pins and edge ends as here, its places and curves as ELK's;  a group box laid out as an open node is.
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
    const groups: GraphPlacedGroup[] = []
    // a level laid out by `GraphLayered` holds its own margin, its pins on its outer sides (as ELK draws them)
    const margin = level.padded ? 0 : layout.metrics.margin
    layout.flatten(level, margin, margin, 0, nodes, edges, undefined, groups)
    const pins: GraphPlacedPin[] = level.pins.map((pin) => ({
      port: pin.port,
      side: pin.side,
      path: `${prefix}:${pin.port.id}`,
      x: pin.x + margin,
      y: pin.y + margin
    }))
    return { width: level.width + 2 * margin, height: level.height + 2 * margin, nodes, edges, pins, groups }
  }

  /**
   * `layout` with each port on a box's left or right side moved onto its node's outline at its height (`sideAt`:  the
   * outline's x on that side at `y`), and its edges' ends with it:  a box drawn as a shape narrower than its rectangle
   * at some heights (a hexagon's points, a rounded corner) has its ports and lines meet it, not the air beside it
   * (I104).  Its height kept, so a column of ports stays level.
   * - Only a port on its rectangle's side moves (as `GraphLayout` puts them);  and an edge's end only where it is at
   *   that port, with the handles lying on it (a `bezier`'s), so the line runs on as it did.
   * - Unchanged where `sideAt` gives the rectangle's sides:  the same object back.
   */
  static onOutlines(
    layout: GraphLayoutResult,
    sideAt: (placed: GraphPlacedNode, side: "left" | "right", y: number) => number
  ): GraphLayoutResult {
    const moved = new Map<string, { from: GraphPoint; x: number }>()
    const nodes = layout.nodes.map((placed) => {
      let changed = false
      const ports = placed.ports.map((port) => {
        if (port.side !== "left" && port.side !== "right") return port
        const side = placed.x + (port.side === "left" ? 0 : placed.width)
        if (Math.abs(port.x - side) > 0.5) return port
        const x = sideAt(placed, port.side, port.y)
        if (!Number.isFinite(x) || Math.abs(x - port.x) < 0.01) return port
        moved.set(port.path, { from: { x: port.x, y: port.y }, x })
        changed = true
        return { ...port, x }
      })
      return changed ? { ...placed, ports } : placed
    })
    if (!moved.size) return layout
    const near = (a: GraphPoint, b: GraphPoint) => Math.abs(a.x - b.x) <= 1.01 && Math.abs(a.y - b.y) <= 0.5
    const edges = layout.edges.map((edge) => {
      const points = edge.points.map((point) => ({ ...point }))
      let changed = false
      const end = (path: string, index: number, step: 1 | -1) => {
        const port = moved.get(path)
        if (!port || !points[index] || !near(points[index], port.from)) return
        const at = { ...points[index] }
        // the end, then any handle lying on it
        for (let i = index; points[i] && points[i].x === at.x && points[i].y === at.y; i += step) {
          points[i] = { x: port.x, y: port.from.y }
          if (edge.curve !== "bezier") break
        }
        changed = true
      }
      end(edge.fromPath, 0, 1)
      end(edge.toPath, points.length - 1, -1)
      return changed ? { ...edge, points } : edge
    })
    return { ...layout, nodes, edges }
  }

  /** `d` of an edge's `<path>`:  cubic curves through its points, leaving and entering along its sides. */
  static pathFor(edge: Pick<GraphPlacedEdge, "points" | "fromSide" | "toSide" | "routed" | "curve">): string {
    return GraphLayout.piecesFor(edge)
      .map(({ kind, points }) => kind + points.map((point) => `${round(point.x)} ${round(point.y)}`).join(" "))
      .join("")
  }

  /**
   * An edge's drawn line as the pieces of its `<path>` (`pathFor()`):  a move to its start, then lines, quadratic
   * and cubic curves, each with its handles and end.
   */
  private static piecesFor(
    edge: Pick<GraphPlacedEdge, "points" | "fromSide" | "toSide" | "routed" | "curve">
  ): PathPiece[] {
    const { points, fromSide, toSide } = edge
    if (points.length < 2) return []
    if (edge.curve === "bezier") return GraphLayout.bezierPieces(points)
    if (edge.routed) return GraphLayout.squarePieces(points)
    const pieces: PathPiece[] = [{ kind: "M", points: [points[0]] }]
    for (let i = 1; i < points.length; i++) {
      const p = points[i - 1]
      const q = points[i]
      const reach = Math.max(16, Math.abs(q.x - p.x) / 2, Math.abs(q.y - p.y) / 4)
      const forward = Math.sign(q.x - p.x) || 1
      const [c1x, c1y] = i === 1 ? GraphLayout.toward(p, fromSide, reach) : [p.x + forward * reach, p.y]
      const [c2x, c2y] = i === points.length - 1 ? GraphLayout.toward(q, toSide, reach) : [q.x - forward * reach, q.y]
      pieces.push({ kind: "C", points: [{ x: c1x, y: c1y }, { x: c2x, y: c2y }, q] })
    }
    return pieces
  }

  /** `points` as cubics (`curve` `bezier`), as they are:  a start, then two handles and an end each. */
  private static bezierPieces(points: readonly GraphPoint[]): PathPiece[] {
    const pieces: PathPiece[] = [{ kind: "M", points: [points[0]] }]
    for (let i = 1; i + 2 < points.length; i += 3)
      pieces.push({ kind: "C", points: [points[i], points[i + 1], points[i + 2]] })
    return pieces
  }

  /** A square path through `points`, its corners rounded. */
  private static squarePieces(points: readonly GraphPoint[]): PathPiece[] {
    const at = simplify(points)
    const pieces: PathPiece[] = [{ kind: "M", points: [at[0]] }]
    for (let i = 1; i < at.length; i++) {
      const p = at[i - 1]
      const q = at[i]
      const next = at[i + 1]
      if (!next) {
        pieces.push({ kind: "L", points: [q] })
        break
      }
      const r = Math.min(8, Math.hypot(q.x - p.x, q.y - p.y) / 2, Math.hypot(next.x - q.x, next.y - q.y) / 2)
      const toward = (from: GraphPoint, to: GraphPoint, by: number) => {
        const length = Math.hypot(to.x - from.x, to.y - from.y) || 1
        return { x: from.x + ((to.x - from.x) * by) / length, y: from.y + ((to.y - from.y) * by) / length }
      }
      pieces.push({ kind: "L", points: [toward(q, p, r)] }, { kind: "Q", points: [q, toward(q, next, r)] })
    }
    return pieces
  }

  /** An edge's drawn line (`pathFor()`) as short straight steps, from its start to its end:  its curves walked. */
  static lineOf(edge: Pick<GraphPlacedEdge, "points" | "fromSide" | "toSide" | "routed" | "curve">): GraphPoint[] {
    const line: GraphPoint[] = []
    for (const { kind, points } of GraphLayout.piecesFor(edge)) {
      const from = line[line.length - 1]
      if (kind === "M" || kind === "L" || !from) {
        line.push(points[points.length - 1])
        continue
      }
      for (let step = 1; step <= CURVE_STEPS; step++) {
        const t = step / CURVE_STEPS
        const u = 1 - t
        if (kind === "Q") {
          const [c, q] = points
          line.push({
            x: u * u * from.x + 2 * u * t * c.x + t * t * q.x,
            y: u * u * from.y + 2 * u * t * c.y + t * t * q.y
          })
        } else {
          const [c1, c2, q] = points
          line.push({
            x: u * u * u * from.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * q.x,
            y: u * u * u * from.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * q.y
          })
        }
      }
    }
    return line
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

  /**
   * An edge's arrowhead (its `arrow`), as a path:  a triangle `arrowSize` long and 0.8 of it wide, its tip on the
   * line at that end, pointing into it;  a port's tip at the rim of its dot (`portRadius`), not under it.
   * - It follows the line as drawn:  the middle of its broad edge is on the line too, `arrowSize` back from the tip,
   *   so the line runs through its middle and it leans as a curve does there.
   * - A square route that turns a corner within one arrowhead of its end has it slid back off the corner, onto its
   *   last straight run long enough to hold it:  pointing along that run, its tip where the run ends.
   * - `""`:  none;  nor on a line (or the piece of one, cut at a group box's border) shorter than 3 arrowheads.
   */
  static arrowFor(
    edge: Pick<GraphPlacedEdge, "points" | "fromSide" | "toSide" | "routed" | "curve" | "arrow" | "edge">,
    metrics: Pick<GraphMetrics, "arrowSize" | "portRadius"> = GRAPH_METRICS
  ): string {
    const { arrow } = edge
    if (!arrow) return ""
    const size = metrics.arrowSize
    // walked from the arrowhead's end back
    const line = GraphLayout.lineOf(edge)
    if (arrow === "end") line.reverse()
    if (line.length < 2 || size <= 0 || lengthOf(line) < 3 * size) return ""
    const port = (arrow === "end" ? edge.edge.to : edge.edge.from)?.port !== undefined
    const rim = port ? metrics.portRadius : 0
    const run = GraphLayout.straightRunFor(edge, arrow, line[0], rim, size)
    const tip = run ? run.tip : alongLine(line, rim)
    const base = run ? run.base : tip && awayOnLine(line, tip, size)
    if (!tip || !base) return ""
    // across the line, half the arrowhead's width each way
    const half = size * 0.4
    const [ax, ay] = [((tip.y - base.y) / size) * half, ((base.x - tip.x) / size) * half]
    return (
      `M${round(tip.x)} ${round(tip.y)}L${round(base.x + ax)} ${round(base.y + ay)}` +
      `L${round(base.x - ax)} ${round(base.y - ay)}Z`
    )
  }

  /**
   * Where an arrowhead `size` long sits on the last straight run of an edge's drawn line (its `L` pieces), walked
   * from the `arrow`'s end:  its tip at the end of the first run long enough to hold it (`rim` short of the line's
   * own end), its base `size` back along it.  None on a line with no such run:  a curve.
   */
  private static straightRunFor(
    edge: Pick<GraphPlacedEdge, "points" | "fromSide" | "toSide" | "routed" | "curve">,
    arrow: "end" | "start",
    end: GraphPoint,
    rim: number,
    size: number
  ): { tip: GraphPoint; base: GraphPoint } | undefined {
    // the straight runs, each from its end nearer the arrowhead
    const runs: [GraphPoint, GraphPoint][] = []
    let at: GraphPoint | undefined
    for (const { kind, points } of GraphLayout.piecesFor(edge)) {
      const to = points[points.length - 1]
      if (kind === "L" && at) runs.push(arrow === "end" ? [to, at] : [at, to])
      at = to
    }
    if (arrow === "end") runs.reverse()
    for (const [near, far] of runs) {
      const length = Math.hypot(far.x - near.x, far.y - near.y)
      const cut = near.x === end.x && near.y === end.y ? rim : 0
      if (length - cut < size) continue
      const [ux, uy] = [(far.x - near.x) / length, (far.y - near.y) / length]
      return {
        tip: { x: near.x + ux * cut, y: near.y + uy * cut },
        base: { x: near.x + ux * (cut + size), y: near.y + uy * (cut + size) }
      }
    }
    return undefined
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

  /**
   * Where an edge's label goes, clear of its line (I92):  beside its middle with a gap, never on it.  Where the line
   * runs level there, above it, centred;  where it runs up or down, to its right, level with the middle;  in between,
   * on the upper side, leaning away the way the line leans.  `y` is the text's baseline.
   */
  static labelPlaceOf(
    edge: Pick<GraphPlacedEdge, "points" | "fromSide" | "toSide" | "routed" | "curve" | "labelAt">,
    fontSize: number,
    // clear of a line up to 5 wide, the label's halo too
    gap = 6
  ): { x: number; y: number; anchor: "start" | "middle" | "end" } {
    const middle = GraphLayout.middleOf(edge)
    const line = GraphLayout.lineOf(edge)
    let nearest = 0
    let least = Infinity
    line.forEach((point, index) => {
      const distance = Math.hypot(point.x - middle.x, point.y - middle.y)
      if (distance < least) [least, nearest] = [distance, index]
    })
    const before = line[Math.max(0, nearest - 1)] ?? middle
    const after = line[Math.min(line.length - 1, nearest + 1)] ?? middle
    const dx = Math.abs(after.x - before.x)
    const dy = Math.abs(after.y - before.y)
    // the digits' height above the baseline, about
    const rise = fontSize * 0.72
    if (dx >= dy * 2 || dx + dy === 0) return { x: middle.x, y: middle.y - gap - 1, anchor: "middle" }
    if (dy >= dx * 2) return { x: middle.x + gap + 1, y: middle.y + rise / 2, anchor: "start" }
    // sloping:  above, on the side the line leans away from
    const goesDownRight = (after.x - before.x) * (after.y - before.y) > 0
    return goesDownRight
      ? { x: middle.x + gap, y: middle.y - gap, anchor: "start" }
      : { x: middle.x - gap, y: middle.y - gap, anchor: "end" }
  }

  /**
   * Where each labelled edge's label goes (`labelPlaceOf()`), clear of the other lines, the other labels and the
   * closed boxes:  its halo masks only the line under it, its own's side, never another line (I103), nor a box.
   * - A line that runs together with others for a stretch (a fan out of one port, lines joining into one) has its
   *   label on the stretch only it has, beside the box at that end:  in from its own end, past half the label, then a
   *   step at a time, its `to` end first, the first place clear.  So each count sits by the box its line enters or
   *   leaves, never stacked where the lines meet.
   * - A line that runs with no other, or finds no clear place on its own stretch:  its middle when that's clear;  else
   *   the nearest clear place along its line, out from the middle a step at a time;  none clear:  its middle.
   * - `widths`:  each labelled edge's label's width at `fontSize`.  `boxes`:  the closed boxes, which labels keep off.
   *   Earlier edges place first.
   */
  static labelPlacesOf(
    edges: readonly GraphPlacedEdge[],
    widths: ReadonlyMap<GraphPlacedEdge, number>,
    fontSize: number,
    boxes: readonly { x: number; y: number; width: number; height: number }[] = []
  ): Map<GraphPlacedEdge, { x: number; y: number; anchor: "start" | "middle" | "end" }> {
    type Place = { x: number; y: number; anchor: "start" | "middle" | "end" }
    type Box = { left: number; top: number; right: number; bottom: number }
    // the halo's half width round the text
    const halo = 2
    // closer than this to another line, a point of a line runs with it
    const near = 3
    // how far apart the points a line is tried at are
    const step = 2
    const boxOf = (place: Place, width: number): Box => {
      const left = place.anchor === "start" ? place.x : place.anchor === "end" ? place.x - width : place.x - width / 2
      return {
        left: left - halo,
        right: left + width + halo,
        top: place.y - fontSize * 0.72 - halo,
        bottom: place.y + fontSize * 0.2 + halo
      }
    }
    const lines = edges.map((edge) => {
      const line = GraphLayout.lineOf(edge)
      const xs = line.map((point) => point.x)
      const ys = line.map((point) => point.y)
      const around: Box = {
        left: Math.min(...xs) - near,
        right: Math.max(...xs) + near,
        top: Math.min(...ys) - near,
        bottom: Math.max(...ys) + near
      }
      return { path: edge.path, line, around }
    })
    const crosses = (box: Box, path: string) =>
      lines.some(
        (each) =>
          each.path !== path &&
          each.line.some((point, index) => index > 0 && GraphLayout.segmentMeets(each.line[index - 1], point, box))
      )
    // runs with another line at `point`
    const shared = (point: GraphPoint, path: string) =>
      lines.some(
        ({ path: theirs, line, around }) =>
          theirs !== path &&
          point.x > around.left &&
          point.x < around.right &&
          point.y > around.top &&
          point.y < around.bottom &&
          line.some((each, index) => index > 0 && GraphLayout.toSegment(point, line[index - 1], each) < near)
      )
    const placed: Box[] = boxes.map((box) => ({
      left: box.x,
      top: box.y,
      right: box.x + box.width,
      bottom: box.y + box.height
    }))
    const overlaps = (box: Box) =>
      placed.some(
        (other) => box.left < other.right && other.left < box.right && box.top < other.bottom && other.top < box.bottom
      )
    const places = new Map<GraphPlacedEdge, Place>()
    for (const edge of edges) {
      const width = widths.get(edge)
      if (width === undefined) continue
      const line = GraphLayout.lineOf(edge)
      const lengths = [0]
      for (let i = 1; i < line.length; i++)
        lengths.push(lengths[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y))
      const total = lengths.at(-1) ?? 0
      const at = (share: number): GraphPoint => {
        const goal = total * share
        const i = Math.max(
          1,
          lengths.findIndex((length) => length >= goal)
        )
        const span = lengths[i] - lengths[i - 1] || 1
        const t = (goal - lengths[i - 1]) / span
        return {
          x: line[i - 1].x + (line[i].x - line[i - 1].x) * t,
          y: line[i - 1].y + (line[i].y - line[i - 1].y) * t
        }
      }
      const clear = (place: Place) => {
        const box = boxOf(place, width)
        return !crosses(box, edge.path) && !overlaps(box)
      }
      const besideAt = (share: number) => GraphLayout.labelPlaceOf({ ...edge, labelAt: at(share) }, fontSize)
      let chosen: Place | undefined
      // ### On its own stretch:  in from each end only it has
      const count = Math.max(2, Math.ceil(total / step))
      const alone = Array.from({ length: count + 1 }, (_, i) => !shared(at(i / count), edge.path))
      if (total >= 1 && !alone.every(Boolean)) {
        const ends: [number, number][] = []
        if (alone[count]) ends.push([count, -1])
        if (alone[0]) ends.push([0, 1])
        for (let k = Math.ceil((width / 2 + 6) / step); k < count && !chosen; k++)
          for (const [end, inward] of ends) {
            const i = end + inward * k
            if (!alone[i]) continue
            const place = besideAt(i / count)
            if (!clear(place)) continue
            chosen = place
            break
          }
      }
      // ### Beside its middle, else out from it
      if (!chosen) {
        const middle = GraphLayout.labelPlaceOf(edge, fontSize)
        chosen =
          line.length > 1
            ? [middle, ...[0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82].map(besideAt)].find(clear)
            : undefined
        chosen ??= middle
      }
      placed.push(boxOf(chosen, width))
      places.set(edge, chosen)
    }
    return places
  }

  /** How far `point` is from the segment `a`–`b`. */
  private static toSegment(point: GraphPoint, a: GraphPoint, b: GraphPoint): number {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const length = dx * dx + dy * dy
    const t = length ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length)) : 0
    return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy))
  }

  /** Whether the segment `a`–`b` meets `box` (clipped to it, Liang–Barsky). */
  private static segmentMeets(
    a: GraphPoint,
    b: GraphPoint,
    box: { left: number; top: number; right: number; bottom: number }
  ): boolean {
    const dx = b.x - a.x
    const dy = b.y - a.y
    let low = 0
    let high = 1
    for (const [p, q] of [
      [-dx, a.x - box.left],
      [dx, box.right - a.x],
      [-dy, a.y - box.top],
      [dy, box.bottom - a.y]
    ]) {
      if (p === 0) {
        if (q < 0) return false
        continue
      }
      const r = q / p
      if (p < 0) low = Math.max(low, r)
      else high = Math.min(high, r)
      if (low > high) return false
    }
    return true
  }

  /** A port says its side:  its own `side`, or an `in` / `out` kind. */
  static hasOwnSide(port: GraphPort): boolean {
    const kind = port.kind?.toLowerCase()
    return !!port.side || kind === "in" || kind === "input" || kind === "out" || kind === "output"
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
  /** Each group box's node (`groupedLevel()`):  its group, the graph it holds, and the least width it's laid out at. */
  private readonly groupBoxes = new Map<GraphNode, { group: GraphGroup; graph: GraphData; minWidth: number }>()
  /** Each piece of an edge cut at a group box's border:  the edge it's of, and which piece. */
  private readonly pieces = new Map<GraphEdge, { edge: GraphEdge; piece?: "start" | "end" }>()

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

  /**
   * One graph laid out, its coordinates relative to its own top left.
   * - `frame`:  the box it's open in, its header and padding (the `layered` engine lays a box's inside out to fit).
   * - Nodes with a `group` (unless `arrange` is `layers`, or `inGroup`:  a group box's own insides):  in group boxes
   *   (`groupedLevel()`).
   */
  private level(
    graph: GraphData,
    prefix: string,
    boundary: readonly GraphPort[],
    boundarySides?: ReadonlyMap<GraphPort, GraphPortSide>,
    frame?: { top: number; side: number; minWidth: number },
    inGroup = false,
    inRow = false
  ): Level {
    const m = this.metrics
    const nodes = graph.nodes ?? []
    if (!inGroup && !inRow && nodes.some((node) => node && node.row !== undefined))
      return this.rowsLevel(graph, prefix, boundary, boundarySides, frame)
    if (!inGroup && this.options.arrange !== "layers" && nodes.some((node) => node && node.group !== undefined))
      return this.groupedLevel(graph, prefix, boundary, boundarySides, frame)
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
      const unit = this.box(node, path, prefix, (port) => GraphLayout.sideOf(port, votes.get(`${node.id}:${port.id}`)))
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

    // 2. Layers, by the edges;  `engine` `layered`:  the rest as ELK's layered does it
    if (this.options.engine === "layered") return this.layeredLevel(units, pins, links, prefix, frame)
    this.assignLayers(units, links)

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

    // 4. Order.
    this.order(layers)
    // 5. Coordinates.
    const { width, height, layerX, layerWidth } = this.place(layers, links)

    // 6. Routes.
    const routes = this.route(links, layers, layerX, layerWidth)

    // Points per edge.
    const placedEdges: LevelEdge[] = []
    links.forEach((link, index) => {
      const { points, labelAt } = routes[index]
      placedEdges.push({
        edge: link.edge,
        id: link.id,
        points,
        routed: true,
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
      prefix
    }
  }

  /**
   * A level whose nodes have `group`s:  each group an open box (its header the group's label, from the graph's
   * `groups`, else its id) holding its nodes and the edges between them, in the `groups` order, then the rest;  the
   * nodes in no group beside them.  The level is then laid out as one with open nodes:  each box's insides first,
   * fitted round, then the boxes among the other nodes.
   * - An edge from a group to anywhere else is cut in pieces:  in its group, from its node to a port made on the box's
   *   side (out by the right, in by the left);  outside, port to port (or to the other node, or a pin);  in the other
   *   group, from a port on to its node.  Its pieces keep its id, so they draw, light and select as one edge
   *   (`pieces`);  only the outside one has its label.
   * - The group boxes are one width, the widest's, so they line up:  laid out once, then again that wide.
   * - The nodes keep their own paths:  a group box isn't a step in them.
   */
  private groupedLevel(
    graph: GraphData,
    prefix: string,
    boundary: readonly GraphPort[],
    boundarySides?: ReadonlyMap<GraphPort, GraphPortSide>,
    frame?: { top: number; side: number; minWidth: number }
  ): Level {
    const nodes = (graph.nodes ?? []).filter((node) => node && typeof node.id === "string")
    const order: GraphGroup[] = []
    const used = new Set(nodes.map((node) => node.group).filter((group): group is string => group !== undefined))
    for (const group of graph.groups ?? [])
      if (used.has(group.id) && !order.some((each) => each.id === group.id)) order.push(group)
    for (const id of used) if (!order.some((each) => each.id === id)) order.push({ id, label: id })
    const boxes = new Map(
      order.map((group) => {
        const node: GraphNode = { id: `${GROUP_ID}${group.id}`, label: group.label ?? group.id, ports: [] }
        return [
          group.id,
          { node, group, graph: { nodes: [], edges: [] } as Required<Pick<GraphData, "nodes" | "edges">> }
        ]
      })
    )
    const loose: GraphNode[] = []
    for (const node of nodes) (node.group !== undefined ? boxes.get(node.group)!.graph.nodes : loose).push(node)
    const groupOf = new Map(nodes.map((node) => [node.id, node.group]))
    const outside: GraphEdge[] = []
    let made = 0
    ;(graph.edges ?? []).forEach((edge, index) => {
      if (!edge?.from || !edge?.to) return
      const id = edge.id ?? `#${index}`
      const from = edge.from.node === undefined ? undefined : groupOf.get(edge.from.node)
      const to = edge.to.node === undefined ? undefined : groupOf.get(edge.to.node)
      const piece = (part: GraphEdge, which?: "start" | "end") => {
        this.pieces.set(part, { edge, piece: which })
        return part
      }
      if (from !== undefined && from === to) {
        boxes.get(from)!.graph.edges.push(piece({ ...edge, id }))
        return
      }
      let between: GraphEdge = { ...edge, id }
      if (from !== undefined) {
        const box = boxes.get(from)!
        const port = `~${made++}`
        box.node.ports!.push({ id: port, side: "right", kind: edge.kind })
        box.graph.edges.push(piece({ ...edge, id, to: { port } }, "start"))
        between = { ...between, from: { node: box.node.id, port } }
      }
      if (to !== undefined) {
        const box = boxes.get(to)!
        const port = `~${made++}`
        box.node.ports!.push({ id: port, side: "left", kind: edge.kind })
        box.graph.edges.push(piece({ ...edge, id, from: { port } }, "end"))
        between = { ...between, to: { node: box.node.id, port } }
      }
      outside.push(piece(between))
    })
    const outer: GraphData = { nodes: [...[...boxes.values()].map((box) => box.node), ...loose], edges: outside }
    for (const box of boxes.values()) this.groupBoxes.set(box.node, { group: box.group, graph: box.graph, minWidth: 0 })
    const first = this.level(outer, prefix, boundary, boundarySides, frame, true)
    const widths = first.units.filter((unit) => unit.group).map((unit) => unit.width)
    const widest = Math.max(0, ...widths)
    if (widths.every((width) => width >= widest - 0.5)) return first
    for (const box of boxes.values()) this.groupBoxes.get(box.node)!.minWidth = widest
    return this.level(outer, prefix, boundary, boundarySides, frame, true)
  }

  /**
   * A level whose nodes have `row`s:  each row laid out on its own (`level()`, its group boxes too), the rows stacked
   * top to bottom in the graph's `rows` order (then the rest, sorted;  nodes with none last), `rowGap` apart, each
   * centred on the widest.
   * - An edge with both ends in one row is laid out with it;  any other (between rows, or to a pin) is routed here,
   *   square:  out of its port past the rows it passes, down the gap beside or between them, into the far port from
   *   its own side.  Each gets a lane of its own.
   * - Pins:  at the level's sides, level with the port they reach;  a port facing away from its pin is reached over
   *   the top of its row.
   * - Laid out to fit, as `layered` is (`padded`):  `frame`, or the margin at the top level.
   */
  private rowsLevel(
    graph: GraphData,
    prefix: string,
    boundary: readonly GraphPort[],
    boundarySides?: ReadonlyMap<GraphPort, GraphPortSide>,
    frame?: { top: number; side: number; minWidth: number }
  ): Level {
    const m = this.metrics
    const nodes = (graph.nodes ?? []).filter((node) => node && typeof node.id === "string")
    const NO_ROW = "\u2063"
    const rowOfNode = new Map(nodes.map((node) => [node.id, node.row ?? NO_ROW]))
    const used = [...new Set(nodes.map((node) => node.row).filter((row): row is string => row !== undefined))]
    const listed = (graph.rows ?? []).filter((row, index, all) => used.includes(row) && all.indexOf(row) === index)
    const rest = used
      .filter((row) => !listed.includes(row))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    const ids = [...listed, ...rest, ...(nodes.some((node) => node.row === undefined) ? [NO_ROW] : [])]
    const graphs = new Map(
      ids.map((id) => [id, { nodes: [] as GraphNode[], edges: [] as GraphEdge[], groups: graph.groups }])
    )
    for (const node of nodes) graphs.get(rowOfNode.get(node.id)!)!.nodes.push(node)
    const between: { edge: GraphEdge; id: string }[] = []
    ;(graph.edges ?? []).forEach((edge, index) => {
      if (!edge?.from || !edge?.to) return
      const id = edge.id ?? `#${index}`
      const from = edge.from.node === undefined ? undefined : rowOfNode.get(edge.from.node)
      const to = edge.to.node === undefined ? undefined : rowOfNode.get(edge.to.node)
      if (from !== undefined && from === to) {
        // its id kept (a row's edges are counted afresh), the edge drawn its own
        const own: GraphEdge = { ...edge, id }
        this.pieces.set(own, this.pieces.get(edge) ?? { edge })
        graphs.get(from)!.edges.push(own)
      } else between.push({ edge, id })
    })

    // each row on its own, centred on the widest, stacked
    const units: Unit[] = ids.map((id) => {
      const child = this.level(graphs.get(id)!, prefix, [], undefined, { top: 0, side: 0, minWidth: 0 }, false, true)
      const unit: Unit = {
        kind: "node",
        row: id,
        width: child.width,
        height: child.height,
        layer: 0,
        order: 0,
        x: 0,
        y: 0,
        ports: []
      }
      unit.child = child
      unit.childOffset = { x: 0, y: 0 }
      return unit
    })
    const widest = Math.max(0, ...units.map((unit) => unit.width))
    let y = 0
    for (const unit of units) {
      unit.x = (widest - unit.width) / 2
      unit.y = y
      y += unit.height + m.rowGap
    }
    const rowAt = new Map(ids.map((id, index) => [id, index]))

    /** A node end's place in this level:  in its row, or in a group box in it. */
    const find = (end: GraphEnd, role: "from" | "to") => {
      const row = rowAt.get(rowOfNode.get(end.node!) ?? "")
      if (row === undefined) return undefined
      const look = (level: Level, x: number, y: number): RowEnd | undefined => {
        for (const unit of level.units) {
          const [ux, uy] = [x + unit.x, y + unit.y]
          if (unit.group && unit.child && unit.childOffset) {
            const inside = look(unit.child, ux + unit.childOffset.x, uy + unit.childOffset.y)
            if (inside) return inside
            continue
          }
          if (unit.node?.id !== end.node) continue
          const port = end.port !== undefined ? unit.ports.find((each) => each.port.id === end.port) : undefined
          if (port)
            return { x: ux + port.dx, y: uy + port.dy, side: port.side, row, path: `${unit.path}:${port.port.id}` }
          return role === "from"
            ? { x: ux + unit.width, y: uy + unit.height / 2, side: "right", row, path: unit.path! }
            : { x: ux, y: uy + unit.height / 2, side: "left", row, path: unit.path! }
        }
        return undefined
      }
      const unit = units[row]
      return look(unit.child!, unit.x, unit.y)
    }
    const east = (side: GraphPortSide) => side === "right" || side === "bottom"
    const span = (a: number, b: number) => units.slice(Math.min(a, b), Math.max(a, b) + 1)
    const lanes = { left: 0, right: 0 }
    /** Past the rows from `a` to `b` on `side`, in a lane of its own. */
    const beside = (a: number, b: number, side: "left" | "right", at: number) => {
      const reach = 12 + 8 * lanes[side]++
      return side === "right"
        ? Math.max(at, ...span(a, b).map((unit) => unit.x + unit.width)) + reach
        : Math.min(at, ...span(a, b).map((unit) => unit.x)) - reach
    }
    const edges: LevelEdge[] = []
    const withPins: { edge: GraphEdge; id: string; pin: GraphPort; role: "from" | "to"; end: RowEnd }[] = []
    for (const { edge, id } of between) {
      const from = edge.from.node === undefined ? undefined : find(edge.from, "from")
      const to = edge.to.node === undefined ? undefined : find(edge.to, "to")
      if (edge.from.node === undefined || edge.to.node === undefined) {
        const pin = boundary.find((port) => port.id === (edge.from.node === undefined ? edge.from.port : edge.to.port))
        const end = edge.from.node === undefined ? to : from
        if (pin && end) withPins.push({ edge, id, pin, role: edge.from.node === undefined ? "from" : "to", end })
        continue
      }
      if (!from || !to) continue
      const [fromSide, toSide] = [east(from.side) ? "right" : "left", east(to.side) ? "right" : "left"] as const
      let points: GraphPoint[]
      if (fromSide === toSide) {
        const x = beside(
          from.row,
          to.row,
          fromSide,
          fromSide === "right" ? Math.max(from.x, to.x) : Math.min(from.x, to.x)
        )
        points = [from, { x, y: from.y }, { x, y: to.y }, to]
      } else {
        const a = beside(from.row, to.row, fromSide, from.x)
        const b = beside(from.row, to.row, toSide, to.x)
        const own = units[from.row]
        const gap =
          from.row < to.row
            ? own.y + own.height + m.rowGap / 2
            : from.row > to.row
              ? own.y - m.rowGap / 2
              : own.y - m.rowGap / 2
        points = [from, { x: a, y: from.y }, { x: a, y: gap }, { x: b, y: gap }, { x: b, y: to.y }, to]
      }
      edges.push({
        edge,
        id,
        points: points.map(({ x, y }) => ({ x, y })),
        routed: true,
        fromSide: from.side,
        toSide: to.side,
        fromPath: from.path,
        toPath: to.path
      })
    }

    // the padding, and room for the lanes past the rows
    const xs = [0, widest, ...edges.flatMap((edge) => edge.points.map((point) => point.x))]
    const pad = frame ? { top: frame.top, side: frame.side } : { top: m.margin, side: m.margin }
    const left = Math.min(...xs)
    const inner = Math.max(...xs) - left
    const width = Math.max(frame?.minWidth ?? 0, inner + 2 * pad.side)
    const dx = (width - inner) / 2 - left
    const dy = pad.top
    for (const unit of units) {
      unit.x += dx
      unit.y += dy
    }
    for (const edge of edges) edge.points = edge.points.map((point) => ({ x: point.x + dx, y: point.y + dy }))
    const height = Math.max(
      dy + y - (units.length ? m.rowGap : 0) + (frame ? frame.side : m.margin),
      frame ? frame.top + frame.side : 0
    )

    // pins:  at the sides, level with the port each reaches
    const pins: Level["pins"] = []
    const inside = new Map<string, { asSource: number; asTarget: number }>()
    for (const { pin, role } of withPins) {
      const tally = inside.get(pin.id) ?? { asSource: 0, asTarget: 0 }
      tally[role === "from" ? "asSource" : "asTarget"]++
      inside.set(pin.id, tally)
    }
    for (const port of boundary) {
      const votes = inside.get(port.id)
      const side = boundarySides?.get(port) ?? GraphLayout.sideOf(port, votes && flip(votes))
      const first = withPins.find((each) => each.pin === port)
      pins.push({
        port,
        side: side === "left" || side === "top" ? "left" : "right",
        x: side === "left" || side === "top" ? 0 : width,
        y: first ? first.end.y + dy : pad.top
      })
    }
    for (const { edge, id, pin, role, end } of withPins) {
      const at = pins.find((each) => each.port === pin)!
      const port = { x: end.x + dx, y: end.y + dy }
      const facing = (at.side === "left") === !east(end.side)
      const step = at.side === "left" ? 8 : -8
      const over = units[end.row].y - m.rowGap / 2
      const around = east(end.side) ? port.x + 12 : port.x - 12
      const route = facing
        ? [{ x: at.x, y: port.y }, port]
        : [
            { x: at.x, y: port.y },
            { x: at.x + step, y: port.y },
            { x: at.x + step, y: over },
            { x: around, y: over },
            { x: around, y: port.y },
            port
          ]
      const points = role === "from" ? route : [...route].reverse()
      edges.push({
        edge,
        id,
        points,
        routed: true,
        fromSide: role === "from" ? (at.side === "left" ? "right" : "left") : end.side,
        toSide: role === "to" ? (at.side === "left" ? "right" : "left") : end.side,
        fromPath: role === "from" ? `${prefix}:${pin.id}` : end.path,
        toPath: role === "to" ? `${prefix}:${pin.id}` : end.path,
        fromPin: role === "from" ? pin.id : undefined,
        toPin: role === "to" ? pin.id : undefined
      })
    }
    return { width, height, units, edges, pins, prefix, padded: true }
  }

  /**
   * `engine` `layered`:  the level laid out by `GraphLayered`, as ELK's layered lays it out (its options as
   * `LayeredInput` says);  its boxes' sizes, pins and edges' ends as `level()` made them.
   * - Each port moves where ELK puts it:  on the side its lines go, spread evenly down it in the order that crosses
   *   least;  an open box's stay where its inside put them.
   * - An open box's inside is laid out to fit (`frame`:  its header and padding);  the top level keeps the margin.
   */
  private layeredLevel(
    units: Unit[],
    pins: Map<string, Unit>,
    links: Link[],
    prefix: string,
    frame?: { top: number; side: number; minWidth: number }
  ): Level {
    const m = this.metrics
    const boxes = units.filter((unit) => unit.kind === "node")
    const west = (side: GraphPortSide) => side === "left" || side === "top"
    const endOf = (end: End, given: GraphEnd) =>
      end.unit.kind === "pin"
        ? { port: end.unit.pin!.port.id }
        : {
            node: end.unit.node!.id,
            port: end.unit.ports.some((each) => each.port.id === given.port) ? given.port : undefined
          }
    const input: LayeredInput = {
      nodes: boxes.map((unit) => ({
        id: unit.node!.id,
        width: unit.width,
        height: unit.height,
        ports: unit.ports.map((port) => ({
          id: port.port.id,
          side: west(port.side) ? "west" : "east",
          at: unit.child ? port.dy : undefined,
          // a port given its side (`side`, or an `in` / `out` kind) keeps it, as ELK's `FIXED_SIDE`
          fixed: GraphLayout.hasOwnSide(port.port)
        })),
        fixed: !!unit.child,
        portTop: unit.portTop
      })),
      externals: [...pins.values()].map((pin) => ({
        id: pin.pin!.port.id,
        side: pin.pin!.side === "left" ? "west" : "east"
      })),
      edges: links.map((link, index) => ({
        id: String(index),
        from: endOf(link.from, link.edge.from),
        to: endOf(link.to, link.edge.to)
      })),
      // ELK's spacing, from the metrics
      spacing: {
        nodeNode: m.nodeGap + 6,
        nodeNodeBetweenLayers: m.layerGap,
        edgeEdge: 8,
        edgeNode: 10,
        edgeNodeBetweenLayers: 14
      },
      padding: frame
        ? { top: frame.top, left: frame.side, bottom: frame.side, right: frame.side }
        : { top: m.margin, left: m.margin, bottom: m.margin, right: m.margin },
      minWidth: frame?.minWidth,
      minHeight: frame && frame.top + frame.side,
      seed: 1,
      // a layer far taller than the drawing is wide folded into several (a screen's shape, not one tall column)
      wrap: true
    }
    const result = layoutLayered(input)
    for (const unit of boxes) {
      const placed = result.nodes.get(unit.node!.id)
      if (!placed) continue
      unit.x = placed.x
      unit.y = placed.y
      if (unit.child) continue
      unit.ports = unit.ports.map((port) => {
        const at = placed.ports.get(port.port.id)
        if (!at) return port
        const side = at.side === "west" ? "left" : "right"
        return { port: port.port, side, dx: side === "left" ? 0 : unit.width, dy: at.y - placed.y }
      })
    }
    const sideAt = (end: End, given: GraphEnd, role: "from" | "to"): GraphPortSide => {
      if (end.unit.kind === "pin") return end.unit.pin!.side === "left" ? "right" : "left"
      return end.unit.ports.find((each) => each.port.id === given.port)?.side ?? (role === "from" ? "right" : "left")
    }
    const edges: LevelEdge[] = []
    links.forEach((link, index) => {
      const routed = result.edges.get(String(index))
      if (!routed) return
      const fromSide = sideAt(link.from, link.edge.from, "from")
      const toSide = sideAt(link.to, link.edge.to, "to")
      const points = GraphLayout.onSides(routed, link.from.unit, fromSide, link.to.unit, toSide)
      // its label at the middle of its curve:  where two cubics meet, or halfway along the middle one
      const cubics = (points.length - 1) / 3
      const middle = Math.floor(cubics / 2)
      const [p0, p1, p2, p3] = points.slice(3 * middle, 3 * middle + 4)
      const labelAt =
        cubics % 2 === 0 || !p3
          ? points[3 * middle]
          : { x: (p0.x + 3 * p1.x + 3 * p2.x + p3.x) / 8, y: (p0.y + 3 * p1.y + 3 * p2.y + p3.y) / 8 }
      edges.push({
        edge: link.edge,
        id: link.id,
        points,
        routed: true,
        curve: "bezier",
        labelAt,
        fromSide,
        toSide,
        fromPath: link.from.path,
        toPath: link.to.path,
        fromPin: link.from.unit.kind === "pin" ? link.from.unit.pin!.port.id : undefined,
        toPin: link.to.unit.kind === "pin" ? link.to.unit.pin!.port.id : undefined
      })
    })
    const levelPins = [...pins.values()].map((pin) => {
      const at = result.externals.get(pin.pin!.port.id)
      const side = pin.pin!.side
      return { port: pin.pin!.port, side, x: side === "left" ? 0 : result.width, y: at?.y ?? 0 }
    })
    return {
      width: result.width,
      height: result.height,
      units: boxes,
      edges,
      pins: levelPins,
      prefix,
      padded: true
    }
  }

  /**
   * A `layered` edge's cubics with their ends on their boxes' sides, where the ports are drawn:  ELK takes a port for
   * a unit square outside its box, so its lines start and end 1 off the side.  Under a port's dot that doesn't show;
   * at a group box's border, where an edge cut in pieces goes on (`groupedLevel()`), it left a gap between the pieces
   * (I103).
   * - An end on a group box's side (no dot there hides the join) also leaves square to the side, as its piece inside
   *   the box arrives:  the line runs on through the border rather than turning a corner on it.
   */
  private static onSides(
    points: readonly GraphPoint[],
    from: Unit,
    fromSide: GraphPortSide,
    to: Unit,
    toSide: GraphPortSide
  ): GraphPoint[] {
    const out = points.map((point) => ({ ...point }))
    if (out.length < 4) return out
    const onSide = (unit: Unit, side: GraphPortSide, index: number, step: 1 | -1) => {
      if (unit.kind !== "node" || (side !== "left" && side !== "right")) return
      const x = unit.x + (side === "left" ? 0 : unit.width)
      const tip = { ...out[index] }
      const off = side === "left" ? -1 : 1
      if (Math.abs(tip.x - (x + off)) > 0.01 || tip.y < unit.y || tip.y > unit.y + unit.height) return
      // the end, and a handle lying on it
      for (let i = index; i !== index + 3 * step && out[i].x === tip.x && out[i].y === tip.y; i += step) out[i].x = x
      if (!unit.group) return
      const far = out[index + 3 * step]
      const reach = Math.max(Math.abs(out[index + step].x - x), Math.abs(far.x - x) / 2)
      out[index + step] = { x: x + off * reach, y: tip.y }
    }
    onSide(from, fromSide, 0, 1)
    onSide(to, toSide, out.length - 1, -1)
    return out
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

  /**
   * A node's box:  a leaf sized to its label and ports, or a container round its laid out child graph (a group box's
   * insides keep its level's `prefix`).
   */
  private box(node: GraphNode, path: string, prefix: string, sideOf: (port: GraphPort) => GraphPortSide): Unit {
    const m = this.metrics
    const label = this.labelOf(node)
    const ports = (node.ports ?? []).filter((port) => port && typeof port.id === "string")
    const sides = new Map(ports.map((port) => [port, sideOf(port)]))
    const on = (side: GraphPortSide) => ports.filter((port) => sides.get(port) === side)
    const portLabelWidth = (side: GraphPortSide) =>
      Math.max(0, ...on(side).map((port) => (port.label ? this.textWidth(port.label, m.portFontSize) + 6 : 0)))
    const hasChildren = node.children !== undefined
    const groupBox = this.groupBoxes.get(node)
    const childGraph = groupBox?.graph ?? this.options.openChildren?.get(path)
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
      isLoading: this.options.loading?.has(path),
      group: groupBox?.group
    }

    if (childGraph) {
      const framed = node.frame !== false
      const header = framed ? m.headerHeight : 0
      const padding = framed ? m.containerPadding : 0
      const minWidth = framed ? Math.max(labelWidth, groupBox?.minWidth ?? 0) : 0
      const child = this.level(
        childGraph,
        groupBox ? prefix : path,
        ports,
        sides,
        { top: header + padding, side: padding, minWidth },
        !!groupBox
      )
      unit.child = child
      if (child.padded) {
        // laid out to fit (`layered`):  its size and pins are the box's
        unit.width = child.width
        unit.height = child.height
        for (const pin of child.pins) unit.ports.push({ port: pin.port, side: pin.side, dx: pin.x, dy: pin.y })
        unit.childOffset = { x: 0, y: 0 }
        return unit
      }
      // Round what's drawn inside (its boxes, and the edges between them), not the room the child graph keeps for its
      // pins and for edges going round:  the same padding on every side, under the header.  No frame:  none of either.
      const inside = GraphLayout.insideOf(child)
      unit.width = Math.max(minWidth, inside.width + 2 * padding)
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
    // room above the side ports only for their names:  ports with no text sit beside the header row
    const portTop = on("left").some((port) => port.label) || on("right").some((port) => port.label) ? m.portTop : 0
    unit.height = Math.max(m.nodeHeight, portTop + (tall + 1) * m.portSpacing)
    unit.width = Math.max(
      m.minNodeWidth,
      labelWidth + portLabelWidth("left") + portLabelWidth("right"),
      (wide + 1) * m.portSpacing
    )
    unit.portTop = portTop
    for (const side of ["left", "right", "top", "bottom"] as const) this.spread(unit, on(side), side, portTop)
    return unit
  }

  /** Place `ports` evenly along `unit`'s `side`;  down the left or right, below `top`. */
  private spread(unit: Unit, ports: GraphPort[], side: GraphPortSide, top = 0) {
    ports.forEach((port, index) => {
      const along = (index + 1) / (ports.length + 1)
      if (side === "left" || side === "right")
        unit.ports.push({ port, side, dx: side === "left" ? 0 : unit.width, dy: top + along * (unit.height - top) })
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

    // Depth first, iteratively:  an edge back to a node still on the stack is turned round.
    for (const link of between) out.get(link.from.unit)!.push(link)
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

  /** x by layer, y pulled towards neighbours without overlapping;  the level's size, and each layer's x and width. */
  private place(
    layers: Unit[][],
    links: Link[]
  ): { width: number; height: number; layerX: number[]; layerWidth: number[] } {
    const m = this.metrics
    const gapAfter = (unit: Unit, next?: Unit) => GraphLayout.gapBetween(unit, next, m.nodeGap)

    // x:  each layer as wide as its widest box, boxes centred in it;  busier gaps are wider.
    const crossings = new Array(layers.length).fill(0)
    for (const link of links) for (let i = 0; i + 1 < link.chain.length; i++) crossings[link.chain[i].layer]++
    const layerX: number[] = []
    const layerWidth: number[] = []
    let x = 0
    layers.forEach((layer, index) => {
      const width = Math.max(0, ...layer.map((unit) => unit.width))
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

    // y:  stacked, then pulled towards the neighbours' attachment points, in a few sweeps.
    for (const layer of layers) {
      let y = 0
      layer.forEach((unit, index) => {
        unit.y = y
        y += unit.height + gapAfter(unit, layer[index + 1])
      })
    }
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
    for (let round = 0; round < 8; round++) {
      if (round % 2 === 0) for (let i = 1; i < layers.length; i++) pull(layers[i], "up")
      else for (let i = layers.length - 2; i >= 0; i--) pull(layers[i], "down")
    }

    // Normalised to start at 0, with a row's gap above and below for edges going round.
    const all = layers.flat()
    const least = Math.min(0, ...all.map((unit) => unit.y)) - m.nodeGap
    for (const unit of all) unit.y -= least
    const width = Math.max(0, ...all.map((unit) => unit.x + unit.width))
    const height = Math.max(0, ...all.map((unit) => unit.y + unit.height)) + m.nodeGap
    return { width, height, layerX, layerWidth }
  }

  /**
   * Each link's route, square, in draw order (from its start to its end):  never under a box.
   * - Out of its start port into the gutter on that side;  each dummy is a gap its layer leaves free, crossed
   *   level;  the end port is entered from its side's gutter, crossing the end's layer at a row gap first if need be
   *   (a back edge, an edge within one column).
   * - Within one layer (a column):  from a box to the box right under it, side to side, through the gap between them
   *   (`underOf()`);  any other round whichever side, left or right, is less busy along its length.
   * - Lanes:  the vertical runs that overlap in a gutter are spread across it, so parallel edges don't lie on one
   *   another;  runs that don't overlap share a lane.
   */
  private route(
    links: Link[],
    layers: Unit[][],
    layerX: number[],
    layerWidth: number[]
  ): { points: GraphPoint[]; labelAt?: GraphPoint }[] {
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

    type Run = { route: number; index: number; g: number; low: number; high: number }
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

    /**
     * `link`'s route when it runs from a box to the box right under it in its layer, out of and into a left or
     * right side (a row's end to the next row's start):  out a step, down into the gap between them, across, and
     * down to the next one's port, from its side;  `undefined` for any other link.
     * - Never under a box:  the gap is the two boxes' own, and the steps out of their sides keep clear of both.
     * - Not in a gutter, so no lane:  it never meets another link's run there.
     */
    const underOf = (link: Link): GraphPoint[] | undefined => {
      const { from, to } = link
      if (from.unit.layer !== to.unit.layer || link.chain.length > 2) return undefined
      if (from.unit.kind !== "node" || to.unit.kind !== "node") return undefined
      const isSide = (side: GraphPortSide) => side === "left" || side === "right"
      if (!isSide(from.side) || !isSide(to.side)) return undefined
      // the next box down its layer, by where it's drawn (rows place them, not the layer's order)
      const bottom = from.unit.y + from.unit.height
      const below = (layers[from.unit.layer] ?? []).filter((unit) => unit.kind !== "pin" && unit.y >= bottom)
      if (!below.length || below.reduce((best, unit) => (unit.y < best.y ? unit : best)) !== to.unit) return undefined
      const reach = m.layerGap / 4
      const out = (x: number, side: GraphPortSide) => (side === "left" ? x - reach : x + reach)
      const start = { x: from.unit.x + from.dx, y: from.unit.y + from.dy }
      const end = { x: to.unit.x + to.dx, y: to.unit.y + to.dy }
      const gapY = bottom + (to.unit.y - bottom) / 2
      const xa = out(start.x, from.side)
      const xb = out(end.x, to.side)
      return [start, { x: xa, y: start.y }, { x: xa, y: gapY }, { x: xb, y: gapY }, { x: xb, y: end.y }, end]
    }

    // Edges between layers first;  then the ones from a box to the one under it;  then the rest within a layer (a
    // column), longest first, each round the less busy side.
    const routes: GraphPoint[][] = new Array(links.length)
    links.forEach((link, route) => {
      if (link.from.unit.layer !== link.to.unit.layer || link.chain.length > 2)
        routes[route] = routeOf(link, route, false, runs)
      else {
        const under = underOf(link)
        if (under) routes[route] = under
      }
    })
    const span = (link: Link) => Math.abs(link.from.unit.y + link.from.dy - (link.to.unit.y + link.to.dy))
    const inLayer = links.map((link, route) => ({ link, route })).filter(({ route }) => routes[route] === undefined)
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
    for (const [g, list] of byGutter) {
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

    return routes.map((points) => {
      const clean = simplify(points)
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
      return { points: clean, labelAt }
    })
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
    groups?: GraphPlacedGroup[]
  ) {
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
      // a row (`rowsLevel()`):  nothing drawn, its level's nodes at this depth
      if (unit.row !== undefined) {
        if (unit.child) this.flatten(unit.child, ux, uy, depth, nodes, edges, undefined, groups)
        continue
      }
      // a group box:  drawn behind its nodes, which stay at its level's depth
      if (unit.group) {
        groups?.push({
          id: unit.group.id,
          label: unit.group.label ?? unit.group.id,
          x: ux,
          y: uy,
          width: unit.width,
          height: unit.height,
          depth
        })
        if (unit.child && unit.childOffset)
          this.flatten(
            unit.child,
            ux + unit.childOffset.x,
            uy + unit.childOffset.y,
            depth,
            nodes,
            edges,
            { unit, x: ux, y: uy },
            groups
          )
        continue
      }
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
          groups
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
      // (a `bezier` edge already ends at the container's side, where its pin is)
      if (container && edge.curve !== "bezier") {
        const portAt = (id: string) => container.unit.ports.find((port) => port.port.id === id)
        const from = edge.fromPin !== undefined ? portAt(edge.fromPin) : undefined
        const to = edge.toPin !== undefined ? portAt(edge.toPin) : undefined
        if (from) points.unshift({ x: container.x + from.dx, y: container.y + from.dy })
        if (to) points.push({ x: container.x + to.dx, y: container.y + to.dy })
      }
      const cut = this.pieces.get(edge.edge)
      const whole = cut?.edge ?? edge.edge
      // a piece keeps the whole edge's end it reaches:  the same object
      const arrow =
        whole.arrow === "end" && edge.edge.to === whole.to
          ? "end"
          : whole.arrow === "start" && edge.edge.from === whole.from
            ? "start"
            : undefined
      edges.push({
        edge: whole,
        ...(cut?.piece ? { piece: cut.piece } : {}),
        ...(arrow ? { arrow } : {}),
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
  /** A group box (`groupedLevel()`):  its group. */
  group?: GraphGroup
  /** A row (`rowsLevel()`):  its id;  its level drawn in place, nothing round it. */
  row?: string
  /** A closed box's room above its left and right ports (`portTop`). */
  portTop?: number
  pin?: { port: GraphPort; side: "left" | "right" }
  up?: Neighbour[]
  down?: Neighbour[]
}

/** A unit in the next layer an edge segment reaches, and where it attaches on each. */
type Neighbour = { unit: Unit; mine: number; theirs: number }

/** Where an edge attaches to a unit. */
type End = { unit: Unit; dx: number; dy: number; side: GraphPortSide; path: string }

/** An edge's end in a level of rows:  where, facing which way, in which row. */
type RowEnd = { x: number; y: number; side: GraphPortSide; row: number; path: string }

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
  curve?: "bezier"
}

/** One graph laid out, relative to its own top left. */
type Level = {
  width: number
  height: number
  units: Unit[]
  edges: LevelEdge[]
  pins: { port: GraphPort; side: "left" | "right"; x: number; y: number }[]
  prefix: string
  /** Laid out by `GraphLayered`:  its size takes in its padding (its box's header, or the margin at the top level). */
  padded?: boolean
}

/** What a group box's node id starts with:  not a path step a node of the graph could have. */
const GROUP_ID = "\u2063group-"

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

/** One piece of a drawn `<path>`:  its command, then its handles and end. */
type PathPiece = { readonly kind: "M" | "L" | "Q" | "C"; readonly points: readonly GraphPoint[] }

/** The straight steps a curve is walked in, to find a point along it. */
const CURVE_STEPS = 24

/** How long a line of straight steps is. */
function lengthOf(line: readonly GraphPoint[]): number {
  let length = 0
  for (let i = 1; i < line.length; i++) length += Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y)
  return length
}

/** The point `distance` along a line of straight steps, from its first point;  none past its end. */
function alongLine(line: readonly GraphPoint[], distance: number): GraphPoint | undefined {
  let left = distance
  for (let i = 1; i < line.length; i++) {
    const [p, q] = [line[i - 1], line[i]]
    const step = Math.hypot(q.x - p.x, q.y - p.y)
    if (step >= left && step > 0) return { x: p.x + ((q.x - p.x) * left) / step, y: p.y + ((q.y - p.y) * left) / step }
    left -= step
  }
  return left <= 0 ? line[0] : undefined
}

/** The first point on a line of straight steps, after `from`, that is `distance` from it as the crow flies. */
function awayOnLine(line: readonly GraphPoint[], from: GraphPoint, distance: number): GraphPoint | undefined {
  for (let i = 1; i < line.length; i++) {
    const [p, q] = [line[i - 1], line[i]]
    if (Math.hypot(q.x - from.x, q.y - from.y) < distance) continue
    // where the step from p to q crosses the circle round `from`:  |p + t(q - p) - from| = distance
    const [dx, dy, fx, fy] = [q.x - p.x, q.y - p.y, p.x - from.x, p.y - from.y]
    const a = dx * dx + dy * dy
    const b = 2 * (fx * dx + fy * dy)
    const c = fx * fx + fy * fy - distance * distance
    if (a === 0) return q
    const t = (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a)
    const at = Math.min(1, Math.max(0, t))
    return { x: p.x + dx * at, y: p.y + dy * at }
  }
  return undefined
}

/** A coordinate, to a tenth. */
function round(value: number): number {
  return Math.round(value * 10) / 10
}
