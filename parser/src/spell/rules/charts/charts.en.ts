/**
 * The `charts` rule module's English:  every rule's syntax and tests, in tie-break order (epic `ui-chart` P2).
 * - `charts.es.ts` registers the same classes in the same order.
 */
import { Wording } from "spell/parser/spell/rules/expressions"
import { charts } from "./charts.parser"
import { CHART_KINDS, CHART_MEASURE_EN, CHART_REDUCERS } from "./charts.shared"
import { DrawChart } from "./DrawChart"
import { DrawChartType } from "./DrawChartType"

/** A chart's title, last on its line:  `, titled "Sales"`. */
const TITLED = "(,? titled {title:text})?"

/** What a chart sentence measures, after its `with`:  a dot for each row, or a measure grouped (`CHART_MEASURE_EN`). */
const WITH_MEASURE = `(with ((dots:a dot) (for each|per) {each:identifier}|${CHART_MEASURE_EN}))?`

////////////////
// ## Word rules
////////////////

// the kinds of chart:  `bar chart`, `line chart` ...;  a plain `chart` takes its kinds from its layers (epic `ui-chart` Q17)
charts.addRule(Wording.specialize({ ruleName: "chart_kind", meanings: [...CHART_KINDS] }), {
  syntax: "((bar:bar chart)|(line:line chart)|(dot:dot chart)|(area:area chart)|(chart:chart))"
})

// how each group's rows are added up:  `the total of amount`, `the number of sales` ...
charts.addRule(Wording.specialize({ ruleName: "chart_reducer", meanings: [...CHART_REDUCERS] }), {
  syntax:
    "((sum:the total of|the sum of)|(count:the number of)|(mean:the average of)|(max:the biggest of)|(min:the smallest of))"
})

////////////////
// ## Drawing a chart
////////////////

charts.addRule(DrawChart, {
  syntax: `draw (a|an) (stacked:stacked)? (horizontal:horizontal)? {kind:chart_kind} of {rows:expression} ${WITH_MEASURE} ${TITLED}`,
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope) {
        scope.variables?.add("sales")
      },
      tests: [
        {
          title: "added up for each group",
          input: "draw a bar chart of sales with the total of amount for each month",
          js: [
            "core.drawChart(sales, { marks: [{",
            '  type: "barY",',
            '  x: "month",',
            '  y: "amount",',
            '  reduce: "sum"',
            "}] })"
          ]
        },
        {
          title: "stacked, a colour for each region, titled",
          input:
            'draw a stacked bar chart of sales with the total of amount for each month and a colour for each region, titled "Sales"',
          js: [
            "core.drawChart(sales, { marks: [{",
            '  type: "barY",',
            '  x: "month",',
            '  y: "amount",',
            '  reduce: "sum",',
            '  fill: "region"',
            '}], title: "Sales" })'
          ]
        },
        {
          title: "side by side:  a small group of bars for each month",
          input: "draw a bar chart of sales with the total of amount per month and a color for each region",
          js: [
            "core.drawChart(sales, { marks: [{",
            '  type: "barY",',
            '  fx: "month",',
            '  x: "region",',
            '  y: "amount",',
            '  reduce: "sum",',
            '  fill: "region"',
            "}] })"
          ]
        },
        {
          title: "lying down, counted",
          input: "draw a horizontal bar chart of sales with the number of sales for each region",
          js: ["core.drawChart(sales, { marks: [{", '  type: "barX",', '  y: "region",', '  reduce: "count"', "}] })"]
        },
        {
          title: "a line of averages, a colour for each region",
          input: "draw a line chart of sales with the average of amount for each month and a colour for each region",
          js: [
            "core.drawChart(sales, { marks: [{",
            '  type: "lineY",',
            '  x: "month",',
            '  y: "amount",',
            '  reduce: "mean",',
            '  stroke: "region"',
            "}] })"
          ]
        },
        {
          title: "the biggest",
          input: "draw a dot chart of sales with the biggest of amount for each region",
          js: [
            "core.drawChart(sales, { marks: [{",
            '  type: "dot",',
            '  x: "region",',
            '  y: "amount",',
            '  reduce: "max"',
            "}] })"
          ]
        },
        {
          title: "the smallest",
          input: "draw an area chart of sales with the smallest of amount for each month",
          js: [
            "core.drawChart(sales, { marks: [{",
            '  type: "areaY",',
            '  x: "month",',
            '  y: "amount",',
            '  reduce: "min"',
            "}] })"
          ]
        },
        {
          title: "nothing added up:  each row a point",
          input: "draw a line chart of sales with degrees for each day",
          js: ["core.drawChart(sales, { marks: [{", '  type: "lineY",', '  x: "day",', '  y: "degrees"', "}] })"]
        },
        { title: "the magic chart", input: "draw a chart of sales", js: "core.drawChart(sales, { magic: {} })" },
        {
          title: "magic, one dot a row",
          input: "draw a chart of sales with a dot for each sale",
          js: "core.drawChart(sales, { magic: { each: true } })"
        },
        {
          title: "magic, keeping its kind",
          input: "draw a bar chart of sales",
          js: 'core.drawChart(sales, { magic: { type: "barY" } })'
        },
        {
          title: "a plain chart that groups:  the element picks the mark",
          input: "draw a chart of sales with the total of amount for each month",
          js: ["core.drawChart(sales, { marks: [{", '  x: "month",', '  y: "amount",', '  reduce: "sum"', "}] })"]
        },
        {
          title: "refused:  stacked with nothing to pile up",
          input: "draw a stacked bar chart of sales with the total of amount for each month",
          js: '/* PARSE ERROR: Stacked bars need something to pile up:  add "and a colour for each ...", e.g. "and a colour for each region" */'
        },
        {
          title: "refused:  only bars lie down",
          input: "draw a horizontal line chart of sales with amount for each month",
          js: '/* PARSE ERROR: Only a bar chart can lie down:  "draw a horizontal bar chart of ..." */'
        }
      ]
    },
    {
      compileAs: "block",
      tests: [
        {
          title: "the rows' columns, for the magic chart, from their kind of thing",
          input: [
            "a sale is a thing",
            '\tits "month" is text',
            '\tits "amount" is a number',
            '\tits "sold" is a date',
            "shop is a page",
            '\tits "sales" is a list of sales',
            "\tto draw it",
            "\t\tdraw a chart of its sales"
          ],
          js: [
            "export class Sale extends Thing {",
            '  // - its "month" is text',
            '  static { this.declareProp("month", { type: "text" }) }',
            '  get month() { return this.getProp("month") }',
            '  set month(value) { this.setProp("month", value) }',
            "",
            '  // - its "amount" is a number',
            '  static { this.declareProp("amount", { type: "number" }) }',
            '  get amount() { return this.getProp("amount") }',
            '  set amount(value) { this.setProp("amount", value) }',
            "",
            '  // - its "sold" is a date',
            '  static { this.declareProp("sold", { type: "date" }) }',
            '  get sold() { return this.getProp("sold") }',
            '  set sold(value) { this.setProp("sold", value) }',
            "}",
            "export class Shop extends Page {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  // - its "sales" is a list of sales',
            '  static { this.declareProp("sales", { itemType: "Sale", init: () => new List({ instanceType: "Sale" }) }) }',
            '  get sales() { return this.getProp("sales") }',
            '  set sales(value) { this.setProp("sales", value) }',
            "",
            "  draw() {",
            '    return core.drawChart(this.sales, { magic: { columns: [{ name: "month", kind: "category" }, { name: "amount", kind: "number" }, { name: "sold", kind: "date" }] } })',
            "  }",
            "}",
            "export const shop = new Shop()"
          ],
          ts: [
            "export class Sale extends Thing {",
            '  // - its "month" is text',
            '  @prop({ type: "text" })',
            "  accessor month!: string",
            "",
            '  // - its "amount" is a number',
            '  @prop({ type: "number" })',
            "  accessor amount!: number",
            "",
            '  // - its "sold" is a date',
            '  @prop({ type: "date" })',
            "  accessor sold!: Date",
            "}",
            "export class Shop extends Page {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  // - its "sales" is a list of sales',
            '  @prop({ itemType: "Sale", init: () => new List<Sale>({ instanceType: "Sale" }) })',
            "  accessor sales!: List<Sale>",
            "",
            "  @drawn draw() {",
            '    return core.drawChart(this.sales, { magic: { columns: [{ name: "month", kind: "category" }, { name: "amount", kind: "number" }, { name: "sold", kind: "date" }] } })',
            "  }",
            "}",
            "",
            "/**",
            " * `<test-charts-shop>`:  a shop, drawn in its own element, e.g. by `draw the shop`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its shop's properties;  its methods call its shop's.",
            " * - What every view's element does, e.g. drawing its shop, is `SpellElement`'s.",
            " */",
            "export class ShopElement extends SpellElement<Shop> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-charts-shop", "shop", [',
            '    { name: "sales", kind: "json", description: "Its sales." }',
            "  ])",
            "}",
            "core.useElement(Shop, ShopElement)",
            "export const shop = new Shop()"
          ]
        },
        {
          title: "refused:  a column the rows don't have",
          input: [
            "a sale is a thing",
            '\tits "amount" is a number',
            "shop is a page",
            '\tits "sales" is a list of sales',
            "\tto draw it",
            "\t\tdraw a bar chart of its sales with the total of amout for each month"
          ],
          js: [
            "export class Sale extends Thing {",
            '  // - its "amount" is a number',
            '  static { this.declareProp("amount", { type: "number" }) }',
            '  get amount() { return this.getProp("amount") }',
            '  set amount(value) { this.setProp("amount", value) }',
            "}",
            "export class Shop extends Page {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  // - its "sales" is a list of sales',
            '  static { this.declareProp("sales", { itemType: "Sale", init: () => new List({ instanceType: "Sale" }) }) }',
            '  get sales() { return this.getProp("sales") }',
            '  set sales(value) { this.setProp("sales", value) }',
            "",
            "  draw() {",
            '    /* PARSE ERROR: The rows have no "amout":  name one of their fields, as in "the total of amount for each month" */',
            "  }",
            "}",
            "export const shop = new Shop()"
          ],
          ts: [
            "export class Sale extends Thing {",
            '  // - its "amount" is a number',
            '  @prop({ type: "number" })',
            "  accessor amount!: number",
            "}",
            "export class Shop extends Page {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  // - its "sales" is a list of sales',
            '  @prop({ itemType: "Sale", init: () => new List<Sale>({ instanceType: "Sale" }) })',
            "  accessor sales!: List<Sale>",
            "",
            "  @drawn draw() {",
            '    /* PARSE ERROR: The rows have no "amout":  name one of their fields, as in "the total of amount for each month" */',
            "  }",
            "}",
            "",
            "/**",
            " * `<test-charts-shop>`:  a shop, drawn in its own element, e.g. by `draw the shop`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its shop's properties;  its methods call its shop's.",
            " * - What every view's element does, e.g. drawing its shop, is `SpellElement`'s.",
            " */",
            "export class ShopElement extends SpellElement<Shop> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-charts-shop", "shop", [',
            '    { name: "sales", kind: "json", description: "Its sales." }',
            "  ])",
            "}",
            "core.useElement(Shop, ShopElement)",
            "export const shop = new Shop()"
          ]
        }
      ]
    }
  ]
})

charts.addRule(DrawChartType, {
  syntax: "draw (a|an) {chartType:type} of {rows:expression}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "a chart type, fed rows",
          input: [
            "a sales report is a bar chart",
            '\tits title is "Sales"',
            "shop is a page",
            '\tits "sales" is a list of things',
            "\tto draw it",
            "\t\tdraw a sales report of its sales"
          ],
          js: [
            "export class SalesReport extends BarChart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  get title() {",
            '    return "Sales"',
            "  }",
            "}",
            "export class Shop extends Page {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  // - its "sales" is a list of things',
            '  static { this.declareProp("sales", { itemType: "Thing", init: () => new List({ instanceType: "Thing" }) }) }',
            '  get sales() { return this.getProp("sales") }',
            '  set sales(value) { this.setProp("sales", value) }',
            "",
            "  draw() {",
            "    return core.drawThing(new SalesReport({ data: this.sales }))",
            "  }",
            "}",
            "export const shop = new Shop()"
          ],
          ts: [
            "export class SalesReport extends BarChart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  get title(): string {",
            '    return "Sales"',
            "  }",
            "}",
            "",
            "/**",
            " * `<test-charts-sales-report>`:  a sales report, drawn in its own element, e.g. by `draw the sales report`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its sales report's properties;  its methods call its sales report's.",
            " * - What every view's element does, e.g. drawing its sales report, is `SpellElement`'s.",
            " */",
            "export class SalesReportElement extends SpellElement<SalesReport> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-charts-sales-report", "sales report", [])',
            "}",
            "core.useElement(SalesReport, SalesReportElement)",
            "export class Shop extends Page {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  // - its "sales" is a list of things',
            '  @prop({ itemType: "Thing", init: () => new List<Thing>({ instanceType: "Thing" }) })',
            "  accessor sales!: List<Thing>",
            "",
            "  @drawn draw() {",
            "    return core.drawThing(new SalesReport({ data: this.sales }))",
            "  }",
            "}",
            "",
            "/**",
            " * `<test-charts-shop>`:  a shop, drawn in its own element, e.g. by `draw the shop`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its shop's properties;  its methods call its shop's.",
            " * - What every view's element does, e.g. drawing its shop, is `SpellElement`'s.",
            " */",
            "export class ShopElement extends SpellElement<Shop> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-charts-shop", "shop", [',
            '    { name: "sales", kind: "json", description: "Its sales." }',
            "  ])",
            "}",
            "core.useElement(Shop, ShopElement)",
            "export const shop = new Shop()"
          ]
        },
        {
          title: "NOT a chart:  `the` draws the rows' drawing by that name",
          input: [
            "a sales report is a chart",
            "shop is a page",
            '\tits "sales" is a list of things',
            "\tto draw it",
            "\t\tdraw the sales report of its sales"
          ],
          js: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "}",
            "export class Shop extends Page {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  // - its "sales" is a list of things',
            '  static { this.declareProp("sales", { itemType: "Thing", init: () => new List({ instanceType: "Thing" }) }) }',
            '  get sales() { return this.getProp("sales") }',
            '  set sales(value) { this.setProp("sales", value) }',
            "",
            "  draw() {",
            "    return this.sales.drawSalesReport()",
            "  }",
            "}",
            "export const shop = new Shop()"
          ],
          ts: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "}",
            "",
            "/**",
            " * `<test-charts-sales-report>`:  a sales report, drawn in its own element, e.g. by `draw the sales report`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its sales report's properties;  its methods call its sales report's.",
            " * - What every view's element does, e.g. drawing its sales report, is `SpellElement`'s.",
            " */",
            "export class SalesReportElement extends SpellElement<SalesReport> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-charts-sales-report", "sales report", [])',
            "}",
            "core.useElement(SalesReport, SalesReportElement)",
            "export class Shop extends Page {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  // - its "sales" is a list of things',
            '  @prop({ itemType: "Thing", init: () => new List<Thing>({ instanceType: "Thing" }) })',
            "  accessor sales!: List<Thing>",
            "",
            "  @drawn draw() {",
            "    return this.sales.drawSalesReport()",
            "  }",
            "}",
            "",
            "/**",
            " * `<test-charts-shop>`:  a shop, drawn in its own element, e.g. by `draw the shop`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its shop's properties;  its methods call its shop's.",
            " * - What every view's element does, e.g. drawing its shop, is `SpellElement`'s.",
            " */",
            "export class ShopElement extends SpellElement<Shop> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-charts-shop", "shop", [',
            '    { name: "sales", kind: "json", description: "Its sales." }',
            "  ])",
            "}",
            "core.useElement(Shop, ShopElement)",
            "export const shop = new Shop()"
          ]
        }
      ]
    }
  ]
})
