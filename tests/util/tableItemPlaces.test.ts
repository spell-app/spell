import { describe, expect, test } from "vite-plus/test"

import { tableItemPlaces, type ItemCell } from "spell/util/tableItemPlaces"

/** A cell:  `columns` and `rows` 1 unless said, a name if given. */
function cell(name?: string, { columns = 1, rows = 1 }: Partial<ItemCell> = {}): ItemCell {
  return { name, columns, rows }
}

/** Each place as `row:column+columns/rows`, row by row. */
function shown(places: ReturnType<typeof tableItemPlaces>["places"]): string[][] {
  return places.map((row) =>
    row.map((place) => `${place.row}:${place.column}+${place.columns}/${place.rows}${place.cut ? " cut" : ""}`)
  )
}

describe("tableItemPlaces()", () => {
  test("one row:  its cells left to right, nothing wrong", () => {
    const { places, problems } = tableItemPlaces([{ cells: [cell("Name"), cell("Revision"), cell("Owner")] }])
    expect(shown(places)).toEqual([["1:1+1/1", "1:2+1/1", "1:3+1/1"]])
    expect(problems).toEqual([])
  })

  test("a later row's cell covering every column:  under all three", () => {
    const rows = [
      { cells: [cell("Name"), cell("Revision"), cell("Owner")] },
      { cells: [cell(undefined, { columns: 3 })] }
    ]
    expect(shown(tableItemPlaces(rows).places)).toEqual([["1:1+1/1", "1:2+1/1", "1:3+1/1"], ["2:1+3/1"]])
  })

  test("a cell covering two rows:  the row under it fills the columns left", () => {
    const rows = [
      { cells: [cell("Revision", { rows: 2 }), cell("Status"), cell("Source")] },
      { cells: [cell(undefined, { columns: 2 })] }
    ]
    const { places, problems } = tableItemPlaces(rows)
    expect(shown(places)).toEqual([["1:1+1/2", "1:2+1/1", "1:3+1/1"], ["2:2+2/1"]])
    expect(problems).toEqual([])
  })

  test("a named cell in a later row goes under its column;  unnamed ones fill the gaps left to right", () => {
    const rows = [
      { cells: [cell("Name"), cell("Revision"), cell("Owner")] },
      { cells: [cell("Owner"), cell(), cell()] }
    ]
    expect(shown(tableItemPlaces(rows).places)[1]).toEqual(["2:3+1/1", "2:1+1/1", "2:2+1/1"])
  })

  test("a row that isn't drawn:  the cell above covers only the rows drawn, and the next row is placed as written", () => {
    const rows = [
      { cells: [cell("A", { rows: 2 }), cell("B")] },
      // the second row written isn't drawn (its <if> doesn't hold):  the third is under nothing
      { cells: [cell(), cell()], written: 3 }
    ]
    expect(shown(tableItemPlaces(rows).places)).toEqual([
      ["1:1+1/1", "1:2+1/1"],
      ["2:1+1/1", "2:2+1/1"]
    ])
  })

  test("an <if>'s branches share a place:  as written, nothing wrong;  as drawn, one of them under the cell above", () => {
    const first = { cells: [cell("A", { rows: 3 }), cell("B")] }
    const written = [
      first,
      { cells: [cell()], written: 2 },
      { cells: [cell()], written: 2 },
      { cells: [cell()], written: 3 }
    ]
    expect(tableItemPlaces(written).problems).toEqual([])
    const drawn = [first, { cells: [cell()], written: 2 }, { cells: [cell()], written: 3 }]
    expect(shown(tableItemPlaces(drawn).places)).toEqual([["1:1+1/3", "1:2+1/1"], ["2:2+1/1"], ["3:2+1/1"]])
  })

  test("the five things wrong:  each says where", () => {
    const heads = [cell("Name"), cell("Owner", { rows: 2 }), cell("Notes")]
    const { problems } = tableItemPlaces([
      { cells: heads },
      { cells: [cell("Deputy"), cell("Owner"), cell(undefined, { columns: 3 })] }
    ])
    expect(problems).toEqual([
      { kind: "no-column", row: 1, cell: 0, name: "Deputy", names: ["Name", "Owner", "Notes"] },
      { kind: "covered", row: 1, cell: 1, name: "Owner", rows: 2 },
      { kind: "too-wide", row: 1, columns: 6, of: 3 }
    ])
    expect(tableItemPlaces([{ cells: [cell("A", { rows: 3 })] }, { cells: [] }]).problems).toEqual([
      { kind: "too-tall", row: 0, cell: 0, rows: 3, left: 2 }
    ])
  })

  test("cut at the table's last column, as the page draws:  what starts past it isn't drawn", () => {
    const rows = [{ cells: [cell("A"), cell("B")] }, { cells: [cell(undefined, { columns: 2 }), cell(), cell()] }]
    expect(shown(tableItemPlaces(rows).places)[1]).toEqual(["2:1+2/1", "2:3+1/1 cut", "2:4+1/1 cut"])
  })

  test("columns no head names (made as the page runs):  nothing cut, no width checked", () => {
    const rows = [{ cells: [cell("A")] }, { cells: [cell(), cell()] }]
    const { places, problems } = tableItemPlaces(rows, { open: true })
    expect(shown(places)[1]).toEqual(["2:1+1/1", "2:2+1/1"])
    expect(problems).toEqual([])
  })
})
