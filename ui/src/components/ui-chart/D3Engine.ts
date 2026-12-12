import * as d3 from "d3"

// Import directly:  the lazy chunk takes the one error class it throws from `core`'s own file (see `MermaidEngine`)
import { SourceError } from "spell/ui/runtime/runtime.types"
import type { ChartDrawRequest, ChartEngine, D3ChartModule, DrawnChart } from "./UIChart.types"

/****************
 * ### `D3Engine`
 * d3, in `<ui-chart engine="d3" draw="./bars.js">`'s LAZY chunk:  the chart is drawn by a module of YOUR OWN, which
 * this engine loads and runs (epic `ui-chart` P6).
 * - The module's default export (or its `draw` export) is a function:  it's handed the rows, the size, an empty
 *   `<svg>` that size, the stand-in colours, the description (the JSON inside the chart, `{}` for none) and d3
 *   itself (`D3DrawRequest`), and returns the `<svg>` it drew.
 *   - d3 is handed in, not imported:  a page's module can't import `d3` by name, and the server runs the same module.
 *   - It may return nothing:  the `<svg>` it was handed is the drawing.
 *   - Each mark a person can point at carries `data-row` (its row's index) and `data-mark`, as every engine's:  the
 *     element's tips, arrow keys, table and CSV then work as on any chart.
 *   - It draws with the colours it's handed, untouched (`colors.series[0]`):  the element swaps each for its token.
 * - The drawing is never shown wider than it was drawn (`style="width: ..."`, unless the module sets one):  one drawn
 *   ahead at 640 in a wider box would grow its text with it.
 * - What goes wrong is a `SourceError` saying why, shown over the chart:  the module didn't load, has no function to
 *   draw with, failed while drawing, or gave back something that isn't an `<svg>`.
 * - How the module is loaded is handed in (`ModuleLoader`):  `import()` in the page (`instance`), the page server's
 *   own read on the server (`D3OnServer`), so the drawing code is the same in both.
 * - The docs pages' bundle and the built editor bundle no d3:  their builds send `d3` to Spell UI's one build of the
 *   engines, `/_ui/engines/d3.js` (`DiagramEngines`).
 * - Knows nothing of the element:  a request in, a drawing out.
 ****************/
export class D3Engine implements ChartEngine {
  /** The page's engine:  a module is imported from where the page is. */
  static readonly instance = new D3Engine(
    (address, document) => import(/* @vite-ignore */ new URL(address, document.baseURI).href)
  )

  /** How a module is loaded, by its address as the chart names it. */
  private readonly load: ModuleLoader

  constructor(load: ModuleLoader) {
    this.load = load
  }

  /**
   * `request` drawn by its module (`request.draw`).
   * - throws a `SourceError` saying why it couldn't:  `load` when the module didn't load, else `render`
   */
  async draw(request: ChartDrawRequest): Promise<DrawnChart> {
    const address = request.draw
    if (!address) throw D3Engine.problem('A d3 chart names the module that draws it:  draw="./my-chart.js"')
    let module: unknown
    try {
      module = await this.load(address, request.document)
    } catch (error) {
      throw D3Engine.problem(`The d3 module ${address} didn't load:  ${D3Engine.messageOf(error)}`, error, "load")
    }
    const drawWith = D3Engine.drawerOf(module)
    if (!drawWith)
      throw D3Engine.problem(
        `The d3 module ${address} has no function to draw with:  ` +
          "export one, `export default function draw({ d3, svg, rows, width, height, colors })`"
      )
    const height = request.height ?? DEFAULT_HEIGHT
    const svg = D3Engine.svgIn(request.document, request.width, height)
    let returned: unknown
    try {
      returned = await drawWith({ ...request, height, svg, d3 })
    } catch (error) {
      throw D3Engine.problem(`The d3 module ${address} failed while drawing:  ${D3Engine.messageOf(error)}`, error)
    }
    const drawing = returned ?? svg
    if (!D3Engine.isSvg(drawing))
      throw D3Engine.problem(
        `The d3 module ${address} gave back ${D3Engine.kindOf(drawing)}, not an <svg>:  return the svg it drew`
      )
    // never drawn bigger than it was drawn (a drawing made ahead at 640 in a wider box):  its text would grow with it
    if (!/(^|;)\s*width\s*:/.test(drawing.getAttribute("style") ?? "")) {
      const style = drawing.getAttribute("style")
      drawing.setAttribute("style", `${style ? `${style.replace(/;?\s*$/, "")}; ` : ""}width: ${request.width}px`)
    }
    return { drawing }
  }

  /** The module's function to draw with:  its default export, else its `draw`;  `undefined` for none. */
  private static drawerOf(module: unknown): D3ChartModule["default"] | undefined {
    const { default: drawer, draw } = (module ?? {}) as Partial<Record<"default" | "draw", unknown>>
    if (typeof drawer === "function") return drawer as D3ChartModule["default"]
    return typeof draw === "function" ? (draw as D3ChartModule["default"]) : undefined
  }

  /** An empty `<svg>` of `document`, `width` by `height`, for the module to draw in. */
  private static svgIn(document: Document, width: number, height: number): SVGSVGElement {
    const svg = document.createElementNS(SVG, "svg") as SVGSVGElement
    svg.setAttribute("xmlns", SVG)
    svg.setAttribute("width", String(width))
    svg.setAttribute("height", String(height))
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`)
    return svg
  }

  /** Is `value` an `<svg>` element, of any document (the page's, or linkedom's on the server)? */
  private static isSvg(value: unknown): value is Element {
    const element = value as Partial<Element> | null
    return !!element && typeof element === "object" && element.nodeType === 1 && element.localName === "svg"
  }

  /** What `value` is, as a message names it:  `<div>`, `a string`, `a number` ... */
  private static kindOf(value: unknown): string {
    const element = value as Partial<Element> | null
    if (element && typeof element === "object" && element.nodeType === 1) return `<${element.localName}>`
    if (value === null) return "nothing"
    return typeof value === "object" ? "an object" : `a ${typeof value}`
  }

  /** `error`'s message, or `error` itself as text. */
  private static messageOf(error: unknown): string {
    return (error as Error)?.message ?? String(error)
  }

  /** A `SourceError` for a chart that can't be drawn, saying why. */
  private static problem(message: string, error?: unknown, kind: "load" | "render" = "render"): SourceError {
    return new SourceError(message, { cause: { kind, ...(error !== undefined && { error }) } })
  }
}

/** How `D3Engine` loads a module:  its address as the chart names it, and the document it draws in. */
export type ModuleLoader = (address: string, document: Document) => Promise<unknown>

/** The height when none is asked for:  the element's box's. */
const DEFAULT_HEIGHT = 400

/** SVG's namespace. */
const SVG = "http://www.w3.org/2000/svg"
