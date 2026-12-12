import { mkdtempSync, rmSync } from "node:fs"
import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"

import { SRV } from "spell/server"
import { ChartsOnServer } from "spell/ui/drawings/ChartsOnServer.server"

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

describe("ChartsOnServer", () => {
  let server: Server
  let url: string
  let csv = "date,sales\n2025-01-01,3\n2025-02-01,5\n"
  let reads = 0
  let folder: string

  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "charts-"))
    server = createServer((request, reply) => {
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
    expect(drawer.takes({ kind: "chart", settings: { engine: "plotly", width: 640 }, text: "{}" })).toBe(false)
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

  it("draws nothing for a chart with no rows:  the page says so itself", async () => {
    const drawer = new ChartsOnServer({ serverUrl: () => url })
    const item = { kind: "chart", settings: { engine: "plot", width: 640 }, text: '{ "marks": [{ "type": "barY" }] }' }
    expect(await drawer.draw(item)).toBeUndefined()
  })
})
