import { P } from "spell/parser/parser"
import { Wording } from "spell/parser/spell/rules/expressions"
import { fieldNamed, textIn } from "spell/parser/spell/rules/places"

/**
 * What the chart rules share (epic `ui-chart` P2):  the words of a chart sentence, read into `<ui-chart>`'s description.
 * - The description is Observable Plot's own JSON, as `<ui-chart>` reads it (its `PlotEngine`):
 *   `{ marks: [{ type: "barY", x: "month", y: "amount", transform: { groupX: { y: "sum" } } }], title: "Sales" }`;
 *   plus the element's own `magic`, for a chart that names only its rows.
 * - The one-liner (`draw a bar chart of the sales with the total of amount for each month`) and, later, a chart's
 *   layer lines (`bars with the total of amount for each month`, chunk C) say the same words:  `CHART_MEASURE`, read by
 *   `chartLayerOf()` into a `ChartLayer`, and `markOf()` turns a layer into its mark.
 * - Pure:  no rule here, so any rule file imports it without its siblings.
 */

////////////////
// ## The words
////////////////

/**
 * What a chart sentence says it measures, after its `with`, in English:  `the total of amount for each month and a colour
 * for each region`;  `degrees for each day` (no adding up);  `the number of sales for each month`.
 * - Groups:  `reduce` (`chart_reducer`, absent for a bare field), `field`, `group`, `series`;
 *   `running` (`chart_running`) for a running average or total:  `the 3-month average of amount for each month`.
 * - `for each` or `per` groups;  never `by` (epic `ui-chart` Q10).
 */
export const CHART_MEASURE_EN =
  "({running:chart_running} (of {field:identifier})?|{reduce:chart_reducer}? {field:identifier}) (for each|per) {group:identifier} (and (a|one) (colour|color) (for each|per) {series:identifier})?"

/**
 * A LAYER's measure, in English:  the one-liner's, its `for each` left out when it takes the grouping of the layer
 * above (epic `ui-chart` P2, chunk C):  `the 3-month average of amount`, `the total of amount for each month`.
 */
export const CHART_LAYER_MEASURE_EN =
  "({running:chart_running} (of {field:identifier})?|{reduce:chart_reducer}? {field:identifier}) ((for each|per) {group:identifier})? (and (a|one) (colour|color) (for each|per) {series:identifier})?"

/**
 * The same in Spanish:  `el total de importe para cada mes y un color para cada región`.
 * - `para cada` or `por`, never `por cada`:  that starts a loop.
 */
export const CHART_MEASURE_ES =
  "({running:chart_running} (de {field:identifier})?|{reduce:chart_reducer}? {field:identifier}) (para cada|por) {group:identifier} (y un color (para cada|por) {series:identifier})?"

/** A layer's measure, in Spanish:  `la media de 3 meses de importe`, `el total de importe para cada mes`. */
export const CHART_LAYER_MEASURE_ES =
  "({running:chart_running} (de {field:identifier})?|{reduce:chart_reducer}? {field:identifier}) ((para cada|por) {group:identifier})? (y un color (para cada|por) {series:identifier})?"

/** The kinds of chart, as `chart_kind` means them:  `bar chart` is `bar`;  a plain `chart` is `chart`. */
export const CHART_KINDS = ["bar", "line", "dot", "area", "chart"] as const

/** A kind of chart:  see `CHART_KINDS`. */
export type ChartKind = (typeof CHART_KINDS)[number]

/** How each group's rows are added up, as `chart_reducer` means them:  Plot's reducers' names. */
export const CHART_REDUCERS = ["sum", "count", "mean", "max", "min"] as const

/** How a group's rows are added up:  see `CHART_REDUCERS`. */
export type ChartReducer = (typeof CHART_REDUCERS)[number]

////////////////
// ## A layer
////////////////

/** One layer of a chart, as its words say it:  what `markOf()` turns into a Plot mark. */
export type ChartLayer = {
  /** its kind:  `bar` for `a bar chart`, `chart` when the words name none */
  kind: ChartKind
  /** its bars piled up, one series on another:  `a stacked bar chart` */
  stacked?: boolean
  /** its bars lying down, the groups down the side:  `a horizontal bar chart` */
  horizontal?: boolean
  /** how each group's rows are added up;  none:  each row is one point (`degrees for each day`) */
  reduce?: ChartReducer
  /** the column measured:  `amount` in `the total of amount`;  none for `the number of sales` */
  field?: string
  /** the column grouped by:  `month` in `for each month` */
  group?: string
  /** the column that picks each series' colour:  `region` in `and a colour for each region` */
  series?: string
  /**
   * a running average or total along the groups, after each group's total:  `the 3-month average of amount` is
   * `{ reduce: "mean", k: 3 }`, `the running total of amount` `{ reduce: "sum" }` (`<ui-chart>`'s `ChartMark.running`)
   */
  running?: { reduce: "mean" | "sum"; k?: number }
}

/** The groups a chart sentence's measure words fill (`CHART_MEASURE_EN`). */
export type ChartMeasureGroups = {
  reduce?: P.Match
  field?: P.Match
  group?: P.Match
  series?: P.Match
  stacked?: P.Match
  horizontal?: P.Match
  running?: P.Match
}

/**
 * The layer `groups` say, of kind `kind`.
 * - A column is named as the rows' compiled code names it:  `unit price` => `unit_price` (`fieldNamed()`).
 */
export function chartLayerOf(kind: ChartKind, groups: ChartMeasureGroups): ChartLayer {
  const running = runningOf(groups.running)
  const reduce = running
    ? "sum"
    : groups.reduce
      ? (Wording.meaningOf(groups.reduce) as ChartReducer | undefined)
      : undefined
  const column = (match: P.Match | undefined) => (match ? fieldNamed(textIn(match)) : undefined)
  return {
    kind,
    ...(groups.stacked && { stacked: true }),
    ...(groups.horizontal && { horizontal: true }),
    ...(reduce && { reduce }),
    ...(reduce !== "count" && groups.field && { field: column(groups.field) }),
    ...(groups.group && { group: column(groups.group) }),
    ...(groups.series && { series: column(groups.series) }),
    ...(running && { running })
  }
}

/** The running average or total a `chart_running` match says:  `the 3-month average` => `{ reduce: "mean", k: 3 }`. */
function runningOf(running: P.Match | undefined): ChartLayer["running"] {
  if (!running) return undefined
  const { k, which } = running.groups as { k?: P.Match; which?: P.Match }
  if (k) return { reduce: "mean", k: Number(k.value) }
  return { reduce: Wording.meaningOf(which) === "mean" ? "mean" : "sum" }
}

/** Plot's mark for each kind, standing up and lying down. */
const MARK_TYPES: Record<Exclude<ChartKind, "chart">, { up: string; across: string }> = {
  bar: { up: "barY", across: "barX" },
  line: { up: "lineY", across: "lineX" },
  dot: { up: "dot", across: "dot" },
  area: { up: "areaY", across: "areaX" }
}

/** Plot's mark for `kind`:  `barY` for a bar chart, `barX` lying down;  none for a plain chart. */
export function markTypeOf(kind: ChartKind, horizontal?: boolean): string | undefined {
  return kind === "chart" ? undefined : MARK_TYPES[kind][horizontal ? "across" : "up"]
}

/**
 * `layer` as one of `<ui-chart>`'s marks:  `{ type: "barY", x: "month", y: "amount", reduce: "sum" }`.
 * - Added up:  the element's own `reduce`, which groups the rows by every column but the value (`ChartMark`).
 * - A colour for each series:  a bar's or an area's `fill`, a line's or a dot's `stroke`;
 *   bars side by side unless stacked (a small group of bars for each group, `fx`), as Plot piles them otherwise.
 * - A plain `chart` names no mark type:  the element picks one for those columns.
 */
export function markOf(layer: ChartLayer): Record<string, unknown> {
  const { kind, horizontal, stacked, reduce, field, group, series, running } = layer
  const [along, up] = horizontal ? (["y", "x"] as const) : (["x", "y"] as const)
  const mark: Record<string, unknown> = {}
  const type = markTypeOf(kind, horizontal)
  if (type) mark.type = type
  if (kind === "bar" && series && !stacked) {
    // a small group of bars for each group, one bar a series:  Plot's panels along the groups' axis
    mark[`f${along}`] = group
    mark[along] = series
  } else if (group) mark[along] = group
  if (field) mark[up] = field
  if (reduce) mark.reduce = reduce
  if (running) mark.running = running
  if (series) mark[kind === "line" || kind === "dot" ? "stroke" : "fill"] = series
  return mark
}

/**
 * The whole description of a chart of one layer:  what `<ui-chart>` is handed.
 * - A layer that groups nothing is the MAGIC chart, `{ magic: {} }`:  the element picks the marks from the rows'
 *   columns (epic `ui-chart` Q20);  `{ magic: { each: true } }` for one dot a row (`with a dot for each sale`).
 *   - `columns`, when the rows' kind of thing is declared:  its fields in its order, with their kinds (`chartColumnsOf()`).
 *   - A kind named with nothing grouped (`draw a bar chart of the sales`):  magic too, its mark's type for the element
 *     to keep, `{ magic: { type: "barY" } }`.
 * - A plain `chart` that groups:  its mark names no type, so the element picks one for those columns.
 */
export function chartDescriptionOf(
  layer: ChartLayer,
  { title, columns, each }: { title?: string; columns?: ChartColumn[]; each?: boolean } = {}
): Record<string, unknown> {
  const description: Record<string, unknown> = {}
  if (layer.group) description.marks = [markOf(layer)]
  else {
    const type = each ? undefined : markTypeOf(layer.kind, layer.horizontal)
    description.magic = { ...(each && { each: true }), ...(type && { type }), ...(columns?.length && { columns }) }
  }
  if (title !== undefined) description.title = title
  return description
}

////////////////
// ## The rows
////////////////

/** A column the magic chart may pick, and its kind:  `<ui-chart>`'s `ChartColumn`. */
export type ChartColumn = { name: string; kind: "number" | "date" | "category" }

/** The kind of thing `rows` holds, when it's a list of a declared type:  `Sale` for `its sales`. */
export function rowTypeOf(rows: P.Match | undefined): P.TypeScope | undefined {
  const datatype = rows?.datatype
  const itemType = rows ? (rows.scope.getItemType(datatype) ?? P.itemTypeOf(datatype)) : undefined
  const type = itemType ? rows!.scope.getType(itemType) : undefined
  return type instanceof P.TypeScope && !type.stub ? type : undefined
}

/**
 * The columns of `type`'s rows, in the order it declares them, with their kinds:  for the magic chart.
 * - A number (or a measure) is a `number`, a date a `date`, anything else a `category`;  a list or a thing is no column.
 * - Spell's own times on a saved thing (`created`, `modified`) are no column:  every row has them, and they'd be the
 *   date the chart picks first.
 * - A lookup:  call it WHILE PARSING.
 */
export function chartColumnsOf(type: P.TypeScope): ChartColumn[] {
  const columns: ChartColumn[] = []
  const seen = new Set<string>()
  for (const owner of [...type.chain()].reverse()) {
    // a built-in's members (a thing's id ...) are no column of the rows'
    if (P.isBuiltInType(owner.name)) continue
    for (const property of owner.variables.scan(() => true)) {
      // only what the program declared:  never the members every thing has (its id, its type),
      // nor the times a place keeps on each saved thing (`created`, `modified`)
      if (seen.has(property.name) || property.kind || !property.declaredBy || property.isSavedTime) continue
      const kind = columnKindOf(property.datatype)
      if (!kind) continue
      seen.add(property.name)
      columns.push({ name: fieldNamed(property.name), kind })
    }
  }
  return columns
}

/**
 * The first column `groups` name that `rows`' kind of thing doesn't have, as written:  `amout` in `the total of amout`.
 * - `undefined` when every one is there, or the rows' kind isn't known (a list of things, a place's rows).
 * - A lookup:  call it WHILE PARSING.
 */
export function unknownColumnIn(rows: P.Match | undefined, groups: ChartMeasureGroups): string | undefined {
  const type = rowTypeOf(rows)
  if (!type) return undefined
  const counted = groups.reduce && Wording.meaningOf(groups.reduce) === "count"
  const named = [counted ? undefined : groups.field, groups.group, groups.series]
  for (const each of named) {
    if (!each) continue
    const words = textIn(each)
    if (!type.hasProperty(words)) return words
  }
  return undefined
}

/** What kind of column a property of `datatype` is;  `undefined` for none (a list, a thing). */
function columnKindOf(datatype: P.Datatype | undefined): ChartColumn["kind"] | undefined {
  if (datatype === "number" || datatype === "integer") return "number"
  if (datatype === "date") return "date"
  if (datatype === "text" || datatype === "letter" || datatype === "choice") return "category"
  return undefined
}
