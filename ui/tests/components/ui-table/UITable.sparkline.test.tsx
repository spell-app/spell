import { describe, expect, it } from "vite-plus/test"

import type { TableColumn, TableRow } from "spell/ui/components/components.types"
import type { DOMElement } from "spell/element"
import { ElementFixture } from "spell/test-helpers/ElementFixture"

import "spell/ui/components/ui-table"
import "spell/ui/components/ui-sparkline"

/** `<ui-table>` DOM element, with its data properties. */
type TableDOMElement = DOMElement & { rows?: TableRow[]; columnDefs?: TableColumn[] }

/** Three pages, each with its weekly visits. */
const ROWS: TableRow[] = [
  { page: "Home", visits: [40, 52, 61] },
  { page: "About", visits: [3, 5, 4] },
  { page: "Shop", visits: [20, 18, 25] }
]

/** The table's sparklines, once drawn. */
async function sparklines(columnDefs: TableColumn[], rows = ROWS): Promise<DOMElement[]> {
  const host = await ElementFixture.render<TableDOMElement>(`<ui-table celled></ui-table>`)
  host.columnDefs = columnDefs
  host.rows = rows
  await ElementFixture.settle()
  const drawn = [...host.querySelectorAll<DOMElement>("ui-sparkline")]
  await Promise.all(drawn.map((each) => each.ready))
  await ElementFixture.settle()
  return drawn
}

/** `<ui-table>`:  a column of lists, drawn as sparklines (epic `ui-chart` P3, Q13). */
describe("<ui-table> sparkline columns", () => {
  it("draws one per row, every row in one shared range so the rows compare", async () => {
    const drawn = await sparklines([{ key: "page" }, { key: "visits", header: "Weekly visits", sparkline: true }])
    expect(drawn).toHaveLength(3)
    expect(drawn.map((each) => each.getAttribute("range"))).toEqual(["3 61", "3 61", "3 61"])
    const label = drawn[1]!.shadowRoot!.querySelector("[role=figure]")!.getAttribute("aria-label")
    expect(label).toBe("Weekly visits:  3 values, first 3, last 4.  Highest 5, lowest 3.")
  })

  it("draws bars from zero, or each row in its own range when the column says so", async () => {
    const bars = await sparklines([{ key: "visits", sparkline: { kind: "bars", marks: "none" } }])
    expect(bars[0]!.getAttribute("range")).toBe("0 61")
    expect(bars[0]!.getAttribute("kind")).toBe("bars")
    const own = await sparklines([{ key: "visits", sparkline: { range: "own" } }])
    expect(own[0]!.getAttribute("range")).toBe("own")
  })

  it("reads one number from each thing a cell holds, with the column's key", async () => {
    const rows = [{ page: "Home", weeks: [{ visits: 1 }, { visits: 9 }] }]
    const drawn = await sparklines([{ key: "weeks", sparkline: { key: "visits" } }], rows)
    expect(drawn[0]!.getAttribute("range")).toBe("1 9")
    expect((drawn[0] as DOMElement & { text: string }).text).toBe("▁█ 1, 9")
  })
})
