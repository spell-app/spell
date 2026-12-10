/****************
 * ### `TextMeasure`
 * A text's real width, in a real element's font, measured on ONE canvas for the page:  Spell UI's one text measurer.
 * - What every drawing that sizes boxes to their words uses:  `<ui-tree>`'s columns and path line, `<ui-tree-diagram>`,
 *   `<ui-diagram>`, `<ui-graph>`, and `<ui-chip-grid>`'s columns.
 * - By canvas, from an element's computed font:  that works inside a closed section or a hidden tab, where the browser
 *   has laid nothing out and a text measures 0.
 * - STATIC, plain DOM, no Solid.  Browser only:  without a canvas (a server) each call says so, `undefined`, and the
 *   caller estimates or waits.
 * - It was the tree diagram's `TreeMeasure` until the chip grid needed it too.
 ****************/
export class TextMeasure {
  /** One `<canvas>` for the page:  it only ever measures. */
  private static context: CanvasRenderingContext2D | null | undefined

  /** `text`'s width in `font` (a canvas's `font`, `"600 13px Inter"`);  `undefined` without a canvas. */
  static widthOf(text: string, font: string): number | undefined {
    const context = TextMeasure.canvas
    if (!context) return undefined
    context.font = font
    return context.measureText(text).width
  }

  /**
   * The widest of `texts` in `font` (or in `sample`'s font), rounded up to a whole pixel;  0 for none.
   * - Empty and missing texts count as 0.
   * - `undefined` without a canvas.
   */
  static widest(texts: Iterable<string | undefined>, font: string | Element): number | undefined {
    const context = TextMeasure.canvas
    if (!context) return undefined
    context.font = typeof font === "string" ? font : TextMeasure.fontOf(font)
    let widest = 0
    for (const text of texts) if (text) widest = Math.max(widest, context.measureText(text).width)
    return Math.ceil(widest)
  }

  /** A canvas to measure with:  false on a server. */
  static get canMeasure(): boolean {
    return !!TextMeasure.canvas
  }

  /** `element`'s computed font, as a canvas takes it. */
  static fontOf(element: Element): string {
    const { fontStyle, fontWeight, fontSize, fontFamily } = getComputedStyle(element)
    return `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`
  }

  /** The page's one measuring canvas;  `undefined` where there's none (a server). */
  private static get canvas(): CanvasRenderingContext2D | null | undefined {
    if (typeof document === "undefined") return undefined
    return (TextMeasure.context ??= document.createElement("canvas").getContext("2d"))
  }
}
