/**
 * The browser's live values (epic `solid-2-final` P35, Q41):  `core.screen`, `core.clock`, `core.device`, the mouse's
 * place, and copying and sharing -- each from a made-up window's events.
 */
import { describe, test, expect, beforeEach, afterEach, vi } from "vite-plus/test"

import { observe } from "spell/util"
import { core, on } from "spell/parser/core"
import { ScreenState } from "spell/parser/core/screen"
import { DeviceState } from "spell/parser/core/device"
import { Clock } from "spell/parser/core/clock"

/** A window enough for `listen()`:  an event target with the fields each reads, changeable by the test. */
function madeUpWindow(fields: Record<string, unknown> = {}) {
  const window = new EventTarget() as EventTarget & Record<string, any>
  const document = Object.assign(new EventTarget(), { visibilityState: "visible", fullscreenElement: null })
  const dark = Object.assign(new EventTarget(), { matches: false })
  const navigator = { onLine: true, userAgent: "Mozilla/5.0 (Macintosh)", maxTouchPoints: 0 }
  Object.assign(window, {
    innerWidth: 1200,
    innerHeight: 800,
    scrollY: 0,
    document,
    navigator,
    matchMedia: (query: string) => (/dark/.test(query) ? dark : Object.assign(new EventTarget(), { matches: false })),
    dark,
    ...fields
  })
  return window as unknown as Window & { dark: typeof dark; document: typeof document; navigator: typeof navigator }
}

/** Every value `read` gave, as it ran again. */
function follow<T>(read: () => T): { seen: T[]; stop: () => void } {
  const seen: T[] = []
  const stop = observe(() => void seen.push(read()))
  return { seen, stop }
}

describe("core.screen", () => {
  test("the window's size, Spell UI's sizes and dark mode, as they change", () => {
    const screen = new ScreenState()
    const window = madeUpWindow()
    const stop = screen.listen(window)
    const width = follow(() => screen.width)
    const dark = follow(() => screen.darkMode)
    try {
      expect(screen.width).toBe(1200)
      expect(screen.height).toBe(800)
      expect(screen.isSize("large")).toBe(true)
      Object.assign(window, { innerWidth: 500 })
      window.dispatchEvent(new Event("resize"))
      expect(screen.isSize("small")).toBe(true)
      expect(width.seen).toEqual([1200, 500])
      // dark mode didn't change:  its reader didn't run again
      expect(dark.seen).toEqual([false])
      window.dark.matches = true
      window.dark.dispatchEvent(new Event("change"))
      expect(screen.darkMode).toBe(true)
      expect(screen.lightMode).toBe(false)
      expect(dark.seen).toEqual([false, true])
    } finally {
      width.stop()
      dark.stop()
      stop()
    }
  })

  test("the tab hidden is heard by `when the browser tab is hidden:`, and the window scrolled down", () => {
    core.resetRuntime()
    const heard: string[] = []
    on("browser-tab-hidden", () => void heard.push("hidden"))
    on("browser-tab-shown", () => void heard.push("shown"))
    const screen = new ScreenState()
    const window = madeUpWindow()
    const stop = screen.listen(window)
    try {
      window.document.visibilityState = "hidden"
      window.document.dispatchEvent(new Event("visibilitychange"))
      expect(screen.tabHidden).toBe(true)
      window.document.visibilityState = "visible"
      window.document.dispatchEvent(new Event("visibilitychange"))
      expect(heard).toEqual(["hidden", "shown"])
      const scroll = follow(() => screen.scrollY)
      const down = follow(() => screen.scrolledDown)
      Object.assign(window, { scrollY: 40, scrollX: 12.4 })
      window.dispatchEvent(new Event("scroll"))
      expect(screen.scrolledDown).toBe(true)
      // `the window scroll`, `the window scroll x` (Q42):  each scroll, but `scrolled down` only as it changes
      Object.assign(window, { scrollY: 90 })
      window.dispatchEvent(new Event("scroll"))
      expect(scroll.seen).toEqual([0, 40, 90])
      expect(down.seen).toEqual([false, true])
      expect(screen.scrollX).toBe(12)
    } finally {
      stop()
    }
  })

  test("a thing's visible size:  0 until it's drawn and measured, then as it changes", () => {
    const screen = new ScreenState()
    const card = {}
    const size = follow(() => screen.visibleWidthOf(card))
    try {
      expect(size.seen).toEqual([0])
      screen.setVisibleSize(card, 120, 180)
      expect(screen.visibleHeightOf(card)).toBe(180)
      expect(size.seen).toEqual([0, 120])
      expect(screen.visibleWidthOf(undefined)).toBe(0)
    } finally {
      size.stop()
    }
  })
})

describe("core.clock", () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 10, 28, 9, 14, 30) }))
  afterEach(() => {
    core.clock.stop()
    vi.useRealTimers()
  })

  test("`now as a short time` redraws each minute, never each second", () => {
    core.clock.start()
    const shown = follow(() => core.dateAs(core.now(), "short time"))
    try {
      vi.advanceTimersByTime(20_000)
      expect(shown.seen.length).toBe(1)
      vi.advanceTimersByTime(20_000)
      expect(shown.seen.length).toBe(2)
      expect(shown.seen[1]).not.toBe(shown.seen[0])
    } finally {
      shown.stop()
    }
  })

  test("`now as a long time` redraws each second;  a date that isn't now never does", () => {
    core.clock.start()
    const due = new Date(2026, 0, 1)
    const live = follow(() => core.dateAs(core.now(), "long time"))
    const still = follow(() => core.dateAs(due, "long time"))
    try {
      vi.advanceTimersByTime(3_100)
      expect(live.seen.length).toBe(4)
      expect(still.seen.length).toBe(1)
    } finally {
      live.stop()
      still.stop()
    }
  })

  test("`now as a short numeric datetime` shows no seconds:  it changes each minute, never each second (P15)", () => {
    core.clock.start()
    const shown = follow(() => core.dateAs(core.now(), "short numeric date and time"))
    try {
      expect(shown.seen).toEqual(["11/28 09:14"])
      vi.advanceTimersByTime(20_000)
      expect(shown.seen).toEqual(["11/28 09:14"])
      vi.advanceTimersByTime(20_000)
      expect(shown.seen).toEqual(["11/28 09:14", "11/28 09:15"])
      expect(core.clock.momentForStyle("short numeric date and time")).toBe("minute")
      expect(core.clock.momentForStyle("numeric date and time")).toBe("second")
    } finally {
      shown.stop()
    }
  })

  test('"5 minutes ago" keeps counting', () => {
    core.clock.start()
    const added = new Date(Date.now() - 5 * 60_000)
    const said = follow(() => core.timeFromNow(added))
    try {
      vi.advanceTimersByTime(1_100)
      expect(said.seen).toEqual(["5 minutes ago", "5 minutes, 1 second ago"])
    } finally {
      said.stop()
    }
  })

  test("never ticks until a page starts it", () => {
    const clock = new Clock()
    const ticked = follow(() => clock.tick("second"))
    try {
      vi.advanceTimersByTime(5_000)
      expect(ticked.seen.length).toBe(1)
      clock.advance("minute")
      expect(ticked.seen.length).toBe(2)
    } finally {
      ticked.stop()
    }
  })
})

describe("core.device", () => {
  test("online and offline, and its kind", () => {
    const device = new DeviceState()
    const window = madeUpWindow()
    const stop = device.listen(window)
    try {
      expect(device.online).toBe(true)
      expect(device.isKind("computer")).toBe(true)
      window.navigator.onLine = false
      window.dispatchEvent(new Event("offline"))
      expect(device.offline).toBe(true)
    } finally {
      stop()
    }
    const phone = new DeviceState()
    const stopPhone = phone.listen(madeUpWindow({ navigator: { onLine: true, userAgent: "iPhone Mobile" } }))
    expect(phone.isKind("phone")).toBe(true)
    stopPhone()
  })

  test("the current location asks the first time it's read, then follows it", () => {
    const device = new DeviceState()
    let report: ((position: { coords: GeolocationCoordinates }) => void) | undefined
    const geolocation = { watchPosition: vi.fn((ok) => ((report = ok), 7)), clearWatch: vi.fn() }
    const stop = device.listen(madeUpWindow({ navigator: { onLine: true, userAgent: "", geolocation } }))
    try {
      expect(geolocation.watchPosition).not.toHaveBeenCalled()
      expect(device.location).toBeUndefined()
      expect(geolocation.watchPosition).toHaveBeenCalledOnce()
      report!({ coords: { latitude: 40.7128, longitude: -74.006, accuracy: 10 } as GeolocationCoordinates })
      expect(`${device.location}`).toBe("40.71, -74.01")
      // its parts (Q42):  `the latitude of the current location`, and by Spanish's names
      expect([device.latitude, device.longitude, device.accuracy]).toEqual([40.7128, -74.006, 10])
      expect(device.location!.latitud).toBe(40.7128)
    } finally {
      stop()
    }
    expect(geolocation.clearWatch).toHaveBeenCalledWith(7)
  })

  test("the battery charging, asked with its level the first time either is read (Q42)", async () => {
    const device = new DeviceState()
    const battery = Object.assign(new EventTarget(), { level: 0.5, charging: true })
    const getBattery = vi.fn(async () => battery)
    const stop = device.listen(madeUpWindow({ navigator: { onLine: true, userAgent: "", getBattery } }))
    try {
      expect(device.batteryCharging).toBe(false)
      await Promise.resolve()
      await Promise.resolve()
      expect(device.batteryCharging).toBe(true)
      expect(device.batteryLevel).toBe(50)
      battery.charging = false
      battery.dispatchEvent(new Event("chargingchange"))
      expect(device.batteryCharging).toBe(false)
      expect(getBattery).toHaveBeenCalledOnce()
    } finally {
      stop()
    }
  })

  test("`when the app is idle for 5 minutes`:  once each time the person is away", () => {
    vi.useFakeTimers()
    const device = new DeviceState()
    const window = madeUpWindow()
    const stop = device.listen(window)
    let runs = 0
    device.whenIdle(300, () => runs++)
    try {
      vi.advanceTimersByTime(299_000)
      window.dispatchEvent(new Event("keydown"))
      vi.advanceTimersByTime(299_000)
      expect(runs).toBe(0)
      vi.advanceTimersByTime(2_000)
      expect(runs).toBe(1)
      vi.advanceTimersByTime(600_000)
      expect(runs).toBe(1)
      window.dispatchEvent(new Event("pointermove"))
      vi.advanceTimersByTime(300_000)
      expect(runs).toBe(2)
    } finally {
      stop()
      vi.useRealTimers()
    }
  })
})

describe("core.input:  the mouse's place, the focus, the selected text", () => {
  test("the mouse x and y, from the program's area, its zoom undone", () => {
    const target = new EventTarget()
    const root = { getBoundingClientRect: () => ({ left: 100, top: 50 }), currentCSSZoom: 2 } as unknown as Element
    const stop = core.input.listen(target, { root: () => root })
    const x = follow(() => core.input.mouseX)
    const shift = follow(() => core.input.shiftKey)
    try {
      target.dispatchEvent(
        Object.assign(new Event("mousemove"), {
          clientX: 300,
          clientY: 250,
          buttons: 0,
          shiftKey: false,
          altKey: false,
          ctrlKey: false,
          metaKey: false
        })
      )
      expect(core.input.mouseX).toBe(100)
      expect(core.input.mouseY).toBe(100)
      expect(`${core.input.mouseLocation}`).toBe("100, 100")
      expect(x.seen).toEqual([0, 100])
      // the shift key's reader doesn't run again for a move
      target.dispatchEvent(
        Object.assign(new Event("mousemove"), {
          clientX: 310,
          clientY: 250,
          buttons: 0,
          shiftKey: false,
          altKey: false,
          ctrlKey: false,
          metaKey: false
        })
      )
      expect(shift.seen).toEqual([false])
    } finally {
      x.stop()
      shift.stop()
      stop()
      core.input.moveMouse(0, 0)
      core.input.reset()
    }
  })

  test("the focused thing outlasts the window losing the focus", () => {
    const thing = {}
    core.input.focusOn(thing)
    core.input.reset()
    expect(core.input.focusedThing).toBe(thing)
    core.input.focusOn(undefined)
  })
})

describe("copying and sharing", () => {
  test("copy to the clipboard writes its text;  share copies where there's no Share menu", async () => {
    const writeText = vi.fn(async () => {})
    vi.stubGlobal("navigator", { clipboard: { writeText } })
    try {
      await core.copyToClipboard(42)
      await core.share("https://spell.app", "Spell")
      expect(writeText.mock.calls).toEqual([["42"], ["https://spell.app"]])
    } finally {
      vi.unstubAllGlobals()
    }
  })

  test("save as a file hands the browser the text as a download of that name, typed by its ending", async () => {
    vi.useFakeTimers()
    const saved = stubDownloads()
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      core.saveAsFile("a,b", "parts.csv")
      core.saveAsFile({ name: "bolt" }, "part.json")
      core.saveAsFile(42, "count.txt")
      core.saveAsFile(undefined, "empty.log")
      expect(await saved.files()).toEqual([
        { name: "parts.csv", type: "text/csv;charset=utf-8", text: "\uFEFFa,b" },
        { name: "part.json", type: "application/json;charset=utf-8", text: core.joined({ name: "bolt" }, "") },
        { name: "count.txt", type: "text/plain;charset=utf-8", text: "42" },
        { name: "empty.log", type: "text/plain;charset=utf-8", text: "" }
      ])
      expect(saved.revoked).toEqual([])
      vi.runAllTimers()
      expect(saved.revoked).toEqual(saved.urls)
      expect(warn).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
      warn.mockRestore()
      vi.unstubAllGlobals()
    }
  })

  test("save as a file says on the console what it couldn't do as asked", async () => {
    const saved = stubDownloads()
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      core.saveAsFile("a", "")
      core.saveAsFile("a", undefined)
      core.saveAsFile("a", "reports/2026\\parts.csv")
      core.saveAsFile("a", "report")
      expect(warn.mock.calls).toEqual([
        ["save as a file:  the file has no name, so nothing was saved"],
        ["save as a file:  the file has no name, so nothing was saved"],
        ['save as a file:  a file name can\'t hold a folder, so it was saved as "parts.csv"'],
        ['save as a file:  "report" has no ending, so it was saved as plain text']
      ])
      expect(await saved.files()).toEqual([
        { name: "parts.csv", type: "text/csv;charset=utf-8", text: "\uFEFFa" },
        { name: "report", type: "text/plain;charset=utf-8", text: "a" }
      ])
    } finally {
      warn.mockRestore()
      vi.unstubAllGlobals()
    }
  })

  test("save as a file with no browser page saves nothing, and says so", () => {
    vi.stubGlobal("document", undefined)
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      expect(() => core.saveAsFile("a", "parts.csv")).not.toThrow()
      expect(warn).toHaveBeenCalledWith("save as a file:  this needs a browser page, so nothing was saved")
    } finally {
      warn.mockRestore()
      vi.unstubAllGlobals()
    }
  })

  test("share opens the Share menu with a link and its title", async () => {
    const share = vi.fn(async () => {})
    vi.stubGlobal("navigator", { share })
    try {
      await core.share("https://spell.app", "Spell")
      expect(share).toHaveBeenCalledWith({ url: "https://spell.app", title: "Spell" })
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

/** A page whose links save nothing:  each download's name, type and text, and the addresses made and let go. */
function stubDownloads() {
  const blobs: { name: string; blob: Blob }[] = []
  const urls: string[] = []
  const revoked: string[] = []
  const byUrl = new Map<string, Blob>()
  vi.stubGlobal("URL", {
    createObjectURL(blob: Blob) {
      const url = `blob:${urls.length}`
      urls.push(url)
      byUrl.set(url, blob)
      return url
    },
    revokeObjectURL: (url: string) => revoked.push(url)
  })
  vi.stubGlobal("document", {
    body: { append() {} },
    createElement() {
      const link = {
        href: "",
        download: "",
        style: {},
        click: () => blobs.push({ name: link.download, blob: byUrl.get(link.href)! }),
        remove() {}
      }
      return link
    }
  })
  return {
    urls,
    revoked,
    files: () =>
      Promise.all(
        blobs.map(async ({ name, blob }) => ({
          name,
          type: blob.type,
          text: new TextDecoder("utf-8", { ignoreBOM: true }).decode(await blob.arrayBuffer())
        }))
      )
  }
}
