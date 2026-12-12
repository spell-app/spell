import { describe, expect, it } from "vite-plus/test"

import { SparkValues } from "spell/util/SparkValues"

/** The weekly visits the research draws. */
const VISITS = [12, 18, 15, 22, 30, 26, 41, 38, 35, 44, 52, 49]

describe("SparkValues.of()", () => {
  it("reads numbers from text split by spaces or commas, a word that isn't a number a gap", () => {
    expect(SparkValues.of("12 18 15")).toEqual([12, 18, 15])
    expect(SparkValues.of("12, 18,15")).toEqual([12, 18, 15])
    expect(SparkValues.of("12 - 15 none -3.5")).toEqual([12, undefined, 15, undefined, -3.5])
    expect(SparkValues.of("")).toEqual([])
  })

  it("reads a list as it is, and one number from each thing with a key", () => {
    expect(SparkValues.of([1, null, "3", NaN])).toEqual([1, undefined, 3, undefined])
    expect(SparkValues.of(new Set([4, 5]))).toEqual([4, 5])
    expect(SparkValues.of([{ visits: 3 }, { visits: 7 }, {}], "visits")).toEqual([3, 7, undefined])
    expect(SparkValues.of({ not: "a list" })).toEqual([])
    expect(SparkValues.of(undefined)).toEqual([])
  })
})

describe("SparkValues.rangeOf()", () => {
  it("is its own lowest to highest, from zero, or written out", () => {
    expect(SparkValues.rangeOf(VISITS)).toEqual([12, 52])
    expect(SparkValues.rangeOf(VISITS, "zero")).toEqual([0, 52])
    expect(SparkValues.rangeOf([-4, 3], "zero")).toEqual([-4, 3])
    expect(SparkValues.rangeOf(VISITS, "60 0")).toEqual([0, 60])
    expect(SparkValues.rangeOf(VISITS, [10, 20])).toEqual([10, 20])
    expect(SparkValues.rangeOf([undefined])).toEqual([0, 0])
    // bars:  a quarter of the range under the lowest, so the bars differ;  from zero once a value is zero or below
    expect(SparkValues.rangeOf(VISITS, "bars")).toEqual([2, 52])
    expect(SparkValues.rangeOf([-4, 3], "bars")).toEqual([-4, 3])
  })

  it("shares one range across several lists", () => {
    expect(SparkValues.sharedRangeOf([[1, 5], [3, 9], []])).toEqual([1, 9])
  })
})

describe("SparkValues.factsOf()", () => {
  it("says how many, the first and last, and every place the highest and lowest are at", () => {
    const facts = SparkValues.factsOf([3, undefined, 9, 1, 9, 1, -2])
    expect(facts).toMatchObject({
      count: 7,
      missing: 1,
      first: { value: 3, at: 0 },
      last: { value: -2, at: 6 },
      highest: 9,
      lowest: -2,
      highestAt: [2, 4],
      lowestAt: [6],
      wins: 5,
      losses: 1
    })
  })

  it("has nothing to say of no numbers", () => {
    expect(SparkValues.factsOf([])).toMatchObject({ count: 0, first: undefined, highest: undefined, highestAt: [] })
  })
})

describe("SparkValues.blocksOf() and copyTextOf()", () => {
  it("draws the research's weekly visits as blocks", () => {
    expect(SparkValues.blocksOf(VISITS)).toBe("▁▂▂▃▄▃▆▆▅▇█▇")
  })

  it("leaves a space for a gap, the middle block when all are the same, and keeps a written range", () => {
    expect(SparkValues.blocksOf([1, undefined, 3])).toBe("▁ █")
    expect(SparkValues.blocksOf([5, 5])).toBe("▄▄")
    expect(SparkValues.blocksOf([5], "0 10")).toBe("▅")
  })

  it("copies the blocks and the real numbers", () => {
    expect(SparkValues.copyTextOf([1, undefined, 3])).toBe("▁ █ 1, -, 3")
    expect(SparkValues.copyTextOf([1000], (value) => value.toLocaleString("en"))).toBe("▄ 1,000")
    expect(SparkValues.copyTextOf([])).toBe("")
  })
})
