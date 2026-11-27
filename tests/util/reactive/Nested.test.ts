import { describe, test, expect, afterEach } from "vite-plus/test"

import {
  NESTED_UNSET,
  Observable,
  isNested,
  markRaw,
  nestedFieldOf,
  nestedIsReactiveIn,
  observe,
  onNestedWrite,
  peekProp,
  rawOf,
  sourcesReadBy,
  type NestedWrite
} from "spell/util"

/**
 * Nested JSON a thing holds, read through a proxy on trackers (`Nested.ts`, epic `solid-2-final` P28).
 * - `observe()` stands in for a Solid computation, as in `trackers.test.ts`.
 */

/** A row of a list a program holds:  plain JSON, as `JSON.parse()` makes. */
type Row = { title: string; done: boolean; tags?: string[] }

/** A thing holding JSON, as core's `Thing` is:  its class says its nested JSON is reactive. */
class Board extends Observable {
  get rows(): Row[] {
    return this.getProp("rows")
  }
  set rows(rows: Row[]) {
    this.setProp("rows", rows)
  }
  get settings(): Record<string, unknown> {
    return this.getProp("settings")
  }
  set settings(settings: Record<string, unknown>) {
    this.setProp("settings", settings)
  }
}
nestedIsReactiveIn(Board)

/** The same, of a class that doesn't say so:  the editor's store, a place's row. */
class PlainBoard extends Observable {
  get rows(): Row[] {
    return this.getProp("rows")
  }
  set rows(rows: Row[]) {
    this.setProp("rows", rows)
  }
}

/** A board of `count` rows, from JSON text. */
function boardOf(count = 3): Board {
  const board = new Board()
  board.rows = JSON.parse(JSON.stringify(Array.from({ length: count }, (_, index) => rowOf(index))))
  return board
}

/** Row `index`. */
function rowOf(index: number): Row {
  return { title: `row ${index}`, done: false }
}

/** Runs of each `observe()` started by `watch()`, by name. */
let runs: Record<string, number> = {}
/** What `watch()` started, stopped after each test. */
let stops: Array<() => void> = []

/** Follow `read` with `observe()`, counting its runs under `name`. */
function watch(name: string, read: () => unknown): void {
  runs[name] = 0
  stops.push(
    observe(() => {
      runs[name]++
      read()
    })
  )
}

afterEach(() => {
  for (const stop of stops) stop()
  stops = []
  runs = {}
  onNestedWrite(undefined)
})

describe("a row changed in place", () => {
  test("tells only what read that row's field:  the other rows and the list itself don't run again", () => {
    const board = boardOf()
    watch("row 0", () => board.rows[0].done)
    watch("row 1", () => board.rows[1].done)
    watch("list", () => board.rows)
    board.rows[1].done = true
    expect(runs).toEqual({ "row 0": 1, "row 1": 2, list: 1 })
  })

  test("a read right after the write sees it", () => {
    const board = boardOf()
    board.rows[2].title = "changed"
    expect(board.rows[2].title).toBe("changed")
  })

  test("the record keeps the raw JSON, changed:  `structuredClone()` and JSON see plain data", () => {
    const board = boardOf()
    board.rows[0].done = true
    const raw = peekProp<Row[]>(board, "rows")!
    expect(isNested(raw)).toBe(false)
    expect(raw[0].done).toBe(true)
    expect(structuredClone(raw)[0]).toEqual({ title: "row 0", done: true })
    expect(JSON.parse(JSON.stringify(board.rows))[0]).toEqual({ title: "row 0", done: true })
  })

  test("a write of the same value tells nobody", () => {
    const board = boardOf()
    watch("row 0", () => board.rows[0].done)
    board.rows[0].done = false
    expect(runs["row 0"]).toBe(1)
  })

  test("a nested array, read through its row:  a push tells what read its length, or went through it", () => {
    const board = boardOf()
    board.rows[0].tags = ["red"]
    watch("tags", () => board.rows[0].tags!.join(","))
    watch("count", () => board.rows[0].tags!.length)
    board.rows[0].tags!.push("blue")
    expect(runs).toEqual({ tags: 2, count: 2 })
    expect(board.rows[0].tags).toEqual(["red", "blue"])
  })

  test("a key added or deleted tells what read the key set", () => {
    const board = boardOf()
    board.settings = { theme: "dark" }
    watch("keys", () => Object.keys(board.settings))
    watch("theme", () => board.settings.theme)
    board.settings.size = "large"
    expect(runs).toEqual({ keys: 2, theme: 1 })
    delete board.settings.theme
    expect(runs).toEqual({ keys: 3, theme: 2 })
  })

  test("an array's length set lower tells what read the items it drops", () => {
    const board = boardOf()
    watch("last row", () => board.rows[2]?.title)
    board.rows.length = 1
    expect(runs["last row"]).toBe(2)
  })
})

describe("the same proxy every read", () => {
  test("`===` holds, for the prop's value and what's in it", () => {
    const board = boardOf()
    expect(board.rows).toBe(board.rows)
    expect(board.rows[0]).toBe(board.rows[0])
  })

  test("a proxy set back is stored as its raw object:  nothing changed, nobody told", () => {
    const board = boardOf()
    const raw = peekProp(board, "rows")
    watch("list", () => board.rows)
    const read = board.rows
    board.rows = read
    expect(peekProp(board, "rows")).toBe(raw)
    expect(runs.list).toBe(1)
    expect(rawOf(board.rows)).toBe(raw)
  })

  test("a proxy written into JSON is stored raw:  a row moved from one list to another", () => {
    const board = boardOf()
    const other = boardOf(0)
    other.rows.push(board.rows[0])
    expect(isNested(peekProp<Row[]>(other, "rows")![0])).toBe(false)
  })
})

describe("never wrapped", () => {
  test("a frozen object, a class instance, a `Date`, a `Map`, a value marked raw", () => {
    const board = new Board()
    const values = [Object.freeze({ a: 1 }), new Board(), new Date(), new Map(), markRaw({ b: 2 })]
    for (const value of values) {
      board.settings = value as unknown as Record<string, unknown>
      expect(board.settings).toBe(value)
    }
  })

  test("what a class holds that doesn't say its JSON is reactive:  changed in place, it tells nobody", () => {
    const board = new PlainBoard()
    const rows = [rowOf(0)]
    board.rows = rows
    expect(board.rows).toBe(rows)
    watch("row", () => board.rows[0].done)
    board.rows[0].done = true
    expect(runs.row).toBe(1)
  })
})

describe("whose it is", () => {
  test("`sourcesReadBy()` names the nested field:  the thing, its prop and the path down", () => {
    const board = boardOf()
    const fields = [...sourcesReadBy(() => board.rows[1].done)].map(nestedFieldOf).filter(Boolean)
    expect(fields).toHaveLength(2)
    expect(fields).toContainEqual({ target: board, property: "rows", path: ["1"] })
    expect(fields).toContainEqual({ target: board, property: "rows", path: ["1", "done"] })
  })

  test("the owner hears each write, with what it was;  `put()` sets it back, and whoever read it hears", () => {
    const board = boardOf()
    const writes: NestedWrite[] = []
    onNestedWrite((write) => writes.push(write))
    watch("row 1", () => board.rows[1].done)
    board.rows[1].done = true
    expect(writes).toHaveLength(1)
    const [write] = writes
    expect([write.target, write.property, write.path, write.key, write.was, write.value]).toEqual([
      board,
      "rows",
      ["1", "done"],
      "done",
      false,
      true
    ])
    write.put(write.was)
    expect(board.rows[1].done).toBe(false)
    expect(runs["row 1"]).toBe(3)
  })

  test("a new key's write was nothing, and a deleted key's value is nothing:  `put()` takes them away again", () => {
    const board = boardOf()
    board.settings = { theme: "dark" }
    const writes: NestedWrite[] = []
    onNestedWrite((write) => writes.push(write))
    board.settings.size = "large"
    delete board.settings.theme
    expect(writes.map((write) => [write.key, write.was, write.value])).toEqual([
      ["size", NESTED_UNSET, "large"],
      ["theme", "dark", NESTED_UNSET]
    ])
    writes[1].put(writes[1].was)
    writes[0].put(writes[0].was)
    expect({ ...board.settings }).toEqual({ theme: "dark" })
  })

  test("a push is the item and the length, each told once", () => {
    const board = boardOf(1)
    const writes: NestedWrite[] = []
    onNestedWrite((write) => writes.push(write))
    board.rows.push(rowOf(1))
    expect(writes.map((write) => [write.key, write.was])).toEqual([
      ["1", NESTED_UNSET],
      ["length", 1]
    ])
  })
})
