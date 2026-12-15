import { describe, expect, it } from "vite-plus/test"

import { ChartSteps } from "spell/ui/components/ui-chart/ChartSteps"
import type { ChartMark, ChartRow } from "spell/ui/components/ui-chart"

/** Sales over two years, two regions, as a place might hand them over:  dates as ISO text. */
const SALES: ChartRow[] = [
  { date: "2024-11-03", region: "East", amount: 10, orders: 1 },
  { date: "2024-12-09", region: "East", amount: 20, orders: 2 },
  { date: "2025-01-01", region: "East", amount: 30, orders: 3 },
  { date: "2025-01-20", region: "West", amount: 5, orders: 1 },
  { date: "2025-01-28", region: "East", amount: 6, orders: 1 },
  { date: "2025-02-14", region: "East", amount: 40, orders: 4 }
]

/** The marks `spec` is drawn as, after Spell's steps. */
function marksOf(spec: Record<string, unknown>, rows = SALES): ChartMark[] {
  return ChartSteps.prepare(spec, rows).spec.marks as ChartMark[]
}

describe("ChartSteps", () => {
  describe("dates", () => {
    it("reads ISO date text in world time, so the first of January stays in January", () => {
      expect(ChartSteps.dateOf("2025-01-01").toISOString()).toBe("2025-01-01T00:00:00.000Z")
      expect(ChartSteps.dateOf("2025-01-01T00:30").toISOString()).toBe("2025-01-01T00:30:00.000Z")
      expect(ChartSteps.dateOf("2025-01-01T00:30+02:00").toISOString()).toBe("2024-12-31T22:30:00.000Z")
    })

    it("makes the rows' date text dates, leaving rows with none as they are", () => {
      const [first] = ChartSteps.withDates(SALES)
      expect(first!.date).toEqual(new Date(Date.UTC(2024, 10, 3)))
      const plain = [{ fruit: "Apples", sold: 1 }]
      expect(ChartSteps.withDates(plain)).toBe(plain)
    })

    it("takes dates back to the start of their month, quarter and year", () => {
      const date = new Date(Date.UTC(2025, 4, 17, 13))
      expect(ChartSteps.startOf(date, "month").toISOString()).toBe("2025-05-01T00:00:00.000Z")
      expect(ChartSteps.startOf(date, "quarter").toISOString()).toBe("2025-04-01T00:00:00.000Z")
      expect(ChartSteps.startOf(date, "year").toISOString()).toBe("2025-01-01T00:00:00.000Z")
    })
  })

  describe("totals", () => {
    it("adds a number column up for each month", () => {
      const [bars] = marksOf({ marks: [{ type: "barY", x: "date", interval: "month", y: "amount", reduce: "sum" }] })
      const totals = (bars!.data as ChartRow[]).map((row) => [(row.date as Date).toISOString().slice(0, 7), row.amount])
      expect(totals).toEqual([
        ["2024-11", 10],
        ["2024-12", 20],
        ["2025-01", 41],
        ["2025-02", 40]
      ])
      // kept for the screen-reader description;  the engine takes them out
      expect(bars).toMatchObject({ reduce: "sum", interval: "month" })
    })

    it("keeps each series apart, and counts rows into `count`", () => {
      const [bars] = marksOf({ marks: [{ type: "barY", x: "region", fill: "region", reduce: "count" }] })
      expect(bars!.y).toBe("count")
      expect(bars!.data).toEqual([
        { region: "East", count: 5 },
        { region: "West", count: 1 }
      ])
    })

    it("works out the average and the biggest", () => {
      const rows = [
        { k: "a", v: 1 },
        { k: "a", v: 3 }
      ]
      const mean = marksOf({ marks: [{ type: "barY", x: "k", y: "v", reduce: "mean" }] }, rows)[0]!
      const max = marksOf({ marks: [{ type: "barY", x: "k", y: "v", reduce: "max" }] }, rows)[0]!
      expect(mean.data).toEqual([{ k: "a", v: 2 }])
      expect(max.data).toEqual([{ k: "a", v: 3 }])
    })

    it("totals along y for bars lying down", () => {
      const [bars] = marksOf({ marks: [{ type: "barX", y: "region", x: "amount", reduce: "sum" }] })
      expect(bars!.data).toEqual([
        { region: "East", amount: 106 },
        { region: "West", amount: 5 }
      ])
    })
  })

  describe("running values", () => {
    it("averages the last 3 months, the first ones over fewer", () => {
      const [line] = marksOf({
        marks: [
          {
            type: "lineY",
            x: "date",
            interval: "month",
            y: "amount",
            reduce: "sum",
            running: { reduce: "mean", k: 3 }
          }
        ]
      })
      expect((line!.data as ChartRow[]).map((row) => row.amount)).toEqual([
        10,
        15,
        (10 + 20 + 41) / 3,
        (20 + 41 + 40) / 3
      ])
    })

    it("starts again in each panel:  January's average doesn't count December", () => {
      const rows = SALES.map((row) => ({ ...row, year: String(row.date).slice(0, 4) }))
      const [line] = marksOf(
        {
          marks: [
            {
              type: "lineY",
              x: "date",
              interval: "month",
              y: "amount",
              fx: "year",
              reduce: "sum",
              running: { reduce: "mean", k: 3 }
            }
          ]
        },
        rows
      )
      const january = (line!.data as ChartRow[]).find((row) => (row.date as Date).getUTCMonth() === 0)!
      expect(january.amount).toBe(41)
    })

    it("keeps a running total from the first row on", () => {
      const rows = [
        { n: 1, v: 1 },
        { n: 2, v: 2 },
        { n: 3, v: 3 }
      ]
      const [line] = marksOf({ marks: [{ type: "lineY", x: "n", y: "v", running: { reduce: "sum" } }] }, rows)
      expect((line!.data as ChartRow[]).map((row) => row.v)).toEqual([1, 3, 6])
    })
  })

  describe("the magic chart", () => {
    const pick = (columns: [string, "number" | "date" | "category"][], options = {}) =>
      ChartSteps.pick(
        [],
        columns.map(([name, kind]) => ({ name, kind })),
        options
      )

    it("totals a number for each category, as bars;  a second category stacks them", () => {
      expect(
        pick([
          ["region", "category"],
          ["amount", "number"]
        ])
      ).toEqual([{ type: "barY", x: "region", y: "amount", reduce: "sum" }])
      expect(
        pick([
          ["region", "category"],
          ["amount", "number"],
          ["product", "category"]
        ])[0]
      ).toMatchObject({
        fill: "product"
      })
    })

    it("draws a date and a number as a line, a line for each category", () => {
      expect(
        pick([
          ["date", "date"],
          ["amount", "number"],
          ["region", "category"]
        ])
      ).toEqual([{ type: "lineY", x: "date", y: "amount", reduce: "sum", stroke: "region" }])
    })

    it("draws two numbers as a scatter plot, a third as the dots' size", () => {
      expect(
        pick([
          ["a", "number"],
          ["b", "number"],
          ["c", "number"]
        ])
      ).toEqual([{ type: "dot", x: "a", y: "b", r: "c" }])
    })

    it("draws one number as a histogram, one category as counted bars, two as a heatmap", () => {
      expect(pick([["a", "number"]])[0]).toMatchObject({ type: "rectY", transform: { binX: { y: "count" } } })
      expect(pick([["a", "category"]])).toEqual([{ type: "barY", x: "a", y: "count", reduce: "count" }])
      expect(
        pick([
          ["a", "category"],
          ["b", "category"]
        ])[0]
      ).toMatchObject({ type: "cell", fill: "count" })
    })

    it("draws a dot for each row when asked, never added up", () => {
      expect(
        pick(
          [
            ["region", "category"],
            ["amount", "number"]
          ],
          { each: true }
        )
      ).toEqual([{ type: "dot", x: "region", y: "amount" }])
    })

    it("draws the mark it's given on the columns it picks, turned round for bars lying down", () => {
      expect(
        pick(
          [
            ["region", "category"],
            ["amount", "number"],
            ["p", "category"]
          ],
          { type: "lineY" }
        )
      ).toEqual([{ type: "lineY", x: "region", y: "amount", reduce: "sum", stroke: "p" }])
      expect(
        pick(
          [
            ["region", "category"],
            ["amount", "number"]
          ],
          { type: "barX" }
        )
      ).toEqual([{ type: "barX", x: "amount", y: "region", reduce: "sum" }])
    })

    it("reads the columns' kinds from the rows when it isn't told them, totalling as it draws", () => {
      const prepared = ChartSteps.prepare({ magic: {} }, SALES)
      const [line] = prepared.spec.marks as ChartMark[]
      expect(line).toMatchObject({ type: "lineY", x: "date", y: "amount", stroke: "region" })
      expect(prepared.markRows[0]).toBe(line!.data)
    })

    it("says when there's nothing it can draw:  the rows go in a table", () => {
      expect(ChartSteps.prepare({ magic: {} }, [{}]).spec.picked).toBe("table")
    })
  })

  describe("format words", () => {
    it("turns each into d3's format", () => {
      expect(ChartSteps.d3FormatFor("money")).toBe("$~s")
      expect(ChartSteps.d3FormatFor("thousands")).toBe("~s")
      expect(ChartSteps.d3FormatFor("percents")).toBe(".0%")
      expect(ChartSteps.d3FormatFor("1 decimal")).toBe(",.1f")
      expect(ChartSteps.d3FormatFor("abbreviated months")).toBe("%b")
      expect(ChartSteps.d3FormatFor("months and years")).toBe("%B %Y")
      expect(ChartSteps.d3FormatFor("quarters")).toBe("Q%q")
      expect(ChartSteps.d3FormatFor("$~s")).toBeUndefined()
    })

    it("says a tip's value in full, the same way, dates in world time", () => {
      expect(ChartSteps.textFor(1240, "money", "en-US")).toBe("$1,240")
      expect(ChartSteps.textFor(0.25, "percents", "en-US")).toBe("25%")
      expect(ChartSteps.textFor(3, "1 decimal", "en-US")).toBe("3.0")
      expect(ChartSteps.textFor(new Date(Date.UTC(2025, 0, 1)), "abbreviated months", "en-US")).toBe("Jan 2025")
      expect(ChartSteps.textFor(new Date(Date.UTC(2025, 4, 1)), "quarters", "en-US")).toBe("Q2 2025")
      expect(ChartSteps.textFor("East", "money", "en-US")).toBeUndefined()
    })
  })

  describe("values written beside bars lying down", () => {
    it("adds a text's numbers up along its categories when its numbers run across", () => {
      const [, text] = marksOf({
        marks: [
          { type: "barX", y: "region", x: "amount", reduce: "sum" },
          { type: "text", y: "region", x: "amount", reduce: "sum", text: "amount" }
        ]
      })
      expect(text!.data).toEqual([
        { region: "East", amount: 106 },
        { region: "West", amount: 5 }
      ])
    })
  })
})
