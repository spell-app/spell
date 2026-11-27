import { describe, expect, test } from "vite-plus/test"

import { HeldMap } from "spell/util/HeldMap"

describe("HeldMap", () => {
  test("a value let go that something still holds is found again, the same one, and held again", () => {
    const map = new HeldMap<string, { title: string }>()
    const soup = { title: "Soup" }
    map.set("r1", soup)
    expect(map.letGo("r1")).toBe(true)
    expect(map.isHeld("r1")).toBe(false)
    expect(map.size).toBe(0)
    expect(map.has("r1")).toBe(true)
    expect(map.get("r1")).toBe(soup)
    expect(map.isHeld("r1")).toBe(true)
  })

  test("set() and delete() forget what was let go", () => {
    const map = new HeldMap<string, object>()
    const first = {}
    map.set("r1", first)
    map.letGo("r1")
    const second = {}
    map.set("r1", second)
    expect(map.get("r1")).toBe(second)
    map.letGo("r1")
    expect(map.delete("r1")).toBe(true)
    expect(map.get("r1")).toBeUndefined()
  })

  test("letting go of what it doesn't hold says so;  a value that isn't an object is simply deleted", () => {
    const map = new HeldMap<string, number>()
    expect(map.letGo("none")).toBe(false)
    map.set("n", 3)
    expect(map.letGo("n")).toBe(true)
    expect(map.get("n")).toBeUndefined()
  })
})
