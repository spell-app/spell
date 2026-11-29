/**
 * The device's camera, for a program (epic `solid-2-final` P35, Q42):  `core.camera`, what `use the front camera`,
 * `<video source="camera" />` and `show the camera` compile to.
 *
 * ```ts
 * core.camera.use("front")              // `use the front camera`;  `use the back camera` is "back"
 * core.camera.useNamed("FaceTime HD")   // `use the camera "FaceTime HD"`
 * core.camera.draw()                    // `<video source="camera" />`:  its live picture, where the drawing puts it
 * core.camera.show()                    // `show the camera`:  its live picture in a window over the program
 * ```
 *
 * - Which camera:  the one the program last said to use;  none said, the device's first.
 *   - A camera picked by a name the device doesn't have:  a notice saying so (`camera-missing`), and the first one.
 * - The browser asks the person the first time the program shows it (Q3 A):  if they say no, nothing shows.
 * - The camera is on only while something shows it:  each drawing of it, and its window.
 *   Once the last is gone (no longer drawn, the window closed, the program ended) it's off, and its light with it.
 * - Under node, or a browser with no camera:  nothing shows, and nothing throws.
 * - Imports Solid's `onCleanup()`, to hear a drawing of it go;  draws its window with `media.ts`'s `showInWindow()`.
 */
import { getOwner, onCleanup } from "solid-js"

import { core } from "./core"
import { showInWindow } from "./media"

/** Which way a camera faces:  `use the front camera`, the person's side;  `the back camera`, the other. */
export type CameraFacing = "front" | "back"

/** The browser's words for each way a camera faces. */
const FACING_MODES: Record<CameraFacing, string> = { front: "user", back: "environment" }

/** The device's camera:  see the module's docs.  ONE per running core, `core.camera`. */
export class CameraState {
  /** Which camera the program said to use:  a way it faces, or its name;  nothing said, the first. */
  private choice: { facing?: CameraFacing; name?: string } = {}
  /** The camera's picture while it's on. */
  private stream: Promise<MediaStream | undefined> | undefined
  /** Every `<video>` showing it now:  the camera's on while there's one. */
  private videos = new Set<HTMLVideoElement>()
  /** Its window, while it's open (`show()`). */
  private window: { close(): void } | undefined

  /**
   * Use the camera facing `facing` from now on:  `use the front camera`, `use the back camera`.
   * - What shows the camera now switches to it.
   */
  use(facing: CameraFacing): void {
    this.choice = { facing }
    this.restart()
  }

  /**
   * Use the camera called `name` from now on:  `use the camera "FaceTime HD"`.
   * - Found by its name as the device says it, any case, in part:  `"facetime"` finds `FaceTime HD Camera`.
   * - The device has none of that name:  a notice says so, and the first one shows.
   */
  useNamed(name: string): void {
    this.choice = { name: `${name ?? ""}` }
    this.restart()
  }

  /**
   * The camera's live picture, a `<video>`:  what `<video source="camera" />` draws.
   * - The camera turns on as it's drawn, and off once nothing shows it:  this drawing goes, and no window is open.
   * - Under node:  nothing.
   */
  draw(): HTMLVideoElement | undefined {
    const video = this.newVideo()
    if (!video) return undefined
    this.showOn(video)
    if (getOwner()) onCleanup(() => this.release(video))
    return video
  }

  /**
   * Show the camera's live picture in a window over the program:  `show the camera`.
   * - Closing the window turns the camera off, if nothing else shows it.
   * - Open already:  nothing more.
   */
  show(): void {
    if (this.window) return
    const video = this.newVideo()
    if (!video) return
    this.showOn(video)
    this.window = showInWindow(video, () => {
      this.window = undefined
      video.remove()
      this.release(video)
    })
  }

  ////////////////
  // ## The camera on and off
  ////////////////

  /** A new `<video>` for the camera's picture:  `undefined` with no page. */
  private newVideo(): HTMLVideoElement | undefined {
    if (typeof document === "undefined") return undefined
    const video = document.createElement("video")
    video.autoplay = true
    video.muted = true
    video.playsInline = true
    video.style.maxWidth = "100%"
    return video
  }

  /** SIDE EFFECT:  `video` shows the camera, turning it on if it's off;  the program ending turns it off. */
  private showOn(video: HTMLVideoElement): void {
    if (!this.videos.size) core.RUNTIME?.timers.add(this.turnOff)
    this.videos.add(video)
    void this.picture().then((stream) => {
      if (stream && this.videos.has(video)) video.srcObject = stream
    })
  }

  /** SIDE EFFECT:  `video` no longer shows the camera:  the last one turns it off. */
  private release(video: HTMLVideoElement): void {
    video.srcObject = null
    if (this.videos.delete(video) && !this.videos.size) this.turnOff()
  }

  /** SIDE EFFECT:  the camera goes off, and nothing shows it:  as the program ends, or the last one goes. */
  private turnOff = (): void => {
    core.RUNTIME?.timers.delete(this.turnOff)
    const stream = this.stream
    this.stream = undefined
    void stream?.then((picture) => picture?.getTracks().forEach((track) => track.stop()))
    for (const video of this.videos) video.srcObject = null
    this.videos.clear()
    this.window?.close()
  }

  /** SIDE EFFECT:  the camera chosen now shows on whatever showed the last one. */
  private restart(): void {
    if (!this.videos.size) return
    const old = this.stream
    this.stream = undefined
    void old?.then((picture) => picture?.getTracks().forEach((track) => track.stop()))
    for (const video of this.videos) this.showOn(video)
  }

  /** The camera's picture:  asked of the browser once while it's on, which asks the person the first time. */
  private picture(): Promise<MediaStream | undefined> {
    return (this.stream ??= this.openPicture())
  }

  /**
   * Ask the browser for the chosen camera's picture.
   * - A name it doesn't have:  the notice, then the first camera.
   * - NEVER fails:  a person who says no, or a browser with no camera, gives nothing, said on the console.
   */
  private async openPicture(): Promise<MediaStream | undefined> {
    const devices = globalThis.navigator?.mediaDevices
    if (!devices?.getUserMedia) {
      console.warn("the camera:  this browser can't show one")
      return undefined
    }
    const { facing, name } = this.choice
    try {
      if (!name) {
        const video = facing ? { facingMode: { ideal: FACING_MODES[facing] } } : true
        return await devices.getUserMedia({ video })
      }
      // a camera's name is only said once the person has let the page use one
      const first = await devices.getUserMedia({ video: true })
      const found = await deviceNamed(devices, "videoinput", name)
      if (!found) {
        void core.notify(core.message("camera-missing", { name }))
        return first
      }
      if (first.getVideoTracks()[0]?.getSettings().deviceId === found.deviceId) return first
      first.getTracks().forEach((track) => track.stop())
      return await devices.getUserMedia({ video: { deviceId: { exact: found.deviceId } } })
    } catch (error) {
      console.warn("the camera:", error)
      return undefined
    }
  }
}

/**
 * The device's camera or microphone (`kind`) called `name`, any case, in part:  `undefined` if it has none.
 * - The microphone's too (`microphone.ts`).
 */
export async function deviceNamed(
  devices: MediaDevices,
  kind: MediaDeviceKind,
  name: string
): Promise<MediaDeviceInfo | undefined> {
  const wanted = name.trim().toLowerCase()
  const all = (await devices.enumerateDevices()).filter((device) => device.kind === kind)
  return (
    all.find((device) => device.label.toLowerCase() === wanted) ??
    all.find((device) => device.label.toLowerCase().includes(wanted))
  )
}
