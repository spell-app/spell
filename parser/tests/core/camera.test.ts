/**
 * The camera and the microphone (epic `solid-2-final` P35, Q42):  `core.camera`, `core.microphone`, each from a made-up
 * browser's `mediaDevices`, on a fake page (linkedom).
 */
import { parseHTML } from "linkedom"
import { createRoot } from "solid-js"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test"

import { core } from "spell/parser/core"
import { CameraState } from "spell/parser/core/camera"
import { MicrophoneState } from "spell/parser/core/microphone"

/** A made-up camera or microphone's picture:  its tracks, each stopped by the test's count. */
function madeUpStream(deviceId: string) {
  const track = { stop: vi.fn(), getSettings: () => ({ deviceId }) }
  return { track, getTracks: () => [track], getVideoTracks: () => [track], getAudioTracks: () => [track] }
}

/** A made-up browser's `mediaDevices`:  two cameras and a microphone, each given out as asked. */
function madeUpDevices() {
  const given: Array<{ asked: MediaStreamConstraints; stream: ReturnType<typeof madeUpStream> }> = []
  const devices = {
    getUserMedia: vi.fn(async (asked: MediaStreamConstraints) => {
      const wanted = (asked.video ?? asked.audio) as { deviceId?: { exact: string } } | true
      const id = wanted !== true && wanted?.deviceId ? wanted.deviceId.exact : asked.video ? "cam-1" : "mic-1"
      const stream = madeUpStream(id)
      given.push({ asked, stream })
      return stream
    }),
    enumerateDevices: async () => [
      { kind: "videoinput", deviceId: "cam-1", label: "FaceTime HD Camera" },
      { kind: "videoinput", deviceId: "cam-2", label: "Desk Camera" },
      { kind: "audioinput", deviceId: "mic-1", label: "MacBook Microphone" }
    ]
  }
  return { devices, given }
}

/** Node's own `Event`, for node's `EventTarget`:  the page's is linkedom's. */
const NodeEvent = Event

/** Let the camera's promises settle. */
const settle = async () => {
  for (let at = 0; at < 6; at++) await Promise.resolve()
}

describe("core.camera and core.microphone", () => {
  let page: ReturnType<typeof parseHTML>
  let browser: ReturnType<typeof madeUpDevices>

  beforeAll(() => {
    page = parseHTML("<!doctype html><html><head></head><body></body></html>")
    for (const name of ["window", "document", "Node", "Element", "HTMLElement", "Event", "CustomEvent"]) {
      vi.stubGlobal(name, page[name as keyof typeof page])
    }
  })
  afterAll(() => {
    vi.unstubAllGlobals()
  })
  beforeEach(() => {
    core.resetRuntime()
    browser = madeUpDevices()
    vi.stubGlobal("navigator", { mediaDevices: browser.devices })
    core.appRoot = page.document.body as unknown as HTMLElement
  })
  afterEach(() => {
    vi.stubGlobal("navigator", undefined)
    core.clearRuntime()
  })

  test("a drawing of it turns the camera on, the first one unless the program said;  gone, it's off", async () => {
    const camera = new CameraState()
    let video: HTMLVideoElement | undefined
    const dispose = createRoot((dispose) => ((video = camera.draw()), dispose))
    await settle()
    expect(video?.localName).toBe("video")
    expect(browser.given[0]!.asked).toEqual({ video: true })
    expect(browser.given[0]!.stream.track.stop).not.toHaveBeenCalled()
    dispose()
    await settle()
    expect(browser.given[0]!.stream.track.stop).toHaveBeenCalled()
  })

  test("`use the back camera` switches what shows it now;  the program ending turns it off", async () => {
    const camera = new CameraState()
    createRoot(() => camera.draw())
    await settle()
    camera.use("back")
    await settle()
    expect(browser.given[0]!.stream.track.stop).toHaveBeenCalled()
    expect(browser.given[1]!.asked).toEqual({ video: { facingMode: { ideal: "environment" } } })
    core.clearRuntime()
    await settle()
    expect(browser.given[1]!.stream.track.stop).toHaveBeenCalled()
  })

  test('`use the camera "desk"` finds it by its name;  a name it hasn\'t is a notice, and the first', async () => {
    const notify = vi.spyOn(core, "notify").mockResolvedValue(undefined)
    const camera = new CameraState()
    camera.useNamed("desk")
    createRoot(() => camera.draw())
    await settle()
    expect(browser.given.at(-1)!.asked).toEqual({ video: { deviceId: { exact: "cam-2" } } })
    expect(notify).not.toHaveBeenCalled()
    camera.useNamed("Webcam 9")
    await settle()
    expect(notify).toHaveBeenCalledWith('There\'s no camera called "Webcam 9" here.\nShowing the first camera instead.')
    notify.mockRestore()
  })

  test("`show the camera` opens it in a window over the program;  closing it turns the camera off", async () => {
    const camera = new CameraState()
    camera.show()
    await settle()
    const modal = page.document.querySelector("ui-modal")!
    expect(modal.querySelector("video")).toBeTruthy()
    modal.dispatchEvent(new page.Event("ui-closed"))
    await settle()
    expect(page.document.querySelector("ui-modal")).toBeNull()
    expect(browser.given[0]!.stream.track.stop).toHaveBeenCalled()
  })

  test("`record from the microphone for 5 seconds` gives a sound;  `stop recording` ends it sooner", async () => {
    class MadeUpRecorder extends EventTarget {
      state = "inactive"
      mimeType = "audio/webm"
      start() {
        this.state = "recording"
      }
      stop() {
        this.state = "inactive"
        this.dispatchEvent(Object.assign(new NodeEvent("dataavailable"), { data: new Blob(["hi"]) }))
        this.dispatchEvent(new NodeEvent("stop"))
      }
    }
    vi.stubGlobal("MediaRecorder", MadeUpRecorder)
    const createObjectURL = vi.fn(() => "blob:clip")
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL }))
    const microphone = new MicrophoneState()
    const recording = microphone.record(5)
    await settle()
    microphone.stopRecording()
    const sound = await recording
    expect(sound.kind).toBe("sound")
    expect(sound.source).toBe("blob:clip")
    expect(browser.given[0]!.stream.track.stop).toHaveBeenCalled()
  })

  test("the microphone level is 0 with no browser to hear it, and never throws", () => {
    vi.stubGlobal("navigator", undefined)
    const microphone = new MicrophoneState()
    expect(microphone.level).toBe(0)
  })
})
