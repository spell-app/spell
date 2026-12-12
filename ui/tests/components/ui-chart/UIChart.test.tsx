import { afterEach, beforeAll, describe, expect, it, vi } from "vite-plus/test"

import { ChartStandIns } from "spell/util/diagram/MermaidThemes"
import { UI } from "spell/ui/runtime"
import { expectAccessible } from "spell/test-helpers/A11y"
import { ElementFixture } from "spell/test-helpers/ElementFixture"
import { UIChart, type DOMChartElement as ChartDOMElement } from "spell/ui/components/ui-chart"
import { ChartRows } from "spell/ui/components/ui-chart/ChartRows"
import { ServerCharts } from "spell/ui/components/ui-chart/ServerCharts"
import { GivenDrawings } from "spell/ui/elements/GivenDrawings"

import "spell/ui/components/ui-chart"

/** Element-markup rewrites of every example, by path. */
const EXAMPLES = import.meta.glob<string>("/src/components/ui-chart/examples/elements/*.html", {
  query: "?raw",
  import: "default",
  eager: true
})

/** The chart's DOM element, with its rich properties (made by its vocabulary). */
type DOMChartElement = ChartDOMElement & { data?: unknown; spec?: unknown }

/** A bar chart's description, its rows its own. */
const BARS = {
  data: [
    { fruit: "Apples", sold: 42 },
    { fruit: "Pears", sold: 18 },
    { fruit: "Plums", sold: 1240 }
  ],
  marks: [{ type: "barY", x: "fruit", y: "sold" }]
}

/** How the tips write money. */
const ChartLook = {
  money: (value: number) =>
    value.toLocaleString(undefined, {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    })
}

/** The small CSV the examples draw. */
const SALES = "/src/components/ui-chart/examples/sources/sales.csv"

beforeAll(async () => {
  await UI.load()
  await UIChart.engines.plot()
})

afterEach(() => {
  UI.sources.forget()
  vi.restoreAllMocks()
})

/** `<ui-chart>` holding `spec` in a script child, with `attributes`. */
function markup(spec: object, attributes = ' label="Fruit"'): string {
  return `<ui-chart${attributes}><script type="application/json">${JSON.stringify(spec)}</script></ui-chart>`
}

/** Render `html` and wait for its first `ui-drawn` or `ui-error`;  returns the element. */
async function drawn(html: string): Promise<DOMChartElement> {
  const done = nextDraw(document)
  const host = await ElementFixture.render<DOMChartElement>(html)
  await done
  await ElementFixture.tick()
  return host
}

/** Resolves with the next `ui-drawn` or `ui-error` to reach `target`;  listen BEFORE the change that draws. */
function nextDraw(target: EventTarget): Promise<CustomEvent> {
  return new Promise((resolve) => {
    const seen = (event: Event) => {
      target.removeEventListener("ui-drawn", seen)
      target.removeEventListener("ui-error", seen)
      resolve(event as CustomEvent)
    }
    target.addEventListener("ui-drawn", seen)
    target.addEventListener("ui-error", seen)
  })
}

/** `host`'s marks a person can point at. */
function marksOf(host: DOMChartElement): SVGElement[] {
  return [...host.shadowRoot!.querySelectorAll<SVGElement>(".drawing [data-row]")]
}

/** Put `drawing` in the page's table of drawings, as the page server would. */
function given(item: { settings: Record<string, unknown>; text: string }, drawing: object) {
  const key = GivenDrawings.keyFor({ kind: ServerCharts.KIND, ...item })
  const table = document.createElement("script")
  table.type = "application/json"
  table.setAttribute("data-spell-drawings", "")
  table.textContent = JSON.stringify({ drawings: { [key]: drawing }, sheets: {} })
  document.head.append(table)
}

/** `host`'s message, or `undefined`. */
function messageOf(host: DOMChartElement): string | undefined {
  return host.shadowRoot!.querySelector(".message")?.textContent ?? undefined
}

describe("<ui-chart>", () => {
  it("draws its description's own rows, a mark each, in the stand-ins' tokens:  one series in the single colour", async () => {
    const host = await drawn(markup(BARS))
    expect(host.svg).toMatch(/^<(svg|figure)/)
    expect(marksOf(host)).toHaveLength(3)
    expect(host.rows).toHaveLength(3)
    expect(host.svg).not.toMatch(/#fe00|rgb\(254, 0,/i)
    expect(host.svg).toContain("fill: var(--_ui-chart-single)")
    expect(host.shadowRoot!.querySelector(".drawing")!.getAttribute("aria-label")).toBe("Fruit")
  })

  it("draws the data property's rows, over the description's, and again when it's set again", async () => {
    const host = await drawn(markup(BARS))
    let next = nextDraw(host)
    host.data = [{ fruit: "Figs", sold: 3 }]
    await next
    expect(marksOf(host)).toHaveLength(1)
    next = nextDraw(host)
    host.data = [
      { fruit: "Figs", sold: 3 },
      { fruit: "Kiwis", sold: 5 }
    ]
    await next
    expect(marksOf(host)).toHaveLength(2)
  })

  it("draws a CSV file named by source, its numbers and dates read as such", async () => {
    const host = await drawn(
      markup({ marks: [{ type: "dot", x: "month", y: "sales", fill: "region" }] }, ` label="Sales" source="${SALES}"`)
    )
    expect(host.error).toBeUndefined()
    expect(host.rows).toHaveLength(12)
    expect(host.rows[0].sales).toBe(1120)
    expect(host.rows[0].month).toBeInstanceOf(Date)
    expect(marksOf(host)).toHaveLength(12)
  })

  it("says there's no data yet when there are no rows", async () => {
    const host = await ElementFixture.render<DOMChartElement>(markup({ marks: [{ type: "barY", x: "a", y: "b" }] }))
    await ElementFixture.tick()
    expect(messageOf(host)).toMatch(/^No data to show yet\./)
  })

  it("keeps the last drawing dimmed under the message for a bad description, and comes back once fixed", async () => {
    const host = await drawn(markup(BARS))
    const script = host.querySelector("script")!
    script.textContent = "{ not json"
    await vi.waitFor(() => expect(messageOf(host)).toMatch(/couldn't be drawn/))
    expect(host.shadowRoot!.querySelector(".drawing.stale svg, .drawing.stale figure")).not.toBeNull()
    const next = nextDraw(host)
    script.textContent = JSON.stringify(BARS)
    await next
    await ElementFixture.tick()
    expect(messageOf(host)).toBeUndefined()
  })

  it("names an engine it doesn't know", async () => {
    const host = await ElementFixture.render<DOMChartElement>(markup(BARS, ' label="Fruit" engine="nope"'))
    await vi.waitFor(() => expect(host.error).toMatch(/drawn by nope/))
  })

  it("names a mark Plot hasn't", async () => {
    const host = await drawn(markup({ ...BARS, marks: [{ type: "pie" }] }))
    expect(host.error).toMatch(/asks for a "pie" shape/)
  })

  it("tips each mark with its row, and says so as it's pointed at", async () => {
    const host = await drawn(markup(BARS))
    const [, , plums] = marksOf(host)
    expect(plums.getAttribute("aria-label")).toBe(`Plums:  ${(1240).toLocaleString()}`)
    const hovered = vi.fn()
    host.addEventListener("ui-hovered", (event) => hovered((event as CustomEvent).detail))
    plums.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, composed: true }))
    expect(hovered).toHaveBeenCalledWith(expect.objectContaining({ index: 2, row: BARS.data[2], mark: 0 }))
  })

  it("steps from mark to mark with the arrow keys, and chooses one with Enter", async () => {
    const host = await drawn(markup(BARS))
    const [apples, pears] = marksOf(host)
    await vi.waitFor(() => expect(apples.getAttribute("tabindex")).toBe("0"))
    apples.focus()
    apples.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, composed: true }))
    expect(host.shadowRoot!.activeElement).toBe(pears)
    const chosen = vi.fn()
    host.addEventListener("ui-changed", (event) => chosen((event as CustomEvent).detail.value))
    pears.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, composed: true }))
    expect(chosen).toHaveBeenCalledWith({ index: 1, row: BARS.data[1], mark: 0 })
  })

  it("lets a page cancel a choice", async () => {
    const host = await drawn(markup(BARS))
    host.addEventListener("ui-selecting", (event) => event.preventDefault())
    const chosen = vi.fn()
    host.addEventListener("ui-changed", chosen)
    marksOf(host)[0].dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }))
    expect(chosen).not.toHaveBeenCalled()
  })

  it("writes its rows as CSV, quoting what needs it", async () => {
    const host = await drawn(markup({ ...BARS, data: [...BARS.data, { fruit: "Figs, dried", sold: 3 }] }))
    expect((host.component as UIChart).csvText).toBe('fruit,sold\nApples,42\nPears,18\nPlums,1240\n"Figs, dried",3')
  })

  it("runs a page's own menu actions:  a child item, and one a script added", async () => {
    const host = await drawn(
      `<ui-chart label="Fruit"><script type="application/json">${JSON.stringify(BARS)}</script>` +
        `<ui-item slot="actions" icon="star">Star it</ui-item></ui-chart>`
    )
    const clicked = vi.fn()
    host.querySelector("ui-item")!.addEventListener("click", clicked)
    const run = vi.fn()
    host.addAction({ label: "Share", run })
    await ElementFixture.tick()
    const dropdown = host.shadowRoot!.querySelector("ui-dropdown")!
    const labels = [...dropdown.querySelectorAll("ui-item")].map((item) => item.textContent?.trim())
    expect(labels).toEqual(["Show the data", "Download as CSV", "", "Star it", "Share"])
    const pick = (value: string) =>
      dropdown.dispatchEvent(new CustomEvent("ui-changed", { detail: { value }, bubbles: true, composed: true }))
    pick("page:0")
    pick("added:0")
    expect(clicked).toHaveBeenCalledOnce()
    expect(run).toHaveBeenCalledWith(host)
  })

  it("shows the data as a table from its menu, its number columns lined up on the right", async () => {
    const host = await drawn(markup(BARS))
    host
      .shadowRoot!.querySelector("ui-dropdown")!
      .dispatchEvent(new CustomEvent("ui-changed", { detail: { value: "table" } }))
    await ElementFixture.settle(host.shadowRoot as unknown as Element)
    await vi.waitFor(() => expect(host.shadowRoot!.querySelectorAll("ui-table tbody tr")).toHaveLength(3))
    const [fruit, sold] = host.shadowRoot!.querySelectorAll("ui-table tbody tr:first-child td")
    expect(fruit!.className).not.toContain("numeric")
    expect(sold!.className).toContain("right aligned numeric")
    expect(getComputedStyle(sold!).textAlign).toBe("right")
    expect(getComputedStyle(sold!).fontVariantNumeric).toBe("tabular-nums")
  })

  describe("what Spell's words compile to", () => {
    /** Sales a month, in two regions. */
    const MONTHS = [
      { date: "2025-01-01", region: "East", amount: 1000, orders: 10 },
      { date: "2025-01-15", region: "West", amount: 500, orders: 40 },
      { date: "2025-02-01", region: "East", amount: 3000, orders: 20 },
      { date: "2025-03-01", region: "East", amount: 2000, orders: 30 }
    ]

    /** The right-hand axis' tick labels. */
    const rightTicksOf = (host: DOMChartElement) =>
      [...[...host.shadowRoot!.querySelectorAll('[aria-label="y-axis tick label"]')].at(-1)!.children].map(
        (label) => label.textContent
      )

    it("totals the bars for each month, tips them with the total in money, and says so to a screen reader", async () => {
      const host = await drawn(
        markup({
          data: MONTHS,
          marks: [{ type: "barY", x: "date", interval: "month", y: "amount", reduce: "sum" }],
          x: { type: "band", format: "abbreviated months" },
          y: { format: "money" }
        })
      )
      const bars = marksOf(host)
      expect(bars).toHaveLength(3)
      expect(bars[0]!.getAttribute("aria-label")).toBe(`Jan 2025:  ${ChartLook.money(1500)}`)
      const drawing = host.shadowRoot!.querySelector(".drawing")!
      expect(drawing.getAttribute("aria-description")).toBe("A bar chart of the total of amount for each month.")
      expect(host.svg).toContain(">$3K<")
      expect(host.svg).toContain(">Jan<")
    })

    it("draws in Spell's look:  grid lines across only, round numbers from 0, no arrows, a legend on top", async () => {
      const host = await drawn(
        markup({ data: MONTHS, marks: [{ type: "barY", x: "region", y: "amount", fill: "region", reduce: "sum" }] })
      )
      const root = host.shadowRoot!
      expect(root.querySelector('[aria-label="y-grid"]')).not.toBeNull()
      expect(root.querySelector('[aria-label="x-grid"]')).toBeNull()
      expect(host.svg).not.toContain("↑")
      const figure = root.querySelector(".drawing > figure")
      expect(figure?.firstElementChild?.localName).not.toBe("svg")
      expect(root.querySelector(".drawing")!.getAttribute("aria-description")).toBe(
        "A stacked bar chart of the total of amount for each region, a colour for each region."
      )
    })

    it("draws a second y axis on the right, its line mapped onto the left scale", async () => {
      const host = await drawn(
        markup({
          data: MONTHS,
          marks: [
            { type: "barY", x: "date", interval: "month", y: "amount", reduce: "sum" },
            { type: "lineY", x: "date", interval: "month", y: "orders", reduce: "sum", axis: "right", label: "Orders" }
          ],
          x: { type: "band" },
          yRight: { label: "Orders" }
        })
      )
      expect(host.error).toBeUndefined()
      expect(host.shadowRoot!.querySelectorAll('[aria-label="y-axis tick label"]')).toHaveLength(2)
      expect(rightTicksOf(host)).toEqual(["0", "10", "20", "30", "40", "50"])
      const dots = marksOf(host).filter((mark) => mark.getAttribute("data-mark") === "1")
      expect(dots[0]!.getAttribute("aria-label")).toMatch(/^Orders -- .*:  50$/)
    })

    it("picks a chart from the kinds of the columns:  bars of totals for each category", async () => {
      const host = await drawn(markup({ data: MONTHS.map(({ region, amount }) => ({ region, amount })), magic: {} }))
      expect(marksOf(host)).toHaveLength(2)
      expect(marksOf(host)[0]!.getAttribute("aria-label")).toBe(`East:  ${(6000).toLocaleString()}`)
      expect(host.shadowRoot!.querySelector(".drawing")!.getAttribute("aria-description")).toBe(
        "A bar chart of the total of amount for each region."
      )
    })

    it("lets the description, and then the attribute, say what the chart shows", async () => {
      const host = await drawn(markup({ ...BARS, description: "Plums sold most." }))
      const drawing = host.shadowRoot!.querySelector(".drawing")!
      expect(drawing.getAttribute("aria-description")).toBe("Plums sold most.")
      host.setAttribute("description", "Mine.")
      await ElementFixture.tick()
      expect(drawing.getAttribute("aria-description")).toBe("Mine.")
    })

    it("draws once for rows that all change at once", async () => {
      const host = await drawn(markup(BARS))
      // its box measured, it may draw once more at its width
      await new Promise((resolve) => setTimeout(resolve, 50))
      const drawnAgain = vi.fn()
      host.addEventListener("ui-drawn", drawnAgain)
      host.data = [{ fruit: "Figs", sold: 3 }]
      host.data = [{ fruit: "Kiwis", sold: 5 }]
      host.data = [{ fruit: "Limes", sold: 7 }]
      await vi.waitFor(() => expect(drawnAgain).toHaveBeenCalled())
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(drawnAgain).toHaveBeenCalledOnce()
      expect(marksOf(host)[0]!.getAttribute("aria-label")).toBe("Limes:  7")
    })

    it("adds rows from a list that keeps coming", async () => {
      const host = await drawn(markup(BARS))
      let release!: () => void
      const more = new Promise<void>((resolve) => (release = resolve))
      async function* arriving() {
        yield { fruit: "Figs", sold: 3 }
        yield [
          { fruit: "Kiwis", sold: 5 },
          { fruit: "Limes", sold: 7 }
        ]
        await more
        yield { fruit: "Pears", sold: 9 }
      }
      host.data = arriving()
      await vi.waitFor(() => expect(marksOf(host)).toHaveLength(3))
      release()
      await vi.waitFor(() => expect(marksOf(host)).toHaveLength(4))
    })

    it("reads a CSV's dates in world time:  the first of January is January's", async () => {
      expect(ChartRows.of("day,n\n2025-01-01T00:00,1")[0]!.day).toEqual(new Date(Date.UTC(2025, 0, 1)))
    })
  })

  it("passes axe on every example", async () => {
    for (const html of Object.values(EXAMPLES)) {
      const host = await ElementFixture.render(html)
      const charts = [...host.querySelectorAll<DOMChartElement>("ui-chart")]
      await vi.waitFor(() => expect(charts.every((chart) => chart.svg)).toBe(true), { timeout: 10_000 })
      await expectAccessible(host)
    }
  })
})

describe("<ui-chart> drawn ahead on the page server", () => {
  afterEach(() => {
    document.querySelectorAll("script[data-spell-drawings]").forEach((table) => table.remove())
    GivenDrawings.reset()
  })

  /** `spec` drawn by Plot, as the page server's drawer does:  its stand-in colours left in. */
  async function drawnByServer(spec: Record<string, unknown>, rows: Record<string, unknown>[]): Promise<string> {
    const engine = await UIChart.engines.plot!()
    const { drawing } = await engine.draw({ spec, rows, width: 640, document, colors: ChartStandIns })
    return drawing.outerHTML
  }

  it("shows the drawing the page was given, its marks tipped, and loads no engine", async () => {
    const text = JSON.stringify(BARS)
    given({ settings: { engine: "plot", width: 640 }, text }, { markup: await drawnByServer(BARS, BARS.data) })
    const load = vi.spyOn(UIChart.engines, "plot")
    const host = await drawn(
      `<ui-chart render="server" label="Fruit"><script type="application/json">${text}</script></ui-chart>`
    )
    expect(load).not.toHaveBeenCalled()
    const marks = [...host.shadowRoot!.querySelectorAll("[data-row]")]
    expect(marks).toHaveLength(3)
    expect(marks[2]!.getAttribute("aria-label")).toBe("Plums:  1,240")
    // the stand-ins are tokens now:  one drawing for light and dark
    expect(host.svg).not.toMatch(/fill="#fe00/i)
  })

  it("takes its rows from the drawing, for a source the server read:  no fetch here", async () => {
    const spec = { marks: [{ type: "barY", x: "fruit", y: "sold" }] }
    const rowsText = "fruit,sold\nApples,42\nPears,18\n"
    const text = JSON.stringify(spec)
    const source = `${location.pathname.replace(/[^/]*$/, "")}fruit.csv`
    given(
      { settings: { engine: "plot", width: 640, source }, text },
      { markup: await drawnByServer(spec, ChartRows.of(rowsText)), data: { rowsText } }
    )
    const load = vi.spyOn(UI.sources, "load")
    const host = await drawn(
      `<ui-chart render="server" source="fruit.csv" label="Fruit"><script type="application/json">${text}</script></ui-chart>`
    )
    expect(load).not.toHaveBeenCalled()
    expect(host.rows).toEqual([
      { fruit: "Apples", sold: 42 },
      { fruit: "Pears", sold: 18 }
    ])
    expect(host.shadowRoot!.querySelectorAll("[data-row]")).toHaveLength(2)
  })

  it("draws in the page when the server has no drawing for it", async () => {
    const host = await drawn(markup(BARS, ' render="server" label="Fruit"'))
    expect(host.shadowRoot!.querySelectorAll("[data-row]")).toHaveLength(3)
    expect(host.svg).toContain("<svg")
  })
})

describe('<ui-chart engine="plotly">', () => {
  /** A figure as Python writes it:  two named traces of bars. */
  const FIGURE = {
    data: [
      { type: "bar", name: "east", x: ["Jan", "Feb"], y: [3, 7] },
      { type: "bar", name: "west", x: ["Jan", "Feb"], y: [2, 5] }
    ],
    layout: { title: { text: "Sales" } }
  }

  afterEach(() => {
    document.querySelectorAll("script[data-spell-drawings]").forEach((table) => table.remove())
    GivenDrawings.reset()
  })

  it("draws a figure, its points tipped with their trace, its rows the table's and the CSV's", async () => {
    const host = await drawn(markup(FIGURE, ' engine="plotly" label="Sales"'))
    const marks = marksOf(host)
    expect(marks).toHaveLength(4)
    expect(marks[1]!.getAttribute("aria-label")).toBe("east -- Feb:  7")
    expect(host.rows).toEqual([
      { series: "east", x: "Jan", y: 3 },
      { series: "east", x: "Feb", y: 7 },
      { series: "west", x: "Jan", y: 2 },
      { series: "west", x: "Feb", y: 5 }
    ])
    expect(host.shadowRoot!.querySelector(".drawing")!.getAttribute("aria-description")).toBe(
      "A bar chart of y for each x, and bars of y for each x."
    )
    // the stand-ins are tokens now
    expect(host.svg).not.toMatch(/#fe00|rgb\(254, 0,/i)
    expect(host.svg).toContain("var(--_ui-chart-series-2)")
  })

  it("says why it can't draw a figure Plotly's smaller build hasn't", async () => {
    const host = await drawn(markup({ data: [{ type: "heatmap", z: [[1]] }] }, ' engine="plotly" label="Heat"'))
    expect(messageOf(host)).toContain('a "heatmap" trace isn\'t one of them')
  })

  it("adds rows that keep coming in place, with Plotly's own call", async () => {
    const host = await drawn(
      markup({ data: [{ type: "scatter", name: "a", mode: "markers" }] }, ' engine="plotly" label="Live"')
    )
    const engine = await UIChart.engines.plotly!()
    const add = vi.spyOn(engine, "add")
    let release!: () => void
    const more = new Promise<void>((resolve) => (release = resolve))
    async function* arriving() {
      yield { series: "a", x: 1, y: 2 }
      await more
      yield [
        { series: "a", x: 2, y: 3 },
        { series: "a", x: 3, y: 1 }
      ]
    }
    host.data = arriving()
    await vi.waitFor(() => expect(marksOf(host)).toHaveLength(1))
    release()
    await vi.waitFor(() => expect(marksOf(host)).toHaveLength(3))
    expect(add).toHaveBeenCalled()
  })

  it("shows the page server's drawing of a figure, its points tipped, and loads no Plotly", async () => {
    const text = JSON.stringify(FIGURE)
    const engine = await UIChart.engines.plotly!()
    const { drawing } = await engine.draw({
      spec: FIGURE,
      rows: ChartRows.ownOf(FIGURE, "plotly"),
      width: 640,
      document,
      colors: ChartStandIns
    })
    given({ settings: { engine: "plotly", width: 640 }, text }, { markup: drawing.outerHTML })
    const load = vi.spyOn(UIChart.engines, "plotly")
    const host = await drawn(
      `<ui-chart engine="plotly" render="server" label="Sales"><script type="application/json">${text}</script></ui-chart>`
    )
    expect(load).not.toHaveBeenCalled()
    expect(marksOf(host)[3]!.getAttribute("aria-label")).toBe("west -- Feb:  5")
    expect(host.svg).not.toMatch(/rgb\(254, 0,/i)
  })
})

describe('<ui-chart engine="d3">', () => {
  /** The chart pages' d3 example:  a bar chart, its columns named in the description. */
  const BARS_MODULE = "/docs/examples/d3-bars.js"

  /** Its description:  the columns it draws, and its rows. */
  const FRUIT = { x: "fruit", y: "sold", data: BARS.data }

  afterEach(() => {
    document.querySelectorAll("script[data-spell-drawings]").forEach((table) => table.remove())
    GivenDrawings.reset()
  })

  it("draws with the page's module, its bars tipped with their rows, the stand-ins swapped for tokens", async () => {
    const host = await drawn(markup(FRUIT, ` engine="d3" draw="${BARS_MODULE}" label="Fruit"`))
    const marks = marksOf(host)
    expect(marks).toHaveLength(3)
    expect(marks[2]!.getAttribute("aria-label")).toBe("fruit:  Plums, sold:  1,240")
    expect(host.rows).toEqual(BARS.data)
    expect(host.svg).not.toMatch(/#fe00|rgb\(254, 0,/i)
    expect(host.svg).toContain("fill: var(--_ui-chart-series-1)")
    // the token's colour, in the page's theme:  not the stand-in
    expect(getComputedStyle(marks[0]!).fill).not.toBe("rgb(254, 0, 1)")
  })

  it("draws with no description:  the module draws the rows a script gives it", async () => {
    const host = await ElementFixture.render<DOMChartElement>(
      `<ui-chart engine="d3" draw="${BARS_MODULE}" label="Fruit"></ui-chart>`
    )
    const next = nextDraw(host)
    host.data = [{ x: "Figs", y: 3 }]
    await next
    expect(marksOf(host)).toHaveLength(1)
  })

  it("says why a module can't draw, in its message", async () => {
    const host = await drawn(markup(FRUIT, ' engine="d3" draw="/docs/examples/no-such-chart.js" label="Fruit"'))
    expect(messageOf(host)).toContain("The d3 module /docs/examples/no-such-chart.js didn't load")
    expect(host.error).toContain("didn't load")
  })

  it("shows the page server's drawing of a module, its bars tipped, and runs no module", async () => {
    const text = JSON.stringify(FRUIT)
    const engine = await UIChart.engines.d3!()
    const { drawing } = await engine.draw({
      spec: FRUIT,
      rows: FRUIT.data,
      width: 640,
      document,
      colors: ChartStandIns,
      draw: BARS_MODULE
    })
    given({ settings: { engine: "d3", width: 640, draw: BARS_MODULE }, text }, { markup: drawing.outerHTML })
    const draw = vi.spyOn(engine, "draw")
    const host = await drawn(
      `<ui-chart engine="d3" draw="${BARS_MODULE}" render="server" label="Fruit"><script type="application/json">${text}</script></ui-chart>`
    )
    expect(draw).not.toHaveBeenCalled()
    expect(marksOf(host)[0]!.getAttribute("aria-label")).toBe("fruit:  Apples, sold:  42")
    expect(host.svg).not.toMatch(/#fe00|rgb\(254, 0,/i)
  })
})
