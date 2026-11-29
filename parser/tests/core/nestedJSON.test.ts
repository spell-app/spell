import { parseHTML } from "linkedom"
import { flush, createSignal, getObserver } from "solid-js"
import { render } from "@solidjs/web"
import { describe, test, expect, vi, beforeAll, beforeEach, afterEach } from "vite-plus/test"

import { isNested, peekProp, useSolid } from "spell/util"
import { core, App, Thing, h } from "spell/parser/core"
import type { Drawing } from "spell/parser/core/drawing"

/**
 * Nested JSON a program's thing holds is reactive (epic `solid-2-final` P28):  `spell/util`'s `Nested.ts`, on a
 * real `Thing`, drawn with Solid's client build into a fake page (linkedom), as `drawing.test.ts` draws.
 * - A row of a list a thing holds, changed in place, redraws that row alone.
 * - Undo puts a change in place back, as it would a prop set whole.
 */

/** A row of the board, as `JSON.parse()` makes it. */
type Row = { title: string; done: boolean }

/** How many times each row's live value ran, by its position. */
let rowRuns: number[] = []

/** A thing holding JSON, as compiled javascript writes one:  a getter / setter pair, a plain `draw()`. */
class Board extends Thing {
  static {
    this.declareProp("rows", { type: "list" })
  }
  get rows(): Row[] {
    return this.getProp("rows")
  }
  set rows(rows: Row[]) {
    this.setProp("rows", rows)
  }

  /** `to tick row (n)`:  in place, as a program can now write it. */
  tick(index: number): void {
    this.rows[index].done = true
  }

  /** `to add a row`:  a push, in place. */
  addRow(title: string): void {
    this.rows.push({ title, done: false })
  }

  static {
    this.declareAction("tick", { undoneAs: "Tick" })
    this.declareAction("addRow", { undoneAs: "Add Row" })
  }

  override draw(): Drawing {
    return h(
      "ul",
      ...this.rows.map((_, index) =>
        h("li", () => {
          rowRuns[index] = (rowRuns[index] ?? 0) + 1
          const row = this.rows[index]
          return `${row.title}${row.done ? " ✓" : ""}`
        })
      )
    ) as unknown as Drawing
  }
}

/** A board of three rows, from JSON text. */
function newBoard(): Board {
  return new Board({
    rows: JSON.parse('[{"title":"a","done":false},{"title":"b","done":false},{"title":"c","done":false}]')
  })
}

describe("a row changed in place", () => {
  let page: ReturnType<typeof parseHTML>
  let element: HTMLElement
  let dispose: (() => void) | undefined

  beforeAll(() => {
    page = parseHTML("<!doctype html><html><head></head><body></body></html>")
    for (const name of ["window", "document", "Node", "Element", "HTMLElement", "Event", "CustomEvent"]) {
      vi.stubGlobal(name, page[name as keyof typeof page])
    }
    useSolid({ createSignal, getObserver, flush })
  })

  beforeEach(() => {
    core.resetRuntime()
    element = page.document.createElement("div")
    page.document.body.appendChild(element)
    core.appRoot = element
    rowRuns = []
  })

  afterEach(() => {
    dispose?.()
    dispose = undefined
    element.remove()
    core.appRoot = undefined
  })

  test("redraws that row alone:  the other rows' live values don't run again", () => {
    const board = newBoard()
    dispose = render(() => core.drawThing(board) as never, element)
    core.flush()
    expect(element.textContent).toBe("abc")
    expect(rowRuns).toEqual([1, 1, 1])
    board.rows[1].done = true
    core.flush()
    expect(element.textContent).toBe("ab ✓c")
    expect(rowRuns).toEqual([1, 2, 1])
  })
})

describe("undo", () => {
  beforeEach(() => {
    core.resetRuntime()
    new App()
  })

  test("puts a change in place back, and redo makes it again", () => {
    const board = newBoard()
    board.tick(2)
    expect(board.rows[2].done).toBe(true)
    expect(core.RUNTIME.history.steps.map((step) => step.title)).toEqual(["Tick"])
    core.RUNTIME.history.undo()
    expect(board.rows[2].done).toBe(false)
    core.RUNTIME.history.redo()
    expect(board.rows[2].done).toBe(true)
  })

  test("a push undone takes the row away again:  its item and its length", () => {
    const board = newBoard()
    board.addRow("d")
    expect(board.rows.map((row) => row.title)).toEqual(["a", "b", "c", "d"])
    core.RUNTIME.history.undo()
    expect(board.rows.map((row) => row.title)).toEqual(["a", "b", "c"])
    expect(board.rows).toHaveLength(3)
    core.RUNTIME.history.redo()
    expect(board.rows.map((row) => row.title)).toEqual(["a", "b", "c", "d"])
  })

  test("the thing keeps plain JSON:  what it's saved or sent as has no proxy in it", () => {
    const board = newBoard()
    board.addRow("d")
    const raw = peekProp<Row[]>(board, "rows")!
    expect(isNested(raw) || raw.some(isNested)).toBe(false)
    expect(structuredClone(raw)).toHaveLength(4)
  })
})

describe("`when it changes`", () => {
  test("a thing's handler of the prop hears a change in place, the value already changed", async () => {
    core.resetRuntime()
    const heard: boolean[] = []
    class Watched extends Board {
      whenRowsChange(): void {
        heard.push(this.rows[0].done)
      }
    }
    const board = new Watched({ rows: [{ title: "a", done: false }] })
    board.rows[0].done = true
    await Promise.resolve()
    expect(heard).toEqual([true])
  })
})
