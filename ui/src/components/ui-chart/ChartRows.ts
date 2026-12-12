import { parseCsv } from "spell/places/csv"
import { ChartSteps } from "./ChartSteps"
import { PlotlyFigure } from "./PlotlyFigure"
import type { ChartRow } from "./UIChart.types"

/****************
 * ### `ChartRows`
 * A chart's rows read from text (a `source` file's), or from its description:
 * in the page (`UIChart`) and on the page server (`ChartsOnServer`) alike,
 * so a chart drawn ahead and the page's tips, table and CSV read the very same rows.
 * - STATIC and pure data:  no DOM, no engine.
 ****************/
export class ChartRows {
  /**
   * The rows in `text`:  a JSON list of objects, else CSV, its first line naming the columns.
   * - A CSV's numbers become numbers, its ISO dates dates, an empty cell `null`:  what a chart needs to draw them.
   * - throws `SyntaxError` for JSON that isn't a list, and for a CSV quote that never closes
   */
  static of(text: string, source = ""): ChartRow[] {
    const trimmed = text.trimStart()
    if (JSON_SOURCE.test(source) || trimmed.startsWith("[")) {
      const value: unknown = JSON.parse(text)
      if (!Array.isArray(value)) throw new SyntaxError(`ChartRows.of():  ${source} holds no list of rows`)
      return value as ChartRow[]
    }
    const [header = [], ...lines] = parseCsv(text)
    return lines.map((cells) => Object.fromEntries(header.map((column, at) => [column, ChartRows.typed(cells[at])])))
  }

  /**
   * The rows a description carries itself, in its engine's language:  Plot's `data`, a Plotly figure's traces'
   * points (`PlotlyFigure.rowsOf()`);  `[]` for none.
   */
  static ownOf(spec: Record<string, unknown> | undefined, engine?: string | null): ChartRow[] {
    if (engine === PlotlyFigure.ENGINE) return PlotlyFigure.rowsOf(spec)
    return Array.isArray(spec?.data) ? (spec.data as ChartRow[]) : []
  }

  /** A CSV cell as a chart reads it:  a number, an ISO date, `null` for nothing, else its text. */
  private static typed(cell: string | undefined): unknown {
    if (cell === undefined || cell === "") return null
    if (NUMBER.test(cell)) return Number(cell)
    if (ISO_DATE.test(cell)) return ChartSteps.dateOf(cell)
    return cell
  }
}

/** A `source` that's JSON, by its name. */
const JSON_SOURCE = /\.json5?(\?|#|$)/i

/** A CSV cell that's a number. */
const NUMBER = /^[-+]?(\d+(\.\d*)?|\.\d+)(e[-+]?\d+)?$/i

/** A CSV cell that's an ISO date, with or without a time. */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/
