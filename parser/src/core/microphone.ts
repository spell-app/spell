/**
 * The device's microphone, for a program (epic `solid-2-final` P35, Q42):  `core.microphone`, what
 * `the microphone level`, `set the microphone to "AirPods"` and `stop recording` compile to;
 * `record from the microphone for 5 seconds` is `core.recordFromMicrophone(5)` (`browser.ts`), as it waits.
 *
 * ```ts
 * core.microphone.level                 // `the microphone level`:  how loud it is now, 0 to 100, live
 * core.microphone.useNamed("AirPods")   // `set the microphone to "AirPods"`
 * core.microphone.record(5)             // `record from the microphone for 5 seconds`:  gives the sound it heard
 * core.microphone.stopRecording()       // `stop recording`:  a recording ends now, with what it has
 * ```
 *
 * - Which microphone:  the one the program last named;  none named, the device's first.
 *   A name the device doesn't have:  a notice saying so (`microphone-missing`), and the first one.
 * - The browser asks the person the first time the program reads its level, or records (Q3 A):
 *   until they answer, and if they say no, its level is 0 and a recording is silent.
 * - Its level is reactive:  a drawing that shows it redraws as it changes, a whole step at a time.
 *   Once read, it's heard until the program ends.
 * - Under node, or a browser with no microphone:  0, no sound, and nothing throws.
 */
import { getState, setState } from "spell/util"

import { core } from "./core"
import { deviceNamed } from "./camera"
import type { SpellMedia } from "./media"

/** How often the level is read while it's heard, in msec:  ten times a second. */
const LEVEL_EVERY = 100

/** The device's microphone:  see the module's docs.  ONE per running core, `core.microphone`. */
export class MicrophoneState {
  /** The microphone the program named:  nothing named, the first. */
  private name: string | undefined
  /** What stops hearing its level, once it's been read. */
  private stopHearing: (() => void) | undefined
  /** The recording going on now, if one is:  `stopRecording()` ends it. */
  private recorder: MediaRecorder | undefined

  /**
   * How loud the microphone is now, 0 to 100:  `the microphone level`.
   * - The first read asks the browser, which asks the person:  0 until they answer, or if they say no.
   */
  get level(): number {
    if (!this.stopHearing) this.hearLevel()
    return getState(this, "level", () => 0)
  }

  /**
   * Use the microphone called `name` from now on:  `set the microphone to "AirPods"`.
   * - Found by its name as the device says it, any case, in part.
   * - Its level, if it's heard, is heard from that one now.
   */
  useNamed(name: string): void {
    this.name = `${name ?? ""}`
    if (!this.stopHearing) return
    this.stopHearing()
    this.hearLevel()
  }

  /**
   * Record from the microphone for `seconds`, and give back what it heard, a sound to play or keep:
   * `record from the microphone for 5 seconds`.
   * - `stopRecording()` ends it sooner, with what it has.
   * - NEVER fails:  a person who says no, or a browser that can't, gives a silent sound, said on the console.
   */
  async record(seconds: number): Promise<SpellMedia> {
    const stream = await this.openSound()
    const Recorder = (globalThis as { MediaRecorder?: typeof MediaRecorder }).MediaRecorder
    if (!stream || !Recorder) return core.media("sound", "")
    this.recorder?.stop()
    const recorder = new Recorder(stream)
    this.recorder = recorder
    const pieces: Blob[] = []
    recorder.addEventListener("dataavailable", (event) => pieces.push(event.data))
    const done = new Promise<void>((resolve) => recorder.addEventListener("stop", () => resolve()))
    recorder.start()
    const timer = setTimeout(() => recorder.state !== "inactive" && recorder.stop(), Math.max(0, seconds) * 1000)
    await done
    clearTimeout(timer)
    stream.getTracks().forEach((track) => track.stop())
    if (this.recorder === recorder) this.recorder = undefined
    const sound = new Blob(pieces, { type: recorder.mimeType || "audio/webm" })
    return core.media("sound", URL.createObjectURL(sound))
  }

  /** End the recording going on now, with what it has:  `stop recording`.  None going on:  nothing. */
  stopRecording(): void {
    if (this.recorder && this.recorder.state !== "inactive") this.recorder.stop()
  }

  ////////////////
  // ## What the browser is asked
  ////////////////

  /** SIDE EFFECT:  hear the microphone's level, until the program ends or another microphone is named. */
  private hearLevel(): void {
    const runtime = core.RUNTIME
    let isStopped = false
    let release = () => {}
    const stop = () => {
      isStopped = true
      runtime?.timers.delete(stop)
      if (this.stopHearing === stop) this.stopHearing = undefined
      release()
    }
    this.stopHearing = stop
    runtime?.timers.add(stop)
    const Context = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext
    if (!Context) return
    void this.openSound().then((stream) => {
      if (!stream || isStopped) return stream?.getTracks().forEach((track) => track.stop())
      const context = new Context()
      const analyser = context.createAnalyser()
      analyser.fftSize = 512
      context.createMediaStreamSource(stream).connect(analyser)
      const samples = new Uint8Array(analyser.fftSize)
      const timer = setInterval(() => {
        analyser.getByteTimeDomainData(samples)
        setState(this, "level", levelOf(samples))
      }, LEVEL_EVERY)
      release = () => {
        clearInterval(timer)
        stream.getTracks().forEach((track) => track.stop())
        void context.close().catch(() => {})
        setState(this, "level", 0)
      }
    })
  }

  /**
   * Ask the browser for the chosen microphone's sound.
   * - A name it doesn't have:  the notice, then the first microphone.
   * - NEVER fails:  a person who says no, or a browser with no microphone, gives nothing, said on the console.
   */
  private async openSound(): Promise<MediaStream | undefined> {
    const devices = globalThis.navigator?.mediaDevices
    if (!devices?.getUserMedia) {
      console.warn("the microphone:  this browser can't hear one")
      return undefined
    }
    const name = this.name
    try {
      const first = await devices.getUserMedia({ audio: true })
      if (!name) return first
      // a microphone's name is only said once the person has let the page use one
      const found = await deviceNamed(devices, "audioinput", name)
      if (!found) {
        void core.notify(core.message("microphone-missing", { name }))
        return first
      }
      if (first.getAudioTracks()[0]?.getSettings().deviceId === found.deviceId) return first
      first.getTracks().forEach((track) => track.stop())
      return await devices.getUserMedia({ audio: { deviceId: { exact: found.deviceId } } })
    } catch (error) {
      console.warn("the microphone:", error)
      return undefined
    }
  }
}

/** How loud `samples` are, 0 to 100:  their loudest swing from the middle, a whole step. */
function levelOf(samples: Uint8Array): number {
  let loudest = 0
  for (const sample of samples) loudest = Math.max(loudest, Math.abs(sample - 128))
  return Math.min(100, Math.round((loudest / 128) * 100))
}
