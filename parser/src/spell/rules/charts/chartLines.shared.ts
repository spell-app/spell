import { markOf, type ChartKind, type ChartLayer } from "./charts.shared"

/**
 * What the lines under a chart say, and the one description they add up to (epic `ui-chart` P2, chunk C).
 * - Each chart line notes what it says while it parses (`ChartLineSays`, on its match's `data.says`);
 *   the chart's first line gathers them all into `<ui-chart>`'s description (`chartDescriptionFor()`).
 * - Pure:  no rule here, so any rule file imports it without its siblings.
 * - The description is Plot's JSON plus `<ui-chart>`'s own keys (`ui/src/components/ui-chart/UIChart.types.ts`):
 *   `{ marks: [...], x: { format: "abbreviated months" }, y: { format: "money", label: "Revenue" }, yRight: {...} }`.
 */

////////////////
// ## What each line says
////////////////

/** A look a layer or an axis takes, after `is`:  `chart_look`'s meanings. */
export const CHART_LOOKS = [
  "dashed",
  "dotted",
  "thick",
  "smooth",
  "stacked_to_100",
  "sorted_biggest_first",
  "sorted_smallest_first",
  "log",
  "reversed"
] as const

/** A look:  see `CHART_LOOKS`. */
export type ChartLook = (typeof CHART_LOOKS)[number]

/** What a layer, an axis or the chart shows, after `shows`:  `chart_shown`'s meanings. */
export const CHART_SHOWN = ["dots", "values", "totals", "grid_lines", "legend", "x_axis", "y_axis"] as const

/** What's shown:  see `CHART_SHOWN`. */
export type ChartShown = (typeof CHART_SHOWN)[number]

/** One setting in a list, on a layer's line after a comma or on an `it ...` line:  `dashed`, `shows dots`, `in black`. */
export type ChartSetting = {
  /** its words, as written:  for a message naming it */
  words: string
  /** does it say its own verb (`shows dots`), or carry the one before it (`smooth` in `it is dashed, smooth`)? */
  hasVerb?: boolean
  /** `not` or `no`:  `not dashed`, `no legend` */
  negated?: boolean
  look?: ChartLook
  shown?: ChartShown
  /** a fixed colour, one of Spell's colour words:  `in black` */
  colour?: string
  /** the layer's name, in its tip and the legend:  `titled "Average"` */
  title?: string
  /** which axis it's measured on:  `on the right axis`, `uses the right axis` */
  axis?: "left" | "right"
  /** an axis' range, and its steps:  `goes from 0 to 400000 in steps of 50000` */
  range?: { from: number; to: number; step?: number }
}

/** Where a chart line sits, for which settings it may take:  see `CHART_SETTING_PLACES`. */
export type ChartLinePlace = "chart" | "layer" | "reference" | "axis" | "legend"

/** A part of the chart its `its ...` lines name:  `chart_part`'s meanings. */
export const CHART_PARTS = ["x_axis", "y_axis", "right_axis", "legend"] as const

/** A part:  see `CHART_PARTS`. */
export type ChartPart = (typeof CHART_PARTS)[number]

/** The format words an axis shows:  `chart_format`'s meanings, `<ui-chart>`'s `ChartFormatWord`s (decimals apart). */
export const CHART_FORMATS = [
  "money",
  "thousands",
  "percents",
  "abbreviated_months",
  "months_and_years",
  "quarters"
] as const

/** Where a legend or an axis goes:  `chart_place`'s meanings. */
export const CHART_PLACES = ["top", "bottom", "left", "right"] as const

/** The colour schemes a chart's colours may be:  `chart_scheme`'s meanings, Plot's scheme names. */
export const CHART_SCHEMES = ["blues", "greens", "reds", "warm", "cool", "rdbu", "rdylgn"] as const

/** The words around a chart its `its ...` lines set:  `chart_words`'s meanings. */
export const CHART_WORDS = ["title", "subtitle", "note", "source", "description"] as const

/** What one chart line says:  noted on its match's `data.says` as it parses. */
export type ChartLineSays =
  /** a layer:  `stacked bars with the total of amount for each month and a colour for each region` */
  | { line: "layer"; layer: ChartLayer; settings: ChartSetting[] }
  /** a reference line or band:  `a dashed line at 300000, titled "Goal"`, `a band from 50 to 80` */
  | { line: "reference"; at?: number; from?: number; to?: number; settings: ChartSetting[] }
  /** an `it ...` line:  `it is dashed, smooth, shows dots and uses the right axis` */
  | { line: "settings"; settings: ChartSetting[] }
  /** a part:  `its y axis shows money`, `its legend is at the top` */
  | { line: "part"; part: ChartPart; format?: string; at?: string }
  /** the words around it, or a part's:  `its title is "Revenue"`;  `its labels are tilted` */
  | { line: "words"; words: (typeof CHART_WORDS)[number] | "tilted"; value?: string }
  /** its colours:  `its colours are blues`, `its colours are east in blue, west in orange` */
  | { line: "colours"; scheme?: string; pairs?: { value: string; colour: string }[] }
  /** panels:  `one chart for each year`, `one chart for each year and region` */
  | { line: "panels"; across: string; down?: string }

/** A chart line, gathered:  what it says, and the lines under it. */
export type GatheredLine = { says: ChartLineSays; under: GatheredLine[] }

/**
 * The settings each place may take:  a setting anywhere else is refused, naming where it goes.
 * - A layer:  its looks, colour, name, axis, and dots, values or totals on it.
 * - A reference line:  its looks, colour and name.
 * - An axis:  a log scale, reversed, grid lines, its range.
 * - The chart:  which of its legend and axes it shows.
 */
export const CHART_SETTING_PLACES: Record<ChartLinePlace, (setting: ChartSetting) => boolean> = {
  layer: (setting) =>
    isLayerLook(setting.look) ||
    !!setting.colour ||
    setting.title !== undefined ||
    !!setting.axis ||
    ["dots", "values", "totals"].includes(setting.shown ?? ""),
  reference: (setting) =>
    ["dashed", "dotted", "thick"].includes(setting.look ?? "") || !!setting.colour || setting.title !== undefined,
  axis: (setting) =>
    ["log", "reversed"].includes(setting.look ?? "") || setting.shown === "grid_lines" || !!setting.range,
  legend: () => false,
  chart: (setting) => ["legend", "x_axis", "y_axis"].includes(setting.shown ?? "")
}

/** Where `setting` goes, for a refusal's message:  the first place that takes it. */
export function placeFor(setting: ChartSetting): ChartLinePlace {
  const places: ChartLinePlace[] = ["layer", "axis", "chart"]
  return places.find((place) => CHART_SETTING_PLACES[place](setting)) ?? "chart"
}

/** Is `look` a layer's:  everything but an axis' log scale and reversing? */
function isLayerLook(look: ChartLook | undefined): boolean {
  return !!look && look !== "log" && look !== "reversed"
}

////////////////
// ## The description
////////////////

/**
 * The description `lines` add up to, for a chart of kind `kind`:  what `<ui-chart>` is handed (`static chart`).
 * - Layers become marks, in order;  a layer with no `for each` takes the grouping of the layer above, and a running
 *   average with no `of` averages what the layer above measures (ggplot2's "hierarchy of defaults").
 * - Reference lines and bands become marks of their own rows, after the layers.
 * - No layers:  the magic chart, keeping the type's kind (`{ magic: { type: "barY" } }`), its parts' settings beside it.
 * - Panels add `fx` (and `fy`) to every layer;  reference lines repeat in each panel by themselves.
 */
export function chartDescriptionFor(lines: GatheredLine[], kind: ChartKind): Record<string, unknown> {
  const description: Record<string, unknown> = {}
  const marks: Record<string, unknown>[] = []
  const references: Record<string, unknown>[] = []
  let above: ChartLayer | undefined
  let panels: { across: string; down?: string } | undefined
  for (const { says, under } of lines) {
    if (says.line === "layer") {
      const layer = withAbove(says.layer, above)
      above = layer
      const settings = [...says.settings, ...settingsUnder(under)]
      marks.push(...layerMarksOf(layer, settings))
    } else if (says.line === "reference") {
      references.push(...referenceMarksOf(says, [...says.settings, ...settingsUnder(under)]))
    } else if (says.line === "part") {
      addPart(description, says, under)
    } else if (says.line === "words") {
      if (says.words !== "tilted") description[says.words === "note" ? "note" : says.words] = says.value
    } else if (says.line === "colours") {
      description.color = { ...(description.color as object), ...coloursOf(says) }
    } else if (says.line === "panels") {
      panels = { across: says.across, ...(says.down && { down: says.down }) }
    } else if (says.line === "settings") {
      for (const setting of says.settings) addChartSetting(description, setting)
    }
  }
  if (panels) {
    for (const mark of marks) {
      mark.fx = panels.across
      if (panels.down) mark.fy = panels.down
    }
  }
  if (marks.length || references.length) description.marks = [...marks, ...references]
  if (!marks.length) {
    const type = markOf({ kind }).type
    return { magic: type ? { type } : {}, ...description }
  }
  return description
}

/**
 * `layer`, with what it leaves out taken from the layer above:  its grouping, and what a running value with no `of`
 * averages (`the 3-month average for each month` averages the amount the layer above measures).
 */
function withAbove(layer: ChartLayer, above: ChartLayer | undefined): ChartLayer {
  if (!above) return layer
  return {
    ...layer,
    ...(!layer.group && above.group && { group: above.group }),
    ...(layer.running && !layer.field && above.field && { field: above.field })
  }
}

/** The settings of the `it ...` lines under a layer or a reference line. */
function settingsUnder(under: GatheredLine[]): ChartSetting[] {
  return under.flatMap(({ says }) => (says.line === "settings" ? says.settings : []))
}

/**
 * The marks of a layer and its settings:  the layer's own mark, then a text mark for `it shows the values` or
 * `it shows the totals`.
 */
function layerMarksOf(layer: ChartLayer, settings: ChartSetting[]) {
  const mark = markOf(layer)
  const isStroked = layer.kind === "line" || layer.kind === "dot"
  for (const setting of settings) {
    if (setting.negated) continue
    if (setting.look) Object.assign(mark, lookOf(setting.look, mark))
    if (setting.colour) {
      delete mark[isStroked ? "stroke" : "fill"]
      mark[isStroked ? "stroke" : "fill"] = setting.colour
    }
    if (setting.title !== undefined) mark.label = setting.title
    if (setting.axis) mark.axis = setting.axis
    if (setting.shown === "dots") mark.marker = "circle"
  }
  const marks = [mark]
  const shown = settings.find(
    (setting) => !setting.negated && (setting.shown === "values" || setting.shown === "totals")
  )
  if (shown) marks.push(valuesMarkOf(mark, shown.shown === "totals"))
  return marks
}

/**
 * The text mark printing a layer's values over it:  each bar's (or point's) value, or a stack's total.
 * - The totals:  grouped along the layer's groups only, not its series, so one number tops each stack.
 */
function valuesMarkOf(mark: Record<string, unknown>, isTotals: boolean): Record<string, unknown> {
  const lyingDown = mark.type === "barX" || mark.type === "lineX" || mark.type === "areaX"
  const [along, up] = lyingDown ? (["y", "x"] as const) : (["x", "y"] as const)
  const text: Record<string, unknown> = { type: "text", [along]: mark[along] }
  if (mark[up] !== undefined) text[up] = mark[up]
  if (mark.reduce) text.reduce = mark.reduce
  if (mark.running) text.running = mark.running
  if (!isTotals)
    for (const channel of ["fx", "fill", "stroke"]) if (mark[channel] !== undefined) text[channel] = mark[channel]
  // the value's own column names its words:  `amount`, or `count` for the number of rows
  text.text = mark[up] ?? "count"
  return { ...text, ...(lyingDown ? { dx: 8, textAnchor: "start" } : { dy: -8 }), fill: "currentColor" }
}

/** Plot's options for `look` on `mark`:  sorting a mark lying down sorts its groups down the side, by its `x`. */
function lookOf(look: ChartLook, mark: Record<string, unknown>): Record<string, unknown> {
  const lyingDown = mark.type === "barX"
  if (look === "sorted_biggest_first") return { sort: lyingDown ? { y: "-x" } : { x: "-y" } }
  if (look === "sorted_smallest_first") return { sort: lyingDown ? { y: "x" } : { x: "y" } }
  return LOOK_OPTIONS[look]
}

/** Plot's options for each look. */
const LOOK_OPTIONS: Record<ChartLook, Record<string, unknown>> = {
  dashed: { strokeDasharray: "6 4" },
  dotted: { strokeDasharray: "1 3", strokeLinecap: "round" },
  thick: { strokeWidth: 3 },
  smooth: { curve: "monotone-x" },
  stacked_to_100: { offset: "normalize" },
  sorted_biggest_first: { sort: { x: "-y" } },
  sorted_smallest_first: { sort: { x: "y" } },
  log: { type: "log" },
  reversed: { reverse: true }
}

/**
 * A reference line's or band's marks:  a rule across at its value (`ruleY`), or a band (`rectY`), on rows of its own;
 * its name as a text mark just past its right end, outside the plot, so it never sits on a bar or a line.
 * - The chart widens its right margin to fit it (`<ui-chart>`'s `PlotEngine.fitted()`).
 */
function referenceMarksOf(
  says: Extract<ChartLineSays, { line: "reference" }>,
  settings: ChartSetting[]
): Record<string, unknown>[] {
  const title = settings.find((setting) => setting.title !== undefined)?.title
  const colour = settings.find((setting) => setting.colour)?.colour
  const looks = Object.assign({}, ...settings.map((setting) => (setting.look ? LOOK_OPTIONS[setting.look] : {})))
  const marks: Record<string, unknown>[] = []
  const at = says.at ?? says.to!
  if (says.at !== undefined) {
    marks.push({
      type: "ruleY",
      data: [{ y: says.at }],
      y: "y",
      ...looks,
      ...(colour && { stroke: colour }),
      ...(title && { label: title })
    })
  } else {
    marks.push({
      type: "rectY",
      data: [{ y1: says.from, y2: says.to }],
      y1: "y1",
      y2: "y2",
      fillOpacity: 0.15,
      ...(colour && { fill: colour }),
      ...(title && { label: title })
    })
  }
  if (title) {
    marks.push({
      type: "text",
      data: [{ y: at, text: title }],
      y: "y",
      text: "text",
      frameAnchor: "right",
      textAnchor: "start",
      dx: 4,
      fill: colour ?? "currentColor"
    })
  }
  return marks
}

/** The description's key for each part:  `y` for the y axis, `yRight` for the right one. */
const PART_KEYS: Record<ChartPart, string> = { x_axis: "x", y_axis: "y", right_axis: "yRight", legend: "color" }

/**
 * Adds what a part's line, and the lines under it, say:  its format, where it goes, its title, its looks.
 * - A part's `its title is "Revenue"` is its `label`;  `its labels are tilted` turns its ticks.
 * - The legend's place:  `legend: { at: "bottom" }`, beside its colour scale's `legend: true`.
 */
function addPart(
  description: Record<string, unknown>,
  says: Extract<ChartLineSays, { line: "part" }>,
  under: GatheredLine[]
) {
  const key = PART_KEYS[says.part]
  const part: Record<string, unknown> = { ...(description[key] as object) }
  if (says.format) part.format = says.format
  if (says.part === "legend") {
    part.legend = true
    if (says.at && says.at !== "top") description.legend = { at: says.at }
  } else if (says.at) part.axis = says.at
  for (const { says: line } of under) {
    if (line.line === "words" && line.words === "title") part.label = line.value
    if (line.line === "words" && line.words === "tilted") part.tickRotate = -45
    if (line.line === "settings") for (const setting of line.settings) addAxisSetting(part, setting)
  }
  description[key] = part
}

/** Adds an axis' setting to `part`:  a log scale, reversed, grid lines, its range and steps. */
function addAxisSetting(part: Record<string, unknown>, setting: ChartSetting) {
  if (setting.look) Object.assign(part, LOOK_OPTIONS[setting.look])
  if (setting.shown === "grid_lines") part.grid = !setting.negated
  if (setting.range) {
    const { from, to, step } = setting.range
    part.domain = [from, to]
    if (step && step > 0 && (to - from) / step <= MOST_TICKS) {
      const ticks: number[] = []
      for (let tick = from; tick <= to; tick += step) ticks.push(tick)
      part.ticks = ticks
    }
  }
}

/** The most ticks `goes from ... in steps of ...` lists:  more, and the axis picks its own. */
const MOST_TICKS = 100

/** Adds a chart's own `it ...` setting:  which of its legend and axes it shows. */
function addChartSetting(description: Record<string, unknown>, setting: ChartSetting) {
  const shows = !setting.negated
  if (setting.shown === "legend") description.color = { ...(description.color as object), legend: shows }
  if (setting.shown === "x_axis") description.x = { ...(description.x as object), axis: shows ? "bottom" : false }
  if (setting.shown === "y_axis") description.y = { ...(description.y as object), axis: shows ? "left" : false }
}

/** A colour scale's settings:  its scheme, or each value's colour. */
function coloursOf(says: Extract<ChartLineSays, { line: "colours" }>): Record<string, unknown> {
  if (says.scheme) return { scheme: says.scheme }
  const pairs = says.pairs ?? []
  return { domain: pairs.map(({ value }) => value), range: pairs.map(({ colour }) => colour) }
}
