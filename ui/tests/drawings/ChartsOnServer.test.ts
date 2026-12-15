import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"

import { SRV } from "spell/server"
import { ChartsOnServer } from "spell/ui/drawings/ChartsOnServer.server"
import { DrawingPage, type DrawingCall } from "spell/ui/drawings/DrawingPage.server"

/** A page as the page server serves it, at `/reports/sales.html`. */
const PAGE = `<!doctype html><html><head></head><body>
  <ui-chart render="server" label="Inline">
    <script type="application/json">{ "marks": [{ "type": "barY", "x": "month", "y": "sales" }], "data": [{ "month": "Jan", "sales": 3 }, { "month": "Feb", "sales": 5 }] }</script>
  </ui-chart>
  <ui-chart render="server" source="sales.csv" width="480" height="240">
    <script type="application/json">{ "marks": [{ "type": "lineY", "x": "date", "y": "sales" }] }</script>
  </ui-chart>
  <ui-chart source="sales.csv"><script type="application/json">{ "marks": [] }</script></ui-chart>
  <ui-chart render="page" source="sales.csv"><script type="application/json">{ "marks": [] }</script></ui-chart>
  <ui-chart render="server"></ui-chart>
  <ui-chart render="server" source="ftp://example.com/x.csv"><script type="application/json">{}</script></ui-chart>
  <ui-chart render="server"><script type="application/json" source="spec.json"></script></ui-chart>
</body></html>`

/** A Plotly figure as Python writes it. */
const FIGURE = { data: [{ type: "bar", name: "east", x: ["Jan", "Feb"], y: [3, 7] }], layout: {} }

/** The chart pages' d3 example, a bar chart:  served at `/charts/bars.js` in this test. */
const BARS_MODULE = readFileSync(new URL("../../docs/examples/d3-bars.js", import.meta.url), "utf8")

/** What the headless page draws, in this test. */
const DRAWN =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><path data-row="0" data-mark="0"></path></svg>'

/** The headless page, with no browser:  it says what it was asked, and draws `DRAWN`. */
class FakePage extends DrawingPage {
  calls: unknown[][] = []
  isStopped = false

  override async run(name: DrawingCall, ...args: unknown[]): Promise<never> {
    this.calls.push([name, ...args])
    return { svg: DRAWN } as never
  }

  override async stop() {
    this.isStopped = true
  }
}

describe("ChartsOnServer", () => {
  let server: Server
  let url: string
  let csv = "date,sales\n2025-01-01,3\n2025-02-01,5\n"
  let reads = 0
  let folder: string

  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "charts-"))
    server = createServer((request, reply) => {
      if (request.url === "/charts/bars.js")
        return void reply.writeHead(200, { "content-type": "text/javascript" }).end(BARS_MODULE)
      if (request.url !== "/reports/sales.csv") return void reply.writeHead(404).end()
      reads += 1
      reply.writeHead(200, { "content-type": "text/csv" }).end(csv)
    })
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })
  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve))
    rmSync(folder, { recursive: true, force: true })
  })

  it("finds only the charts marked for the server, with a description, as the element reads them", () => {
    const drawer = new ChartsOnServer({ serverUrl: () => url })
    const items = drawer.find(PAGE, "/reports/sales.html")
    expect(items.map((item) => item.settings)).toEqual([
      { engine: "plot", width: 640 },
      { engine: "plot", width: 480, height: 240, source: "/reports/sales.csv" }
    ])
    expect(items[0]?.text).toContain('"type": "barY"')
    // not found:  unmarked, `render="page"`, no description, an address it can't read, a description in a file
    expect(items).toHaveLength(2)
    // an address the server can't read, or an engine with no server half yet, is the page's
    expect(
      drawer.takes({ kind: "chart", settings: { engine: "plot", width: 640, source: "/x.csv" }, text: "{}" })
    ).toBe(true)
    // Plotly's draws in the headless page:  a server with none leaves it to the page
    expect(drawer.takes({ kind: "chart", settings: { engine: "plotly", width: 640 }, text: "{}" })).toBe(false)
    // a d3 chart with no module, or one from elsewhere, is the page's
    expect(drawer.takes({ kind: "chart", settings: { engine: "d3", width: 640 }, text: "{}" })).toBe(false)
    expect(
      drawer.takes({
        kind: "chart",
        settings: { engine: "d3", width: 640, draw: "https://cdn.example/x.js" },
        text: ""
      })
    ).toBe(false)
  })

  it("draws a Plotly chart in the ONE headless page, handed its figure's own rows and the stand-ins", async () => {
    const page = new FakePage({ serverUrl: () => url })
    const drawer = new ChartsOnServer({ serverUrl: () => url, page })
    const plotly = `<ui-chart engine="plotly" render="server" label="Sales"><script type="application/json">${JSON.stringify(FIGURE)}</script></ui-chart>`
    const [item] = drawer.find(plotly, "/reports/sales.html")
    expect(item?.settings).toEqual({ engine: "plotly", width: 640 })
    expect(drawer.takes(item!)).toBe(true)
    const drawing = await drawer.draw(item!)
    // parsed into the drawer's document, as Plot's drawing is made there:  its case kept
    expect(drawing?.markup).toMatch(/^<svg [^>]*viewBox="0 0 640 400"/)
    expect(drawing?.markup).toContain('data-row="0" data-mark="0"')
    expect(page.calls).toEqual([
      [
        "plotly",
        {
          spec: FIGURE,
          rows: [
            { series: "east", x: "Jan", y: 3 },
            { series: "east", x: "Feb", y: 7 }
          ],
          width: 640,
          colors: expect.objectContaining({ series: expect.arrayContaining(["#fe0001"]) })
        }
      ]
    ])
    // the page server stopping closes the one page
    await drawer.stop()
    expect(page.isStopped).toBe(true)
  })

  it("draws a chart with Plot, its marks carrying their rows, in the stand-in colours", async () => {
    const drawer = new ChartsOnServer({ serverUrl: () => url })
    const [inline] = drawer.find(PAGE, "/reports/sales.html")
    const drawing = await drawer.draw(inline!)
    expect(drawing?.markup).toMatch(/^<svg/)
    expect(drawing?.markup.match(/data-row="/g)).toHaveLength(2)
    expect(drawing?.markup).toMatch(/#fe00[0-9a-f]{2}/i)
    expect(drawing?.data).toBeUndefined()
    // a description that isn't JSON throws:  the page server logs it, and the page draws it, saying what's wrong
    await expect(drawer.draw({ ...inline!, text: "{ nope" })).rejects.toThrow(SyntaxError)
  })

  it("reads a file's rows through the server, keeps the drawing under them, and draws again for new rows", async () => {
    const drawer = new ChartsOnServer({ serverUrl: () => url, rowsSeconds: 0.05 })
    const drawings = new SRV.Drawings({ folder, waitMs: 2_000 }).add(drawer)
    const item = drawer.find(PAGE, "/reports/sales.html")[1]!
    // not read yet:  nothing kept fits
    expect(drawer.dataKey(item)).toBeUndefined()
    const first = await drawings.draw(item)
    expect(first?.data).toEqual({ rowsText: csv })
    expect(first?.markup.match(/data-row="/g)?.length).toBeGreaterThan(0)
    expect(drawings.cached(item)).toEqual(first)
    // new rows:  once the old ones are read again, the old drawing no longer fits
    csv = "date,sales\n2025-01-01,3\n2025-02-01,5\n2025-03-01,8\n"
    await new Promise((resolve) => setTimeout(resolve, 80))
    drawer.dataKey(item)
    await new Promise((resolve) => setTimeout(resolve, 80))
    expect(drawings.cached(item)).toBeUndefined()
    expect((await drawings.draw(item))?.data).toEqual({ rowsText: csv })
    expect(reads).toBeGreaterThanOrEqual(2)
  })

  it("draws a d3 chart with its own module, read through the server, in the server's process", async () => {
    const drawer = new ChartsOnServer({ serverUrl: () => url })
    const page = `<ui-chart engine="d3" draw="../charts/bars.js" render="server" source="sales.csv" label="Sales"></ui-chart>
      <ui-chart engine="d3" draw="https://cdn.example/bars.js" render="server" source="sales.csv"></ui-chart>
      <ui-chart engine="d3" render="server" source="sales.csv"></ui-chart>`
    const items = drawer.find(page, "/reports/sales.html")
    // no description needed;  its module's address as the page reads it
    expect(items.map((item) => item.settings)).toEqual([
      { engine: "d3", width: 640, source: "/reports/sales.csv", draw: "/charts/bars.js" },
      { engine: "d3", width: 640, source: "/reports/sales.csv", draw: "https://cdn.example/bars.js" }
    ])
    // only a module this server serves is run
    expect(items.map((item) => drawer.takes(item))).toEqual([true, false])
    const item = { ...items[0]!, text: JSON.stringify({ x: "date", y: "sales" }) }
    const drawing = await drawer.draw(item)
    expect(drawing?.markup).toMatch(/^<svg [^>]*viewBox="0 0 640 400"/)
    expect(drawing?.markup.match(/<rect [^>]*data-row="/g)).toHaveLength(3)
    // its colours the stand-ins, untouched
    expect(drawing?.markup).toContain('fill="#fe0001"')
    expect(drawing?.data).toEqual({ rowsText: csv })
    // kept under its rows' hash and its module's:  a changed module draws again
    expect(drawer.dataKey(item)).toMatch(/^\w+:\w+$/)
  })

  it("says why a d3 module can't draw on the server:  the page then draws it, saying the same", async () => {
    const drawer = new ChartsOnServer({ serverUrl: () => url })
    const item = {
      kind: "chart",
      settings: { engine: "d3", width: 640, draw: "/charts/missing.js" },
      text: JSON.stringify({ data: [{ x: 1 }] })
    }
    await expect(drawer.draw(item)).rejects.toThrow("The d3 module /charts/missing.js didn't load")
  })

  it("draws nothing for a chart with no rows:  the page says so itself", async () => {
    const drawer = new ChartsOnServer({ serverUrl: () => url })
    const item = { kind: "chart", settings: { engine: "plot", width: 640 }, text: '{ "marks": [{ "type": "barY" }] }' }
    expect(await drawer.draw(item)).toBeUndefined()
  })
})
