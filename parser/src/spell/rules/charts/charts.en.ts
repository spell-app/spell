/**
 * The `charts` rule module's English:  every rule's syntax and tests, in tie-break order (epic `ui-chart` P2).
 * - `charts.es.ts` registers the same classes in the same order.
 */
import { SPELL_COLORS } from "spell/util"
import { Wording } from "spell/parser/spell/rules/expressions"
import { colorWordsSyntax } from "spell/parser/spell/rules/UI"
import { charts } from "./charts.parser"
import { CHART_KINDS, CHART_LAYER_MEASURE_EN, CHART_MEASURE_EN, CHART_REDUCERS } from "./charts.shared"
import {
  CHART_FORMATS,
  CHART_LOOKS,
  CHART_PARTS,
  CHART_PLACES,
  CHART_SCHEMES,
  CHART_SHOWN,
  CHART_WORDS
} from "./chartLines.shared"
import { ChartColourPair } from "./ChartColourPair"
import { ChartColourPairs } from "./ChartColourPairs"
import { ChartColoursLine } from "./ChartColoursLine"
import { ChartLayerLine } from "./ChartLayerLine"
import { ChartPanelsLine } from "./ChartPanelsLine"
import { ChartPartLine } from "./ChartPartLine"
import { ChartReferenceLine } from "./ChartReferenceLine"
import { ChartRunning } from "./ChartRunning"
import { ChartSettings } from "./ChartSettings"
import { ChartSettingsLine } from "./ChartSettingsLine"
import { ChartSettingWords } from "./ChartSettingWords"
import { ChartWordsLine } from "./ChartWordsLine"
import { DrawChart } from "./DrawChart"
import { DrawChartType } from "./DrawChartType"
import { DrawSparkline, SPARKLINE_KIND_WORDS, SPARKLINE_MARKS } from "./DrawSparkline"
import { SparklineColumn } from "./SparklineColumn"
import { SparklineSetting } from "./SparklineSetting"
import { SparklineSettings } from "./SparklineSettings"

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

// a running average or total:  `the 3-month average`, `the running total` (epic `ui-chart` Q24)
charts.addRule(Wording.specialize({ ruleName: "chart_running_kind", meanings: ["sum", "mean"] }), {
  syntax: "((sum:total)|(mean:average))"
})
charts.addRule(ChartRunning, { syntax: "the {k:number} - {step:identifier} (average|mean)" })
charts.addRule(ChartRunning, { syntax: "the running {which:chart_running_kind}" })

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
            '  static chart = { magic: { type: "barY" }, title: "Sales" }',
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
            '  static chart = { magic: { type: "barY" }, title: "Sales" }',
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

////////////////
// ## The lines under a chart (chunk C)
////////////////

// the marks a layer draws:  `bars`, `a line`, `dots`, `an area`
charts.addRule(Wording.specialize({ ruleName: "chart_mark", meanings: ["bar", "line", "dot", "area"] }), {
  syntax: "((bar:bars)|(line:line|lines)|(dot:dots)|(area:area|areas))"
})

// a look, after `is`:  `dashed`, `smooth`, `on a log scale` ...
charts.addRule(Wording.specialize({ ruleName: "chart_look", meanings: [...CHART_LOOKS] }), {
  syntax:
    "((dashed:dashed)|(dotted:dotted)|(thick:thick)|(smooth:smooth)|(sorted_biggest_first:sorted biggest first)|(sorted_smallest_first:sorted smallest first)|(log:on a log scale)|(reversed:reversed))"
})

// what's shown, after `shows`:  `dots`, `the values`, `grid lines`, `the legend` ...
charts.addRule(Wording.specialize({ ruleName: "chart_shown", meanings: [...CHART_SHOWN] }), {
  syntax:
    "((dots:dots)|(values:the values|values)|(totals:the totals|totals)|(grid_lines:grid lines)|(legend:the legend|legend|a legend)|(x_axis:the x axis|x axis|an x axis)|(y_axis:the y axis|y axis|a y axis))"
})

// which axis:  `right`, `left`
charts.addRule(Wording.specialize({ ruleName: "chart_side", meanings: ["right", "left"] }), {
  syntax: "((right:right)|(left:left))"
})

// a fixed colour:  Spell's colour words, as `notify ... in red` has them
charts.addRule(Wording.specialize({ ruleName: "chart_colour", meanings: [...SPELL_COLORS] }), {
  syntax: colorWordsSyntax("en")
})

// one setting in a list, its verb said or carried
charts.addRule(ChartSettingWords, { syntax: "(verb:is|are)? (negated:not)? {look:chart_look}" })
charts.addRule(ChartSettingWords, { syntax: "(verb:is)? (full:stacked to) {percent:number} %" })
charts.addRule(ChartSettingWords, { syntax: "(verb:is)? in {colour:chart_colour}" })
charts.addRule(ChartSettingWords, { syntax: "(verb:is)? titled {title:text}" })
charts.addRule(ChartSettingWords, { syntax: "(verb:is)? on the {side:chart_side} axis" })
charts.addRule(ChartSettingWords, { syntax: "(verb:uses) the {side:chart_side} axis" })
charts.addRule(ChartSettingWords, { syntax: "(verb:shows)? (negated:no)? {shown:chart_shown}" })
charts.addRule(ChartSettingWords, {
  syntax: "(verb:goes)? from {from:number} to {to:number} (in steps of {step:number})?"
})
charts.addRule(ChartSettings, { syntax: "[{chart_setting_words} (,|and)]" })

// the parts of a chart its `its ...` lines name
charts.addRule(Wording.specialize({ ruleName: "chart_part", meanings: [...CHART_PARTS] }), {
  syntax: "((x_axis:x axis)|(y_axis:y axis)|(right_axis:right axis)|(legend:legend))"
})
charts.addRule(Wording.specialize({ ruleName: "chart_format", meanings: [...CHART_FORMATS] }), {
  syntax:
    "((money:money)|(thousands:thousands)|(percents:percents|percentages)|(abbreviated_months:abbreviated months)|(months_and_years:months and years)|(quarters:quarters))"
})
charts.addRule(Wording.specialize({ ruleName: "chart_place", meanings: [...CHART_PLACES] }), {
  syntax: "((top:top)|(bottom:bottom)|(left:left)|(right:right))"
})
charts.addRule(Wording.specialize({ ruleName: "chart_scheme", meanings: [...CHART_SCHEMES] }), {
  syntax: "((blues:blues)|(greens:greens)|(reds:reds)|(warm:warm)|(cool:cool)|(rdbu:red to blue)|(rdylgn:red to green))"
})
charts.addRule(Wording.specialize({ ruleName: "chart_words", meanings: [...CHART_WORDS] }), {
  syntax: "((title:title)|(subtitle:subtitle)|(note:note)|(source:source)|(description:description))"
})
charts.addRule(ChartColourPair, { syntax: "{value:identifier} in {colour:chart_colour}" })
charts.addRule(ChartColourPairs, { syntax: "[{chart_colour_pair} (,|and)]" })

charts.addRule(ChartLayerLine, {
  syntax: `(stacked:stacked)? (horizontal:horizontal)? (a|an)? (dashed:dashed)? {mark:chart_mark} with ${CHART_LAYER_MEASURE_EN} (, {settings:chart_settings})? {with_nested_statements}?`,
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "the detailed chart's layers:  stacked bars, then a line taking their grouping and their amount",
          input: [
            "a sales report is a chart",
            "\tstacked bars with the total of amount for each month and a colour for each region",
            '\ta line with the 3-month average, in black, titled "Average"',
            "\t\tit is dashed, smooth, shows dots and uses the right axis"
          ],
          js: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum",',
            '    fill: "region"',
            "  }, {",
            '    type: "lineY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum",',
            '    running: { reduce: "mean", k: 3 },',
            '    stroke: "black",',
            '    label: "Average",',
            '    strokeDasharray: "6 4",',
            '    curve: "monotone-x",',
            '    marker: "circle",',
            '    axis: "right"',
            "  }] }",
            "}"
          ],
          ts: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum",',
            '    fill: "region"',
            "  }, {",
            '    type: "lineY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum",',
            '    running: { reduce: "mean", k: 3 },',
            '    stroke: "black",',
            '    label: "Average",',
            '    strokeDasharray: "6 4",',
            '    curve: "monotone-x",',
            '    marker: "circle",',
            '    axis: "right"',
            "  }] }",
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
            "core.useElement(SalesReport, SalesReportElement)"
          ]
        },
        {
          title: "any number of settings after commas",
          input: [
            "a sales report is a chart",
            '\ta dashed line with the running total of amount for each month, thick, smooth, shows dots, in blue, on the right axis, titled "Total"'
          ],
          js: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "lineY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum",',
            '    running: { reduce: "sum" },',
            '    strokeDasharray: "6 4",',
            "    strokeWidth: 3,",
            '    curve: "monotone-x",',
            '    marker: "circle",',
            '    stroke: "blue",',
            '    axis: "right",',
            '    label: "Total"',
            "  }] }",
            "}"
          ],
          ts: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "lineY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum",',
            '    running: { reduce: "sum" },',
            '    strokeDasharray: "6 4",',
            "    strokeWidth: 3,",
            '    curve: "monotone-x",',
            '    marker: "circle",',
            '    stroke: "blue",',
            '    axis: "right",',
            '    label: "Total"',
            "  }] }",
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
            "core.useElement(SalesReport, SalesReportElement)"
          ]
        },
        {
          title: "lying down, sorted, with its values",
          input: [
            "a sales report is a chart",
            "\thorizontal bars with the number of sales for each region, sorted biggest first, shows the values"
          ],
          js: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barX",',
            '    y: "region",',
            '    reduce: "count",',
            '    sort: { y: "-x" }',
            "  }, {",
            '    type: "text",',
            '    y: "region",',
            '    reduce: "count",',
            '    text: "count",',
            "    dx: 8,",
            '    textAnchor: "start",',
            '    fill: "currentColor"',
            "  }] }",
            "}"
          ],
          ts: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barX",',
            '    y: "region",',
            '    reduce: "count",',
            '    sort: { y: "-x" }',
            "  }, {",
            '    type: "text",',
            '    y: "region",',
            '    reduce: "count",',
            '    text: "count",',
            "    dx: 8,",
            '    textAnchor: "start",',
            '    fill: "currentColor"',
            "  }] }",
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
            "core.useElement(SalesReport, SalesReportElement)"
          ]
        },
        {
          title: "stacked to 100%, with the totals",
          input: [
            "a sales report is a chart",
            "\tstacked bars with the total of amount for each month and a colour for each region",
            "\t\tit is stacked to 100% and shows the totals"
          ],
          js: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum",',
            '    fill: "region",',
            '    offset: "normalize"',
            "  }, {",
            '    type: "text",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum",',
            '    text: "amount",',
            "    dy: -8,",
            '    fill: "currentColor"',
            "  }] }",
            "}"
          ],
          ts: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum",',
            '    fill: "region",',
            '    offset: "normalize"',
            "  }, {",
            '    type: "text",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum",',
            '    text: "amount",',
            "    dy: -8,",
            '    fill: "currentColor"',
            "  }] }",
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
            "core.useElement(SalesReport, SalesReportElement)"
          ]
        },
        {
          title: "dots and an area",
          input: [
            "a sales report is a chart",
            "\tan area with the total of amount for each month",
            "\tdots with the biggest of amount"
          ],
          js: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "areaY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum"',
            "  }, {",
            '    type: "dot",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "max"',
            "  }] }",
            "}"
          ],
          ts: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "areaY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum"',
            "  }, {",
            '    type: "dot",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "max"',
            "  }] }",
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
            "core.useElement(SalesReport, SalesReportElement)"
          ]
        },
        {
          title: "a dash before a line reads the same",
          input: ["a sales report is a chart", "\t- bars with the total of amount for each month"],
          js: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum"',
            "  }] }",
            "}"
          ],
          ts: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum"',
            "  }] }",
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
            "core.useElement(SalesReport, SalesReportElement)"
          ]
        },
        {
          title: "refused:  stacked with nothing to pile up",
          input: ["a sales report is a chart", "\tstacked bars with the total of amount for each month"],
          js: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "}",
            '/* PARSE ERROR: Stacked bars need something to pile up:  add "and a colour for each ...", e.g. "and a colour for each region" */'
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
            '/* PARSE ERROR: Stacked bars need something to pile up:  add "and a colour for each ...", e.g. "and a colour for each region" */'
          ]
        },
        {
          title: "refused:  an axis' setting under a layer",
          input: [
            "a sales report is a chart",
            "\tbars with the total of amount for each month",
            "\t\tit is on a log scale"
          ],
          js: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum"',
            "  }] }",
            "}",
            '/* PARSE ERROR: A chart\'s "is on a log scale" doesn\'t go here:  it goes under an axis, such as "its y axis" */'
          ],
          ts: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum"',
            "  }] }",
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
            '/* PARSE ERROR: A chart\'s "is on a log scale" doesn\'t go here:  it goes under an axis, such as "its y axis" */'
          ]
        },
        {
          title: "warned:  not belongs to its own item",
          input: [
            "a sales report is a chart",
            "\ta line with the total of amount for each month",
            "\t\tit is not dashed, smooth"
          ],
          js: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "lineY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum",',
            '    curve: "monotone-x"',
            "  }] }",
            "}"
          ],
          ts: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "lineY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum",',
            '    curve: "monotone-x"',
            "  }] }",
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
            "core.useElement(SalesReport, SalesReportElement)"
          ]
        },
        {
          title: "refused:  an its setting inside a list",
          input: [
            "a sales report is a chart",
            "\ta line with the total of amount for each month",
            "\t\tit is dashed and its y axis shows money"
          ],
          js: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "lineY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum"',
            "  }] }",
            "}",
            '/* PARSE ERROR: An "its ..." setting goes on a line of its own:  its words run to the end of the line, so a list can\'t hold it */'
          ],
          ts: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "lineY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum"',
            "  }] }",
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
            '/* PARSE ERROR: An "its ..." setting goes on a line of its own:  its words run to the end of the line, so a list can\'t hold it */'
          ]
        },
        {
          title: "NOT a chart line:  it has dots still declares a property",
          input: ["a sales report is a chart", '\tit has a "dots"', "\ta line with the total of amount for each month"],
          js: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  // - it has a "dots"',
            '  get dots() { return this.getProp("dots") }',
            '  set dots(value) { this.setProp("dots", value) }',
            "",
            "  static chart = { marks: [{",
            '    type: "lineY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum"',
            "  }] }",
            "}"
          ],
          ts: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  // - it has a "dots"',
            "  @prop() accessor dots!: any /* spell: type unknown */",
            "",
            "  static chart = { marks: [{",
            '    type: "lineY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum"',
            "  }] }",
            "}",
            "",
            "/**",
            " * `<test-charts-sales-report>`:  a sales report, drawn in its own element, e.g. by `draw the sales report`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its sales report's properties;  its methods call its sales report's.",
            " * - What every view's element does, e.g. drawing its sales report, is `SpellElement`'s.",
            " */",
            "export class SalesReportElement extends SpellElement<SalesReport> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-charts-sales-report", "sales report", [',
            '    { name: "dots", kind: "string", description: "Its dots." }',
            "  ])",
            "}",
            "core.useElement(SalesReport, SalesReportElement)"
          ]
        },
        {
          title: "NOT a chart line outside a chart",
          input: ["a sale is a thing", '\tits "amount" is a number', '\tits "title" is text', '\tits title is "Sale"'],
          js: [
            "export class Sale extends Thing {",
            '  // - its "amount" is a number',
            '  static { this.declareProp("amount", { type: "number" }) }',
            '  get amount() { return this.getProp("amount") }',
            '  set amount(value) { this.setProp("amount", value) }',
            "",
            '  // - its "title" is text',
            '  static { this.declareProp("title", { type: "text" }) }',
            '  get title() { return this.getProp("title") }',
            '  set title(value) { this.setProp("title", value) }',
            "",
            "  get title() {",
            '    return "Sale"',
            "  }",
            "}"
          ],
          ts: [
            "export class Sale extends Thing {",
            '  // - its "amount" is a number',
            '  @prop({ type: "number" })',
            "  accessor amount!: number",
            "",
            '  // - its "title" is text',
            '  @prop({ type: "text" })',
            "  accessor title!: string",
            "",
            "  get title() {",
            '    return "Sale"',
            "  }",
            "}"
          ]
        }
      ]
    }
  ]
})

charts.addRule(ChartReferenceLine, {
  syntax: "(a|an) (dashed:dashed)? line at {at:number} (, {settings:chart_settings})? {with_nested_statements}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "a goal line, its name at its end",
          input: [
            "a sales report is a chart",
            "\tbars with the total of amount for each month",
            '\ta dashed line at 300000, titled "Goal"'
          ],
          js: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum"',
            "  }, {",
            '    type: "ruleY",',
            "    data: [{ y: 300000 }],",
            '    y: "y",',
            '    strokeDasharray: "6 4",',
            '    label: "Goal"',
            "  }, {",
            '    type: "text",',
            '    data: [{ y: 300000, text: "Goal" }],',
            '    y: "y",',
            '    text: "text",',
            '    frameAnchor: "right",',
            '    textAnchor: "start",',
            "    dx: 4,",
            '    fill: "currentColor"',
            "  }] }",
            "}"
          ],
          ts: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum"',
            "  }, {",
            '    type: "ruleY",',
            "    data: [{ y: 300000 }],",
            '    y: "y",',
            '    strokeDasharray: "6 4",',
            '    label: "Goal"',
            "  }, {",
            '    type: "text",',
            '    data: [{ y: 300000, text: "Goal" }],',
            '    y: "y",',
            '    text: "text",',
            '    frameAnchor: "right",',
            '    textAnchor: "start",',
            "    dx: 4,",
            '    fill: "currentColor"',
            "  }] }",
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
            "core.useElement(SalesReport, SalesReportElement)"
          ]
        },
        {
          title: "its settings under it",
          input: [
            "a sales report is a chart",
            "\tbars with the total of amount for each month",
            "\ta line at 100",
            '\t\tit is dotted, in red and titled "Floor"'
          ],
          js: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum"',
            "  }, {",
            '    type: "ruleY",',
            "    data: [{ y: 100 }],",
            '    y: "y",',
            '    strokeDasharray: "1 3",',
            '    strokeLinecap: "round",',
            '    stroke: "red",',
            '    label: "Floor"',
            "  }, {",
            '    type: "text",',
            '    data: [{ y: 100, text: "Floor" }],',
            '    y: "y",',
            '    text: "text",',
            '    frameAnchor: "right",',
            '    textAnchor: "start",',
            "    dx: 4,",
            '    fill: "red"',
            "  }] }",
            "}"
          ],
          ts: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barY",',
            '    x: "month",',
            '    y: "amount",',
            '    reduce: "sum"',
            "  }, {",
            '    type: "ruleY",',
            "    data: [{ y: 100 }],",
            '    y: "y",',
            '    strokeDasharray: "1 3",',
            '    strokeLinecap: "round",',
            '    stroke: "red",',
            '    label: "Floor"',
            "  }, {",
            '    type: "text",',
            '    data: [{ y: 100, text: "Floor" }],',
            '    y: "y",',
            '    text: "text",',
            '    frameAnchor: "right",',
            '    textAnchor: "start",',
            "    dx: 4,",
            '    fill: "red"',
            "  }] }",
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
            "core.useElement(SalesReport, SalesReportElement)"
          ]
        }
      ]
    }
  ]
})

charts.addRule(ChartReferenceLine, {
  syntax: "(a|an) band from {from:number} to {to:number} (, {settings:chart_settings})? {with_nested_statements}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "a band",
          input: [
            "a sales report is a chart",
            "\ta line with degrees for each day",
            '\ta band from 50 to 80, titled "Normal"'
          ],
          js: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "lineY",',
            '    x: "day",',
            '    y: "degrees"',
            "  }, {",
            '    type: "rectY",',
            "    data: [{ y1: 50, y2: 80 }],",
            '    y1: "y1",',
            '    y2: "y2",',
            "    fillOpacity: 0.15,",
            '    label: "Normal"',
            "  }, {",
            '    type: "text",',
            '    data: [{ y: 80, text: "Normal" }],',
            '    y: "y",',
            '    text: "text",',
            '    frameAnchor: "right",',
            '    textAnchor: "start",',
            "    dx: 4,",
            '    fill: "currentColor"',
            "  }] }",
            "}"
          ],
          ts: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "lineY",',
            '    x: "day",',
            '    y: "degrees"',
            "  }, {",
            '    type: "rectY",',
            "    data: [{ y1: 50, y2: 80 }],",
            '    y1: "y1",',
            '    y2: "y2",',
            "    fillOpacity: 0.15,",
            '    label: "Normal"',
            "  }, {",
            '    type: "text",',
            '    data: [{ y: 80, text: "Normal" }],',
            '    y: "y",',
            '    text: "text",',
            '    frameAnchor: "right",',
            '    textAnchor: "start",',
            "    dx: 4,",
            '    fill: "currentColor"',
            "  }] }",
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
            "core.useElement(SalesReport, SalesReportElement)"
          ]
        }
      ]
    }
  ]
})

charts.addRule(ChartSettingsLine, {
  syntax: "it {settings:chart_settings}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "the chart's own:  no legend, no x axis",
          input: ["a sales report is a bar chart", "\tit shows no legend and no x axis"],
          js: [
            "export class SalesReport extends BarChart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            '    magic: { type: "barY" },',
            "    color: { legend: false },",
            "    x: { axis: false }",
            "  }",
            "}"
          ],
          ts: [
            "export class SalesReport extends BarChart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            '    magic: { type: "barY" },',
            "    color: { legend: false },",
            "    x: { axis: false }",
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
            "core.useElement(SalesReport, SalesReportElement)"
          ]
        }
      ]
    }
  ]
})

charts.addRule(ChartPartLine, {
  syntax:
    "its {part:chart_part} (shows ({decimals:number} (decimal|decimals)|{format:chart_format})|is at the {place:chart_place})? {with_nested_statements}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "a part's value and the lines under it",
          input: [
            "a sales report is a chart",
            "\tbars with the total of amount for each month",
            "\tits x axis shows abbreviated months",
            "\t\tits labels are tilted",
            "\tits y axis shows money",
            '\t\tits title is "Revenue"',
            "\t\tit goes from 0 to 400000 in steps of 100000 and shows grid lines",
            "\tits legend is at the bottom",
            '\t\tits title is "Region"'
          ],
          js: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            '    x: { format: "abbreviated months", tickRotate: -45 },',
            "    y: {",
            '      format: "money",',
            '      label: "Revenue",',
            "      domain: [0, 400000],",
            "      ticks: [0, 100000, 200000, 300000, 400000],",
            "      grid: true",
            "    },",
            '    legend: { at: "bottom" },',
            '    color: { legend: true, label: "Region" },',
            "    marks: [{",
            '      type: "barY",',
            '      x: "month",',
            '      y: "amount",',
            '      reduce: "sum"',
            "    }]",
            "  }",
            "}"
          ],
          ts: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            '    x: { format: "abbreviated months", tickRotate: -45 },',
            "    y: {",
            '      format: "money",',
            '      label: "Revenue",',
            "      domain: [0, 400000],",
            "      ticks: [0, 100000, 200000, 300000, 400000],",
            "      grid: true",
            "    },",
            '    legend: { at: "bottom" },',
            '    color: { legend: true, label: "Region" },',
            "    marks: [{",
            '      type: "barY",',
            '      x: "month",',
            '      y: "amount",',
            '      reduce: "sum"',
            "    }]",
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
            "core.useElement(SalesReport, SalesReportElement)"
          ]
        },
        {
          title: "a part alone, everything under it;  the right axis",
          input: [
            "a sales report is a chart",
            "\tbars with the total of amount for each month",
            "\ta line with the average of orders, on the right axis",
            "\tits y axis",
            "\t\tit is on a log scale",
            "\tits right axis shows 1 decimal",
            '\t\tits title is "Orders"'
          ],
          js: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            '    y: { type: "log" },',
            '    yRight: { format: "1 decimal", label: "Orders" },',
            "    marks: [{",
            '      type: "barY",',
            '      x: "month",',
            '      y: "amount",',
            '      reduce: "sum"',
            "    }, {",
            '      type: "lineY",',
            '      x: "month",',
            '      y: "orders",',
            '      reduce: "mean",',
            '      axis: "right"',
            "    }]",
            "  }",
            "}"
          ],
          ts: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            '    y: { type: "log" },',
            '    yRight: { format: "1 decimal", label: "Orders" },',
            "    marks: [{",
            '      type: "barY",',
            '      x: "month",',
            '      y: "amount",',
            '      reduce: "sum"',
            "    }, {",
            '      type: "lineY",',
            '      x: "month",',
            '      y: "orders",',
            '      reduce: "mean",',
            '      axis: "right"',
            "    }]",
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
            "core.useElement(SalesReport, SalesReportElement)"
          ]
        },
        {
          title: "no layers:  the magic chart, keeping its kind, with its parts' settings",
          input: ["a sales report is a bar chart", "\tits y axis shows thousands", "\tits x axis is at the top"],
          js: [
            "export class SalesReport extends BarChart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            '    magic: { type: "barY" },',
            '    y: { format: "thousands" },',
            '    x: { axis: "top" }',
            "  }",
            "}"
          ],
          ts: [
            "export class SalesReport extends BarChart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            '    magic: { type: "barY" },',
            '    y: { format: "thousands" },',
            '    x: { axis: "top" }',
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
            "core.useElement(SalesReport, SalesReportElement)"
          ]
        }
      ]
    }
  ]
})

charts.addRule(ChartWordsLine, {
  syntax: "its {words:chart_words} is {value:text}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "the words around it:  defaults each chart may change, not getters",
          input: [
            "a sales report is a chart",
            '\tits title is "Monthly revenue"',
            '\tits subtitle is "Each region\'s sales"',
            '\tits note is "Before tax"',
            '\tits source is "Finance"',
            '\tits description is "Sales by month"'
          ],
          js: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            "    magic: {},",
            '    title: "Monthly revenue",',
            '    subtitle: "Each region\'s sales",',
            '    note: "Before tax",',
            '    source: "Finance",',
            '    description: "Sales by month"',
            "  }",
            "}"
          ],
          ts: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            "    magic: {},",
            '    title: "Monthly revenue",',
            '    subtitle: "Each region\'s sales",',
            '    note: "Before tax",',
            '    source: "Finance",',
            '    description: "Sales by month"',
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
            "core.useElement(SalesReport, SalesReportElement)"
          ]
        }
      ]
    }
  ]
})

charts.addRule(ChartWordsLine, { syntax: "its labels are (tilted:tilted)" })

charts.addRule(ChartColoursLine, {
  syntax: "its (colours|colors) are ({scheme:chart_scheme}|{pairs:chart_colour_pairs})",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "a scheme",
          input: ["a sales report is a bar chart", "\tits colours are red to blue"],
          js: [
            "export class SalesReport extends BarChart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  static chart = { magic: { type: "barY" }, color: { scheme: "rdbu" } }',
            "}"
          ],
          ts: [
            "export class SalesReport extends BarChart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  static chart = { magic: { type: "barY" }, color: { scheme: "rdbu" } }',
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
            "core.useElement(SalesReport, SalesReportElement)"
          ]
        },
        {
          title: "each value's colour",
          input: ["a sales report is a bar chart", "\tits colors are east in blue, west in orange and north in grey"],
          js: [
            "export class SalesReport extends BarChart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  static chart = { magic: { type: "barY" }, color: { domain: ["east", "west", "north"], range: ["blue", "orange", "grey"] } }',
            "}"
          ],
          ts: [
            "export class SalesReport extends BarChart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  static chart = { magic: { type: "barY" }, color: { domain: ["east", "west", "north"], range: ["blue", "orange", "grey"] } }',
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
            "core.useElement(SalesReport, SalesReportElement)"
          ]
        }
      ]
    }
  ]
})

charts.addRule(ChartPanelsLine, {
  syntax: "one chart (for each|per) {across:identifier} (and {down:identifier})?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "the detailed chart, whole",
          input: [
            "a sales report is a chart",
            '\tits title is "Monthly revenue"',
            "\tstacked bars with the total of amount for each month and a colour for each region",
            '\ta line with the 3-month average for each month, titled "Average"',
            "\t\tit is smooth and shows dots",
            '\ta dashed line at 300000, titled "Goal"',
            "\tits y axis shows money",
            "\tits legend is at the top",
            "\tone chart for each year"
          ],
          js: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            '    title: "Monthly revenue",',
            '    y: { format: "money" },',
            "    color: { legend: true },",
            "    marks: [{",
            '      type: "barY",',
            '      x: "month",',
            '      y: "amount",',
            '      reduce: "sum",',
            '      fill: "region",',
            '      fx: "year"',
            "    }, {",
            '      type: "lineY",',
            '      x: "month",',
            '      y: "amount",',
            '      reduce: "sum",',
            '      running: { reduce: "mean", k: 3 },',
            '      label: "Average",',
            '      curve: "monotone-x",',
            '      marker: "circle",',
            '      fx: "year"',
            "    }, {",
            '      type: "ruleY",',
            "      data: [{ y: 300000 }],",
            '      y: "y",',
            '      strokeDasharray: "6 4",',
            '      label: "Goal"',
            "    }, {",
            '      type: "text",',
            '      data: [{ y: 300000, text: "Goal" }],',
            '      y: "y",',
            '      text: "text",',
            '      frameAnchor: "right",',
            '      textAnchor: "start",',
            "      dx: 4,",
            '      fill: "currentColor"',
            "    }]",
            "  }",
            "}"
          ],
          ts: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            '    title: "Monthly revenue",',
            '    y: { format: "money" },',
            "    color: { legend: true },",
            "    marks: [{",
            '      type: "barY",',
            '      x: "month",',
            '      y: "amount",',
            '      reduce: "sum",',
            '      fill: "region",',
            '      fx: "year"',
            "    }, {",
            '      type: "lineY",',
            '      x: "month",',
            '      y: "amount",',
            '      reduce: "sum",',
            '      running: { reduce: "mean", k: 3 },',
            '      label: "Average",',
            '      curve: "monotone-x",',
            '      marker: "circle",',
            '      fx: "year"',
            "    }, {",
            '      type: "ruleY",',
            "      data: [{ y: 300000 }],",
            '      y: "y",',
            '      strokeDasharray: "6 4",',
            '      label: "Goal"',
            "    }, {",
            '      type: "text",',
            '      data: [{ y: 300000, text: "Goal" }],',
            '      y: "y",',
            '      text: "text",',
            '      frameAnchor: "right",',
            '      textAnchor: "start",',
            "      dx: 4,",
            '      fill: "currentColor"',
            "    }]",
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
            "core.useElement(SalesReport, SalesReportElement)"
          ]
        },
        {
          title: "across and down",
          input: [
            "a sales report is a chart",
            "\tdots with amount for each day",
            "\tone chart for each year and region"
          ],
          js: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "dot",',
            '    x: "day",',
            '    y: "amount",',
            '    fx: "year",',
            '    fy: "region"',
            "  }] }",
            "}"
          ],
          ts: [
            "export class SalesReport extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "dot",',
            '    x: "day",',
            '    y: "amount",',
            '    fx: "year",',
            '    fy: "region"',
            "  }] }",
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
            "core.useElement(SalesReport, SalesReportElement)"
          ]
        }
      ]
    }
  ]
})

////////////////
// ## Sparklines (epic `ui-chart` P3)
////////////////

// the kinds of sparkline:  a line, bars, or win and loss
charts.addRule(Wording.specialize({ ruleName: "sparkline_kind", meanings: [...SPARKLINE_KIND_WORDS] }), {
  syntax: "((bars:bar sparkline)|(wins:win and loss sparkline|win-loss sparkline)|(line:line sparkline|sparkline))"
})

// the points a sparkline marks:  `the highest`, `lowest` ...
charts.addRule(Wording.specialize({ ruleName: "sparkline_mark", meanings: [...SPARKLINE_MARKS] }), {
  syntax: "((first:first)|(last:last)|(highest:highest)|(lowest:lowest))"
})

// `marking the highest and lowest`:  `lowest` its own item, `marking` carried from the one before
charts.addRule(SparklineSetting, { syntax: "marking the? {mark:sparkline_mark}" })
charts.addRule(SparklineSetting, { syntax: "the? {mark:sparkline_mark}" })
charts.addRule(SparklineSetting, { syntax: "with (last:its last value)" })
charts.addRule(SparklineSetting, { syntax: "with a normal range from {low:number} to {high:number}" })
charts.addRule(SparklineSetting, { syntax: "(zero:starting at zero)" })
charts.addRule(SparklineSettings, { syntax: "[{sparkline_setting} (,|and)]" })

charts.addRule(DrawSparkline, {
  syntax:
    "draw (a|an) {kind:sparkline_kind} of {values:expression} (with the {key:identifier} of each)? (,? {settings:sparkline_settings})?",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope) {
        scope.variables?.add("visits")
        scope.variables?.add("scores")
      },
      tests: [
        {
          title: "a list of numbers, its last value marked",
          input: "draw a sparkline of visits",
          js: 'core.drawSparkline(visits, { marks: "last", label: "visits" })'
        },
        {
          title: "bars",
          input: "draw a bar sparkline of visits",
          js: ["core.drawSparkline(visits, {", '  kind: "bars",', '  marks: "last",', '  label: "visits"', "})"]
        },
        {
          title: "win and loss",
          input: "draw a win and loss sparkline of scores",
          js: ["core.drawSparkline(scores, {", '  kind: "win-loss",', '  marks: "last",', '  label: "scores"', "})"]
        },
        {
          title: "the highest and lowest marked:  every point that ties",
          input: "draw a sparkline of visits marking the highest and lowest",
          js: 'core.drawSparkline(visits, { marks: "last highest lowest", label: "visits" })'
        },
        {
          title: "the first and last",
          input: "draw a sparkline of visits marking the first and last",
          js: 'core.drawSparkline(visits, { marks: "last first", label: "visits" })'
        },
        {
          title: "with its last value:  the dot and the number, as Tufte does",
          input: "draw a sparkline of visits with its last value",
          js: 'core.drawSparkline(visits, { marks: "last", label: "visits" })'
        },
        {
          title: "a normal range, shaded",
          input: "draw a sparkline of visits with a normal range from 20 to 40",
          js: 'core.drawSparkline(visits, {\n  marks: "last",\n  normalRange: "20 40",\n  label: "visits"\n})'
        },
        {
          title: "starting at zero",
          input: "draw a sparkline of visits starting at zero",
          js: 'core.drawSparkline(visits, {\n  marks: "last",\n  range: "zero",\n  label: "visits"\n})'
        },
        {
          title: "several settings, a list",
          input:
            "draw a sparkline of visits marking the highest and lowest, with a normal range from 20 to 40 and starting at zero",
          js: [
            "core.drawSparkline(visits, {",
            '  marks: "last highest lowest",',
            '  normalRange: "20 40",',
            '  range: "zero",',
            '  label: "visits"',
            "})"
          ]
        },
        {
          title: "the line's own words:  NOT a drawing called sparkline",
          input: "draw the sparkline of visits",
          js: "core.drawThing(visits.sparkline)"
        }
      ]
    },
    {
      compileAs: "block",
      tests: [
        {
          title: "one number from each of many things (Q12 B)",
          input: [
            "a post is a thing",
            '\tits "visits" is a number',
            '\tits "weekly visits" is a list of numbers',
            "blog is a page",
            '\tits "posts" is a list of posts',
            "\tto draw it",
            "\t\tdraw a sparkline of its posts with the visits of each"
          ],
          js: [
            "export class Post extends Thing {",
            '  // - its "visits" is a number',
            '  static { this.declareProp("visits", { type: "number" }) }',
            '  get visits() { return this.getProp("visits") }',
            '  set visits(value) { this.setProp("visits", value) }',
            "",
            '  // - its "weekly visits" is a list of numbers',
            '  static { this.declareProp("weeklyVisits", { itemType: "number", init: () => new List({ instanceType: "number" }) }) }',
            '  get weeklyVisits() { return this.getProp("weeklyVisits") }',
            '  set weeklyVisits(value) { this.setProp("weeklyVisits", value) }',
            "}",
            "export class Blog extends Page {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  // - its "posts" is a list of posts',
            '  static { this.declareProp("posts", { itemType: "Post", init: () => new List({ instanceType: "Post" }) }) }',
            '  get posts() { return this.getProp("posts") }',
            '  set posts(value) { this.setProp("posts", value) }',
            "",
            "  draw() {",
            "    core.drawSparkline(this.posts, {",
            '      key: "visits",',
            '      marks: "last",',
            '      label: "visits"',
            "    })",
            "  }",
            "}",
            "export const blog = new Blog()"
          ],
          ts: [
            "export class Post extends Thing {",
            '  // - its "visits" is a number',
            '  @prop({ type: "number" })',
            "  accessor visits!: number",
            "",
            '  // - its "weekly visits" is a list of numbers',
            '  @prop({ itemType: "number", init: () => new List<number>({ instanceType: "number" }) })',
            "  accessor weeklyVisits!: List<number>",
            "}",
            "export class Blog extends Page {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  // - its "posts" is a list of posts',
            '  @prop({ itemType: "Post", init: () => new List<Post>({ instanceType: "Post" }) })',
            "  accessor posts!: List<Post>",
            "",
            "  @drawn draw() {",
            "    core.drawSparkline(this.posts, {",
            '      key: "visits",',
            '      marks: "last",',
            '      label: "visits"',
            "    })",
            "  }",
            "}",
            "",
            "/**",
            " * `<test-charts-blog>`:  a blog, drawn in its own element, e.g. by `draw the blog`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its blog's properties;  its methods call its blog's.",
            " * - What every view's element does, e.g. drawing its blog, is `SpellElement`'s.",
            " */",
            "export class BlogElement extends SpellElement<Blog> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-charts-blog", "blog", [',
            '    { name: "posts", kind: "json", description: "Its posts." }',
            "  ])",
            "}",
            "core.useElement(Blog, BlogElement)",
            "export const blog = new Blog()"
          ]
        },
        {
          title: "things with no number named:  refused",
          input: [
            "a post is a thing",
            '\tits "visits" is a number',
            '\tits "weekly visits" is a list of numbers',
            "blog is a page",
            '\tits "posts" is a list of posts',
            "\tto draw it",
            "\t\tdraw a sparkline of its posts"
          ],
          js: [
            "export class Post extends Thing {",
            '  // - its "visits" is a number',
            '  static { this.declareProp("visits", { type: "number" }) }',
            '  get visits() { return this.getProp("visits") }',
            '  set visits(value) { this.setProp("visits", value) }',
            "",
            '  // - its "weekly visits" is a list of numbers',
            '  static { this.declareProp("weeklyVisits", { itemType: "number", init: () => new List({ instanceType: "number" }) }) }',
            '  get weeklyVisits() { return this.getProp("weeklyVisits") }',
            '  set weeklyVisits(value) { this.setProp("weeklyVisits", value) }',
            "}",
            "export class Blog extends Page {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  // - its "posts" is a list of posts',
            '  static { this.declareProp("posts", { itemType: "Post", init: () => new List({ instanceType: "Post" }) }) }',
            '  get posts() { return this.getProp("posts") }',
            '  set posts(value) { this.setProp("posts", value) }',
            "",
            "  draw() {",
            '    /* PARSE ERROR: A sparkline draws numbers, and these are things:  say which number, as in "draw a sparkline of the sales with the amount of each" */',
            "  }",
            "}",
            "export const blog = new Blog()"
          ],
          ts: [
            "export class Post extends Thing {",
            '  // - its "visits" is a number',
            '  @prop({ type: "number" })',
            "  accessor visits!: number",
            "",
            '  // - its "weekly visits" is a list of numbers',
            '  @prop({ itemType: "number", init: () => new List<number>({ instanceType: "number" }) })',
            "  accessor weeklyVisits!: List<number>",
            "}",
            "export class Blog extends Page {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  // - its "posts" is a list of posts',
            '  @prop({ itemType: "Post", init: () => new List<Post>({ instanceType: "Post" }) })',
            "  accessor posts!: List<Post>",
            "",
            "  @drawn draw() {",
            '    /* PARSE ERROR: A sparkline draws numbers, and these are things:  say which number, as in "draw a sparkline of the sales with the amount of each" */',
            "  }",
            "}",
            "",
            "/**",
            " * `<test-charts-blog>`:  a blog, drawn in its own element, e.g. by `draw the blog`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its blog's properties;  its methods call its blog's.",
            " * - What every view's element does, e.g. drawing its blog, is `SpellElement`'s.",
            " */",
            "export class BlogElement extends SpellElement<Blog> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-charts-blog", "blog", [',
            '    { name: "posts", kind: "json", description: "Its posts." }',
            "  ])",
            "}",
            "core.useElement(Blog, BlogElement)",
            "export const blog = new Blog()"
          ]
        },
        {
          title: "a number the things don't have:  refused",
          input: [
            "a post is a thing",
            '\tits "visits" is a number',
            '\tits "weekly visits" is a list of numbers',
            "blog is a page",
            '\tits "posts" is a list of posts',
            "\tto draw it",
            "\t\tdraw a sparkline of its posts with the vistis of each"
          ],
          js: [
            "export class Post extends Thing {",
            '  // - its "visits" is a number',
            '  static { this.declareProp("visits", { type: "number" }) }',
            '  get visits() { return this.getProp("visits") }',
            '  set visits(value) { this.setProp("visits", value) }',
            "",
            '  // - its "weekly visits" is a list of numbers',
            '  static { this.declareProp("weeklyVisits", { itemType: "number", init: () => new List({ instanceType: "number" }) }) }',
            '  get weeklyVisits() { return this.getProp("weeklyVisits") }',
            '  set weeklyVisits(value) { this.setProp("weeklyVisits", value) }',
            "}",
            "export class Blog extends Page {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  // - its "posts" is a list of posts',
            '  static { this.declareProp("posts", { itemType: "Post", init: () => new List({ instanceType: "Post" }) }) }',
            '  get posts() { return this.getProp("posts") }',
            '  set posts(value) { this.setProp("posts", value) }',
            "",
            "  draw() {",
            '    /* PARSE ERROR: The rows have no "vistis":  name one of their fields, as in "the total of amount for each month" */',
            "  }",
            "}",
            "export const blog = new Blog()"
          ],
          ts: [
            "export class Post extends Thing {",
            '  // - its "visits" is a number',
            '  @prop({ type: "number" })',
            "  accessor visits!: number",
            "",
            '  // - its "weekly visits" is a list of numbers',
            '  @prop({ itemType: "number", init: () => new List<number>({ instanceType: "number" }) })',
            "  accessor weeklyVisits!: List<number>",
            "}",
            "export class Blog extends Page {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  // - its "posts" is a list of posts',
            '  @prop({ itemType: "Post", init: () => new List<Post>({ instanceType: "Post" }) })',
            "  accessor posts!: List<Post>",
            "",
            "  @drawn draw() {",
            '    /* PARSE ERROR: The rows have no "vistis":  name one of their fields, as in "the total of amount for each month" */',
            "  }",
            "}",
            "",
            "/**",
            " * `<test-charts-blog>`:  a blog, drawn in its own element, e.g. by `draw the blog`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its blog's properties;  its methods call its blog's.",
            " * - What every view's element does, e.g. drawing its blog, is `SpellElement`'s.",
            " */",
            "export class BlogElement extends SpellElement<Blog> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-charts-blog", "blog", [',
            '    { name: "posts", kind: "json", description: "Its posts." }',
            "  ])",
            "}",
            "core.useElement(Blog, BlogElement)",
            "export const blog = new Blog()"
          ]
        }
      ]
    }
  ]
})
charts.addRule(SparklineColumn, {
  syntax: "{type:subject_its} {property:member_words} (are|is) shown as (a|an) {kind:sparkline_kind}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "a table column of sparklines, one a row, in one range",
          input: [
            "a post is a thing",
            '\tits "weekly visits" is a list of numbers',
            "\tits weekly visits are shown as a sparkline"
          ],
          js: [
            "export class Post extends Thing {",
            '  // - its "weekly visits" is a list of numbers',
            '  static { this.declareProp("weeklyVisits", { itemType: "number", init: () => new List({ instanceType: "number" }) }) }',
            '  get weeklyVisits() { return this.getProp("weeklyVisits") }',
            '  set weeklyVisits(value) { this.setProp("weeklyVisits", value) }',
            "",
            '  static weeklyVisitsShownAs = "line"',
            "}"
          ],
          ts: [
            "export class Post extends Thing {",
            '  // - its "weekly visits" is a list of numbers',
            '  @prop({ itemType: "number", init: () => new List<number>({ instanceType: "number" }) })',
            "  accessor weeklyVisits!: List<number>",
            "",
            '  static weeklyVisitsShownAs = "line"',
            "}"
          ]
        },
        {
          title: "as bars",
          input: [
            "a post is a thing",
            '\tits "weekly visits" is a list of numbers',
            "\tits weekly visits are shown as a bar sparkline"
          ],
          js: [
            "export class Post extends Thing {",
            '  // - its "weekly visits" is a list of numbers',
            '  static { this.declareProp("weeklyVisits", { itemType: "number", init: () => new List({ instanceType: "number" }) }) }',
            '  get weeklyVisits() { return this.getProp("weeklyVisits") }',
            '  set weeklyVisits(value) { this.setProp("weeklyVisits", value) }',
            "",
            '  static weeklyVisitsShownAs = "bars"',
            "}"
          ],
          ts: [
            "export class Post extends Thing {",
            '  // - its "weekly visits" is a list of numbers',
            '  @prop({ itemType: "number", init: () => new List<number>({ instanceType: "number" }) })',
            "  accessor weeklyVisits!: List<number>",
            "",
            '  static weeklyVisitsShownAs = "bars"',
            "}"
          ]
        },
        {
          title: "one number in each row:  refused, nothing to draw a line of",
          input: ["a post is a thing", '\tits "visits" is a number', "\tits visits are shown as a sparkline"],
          js: [
            "export class Post extends Thing {",
            '  // - its "visits" is a number',
            '  static { this.declareProp("visits", { type: "number" }) }',
            '  get visits() { return this.getProp("visits") }',
            '  set visits(value) { this.setProp("visits", value) }',
            "}",
            '/* PARSE ERROR: A sparkline draws a list of numbers in each row, and "visits" holds one value:  make it a list of numbers */'
          ],
          ts: [
            "export class Post extends Thing {",
            '  // - its "visits" is a number',
            '  @prop({ type: "number" })',
            "  accessor visits!: number",
            "}",
            '/* PARSE ERROR: A sparkline draws a list of numbers in each row, and "visits" holds one value:  make it a list of numbers */'
          ]
        }
      ]
    }
  ]
})
