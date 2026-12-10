import { parseHTML } from "linkedom"
import { createSignal, flush, getObserver } from "solid-js"
import { render } from "@solidjs/web"
import { afterEach, beforeAll, describe, expect, test } from "vite-plus/test"

import { useSolid } from "spell/util"
import { core, Thing, h } from "spell/parser/core"
import type { Drawing } from "spell/parser/core/drawing"
import type { ReadRiders } from "spell/parser/core/saved"

/**
 * A list drawn as a table, `<for film in its films as="table">`:  `core.drawRead()`, as compiled javascript writes it,
 * into a fake page (linkedom).
 * - Its head is drawn from its cells as they're written (`PageTwin`), so it shows while the list waits.
 * - The list's answer lands when the test says, through `Answers`:  no timers.
 */

/** A promise for the list, the test answering it. */
class Answers {
  private waiting: Array<(value: unknown) => void> = []

  next = (): Promise<unknown> => new Promise((answer) => this.waiting.push(answer))

  /** SIDE EFFECT:  answers the newest run, then lets the page take it in. */
  async answer(value: unknown): Promise<void> {
    this.waiting.pop()?.(value)
    await settled()
  }
}

/** A film, as a row of the table;  its notes, if any, a second row. */
type Film = { title: string; year: number; notes?: string }

/** A shelf of films that waits for them, drawn as a table with `riders` (its head and row as `PageTwin` writes them). */
class Shelf extends Thing {
  work = new Answers()
  riders: Omit<ReadRiders, "items"> = {}

  /** Each item's row its own, `<row link={...}>` around its cells, as compiled javascript writes it. */
  ownRows = false

  /** Each item two rows, the second only for a film with notes:  a row of rows, as compiled javascript writes it. */
  itemRows = false

  get films(): Film[] {
    return core.waitedValue(this, "films", async () => (await this.work.next()) as Film[])
  }

  override draw(): Drawing {
    return core.drawRead(
      () => this.films,
      (film: Film) => {
        const cells = [
          h("ui-cell", { "data-column": "Title" }, film.title),
          h("ui-cell", { "data-column": "Year", align: "right" }, String(film.year))
        ]
        if (this.itemRows)
          return [
            h("ui-row", { link: `/films/${film.year}`, "data-item-rows": true }),
            h("ui-row", ...cells),
            core.drawIf(
              () => film.notes !== undefined,
              () =>
                h(
                  "ui-row",
                  { "data-row": "2" },
                  h("ui-cell", { columns: "2" }, () => film.notes)
                )
            )
          ] as unknown as Drawing
        return (this.ownRows ? h("ui-row", { link: `/films/${film.year}` }, ...cells) : cells) as unknown as Drawing
      },
      {
        ...this.riders,
        items: () =>
          h(
            "ui-table",
            h(
              "ui-row",
              { "data-header-row": true },
              h("ui-cell", { "data-key": "Title" }, "Title"),
              h("ui-cell", { "data-key": "Year", align: "right" }, "Year")
            ),
            h("ui-row")
          )
      }
    )
  }
}

/** Waits for promises, and the page's staged writes. */
async function settled(): Promise<void> {
  for (let turns = 0; turns < 5; turns++) {
    await Promise.resolve()
    core.flush()
    flush()
  }
}

let container: HTMLElement
let dispose: (() => void) | undefined

beforeAll(() => {
  const { document, window } = parseHTML("<!doctype html><html><body></body></html>")
  Object.assign(globalThis, { document, window, Node: window.Node, Element: window.Element })
  useSolid({ createSignal, getObserver, flush })
})

afterEach(() => {
  dispose?.()
  dispose = undefined
})

/** Draws `thing` on a new page. */
function draw(thing: object): void {
  container = document.createElement("div")
  document.body.appendChild(container)
  dispose = render(() => core.drawThing(thing) as never, container)
  flush()
}

/** The table's head:  its cells' text. */
const head = () =>
  [...container.querySelectorAll("ui-table > [data-header-row] > ui-cell")].map((cell) => cell.textContent)

/** The table's rows under its head. */
const rows = () => [...container.querySelectorAll("ui-table > ui-row:not([data-header-row])")]

const FILMS: Film[] = [
  { title: "Alien", year: 1979 },
  { title: "Brazil", year: 1985 }
]

describe("a list's table draws its head at once, with waiting rows under it", () => {
  test("a skeleton look:  the head, and a skeleton line in each cell of as many rows as a page holds;  then the rows", async () => {
    const shelf = new Shelf()
    shelf.riders = { waitingSay: () => "skeleton", paging: () => "pages", pageSize: () => 10 }
    draw(shelf)
    expect(head()).toEqual(["Title", "Year"])
    expect(container.querySelector("ui-table > [data-header-row]")?.hasAttribute("header")).toBe(true)
    expect(rows()).toHaveLength(10)
    expect(rows()[0]!.querySelectorAll("ui-cell ui-placeholder-line")).toHaveLength(2)
    expect(container.querySelectorAll("[role=status][aria-busy=true]")).toHaveLength(1)
    await shelf.work.answer(FILMS)
    expect(head()).toEqual(["Title", "Year"])
    expect(rows().map((row) => row.textContent)).toEqual(["Alien1979", "Brazil1985"])
    expect(container.querySelector("ui-placeholder")).toBeNull()
  })

  test("at most 10 rows, and 5 for a list drawn whole", () => {
    const paged = new Shelf()
    paged.riders = { waitingSay: () => "skeleton", paging: () => "pages", pageSize: () => 50 }
    draw(paged)
    expect(rows()).toHaveLength(10)
    dispose?.()
    const whole = new Shelf()
    whole.riders = { waitingSay: () => "skeleton", paging: () => "all" }
    draw(whole)
    expect(rows()).toHaveLength(5)
  })

  test("a spinner:  one row across the table, saying the loading words", () => {
    const shelf = new Shelf()
    shelf.riders = { waitingSay: () => "Loading films..." }
    draw(shelf)
    expect(head()).toEqual(["Title", "Year"])
    expect(rows()).toHaveLength(1)
    const cell = rows()[0]!.querySelector("ui-cell")
    expect(cell?.getAttribute("columns")).toBe("2")
    expect(cell?.querySelector("ui-loader")?.textContent).toBe("Loading films...")
  })

  test("loading={no}:  the head, nothing under it", () => {
    const shelf = new Shelf()
    shelf.riders = { waiting: () => undefined as unknown as Drawing }
    draw(shelf)
    expect(head()).toEqual(["Title", "Year"])
    expect(rows()).toHaveLength(0)
  })

  test("empty:  its head stays, its <empty> drawing under it (epic `data-explorer` I16)", async () => {
    const shelf = new Shelf()
    shelf.riders = { none: () => h("p", "No films") as unknown as Drawing }
    draw(shelf)
    await shelf.work.answer([])
    // a search that matched nothing keeps its boxes, so it can be changed back
    expect(head()).toEqual(["Title", "Year"])
    expect(rows()).toHaveLength(0)
    expect(container.querySelector("ui-table + p")?.textContent).toBe("No films")
  })

  test("empty with no <empty>:  the head alone", async () => {
    const shelf = new Shelf()
    draw(shelf)
    await shelf.work.answer([])
    expect(head()).toEqual(["Title", "Year"])
    expect(rows()).toHaveLength(0)
  })
})

describe("a <row> around a list table's cells", () => {
  test("each item's row is the one it draws, its attributes its own:  no row around it", async () => {
    const shelf = new Shelf()
    shelf.ownRows = true
    draw(shelf)
    await shelf.work.answer(FILMS)
    expect(rows().map((row) => row.getAttribute("link"))).toEqual(["/films/1979", "/films/1985"])
    expect(rows().map((row) => row.textContent)).toEqual(["Alien1979", "Brazil1985"])
    expect(container.querySelector("ui-row > ui-row")).toBeNull()
  })
})

describe("several <row>s an item:  a row of rows", () => {
  test("each item one row of rows, its link on it;  its rows in it, in order;  a later row only where its <if> holds", async () => {
    const shelf = new Shelf()
    shelf.itemRows = true
    shelf.riders = { paging: () => "pages", pageSize: () => 10 }
    draw(shelf)
    await shelf.work.answer([{ ...FILMS[0]!, notes: "In space" }, FILMS[1]!])
    expect(head()).toEqual(["Title", "Year"])
    expect(rows().map((row) => row.getAttribute("link"))).toEqual(["/films/1979", "/films/1985"])
    const inside = (row: Element) => [...row.children].map((each) => `${each.localName} ${each.textContent}`)
    expect(inside(rows()[0]!)).toEqual(["ui-row Alien1979", "ui-row In space"])
    expect(inside(rows()[1]!)).toEqual(["ui-row Brazil1985"])
    // the pager counts items:  two, whatever their rows
    expect(container.textContent).toContain("1-2 of 2")
  })

  test("while it waits:  one skeleton row an item, in the head's shape", () => {
    const shelf = new Shelf()
    shelf.itemRows = true
    shelf.riders = { waitingSay: () => "skeleton", paging: () => "pages", pageSize: () => 3 }
    draw(shelf)
    expect(rows()).toHaveLength(3)
    expect(rows()[0]!.querySelectorAll(":scope > ui-cell")).toHaveLength(2)
  })
})

describe("a list table whose cells an inner loop makes, its columns known only as the page runs", () => {
  /** A table of films whose columns are `fields`, its head a loop of its own, as `PageTwin` writes it. */
  class Columns extends Thing {
    work = new Answers()
    fields = ["title", "year"]

    get films(): Film[] {
      return core.waitedValue(this, "films", async () => (await this.work.next()) as Film[])
    }

    override draw(): Drawing {
      const cellsOf = (film: Film) =>
        core.drawEach(
          this.fields,
          (field) => h("ui-cell", { "data-column": "" }, String(film[field as keyof Film])) as never
        ) as unknown as Drawing
      return core.drawRead(() => this.films, cellsOf as never, {
        waitingSay: () => "skeleton",
        paging: () => "pages",
        pageSize: () => 3,
        items: () =>
          h(
            "ui-table",
            h("ui-row", { "data-header-row": true }, () =>
              core.drawEach(this.fields, (field) => h("ui-cell", { "data-key": String(field) }, String(field)) as never)
            ),
            h("ui-row")
          )
      })
    }
  }

  test("its head drawn at once, a head for each column;  waiting rows a cell each;  then the rows", async () => {
    const columns = new Columns()
    draw(columns)
    expect(head()).toEqual(["title", "year"])
    expect(rows()).toHaveLength(3)
    expect(rows()[0]!.querySelectorAll("ui-cell")).toHaveLength(2)
    await columns.work.answer(FILMS)
    expect(head()).toEqual(["title", "year"])
    expect(rows().map((row) => row.textContent)).toEqual(["Alien1979", "Brazil1985"])
  })
})
