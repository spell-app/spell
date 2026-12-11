import { beforeEach, describe, expect, it, onTestFinished } from "vite-plus/test"
import { page, userEvent } from "vite-plus/test/browser"

import { UI } from "spell/ui/runtime"
import type { TableColumn, TableRow, TableSortDetail } from "spell/ui/components/components.types"
import type { DOMElement } from "spell/element"
import { expectAccessible } from "spell/test-helpers/A11y"
import { ElementFixture } from "spell/test-helpers/ElementFixture"
import { Viewport } from "spell/test-helpers/Viewport"

import "spell/ui/components/ui-table"

/** Element-markup rewrites of every example, by path. */
const EXAMPLES = import.meta.glob<string>("/src/components/ui-table/examples/elements/*.html", {
  query: "?raw",
  import: "default",
  eager: true
})

/** `<ui-table>` DOM element, with its properties. */
type TableDOMElement = DOMElement & {
  rows?: TableRow[]
  columnDefs?: TableColumn[]
  sortColumn?: number
  sortDirection?: string
  sortable: boolean
  celled: boolean
}

/** A three-row body:  names, numbers that sort differently as text, and notes. */
const BODY =
  `<tbody><tr><td>Jamie</td><td>10</td><td>b</td></tr>` +
  `<tr><td>Jill</td><td>9</td><td>c</td></tr>` +
  `<tr><td>John</td><td>100</td><td>a</td></tr></tbody>`

/** Header row:  a button header, a bare header, an opted-out header. */
const HEAD =
  `<thead><tr><th data-key="name"><button type="button">Name</button></th><th data-key="count">Count</th>` +
  `<th data-sortable="false">Notes</th></tr></thead>`

/**
 * Render a `<ui-table>` around a native table, in a 1000px wrapper (wide enough not to stack);
 * returns the DOM element and table.
 */
async function table(attributes = "", inner = HEAD + BODY, tableAttributes = "") {
  const wrapper = await ElementFixture.render<HTMLElement>(
    `<div style="width: ${WIDE}px"><ui-table ${attributes}><table ${tableAttributes}>${inner}</table></ui-table></div>`
  )
  await settle()
  const host = wrapper.querySelector<TableDOMElement>("ui-table")!
  return { host, table: host.querySelector("table")! }
}

/** A viewport no table stacks in:  tables stack by the VIEWPORT unless they opt in to their own width. */
beforeEach(async () => {
  await page.viewport(1200, 900)
})

/** Wrapper width that never stacks (tablet and up). */
const WIDE = 1000

/** Wrapper width every stackable table stacks at. */
const NARROW = 500

/** Let queued writes, effects and the class mirror's `MutationObserver` (a microtask) run. */
async function settle() {
  await ElementFixture.tick()
  await ElementFixture.tick()
}

/** The shadow scroller. */
function scroller(host: Element): HTMLElement {
  return host.shadowRoot!.querySelector<HTMLElement>("[part~=scroller]")!
}

/** Body texts of column `index`, top to bottom. */
function column(tableElement: HTMLTableElement, index: number): string[] {
  return [...tableElement.tBodies[0]!.rows].map((row) => row.cells[index]!.textContent!)
}

/** Collect `ui-sorting` details;  `cancel` vetoes them. */
function sorts(host: Element, cancel = false): TableSortDetail[] {
  const seen: TableSortDetail[] = []
  host.addEventListener("ui-sorting", (event) => {
    seen.push((event as CustomEvent<TableSortDetail>).detail)
    if (cancel) event.preventDefault()
  })
  return seen
}

////////////////
// ## Rendering
////////////////

describe("<ui-table> classes, mirrored onto the table", () => {
  it.each([
    ["", "ui table"],
    ["celled", "ui celled table"],
    ['celled="yes"', "ui celled table"],
    ['celled="no"', "ui table"],
    ['size="medium"', "ui table"],
    ['size="small" color="red"', "ui small red table"],
    ["single-line", "ui single line table"],
    // the new words (epic `ui-gaps` P4):  the old names above draw the same
    ['appearance="very-basic striped"', "ui very basic striped table"],
    ['padding="xs"', "ui very compact table"],
    ['attach-to="top"', "ui top attached table"],
    ['align="center"', "ui center aligned table"],
    ['attach-to="top"', "ui top attached table"],
    ['stackable="tablet"', "ui tablet stackable table"],
    // an old word that draws nothing now (epic `epic-engine` T176)
    ["unstackable", "ui table"],
    ['scrolling="very short"', "ui very short scrolling table"],
    ['overflowing="long"', "ui long overflowing table"],
    ['stuck="head first"', "ui head stuck first stuck table"],
    ['columns="4"', "ui four column table"],
    ['align="center" vertical-align="top"', "ui center aligned top aligned table"],
    ['inverted definition appearance="structured" fixed', "ui definition fixed inverted structured table"]
  ])("<ui-table %s>", async (attributes, classes) => {
    const { table: element } = await table(attributes)
    expect(element.className).toBe(classes)
  })

  it("keeps the author's own classes and puts its phrase after them", async () => {
    const { host, table: element } = await table('appearance="very-basic"', HEAD + BODY, 'class="mine celled"')
    expect(element.className).toBe("mine celled ui very basic table")
    host.setAttribute("celled", "")
    await settle()
    expect(element.className).toBe("mine ui celled very basic table")
    host.removeAttribute("celled")
    host.removeAttribute("appearance")
    await settle()
    // `celled` was the author's before the element emitted it:  it stays
    expect(element.className).toBe("mine celled ui table")
  })

  it("re-applies its words after a framework rewrites className", async () => {
    const { table: element } = await table('celled appearance="striped"')
    element.className = "x"
    await settle()
    expect(element.className).toBe("x ui celled striped table")
  })

  it("owns the words an SSR table already carries, so they go with their attribute", async () => {
    const { host, table: element } = await table("celled", HEAD + BODY, 'class="ui celled table"')
    expect(element.className).toBe("ui celled table")
    host.removeAttribute("celled")
    await settle()
    expect(element.className).toBe("ui table")
  })

  it("registers UITable.css as a page sheet", async () => {
    await table()
    expect(document.adoptedStyleSheets).toContain(UI.styles.sheet("table:page"))
  })

  it("leaves the :host rules out of the page sheet, so a view that adopts it keeps its own box", async () => {
    await table()
    const texts = (rules: CSSRuleList): string[] =>
      Array.from(rules).flatMap((rule) => [
        rule instanceof CSSStyleRule ? rule.selectorText : "",
        ...("cssRules" in rule ? texts((rule as CSSGroupingRule).cssRules) : [])
      ])
    const page = texts(UI.styles.sheet("table:page")!.cssRules)
    expect(page.some((selector) => selector.includes(".ui.table"))).toBe(true)
    expect(page.filter((selector) => selector.includes(":host"))).toEqual([])
    expect(texts(UI.styles.sheet("table")!.cssRules).some((selector) => selector.includes(":host"))).toBe(true)
  })

  it("styles the light-DOM table from the page sheet", async () => {
    const { table: element } = await table('celled appearance="striped"')
    const [first, second] = element.tBodies[0]!.rows[1]!.cells
    expect(getComputedStyle(second!).borderLeftStyle).toBe("solid")
    expect(getComputedStyle(first!).borderLeftStyle).toBe("none")
    expect(getComputedStyle(element.tBodies[0]!.rows[1]!).backgroundColor).not.toBe("rgba(0, 0, 0, 0)")
  })
})

describe("<ui-table> shadow markup", () => {
  it("is a scroller part around a slot, no region while it doesn't scroll", async () => {
    const { host } = await table()
    const box = scroller(host)
    expect(host.shadowRoot!.children).toHaveLength(1)
    expect(box.localName).toBe("div")
    expect(box.className).toBe("scroller")
    expect(box.querySelector("slot")).not.toBeNull()
    expect(box.hasAttribute("role")).toBe(false)
    expect(box.hasAttribute("tabindex")).toBe(false)
    expect(box.hasAttribute("aria-label")).toBe(false)
  })

  it("scrolls as a focusable region named by the caption, else the DOM element's aria-label, else `Table`", async () => {
    const { host, table: element } = await table(
      'scrolling="short" resizable attach-to="top"',
      `<caption>People</caption>${HEAD}${BODY}`
    )
    const box = scroller(host)
    expect(box.className).toBe("top attached short scrolling scroller")
    expect(box.getAttribute("role")).toBe("region")
    expect(box.getAttribute("tabindex")).toBe("0")
    expect(box.getAttribute("aria-label")).toBe("People")
    expect(getComputedStyle(box).overflowY).toBe("auto")
    host.setAttribute("aria-label", "Everyone")
    await settle()
    expect(box.getAttribute("aria-label")).toBe("Everyone")
    host.removeAttribute("aria-label")
    element.caption!.remove()
    await settle()
    expect(box.getAttribute("aria-label")).toBe("Table")
    host.removeAttribute("scrolling")
    await settle()
    expect(box.hasAttribute("role")).toBe(false)
    expect(box.hasAttribute("tabindex")).toBe(false)
  })

  it("scrolls SIDEWAYS in its own box, height uncapped, while it doesn't stack and is too wide;  never the page", async () => {
    const wide = `<tbody><tr><td style="white-space: nowrap">${"wide ".repeat(80)}</td><td>1</td></tr></tbody>`
    const wrapper = await ElementFixture.render<HTMLElement>(
      `<div style="width: 300px"><ui-table><table aria-label="Wide">${HEAD}${wide}</table>` +
        `</ui-table><ui-table><table>${HEAD}${BODY}</table></ui-table></div>`
    )
    await settle()
    const [tooWide, fits] = [...wrapper.querySelectorAll("ui-table")].map(scroller)
    expect(tooWide!.className).toBe("scroller sideways")
    expect([tooWide!.getAttribute("role"), tooWide!.getAttribute("tabindex")]).toEqual(["region", "0"])
    // named by the table's own name, after the DOM element's and the caption
    expect(tooWide!.getAttribute("aria-label")).toBe("Wide")
    expect(getComputedStyle(tooWide!).overflowX).toBe("auto")
    expect(getComputedStyle(tooWide!).maxBlockSize).toBe("none")
    expect(tooWide!.scrollWidth).toBeGreaterThan(tooWide!.clientWidth)
    expect(tooWide!.getBoundingClientRect().width).toBeLessThanOrEqual(300)
    expect(wrapper.scrollWidth).toBeLessThanOrEqual(300)
    // a table that fits:  no scroller of its own, no region
    expect(fits!.className).toBe("scroller")
    expect(fits!.hasAttribute("tabindex")).toBe(false)
    expect(getComputedStyle(fits!).overflowX).toBe("visible")
    // wide enough again:  it stops
    wrapper.style.width = "4000px"
    // two frames:  the size observer answers after the first frame's layout
    await Viewport.frame()
    await Viewport.frame()
    await settle()
    expect(tooWide!.className).toBe("scroller")
    expect(tooWide!.hasAttribute("role")).toBe(false)
  })

  it("never scrolls sideways while it STACKS:  a stacked table fits its box", async () => {
    const wrapper = await ElementFixture.render<HTMLElement>(
      `<div style="width: 300px"><ui-table stackable stack-by="container"><table>${HEAD}${BODY}</table></ui-table></div>`
    )
    await settle()
    expect(getComputedStyle(wrapper.querySelector("td")!).display).toBe("block")
    const box = scroller(wrapper.querySelector("ui-table")!)
    expect(box.className).toBe("scroller")
    expect(box.hasAttribute("tabindex")).toBe(false)
  })

  it("caps the height and keeps the head stuck while scrolling", async () => {
    const rows = Array.from({ length: 30 }, (_, index) => `<tr><td>${index}</td><td>x</td><td>y</td></tr>`).join("")
    const { host, table: element } = await table("scrolling", `${HEAD}<tbody>${rows}</tbody>`)
    const box = scroller(host)
    expect(box.scrollHeight).toBeGreaterThan(box.clientHeight)
    expect(getComputedStyle(element.tHead!).position).toBe("sticky")
    // hosted:  the body is NOT Fomantic's static block scroller
    expect(getComputedStyle(element.tBodies[0]!).display).toBe("table-row-group")
  })

  it("stacks by the VIEWPORT, as in Fomantic, however wide or narrow its own column is", async () => {
    const wrapper = await ElementFixture.render<HTMLElement>(
      `<div style="width: ${NARROW}px"><ui-table stackable><table>${HEAD}${BODY}</table></ui-table></div>`
    )
    await settle()
    const cell = wrapper.querySelector("td")!
    expect(getComputedStyle(cell).display).toBe("table-cell")
    await page.viewport(500, 900)
    wrapper.style.width = `${WIDE}px`
    await Viewport.frame()
    expect(getComputedStyle(cell).display).toBe("block")
  })

  it('stacks by its own width with `stack-by="container"`, and the attribute beats the token', async () => {
    const wrapper = await ElementFixture.render<HTMLElement>(
      `<div style="width: 500px"><ui-table stackable stack-by="container"><table>${HEAD}${BODY}</table></ui-table>` +
        `<div style="--ui-table-stack-by: container"><ui-table stackable stack-by="viewport"><table>${HEAD}${BODY}</table>` +
        `</ui-table></div></div>`
    )
    await settle()
    const [own, viewport] = wrapper.querySelectorAll("table")
    expect(getComputedStyle(own!.querySelector("td")!).display).toBe("block")
    expect(getComputedStyle(viewport!.querySelector("td")!).display).toBe("table-cell")
    wrapper.style.width = "900px"
    await Viewport.frame()
    expect(getComputedStyle(own!.querySelector("td")!).display).toBe("table-cell")
  })

  it("follows the page-wide `--ui-stack-with` when it has neither `stack-by` nor its own token", async () => {
    const wrapper = await ElementFixture.render<HTMLElement>(
      `<div style="width: 500px; --ui-stack-with: container"><ui-table stackable><table>${HEAD}${BODY}</table></ui-table>` +
        `<ui-table stackable stack-by="viewport"><table>${HEAD}${BODY}</table></ui-table></div>`
    )
    await settle()
    const [token, own] = wrapper.querySelectorAll("table")
    expect(getComputedStyle(token!.querySelector("td")!).display).toBe("block")
    expect(getComputedStyle(own!.querySelector("td")!).display).toBe("table-cell")
    wrapper.style.setProperty("--ui-stack-with", "page")
    await Viewport.frame()
    expect(getComputedStyle(token!.querySelector("td")!).display).toBe("table-cell")
  })

  it("stacks by its own width when `--ui-table-stack-by: container` opts in", async () => {
    const wrapper = await ElementFixture.render<HTMLElement>(
      `<div style="width: 500px; --ui-table-stack-by: container"><ui-table stackable><table>${HEAD}${BODY}</table></ui-table>` +
        `<ui-table><table>${HEAD}${BODY}</table></ui-table></div>`
    )
    await settle()
    const [stacking, notStackable] = wrapper.querySelectorAll("table")
    expect(getComputedStyle(stacking!.querySelector("td")!).display).toBe("block")
    expect(getComputedStyle(notStackable!.querySelector("td")!).display).toBe("table-cell")
    wrapper.style.width = "900px"
    await Viewport.frame()
    expect(getComputedStyle(stacking!.querySelector("td")!).display).toBe("table-cell")
  })

  it("never stacks without `stackable`, whatever `stack-by`, the token or the old `unstackable` say", async () => {
    const wrapper = await ElementFixture.render<HTMLElement>(
      `<div style="width: 300px"><ui-table><table>${HEAD}${BODY}</table></ui-table>` +
        `<ui-table unstackable><table>${HEAD}${BODY}</table></ui-table>` +
        `<ui-table stack-by="container"><table>${HEAD}${BODY}</table></ui-table>` +
        `<div style="--ui-table-stack-by: container"><ui-table><table>${HEAD}${BODY}</table></ui-table></div>` +
        `<ui-table stackable="tablet"><table>${HEAD}${BODY}</table></ui-table>` +
        `<ui-table stackable stack-by="container"><table>${HEAD}${BODY}</table></ui-table></div>`
    )
    await settle()
    await page.viewport(500, 900)
    await Viewport.frame()
    const [plain, unstackable, stackBy, token, tablet, container] = [...wrapper.querySelectorAll("table")].map(
      (element) => getComputedStyle(element.querySelector("td")!).display
    )
    expect({ plain, unstackable, stackBy, token }).toEqual({
      plain: "table-cell",
      unstackable: "table-cell",
      stackBy: "table-cell",
      token: "table-cell"
    })
    expect({ tablet, container }).toEqual({ tablet: "block", container: "block" })
  })
})

describe("<ui-table> outer margin", () => {
  /** Three tables after a 10px-margin heading;  returns the heading and the DOM elements. */
  async function tables(attributes: readonly string[]) {
    const wrapper = await ElementFixture.render<HTMLElement>(
      `<div style="width: ${WIDE}px"><h4 style="margin: 0 0 10px">Heading</h4>` +
        attributes.map((each) => `<ui-table ${each}><table>${BODY}</table></ui-table>`).join("") +
        `</div>`
    )
    await settle()
    return { heading: wrapper.querySelector("h4")!, hosts: [...wrapper.querySelectorAll<TableDOMElement>("ui-table")] }
  }

  it("sits on the DOM element, so it collapses with the heading above as class grammar's does", async () => {
    const { heading, hosts } = await tables(["", "", ""])
    expect(getComputedStyle(scroller(hosts[0]!)).marginTop).toBe("0px")
    expect(hosts.map((host) => getComputedStyle(host).marginTop)).toEqual(["16px", "16px", "16px"])
    expect(getComputedStyle(hosts[2]!).marginBottom).toBe("0px")
    // max(10px, 16px), not their sum
    expect(hosts[0]!.getBoundingClientRect().top - heading.getBoundingClientRect().bottom).toBeCloseTo(16, 0)
  })

  it("mirrors attached tables:  no margin on a joined edge", async () => {
    const { hosts } = await tables(['attach-to="top"', 'attach-to="both"', 'attach-to="bottom"'])
    const margins = hosts.map((host) => [getComputedStyle(host).marginTop, getComputedStyle(host).marginBottom])
    expect(margins).toEqual([
      ["16px", "0px"],
      ["0px", "0px"],
      ["0px", "0px"]
    ])
    expect(hosts[0]!.matches(":state(attached):state(attached-top)")).toBe(true)
    expect(hosts[2]!.matches(":state(attached-bottom)")).toBe(true)
  })
})

////////////////
// ## Tokens
////////////////

describe("<ui-table> tokens from outside", () => {
  /** The table's top-left radius, which `--ui-table-radius` drives. */
  function radius(element: Element): string {
    return getComputedStyle(element).borderTopLeftRadius
  }

  it("takes a token set on the DOM element, or on the table itself", async () => {
    const { table: onHost } = await table(`style="--ui-table-radius: 12px"`)
    expect(radius(onHost)).toBe("12px")
    const { table: onTable } = await table("", HEAD + BODY, `style="--ui-table-radius: 12px"`)
    expect(radius(onTable)).toBe("12px")
  })

  it("takes a token set on an ANCESTOR", async () => {
    const wrapper = await ElementFixture.render(
      `<section style="--ui-table-radius: 12px"><div><ui-table><table>${HEAD}${BODY}</table></ui-table></div></section>`
    )
    await settle()
    expect(radius(wrapper.querySelector("table")!)).toBe("12px")
  })

  it("takes a token set through `::part(scroller)`", async () => {
    const wrapper = await ElementFixture.render(
      `<div><style>.themed::part(scroller) { --ui-table-radius: 12px }</style><ui-table class="themed"><table>${HEAD}${BODY}</table></ui-table></div>`
    )
    await settle()
    expect(radius(wrapper.querySelector("table")!)).toBe("12px")
  })

  it("takes a token set on `:root`", async () => {
    document.documentElement.style.setProperty("--ui-table-radius", "12px")
    onTestFinished(() => {
      document.documentElement.style.removeProperty("--ui-table-radius")
    })
    const { table: element } = await table()
    expect(radius(element)).toBe("12px")
  })

  it("sizes the scroller by `--ui-table-row-height`", async () => {
    // the scroller's cap is 4 rows on a mobile viewport (more rows on larger ones)
    await page.viewport(414, 900)
    const rows = Array.from({ length: 30 }, (_, index) => `<tr><td>${index}</td><td>x</td><td>y</td></tr>`).join("")
    const { host } = await table(`scrolling style="--ui-table-row-height: 10px"`, `${HEAD}<tbody>${rows}</tbody>`)
    expect(getComputedStyle(scroller(host)).maxBlockSize).toBe("40px")
  })

  it("variations:  `inverted` swaps the header background for its own token", async () => {
    const red = "rgb(255, 0, 0)"
    const head = (element: HTMLTableElement) => getComputedStyle(element.querySelector("th")!).backgroundColor
    const { table: plain } = await table(`style="--ui-table-header-background: ${red}"`)
    expect(head(plain)).toBe(red)
    const { table: inverted } = await table(`inverted style="--ui-table-header-background: ${red}"`)
    expect(head(inverted)).not.toBe(red)
    const { table: themed } = await table(`inverted style="--ui-table-inverted-header-background: ${red}"`)
    expect(head(themed)).toBe(red)
  })
})

////////////////
// ## Sorting
////////////////

describe("<ui-table sortable>", () => {
  it("sorts by a header's button:  ui-sorting, aria-sort, reflected state, direction flips", async () => {
    const { host, table: element } = await table("sortable")
    const seen = sorts(host)
    const [name, count] = element.tHead!.rows[0]!.cells
    name!.querySelector("button")!.click()
    await settle()
    expect(seen).toHaveLength(1)
    expect(seen[0]).toMatchObject({
      column: 0,
      key: "name",
      direction: "ascending",
      originalEvent: expect.any(MouseEvent)
    })
    expect(name!.getAttribute("aria-sort")).toBe("ascending")
    expect(host.getAttribute("sort-column")).toBe("0")
    expect(host.getAttribute("sort-direction")).toBe("ascending")
    name!.querySelector("button")!.click()
    await settle()
    expect(seen[1]!.direction).toBe("descending")
    expect(name!.getAttribute("aria-sort")).toBe("descending")
    count!.click()
    await settle()
    expect(seen[2]).toMatchObject({ column: 1, key: "count", direction: "ascending" })
    expect(count!.getAttribute("aria-sort")).toBe("ascending")
    expect(name!.hasAttribute("aria-sort")).toBe(false)
    // without `client-sort`, the app owns its rows
    expect(column(element, 0)).toEqual(["Jamie", "Jill", "John"])
  })

  it("makes button-less headers focusable, never the opted-out one, and undoes it when not sortable", async () => {
    const { host, table: element } = await table("sortable")
    const [name, count, notes] = element.tHead!.rows[0]!.cells
    expect(name!.hasAttribute("tabindex")).toBe(false)
    expect(count!.getAttribute("tabindex")).toBe("0")
    expect(notes!.hasAttribute("tabindex")).toBe(false)
    const seen = sorts(host)
    notes!.click()
    await settle()
    expect(seen).toHaveLength(0)
    host.sortable = false
    await settle()
    expect(count!.hasAttribute("tabindex")).toBe(false)
    count!.click()
    await settle()
    expect(seen).toHaveLength(0)
  })

  it("sorts from the keyboard:  Enter / Space on a focusable header, Enter / Space on a header button", async () => {
    const { host, table: element } = await table("sortable")
    const seen = sorts(host)
    const [name, count] = element.tHead!.rows[0]!.cells
    count!.focus()
    await userEvent.keyboard("{Enter}")
    await settle()
    expect(seen.at(-1)).toMatchObject({ column: 1, direction: "ascending" })
    await userEvent.keyboard(" ")
    await settle()
    expect(seen.at(-1)).toMatchObject({ column: 1, direction: "descending" })
    expect(seen.at(-1)!.originalEvent).toBeInstanceOf(KeyboardEvent)
    name!.querySelector("button")!.focus()
    await userEvent.keyboard("{Enter}")
    await settle()
    expect(seen.at(-1)).toMatchObject({ column: 0, direction: "ascending" })
    await userEvent.keyboard(" ")
    await settle()
    expect(seen.at(-1)).toMatchObject({ column: 0, direction: "descending" })
    // one event per key:  the button's click, never also the header's keydown
    expect(seen).toHaveLength(4)
  })

  it("keeps the sort when ui-sorting is cancelled", async () => {
    const { host, table: element } = await table("sortable client-sort")
    const seen = sorts(host, true)
    const count = element.tHead!.rows[0]!.cells[1]!
    count.click()
    await settle()
    expect(seen).toHaveLength(1)
    expect(host.hasAttribute("sort-column")).toBe(false)
    expect(count.hasAttribute("aria-sort")).toBe(false)
    expect(column(element, 1)).toEqual(["10", "9", "100"])
  })

  it("reorders body rows by cell text with `client-sort`, numbers numerically", async () => {
    const { table: element } = await table("sortable client-sort")
    const count = element.tHead!.rows[0]!.cells[1]!
    count.click()
    await settle()
    expect(column(element, 1)).toEqual(["9", "10", "100"])
    count.click()
    await settle()
    expect(column(element, 1)).toEqual(["100", "10", "9"])
  })

  it("follows sort-column / sort-direction set by the app", async () => {
    const { host, table: element } = await table("sortable client-sort")
    host.sortColumn = 2
    host.sortDirection = "descending"
    await settle()
    expect(element.tHead!.rows[0]!.cells[2]!.getAttribute("aria-sort")).toBe("descending")
    expect(column(element, 2)).toEqual(["c", "b", "a"])
  })

  it("counts colspans in column indexes", async () => {
    const { host, table: element } = await table(
      "sortable",
      `<thead><tr><th colspan="2">Both</th><th>Third</th></tr></thead>${BODY}`
    )
    const seen = sorts(host)
    element.tHead!.rows[0]!.cells[1]!.click()
    await settle()
    expect(seen[0]!.column).toBe(2)
  })
})

////////////////
// ## Data mode
////////////////

describe("<ui-table> data mode", () => {
  /** Rows with a value that would be markup if injected. */
  const ROWS: TableRow[] = [
    { name: "Jill", count: 9, note: "<b>bold</b>" },
    { name: "Jamie", count: 10, note: null },
    { name: "John", count: 100, note: "a" }
  ]

  it("renders a native table into the light DOM from rows, text only", async () => {
    const host = await ElementFixture.render<TableDOMElement>(`<ui-table celled></ui-table>`)
    host.rows = ROWS
    await settle()
    const element = host.querySelector("table")!
    expect(element.parentElement).toBe(host)
    expect(element.className).toBe("ui celled table")
    const headers = [...element.tHead!.rows[0]!.cells]
    expect(headers.map((header) => header.textContent)).toEqual(["name", "count", "note"])
    expect(headers.every((header) => header.localName === "th" && header.getAttribute("scope") === "col")).toBe(true)
    expect(column(element, 0)).toEqual(["Jill", "Jamie", "John"])
    expect(column(element, 2)).toEqual(["<b>bold</b>", "", "a"])
    expect(element.querySelector("b")).toBeNull()
    await expectAccessible(host)
  })

  it("follows columnDefs:  headers, alignment, widths, opting out of sorting", async () => {
    const host = await ElementFixture.render<TableDOMElement>(`<ui-table sortable></ui-table>`)
    host.columnDefs = [
      { key: "name", header: "Name", width: 4 },
      { key: "count", header: "Count", textAlign: "right", sortable: false }
    ]
    host.rows = ROWS
    await settle()
    const element = host.querySelector("table")!
    const [name, count] = element.tHead!.rows[0]!.cells
    expect(name!.querySelector("button")!.textContent).toBe("Name")
    expect(name!.className).toBe("four wide")
    expect(count!.querySelector("button")).toBeNull()
    expect(count!.textContent).toBe("Count")
    expect(count!.getAttribute("data-sortable")).toBe("false")
    expect(element.tBodies[0]!.rows[0]!.cells[1]!.className).toBe("right aligned numeric")
    expect(element.tBodies[0]!.rows[0]!.cells).toHaveLength(2)
  })

  // epic `data-explorer` P7:  a Spell link loaded by an id, fetched only when read
  it("a link column with an idKey shows each row's id as a link, sorts by it, and never reads the link", async () => {
    const host = await ElementFixture.render<TableDOMElement>(`<ui-table sortable></ui-table>`)
    let reads = 0
    const row = (film: string, directorId: string) =>
      Object.defineProperty({ film, directorId }, "director", {
        get: () => {
          reads++
          return { name: "fetched" }
        },
        enumerable: false
      }) as TableRow
    host.columnDefs = [
      { key: "film", header: "Film" },
      { key: "director", header: "Director", type: "link", idKey: "directorId", readOnly: true }
    ]
    host.rows = [row("Solaris", "d2"), row("Stalker", "d1")]
    await settle()
    const element = host.querySelector("table")!
    const seen = sorts(host)
    const links = element.tBodies[0]!.querySelectorAll("ui-link")
    expect([...links].map((link) => link.textContent)).toEqual(["d2", "d1"])
    element.tHead!.rows[0]!.cells[1]!.querySelector("button")!.click()
    await settle()
    expect(seen[0]).toMatchObject({ column: 1, key: "directorId" })
    expect(column(element, 1)).toEqual(["d1", "d2"])
    expect(reads).toBe(0)
  })

  it("shows its rows sorted, by header clicks", async () => {
    const host = await ElementFixture.render<TableDOMElement>(`<ui-table sortable></ui-table>`)
    host.rows = ROWS
    await settle()
    const element = host.querySelector("table")!
    const seen = sorts(host)
    element.tHead!.rows[0]!.cells[1]!.querySelector("button")!.click()
    await settle()
    expect(seen[0]).toMatchObject({ column: 1, key: "count", direction: "ascending" })
    expect(column(element, 1)).toEqual(["9", "10", "100"])
    element.tHead!.rows[0]!.cells[1]!.querySelector("button")!.click()
    await settle()
    expect(column(element, 1)).toEqual(["100", "10", "9"])
    expect(element.tHead!.rows[0]!.cells[1]!.getAttribute("aria-sort")).toBe("descending")
  })

  it("keeps row order when ui-sorting is cancelled", async () => {
    const host = await ElementFixture.render<TableDOMElement>(`<ui-table sortable></ui-table>`)
    host.rows = ROWS
    await settle()
    sorts(host, true)
    host.querySelector("button")!.click()
    await settle()
    expect(column(host.querySelector("table")!, 0)).toEqual(["Jill", "Jamie", "John"])
  })

  it("removes its table when rows is unset, and yields to an author table", async () => {
    const host = await ElementFixture.render<TableDOMElement>(`<ui-table celled></ui-table>`)
    host.rows = ROWS
    await settle()
    expect(host.querySelectorAll("table")).toHaveLength(1)
    const author = document.createElement("table")
    author.innerHTML = HEAD + BODY
    host.append(author)
    await settle()
    expect([...host.querySelectorAll("table")]).toEqual([author])
    expect(author.className).toBe("ui celled table")
    author.remove()
    await settle()
    expect(host.querySelectorAll("table")).toHaveLength(1)
    expect(host.querySelector("table")).not.toBe(author)
    host.rows = undefined
    await settle()
    expect(host.querySelector("table")).toBeNull()
  })

  it("never renders over an author table present from the start", async () => {
    const { host, table: element } = await table("celled")
    host.rows = ROWS
    await settle()
    expect([...host.querySelectorAll("table")]).toEqual([element])
  })
})

////////////////
// ## Accessibility
////////////////

describe("<ui-table> accessibility", () => {
  it.each(Object.keys(EXAMPLES).flatMap((path) => [[path, WIDE] as const, [path, NARROW] as const]))(
    "axe passes on %s at %ipx",
    async (path, width) => {
      const root = await ElementFixture.render(`<div style="width: ${width}px">${EXAMPLES[path]!}</div>`)
      await settle()
      await expectAccessible(root)
    }
  )

  it("announces the sorted column with aria-sort on its header only", async () => {
    const { host, table: element } = await table('sortable sort-column="0" sort-direction="descending"')
    const headers = [...element.tHead!.rows[0]!.cells]
    expect(headers.map((header) => header.getAttribute("aria-sort"))).toEqual(["descending", null, null])
    await expectAccessible(host)
  })
})

////////////////
// ## A failed render
////////////////

describe("<ui-table> when its render fails", () => {
  it("still shows its native table, through a bare slot", async () => {
    const { host, table: element } = await table("celled sortable")
    await ElementFixture.breakRender(host)
    expect(host.matches(":state(errored)")).toBe(true)
    await settle()
    expect([...host.shadowRoot!.children].map((child) => child.localName)).toEqual(["slot"])
    expect(element.parentElement).toBe(host)
  })
})
