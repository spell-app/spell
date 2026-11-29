/**
 * The device the program runs on, readable ANYWHERE (epic `solid-2-final` P35, Q41):  `core.device`,
 * what `the device is offline` and `the current location` compile to.
 *
 * ```ts
 * core.device.online                // `the device is online`;  `the device is offline` is `!online`
 * core.device.isKind("phone")       // `the device is a phone`, `a tablet`, `a computer`
 * core.device.location              // `the current location`:  where it is, as it moves;  asks the person first
 * core.device.latitude              // `the latitude of the current location`;  `longitude`, `accuracy` (meters)
 * core.device.batteryLevel          // `the battery level`, 0 to 100;  only Chrome and Edge say
 * core.device.batteryCharging       // `the battery is charging`;  only Chrome and Edge say
 * core.device.networkSlow           // `the network is slow`;  only Chrome and Edge say
 * core.device.whenIdle(300, run)    // `when the app is idle for 5 minutes:`
 * ```
 *
 * - Each value is reactive:  a drawing that shows one redraws as it changes.
 * - The page keeps it up to date:  `core.device.listen(window)`, called once by the page that runs the program.
 *   - `spell run` and tests have no page:  online, a computer, nowhere, no battery;  a test may `set()` it.
 * - What the browser asks the person first (where they are) is asked the first time it's read (Q3 A):
 *   until they answer, and if they say no, it's nothing.
 * - Imports only `spell/util`:  no browser global but the window `listen()` is handed.
 */
import { getState, setState } from "spell/util"

/** What kinds of device `the device is a ...` knows. */
export const DEVICE_KINDS = ["phone", "tablet", "computer"] as const

/** A kind of device:  `the device is a phone`. */
export type DeviceKind = (typeof DEVICE_KINDS)[number]

/**
 * Where the device is:  `the current location`.
 * - Said as text, `40.71, -74.01`.
 * - Its parts by both languages' names (Q42):  `latitude` is `latitud` too, `longitude` `longitud`,
 *   `accuracy` `precision`.
 */
export type DeviceLocation = {
  /** degrees north of the equator, south below 0 */
  latitude: number
  /** degrees east of Greenwich, west below 0 */
  longitude: number
  /** how far off it may be, in meters */
  accuracy: number
  /** `latitude`, by Spanish's name */
  latitud: number
  /** `longitude`, by Spanish's name */
  longitud: number
  /** `accuracy`, by Spanish's name */
  precision: number
  /** said as text:  `40.71, -74.01` */
  toString(): string
}

/** How long the person may touch nothing before they're idle, in seconds, as each `when the app is idle` says. */
type IdleWatch = { seconds: number; run: () => unknown; timer?: ReturnType<typeof setTimeout>; hasRun: boolean }

/** The device's fields, as `set()` takes them. */
export type DeviceFields = {
  online: boolean
  kind: DeviceKind
  /** where it is, once the person let it say */
  location: DeviceLocation | undefined
  /** how full its battery is, 0 to 100;  `undefined` where the browser doesn't say */
  batteryLevel: number | undefined
  /** its battery is charging;  `false` where the browser doesn't say */
  batteryCharging: boolean
  /** its network is slow:  2G or 3G, or the person asked to save data */
  networkSlow: boolean
}

/** What a browser's `navigator` may have that not every one does. */
type Navigator2 = Navigator & {
  userAgentData?: { mobile?: boolean }
  connection?: EventTarget & { effectiveType?: string; saveData?: boolean }
  getBattery?: () => Promise<EventTarget & { level: number; charging?: boolean }>
}

/** The person's touches that end their being idle. */
const ACTIVITY_EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"]

/** The device:  see the module's docs.  ONE per running core, `core.device`. */
export class DeviceState {
  /** Each field as its own reactive state:  a reader of one re-runs only as it changes. */
  private field<K extends keyof DeviceFields>(key: K): DeviceFields[K] {
    return getState(this, key, () => STARTING[key])
  }
  /** The window `listen()` was handed. */
  private window: Window | undefined
  /** What stops watching where it is, once it's been asked. */
  private stopWatchingLocation: (() => void) | undefined
  /** Has its battery been asked for? */
  private askedBattery = false
  /** Each `when the app is idle for ...` running now. */
  private idleWatches = new Set<IdleWatch>()

  get online(): boolean {
    return this.field("online")
  }
  get offline(): boolean {
    return !this.field("online")
  }
  get kind(): DeviceKind {
    return this.field("kind")
  }
  get networkSlow(): boolean {
    return this.field("networkSlow")
  }

  /** Is the device a `kind`:  `the device is a phone`. */
  isKind(kind: string): boolean {
    return this.field("kind") === kind
  }

  /**
   * Where the device is, updated as it moves:  `the current location`.
   * - The first read asks the browser, which asks the person (Q3 A):  nothing until they answer, or if they say no.
   */
  get location(): DeviceLocation | undefined {
    if (!this.stopWatchingLocation) this.watchLocation()
    return this.field("location")
  }

  /** How far north the device is, in degrees:  `the latitude of the current location`;  nothing until it's known. */
  get latitude(): number | undefined {
    return this.location?.latitude
  }

  /** How far east the device is, in degrees:  `the longitude of the current location` -- see `latitude`. */
  get longitude(): number | undefined {
    return this.location?.longitude
  }

  /** How far off its location may be, in meters:  `the accuracy of the current location` -- see `latitude`. */
  get accuracy(): number | undefined {
    return this.location?.accuracy
  }

  /**
   * Is the battery charging:  `the battery is charging` (Q42).
   * - Only Chrome and Edge say:  no elsewhere.  The first read asks the browser.
   */
  get batteryCharging(): boolean {
    if (!this.askedBattery) this.askBattery()
    return this.field("batteryCharging")
  }

  /**
   * How full the battery is, 0 to 100:  `the battery level`.
   * - Only Chrome and Edge say:  nothing elsewhere.  The first read asks the browser.
   */
  get batteryLevel(): number | undefined {
    if (!this.askedBattery) this.askBattery()
    return this.field("batteryLevel")
  }

  /**
   * Run `run` once the person has touched nothing for `seconds`:  `when the app is idle for 5 minutes:`.
   * - Once each time they're away:  touching anything starts the wait again.
   * - Ends with the program, or with what it returns.
   */
  whenIdle(seconds: number, run: () => unknown): () => void {
    const watch: IdleWatch = { seconds, run, hasRun: false }
    this.idleWatches.add(watch)
    this.restartIdle(watch)
    return () => {
      if (watch.timer) clearTimeout(watch.timer)
      this.idleWatches.delete(watch)
    }
  }

  /** SIDE EFFECT:  the person touched something:  every idle wait starts again. */
  noteActivity(): void {
    for (const watch of this.idleWatches) {
      watch.hasRun = false
      this.restartIdle(watch)
    }
  }

  /** SIDE EFFECT:  change some fields, e.g. a test's `core.device.set({ online: false })`;  readers re-run. */
  set(fields: Partial<DeviceFields>): void {
    for (const [key, value] of Object.entries(fields)) setState(this, key, value)
  }

  /**
   * Keep up with the device:  its network, its kind, and the person's touches (for `when the app is idle`).
   * - Returns what stops listening.
   */
  listen(window: Window): () => void {
    this.window = window
    const navigator = window.navigator as Navigator2
    const connection = navigator.connection
    const readNetwork = () =>
      this.set({
        online: navigator.onLine !== false,
        networkSlow: !!connection?.saveData || /^(slow-2g|2g|3g)$/.test(connection?.effectiveType ?? "")
      })
    this.set({ kind: kindOf(window) })
    readNetwork()
    const activity = () => this.noteActivity()
    for (const type of ACTIVITY_EVENTS) window.addEventListener(type, activity, { capture: true, passive: true })
    window.addEventListener("online", readNetwork)
    window.addEventListener("offline", readNetwork)
    connection?.addEventListener?.("change", readNetwork)
    return () => {
      for (const type of ACTIVITY_EVENTS) window.removeEventListener(type, activity, { capture: true })
      window.removeEventListener("online", readNetwork)
      window.removeEventListener("offline", readNetwork)
      connection?.removeEventListener?.("change", readNetwork)
      this.stopWatchingLocation?.()
      for (const watch of this.idleWatches) if (watch.timer) clearTimeout(watch.timer)
    }
  }

  ////////////////
  // ## What the browser is asked
  ////////////////

  /** Ask the browser where the device is, and keep asking as it moves. */
  private watchLocation(): void {
    this.stopWatchingLocation = () => {}
    const geolocation = this.window?.navigator.geolocation
    if (!geolocation) return
    const id = geolocation.watchPosition(
      ({ coords }) => this.set({ location: locationOf(coords.latitude, coords.longitude, coords.accuracy) }),
      // said no, or can't tell:  nowhere
      () => this.set({ location: undefined })
    )
    this.stopWatchingLocation = () => geolocation.clearWatch(id)
  }

  /** Ask the browser how full the battery is, and keep up as it changes. */
  private askBattery(): void {
    this.askedBattery = true
    const getBattery = (this.window?.navigator as Navigator2 | undefined)?.getBattery
    if (!getBattery) return
    getBattery
      .call(this.window!.navigator)
      .then((battery) => {
        const read = () =>
          this.set({ batteryLevel: Math.round(battery.level * 100), batteryCharging: !!battery.charging })
        read()
        battery.addEventListener("levelchange", read)
        battery.addEventListener("chargingchange", read)
      })
      .catch((error: unknown) => console.warn("the battery level:", error))
  }

  /** Wait `watch.seconds` from now, then run it, once. */
  private restartIdle(watch: IdleWatch): void {
    if (watch.timer) clearTimeout(watch.timer)
    watch.timer = setTimeout(() => {
      watch.timer = undefined
      if (watch.hasRun) return
      watch.hasRun = true
      try {
        void Promise.resolve(watch.run()).catch((error: unknown) => console.error(error))
      } catch (error) {
        console.error(error)
      }
    }, watch.seconds * 1000)
  }
}

/** A device's location, said as text:  `40.71, -74.01`. */
export function locationOf(latitude: number, longitude: number, accuracy = 0): DeviceLocation {
  return Object.freeze({
    latitude,
    longitude,
    accuracy,
    // Spanish's names, for `la latitud de ...`
    latitud: latitude,
    longitud: longitude,
    precision: accuracy,
    toString: () => `${round(latitude)}, ${round(longitude)}`
  })
}

/** The device with no page:  online, a computer, nowhere, no battery. */
const STARTING: DeviceFields = Object.freeze({
  online: true,
  kind: "computer",
  location: undefined,
  batteryLevel: undefined,
  batteryCharging: false,
  networkSlow: false
})

/**
 * What kind of device the page runs on, whatever its window's size.
 * - Guessed from what the browser says of itself, so it can be wrong:  an iPad says it's a Mac, but has a touch screen.
 */
function kindOf(window: Window): DeviceKind {
  const navigator = window.navigator as Navigator2
  const agent = navigator.userAgent ?? ""
  if (/iPad|Tablet/i.test(agent) || (/Macintosh/.test(agent) && (navigator.maxTouchPoints ?? 0) > 1)) return "tablet"
  if (/Android/i.test(agent) && !/Mobile/i.test(agent)) return "tablet"
  if (navigator.userAgentData?.mobile || /iPhone|iPod|Mobile/i.test(agent)) return "phone"
  return "computer"
}

/** `degrees` to two places, as a location says itself. */
function round(degrees: number): number {
  return Math.round(degrees * 100) / 100
}
