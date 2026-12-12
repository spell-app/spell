import { core, Thing, App, Place, Chart, BarChart, prop, thing, drawn } from "@spell/core"
import { E, SpellElement } from "@spell/elements"

core.heading("Sales Charts:  where the sales are kept")
/////////////////////////////////////////////
// ## Sales Charts:  where the sales are kept
/////////////////////////////////////////////

/** One sale:  the month it was in, what it brought in, the shop's region and the year */
export class Sale extends Thing {
  /** The month's first day, as "2025-03-01" */
  // - its "month" is text
  @prop({ type: "text", declaredAt: { path: "/Sales.api.spell", start: 366, end: 429 } })
  accessor month!: string

  // - its "amount" is a number
  @prop({ type: "number", declaredAt: { path: "/Sales.api.spell", start: 431, end: 455 } })
  accessor amount!: number

  // - its "region" is text
  @prop({ type: "text", declaredAt: { path: "/Sales.api.spell", start: 457, end: 477 } })
  accessor region!: string

  // - its "year" is a number
  @prop({ type: "number", declaredAt: { path: "/Sales.api.spell", start: 479, end: 501 } })
  accessor year!: number

  static savedIn = {
    place: "@spell/examples/SalesCharts#my_sales",
    collection: "sales",
    times: ["created", "modified"]
  }

  // - it lives in my sales
  @prop({ type: "date", declaredAt: { path: "/Sales.api.spell", start: 344, end: 364 } })
  accessor created!: any /* spell: type unknown */

  // - it lives in my sales
  @prop({ type: "date", declaredAt: { path: "/Sales.api.spell", start: 344, end: 364 } })
  accessor modified!: any /* spell: type unknown */
}

/**
 * On this device, in this browser's own storage:  no server is asked, and there's no sign-in.
 * A sale added here redraws every chart that draws the sales.
 */
export class MySale extends Place {}
export const mySales = core.place(new MySale(), { name: "@spell/examples/SalesCharts#my_sales", kind: "database on this device" })

// -----------
core.heading("The charts")
////////////////
// ## The charts
////////////////
// Each written once, as a kind of chart:  its lines are what every chart of that kind draws.

/** Each month's sales, a colour for each region;  its 3-month average;  and the goal */
export class SalesReport extends Chart {
  static elementTag = core.defineElement(this, "test-project")

  static chart = {
    title: "Monthly revenue",
    x: { format: "abbreviated months" },
    y: { format: "money" },
    color: { legend: true },
    marks: [{
      type: "barY",
      x: "month",
      y: "amount",
      reduce: "sum",
      fill: "region",
      fx: "year"
    }, {
      type: "lineY",
      x: "month",
      y: "amount",
      reduce: "sum",
      running: { reduce: "mean", k: 3 },
      label: "Average",
      curve: "monotone-x",
      marker: "circle",
      fx: "year"
    }, {
      type: "ruleY",
      data: [{ y: 30000 }],
      y: "y",
      strokeDasharray: "6 4",
      label: "Goal"
    }, {
      type: "text",
      data: [{ y: 30000, text: "Goal" }],
      y: "y",
      text: "text",
      frameAnchor: "right",
      textAnchor: "start",
      dx: 4,
      fill: "currentColor"
    }]
  }
}

/**
 * `<test-project-sales-report>`:  a sales report, drawn in its own element, e.g. by `draw the sales report`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its sales report's properties;  its methods call its sales report's.
 * - What every view's element does, e.g. drawing its sales report, is `SpellElement`'s.
 */
export class SalesReportElement extends SpellElement<SalesReport> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-sales-report", "sales report", [])
}
core.useElement(SalesReport, SalesReportElement)

/** Each region's sales, biggest first */
export class RegionReport extends BarChart {
  static elementTag = core.defineElement(this, "test-project")

  static chart = { x: { format: "money" }, marks: [{
    type: "barX",
    y: "region",
    x: "amount",
    reduce: "sum",
    sort: { y: "-x" }
  }, {
    type: "text",
    y: "region",
    x: "amount",
    reduce: "sum",
    text: "amount",
    dx: 8,
    textAnchor: "start",
    fill: "currentColor"
  }] }
}

/**
 * `<test-project-region-report>`:  a region report, drawn in its own element, e.g. by `draw the region report`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its region report's properties;  its methods call its region report's.
 * - What every view's element does, e.g. drawing its region report, is `SpellElement`'s.
 */
export class RegionReportElement extends SpellElement<RegionReport> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-region-report", "region report", [])
}
core.useElement(RegionReport, RegionReportElement)
// -----------
core.heading("Sales Charts")
//////////////////
// ## Sales Charts
//////////////////
// A shop's sales, drawn as charts.
// The sales are in Sales.api.spell, kept on this device;  the kinds of chart are in Charts.spell.
// Press "Add One More":  every chart redraws, as the sales are what they draw.

@thing
export class SalesChart extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  /** The first time, with no sales kept yet, two years of them */
  create(): PromiseLike<void> {
    return core.steps(this, function* create() {
      if (!core.isEmpty((yield* core.waitFor(core.savedThings(Sale))))) return
      core.getRange(2024, 2025).forEach((year) => core.getRange(1, 12).forEach((number) => {
        this.addAmountForRegionInMonthNumberOfYear(12000 + number * 900, "east", number, year)
        this.addAmountForRegionInMonthNumberOfYear(9000 + number * 600 + (year - 2024) * 3000, "west", number, year)
        this.addAmountForRegionInMonthNumberOfYear(6000 + (13 - number) * 400, "north", number, year)
      }))
    })
  }

  /** A new sale, kept on this device:  its month the month's first day, as "2025-03-01" */
  addAmountForRegionInMonthNumberOfYear(amount: number, region: string, number: number, year: number) {
    const sale = new Sale({
      year: year,
      region: region,
      amount: amount
    })
    sale.month = `${year}-${number < 10 ? "0" : ""}${number}-01`
    core.saveThing(sale)
  }

  /** One more sale, in the east, last December:  every chart redraws */
  addOneMore() {
    this.addAmountForRegionInMonthNumberOfYear(5000, "east", 12, 2025)
  }

  @drawn draw() {
    return (
      <ui-container>
        <ui-stack>
          <ui-stack direction="horizontal" justify="between">
            <ui-header level="2">Sales Charts</ui-header>
            {core.drawAction(this, "addOneMore")}
          </ui-stack>
          {core.drawLooking("", () => <ui-stack>
            <ui-header level="3">In one line</ui-header>
            {core.whileWaiting(() => core.waitedValue(this, "draw a bar chart of the sales with the total of amount for each region", async () => core.drawChart(await core.savedThings(Sale), { marks: [{
              type: "barY",
              x: "region",
              y: "amount",
              reduce: "sum"
            }] })))}
            <ui-header level="3">Picked for you</ui-header>
            {core.whileWaiting(() => core.waitedValue(this, "draw a chart of the sales", async () => core.drawChart(await core.savedThings(Sale), { magic: { columns: [{ name: "month", kind: "category" }, { name: "amount", kind: "number" }, { name: "region", kind: "category" }, { name: "year", kind: "number" }] } })))}
            <ui-header level="3">The sales report</ui-header>
            {core.whileWaiting(() => core.waitedValue(this, "draw a sales report of the sales", async () => core.drawThing(new SalesReport({ data: await core.savedThings(Sale) }))))}
            <ui-header level="3">Each year's regions</ui-header>
            {core.whileWaiting(() => core.waitedValue(this, "draw a region report of the sales where its year is 2024", async () => core.drawThing(new RegionReport({ data: await core.savedThings(Sale, { filter: { year: 2024 } }) }))))}
            {core.whileWaiting(() => core.waitedValue(this, "draw a region report of the sales where its year is 2025", async () => core.drawThing(new RegionReport({ data: await core.savedThings(Sale, { filter: { year: 2025 } }) }))))}
            <ui-header level="3">In a line of text</ui-header>
            <ui-text>
              {"The east, month by month "}
              {core.whileWaiting(() => core.waitedValue(this, "draw a sparkline of the sales where its region is \"east\" with the amount of each, marking the highest and lowest", async () => core.drawSparkline(await core.savedThings(Sale, { filter: { region: "east" } }), {
                key: "amount",
                marks: "last highest lowest",
                label: "amount"
              })))}
            </ui-text>
            <ui-text>
              {"The north this year, as bars "}
              {core.whileWaiting(() => core.waitedValue(this, "draw a bar sparkline of the sales where its region is \"north\" and its year is 2025 with the amount of each", async () => core.drawSparkline(await core.savedThings(Sale, { filter: { region: "north", year: 2025 } }), {
                kind: "bars",
                key: "amount",
                marks: "last",
                label: "amount"
              })))}
            </ui-text>
          </ui-stack>, true, { failed: (error) => <>The sales couldn't be read from this device.</> })}
        </ui-stack>
      </ui-container>
    )
  }
}

/**
 * `<test-project-app>`:  a sales chart, drawn in its own element, e.g. by `draw the sales chart`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its sales chart's properties;  its methods call its sales chart's.
 * - What every view's element does, e.g. drawing its sales chart, is `SpellElement`'s.
 */
export class SalesChartElement extends SpellElement<SalesChart> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-app", "sales chart", [])

  create() {
    return this.currentThing?.create()
  }

  addAmountForRegionInMonthNumberOfYear(amount: number, region: string, number: number, year: number) {
    return this.currentThing?.addAmountForRegionInMonthNumberOfYear(amount, region, number, year)
  }

  addOneMore() {
    return this.currentThing?.addOneMore()
  }
}
core.useElement(SalesChart, SalesChartElement)
export const salesCharts = new SalesChart()
core.describeAction(SalesChart, "addAmountForRegionInMonthNumberOfYear", { title: "Add Amount for Region in Month Number of Year", undoneAs: "Add Amount for Region in Month Number of Year" })
core.describeAction(SalesChart, "addOneMore", { title: "Add One More", icon: "plus", undoneAs: "Add One More" })
// -----------
if (!core.isCarryingOver) salesCharts.start()

// each view type's tag, for the JSX
declare module "@solidjs/web/types/jsx.js" {
  namespace JSX {
    interface IntrinsicElements {
      /** `SalesReportElement` */
      "test-project-sales-report": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
      /** `RegionReportElement` */
      "test-project-region-report": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
      /** `SalesChartElement` */
      "test-project-app": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
    }
  }
}
