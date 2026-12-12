/**
 * The few calls of Plotly's smaller build (`plotly.js-basic-dist-min`:  scatter, bar and pie) that `PlotlyEngine`
 * makes, typed:  the package ships no types of its own.
 * - Plotly's full types (`@types/plotly.js`) would be one more dependency, for five calls.
 */
declare module "plotly.js-basic-dist-min" {
  /** A node Plotly has drawn in:  its settings as it worked them out, and its points. */
  interface PlotlyGraph extends HTMLElement {
    /** the layout as drawn, axes with their scales (`c2p()`:  a value along it to pixels) */
    _fullLayout: Record<string, unknown>
    /** each trace's points as drawn, `x` and `y` as numbers along their axes */
    calcdata: Record<string, unknown>[][]
  }

  const Plotly: {
    /** Draw `data` into `node` (in the page) with `layout` and `config`. */
    newPlot(
      node: HTMLElement,
      data: Record<string, unknown>[],
      layout?: Record<string, unknown>,
      config?: Record<string, unknown>
    ): Promise<PlotlyGraph>
    /** Add points to traces `indices` of a drawn graph, in place:  `update`'s lists, one a trace. */
    extendTraces(node: HTMLElement, update: Record<string, unknown[][]>, indices: number[]): Promise<PlotlyGraph>
    /** Let a drawn graph go:  its listeners and settings. */
    purge(node: HTMLElement): void
  }
  export default Plotly
  export type { PlotlyGraph }
}
