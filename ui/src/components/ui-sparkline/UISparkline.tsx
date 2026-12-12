import { For, Show } from "solid-js"
import { isServer, type JSX } from "@solidjs/web"

import { SparkValues, type SparkFacts } from "spell/util/SparkValues"
import { E, UI } from "spell/ui/core"
import { SPARK_MARKS, SparkDrawing, type SparkKind, type SparkMark, type SparkShape } from "./SparkDrawing"
import { sparklineVocabulary } from "./UISparkline.en"

import sparklineCSS from "./UISparkline.css?inline"

/****************
 * ### `DOMSparklineElement`
 * The DOM element of `<ui-sparkline>`:
 * its read-only script API, the drawing as SVG text (`svg`) and as plain text (`text`).
 * - Above the component:  its `elementSetup` reads this class while the component is defined.
 ****************/
export class DOMSparklineElement extends E.DOMElement<UISparkline> {
  /**
   * The drawing as SVG text, for copying or saving;  `""` before it's drawn.
   * - Untracked:  it's for scripts.
   * - Serialized, not read as markup:
   *   the family's sheet scan takes any markup read or written for markup it didn't write.
   */
  @E.untracked
  get svg(): string {
    const drawing = this.component?.drawingElement
    return drawing ? new XMLSerializer().serializeToString(drawing) : ""
  }

  /** The values as text:  block characters, then the real numbers (`▁▂▅ 12, 18, 30`), as Copy copies them. */
  @E.untracked
  get text(): string {
    return this.component?.copyText ?? ""
  }
}

/****************
 * ### `UISparkline`
 * The component behind `<ui-sparkline>`:  a tiny chart the size of a word, in a sentence or a table cell.
 *
 * - Its shadow DOM:  `<span class="ui sparkline" part="sparkline">` holding
 *   - the drawing, an `<svg part="drawing">` sized in `em`, in the text's colour:
 *     the line or bars, the shaded normal range, a hairline at zero, the marks
 *     (`SparkDrawing` works out where everything goes)
 *   - a box per value over it, for pointing and the arrow keys (browser only)
 *   - the last value's number beside it (`part="value"`), in the last mark's colour, as Tufte draws it
 * - The numbers:  `values`, text or a list (`SparkValues.of()`);  with `key`, one number taken from each thing.
 * - The range:  `range`, else its own (a line), or from zero (bars, win and loss).
 *   - From zero, a bar's height is its value, so a drop looks as big as it is (Owen's call).
 *   - A table column of sparklines writes the one they share into each (`<ui-table>`).
 * - THE HOVER LAYER, as `<ui-chart>`'s:
 *   - each value's box carries its place (`data-row`), with a tip in the page's shared tooltip ("3 of 12:  15")
 *   - the box spans halfway to each neighbour, so the point nearest along the line is the one:
 *     an 18px line is too small to aim at
 *   - the arrow keys step through them (`UI.focus.roving()`), one tab stop
 *   - ⌘C / Ctrl+C there copies its values as text
 * - A screen reader hears the facts in its own words, never "rose" or "fell":
 *   "Weekly visits:  12 values, first 12, last 49.  Highest 52, lowest 12."
 * - Drawn the same in Spell UI's static server render:
 *   the drawing is JSX from plain data, so a page served ahead shows it before any script runs.
 * - REFACTOR:  the hover layer repeats `UIChart`'s shape (tips, roving keys, `ui-hovered`);
 *   one shared class once both settle.
 ****************/
export class UISparkline extends E.UIComponent<typeof sparklineVocabulary> {
  @E.proto static vocabulary = sparklineVocabulary
  @E.protoMerged static elementSetup = {
    styleSheets: { sparkline: sparklineCSS },
    DOMElement: DOMSparklineElement,
    delegatesFocus: false,
    // `disabled`:  only a look, so its numbers stay readable
    disabled: "its own"
  } satisfies Partial<E.ElementSetup>

  ////////////////
  // ## The numbers
  ////////////////

  /**
   * The numbers drawn, a gap (`undefined`) for each value that isn't one.
   * - `@derived`:  reads a list.
   */
  @E.derived
  get numbers(): (number | undefined)[] {
    return SparkValues.of(this.values, this.key)
  }

  /** What's true of the numbers:  first, last, highest, lowest ...  `@derived`:  loops. */
  @E.derived
  get facts(): SparkFacts {
    return SparkValues.factsOf(this.numbers)
  }

  /** What it's drawn as. */
  get drawnKind(): SparkKind {
    return (this.kind ?? DEFAULT_KIND) as SparkKind
  }

  /** The marks `marks` names;  `none` (or nothing it knows):  none. */
  @E.derived({ equals: E.isSameList })
  get markWords(): SparkMark[] {
    const words = SparkValues.wordsOf(this.marks ?? DEFAULT_MARKS)
    return SPARK_MARKS.filter((mark) => words.includes(mark))
  }

  /** Where everything goes.  `@derived`:  new data each time. */
  @E.derived
  get shape(): SparkShape {
    const numbers = this.numbers
    const normal = this.normalRange ? SparkValues.of(this.normalRange) : []
    const kind = this.drawnKind
    return SparkDrawing.shapeOf(numbers, {
      kind,
      range: SparkValues.rangeOf(numbers, this.range ?? DEFAULT_RANGES[kind]),
      marks: this.markWords,
      normalRange: normal[0] !== undefined && normal[1] !== undefined ? [normal[0], normal[1]] : undefined,
      width: this.width ?? Math.min(MOST_WIDTH, Math.max(LEAST_WIDTH, numbers.length * WIDTH_PER_VALUE)),
      height: this.height ?? DEFAULT_HEIGHT
    })
  }

  /** No values to draw yet:  `:state(empty)`. */
  @E.cssState("empty")
  get isEmpty(): boolean {
    return !this.facts.count
  }

  /** The last value's number beside the drawing, when `last` is marked;  `undefined`:  none. */
  get valueText(): string | undefined {
    const last = this.facts.last
    if (!last || this.drawnKind === "win-loss" || !this.markWords.includes("last")) return undefined
    return this.numberText(last.value)
  }

  /** `value` as people read it:  the page's separators, at most two decimals. */
  numberText(value: number): string {
    return this.isReady ? UI.i18n.formatNumber(value, NUMBER_FORMAT) : String(value)
  }

  /** The values to copy as text:  blocks, then the numbers. */
  get copyText(): string {
    return SparkValues.copyTextOf(this.numbers, (value) => this.numberText(value), this.range)
  }

  ////////////////
  // ## What a screen reader hears
  ////////////////

  /** What it's called:  `label`, else "Tiny line chart". */
  get spokenName(): string {
    return this.label || this.translationForKey("sparklineName")
  }

  /**
   * The facts, in its own words:  how many, the first and last, the highest and lowest;  then how many missing.
   * - `undefined` until it's ready:  the texts are the runtime's, in the page's language once that has loaded.
   */
  get spokenLabel(): string | undefined {
    if (!this.isReady) return undefined
    const facts = this.facts
    const label = this.spokenName
    if (!facts.first || !facts.last) return this.translationForKey("sparklineEmpty", { label })
    const count = String(facts.count)
    const said =
      this.drawnKind === "win-loss"
        ? this.translationForKey("sparklineSaysResults", {
            label,
            count,
            wins: String(facts.wins),
            losses: String(facts.losses)
          })
        : this.translationForKey("sparklineSays", {
            label,
            count,
            first: this.numberText(facts.first.value),
            last: this.numberText(facts.last.value),
            highest: this.numberText(facts.highest!),
            lowest: this.numberText(facts.lowest!)
          })
    if (!facts.missing) return said
    return `${said}  ${this.translationForKey("sparklineMissing", { missing: String(facts.missing) })}`
  }

  /** What value `at` says, as its tip and to a screen reader:  "3 of 12:  15". */
  tipFor(at: number): string {
    const value = this.numbers[at]
    const place = { place: String(at + 1), count: String(this.numbers.length) }
    if (value === undefined) return this.translationForKey("sparklineGap", place)
    return this.translationForKey("sparklinePoint", { ...place, value: this.numberText(value) })
  }

  ////////////////
  // ## The hover layer
  ////////////////

  /** The value the pointer or the arrow keys reached last;  `undefined`:  none.  Its point is drawn bigger. */
  @E.state accessor reachedAt: number | undefined = undefined

  /** The `<svg>` drawn. */
  drawingElement: SVGSVGElement | undefined

  /** The boxes a person points at, one per value. */
  private hitsBox: HTMLElement | undefined

  /** The value boxes, in order. */
  get hits(): HTMLElement[] {
    return this.hitsBox ? [...this.hitsBox.querySelectorAll<HTMLElement>(HIT_SELECTOR)] : []
  }

  /** Reach value `at`:  its point drawn bigger, `ui-hovered` once per value. */
  @E.untracked
  private reach(at: number | undefined, originalEvent?: Event) {
    if (at === this.reachedAt) return
    this.reachedAt = at
    if (at !== undefined) this.send("ui-hovered", { index: at, value: this.numbers[at], originalEvent })
  }

  /** The place of the value box under an event, or `undefined`. */
  private static placeOf(event: Event | Element | undefined): number | undefined {
    const target = event instanceof Event ? (event.target as Element | null) : event
    const hit = target?.closest?.(HIT_SELECTOR)
    return hit ? Number(hit.getAttribute(ROW_ATTRIBUTE)) : undefined
  }

  /** The pointer moved onto a value's box. */
  @E.untracked
  private readonly onPointerOver = (event: PointerEvent) => {
    this.reach(UISparkline.placeOf(event), event)
  }

  /** The pointer left the drawing:  nothing reached. */
  @E.untracked
  private readonly onPointerLeave = () => {
    if (!this.hitsBox?.contains(this.focused)) this.reachedAt = undefined
  }

  /** The element with the focus in the shadow root. */
  private get focused(): Element | null {
    return (this.hitsBox?.getRootNode() as ShadowRoot | undefined)?.activeElement ?? null
  }

  /** ⌘C / Ctrl+C on a value copies the values as text;  the arrows are `UI.focus.roving()`'s. */
  @E.untracked
  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== COPY_KEY) return
    event.preventDefault()
    void E.copyText(this.copyText)
  }

  /** The focus left the values:  nothing reached. */
  @E.untracked
  private readonly onFocusOut = (event: FocusEvent) => {
    if (!this.hitsBox?.contains(event.relatedTarget as Node | null)) this.reachedAt = undefined
  }

  /** A value's box:  its tip, set once the runtime has loaded. */
  private tipped(hit: HTMLElement) {
    void UI.load().then((ui) =>
      ui.dataTooltips.set(hit, () => this.tipFor(Number(hit.getAttribute(ROW_ATTRIBUTE))), { position: TIP_POSITION })
    )
  }

  /** The arrow keys over the values, while connected. */
  private roving: { refresh(): void; detach(): void } | undefined

  /** Step from value to value with the arrow keys while on the page:  one tab stop. */
  @E.whileConnected
  protected watchKeys(): () => void {
    let isStopped = false
    void UI.load().then((ui) => {
      if (isStopped || !this.hitsBox) return
      this.roving = ui.focus.roving({
        container: this.hitsBox,
        items: () => this.hits,
        orientation: "horizontal",
        onChange: (item) => this.reach(UISparkline.placeOf(item))
      })
    })
    return () => {
      isStopped = true
      this.roving?.detach()
      this.roving = undefined
    }
  }

  /** New values:  the arrow keys take the new boxes. */
  @E.onChange("shape", { defer: true })
  protected onShapeChanged() {
    E.afterSolidUpdate(() => this.roving?.refresh())
  }

  ////////////////
  // ## Rendering
  ////////////////

  render(): JSX.Element {
    const shape = () => this.shape
    return (
      <span class={[SPARKLINE_CLASS, this.drawnKind]} part={this.partForName("sparkline")}>
        <span class={PLOT_CLASS} role="figure" aria-label={this.spokenLabel}>
          {this.drawing(shape)}
          <Show when={!isServer && shape().hits.length}>
            <span
              ref={(box: HTMLElement) => (this.hitsBox = box)}
              class={HITS_CLASS}
              onPointerOver={this.onPointerOver}
              onPointerLeave={this.onPointerLeave}
              onKeyDown={this.onKeyDown}
              onFocusOut={this.onFocusOut}
            >
              <For each={shape().hits}>
                {(hit) => (
                  <span
                    ref={(element: HTMLElement) => this.tipped(element)}
                    class={HIT_CLASS}
                    data-row={String(hit.at)}
                    role="img"
                    tabindex="-1"
                    aria-label={this.isReady ? this.tipFor(hit.at) : undefined}
                    style={{
                      left: `${(hit.x / shape().width) * 100}%`,
                      width: `${(hit.width / shape().width) * 100}%`
                    }}
                  ></span>
                )}
              </For>
            </span>
          </Show>
        </span>
        <Show when={this.valueText}>
          <span class={VALUE_CLASS} part={this.partForName("value")} aria-hidden="true">
            {this.valueText}
          </span>
        </Show>
      </span>
    )
  }

  /** The `<svg>`:  band, zero line, line or bars, marks, and the reached point. */
  private drawing(shape: () => SparkShape): JSX.Element {
    const reached = () => shape().points.find((point) => point.at === this.reachedAt)
    return (
      <svg
        ref={(svg: SVGSVGElement) => (this.drawingElement = svg)}
        class={DRAWING_CLASS}
        part={this.partForName("drawing")}
        width={`${shape().width / UNITS_PER_EM}em`}
        height={`${shape().height / UNITS_PER_EM}em`}
        viewBox={`0 0 ${shape().width} ${shape().height}`}
        aria-hidden="true"
      >
        <Show when={shape().band}>
          {(band) => <rect class={BAND_CLASS} y={band().y} width={shape().width} height={band().height}></rect>}
        </Show>
        <Show when={shape().zero !== undefined}>
          <line class={ZERO_CLASS} x1="0" x2={shape().width} y1={shape().zero} y2={shape().zero}></line>
        </Show>
        <Show when={shape().line}>{(line) => <path class={LINE_CLASS} d={line()}></path>}</Show>
        <For each={shape().bars ?? []}>
          {(bar) => (
            <rect
              class={[BAR_CLASS, { [NEGATIVE_CLASS]: bar.isNegative }, ...this.markClassesAt(bar.at)]}
              x={SparkDrawing.round(bar.x)}
              y={SparkDrawing.round(bar.y)}
              width={SparkDrawing.round(bar.width)}
              height={SparkDrawing.round(bar.height)}
            ></rect>
          )}
        </For>
        <Show when={!shape().bars}>
          <For each={shape().marks}>
            {(mark) => (
              <circle
                class={[MARK_CLASS, ...mark.kinds]}
                cx={SparkDrawing.round(mark.x)}
                cy={SparkDrawing.round(mark.y)}
                r={MARK_RADIUS}
              ></circle>
            )}
          </For>
        </Show>
        <Show when={reached()}>
          {(point) => (
            <circle
              class={REACHED_CLASS}
              cx={SparkDrawing.round(point().x)}
              cy={SparkDrawing.round(point().y)}
              r={REACHED_RADIUS}
            ></circle>
          )}
        </Show>
      </svg>
    )
  }

  /** The marks bar `at` is (`last`, `highest` ...):  a marked bar changes colour. */
  private markClassesAt(at: number): string[] {
    return this.shape.marks.find((mark) => mark.at === at)?.kinds ?? []
  }
}

/** The vocabulary getters, typed (`UIComponent`'s doc). */
export interface UISparkline extends E.AttributeValues<typeof sparklineVocabulary> {}

/** `kind` and `marks` when none is given. */
const DEFAULT_KIND = "line"
const DEFAULT_MARKS = "last"

/** `range` when none is given, by kind:  a line's own;  bars' and win and loss's from zero. */
const DEFAULT_RANGES: Record<string, string | undefined> = { line: undefined, bars: "zero", "win-loss": "zero" }

/** Its size in `em`:  half an `em` a value, from 3 to 8 wide;  the text's height. */
const WIDTH_PER_VALUE = 0.5
const LEAST_WIDTH = 3
const MOST_WIDTH = 8
const DEFAULT_HEIGHT = 1

/** The drawing's units to an `em` (`SparkDrawing`). */
const UNITS_PER_EM = 16

/** The marks' dots, and the reached point's, in the drawing's units. */
const MARK_RADIUS = 2.25
const REACHED_RADIUS = 2.75

/** How its numbers are written. */
const NUMBER_FORMAT: Intl.NumberFormatOptions = { maximumFractionDigits: 2 }

/** The attribute naming a value box's place, as `<ui-chart>`'s marks carry their row. */
const ROW_ATTRIBUTE = "data-row"

/** A value's box. */
const HIT_SELECTOR = `[${ROW_ATTRIBUTE}]`

/** Where a tip shows:  by the pointer, as the chart's. */
const TIP_POSITION = "pointer"

/** The key that copies, with ⌘ or Ctrl. */
const COPY_KEY = "c"

/** Classes of the shadow DOM's boxes and the drawing's shapes. */
const SPARKLINE_CLASS = "ui sparkline"
const PLOT_CLASS = "plot"
const DRAWING_CLASS = "drawing"
const HITS_CLASS = "hits"
const HIT_CLASS = "hit"
const VALUE_CLASS = "value"
const BAND_CLASS = "band"
const ZERO_CLASS = "zero"
const LINE_CLASS = "line"
const BAR_CLASS = "bar"
const NEGATIVE_CLASS = "negative"
const MARK_CLASS = "mark"
const REACHED_CLASS = "reached"
