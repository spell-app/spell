import { afterEach, describe, expect, test, vi } from "vite-plus/test"

import { HOLD_AFTER_UNUSED, HoldTimers, MOST_ROWS_KEPT, deviceLimits } from "spell/places"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe("deviceLimits()", () => {
  test("by the memory the browser says the device has", () => {
    const at = (deviceMemory: number) => {
      vi.stubGlobal("navigator", { deviceMemory })
      return deviceLimits()
    }
    expect(at(2)).toEqual({ mostRowsKept: 500, holdAfterUnused: 2 * 60_000 })
    expect(at(4)).toEqual({ mostRowsKept: 1000, holdAfterUnused: 3 * 60_000 })
    expect(at(8)).toEqual({ mostRowsKept: MOST_ROWS_KEPT, holdAfterUnused: HOLD_AFTER_UNUSED })
  })

  test("where it doesn't say:  a phone is the smallest, anything else the largest", () => {
    vi.stubGlobal("navigator", {})
    // the first query `currentPlatform()` asks is the phone's
    const platform = vi.spyOn(globalThis, "matchMedia").mockImplementation(() => ({ matches: true }) as MediaQueryList)
    expect(deviceLimits()).toEqual({ mostRowsKept: 500, holdAfterUnused: 2 * 60_000 })
    platform.mockImplementation(() => ({ matches: false }) as MediaQueryList)
    expect(deviceLimits()).toEqual({ mostRowsKept: MOST_ROWS_KEPT, holdAfterUnused: HOLD_AFTER_UNUSED })
  })
})

describe("HoldTimers", () => {
  test("each item goes at its time, on one timer per place;  one used again stays", async () => {
    vi.useFakeTimers()
    const gone: string[] = []
    const holds = new HoldTimers<string>((item) => gone.push(item))
    holds.hold("cookbook", "a", 1000)
    holds.hold("cookbook", "b", 3000)
    holds.hold("cookbook", "c", 2000)
    holds.use("cookbook", "c")
    await vi.advanceTimersByTimeAsync(1500)
    expect(gone).toEqual(["a"])
    await vi.advanceTimersByTimeAsync(2000)
    expect(gone).toEqual(["a", "b"])
    expect(holds.isHolding("cookbook", "c")).toBe(false)
  })
})
