import { core, Thing, App, Place, Chart, BarChart, h } from "@spell/core"

core.heading("Sales Charts:  where the sales are kept")
/////////////////////////////////////////////
// ## Sales Charts:  where the sales are kept
/////////////////////////////////////////////

/** One sale:  the month it was in, what it brought in, the shop's region and the year */
export class Sale extends Thing {
  /** The month's first day, as "2025-03-01" */
  // - its "month" is text
  static { this.declareProp("month", { type: "text", declaredAt: { path: "/Sales.api.spell", start: 366, end: 429 } }) }
  get month() { return this.getProp("month") }
  set month(value) { this.setProp("month", value) }

  // - its "amount" is a number
  static { this.declareProp("amount", { type: "number", declaredAt: { path: "/Sales.api.spell", start: 431, end: 455 } }) }
  get amount() { return this.getProp("amount") }
  set amount(value) { this.setProp("amount", value) }

  // - its "region" is text
  static { this.declareProp("region", { type: "text", declaredAt: { path: "/Sales.api.spell", start: 457, end: 477 } }) }
  get region() { return this.getProp("region") }
  set region(value) { this.setProp("region", value) }

  // - its "year" is a number
  static { this.declareProp("year", { type: "number", declaredAt: { path: "/Sales.api.spell", start: 479, end: 501 } }) }
  get year() { return this.getProp("year") }
  set year(value) { this.setProp("year", value) }

  static savedIn = {
    place: "@spell/examples/SalesCharts#my_sales",
    collection: "sales",
    times: ["created", "modified"]
  }

  // - it lives in my sales
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/Sales.api.spell", start: 344, end: 364 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in my sales
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/Sales.api.spell", start: 344, end: 364 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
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
// -----------
core.heading("Sales Charts")
//////////////////
// ## Sales Charts
//////////////////
// A shop's sales, drawn as charts.
// The sales are in Sales.api.spell, kept on this device;  the kinds of chart are in Charts.spell.
// Press "Add One More":  every chart redraws, as the sales are what they draw.

export class SalesChart extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  /** The first time, with no sales kept yet, two years of them */
  create() {
    return core.steps(this, function* create() {
      if (!core.isEmpty(yield core.savedThings(Sale))) return
      core.getRange(2024, 2025).forEach((year) => core.getRange(1, 12).forEach((number) => {
        this.addAmountForRegionInMonthNumberOfYear(
          12000 + number * 900,
          "east",
          number,
          year
        )
        this.addAmountForRegionInMonthNumberOfYear(
          9000 + number * 600 + (year - 2024) * 3000,
          "west",
          number,
          year
        )
        this.addAmountForRegionInMonthNumberOfYear(
          6000 + (13 - number) * 400,
          "north",
          number,
          year
        )
      }))
    })
  }

  /** A new sale, kept on this device:  its month the month's first day, as "2025-03-01" */
  addAmountForRegionInMonthNumberOfYear(
    amount,
    region,
    number,
    year
  ) {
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
    this.addAmountForRegionInMonthNumberOfYear(
      5000,
      "east",
      12,
      2025
    )
  }

  draw() {
    return h("ui-container",
      h("ui-stack",
        h("ui-stack", { direction: "horizontal", justify: "between" },
          h("ui-header", { level: "2" }, "Sales Charts"),
          core.drawAction(this, "addOneMore")
        ),
        () => core.drawLooking("", () => h("ui-stack",
          h("ui-header", { level: "3" }, "In one line"),
          () => core.whileWaiting(() => core.waitedValue(this, "draw a bar chart of the sales with the total of amount for each region", async () => core.drawChart(await core.savedThings(Sale), { marks: [{
            type: "barY",
            x: "region",
            y: "amount",
            reduce: "sum"
          }] }))),
          h("ui-header", { level: "3" }, "Picked for you"),
          () => core.whileWaiting(() => core.waitedValue(this, "draw a chart of the sales", async () => core.drawChart(await core.savedThings(Sale), { magic: { columns: [{ name: "month", kind: "category" }, { name: "amount", kind: "number" }, { name: "region", kind: "category" }, { name: "year", kind: "number" }] } }))),
          h("ui-header", { level: "3" }, "The sales report"),
          () => core.whileWaiting(() => core.waitedValue(this, "draw a sales report of the sales", async () => core.drawThing(new SalesReport({ data: await core.savedThings(Sale) })))),
          h("ui-header", { level: "3" }, "Each year's regions"),
          () => core.whileWaiting(() => core.waitedValue(this, "draw a region report of the sales where its year is 2024", async () => core.drawThing(new RegionReport({ data: await core.savedThings(Sale, { filter: { year: 2024 } }) })))),
          () => core.whileWaiting(() => core.waitedValue(this, "draw a region report of the sales where its year is 2025", async () => core.drawThing(new RegionReport({ data: await core.savedThings(Sale, { filter: { year: 2025 } }) })))),
          h("ui-header", { level: "3" }, "In a line of text"),
          h("ui-text",
            "The east, month by month ",
            () => core.whileWaiting(() => core.waitedValue(this, "draw a sparkline of the sales where its region is \"east\" with the amount of each, marking the highest and lowest", async () => core.drawSparkline(await core.savedThings(Sale, { filter: { region: "east" } }), {
              key: "amount",
              marks: "last highest lowest",
              label: "amount"
            })))
          ),
          h("ui-text",
            "The north this year, as bars ",
            () => core.whileWaiting(() => core.waitedValue(this, "draw a bar sparkline of the sales where its region is \"north\" and its year is 2025 with the amount of each", async () => core.drawSparkline(await core.savedThings(Sale, { filter: { region: "north", year: 2025 } }), {
              kind: "bars",
              key: "amount",
              marks: "last",
              label: "amount"
            })))
          )
        ), true, { failed: (error) => ["The sales couldn't be read from this device."] })
      )
    )
  }
}
export const salesCharts = new SalesChart()
core.describeAction(SalesChart, "addAmountForRegionInMonthNumberOfYear", { title: "Add Amount for Region in Month Number of Year", undoneAs: "Add Amount for Region in Month Number of Year" })
core.describeAction(SalesChart, "addOneMore", { title: "Add One More", icon: "plus", undoneAs: "Add One More" })
// -----------
if (!core.isCarryingOver) salesCharts.start()
