import { For, Show } from "solid-js"
import { isServer, type JSX } from "@solidjs/web"

import { csvCellFor } from "spell/places/csv"
import { ChartStandIns, ChartColorTokens } from "spell/util/diagram/MermaidThemes"
import { E, UI, UIT } from "spell/ui/core"
import { JSON_CHANGED, JsonChild } from "spell/ui/components/ui-json/JsonChild"
// Import directly:  in the chart's own chunk, never every page's first load (`GivenDrawings`' header)
import { GivenDrawings } from "spell/ui/elements/GivenDrawings"
import { ChartRows } from "./ChartRows"
import { ChartSteps } from "./ChartSteps"
import { PlotlyFigure } from "./PlotlyFigure"
import { ServerCharts, type ServerChartItem } from "./ServerCharts"
import { chartVocabulary } from "./UIChart.en"
import type {
  ChartAction,
  ChartAxis,
  ChartDescription,
  ChartDrawRequest,
  ChartEngine,
  ChartHit,
  ChartMark,
  ChartMarkColumns,
  ChartRow,
  DrawnChart
} from "./UIChart.types"

import tableCSS from "spell/ui/components/ui-table/UITable.css?inline"
import chartCSS from "./UIChart.css?inline"

/****************
 * ### `DOMChartElement`
 * The DOM element of `<ui-chart>`:  its read-only script API (`svg`, `error`, `rows`),
 * and its menu's (`addAction()`, `downloadCSV()`, `redraw()`).
 * - Above the component:  its `elementSetup` reads this class while the component is defined.
 ****************/
export class DOMChartElement extends E.DOMElement<UIChart> {
  /** The drawing as SVG text, for copying or saving;  `""` before the first drawing.  Untracked:  it's for scripts. */
  @E.untracked
  get svg(): string {
    return this.component?.drawing?.outerHTML ?? ""
  }

  /** What went wrong, as the message says it;  `undefined` while it draws. */
  @E.untracked
  get error(): string | undefined {
    return this.component?.errorText
  }

  /** The rows it draws now, from `data`, `source` or the description. */
  @E.untracked
  get rows(): ChartRow[] {
    return this.component?.rows ?? []
  }

  /** Add `action` to the `...` menu, after its own;  returns how to take it out again. */
  addAction(action: ChartAction): () => void {
    return this.component?.addAction(action) ?? (() => undefined)
  }

  /** Download the rows as a CSV file, named after `label`. */
  downloadCSV() {
    this.component?.downloadCSV()
  }

  /** Draw again, with the rows as they are now:  for a `data` list changed in place. */
  redraw() {
    this.component?.redraw()
  }
}

/****************
 * ### `UIChart`
 * The component behind `<ui-chart>`:  a chart drawn from a description and rows, by a chart ENGINE.
 *
 * - Its shadow DOM:  `<div class="ui chart" part="chart">`, holding
 *   - the drawing (`part="drawing"`, `role="figure"`)
 *   - the `...` menu in its upper-right corner (`part="controls"`)
 *   - a message when there's nothing to draw, or it couldn't (`part="message"`)
 *   - after "Show the data", the rows as a table (`part="table"`)
 * - The description:  `spec`, else the `<script type="application/json">` inside (`JsonChild`),
 *   followed as the page changes it.
 * - The rows, first match wins:  `data` (a script's), `source` (a CSV or JSON file, through `UI.sources`),
 *   the description's own `data`.
 *   - Unlike the Mermaid element, a chart has BOTH a script and a file:
 *     so it reads the two itself, rather than on `LoadableComponent`, which takes one or the other.
 * - The engine:  `engine`, an open list by name (`UIChart.engines`):
 *   - Plot, the default
 *   - Plotly:  a figure as Python writes it
 *   - d3:  a module of the page's own (`draw`), its description optional
 *   - Each in its own lazy chunk, loaded on the first draw, so a page with no chart pays nothing.
 *   - The seam every engine meets:  `UIChart.types.ts`.
 * - Its colours:  the engine draws with stand-ins (`ChartStandIns`), each then swapped for its token
 *   (`ChartColorTokens`), so ONE drawing follows light, dark and an edited theme with no redraw.
 *   - `scheme`:  `light` or `dark` hold its box in that scheme (`color-scheme`), and the tokens follow;
 *     `auto` follows the page with nothing of its own.
 * - THE HOVER LAYER, the same for every engine:  the marks carry their rows (`data-row`).
 *   - The chart only finds the mark under the pointer, or the one the arrow keys reach (`UI.focus.roving()`),
 *     and shows its tip in the page's shared tooltip ("March:  1,240").
 *   - `ui-hovered` as one is reached;  a click, Enter or Space:  `ui-selecting`, then `ui-changed`.
 * - Spell's words (`ChartDescription`, `UIChart.types.ts`):
 *   totals, running averages, dates by month, a right-hand axis, format words, the magic chart.
 *   - `ChartSteps` works them out before any engine draws.
 *   - The tips say values in the axes' format words.
 *   - A screen reader hears a description written from the layers (`writtenDescription`).
 * - DRAWN AHEAD with `render="server"`:  the page server's drawing (`GivenDrawings`, kind `chart`),
 *   made by Spell UI's `ChartsOnServer`, its rows with it, so no engine loads and no `source` is fetched here.
 *   - none, or none in time:  it draws in the page, as any chart (`isOnOwn`);  given rows (`data`), too
 * - Live rows:  a `data` list followed as it changes, drawn again once for changes made together.
 *   - A `data` that keeps coming adds its rows as they come, at most once a frame,
 *     in place where its engine can (Plotly's).
 * - Draws are numbered:  one finishing after a newer one started is thrown away.
 * - A bad description:  the message over the last good drawing, dimmed;  fixing it brings the drawing back.
 ****************/
export class UIChart extends E.UIComponent<typeof chartVocabulary> {
  @E.proto static vocabulary = chartVocabulary
  @E.protoMerged static elementSetup = {
    // `<ui-table>` styles its light-DOM `<table>` with a PAGE sheet, which never reaches one inside this shadow root
    styleSheets: { table: tableCSS, chart: chartCSS },
    DOMElement: DOMChartElement,
    delegatesFocus: false
  } satisfies Partial<E.ElementSetup>

  /**
   * The chart engines, by name:  each a loader of its lazy chunk.
   * - An open list:  Plot, Plotly and d3;  a page may add its own.
   */
  static engines: Record<string, () => Promise<ChartEngine>> = {
    plot: () => import("./PlotEngine").then((module) => module.PlotEngine.instance),
    [PlotlyFigure.ENGINE]: () => import("./PlotlyEngine").then((module) => module.PlotlyEngine.instance),
    [ServerCharts.D3_ENGINE]: () => import("./D3Engine").then((module) => module.D3Engine.instance)
  }

  ////////////////
  // ## The description
  ////////////////

  /**
   * Text of the JSON child, `<script type="application/json">` (or a `<ui-json>`);  `undefined` without one.
   * - Follows it as the page changes it.
   */
  @E.watches({ childList: true, characterData: true, subtree: true })
  get childText(): string | undefined {
    return isServer ? undefined : JsonChild.textOf(this.domElement)
  }

  /** Bumped when a `<ui-json>` child's data changes with no change in the page:  its `source` loaded. */
  @E.state accessor childDataVersion = 0

  /** A `<ui-json>` child says its data changed. */
  @E.on(JSON_CHANGED)
  protected onChildDataChanged() {
    this.childDataVersion++
  }

  /**
   * The JSON child read:  its `value`, or the `problem` it has when it isn't JSON;  `{}` without one.
   * - `@derived`:  parses JSON.
   */
  @E.derived
  get childSpec(): { value?: unknown; problem?: string } {
    const text = this.childText
    void this.childDataVersion
    if (text === undefined || isServer) return {}
    try {
      return { value: JsonChild.valueOf(this.domElement) }
    } catch (error) {
      return { problem: (error as Error).message }
    }
  }

  /**
   * The description drawn:  `spec` when it's an object, else the JSON child's;  `undefined`:  none.
   * - A d3 chart with a module to draw it (`draw`) needs none:  `{}`, the one empty description.
   */
  get drawnSpec(): Record<string, unknown> | undefined {
    const own = this.spec ?? this.childSpec.value
    if (own && typeof own === "object") return own as Record<string, unknown>
    return this.engine === ServerCharts.D3_ENGINE && this.draw ? NO_DESCRIPTION : undefined
  }

  /** Why the JSON child isn't JSON;  `undefined` while it is, or `spec` is set. */
  get specProblem(): string | undefined {
    return this.spec ? undefined : this.childSpec.problem
  }

  ////////////////
  // ## The rows
  ////////////////

  /** The rows read from `source`;  `undefined` before they load, or with no `source`. */
  @E.state accessor sourceRows: ChartRow[] | undefined = undefined

  /** `source` is loading:  `:state(loading)`. */
  @E.cssState("loading")
  @E.state
  accessor isLoading = false

  /**
   * The rows drawn, first match wins:  `data`, `source`'s, the description's own;  none:  `[]`.
   * - The description's own:  Plot's `data`, a Plotly figure's points (`ChartRows.ownOf()`).
   * - `@derived`:  an iterable `data` is made a list.
   *   A place's list is followed as it changes:  however many rows change at once, it draws again once.
   * - A `data` that keeps coming (an async iterable, of rows or of lists of rows):
   *   the rows come so far (`arrivedRows`).
   */
  @E.derived
  get rows(): ChartRow[] {
    const data = this.data
    if (UIChart.isArriving(data)) return this.arrivedRows ?? []
    if (data && typeof data === "object" && Symbol.iterator in data) return [...(data as Iterable<ChartRow>)]
    if (this.source) return this.sourceRows ?? []
    return ChartRows.ownOf(this.drawnSpec, this.engine || DEFAULT_ENGINE)
  }

  ////////////////
  // ## Rows that keep coming
  ////////////////

  /** The rows a `data` that keeps coming has brought so far;  `undefined` before the first. */
  @E.state accessor arrivedRows: ChartRow[] | undefined = undefined

  /** Is `data` a list that keeps coming:  an async iterable? */
  static isArriving(data: unknown): data is AsyncIterable<ChartRow | ChartRow[]> {
    return !!data && typeof data === "object" && Symbol.asyncIterator in data
  }

  /** `data` changed, or the element came onto the page:  follow a list that keeps coming.  Returns how to stop. */
  @E.onChange("data", "isConnected")
  protected onDataChanged(data: unknown, isConnected: boolean) {
    this.arrivedRows = undefined
    if (!UIChart.isArriving(data) || !isConnected || isServer) return
    let isStopped = false
    const iterator = data[Symbol.asyncIterator]()
    void this.follow(iterator, () => isStopped)
    return () => {
      isStopped = true
      void iterator.return?.()?.catch?.(() => undefined)
    }
  }

  /**
   * Add each row (or list of rows) `iterator` brings to `arrivedRows`, until it ends or `isStopped()`.
   * - Rows that come together are added together, once a frame:  a fast list draws again at most once a frame.
   * - A failure is the error message, the rows so far kept.
   */
  private async follow(iterator: AsyncIterator<ChartRow | ChartRow[]>, isStopped: () => boolean) {
    let waiting: ChartRow[] = []
    let isQueued = false
    const addWaiting = () => {
      isQueued = false
      if (isStopped() || !waiting.length) return
      this.arrivedRows = [...(this.arrivedRows ?? []), ...waiting]
      waiting = []
    }
    try {
      for (let next = await iterator.next(); !next.done && !isStopped(); next = await iterator.next()) {
        waiting.push(...(Array.isArray(next.value) ? next.value : [next.value]))
        if (!isQueued) {
          isQueued = true
          UIChart.nextFrame(addWaiting)
        }
      }
      if (!isStopped()) addWaiting()
    } catch (error) {
      if (isStopped()) return
      addWaiting()
      this.problem = { kind: "load", detail: (error as Error)?.message ?? "" }
      this.send("ui-error", { kind: "load", source: "data", error })
    }
  }

  /** Run `callback` before the next frame;  a page out of sight draws no frames:  in the next task. */
  private static nextFrame(callback: () => void) {
    if (document.visibilityState === "visible") E.beforeNextPaint(() => callback())
    else E.soon(callback)
  }

  /**
   * `source` changed, or the element came onto the page:  load it.  Returns how to stop.
   * - Not while it's drawn ahead (`isDrawnAhead`):  its drawing brings its rows.
   */
  @E.onChange("source", "isConnected", "isDrawnAhead")
  protected onSourceChanged(source: string | undefined, isConnected: boolean, isDrawnAhead: boolean) {
    if (isDrawnAhead) return
    if (!source || !isConnected || isServer) {
      this.sourceRows = undefined
      return
    }
    const controller = new AbortController()
    void this.loadRows(source, controller.signal)
    return () => controller.abort()
  }

  /** Load `source`'s rows into `sourceRows`:  CSV, or JSON's list of objects;  a failure is the error message. */
  private async loadRows(source: string, signal: AbortSignal) {
    this.isLoading = true
    try {
      const ui = await UI.load()
      const { text } = await ui.sources.load(source, { signal })
      if (signal.aborted) return
      this.sourceRows = ChartRows.of(text, source)
      if (this.problem?.kind === "load") this.problem = undefined
    } catch (error) {
      if (signal.aborted) return
      this.problem = { kind: "load", detail: (error as Error)?.message ?? "" }
      this.send("ui-error", { kind: "load", source, error })
    } finally {
      if (!signal.aborted) this.isLoading = false
    }
  }

  ////////////////
  // ## The drawing
  ////////////////

  /** The last good drawing;  kept while a newer description doesn't draw. */
  @E.state accessor drawing: Element | undefined = undefined

  /** A drawing is on its way:  `:state(drawing)`. */
  @E.cssState("drawing")
  @E.state
  accessor isDrawing = false

  /** What's wrong, when it can't draw;  `undefined` while it draws. */
  @E.state accessor problem: ChartProblem | undefined = undefined

  /** Draws started;  only the latest one's drawing is shown. */
  private ticket = 0

  /** The rows the shown drawing was drawn from:  what a mark's `data-row` indexes, unless it has its own. */
  private drawnRows: ChartRow[] = []

  /** Each mark's own rows in the shown drawing (Spell's totals), by mark:  what its `data-row` indexes. */
  private drawnMarkRows: (ChartRow[] | undefined)[] = []

  /** The description as the shown drawing drew it, after Spell's steps:  what the tips and the description read. */
  @E.state accessor drawnDescription: ChartDescription | undefined = undefined

  /** Bumped by `redraw()`:  draws again with the same rows. */
  @E.state accessor drawCount = 0

  /** There are no rows to draw yet:  `:state(empty)`. */
  @E.cssState("empty")
  get isEmpty(): boolean {
    if (this.isLoading || this.problem || this.isDrawnAhead) return false
    const spec = this.drawnSpec
    const marks = spec?.marks
    // a mark's own rows (`{ "type": "ruleY", "data": [0] }`), or a Plotly figure's traces, empty or not
    const hasOwnData =
      (Array.isArray(marks) && marks.some((mark) => !!mark && typeof mark === "object" && "data" in mark)) ||
      (this.engine === PlotlyFigure.ENGINE && Array.isArray(spec?.data) && spec.data.length > 0)
    return !this.rows.length && !hasOwnData
  }

  /** Is there something to say instead of, or over, the drawing?  `:state(error)`. */
  @E.cssState("error")
  get hasError(): boolean {
    return !!this.problem || !!this.specProblem
  }

  /**
   * Draw when the description, the rows, the size or the engine change.
   * - Not while `source` loads, nor before a chart as wide as its box has measured it.
   */
  @E.onChange(
    "drawnSpec",
    "rows",
    "drawnSize",
    "engine",
    "drawCount",
    "isLoading",
    "isConnected",
    "isDrawnAhead",
    "source",
    "draw"
  )
  protected onChartChanged() {
    if (isServer || !this.domElement.isConnected || !this.drawnSpec) return
    if (this.isDrawnAhead) {
      void this.drawAhead()
      return
    }
    if (this.isLoading || this.isEmpty) return
    if (this.isWaitingForWidth) return
    void this.drawInPage()
  }

  /** The drawing box's width on the page, in whole pixels;  0 until it's measured. */
  @E.state accessor boxWidth = 0

  /**
   * The size drawn:  as wide as its box, or `width` shrunk to fit a narrower one;  `height`, shrunk with `width`.
   * - No `height`:  none, so the engine picks one for what it draws (a band for each bar lying down).
   * - Drawn to fit rather than scaled down, so the axes' text stays its size on a phone.
   */
  @E.derived({ equals: (a, b) => a.width === b.width && a.height === b.height })
  get drawnSize(): { width: number; height: number | undefined } {
    if (this.width === undefined) return { width: this.boxWidth || DEFAULT_WIDTH, height: this.height }
    const fit = this.boxWidth > 0 && this.boxWidth < this.width ? this.boxWidth / this.width : 1
    const height = this.height === undefined ? undefined : Math.round(this.height * fit)
    return { width: Math.round(this.width * fit), height }
  }

  /** As wide as its box, which isn't measured yet:  drawing now would only draw again. */
  get isWaitingForWidth(): boolean {
    return this.width === undefined && !this.boxWidth && typeof ResizeObserver !== "undefined"
  }

  /** Measure the drawing box while on the page. */
  @E.whileConnected
  protected watchWidth(): (() => void) | undefined {
    if (!this.drawingBox || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(([entry]) => (this.boxWidth = Math.round(entry!.contentRect.width)))
    observer.observe(this.drawingBox)
    return () => observer.disconnect()
  }

  /** Draw again, with the rows as they are now. */
  @E.untracked
  redraw() {
    this.drawCount++
  }

  ////////////////
  // ## Drawn ahead on the server
  ////////////////

  /**
   * Is it drawn ahead, on the page server (`render="server"`)?
   * - Not once it's given rows (`data`), nor once the server had no drawing for it (`isOnOwn`):  it draws itself.
   */
  get isDrawnAhead(): boolean {
    return ServerCharts.isMarked(this.renderedOn) && this.data === undefined && !this.isOnOwn
  }

  /**
   * `render`, converted:  `page` or `server`.
   * - Read by hand:  every component's `render()` hides the attribute's own getter.
   */
  get renderedOn(): string | undefined {
    return E.Reactive.attributeValue(this, "render") as string | undefined
  }

  /** The page server had no drawing of it (or couldn't be asked):  it draws in the page, as any chart. */
  @E.state accessor isOnOwn = false

  /** The key of the drawing it shows, drawn ahead:  the same one isn't put in again. */
  private shownKey?: string

  /**
   * What the page server is asked for (`ServerCharts.itemFor()`), as its chart drawer finds it in the page;
   * `undefined` when it can't draw it:  no description inside, or rows at an address it can't read.
   */
  get serverItem(): ServerChartItem | undefined {
    const child = JsonChild.of(this.domElement)
    const isD3 = this.engine === ServerCharts.D3_ENGINE
    if (this.spec || child?.hasAttribute("source") || (!child && !isD3)) return undefined
    const address = this.source === undefined ? undefined : ServerCharts.addressOf(this.source, location.pathname)
    if (this.source !== undefined && (address === undefined || !ServerCharts.isReadable(address))) return undefined
    const module = isD3 && this.draw ? ServerCharts.addressOf(this.draw, location.pathname) : undefined
    if (isD3 && (module === undefined || !ServerCharts.isRunnable(module))) return undefined
    return ServerCharts.itemFor({
      engine: this.engine,
      width: this.width,
      height: this.height,
      source: address,
      draw: module,
      text: child?.textContent ?? ""
    })
  }

  /**
   * Show the page server's drawing (`GivenDrawings`):  the page's own table of drawings, else asked for once.
   * - Its stand-in colours swapped for tokens, its marks tipped, as a drawing made in the page;  no engine loads.
   * - Its rows:  the ones it came with (a `source`'s text), else the description's.
   * - None, or none in time:  `isOnOwn`, and it draws in the page.
   */
  @E.untracked
  private async drawAhead() {
    const item = this.serverItem
    if (!item) {
      this.isOnOwn = true
      return
    }
    const key = GivenDrawings.keyFor(item)
    if (key === this.shownKey && this.drawing) return
    const ticket = ++this.ticket
    const spec = this.drawnSpec!
    this.isDrawing = true
    try {
      const [ui, given] = await Promise.all([UI.load(), GivenDrawings.find(item, { ask: true })])
      if (ticket !== this.ticket) return
      if (!given) {
        this.isOnOwn = true
        return
      }
      const rowsText = given.data?.rowsText
      const rows =
        typeof rowsText === "string"
          ? ChartRows.of(rowsText, item.settings.source)
          : ChartRows.ownOf(spec, item.settings.engine)
      const prepared = UIChart.prepared(item.settings.engine, spec, rows)
      const drawing = UIChart.drawingOf(given.markup, this.domElement.ownerDocument)
      if (!drawing) {
        this.isOnOwn = true
        return
      }
      UIChart.swapColors(drawing)
      if (typeof rowsText === "string") this.sourceRows = rows
      this.drawnRows = rows
      this.drawnMarkRows = prepared.markRows
      this.drawnDescription = prepared.spec
      if (prepared.spec.picked === "table") this.isTableShown = true
      this.markUp(drawing, ui)
      this.drawing = drawing
      this.shownKey = key
      this.shown = undefined
      this.problem = undefined
      E.afterSolidUpdate(() => this.roving?.refresh())
      this.send("ui-drawn", { engine: item.settings.engine })
    } catch {
      // rows that don't read, a drawing that doesn't parse:  the page draws it, and says what's wrong
      if (ticket === this.ticket) this.isOnOwn = true
    } finally {
      if (ticket === this.ticket) this.isDrawing = false
    }
  }

  /**
   * What the element reads off a drawing of `spec` with `rows`, without its engine:
   * the description as drawn, and each mark's rows.
   * - A Plotly figure's:  each trace a mark (`PlotlyFigure`).
   * - A d3 chart's:  as it is, as its module drew it.
   * - Any other's:  after Spell's steps.
   */
  private static prepared(
    engine: string,
    spec: Record<string, unknown>,
    rows: ChartRow[]
  ): { spec: ChartDescription; markRows: (ChartRow[] | undefined)[] } {
    if (engine === ServerCharts.D3_ENGINE) return { spec, markRows: [] }
    if (engine !== PlotlyFigure.ENGINE) return ChartSteps.prepare(spec, rows)
    const figure = {
      data: Array.isArray(spec.data) ? (spec.data as Record<string, unknown>[]) : [],
      layout: (spec.layout ?? {}) as Record<string, unknown>
    }
    return PlotlyFigure.drawnWith(spec, figure, rows)
  }

  /** The drawing in `markup` (an `<svg>`, or a `<figure>` round one), made in `document`. */
  private static drawingOf(markup: string, document: Document): Element | undefined {
    const template = document.createElement("template")
    template.innerHTML = markup
    const drawing = template.content.firstElementChild
    return drawing ? document.importNode(drawing, true) : undefined
  }

  ////////////////
  // ## Drawn in the page
  ////////////////

  /**
   * The drawing shown, drawn in the page, and what it was drawn from:
   * rows that only came after it are added to it in place, by an engine that can (`ChartEngine.add()`).
   */
  private shown?: ShownChart

  /**
   * Draw the chart;  `ui-drawn` when done, the error message when the engine can't.
   * - Only new rows since the drawing shown (a list that keeps coming), and an engine that adds them in place:
   *   added (`addedRows()`), not drawn again whole.
   */
  @E.untracked
  private async drawInPage() {
    const ticket = ++this.ticket
    const engineName = this.engine || DEFAULT_ENGINE
    const spec = this.drawnSpec!
    const rows = this.rows
    const size = this.drawnSize
    this.isDrawing = true
    try {
      const ui = await UI.load()
      const load = Object.hasOwn(UIChart.engines, engineName) ? UIChart.engines[engineName] : undefined
      if (!load) {
        this.problem = { kind: "engine", detail: engineName }
        return
      }
      const engine = await load()
      if (ticket !== this.ticket) return
      const request: ChartDrawRequest = {
        spec,
        rows,
        ...size,
        document: this.domElement.ownerDocument,
        colors: ChartStandIns,
        ...(this.draw && { draw: this.draw })
      }
      const shown = this.shown
      const isSameChart =
        shown?.engine === engineName && shown.spec === spec && shown.size === size && shown.draw === request.draw
      const added = isSameChart && engine.add ? UIChart.addedRows(shown.rows, rows) : undefined
      const result = (added && (await engine.add!(shown!.drawn, request, added))) || (await engine.draw(request))
      if (ticket !== this.ticket) return
      const { drawing, drawn, markRows } = result
      this.shown = { engine: engineName, spec, size, rows, draw: request.draw, drawn: result }
      UIChart.swapColors(drawing)
      this.drawnRows = rows
      this.drawnMarkRows = markRows ?? []
      this.drawnDescription = drawn ?? spec
      // the magic chart found nothing to draw:  the rows as a table
      if (drawn?.picked === "table") this.isTableShown = true
      this.markUp(drawing, ui)
      this.drawing = drawing
      this.problem = undefined
      E.afterSolidUpdate(() => this.roving?.refresh())
      this.send("ui-drawn", { engine: engineName })
    } catch (error) {
      if (ticket !== this.ticket) return
      this.problem = { kind: "render", detail: (error as Error)?.message ?? String(error) }
      this.send("ui-error", { kind: "render", error })
    } finally {
      if (ticket === this.ticket) this.isDrawing = false
    }
  }

  /** The rows in `now` after `before`'s, when `now` only adds to them;  `undefined` when it changed any. */
  private static addedRows(before: ChartRow[], now: ChartRow[]): ChartRow[] | undefined {
    if (now.length <= before.length || before.some((row, at) => now[at] !== row)) return undefined
    return now.slice(before.length)
  }

  /**
   * `drawing`'s stand-in colours swapped for their tokens.
   * - Each `fill`, `stroke` and `color` attribute is moved into its style as `var(--_ui-chart-...)`.
   * - Each style, inline or the drawing's `<style>`, is rewritten.
   * - Static:  plain DOM, so the page server's drawer can do the same.
   */
  static swapColors(drawing: Element) {
    const tokenFor = (value: string | null) => (value ? ChartColorTokens[UIChart.hexOf(value)] : undefined)
    const swapText = (text: string) => text.replace(STAND_IN, (standIn) => `var(${tokenFor(standIn) ?? standIn})`)
    for (const element of [drawing, ...drawing.querySelectorAll("*")]) {
      for (const name of COLOR_ATTRIBUTES) {
        const token = tokenFor(element.getAttribute(name))
        if (!token) continue
        element.removeAttribute(name)
        ;(element as SVGElement).style.setProperty(name, `var(${token})`)
      }
      const style = element.getAttribute("style")
      if (style && STAND_IN.test(style)) element.setAttribute("style", swapText(style))
      STAND_IN.lastIndex = 0
      if (element.localName === "style" && element.textContent) element.textContent = swapText(element.textContent)
    }
  }

  /** `color` as lowercase `#rrggbb`, when it's `rgb()`;  else as it is, lowercased. */
  private static hexOf(color: string): string {
    const parts = RGB.exec(color.trim())
    if (!parts) return color.trim().toLowerCase()
    return `#${parts
      .slice(1)
      .map((part) => Number(part).toString(16).padStart(2, "0"))
      .join("")}`
  }

  ////////////////
  // ## The hover layer
  ////////////////

  /** The marks a person can point at or step to, in the shown drawing. */
  get marks(): HTMLElement[] {
    return this.drawing ? [...this.drawing.querySelectorAll<HTMLElement>(MARK_SELECTOR)] : []
  }

  /**
   * Make each mark of `drawing` a stop for the arrow keys, read out and tipped as its row says;
   * and each group an engine named, a group.
   */
  private markUp(drawing: Element, ui: { dataTooltips: { set: TipSetter } }) {
    // an engine's named groups (Plot's `<g aria-label="bar">`) are groups to a screen reader
    for (const named of drawing.querySelectorAll("g[aria-label]:not([role])")) named.setAttribute("role", "group")
    for (const mark of drawing.querySelectorAll<HTMLElement>(MARK_SELECTOR)) {
      const tip = this.tipFor(mark)
      mark.setAttribute("tabindex", "-1")
      mark.setAttribute("role", "img")
      mark.setAttribute("aria-label", tip)
      ui.dataTooltips.set(mark, () => tip, { position: TIP_POSITION })
    }
  }

  /**
   * What a mark says:  its series, then its column across and its value ("March:  1,240");
   * with no columns named, each of its row's.
   */
  tipFor(mark: Element): string {
    const hit = this.hitFor(mark)
    if (!hit) return ""
    const { x, y, series } = this.columnsOf(hit.mark, hit.row)
    const formats = this.formatsOf(hit.mark)
    const value = (column: string) =>
      UIChart.textOf(hit.row[column], column === x ? formats.x : column === y ? formats.y : undefined)
    const said =
      x && y
        ? `${value(x)}:  ${value(y)}`
        : x || y
          ? value((x ?? y)!)
          : Object.keys(hit.row)
              .map((column) => `${column}:  ${value(column)}`)
              .join(", ")
    const name = series ? value(series) : this.markOf(hit.mark)?.label
    return name ? `${name as string} -- ${said}` : said
  }

  /** Mark `markIndex` of the description as drawn. */
  private markOf(markIndex: number): ChartMark | undefined {
    const marks = (this.drawnDescription ?? this.drawnSpec)?.marks
    return (Array.isArray(marks) ? marks[markIndex] : undefined) as ChartMark | undefined
  }

  /** The format words mark `markIndex`'s values are said in:  its axes', the right one's for a mark on it. */
  private formatsOf(markIndex: number): { x?: unknown; y?: unknown } {
    const description = this.drawnDescription ?? {}
    const axis = (name: string) => (description[name] ?? {}) as ChartAxis
    const isRight = this.markOf(markIndex)?.axis === "right"
    return { x: axis("x").format, y: axis(isRight ? "yRight" : "y").format }
  }

  /** The columns mark `markIndex` of the description names, that `row` has. */
  private columnsOf(markIndex: number, row: ChartRow): ChartMarkColumns {
    const mark = this.markOf(markIndex)
    const column = (name: unknown) => (typeof name === "string" && name in row ? name : undefined)
    return { x: column(mark?.x), y: column(mark?.y), series: column(mark?.fill) ?? column(mark?.stroke) }
  }

  /** A mark's row and mark;  `undefined` for an element that's no mark. */
  private hitFor(mark: Element | null | undefined): ChartHit | undefined {
    const index = Number(mark?.getAttribute(ROW_ATTRIBUTE))
    const markIndex = Number(mark?.getAttribute(MARK_ATTRIBUTE)) || 0
    const rows = this.drawnMarkRows[markIndex] ?? this.drawnRows
    const row = Number.isInteger(index) ? rows[index] : undefined
    return row ? { index, row, mark: markIndex } : undefined
  }

  /**
   * A value as a tip says it:  in its axis' format word (`money`),
   * else a number with the page's separators, a date as a day, else its text.
   */
  private static textOf(value: unknown, format?: unknown): string {
    const formatted = format === undefined ? undefined : ChartSteps.textFor(value, format)
    if (formatted !== undefined) return formatted
    if (typeof value === "number") return value.toLocaleString()
    if (value instanceof Date) return value.toLocaleDateString(undefined, { timeZone: "UTC" })
    return UIChart.plainText(value)
  }

  /** A cell's value as plain text:  nothing for none, JSON for a list or object. */
  private static plainText(value: unknown): string {
    if (value === null || value === undefined) return ""
    return typeof value === "object" ? JSON.stringify(value) : String(value as string | number | boolean)
  }

  /** The mark last reached, by the pointer or the keys:  `ui-hovered` only as it changes. */
  private reached: Element | undefined

  /** Reach `mark`:  `ui-hovered`, once per mark. */
  @E.untracked
  private reach(mark: Element | undefined, originalEvent?: Event) {
    if (mark === this.reached) return
    this.reached = mark
    const hit = this.hitFor(mark)
    if (hit) this.send("ui-hovered", { ...hit, originalEvent })
  }

  /** Choose `mark`:  `ui-selecting` (a page may cancel it), then `ui-changed`. */
  @E.untracked
  private choose(mark: Element, originalEvent: Event) {
    const hit = this.hitFor(mark)
    if (!hit || !this.send("ui-selecting", { ...hit, originalEvent })) return
    this.send("ui-changed", { value: hit, originalEvent })
  }

  /** The mark under an event, or `undefined`. */
  private static markOf(event: Event): Element | undefined {
    return (event.target as Element | null)?.closest?.(MARK_SELECTOR) ?? undefined
  }

  /** The pointer moved onto something in the drawing. */
  @E.untracked
  private readonly onPointerOver = (event: PointerEvent) => {
    const mark = UIChart.markOf(event)
    if (mark) this.reach(mark, event)
  }

  /** A click on a mark chooses it. */
  @E.untracked
  private readonly onClick = (event: MouseEvent) => {
    const mark = UIChart.markOf(event)
    if (mark) this.choose(mark, event)
  }

  /** Enter or Space on a mark chooses it;  the arrows are `UI.focus.roving()`'s. */
  @E.untracked
  private readonly onKeyDown = (event: KeyboardEvent) => {
    const mark = UIChart.markOf(event)
    if (!mark || (event.key !== "Enter" && event.key !== " ")) return
    event.preventDefault()
    this.choose(mark, event)
  }

  /** The box holding the drawing:  the arrow keys' group. */
  private drawingBox: HTMLElement | undefined

  /** The arrow keys over the marks, while connected. */
  private roving: { refresh(): void; detach(): void } | undefined

  /** Step from mark to mark with the arrow keys while on the page:  one tab stop, the reached mark tipped. */
  @E.whileConnected
  protected watchKeys(): () => void {
    let isStopped = false
    void UI.load().then((ui) => {
      if (isStopped || !this.drawingBox) return
      this.roving = ui.focus.roving({
        container: this.drawingBox,
        items: () => this.marks,
        orientation: "both",
        onChange: (item) => this.reach(item)
      })
    })
    return () => {
      isStopped = true
      this.roving?.detach()
      this.roving = undefined
    }
  }

  ////////////////
  // ## The menu, the table, the CSV
  ////////////////

  /** The rows show as a table under the chart. */
  @E.state accessor isTableShown = false

  /** Actions a script added (`addAction()`). */
  @E.state accessor addedActions: ChartAction[] = []

  /** The page's own menu items:  `<ui-item slot="actions">` children, in any language. */
  @E.watches({ childList: true, subtree: true, characterData: true, attributes: true })
  get pageItems(): Element[] {
    if (isServer) return []
    return [...this.domElement.children].filter(
      (child) => child.getAttribute("slot") === ACTIONS_SLOT && ITEM_TAG.test(child.localName)
    )
  }

  /** Add `action` to the menu;  returns how to take it out. */
  @E.untracked
  addAction(action: ChartAction): () => void {
    this.addedActions = [...this.addedActions, action]
    return () => {
      this.addedActions = this.addedActions.filter((added) => added !== action)
    }
  }

  /** Every column of the rows, in the order they first come. */
  get columnNames(): string[] {
    return [...new Set(this.rows.flatMap((row) => Object.keys(row)))]
  }

  /** The rows as CSV text:  a header line of every column, in the order they first come. */
  get csvText(): string {
    const rows = this.rows
    const columns = this.columnNames
    const cell = (value: unknown) => csvCellFor(value instanceof Date ? value.toISOString() : UIChart.plainText(value))
    return [columns.map((column) => cell(column)), ...rows.map((row) => columns.map((column) => cell(row[column])))]
      .map((cells) => cells.join(","))
      .join("\n")
  }

  /** Download the rows as a CSV file, named after `label`. */
  @E.untracked
  downloadCSV() {
    const name = (this.label || this.translationForKey("chartLabel")).replace(UNSAFE_IN_FILE_NAME, "-")
    E.downloadText(`${this.csvText}\n`, `${name}.csv`, { type: "text/csv", excelMark: true })
  }

  /** The rows as the table shows them:  each value as a tip says it. */
  get tableRows(): Record<string, string>[] {
    return this.rows.map((row) =>
      Object.fromEntries(Object.entries(row).map(([column, value]) => [column, UIChart.textOf(value)]))
    )
  }

  /**
   * The table's columns:  each one whose values are all numbers is a `number` column,
   * so `<ui-table>` lines its figures up on the right.
   * - Why:  its cells are the tips' text, `"1,240"`, which it can't tell are numbers.
   */
  get tableColumns(): UIT.TableColumn[] {
    const rows = this.rows
    return this.columnNames.map((key) => {
      const values = rows.map((row) => row[key]).filter((value) => value !== undefined && value !== null)
      const isNumber = values.length > 0 && values.every((value) => typeof value === "number")
      return isNumber ? { key, type: "number" } : { key }
    })
  }

  /** A pick from the menu:  stop its `ui-changed` (it's the menu's, not the chart's), and act on it. */
  private onMenuPick(event: Event) {
    event.stopPropagation()
    const dropdown = event.currentTarget as HTMLElement & { value: string }
    const { value } = (event as CustomEvent<{ value: string }>).detail
    dropdown.value = ""
    if (value === TABLE_PICK) this.isTableShown = !this.isTableShown
    else if (value === CSV_PICK) this.downloadCSV()
    else if (value.startsWith(PAGE_PICK))
      (this.pageItems[Number(value.slice(PAGE_PICK.length))] as HTMLElement)?.click()
    else if (value.startsWith(ADDED_PICK))
      this.addedActions[Number(value.slice(ADDED_PICK.length))]?.run(this.domElement)
  }

  ////////////////
  // ## Errors and names
  ////////////////

  /** The message:  that it couldn't draw, why, and how to bring it back;  or that there's no data yet. */
  get errorText(): string | undefined {
    const problem =
      this.problem ?? (this.specProblem ? { kind: "render" as const, detail: this.specProblem } : undefined)
    if (!problem) return undefined
    if (problem.kind === "load") return this.translationForKey("chartLoadError", { source: this.source ?? "" })
    const lines = [this.translationForKey("chartCantDraw")]
    if (problem.kind === "engine") lines.push(this.translationForKey("chartUnknownEngine", { engine: problem.detail }))
    else {
      if (problem.detail) lines.push(problem.detail)
      lines.push(this.translationForKey("chartFixIt"))
    }
    return lines.join("\n")
  }

  /** What a screen reader says for the chart:  `label`, else "Chart". */
  get accessibleName(): string {
    return this.label || this.translationForKey("chartLabel")
  }

  /**
   * What a screen reader says the chart shows:
   * the description's own `description`, else written from its layers ("A bar chart of the total of amount for each month.").
   * - `undefined` before it's drawn.
   * - The `description` attribute wins over it (`render()`).
   */
  get writtenDescription(): string | undefined {
    const drawn = this.drawnDescription
    if (!drawn) return undefined
    if (typeof drawn.description === "string") return drawn.description
    const marks = (Array.isArray(drawn.marks) ? drawn.marks : []).filter(
      (mark): mark is ChartMark => !!mark && typeof mark === "object" && LAYER_KINDS[mark.type] !== undefined
    )
    if (!marks.length) return undefined
    const [first, ...more] = marks
    let said = this.layerSays(first!, "first")
    for (const mark of more) said = this.translationForKey("chartSaysAnd", { said, next: this.layerSays(mark, "more") })
    return `${said.charAt(0).toLocaleUpperCase()}${said.slice(1)}.`
  }

  /**
   * What one layer says:  "a bar chart of the total of amount for each month, a colour for each region";
   * as the first layer, its kind of chart, else its kind of mark ("a line of ...").
   */
  private layerSays(mark: ChartMark, place: "first" | "more"): string {
    const column = (channel: unknown) => (typeof channel === "string" ? channel : undefined)
    const isLying = LYING_MARKS.has(mark.type)
    const valueChannel = mark.type.startsWith("cell") ? "fill" : isLying ? "x" : "y"
    const acrossColumn = column(isLying ? mark.y : mark.x)
    // dates taken back to their month are "for each month"
    const across = mark.interval ? this.translationForKey(INTERVAL_EACH[mark.interval]) : acrossColumn
    const series = column(mark.type.startsWith("cell") ? undefined : (mark.fill ?? mark.stroke))
    const isColumn = (name: string | undefined) => !!name && this.columnNames.includes(name)
    const isStacked = place === "first" && STACKED_MARKS.has(mark.type) && isColumn(series)
    const kind = LAYER_KINDS[mark.type]!
    const kindKey = place === "more" ? kind.more : isStacked ? "chartKindStackedBar" : kind.first
    const value = this.valueSays(mark, column(mark[valueChannel]))
    let said = value
      ? this.translationForKey(across ? "chartSaysEach" : "chartSaysOf", {
          kind: this.translationForKey(kindKey),
          value,
          category: across ?? ""
        })
      : this.translationForKey(kindKey)
    if (isColumn(series)) said = this.translationForKey("chartSaysColour", { said, column: series! })
    const panel = column(mark.fx) ?? column(mark.fy)
    if (panel) said = this.translationForKey("chartSaysPanels", { said, column: panel })
    if (mark.axis === "right") said = this.translationForKey("chartSaysRight", { said })
    return said
  }

  /** What a layer's value says:  "the total of amount", "the 3-month average of amount", or the column's name. */
  private valueSays(mark: ChartMark, column: string | undefined): string | undefined {
    const running = mark.running
    if (running && column) {
      if (running.reduce === "sum") return this.translationForKey("chartRunningTotalOf", { column })
      if (!running.k) return this.translationForKey("chartRunningAverageOf", { column })
      const step = this.translationForKey(mark.interval ? INTERVAL_STEPS[mark.interval] : "chartStepPoint")
      return this.translationForKey("chartStepAverageOf", { count: String(running.k), step, column })
    }
    if (mark.reduce === "count") return this.translationForKey("chartNumberOf")
    if (mark.reduce && column) return this.translationForKey(REDUCE_SAYS[mark.reduce], { column })
    return column
  }

  /** A chart with no `label`:  a warning, once. */
  @E.onChange("label", "isConnected", { defer: true })
  protected onLabelChanged(label: string | undefined, isConnected: boolean) {
    if (isConnected && !label) E.Warnings.warn(WARNING_SOURCE, "a chart with no label:  screen readers can't name it")
  }

  ////////////////
  // ## Rendering
  ////////////////

  /**
   * The drawing box's own size, so nothing on the page jumps while it loads:
   * `width` and `height`'s shape, else the height it will likely be drawn at, until it's drawn.
   */
  private get boxStyle(): JSX.CSSProperties {
    if (this.width !== undefined && this.height !== undefined)
      return { "aspect-ratio": `${this.width} / ${this.height}` }
    return this.drawing ? {} : { "min-height": `${this.height ?? DEFAULT_HEIGHT}px` }
  }

  render(): JSX.Element {
    const scheme = () => (this.scheme === "light" || this.scheme === "dark" ? this.scheme : undefined)
    return (
      <div
        class={CHART_CLASS}
        part={this.partForName("chart")}
        style={{
          "color-scheme": scheme(),
          "--_chart-width": this.width === undefined ? undefined : `${this.width}px`
        }}
      >
        <div class={FRAME_CLASS}>
          <div
            ref={(box: HTMLElement) => (this.drawingBox = box)}
            class={[DRAWING_CLASS, { [STALE_CLASS]: this.hasError }]}
            part={this.partForName("drawing")}
            role="figure"
            aria-label={this.accessibleName}
            aria-description={this.description || this.writtenDescription || undefined}
            style={this.boxStyle}
            onPointerOver={this.onPointerOver}
            onClick={this.onClick}
            onKeyDown={this.onKeyDown}
          >
            {this.drawing}
          </div>
          <Show when={this.isEmpty || this.hasError}>
            <div
              class={[MESSAGE_CLASS, { [EMPTY_CLASS]: !this.hasError }]}
              part={this.partForName("message")}
              role="status"
            >
              {this.hasError ? this.errorText : this.translationForKey("chartEmpty")}
            </div>
          </Show>
          {this.menu()}
        </div>
        <Show when={this.isTableShown && this.table !== false}>
          <ui-section
            class={TABLE_CLASS}
            part={this.partForName("table")}
            label={this.translationForKey("chartData")}
            level="4"
            collapsible=""
            open=""
          >
            <ui-table
              rows={this.tableRows}
              columnDefs={this.tableColumns}
              celled=""
              padding="compact"
              unstackable=""
            ></ui-table>
          </ui-section>
        </Show>
      </div>
    )
  }

  /**
   * The `...` menu in the upper-right corner:  "Show the data", "Download as CSV", then the page's own actions.
   * - A `<ui-dropdown>` with an icon for its button (`UIChart.css`):
   *   shown on hover after `--ui-hover-delay`, at once by keyboard.
   * - Each pick is a value (`table`, `csv`, `page:0`, `added:0`);  the dropdown holds none, so any pick sends.
   */
  private menu(): JSX.Element {
    const label = this.translationForKey("chartMenu")
    return (
      <ui-dropdown
        part={this.partForName("controls")}
        class={CONTROLS_CLASS}
        floating=""
        direction="left"
        aria-label={label}
        title={label}
        ref={(dropdown: HTMLElement) => dropdown.addEventListener("ui-changed", (event) => this.onMenuPick(event))}
      >
        <span slot="trigger">
          <ui-icon name={MENU_ICON} aria-hidden="true" padding="none"></ui-icon>
        </span>
        {/* no caret:  the icon alone is the button */}
        <span slot="icon"></span>
        <Show when={this.table !== false}>
          <ui-item value={TABLE_PICK} icon={TABLE_ICON}>
            {this.translationForKey(this.isTableShown ? "chartHideData" : "chartShowData")}
          </ui-item>
        </Show>
        <ui-item value={CSV_PICK} icon={DOWNLOAD_ICON}>
          {this.translationForKey("chartDownloadCsv")}
        </ui-item>
        <Show when={this.pageItems.length || this.addedActions.length}>
          <ui-item kind="divider"></ui-item>
        </Show>
        <For each={this.pageItems}>
          {(item, at) => (
            <ui-item value={`${PAGE_PICK}${at()}`} icon={item.getAttribute("icon") ?? undefined}>
              {item.textContent?.trim()}
            </ui-item>
          )}
        </For>
        <For each={this.addedActions}>
          {(action, at) => (
            <ui-item value={`${ADDED_PICK}${at()}`} icon={action.icon}>
              {action.label}
            </ui-item>
          )}
        </For>
      </ui-dropdown>
    )
  }
}

/** The vocabulary getters, typed (`UIComponent`'s doc). */
// `render` left out:  every component's `render()` hides its getter (`renderedOn` reads it)
export interface UIChart extends Omit<E.AttributeValues<typeof chartVocabulary>, "render"> {}

/** The drawing shown, drawn in the page, and what it was drawn from (`UIChart.shown`). */
type ShownChart = {
  /** the engine's name */
  engine: string
  /** the description */
  spec: Record<string, unknown>
  /** the size, `drawnSize`'s own object */
  size: { width: number; height: number | undefined }
  /** the rows, in order */
  rows: ChartRow[]
  /** with d3:  the module that drew it */
  draw?: string
  /** what the engine gave back */
  drawn: DrawnChart
}

/** What's wrong:  the engine unknown, the rows unloaded, or the description undrawable;  `detail` says more. */
type ChartProblem = { kind: "engine" | "load" | "render"; detail: string }

/** `UI.dataTooltips.set()`, as the hover layer calls it. */
type TipSetter = (element: Element, content: () => string, options: { position: typeof TIP_POSITION }) => void

/** `engine` when none is given. */
const DEFAULT_ENGINE = "plot"

/** A d3 chart's description when it has none:  ONE object, so it never reads as a new description. */
const NO_DESCRIPTION: Record<string, unknown> = Object.freeze({})

/** The width drawn before its box is measured, or with nothing to measure it. */
const DEFAULT_WIDTH = 640

/** The height its box keeps before it's drawn, with no `height`:  the engine's usual one. */
const DEFAULT_HEIGHT = 400

/** A stand-in colour, anywhere in a style:  as written, or as the browser writes an inline style back (`rgb()`). */
const STAND_IN = /#fe00[0-9a-f]{2}|rgb\(254,\s*0,\s*\d+\)/gi

/** A colour written `rgb(r, g, b)`:  its parts. */
const RGB = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/i

/** The attributes an engine colours a shape with. */
const COLOR_ATTRIBUTES = ["fill", "stroke", "color"]

/** The attributes naming a mark's row and mark, which every engine writes (`UIChart.types.ts`). */
const ROW_ATTRIBUTE = "data-row"
const MARK_ATTRIBUTE = "data-mark"

/** A mark a person can point at. */
const MARK_SELECTOR = `[${ROW_ATTRIBUTE}]`

/** Where a mark's tip shows:  by the pointer, as the graph's. */
const TIP_POSITION = "pointer"

/** The slot of the page's own menu items. */
const ACTIONS_SLOT = "actions"

/** A menu item's tag, in any language:  `ui-item`, `es-elemento`. */
const ITEM_TAG = /^[a-z]+-(item|elemento)$/

/** Characters a file name can't hold. */
const UNSAFE_IN_FILE_NAME = /[\\/:*?"<>|]+/g

/** The menu's picks. */
const TABLE_PICK = "table"
const CSV_PICK = "csv"
const PAGE_PICK = "page:"
const ADDED_PICK = "added:"

/** The menu's icons. */
const MENU_ICON = "ellipsis horizontal"
const TABLE_ICON = "table"
const DOWNLOAD_ICON = "download"

/** Classes of the shadow DOM's boxes. */
const CHART_CLASS = "ui chart"
const FRAME_CLASS = "frame"
const DRAWING_CLASS = "drawing"
const STALE_CLASS = "stale"
const MESSAGE_CLASS = "message"
const EMPTY_CLASS = "empty"
const CONTROLS_CLASS = "controls"
const TABLE_CLASS = "data"

/** The marks the screen-reader description names, each with its text as the chart's kind, and as a later layer. */
const LAYER_KINDS: Record<string, { first: ChartTextKey; more: ChartTextKey } | undefined> = {
  barY: { first: "chartKindBar", more: "chartLayerBars" },
  barX: { first: "chartKindBar", more: "chartLayerBars" },
  rectY: { first: "chartKindHistogram", more: "chartLayerBars" },
  lineY: { first: "chartKindLine", more: "chartLayerLine" },
  lineX: { first: "chartKindLine", more: "chartLayerLine" },
  line: { first: "chartKindLine", more: "chartLayerLine" },
  dot: { first: "chartKindDot", more: "chartLayerDots" },
  dotX: { first: "chartKindDot", more: "chartLayerDots" },
  dotY: { first: "chartKindDot", more: "chartLayerDots" },
  areaY: { first: "chartKindArea", more: "chartLayerArea" },
  areaX: { first: "chartKindArea", more: "chartLayerArea" },
  area: { first: "chartKindArea", more: "chartLayerArea" },
  cell: { first: "chartKindHeatmap", more: "chartLayerCells" }
}

/** A key of the chart's texts. */
type ChartTextKey = (typeof chartVocabulary.texts)[number]["key"]

/** Marks lying down:  their categories go up. */
const LYING_MARKS = new Set(["barX", "rectX", "areaX", "lineX"])

/** Marks Plot stacks when a column colours them. */
const STACKED_MARKS = new Set(["barY", "barX"])

/** What each total says. */
const REDUCE_SAYS = {
  sum: "chartTotalOf",
  mean: "chartAverageOf",
  max: "chartBiggestOf",
  min: "chartSmallestOf"
} as const satisfies Record<string, ChartTextKey>

/** Each interval, as what a layer is "for each" of. */
const INTERVAL_EACH = {
  day: "chartEachDay",
  week: "chartEachWeek",
  month: "chartEachMonth",
  quarter: "chartEachQuarter",
  year: "chartEachYear"
} as const satisfies Record<string, ChartTextKey>

/** Each interval's step, in a running average ("the 3-month average"). */
const INTERVAL_STEPS = {
  day: "chartStepDay",
  week: "chartStepWeek",
  month: "chartStepMonth",
  quarter: "chartStepQuarter",
  year: "chartStepYear"
} as const satisfies Record<string, ChartTextKey>

/** `Warnings` source of this class's warnings. */
const WARNING_SOURCE = "<ui-chart>"
