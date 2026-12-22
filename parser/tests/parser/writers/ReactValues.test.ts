import { stripTypeScriptTypes } from "node:module"

import { describe, expect, test } from "vite-plus/test"

import { core } from "spell/parser/core/model"
import { HELPER_FUNCTIONS, VALUE_HELPERS } from "spell/parser/parser/writers/ReactValues"

/**
 * `ReactValues`:  each value helper, as React writes it, against the core's own helper on the same values.
 * - Each written form is run as javascript:  its arguments are `a`, `b`, `c`;  its helper functions' types stripped.
 * - The writer hands positions over as indexes from 0 already:  `item 3` is `2` here, as the core's own takes it.
 */

/** `HELPER_FUNCTIONS`, as javascript:  their TypeScript types taken out. */
const FUNCTIONS = stripTypeScriptTypes(Object.values(HELPER_FUNCTIONS).join("\n"))

/** Run value helper `name`, written for `kinds`, on `values`. */
function run(name: string, kinds: Array<string | undefined>, ...values: unknown[]): unknown {
  const names = ["a", "b", "c"].slice(0, values.length)
  const written = VALUE_HELPERS[name]!(names, kinds)
  if (written === undefined) throw new TypeError(`${name}:  not written for ${kinds.join(", ")}`)
  // oxlint-disable-next-line typescript/no-implied-eval -- runs the TypeScript the writer wrote, as the app would
  return new Function(...names, `${FUNCTIONS}\nreturn ${written}`)(...values)
}

/** `written`, a value helper's code over its first argument `a`, run on `value`. */
function runWritten(written: string, value: unknown): unknown {
  // oxlint-disable-next-line typescript/no-implied-eval -- runs the TypeScript the writer wrote, as the app would
  return new Function("a", `${FUNCTIONS}\nreturn ${written}`)(value)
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
    expect(VALUE_HELPERS.dateAs!(["sent", '"nonsense"'], ["date"])).toBeUndefined()
  })

  test("a short date:  no year this year, two digits another;  as the core says it", () => {
    expect(VALUE_HELPERS.dateAs!(["sent", '"short"'], ["date"])).toBe("shortDate(sent)")
    const thisYear = new Date(new Date().getFullYear(), 10, 7, 9, 14)
    const written = VALUE_HELPERS.dateAs!(["a", '"short"'], ["date", "text"])!
    for (const date of [thisYear, new Date(2019, 0, 3)])
      expect(runWritten(written, date), String(date)).toBe(inCore("dateAs", date, "short"))
  })

  test("a date joined to text:  said in words, as the core's plain style says it;  nothing is empty", () => {
    const when = new Date(2026, 10, 7, 9, 14)
    agrees(
      "joined",
      ["text", "date"],
      [
        ["", when],
        ["", undefined]
      ]
    )
    expect(VALUE_HELPERS.joined!(['"on "', "made"], ["text", "date"])).toContain("new Date(made).toLocaleString(")
  })

  test("text's characters, as a list;  upper and lower case of text, or a type's value that may be nothing", () => {
    agrees("valuesOf", ["text"], [["abc"], [""], ["🂡🂢"]])
    expect(VALUE_HELPERS.valuesOf!(["wanted"], ["text"])).toBe("[...wanted]")
    agrees("upperCase", ["Format"], [["csv"], [undefined]])
    agrees("lowerCase", ["Format"], [["CSV"], [undefined]])
    expect(VALUE_HELPERS.upperCase!(["format"], ["Format"])).toBe('(format ?? "").toLocaleUpperCase()')
    expect(VALUE_HELPERS.upperCase!(["format"], ["number"])).toBeUndefined()
  })

  test("a pause, in the unit it's said in;  a unit it can't tell isn't written", async () => {
    expect(VALUE_HELPERS.pauseFor!(["50", '"msec"'], ["number", "text"])).toBe(
      "new Promise((resolve) => setTimeout(resolve, 50))"
    )
    expect(VALUE_HELPERS.pauseFor!(["2", '"seconds"'], ["number", "text"])).toBe(
      "new Promise((resolve) => setTimeout(resolve, 2000))"
    )
    expect(VALUE_HELPERS.pauseFor!(["delay"], ["number"])).toBe(
      "new Promise((resolve) => setTimeout(resolve, delay * 1000))"
    )
    expect(VALUE_HELPERS.pauseFor!(["2", "unit"], ["number", undefined])).toBeUndefined()
    const before = Date.now()
    await runWritten(VALUE_HELPERS.pauseFor!(["a", '"msec"'], ["number", "text"])!, 20)
    expect(Date.now() - before).toBeGreaterThanOrEqual(15)
  })

  test("a dialog:  the browser's own, a title its first line, its button's words left out;  more isn't written", () => {
    expect(VALUE_HELPERS.alert!(['"Closing"'], ["text"])).toBe('window.alert("Closing")')
    expect(VALUE_HELPERS.alert!(['"Closing"', '"Close"'], ["text", "text"])).toBe('window.alert("Closing")')
    expect(VALUE_HELPERS.alert!(['"Closing"', '{ title: "Shop" }'], ["text", "Object"])).toBe(
      'window.alert("Shop\\n\\nClosing")'
    )
    expect(VALUE_HELPERS.alert!(["words", '{ title: "Shop" }'], ["text", "Object"])).toBe(
      'window.alert(`${"Shop"}\\n\\n${words}`)'
    )
    expect(VALUE_HELPERS.alert!(['"Closing"', '{ title: "Shop", size: "big" }'], ["text", "Object"])).toBeUndefined()
    // its button's words (`with "Close"`):  the browser's dialog has its own button
    expect(VALUE_HELPERS.alert!(['"Closing"', '{ title: "Shop", okText: "Close" }'], ["text", "Object"])).toBe(
      'window.alert("Shop\\n\\nClosing")'
    )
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

  test("lists:  copies, merged, smallest and largest, a random few, a range of numbers", () => {
    agrees("duplicateList", ["list"], [[["a", "b"]], [[]]])
    agrees("valuesOf", ["list"], [[["a", "b"]]])
    agrees("mergeLists", ["list"], [[[["a"], ["b", "c"]]], [[[], ["d"]]]])
    agrees("smallestOf", ["list"], [[[3, 1, 2]], [["b", "a"]], [[]]])
    agrees("largestOf", ["list"], [[[3, 1, 2]], [["b", "a"]], [[]]])
    agrees(
      "getRange",
      [],
      [
        [1, 4],
        [4, 1],
        [3, 3],
        [2, 5.5],
        ["a", 3]
      ]
    )
    const shuffled = run("shuffled", ["list"], [1, 2, 3, 4]) as number[]
    expect([...shuffled].sort((one, other) => one - other)).toEqual([1, 2, 3, 4])
    const few = run("randomItemsOf", ["list"], [1, 2, 3, 4], 2) as number[]
    expect(few).toHaveLength(2)
    expect(new Set(few).size).toBe(2)
    expect(run("randomItemsOf", ["list"], [1, 2, 3])).toHaveLength(3)
  })

  test("in turn:  a function that doesn't wait is the list's own method;  one that waits isn't written", () => {
    expect(VALUE_HELPERS.forEachSequential!(["cards", "(card) => show(card)"], ["list"])).toBe(
      "cards.forEach((card) => show(card))"
    )
    expect(VALUE_HELPERS.filterInTurn!(["cards", "(card) => card.up"], ["list"])).toBe(
      "cards.filter((card) => card.up)"
    )
    expect(VALUE_HELPERS.forEachSequential!(["cards", "async (card) => await show(card)"], ["list"])).toBeUndefined()
    // nothing in it waits, though Spell marks it `async`:  plain
    expect(VALUE_HELPERS.filterInTurn!(["cards", "async (card) => card.up"], ["list"])).toBe(
      "cards.filter((card) => card.up)"
    )
    expect(VALUE_HELPERS.itemWhereInTurn!(["cards", "async (card) => card.up"], ["list"])).toBe(
      "cards.find((card) => card.up)"
    )
    const lastOf = (column: number[]) => column.at(-1)
    expect(run("pickFromEach", ["list"], [[1], [], [3]], lastOf)).toEqual([
      ...(inCore("pickFromEach", [[1], [], [3]], lastOf) as Iterable<number>)
    ])
    expect(VALUE_HELPERS.pickFromEach!(["columns", "(column, position) => column"], ["list"])).toBeUndefined()
  })

  test("newest first:  a key read backwards, nothing still last", () => {
    const rows = [{ sent: 2 }, { sent: undefined }, { sent: 9 }, { sent: 5 }]
    // oxlint-disable-next-line typescript/no-implied-eval -- runs the TypeScript the writer wrote, as the app would
    const written = new Function(
      "rows",
      `${FUNCTIONS}\nreturn ${VALUE_HELPERS.sortedBy!(["rows", "(row) => descending(row.sent)"], ["list"])}`
    )(rows) as Array<{ sent?: number }>
    const inTheCore = inCore("sortedBy", rows, (row: { sent?: number }) => inCore("descending", row.sent))
    expect(written).toEqual(inTheCore)
    expect(written.map((row) => row.sent)).toEqual([9, 5, 2, undefined])
  })

  test("a sort Spell waits for each key of:  one whose key waits for nothing is a plain sort;  one that waits isn't", () => {
    expect(VALUE_HELPERS.sortedByInTurn!(["rows", "async (row) => row.name"], ["list"])).toBe(
      VALUE_HELPERS.sortedBy!(["rows", "(row) => row.name"], ["list"])
    )
    expect(VALUE_HELPERS.sortedByInTurn!(["rows", "async (row) => await nameOf(row)"], ["list"])).toBeUndefined()
  })

  test("text:  quoted, title case, a character from its number", () => {
    agrees("doubleQuote", [], [["a"], ['"a"'], [3]])
    agrees("backTickQuote", [], [["a"], ["`a`"], [3]])
    agrees("titleCase", [], [["ace of spades"], ["NASA rocket"], ["jean-luc's"], [undefined], [3]])
    agrees("unicode", [], [[0x1f0a0], [65], [-1], [1.5], [undefined], [0x110000]])
  })

  test("numbers:  a random one in its range, truthy as Spell says it", () => {
    for (let roll = 0; roll < 50; roll++) {
      expect([1, 2, 3, 4, 5, 6]).toContain(run("randomNumber", [], 6))
      expect([3, 4, 5]).toContain(run("randomNumber", [], 5, 3))
    }
    agrees("isTruthy", [], [[0], [""], [false], [null], [undefined], ["a"]])
    expect(VALUE_HELPERS.randomNumber!([], [])).toBeUndefined()
    expect(VALUE_HELPERS.random!([], [])).toBe("Math.random()")
  })

  test("dates:  words, parts, days, durations, moved by an amount", () => {
    const when = new Date(2026, 10, 17, 21, 5, 30)
    const morning = new Date(2026, 0, 4, 9, 0)
    for (const name of [
      "shortYearOf",
      "weekOf",
      "monthOf",
      "shortMonthOf",
      "weekdayOf",
      "shortWeekdayOf",
      "isAM",
      "isPM",
      "startOfDay",
      "endOfDay",
      "daysInMonth",
      "isWeekendDay"
    ])
      agrees(name, [], [[when], [morning], [new Date(2026, 1, 28, 23, 59)], [new Date(2025, 11, 29)]])
    agrees(
      "secondsBetween",
      [],
      [
        [when, morning],
        [morning, when]
      ]
    )
    agrees(
      "isSameDay",
      [],
      [
        [when, new Date(2026, 10, 17, 1)],
        [when, morning]
      ]
    )
    agrees("daysSince", [], [[new Date(Date.now() - 3 * 86_400_000)], [new Date()]])
    agrees("daysUntil", [], [[new Date(Date.now() + 3 * 86_400_000)], [new Date()]])
    agrees("dateFrom", [], [["2026-12-25"], ["2026-12-25T10:00"], ["nonsense"], [undefined], [when]])
    agrees(
      "addToDate",
      [],
      [
        [when, 2, "day"],
        [when, 90, "minute"],
        [when, 5]
      ]
    )
    agrees(
      "subtractFromDate",
      [],
      [
        [when, 1, "hour"],
        [when, 3, "day"]
      ]
    )
    for (const part of ["days", "hours", "minutes", "seconds"])
      agrees(
        "durationPartOf",
        [],
        [
          [200_000, part],
          [-200_000, part],
          [59.9, part]
        ]
      )
    expect(run("nextWeekend", [])).toEqual(inCore("nextWeekend"))
    expect((run("todayAt", [], 21, 30) as Date).getTime()).toBe((inCore("todayAt", 21, 30) as Date).getTime())
    expect(run("todayAt", [], 12)).toEqual(inCore("todayAt", 12))
  })

  test("what it can't tell the kind of, it doesn't write", () => {
    expect(VALUE_HELPERS.includes!(["a", "b"], [undefined])).toBeUndefined()
    expect(VALUE_HELPERS.filter!(["a", "b"], ["text"])).toBeUndefined()
  })
})
