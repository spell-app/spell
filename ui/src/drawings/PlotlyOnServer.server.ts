import type { ChartDrawRequest, ChartEngine, DrawnChart } from "spell/ui/components/ui-chart/UIChart.types"
import type { DrawingPage } from "./DrawingPage.server"

/****************
 * ### `PlotlyOnServer`
 * Plotly's SERVER HALF (epic `ui-chart` P5):  a `<ui-chart engine="plotly" render="server">` drawn ahead in the ONE
 * headless page the page server draws in (`DrawingPage`, Mermaid's too), as `ChartsOnServer`'s engine `plotly`.
 * - Plotly can't draw without a real page:  the page draws it with the page's own engine (`PlotlyEngine`, in the site
 *   bundle's `drawings.js`), the stand-in colours left in;  its SVG is parsed into the request's document here.
 * - Never a second browser:  the first drawing waits for the page to start (a few seconds), and the page asking
 *   draws the chart itself meanwhile.
 * - Node only.
 ****************/
export class PlotlyOnServer implements ChartEngine {
  /** The headless page it draws in. */
  private readonly page: DrawingPage

  constructor(page: DrawingPage) {
    this.page = page
  }

  /** The chart drawn in the headless page;  throws what the engine threw there (a figure it can't draw). */
  async draw({ spec, rows, width, height, colors, document }: ChartDrawRequest): Promise<DrawnChart> {
    const { svg } = await this.page.run("plotly", {
      spec,
      rows,
      width,
      ...(height !== undefined && { height }),
      colors
    })
    const box = document.createElement("div")
    box.innerHTML = svg
    const drawing = box.firstElementChild
    if (!drawing) throw new Error("PlotlyOnServer.draw():  the headless page drew nothing")
    return { drawing }
  }
}
