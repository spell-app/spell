import { beforeEach, describe, expect, it } from "vite-plus/test"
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
  return [...(searchRow(host)?.children ?? [])].map((cell) => cell.querySelector<HTMLInputElement>("input[part~=search]"))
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

  it("spans columns with `span`, and says so (`aria-colspan`)", async () => {
    const host = await table(
      "",
      `<ui-row><ui-cell>a</ui-cell><ui-cell>b</ui-cell><ui-cell>c</ui-cell></ui-row>` +
        `<ui-row footer><ui-cell span="2">Total</ui-cell><ui-cell>3</ui-cell></ui-row>`
    )
    const [a, , c] = host.querySelectorAll("ui-row:first-child > ui-cell")
    const total = host.querySelector<DOMElement>("ui-cell[span]")!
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
        `<ui-cell sort="name" search="name" span="2">Name</ui-cell><ui-cell>Notes</ui-cell>` +
        `<ui-cell search="tag">Tag</ui-cell></ui-row>` +
        `<ui-row><ui-cell>2</ui-cell><ui-cell span="2">Jill</ui-cell><ui-cell>a</ui-cell><ui-cell>x</ui-cell></ui-row>`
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
    `<ui-row><ui-cell span="2">covers two</ui-cell><ui-cell>3</ui-cell><ui-cell>4</ui-cell></ui-row>`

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
    const link = second!.querySelector("ui-link")!.shadowRoot!.querySelector("[part~=text]")!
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
})
