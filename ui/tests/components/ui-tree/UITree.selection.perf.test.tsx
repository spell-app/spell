import { expect, it } from "vite-plus/test"
import { commands } from "vite-plus/test/browser"

import { localDate } from "spell/util/time"
import { ElementFixture } from "spell/test-helpers/ElementFixture"
import { SolidDiagnostics } from "spell/test-helpers/SolidDiagnostics"
import type { TreeItemData } from "spell/ui/components/ui-tree"

import "spell/ui/components/ui-tree"

/** Rows in the column. */
const ROWS = 1_000

/** The row picked first:  the rows up to it are drawn. */
const PICKED = 280

/** Timed picks, after one warm-up. */
const RUNS = 9

/**
 * Picking a row in a column of 1,000 rows runs again only what the pick changed (epic `solid-2-final` P30):
 * "is this row picked" is one check per change (`createProjection()`), not one per row.
 * - Counted:  Solid's re-runs for one pick, which a busy machine doesn't change;  the rows' own must be the two it changed.
 * - Timed:  from the click until Solid has settled, the median of `RUNS` picks.
 * - SIDE EFFECT:  writes `results/tree-selection-perf.json` (browser-mode `console.log` doesn't reach the terminal).
 */
it("a pick in a column of 1,000 rows runs again only the rows it changed", { timeout: 60_000 }, async () => {
  const host = await tree()
  const rowFor = (index: number) =>
    host.shadowRoot!.querySelector<HTMLElement>(`.column-row[data-id="row-${index}"]`)!
  const drawn = host.shadowRoot!.querySelectorAll(".column-row").length
  rowFor(PICKED - 1).click()
  await ElementFixture.settle(host)

  const record = await SolidDiagnostics.capture(() => rowFor(PICKED - 2).click())
  const reruns = record.attribution?.reruns.length ?? 0
  // a row's own bindings (its class, tab stop, ARIA) are one computation on its `<li>`
  const rowReruns = record.attribution?.reruns.filter((rerun) => rerun.nodeName.startsWith("li.")).length ?? 0

  const times: number[] = []
  for (let run = 0; run < RUNS; run++) {
    const start = performance.now()
    rowFor(PICKED - 3 - (run % 2)).click()
    await ElementFixture.settle(host)
    times.push(performance.now() - start)
  }
  const median = [...times].sort((a, b) => a - b)[Math.floor(RUNS / 2)]!
  await commands.writeFile(
    "results/tree-selection-perf.json",
    `${JSON.stringify({ rows: ROWS, drawn, reruns, rowReruns, median, runs: RUNS, date: localDate() }, null, 2)}\n`
  )
  host.parentElement!.remove()
  // the two rows that changed;  every drawn row ran again before (164 re-runs in all for 72 rows drawn, now 95:
  // the rest is the tree's own reads of the pick, and the window keeping each drawn row's place)
  expect(rowReruns).toBe(2)
})

/** A columns tree of `ROWS` rows in one column, in the page and settled. */
async function tree(): Promise<HTMLElement & { items?: TreeItemData[] }> {
  const items: TreeItemData[] = Array.from({ length: ROWS }, (_, index) => ({
    id: `row-${index}`,
    label: `Row ${index}`,
    which: index % 3 ? "file" : "folder"
  }))
  const container = document.createElement("div")
  document.body.append(container)
  container.innerHTML = `<ui-tree appearance="columns" label="Big" style="height: 400px; width: 600px"></ui-tree>`
  const host = container.firstElementChild as HTMLElement & { items?: TreeItemData[] }
  host.items = items
  // picked near the end of what's kept drawn, so every row up to it is drawn:  a long column's worst case
  host.setAttribute("path", JSON.stringify([`row-${PICKED}`]))
  await ElementFixture.settle(container)
  return host
}
