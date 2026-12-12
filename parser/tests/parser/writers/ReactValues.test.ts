import { describe, expect, test } from "vite-plus/test"

import { core } from "spell/parser/core/model"
import { HELPER_FUNCTIONS, VALUE_HELPERS } from "spell/parser/parser/writers/ReactValues"

/**
 * `ReactValues`:  each value helper, as React writes it, against the core's own helper on the same values.
 * - Each written form is run as javascript:  its arguments are `a`, `b`, `c`;  its helper functions' types stripped.
 * - The writer hands positions over as indexes from 0 already:  `item 3` is `2` here, as the core's own takes it.
 */

/** `HELPER_FUNCTIONS`, as javascript:  their TypeScript types taken out. */
const FUNCTIONS = Object.values(HELPER_FUNCTIONS)
  .join("\n")
  .replace(/: (?:string|number|unknown)\b/g, "")
  .replace(/ as number\b/g, "")

/** Run value helper `name`, written for `kinds`, on `values`. */
function run(name: string, kinds: Array<string | undefined>, ...values: unknown[]): unknown {
  const names = ["a", "b", "c"].slice(0, values.length)
  const written = VALUE_HELPERS[name]!(names, kinds)
  if (written === undefined) throw new TypeError(`${name}:  not written for ${kinds.join(", ")}`)
  // oxlint-disable-next-line typescript/no-implied-eval -- runs the TypeScript the writer wrote, as the app would
  return new Function(...names, `${FUNCTIONS}\nreturn ${written}`)(...values)
}

/** The core's own helper `name`, on `values`. */
function inCore(name: string, ...values: unknown[]): unknown {
  return (core as unknown as Record<string, (...args: unknown[]) => unknown>)[name]!(...values)
}

/** Does helper `name`, written for `kinds`, give what the core gives, for each of `cases`? */
function agrees(name: string, kinds: Array<string | undefined>, cases: unknown[][]): void {
  for (const values of cases)
    expect(run(name, kinds, ...values), `${name}(${JSON.stringify(values)})`).toEqual(inCore(name, ...values))
}

describe("ReactValues", () => {
  test("joined (`&`, `&&`):  one text, nothing said as empty;  a separator between", () => {
    agrees(
      "joined",
      ["text", "text"],
      [
        ["Ada", "Lovelace", " "],
        ["", "x", " "]
      ]
    )
    agrees(
      "joined",
      [undefined, "number"],
      [
        [undefined, 3, " "],
        ["a", 1, ""]
      ]
    )
    expect(VALUE_HELPERS.joined!(['"Hello"', "name", '" "'], ["text", "text"])).toBe("`Hello ${name}`")
  })

  test("a date as a style:  the browser's words for it, the core's options;  a style it doesn't know, not written", () => {
    expect(VALUE_HELPERS.dateAs!(["sent", '"short time"'], ["date"])).toBe(
      'new Date(sent).toLocaleString(undefined, { hour: "numeric", minute: "2-digit" })'
    )
    expect(VALUE_HELPERS.dateAs!(["sent", '"timestamp"'], ["date"])).toBe("new Date(sent).toISOString()")
    expect(VALUE_HELPERS.dateAs!(["sent", '"short"'], ["date"])).toBeUndefined()
  })

  test("two digits:  05, -05, 12;  a random item is one of the list's", () => {
    agrees("twoDigits", ["number"], [[5], [-5], [12], [3.7]])
    expect(["a", "b", "c"]).toContain(run("randomItemOf", ["list"], ["a", "b", "c"]))
    expect(run("randomItemOf", ["list"], [])).toBeUndefined()
  })

  test("text's includes, starts with and ends with ignore capitals, as Spell's do;  exactly, they count", () => {
    const cases = [
      ["Ada Lovelace", "ada"],
      ["Ada Lovelace", "LACE"],
      ["Ada", "bob"]
    ]
    for (const name of [
      "includes",
      "startsWith",
      "endsWith",
      "includesExactly",
      "startsWithExactly",
      "endsWithExactly"
    ]) {
      agrees(name, ["text"], cases)
    }
    expect(run("includes", ["text"], "Ada", "ADA")).toBe(true)
  })

  test("a list's includes compares its items exactly;  includes any, any of them", () => {
    agrees(
      "includes",
      ["list"],
      [
        [["a", "b"], "a"],
        [["a", "b"], "A"],
        [[1, 2], 3]
      ]
    )
    expect(run("includesAny", ["list"], [1, 2], 3, 2)).toBe(true)
  })

  test("positions:  the first, the last, item 3;  an empty list has none", () => {
    expect(VALUE_HELPERS.getItemAt!(["cards", "0"], ["list"])).toBe("cards[0]")
    agrees(
      "getItemAt",
      ["list"],
      [
        [["a", "b", "c"], 0],
        [["a", "b", "c"], -1],
        [["a", "b", "c"], 2],
        [[], 0]
      ]
    )
  })

  test("ranges:  items 2 to 3, the first 2", () => {
    agrees(
      "rangeBetween",
      ["list"],
      [
        [["a", "b", "c", "d"], 1, 3],
        [["a", "b", "c", "d"], 2]
      ]
    )
    agrees(
      "rangeStartingAt",
      ["list"],
      [
        [["a", "b", "c", "d"], 0, 2],
        [["a", "b", "c", "d"], 1]
      ]
    )
  })

  test("counting, emptiness, totals", () => {
    agrees("itemCountOf", ["list"], [[["a", "b"]], [[]]])
    agrees("isEmpty", ["list"], [[[]], [["a"]]])
    agrees("isEmpty", ["text"], [[""], ["a"]])
    agrees("totalOf", ["list"], [[[1, 2, 3]], [[]]])
  })

  test("loops:  where, each, all, any, the first where", () => {
    const short = (word: string) => word.length < 4
    agrees("filter", ["list"], [[["ada", "grace", "bob"], short]])
    agrees("map", ["list"], [[["ada", "bob"], (word: string) => word.length]])
    agrees(
      "all",
      ["list"],
      [
        [["ada", "bob"], short],
        [["ada", "grace"], short]
      ]
    )
    agrees(
      "any",
      ["list"],
      [
        [["grace", "bob"], short],
        [["grace"], short]
      ]
    )
    agrees(
      "itemWhere",
      ["list"],
      [
        [["grace", "bob"], short],
        [["grace"], short]
      ]
    )
  })

  test("sorted by:  nothing last, text with capitals ignored", () => {
    const key = (value: unknown) => value
    const size = (value: { size?: number }) => value.size
    agrees(
      "sortedBy",
      ["list"],
      [
        [["bob", "Ada", "carl"], key],
        [[{ size: 3 }, {}, { size: 1 }], size]
      ]
    )
  })

  test("text:  upper and lower case, with commas, before and after a mark (capitals ignored, the whole when it's not there)", () => {
    agrees("upperCase", ["text"], [["Ada"]])
    agrees("lowerCase", ["text"], [["Ada"]])
    agrees("withCommas", ["number"], [[1234567]])
    agrees(
      "textBefore",
      ["text"],
      [
        ["ada@example.com", "@"],
        ["Ada Lovelace", "L"],
        ["Ada", "@"]
      ]
    )
    agrees(
      "textAfter",
      ["text"],
      [
        ["ada@example.com", "@"],
        ["Ada Lovelace", "l"],
        ["Ada", "@"]
      ]
    )
  })

  test("numbers", () => {
    agrees("absoluteValue", [], [[-3], [2]])
    agrees("isANumber", [], [[3], [Number.NaN], ["3"]])
    agrees("isAnInteger", [], [[3], [3.5]])
    agrees("countTo", [], [[3], [0]])
  })

  test("dates:  before and after, a date or its text;  its parts", () => {
    const early = "2026-01-02T10:00:00.000Z"
    const late = new Date("2026-03-04T10:00:00.000Z")
    expect(run("isBefore", [], early, late)).toBe(true)
    expect(run("isAfter", [], early, late)).toBe(false)
    const when = new Date(2026, 2, 4, 9, 15, 30)
    for (const name of ["yearOf", "monthNumberOf", "dayOf", "hourOf", "minuteOf", "secondOf"])
      agrees(name, [], [[when]])
  })

  test("what it can't tell the kind of, it doesn't write", () => {
    expect(VALUE_HELPERS.includes!(["a", "b"], [undefined])).toBeUndefined()
    expect(VALUE_HELPERS.filter!(["a", "b"], ["text"])).toBeUndefined()
  })
})
