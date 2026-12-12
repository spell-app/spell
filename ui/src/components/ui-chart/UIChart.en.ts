/**
 * The English vocabulary of `<ui-chart>`:  every name the tag uses.
 * - Its tag, attributes (each with its kind and allowed values), events, parts, states and texts.
 *   The shape is `E.ComponentVocabulary` (`spell/ui/vocabulary`).
 * - `scheme`'s values are every drawing element's (`DrawingSchemes`, the kit's `spell/util/diagram`).
 */

import type { E } from "spell/ui/core"
import { DrawingSchemes } from "spell/util/diagram/MermaidThemes"

/****************
 * ### `chartVocabulary`
 * The names of `<ui-chart>`, a chart drawn from a short description and rows:  bars, lines, dots, areas.
 ****************/
export const chartVocabulary = {
  tag: "ui-chart",
  icon: "chart bar",
  topics: ["data display", "images", "views"],
  aka: [
    "chart",
    "graph",
    "plot",
    "bar chart",
    "line chart",
    "scatter plot",
    "area chart",
    "data visualization",
    "dataviz",
    "observable plot",
    "plotly",
    "d3"
  ],
  skeleton: "25 tall",
  noun: "chart",
  partOfSpeech: "thing",
  description:
    "A chart draws rows of data as bars, lines, dots or areas, from a short description in a script inside it:  " +
    "Observable Plot's, as JSON, with a few words of Spell's own (totals, running averages, a right-hand axis, " +
    'format words like "money", and a chart picked for you);  or a Plotly figure, as Python writes it;  or a d3 ' +
    "module of your own.  Its rows come from the description, a CSV or JSON file, or a script.",
  attributes: [
    {
      name: "engine",
      group: "content",
      kind: "string",
      default: "plot",
      description:
        "Which chart language the description is in.  `plot`, the default:  Observable Plot's, as JSON " +
        '(`{ "marks": [{ "type": "barY", "x": "month", "y": "sales" }] }`).  `plotly`:  a Plotly figure as ' +
        "Python's `fig.to_json()` writes it, its scatter, bar and pie charts;  its rows are its points " +
        "(`{ series, x, y }`, a pie's `{ series, label, value }`).  `d3`:  a module of your own draws it (`draw`), " +
        "the description, if any, handed to it.  An open list:  more come later."
    },
    {
      name: "source",
      group: "content",
      kind: "string",
      description:
        "A file on this site the rows come from:  CSV (its first line names the columns) or JSON (a list of " +
        "objects).  The `data` property wins over it;  it wins over the description's own `data`."
    },
    {
      name: "draw",
      group: "content",
      kind: "string",
      description:
        'With `engine="d3"`:  the JavaScript module that draws the chart, a file on this site (`./bars.js`).  ' +
        "Its default export is handed d3, the rows, the size, the colours and an empty `<svg>`, and returns the " +
        "`<svg>` it drew;  each bar or dot carries `data-row`, its row's number, so its tip, the arrow keys and " +
        "the table work."
    },
    {
      name: "data",
      group: "content",
      kind: "json",
      reflect: false,
      description:
        "PROPERTY:  the rows, a list of objects (or any iterable of them), set by a script.  Wins over `source` " +
        "and the description's own rows.  Set it again to draw again;  a place's list is followed as it changes.  " +
        "A list that keeps coming (an async iterable, of rows or lists of rows) adds its rows as they come."
    },
    {
      name: "spec",
      group: "content",
      kind: "json",
      reflect: false,
      description: 'PROPERTY:  the description as an object, instead of the `<script type="application/json">` inside.'
    },
    {
      name: "render",
      group: "behaviour",
      kind: "enum",
      values: ["page", "server"],
      default: "page",
      description:
        "Where it's drawn.  `page`, the default:  in the page, by its engine.  `server`:  ahead, on the page " +
        "server, which reads its rows itself (written in the description, or its `source`, a file or a web " +
        "address), so the page loads no chart library and doesn't wait for the rows.  A chart the server can't " +
        "draw (rows only a script has, or no page server) is drawn in the page."
    },
    {
      name: "width",
      group: "layout",
      kind: "number",
      description:
        "The width it's drawn at, in pixels;  the drawing then scales down to fit its box.  " +
        "Left out:  as wide as its box."
    },
    {
      name: "height",
      group: "layout",
      kind: "number",
      description:
        "The height it's drawn at, in pixels.  " +
        "Left out:  400, or as tall as its bars need when they lie down (a band for each)."
    },
    {
      name: "scheme",
      group: "appearance",
      kind: "enum",
      values: DrawingSchemes,
      default: "auto",
      description:
        "Light or dark for this chart alone:  `auto` follows the page;  `light` and `dark` hold it there.  Its " +
        "colours are Spell UI's tokens, so it follows an edited theme too."
    },
    {
      name: "table",
      group: "behaviour",
      kind: "boolean",
      default: true,
      description:
        'Offer "Show the data" in its menu:  the rows as a table under the chart.  `table="false"` leaves it out.'
    },
    {
      name: "label",
      group: "name",
      kind: "string",
      description:
        "The chart's name, read out by screen readers, and the name of its CSV download.  None:  a warning in the " +
        "console."
    },
    {
      name: "description",
      group: "name",
      kind: "string",
      description:
        "A sentence or two on what the chart shows, for a reader who can't see it.  Left out:  the description's own " +
        '`description`, else one written from its layers ("A bar chart of the total of amount for each month.").'
    }
  ],
  events: [
    {
      name: "ui-drawn",
      detail: "{ engine: string }",
      description: "Drawn;  `engine` is the chart language it was drawn with."
    },
    {
      name: "ui-error",
      detail: "{ kind: 'load' | 'render', source?: string, error: unknown }",
      description:
        "It couldn't load `source` (`load`), or couldn't draw the description (`render`):  the message says why."
    },
    {
      name: "ui-hovered",
      detail: "{ index: number, row: object, mark: number, originalEvent?: Event }",
      description:
        "The pointer, or the arrow keys, reached a mark:  `row` is its row, `index` the row's place in the rows, " +
        "`mark` the mark's place in the description."
    },
    {
      name: "ui-selecting",
      cancelable: true,
      detail: "{ index: number, row: object, mark: number, originalEvent?: Event }",
      description: "A mark is about to be chosen, by a click, Enter or Space:  cancel it to ignore the choice."
    },
    {
      name: "ui-changed",
      detail: "{ value: { index: number, row: object, mark: number }, originalEvent?: Event }",
      description: "A mark was chosen:  `value` says which, and its row."
    }
  ],
  slots: [
    {
      name: "actions",
      description:
        "`<ui-item>`s added to the chart's menu, after its own:  a click on one in the menu clicks it.  Or add one " +
        "from a script, `chart.addAction({ label, icon, run })`."
    }
  ],
  parts: [
    { name: "chart", description: "The box round the drawing and its menu." },
    { name: "drawing", description: "The box holding the drawn `<svg>`." },
    { name: "controls", description: "The `...` menu (`<ui-dropdown>`) in the upper-right corner." },
    { name: "message", description: "What it says when there's no data yet, or it couldn't draw." },
    {
      name: "table",
      description: 'The data as a table (`<ui-section>` holding a `<ui-table>`), after "Show the data".'
    }
  ],
  states: [
    { name: "loading", description: "Its `source` is loading:  its box keeps its shape." },
    { name: "drawing", description: "A drawing is on its way:  the last one stays until it comes." },
    { name: "empty", description: "There are no rows to draw yet." },
    { name: "error", description: "It couldn't draw:  the message shows over the last good drawing, dimmed." }
  ],
  texts: [
    {
      key: "chartEmpty",
      text: "No data to show yet.\nAdd some to the chart's file, or inside the chart, and it shows up here.",
      description: "Shown while there are no rows."
    },
    { key: "chartCantDraw", text: "This chart couldn't be drawn.", description: "First line of the error." },
    {
      key: "chartFixIt",
      text: "Change that in the chart's description, the JSON inside it, and the chart comes back.",
      description: "Last line of the error, after what went wrong."
    },
    {
      key: "chartUnknownEngine",
      text: "Spell can't draw this chart:  it's set to be drawn by {engine}, which Spell doesn't have.\nIn your page's HTML, find the chart's tag and delete the part that reads engine=\"{engine}\".\nThen reload the page, and Spell will draw the chart where this message is now.",
      description: "The error's middle line, for an `engine` with no chart language of that name."
    },
    {
      key: "chartLoadError",
      text: "The data in {source} couldn't be loaded.",
      description: "The error's middle line, when `source` couldn't be loaded or read."
    },
    { key: "chartLabel", text: "Chart", description: "Accessible name when it has no `label`." },
    { key: "chartMenu", text: "Chart actions", description: "The `...` menu button's name and tooltip." },
    { key: "chartShowData", text: "Show the data", description: "Menu item:  the rows as a table under it." },
    { key: "chartHideData", text: "Hide the data", description: "Menu item, while the table shows." },
    { key: "chartDownloadCsv", text: "Download as CSV", description: "Menu item:  the rows as a CSV file." },
    { key: "chartData", text: "The data", description: "The table's title." },
    {
      key: "chartKindBar",
      text: "a bar chart",
      description: "Written description, the chart's kind when its first layer is bars."
    },
    { key: "chartKindStackedBar", text: "a stacked bar chart", description: "... when its bars are stacked." },
    { key: "chartKindLine", text: "a line chart", description: "... when its first layer is a line." },
    { key: "chartKindDot", text: "a dot chart", description: "... when its first layer is dots." },
    { key: "chartKindArea", text: "an area chart", description: "... when its first layer is an area." },
    { key: "chartKindHistogram", text: "a histogram", description: "... when it counts rows in ranges." },
    { key: "chartKindHeatmap", text: "a heatmap", description: "... when it's a grid of shaded cells." },
    { key: "chartLayerBars", text: "bars", description: "Written description, a later layer of bars." },
    { key: "chartLayerLine", text: "a line", description: "... a later layer that's a line." },
    { key: "chartLayerDots", text: "dots", description: "... a later layer of dots." },
    { key: "chartLayerArea", text: "an area", description: "... a later layer that's an area." },
    { key: "chartLayerCells", text: "shaded cells", description: "... a later layer of shaded cells." },
    {
      key: "chartSaysEach",
      text: "{kind} of {value} for each {category}",
      description: "Written description of a layer:  its kind, what it shows, and the column across."
    },
    { key: "chartSaysOf", text: "{kind} of {value}", description: "... a layer with no column across." },
    {
      key: "chartSaysColour",
      text: "{said}, a colour for each {column}",
      description: "Written description, after a layer coloured by a column."
    },
    {
      key: "chartSaysPanels",
      text: "{said}, one chart for each {column}",
      description: "... after a layer split into small charts by a column."
    },
    { key: "chartSaysRight", text: "{said}, on the right axis", description: "... after a layer on the right axis." },
    { key: "chartSaysAnd", text: "{said}, and {next}", description: "... joining a later layer on." },
    { key: "chartTotalOf", text: "the total of {column}", description: "Written description:  a total." },
    { key: "chartAverageOf", text: "the average of {column}", description: "... an average." },
    { key: "chartBiggestOf", text: "the biggest of {column}", description: "... the biggest value." },
    { key: "chartSmallestOf", text: "the smallest of {column}", description: "... the smallest value." },
    { key: "chartNumberOf", text: "the number of rows", description: "... a count of rows." },
    {
      key: "chartRunningTotalOf",
      text: "the running total of {column}",
      description: "... a running total."
    },
    {
      key: "chartRunningAverageOf",
      text: "the running average of {column}",
      description: "... an average of every value so far."
    },
    {
      key: "chartStepAverageOf",
      text: "the {count}-{step} average of {column}",
      description: '... an average over the last few steps:  "the 3-month average of amount".'
    },
    { key: "chartEachDay", text: "day", description: "Written description, what a layer's dates are for each of." },
    { key: "chartEachWeek", text: "week", description: "... each week." },
    { key: "chartEachMonth", text: "month", description: "... each month." },
    { key: "chartEachQuarter", text: "quarter", description: "... each quarter." },
    { key: "chartEachYear", text: "year", description: "... each year." },
    { key: "chartStepDay", text: "day", description: "A running average's step:  a day." },
    { key: "chartStepWeek", text: "week", description: "... a week." },
    { key: "chartStepMonth", text: "month", description: "... a month." },
    { key: "chartStepQuarter", text: "quarter", description: "... a quarter." },
    { key: "chartStepYear", text: "year", description: "... a year." },
    { key: "chartStepPoint", text: "point", description: "... a row, with no dates to step by." }
  ]
} as const satisfies E.ComponentVocabulary
