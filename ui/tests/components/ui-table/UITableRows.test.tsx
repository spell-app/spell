import { beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { page, userEvent } from "vite-plus/test/browser"

import type { DOMElement } from "spell/element"
import { expectAccessible } from "spell/test-helpers/A11y"
import { ElementFixture } from "spell/test-helpers/ElementFixture"

import "spell/ui/components/ui-table"
// what a fixed table's cells hold:  a stack of a link and a button
import "spell/ui/components/ui-button"
import "spell/ui/components/ui-stack"
import "spell/ui/components/ui-text"

/** `<ui-table>` DOM element, with the properties these tests set. */
type TableDOMElement = DOMElement & {
  sortColumn?: number
  sortDirection?: string
  sort?: { by: string; descending?: boolean }
  search?: { texts: Record<string, string>; onPage?: string[] }
}

/** A header row whose cells ask for sorts by name, `completion` and `name`, and one that doesn't sort;  two rows. */
const SORTED_ROWS =
  `<ui-row header><ui-cell sort="completion">Completed</ui-cell><ui-cell sort="name">Name</ui-cell>` +
  `<ui-cell>Notes</ui-cell></ui-row>` +
  `<ui-row><ui-cell>2</ui-cell><ui-cell>Jill</ui-cell><ui-cell>a</ui-cell></ui-row>` +
  `<ui-row><ui-cell>1</ui-cell><ui-cell>Jamie</ui-cell><ui-cell>b</ui-cell></ui-row>`

/** `SORTED_ROWS`, its first two headers each with a box (`search`). */
const SEARCHED_ROWS =
  `<ui-row header><ui-cell sort="completion" search="completion">Completed</ui-cell>` +
  `<ui-cell sort="name" search="name">Name</ui-cell><ui-cell>Notes</ui-cell></ui-row>` +
  `<ui-row><ui-cell>2</ui-cell><ui-cell>Jill</ui-cell><ui-cell>a</ui-cell></ui-row>` +
  `<ui-row><ui-cell>1</ui-cell><ui-cell>Jamie</ui-cell><ui-cell>b</ui-cell></ui-row>`

/** A header row and three body rows:  names, numbers that sort differently as text, notes. */
const ROWS =
  `<ui-row header><ui-cell header>Name</ui-cell><ui-cell header>Count</ui-cell>` +
  `<ui-cell header data-sortable="false">Notes</ui-cell></ui-row>` +
  `<ui-row><ui-cell header>Jamie</ui-cell><ui-cell>10</ui-cell><ui-cell>b</ui-cell></ui-row>` +
  `<ui-row><ui-cell header>Jill</ui-cell><ui-cell>9</ui-cell><ui-cell>c</ui-cell></ui-row>` +
  `<ui-row><ui-cell header>John</ui-cell><ui-cell>100</ui-cell><ui-cell>a</ui-cell></ui-row>`

/** Render a rows-mode `<ui-table>`, wide enough not to stack. */
async function table(attributes = "", inner = ROWS) {
  const wrapper = await ElementFixture.render<HTMLElement>(
    `<div style="width: 1000px"><ui-table ${attributes}>${inner}</ui-table></div>`
  )
  await ElementFixture.settle()
  await ElementFixture.tick()
  return wrapper.querySelector<TableDOMElement>("ui-table")!
}

/** The table's search row, if it draws one. */
function searchRow(host: Element): HTMLElement | null {
  return host.shadowRoot!.querySelector<HTMLElement>("[part~=search-row]")
}

/** Each search row cell's box, in order;  `null` for an empty cell. */
function boxes(host: Element): (HTMLInputElement | null)[] {
  return [...(searchRow(host)?.children ?? [])].map((cell) =>
    cell.querySelector<HTMLInputElement>("input[part~=search]")
  )
}

/** The first column's text, top to bottom, body rows only. */
function names(host: Element): string[] {
  return [...host.querySelectorAll("ui-row:not([header]) > ui-cell:first-child")].map((cell) => cell.textContent!)
}

beforeEach(async () => {
  await page.viewport(1200, 900)
})

describe("<ui-table> rows and cells", () => {
  it("is a table of rows and cells to assistive tech:  table, row, columnheader, rowheader, cell", async () => {
    const host = await table(`caption="Scores"`)
    expect(host.matches(":state(rows)")).toBe(true)
    const internals = (element: Element) => (element as DOMElement).internals
    expect(internals(host).role).toBe("table")
    expect(internals(host).ariaLabel).toBe("Scores")
    const [header, body] = host.querySelectorAll("ui-row")
    expect(internals(header!).role).toBe("row")
    expect(internals(header!.firstElementChild!).role).toBe("columnheader")
    expect(internals(body!.firstElementChild!).role).toBe("rowheader")
    expect(internals(body!.lastElementChild!).role).toBe("cell")
    await expectAccessible(host)
  })

  it("lines its columns up:  every row a subgrid of the table's columns", async () => {
    const host = await table("celled")
    const lefts = (column: number) =>
      [...host.querySelectorAll(`ui-row > ui-cell:nth-child(${column})`)].map((cell) =>
        Math.round(cell.getBoundingClientRect().left)
      )
    expect(new Set(lefts(2)).size).toBe(1)
    expect(new Set(lefts(3)).size).toBe(1)
    expect(host.classList.contains("celled")).toBe(true)
  })

  it("covers columns with `columns`, and says so (`aria-colspan`)", async () => {
    const host = await table(
      "",
      `<ui-row><ui-cell>a</ui-cell><ui-cell>b</ui-cell><ui-cell>c</ui-cell></ui-row>` +
        `<ui-row footer><ui-cell columns="2">Total</ui-cell><ui-cell>3</ui-cell></ui-row>`
    )
    const [a, , c] = host.querySelectorAll("ui-row:first-child > ui-cell")
    const total = host.querySelector<DOMElement>("ui-cell[columns]")!
    const box = total.getBoundingClientRect()
    expect(Math.round(box.left)).toBe(Math.round(a!.getBoundingClientRect().left))
    expect(Math.round(box.right)).toBe(Math.round(c!.getBoundingClientRect().left))
    expect(total.internals.ariaColSpan).toBe("2")
  })

  it("sorts by a header cell, and `client-sort` moves the row elements;  the header row stays first", async () => {
    const host = await table("sortable client-sort")
    const count = host.querySelector<HTMLElement>("ui-row[header] > ui-cell:nth-child(2)")!
    expect(count.getAttribute("tabindex")).toBe("0")
    await userEvent.click(count)
    await ElementFixture.settle()
    expect(host.sortColumn).toBe(1)
    expect(count.getAttribute("aria-sort")).toBe("ascending")
    expect(names(host)).toEqual(["Jill", "Jamie", "John"])
    await userEvent.click(count)
    await ElementFixture.settle()
    expect(names(host)).toEqual(["John", "Jamie", "Jill"])
    expect(host.firstElementChild!.hasAttribute("header")).toBe(true)
  })

  it("with a `search`:  a search row under the headings, a cell per heading, each with a `search` holding a box", async () => {
    const host = await table("sortable", SEARCHED_ROWS)
    // no `search` on the table:  no search row
    expect(searchRow(host)).toBeNull()
    expect(host.matches(":state(search-row)")).toBe(false)
    host.search = { texts: { name: "ji" } }
    await ElementFixture.settle()
    const row = searchRow(host)!
    expect(row.getAttribute("role")).toBe("row")
    expect(host.matches(":state(search-row)")).toBe(true)
    const [completed, name, notes] = boxes(host)
    expect(completed!.value).toBe("")
    expect(name!.value).toBe("ji")
    expect(name!.getAttribute("aria-label")).toBe("Search")
    // a heading with no `search`:  an empty cell in its column;  the headings hold no box
    expect(notes).toBeNull()
    expect(row.children).toHaveLength(3)
    for (const cell of host.querySelectorAll("ui-cell")) expect(cell.shadowRoot?.querySelector("input")).toBeFalsy()
    // under the headings, above the body rows:  in the grid and in the order it's read and tabbed through
    const header = host.querySelector("ui-row[header]")!
    const first = host.querySelector("ui-row:not([header])")!
    expect(row.getBoundingClientRect().top).toBeGreaterThanOrEqual(header.getBoundingClientRect().bottom - 1)
    expect(first.getBoundingClientRect().top).toBeGreaterThanOrEqual(row.getBoundingClientRect().bottom - 1)
    expect(header.assignedSlot!.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(first.assignedSlot!.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy()
    await expectAccessible(host)
    // no `search` again:  the row goes, and the headings go back to the rows' slot
    host.search = undefined
    await ElementFixture.settle()
    expect(searchRow(host)).toBeNull()
    expect(header.hasAttribute("slot")).toBe(false)
  })

  it("with a `search`:  every box on one line, whatever the headings' heights, each name right over its box", async () => {
    const host = await table(
      "sortable",
      `<ui-row header><ui-cell sort="completion" search="completion">Completed, a long heading that wraps</ui-cell>` +
        `<ui-cell sort="name" search="name" columns="2">Name</ui-cell><ui-cell>Notes</ui-cell>` +
        `<ui-cell search="tag">Tag</ui-cell></ui-row>` +
        `<ui-row><ui-cell>2</ui-cell><ui-cell columns="2">Jill</ui-cell><ui-cell>a</ui-cell><ui-cell>x</ui-cell></ui-row>`
    )
    host.style.inlineSize = "420px"
    host.search = { texts: {} }
    host.sortColumn = 1
    await ElementFixture.settle()
    const shown = boxes(host).filter((box): box is HTMLInputElement => box !== null)
    expect(shown).toHaveLength(3)
    const tops = shown.map((box) => Math.round(box.getBoundingClientRect().top))
    expect(new Set(tops).size).toBe(1)
    // each box inside its heading's column:  the spanning one across both of its columns
    const headings = [...host.querySelectorAll<HTMLElement>("ui-row[header] > ui-cell")]
    const cells = [...searchRow(host)!.children]
    expect(cells).toHaveLength(headings.length)
    for (const [at, heading] of headings.entries()) {
      const column = heading.getBoundingClientRect()
      const cell = cells[at]!.getBoundingClientRect()
      expect(Math.abs(cell.left - column.left)).toBeLessThan(1)
      expect(Math.abs(cell.width - column.width)).toBeLessThan(1)
    }
    // each name at the bottom of its heading, its sort arrow with it:  the short one ends where the wrapped one does
    const [wrapped, sorted] = headings
    const textBottom = (heading: Element) => {
      const range = document.createRange()
      range.selectNodeContents(heading)
      return range.getBoundingClientRect().bottom
    }
    expect(wrapped!.getBoundingClientRect().height).toBe(sorted!.getBoundingClientRect().height)
    expect(Math.abs(textBottom(sorted!) - textBottom(wrapped!))).toBeLessThan(2)
    expect(sorted!.getAttribute("aria-sort")).toBe("ascending")
    const arrow = getComputedStyle(sorted!, "::after")
    expect(arrow.display).toBe("inline-block")
  })

  it("with a `search`:  each box Spell UI's field, small, filling its column;  `onPage` marks a box, quietly", async () => {
    const host = await table("sortable fixed", SEARCHED_ROWS)
    host.style.inlineSize = "360px"
    host.search = { texts: { name: "ji", completion: "2" }, onPage: ["name"] }
    await ElementFixture.settle()
    const [completed, name] = boxes(host)
    const look = getComputedStyle(name!)
    expect(look.display).toBe("block")
    expect(look.appearance).toBe("none")
    // inside its column, never wider:  a `fixed` table cuts nothing
    const heading = host.querySelectorAll("ui-row[header] > ui-cell")[1]!
    expect(name!.getBoundingClientRect().width).toBeLessThanOrEqual(heading.getBoundingClientRect().width)
    expect(name!.getBoundingClientRect().width).toBeGreaterThan(0)
    // matched on the page:  a dashed frame, and its title says so;  one matched by the server, neither
    expect(name!.part.contains("on-page")).toBe(true)
    expect(look.borderTopStyle).toBe("dashed")
    expect(name!.title).toBe("Matched on this page, among the rows read")
    expect(completed!.part.contains("on-page")).toBe(false)
    expect(getComputedStyle(completed!).borderTopStyle).toBe("solid")
    expect(completed!.title).toBe("")
    // typed in, the marked box still asks for the next search
    const asked: unknown[] = []
    host.addEventListener("ui-searching", (event) => asked.push((event as CustomEvent).detail.key))
    await userEvent.type(name!, "l")
    expect(asked).toEqual(["name"])
  })

  it("with a `search`:  typing in a box asks for the next search in `ui-searching`, and never sorts", async () => {
    const host = await table("sortable", SEARCHED_ROWS)
    host.search = { texts: { completion: "2" } }
    await ElementFixture.settle()
    const asked: unknown[] = []
    host.addEventListener("ui-searching", (event) => asked.push((event as CustomEvent).detail))
    const box = boxes(host)[1]!
    await userEvent.click(box)
    await userEvent.keyboard("J")
    await ElementFixture.settle()
    expect(asked).toEqual([
      expect.objectContaining({ key: "name", text: "J", search: { texts: { completion: "2", name: "J" } } })
    ])
    // not cancelled:  the table holds it;  the click and the key were the box's, not a sort
    expect(host.search).toEqual({ texts: { completion: "2", name: "J" } })
    expect(host.sortColumn).toBeUndefined()
    // the box kept its focus as the table took the new search
    expect(host.shadowRoot!.activeElement).toBe(box)
  })

  it("with a `search`:  `ui-searching` cancelled keeps the table's search", async () => {
    const host = await table("sortable", SEARCHED_ROWS)
    host.search = { texts: {} }
    await ElementFixture.settle()
    host.addEventListener("ui-searching", (event) => event.preventDefault())
    const box = boxes(host)[0]!
    await userEvent.click(box)
    await userEvent.keyboard("1")
    await ElementFixture.settle()
    expect(host.search).toEqual({ texts: {} })
  })

  it("with a `search` and no body rows:  the head keeps its search row", async () => {
    const host = await table("sortable", SEARCHED_ROWS.slice(0, SEARCHED_ROWS.indexOf("</ui-row>") + 9))
    host.search = { texts: { name: "zz" } }
    await ElementFixture.settle()
    expect(boxes(host)[1]!.value).toBe("zz")
  })

  it("with a `sort`:  `sort-column` and `sort-direction` follow it, by the header whose `sort` is its `by`", async () => {
    const host = await table("sortable", SORTED_ROWS)
    host.sort = { by: "completion", descending: true }
    await ElementFixture.settle()
    const [completed, name, notes] = host.querySelectorAll<HTMLElement>("ui-row[header] > ui-cell")
    expect(host.sortColumn).toBe(0)
    expect(host.sortDirection).toBe("descending")
    expect(completed!.getAttribute("aria-sort")).toBe("descending")
    host.sort = { by: "name" }
    await ElementFixture.settle()
    expect(host.sortColumn).toBe(1)
    expect(host.sortDirection).toBe("ascending")
    expect(name!.getAttribute("aria-sort")).toBe("ascending")
    expect(completed!.hasAttribute("aria-sort")).toBe(false)
    // a header with no `sort` doesn't sort
    expect(notes!.hasAttribute("tabindex")).toBe(false)
  })

  it("with a `sort`:  a header click asks for its sort in `ui-sorting`;  the sorted one flips, another starts ascending", async () => {
    const host = await table("sortable", SORTED_ROWS)
    host.sort = { by: "completion", descending: true }
    await ElementFixture.settle()
    const asked: unknown[] = []
    host.addEventListener("ui-sorting", (event) => asked.push((event as CustomEvent).detail.sort))
    const [completed, name, notes] = host.querySelectorAll<HTMLElement>("ui-row[header] > ui-cell")
    await userEvent.click(completed!)
    await ElementFixture.settle()
    expect(asked.at(-1)).toEqual({ by: "completion" })
    expect(host.sort).toEqual({ by: "completion" })
    expect(host.sortDirection).toBe("ascending")
    await userEvent.click(name!)
    await ElementFixture.settle()
    expect(asked.at(-1)).toEqual({ by: "name" })
    expect(host.sortColumn).toBe(1)
    await userEvent.click(notes!)
    await ElementFixture.settle()
    expect(asked).toHaveLength(2)
  })

  it("with a `sort`:  a page that cancels `ui-sorting` keeps its own sort, and the table follows what it sets", async () => {
    const host = await table("sortable", SORTED_ROWS)
    host.sort = { by: "name" }
    await ElementFixture.settle()
    host.addEventListener("ui-sorting", (event) => {
      event.preventDefault()
      host.sort = { by: "completion", descending: true }
    })
    await userEvent.click(host.querySelector<HTMLElement>("ui-row[header] > ui-cell:nth-child(1)")!)
    await ElementFixture.settle()
    expect(host.sort).toEqual({ by: "completion", descending: true })
    expect(host.sortColumn).toBe(0)
    expect(host.sortDirection).toBe("descending")
  })

  it('skips an opted-out header (`data-sortable="false"`)', async () => {
    const host = await table("sortable")
    const notes = host.querySelector<HTMLElement>("ui-row[header] > ui-cell:nth-child(3)")!
    expect(notes.hasAttribute("tabindex")).toBe(false)
    await userEvent.click(notes)
    await ElementFixture.settle()
    expect(host.sortColumn).toBeUndefined()
  })

  it("draws its `caption` above the rows", async () => {
    const host = await table(`caption="Scores"`)
    const caption = host.shadowRoot!.querySelector(".caption")!
    expect(caption.textContent).toBe("Scores")
    const firstRow = host.querySelector("ui-row")!
    expect(caption.getBoundingClientRect().bottom).toBeLessThanOrEqual(firstRow.getBoundingClientRect().top + 1)
  })

  it("leaves the grid's rows as they are:  a `<ui-row>` in a `<ui-grid>` is a grid row", async () => {
    const grid = await ElementFixture.render<HTMLElement>(
      `<ui-grid><ui-row columns="2"><ui-column>a</ui-column><ui-column>b</ui-column></ui-row></ui-grid>`
    )
    await ElementFixture.settle()
    const row = grid.querySelector<DOMElement>("ui-row")!
    expect(row.matches(":state(in-table)")).toBe(false)
    expect(row.internals.role).toBeFalsy()
    expect(row.shadowRoot!.querySelector(".row")).not.toBeNull()
  })
})

describe("<ui-table> items of several rows:  a row of rows", () => {
  /**
   * A head of Revision, Status and Source;  two items, each a row of rows:  r14's Revision covering both its rows, a
   * note under the rest;  r13's note under all three.
   */
  const ITEMS =
    `<ui-row header><ui-cell header data-key="Revision" sort="revision">Revision</ui-cell>` +
    `<ui-cell header data-key="Status">Status</ui-cell><ui-cell header data-key="Source">Source</ui-cell></ui-row>` +
    `<ui-row><ui-row><ui-cell rows="2">r14</ui-cell><ui-cell>Active</ui-cell><ui-cell>rack.yaml</ui-cell></ui-row>` +
    `<ui-row data-row="2"><ui-cell columns="2">Moved the second chain</ui-cell></ui-row></ui-row>` +
    `<ui-row><ui-row><ui-cell>r13</ui-cell><ui-cell>Archived</ui-cell><ui-cell>rack.yaml</ui-cell></ui-row>` +
    `<ui-row data-row="2"><ui-cell columns="3">First import</ui-cell></ui-row></ui-row>`

  /** `cell`'s box, rounded:  where it starts and ends, across and down. */
  const boxOf = (cell: Element) => {
    const { left, right, top, bottom } = cell.getBoundingClientRect()
    return { left: Math.round(left), right: Math.round(right), top: Math.round(top), bottom: Math.round(bottom) }
  }

  it("a cell covers its item's rows (`rows`), the row under it laid around it, and says so;  no cell reaches the next item", async () => {
    const host = await table("celled", ITEMS)
    const [r14, active, source] = host.querySelectorAll("ui-row:nth-child(2) > ui-row:first-child > ui-cell")
    const note = host.querySelector<DOMElement>("ui-row:nth-child(2) > ui-row[data-row] > ui-cell")!
    expect(boxOf(r14!).bottom).toBe(boxOf(note).bottom)
    expect(boxOf(note).left).toBe(boxOf(active!).left)
    expect(boxOf(note).right).toBe(boxOf(source!).right)
    expect(boxOf(note).top).toBe(boxOf(active!).bottom)
    const r13 = host.querySelector("ui-row:nth-child(3) > ui-row > ui-cell")!
    expect(boxOf(r13).top).toBeGreaterThanOrEqual(boxOf(note).bottom)
    expect((r14 as DOMElement).internals.ariaRowSpan).toBe("2")
    expect(note.internals.ariaColIndex).toBe("2")
    expect(note.internals.ariaColSpan).toBe("2")
    // `celled`:  the line before it, as before a cell after the first in a row of its own;  none before r14
    expect(getComputedStyle(note).borderInlineStartWidth).not.toBe("0px")
    expect(getComputedStyle(r14!).borderInlineStartWidth).toBe("0px")
  })

  it("a cell covering rows fills them, its content at the top in a `middle` table, unless its own `vertical-align` says", async () => {
    const host = await table(
      'vertical-align="middle" celled',
      ITEMS.replace('<ui-cell rows="2">r14</ui-cell>', '<ui-cell rows="2"><span>r14</span></ui-cell>').replace(
        "<ui-cell>r13</ui-cell>",
        '<ui-cell vertical-align="bottom">r13</ui-cell>'
      )
    )
    const r14 = host.querySelector("ui-row:nth-child(2) > ui-row:first-child > ui-cell")!
    const active = r14.nextElementSibling!
    const note = host.querySelector("ui-row:nth-child(2) > ui-row[data-row] > ui-cell")!
    // its box (its background, its lines) is both rows' height
    expect(boxOf(r14).top).toBe(boxOf(active).top)
    expect(boxOf(r14).bottom).toBe(boxOf(note).bottom)
    // its content at the top, as a covering cell's is, though the table says `middle`;  the one-row cells beside it keep it
    expect(getComputedStyle(r14).alignContent).toBe("start")
    expect(getComputedStyle(active).alignContent).toBe("center")
    // its text's line starts under its padding, not halfway down (a line's own leading aside)
    const padding = parseFloat(getComputedStyle(r14).paddingBlockStart)
    const lineTop = r14.firstElementChild!.getBoundingClientRect().top - boxOf(r14).top - padding
    expect(lineTop).toBeLessThan(5)
    expect(boxOf(r14).bottom - boxOf(r14).top).toBeGreaterThan(2 * (padding + 20))
    // a cell's own `vertical-align` moves its content, never its box:  r13's box still fills its row
    const r13 = host.querySelector("ui-row:nth-child(3) > ui-row > ui-cell")!
    expect(getComputedStyle(r13).alignContent).toBe("end")
    expect(boxOf(r13).top).toBe(boxOf(r13.nextElementSibling!).top)
    expect(boxOf(r13).bottom).toBe(boxOf(r13.nextElementSibling!).bottom)
  })

  it("an item is one body row to the table:  a `rowgroup` of rows, sorted with `client-sort` as one", async () => {
    const host = await table("sortable client-sort", ITEMS)
    const item = host.querySelector<DOMElement>("ui-row:nth-child(2)")!
    expect(item.internals.role).toBe("rowgroup")
    expect((item.firstElementChild as DOMElement).internals.role).toBe("row")
    expect(host.matches(":state(rows)")).toBe(true)
    await userEvent.click(host.querySelector("ui-row[header] > ui-cell")!)
    await ElementFixture.settle()
    const firsts = [
      ...host.querySelectorAll(":scope > ui-row:not([header]) > ui-row:first-child > ui-cell:first-child")
    ]
    expect(firsts.map((cell) => cell.textContent)).toEqual(["r13", "r14"])
    await expectAccessible(host)
  })

  it("a named cell in a later row goes under its column;  a row with a row missing above is placed as written", async () => {
    const host = await table(
      "",
      `<ui-row header><ui-cell data-key="Name">Name</ui-cell><ui-cell data-key="Owner">Owner</ui-cell></ui-row>` +
        `<ui-row><ui-row><ui-cell rows="2">Bias tee</ui-cell><ui-cell>J. Ortiz</ui-cell></ui-row>` +
        // its second row isn't drawn:  the Name cell covers only the row it has;  the third is under both columns
        `<ui-row data-row="3"><ui-cell data-column="Owner">M. Chen</ui-cell><ui-cell>left</ui-cell></ui-row></ui-row>`
    )
    const [name, owner] = host.querySelectorAll("ui-row[header] > ui-cell")
    const [deputy, left] = host.querySelectorAll("ui-row[data-row] > ui-cell")
    expect(boxOf(deputy!).left).toBe(boxOf(owner!).left)
    expect(boxOf(left!).left).toBe(boxOf(name!).left)
  })

  it("a later row too wide for the table:  cut at the last column, and the console says so", async () => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {})
    const host = await table(
      "",
      `<ui-row header><ui-cell>A</ui-cell><ui-cell>B</ui-cell></ui-row>` +
        `<ui-row><ui-row><ui-cell>a</ui-cell><ui-cell>b</ui-cell></ui-row>` +
        `<ui-row><ui-cell columns="2">across</ui-cell><ui-cell>past</ui-cell></ui-row></ui-row>`
    )
    const past = [...host.querySelectorAll("ui-cell")].find((cell) => cell.textContent === "past")!
    expect(getComputedStyle(past).display).toBe("none")
    expect(warned).toHaveBeenCalledOnce()
    warned.mockRestore()
  })
})

describe("<ui-table header-font>", () => {
  it("styles its header cells' letters, and only theirs:  a header row's and a native table's", async () => {
    const host = await table(`header-font="typewriter all-caps 11"`)
    const [head, body] = [...host.querySelectorAll("ui-row")].map((row) => getComputedStyle(row.lastElementChild!))
    expect(head!.textTransform).toBe("uppercase")
    expect(head!.fontSize).toBe("11px")
    expect(head!.fontFamily).not.toBe(body!.fontFamily)
    expect(body!.textTransform).toBe("none")
    expect(body!.fontSize).not.toBe("11px")
    const native = await ElementFixture.render<HTMLElement>(
      `<ui-table header-font="all-caps 12"><table><thead><tr><th>Name</th></tr></thead>` +
        `<tbody><tr><td>Jill</td></tr></tbody></table></ui-table>`
    )
    await ElementFixture.settle()
    expect(getComputedStyle(native.querySelector("th")!).textTransform).toBe("uppercase")
    expect(getComputedStyle(native.querySelector("th")!).fontSize).toBe("12px")
    expect(getComputedStyle(native.querySelector("td")!).textTransform).toBe("none")
  })

  it("takes its words off again", async () => {
    const host = await table(`header-font="all-caps"`)
    host.removeAttribute("header-font")
    await ElementFixture.settle()
    expect(getComputedStyle(host.querySelector("ui-row > ui-cell")!).textTransform).toBe("none")
  })
})

describe("<ui-table fixed> rows and cells", () => {
  /** A long name, a stack holding a link and a button, a 10em column, one with a `min-width`, and a spanning cell. */
  const LONG =
    `<ui-row header><ui-cell>Name</ui-cell><ui-cell>Part</ui-cell><ui-cell width="10em">Revision</ui-cell>` +
    `<ui-cell min-width="6em">Notes</ui-cell></ui-row>` +
    `<ui-row><ui-cell>${"An extraordinarily long name ".repeat(4)}</ui-cell>` +
    `<ui-cell><ui-stack direction="horizontal" spacing="xs"><ui-link link="#a">${"long-part-name-".repeat(6)}</ui-link>` +
    `<ui-button size="mini">Open</ui-button></ui-stack></ui-cell>` +
    `<ui-cell>${"r".repeat(60)}</ui-cell><ui-cell>n</ui-cell></ui-row>` +
    `<ui-row><ui-cell columns="2">covers two</ui-cell><ui-cell>3</ui-cell><ui-cell>4</ui-cell></ui-row>`

  /** Render it in a box `width` wide. */
  async function fixedTable(attributes: string, width = 480) {
    const wrapper = await ElementFixture.render<HTMLElement>(
      `<div style="width: ${width}px"><ui-table fixed ${attributes}>${LONG}</ui-table></div>`
    )
    await ElementFixture.settle()
    await ElementFixture.tick()
    return { wrapper, host: wrapper.querySelector<TableDOMElement>("ui-table")! }
  }

  it("is never wider than its box:  a column its cell's width, or an equal share of what's left", async () => {
    const { wrapper, host } = await fixedTable("single-line")
    expect(host.getBoundingClientRect().width).toBeLessThanOrEqual(wrapper.getBoundingClientRect().width + 0.5)
    const [name, part, revision] = [...host.querySelectorAll("ui-row[header] > ui-cell")].map((cell) =>
      Math.round(cell.getBoundingClientRect().width)
    )
    const em = parseFloat(getComputedStyle(host).fontSize)
    expect(revision).toBe(Math.round(10 * em))
    expect(Math.abs(name! - part!)).toBeLessThanOrEqual(1)
  })

  it("cuts what overflows a cell with …, text inside an element too;  a button keeps its size", async () => {
    const { host } = await fixedTable("single-line")
    const [first, second, third] = [...host.querySelectorAll("ui-row:nth-child(2) > ui-cell")]
    expect(getComputedStyle(first!).textOverflow).toBe("ellipsis")
    expect(first!.scrollWidth).toBeGreaterThan(first!.clientWidth)
    expect(third!.scrollWidth).toBeGreaterThan(third!.clientWidth)
    const button = second!.querySelector("ui-button")!
    expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(second!.getBoundingClientRect().right + 0.5)
    // the link's element is the row's item, a box of its own (epic spell-main T4):  it cuts its letters
    const link = second!.querySelector("ui-link")!
    expect(getComputedStyle(link).textOverflow).toBe("ellipsis")
    expect(link.scrollWidth).toBeGreaterThan(link.clientWidth)
  })

  it("keeps a column's min-width, and a spanning cell spans with it", async () => {
    const { host } = await fixedTable("single-line", 200)
    const em = parseFloat(getComputedStyle(host).fontSize)
    const notes = host.querySelector("ui-row[header] > ui-cell:last-child")!
    expect(notes.getBoundingClientRect().width).toBeGreaterThanOrEqual(6 * em - 0.5)
    const [name, part] = host.querySelectorAll("ui-row[header] > ui-cell")
    const spanning = host.querySelector("ui-row:last-child > ui-cell")!
    const both = part!.getBoundingClientRect().right - name!.getBoundingClientRect().left
    expect(Math.round(spanning.getBoundingClientRect().width)).toBe(Math.round(both))
  })

  it("not fixed:  the columns grow, as before", async () => {
    const wrapper = await ElementFixture.render<HTMLElement>(
      `<div style="width: 480px"><ui-table single-line>${LONG}</ui-table></div>`
    )
    await ElementFixture.settle()
    const host = wrapper.querySelector("ui-table")!
    expect(host.shadowRoot!.querySelector<HTMLElement>(".scroller")!.style.getPropertyValue("--_table-tracks")).toBe("")
  })

  it("not fixed, too wide for its box:  each cell's text inside its column, the table scrolling sideways", async () => {
    const wrapper = await ElementFixture.render<HTMLElement>(
      `<div style="width: 240px"><ui-table>${LONG}</ui-table></div>`
    )
    await ElementFixture.settle()
    await ElementFixture.tick()
    const host = wrapper.querySelector("ui-table")!
    // the row of long words (the 60 r's, the part's name):  every cell at least as wide as what it holds
    for (const cell of host.querySelectorAll<HTMLElement>("ui-row:nth-child(2) > ui-cell")) {
      expect(cell.scrollWidth).toBeLessThanOrEqual(cell.clientWidth + 1)
    }
    const scroller = host.shadowRoot!.querySelector<HTMLElement>(".scroller")!
    expect(scroller.scrollWidth).toBeGreaterThan(scroller.clientWidth)
    expect(scroller.classList.contains("sideways")).toBe(true)
  })
})

describe("<ui-table resizable-columns> rows and cells", () => {
  /** A header row:  a flexible name column, a 10em one, a 6em one;  two rows, one with a long name. */
  const SIZED =
    `<ui-row header><ui-cell min-width="8em">Name</ui-cell><ui-cell width="10em">Revision</ui-cell>` +
    `<ui-cell width="6em">Notes</ui-cell></ui-row>` +
    `<ui-row><ui-cell>Jill</ui-cell><ui-cell>${"long-revision-".repeat(4)}</ui-cell><ui-cell>a</ui-cell></ui-row>` +
    `<ui-row><ui-cell>Jamie</ui-cell><ui-cell>r2</ui-cell><ui-cell>b</ui-cell></ui-row>`

  /** Render it in a box 800px wide. */
  async function resizable(attributes = "resizable-columns fixed single-line", inner = SIZED) {
    const wrapper = await ElementFixture.render<HTMLElement>(
      `<div style="width: 800px"><ui-table ${attributes}>${inner}</ui-table></div>`
    )
    await ElementFixture.settle()
    await ElementFixture.tick()
    return wrapper.querySelector<TableDOMElement>("ui-table")!
  }

  /** The header cells, in order. */
  function heads(host: Element): HTMLElement[] {
    return [...host.querySelectorAll<HTMLElement>("ui-row[header] > ui-cell")]
  }

  /** Header cell `head`'s handle, if it draws one. */
  function handleOf(head: Element): HTMLElement | null {
    return head.shadowRoot!.querySelector<HTMLElement>("[part~=resize-handle]")
  }

  /** Drag `handle` across by `moved` px, then let go. */
  async function dragAcross(handle: HTMLElement, moved: number) {
    handle.setPointerCapture = () => undefined
    const fire = (type: string, clientX: number) =>
      handle.dispatchEvent(new PointerEvent(type, { clientX, button: 0, bubbles: true, composed: true }))
    fire("pointerdown", 100)
    fire("pointermove", 100 + moved / 2)
    fire("pointermove", 100 + moved)
    fire("pointerup", 100 + moved)
    await ElementFixture.tick()
  }

  /** `cell`'s width, whole px. */
  const widthOf = (cell: Element) => Math.round(cell.getBoundingClientRect().width)

  it("draws a handle on each header cell's right edge, 8px wide, a separator named for its heading", async () => {
    const host = await resizable()
    const [name, revision] = heads(host)
    const handle = handleOf(revision!)!
    expect(handle.getAttribute("role")).toBe("separator")
    expect(handle.getAttribute("aria-label")).toBe("Resize Revision")
    expect(handle.tabIndex).toBe(0)
    const box = handle.getBoundingClientRect()
    expect(box.width).toBe(8)
    expect(Math.round(box.right)).toBe(Math.round(revision!.getBoundingClientRect().right))
    expect(handleOf(name!)).not.toBeNull()
    // the body's cells draw none
    expect(handleOf(host.querySelector("ui-row:nth-child(2) > ui-cell")!)).toBeNull()
    await expectAccessible(host)
  })

  it("draws none without resizable-columns", async () => {
    const host = await resizable("fixed single-line")
    expect(heads(host).map(handleOf)).toEqual([null, null, null])
  })

  it("dragged:  the column follows the pointer, the flexible one gives up the room, and it's sent", async () => {
    const host = await resizable()
    const [name, revision, notes] = heads(host)
    const [nameBefore, revisionBefore, notesBefore] = [name!, revision!, notes!].map(widthOf)
    const sent = vi.fn()
    host.addEventListener("ui-column-resized", (event) => sent((event as CustomEvent).detail))
    await dragAcross(handleOf(revision!)!, 60)
    expect(widthOf(revision!)).toBe(revisionBefore! + 60)
    expect(widthOf(notes!)).toBe(notesBefore)
    expect(widthOf(name!)).toBe(nameBefore! - 60)
    expect(sent).toHaveBeenCalledTimes(1)
    expect(sent.mock.calls[0]![0]).toMatchObject({ column: 1, width: revisionBefore! + 60, flexible: false })
  })

  it("never narrower than its heading's words", async () => {
    const host = await resizable()
    const revision = heads(host)[1]!
    await dragAcross(handleOf(revision)!, -400)
    const least = widthOf(revision)
    expect(least).toBeGreaterThan(20)
    // its words on one line, uncut
    expect(revision.scrollWidth).toBeLessThanOrEqual(revision.clientWidth + 1)
  })

  it("the flexible column:  sent as flexible, and the table still fills its box", async () => {
    const host = await resizable()
    const name = heads(host)[0]!
    const sent = vi.fn()
    host.addEventListener("ui-column-resized", (event) => sent((event as CustomEvent).detail))
    const before = widthOf(name)
    await dragAcross(handleOf(name)!, 40)
    expect(widthOf(name)).toBe(before + 40)
    expect(sent.mock.calls[0]![0]).toMatchObject({ column: 0, width: before + 40, flexible: true })
    const tracks = host.shadowRoot!.querySelector<HTMLElement>(".scroller")!.style.getPropertyValue("--_table-tracks")
    expect(tracks).toBe(`minmax(${before + 40}px, 1fr) 10em 6em`)
  })

  it("wider than its box:  the table scrolls sideways", async () => {
    const host = await resizable()
    await dragAcross(handleOf(heads(host)[2]!)!, 900)
    const scroller = host.shadowRoot!.querySelector<HTMLElement>(".scroller")!
    expect(scroller.scrollWidth).toBeGreaterThan(scroller.clientWidth)
    // the scroller hears of it as a frame is laid out (its `ResizeObserver` on the first row)
    await expect.poll(() => scroller.classList.contains("sideways")).toBe(true)
  })

  it("Left / Right step the focused handle, Shift ten steps;  sent each time", async () => {
    const host = await resizable()
    const notes = heads(host)[2]!
    const before = widthOf(notes)
    const sent = vi.fn()
    host.addEventListener("ui-column-resized", () => sent())
    handleOf(notes)!.focus()
    await userEvent.keyboard("{ArrowRight}")
    await ElementFixture.tick()
    expect(widthOf(notes)).toBe(before + 16)
    await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}")
    await ElementFixture.tick()
    expect(widthOf(notes)).toBe(before + 16 + 160)
    await userEvent.keyboard("{ArrowLeft}")
    await ElementFixture.tick()
    expect(widthOf(notes)).toBe(before + 160)
    expect(sent).toHaveBeenCalledTimes(3)
    expect(handleOf(notes)!.getAttribute("aria-valuenow")).toBe(String(before + 160))
  })

  it("a double-click fits the column to its widest value", async () => {
    const host = await resizable()
    const revision = heads(host)[1]!
    handleOf(revision)!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, composed: true }))
    await ElementFixture.tick()
    const long = host.querySelector("ui-row:nth-child(2) > ui-cell:nth-child(2)")!
    expect(long.scrollWidth).toBeLessThanOrEqual(long.clientWidth + 1)
    expect(widthOf(revision)).toBe(widthOf(long))
  })

  it("a click or Enter on the handle never sorts its column", async () => {
    const host = await resizable("resizable-columns sortable fixed single-line")
    const sorting = vi.fn()
    host.addEventListener("ui-sorting", sorting)
    const handle = handleOf(heads(host)[1]!)!
    handle.click()
    handle.focus()
    await userEvent.keyboard("{Enter}")
    expect(sorting).not.toHaveBeenCalled()
  })

  it("Escape while dragging puts the column back", async () => {
    const host = await resizable()
    const notes = heads(host)[2]!
    const before = widthOf(notes)
    const handle = handleOf(notes)!
    handle.setPointerCapture = () => undefined
    const fire = (type: string, clientX: number) =>
      handle.dispatchEvent(new PointerEvent(type, { clientX, button: 0, bubbles: true, composed: true }))
    fire("pointerdown", 100)
    fire("pointermove", 180)
    await ElementFixture.tick()
    expect(widthOf(notes)).toBe(before + 80)
    // wherever the focus is:  a press never focuses the handle
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }))
    fire("pointerup", 180)
    await ElementFixture.tick()
    expect(widthOf(notes)).toBe(before)
  })

  it("the page's width for the head wins once it changes:  a kept width handed back", async () => {
    const host = await resizable()
    const notes = heads(host)[2]!
    await dragAcross(handleOf(notes)!, 50)
    const dragged = widthOf(notes)
    notes.setAttribute("width", "12em")
    await ElementFixture.tick()
    const em = parseFloat(getComputedStyle(host).fontSize)
    expect(widthOf(notes)).toBe(Math.round(12 * em))
    expect(widthOf(notes)).not.toBe(dragged)
  })
})
