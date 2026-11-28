import { afterEach, describe, expect, test, vi } from "vite-plus/test"

import { PerfTracks } from "spell/util/PerfTracks"

describe("PerfTracks", () => {
  afterEach(() => vi.restoreAllMocks())

  test("a span paints once, on Spell's group, its findings as properties;  Solid's tracks turn on with the first", () => {
    const release = PerfTracks.enable()
    const solidOff = vi.fn()
    const solidOn = vi.fn(() => solidOff)
    PerfTracks.takeSolidTracks(solidOn)
    const measure = vi.spyOn(performance, "measure")
    const done = PerfTracks.start("Places", "read films films")
    done({ rows: 3 })
    done({ failed: "late" })
    expect(measure).toHaveBeenCalledOnce()
    const [name, options] = measure.mock.calls[0]! as [string, PerformanceMeasureOptions]
    expect(name).toBe("Places:  read films films")
    expect(options.detail).toEqual({
      devtools: expect.objectContaining({
        dataType: "track-entry",
        track: "Places",
        trackGroup: "Spell",
        properties: [["rows", "3"]]
      })
    })
    expect(solidOn).toHaveBeenCalledOnce()
    // cleared as soon as it's painted
    expect(performance.getEntriesByName(name)).toEqual([])
    release()
    expect(solidOff).toHaveBeenCalledOnce()
  })

  test("a failure is red, saying why", () => {
    const release = PerfTracks.enable()
    const measure = vi.spyOn(performance, "measure")
    PerfTracks.start("Actions", "deal")({ failed: "no cards" })
    const options = measure.mock.calls[0]![1] as PerformanceMeasureOptions
    expect(options.detail.devtools).toMatchObject({ color: "error", properties: [["failed", "no cards"]] })
    release()
  })
})
