import { core, Thing, App, Place, Chart, BarChart, h } from "@spell/core"

export class Sale extends Thing {
  static { this.declareProp("month", { type: "text" }) }
  get month() { return this.getProp("month") }
  set month(value) { this.setProp("month", value) }

  static { this.declareProp("amount", { type: "number" }) }
  get amount() { return this.getProp("amount") }
  set amount(value) { this.setProp("amount", value) }

  static { this.declareProp("region", { type: "text" }) }
  get region() { return this.getProp("region") }
  set region(value) { this.setProp("region", value) }

  static { this.declareProp("year", { type: "number" }) }
  get year() { return this.getProp("year") }
  set year(value) { this.setProp("year", value) }

  static savedIn = {
    place: "@spell/examples/SalesCharts#my_sales",
    collection: "sales",
    times: ["created", "modified"]
  }

  static { this.declareProp("created", { type: "date" }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  static { this.declareProp("modified", { type: "date" }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class MySale extends Place {}
export const mySales = core.place(new MySale(), { name: "@spell/examples/SalesCharts#my_sales", kind: "database on this device" })

// -----------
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
export class SalesChart extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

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
