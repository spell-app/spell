import { untrackReads } from "spell/util/reactive"
import { Loadable } from "spell/util/spell/Loadable"

import type { Places } from "./Places"
import type { ArrivingValue, Place } from "./places.types"
import type { ResultStatus } from "./PlaceResult"

/****************
 * ### `AnswerAsItComes`
 * One question asked of a place, and its answer as it comes:  a text that grows piece by piece (epic `data` P66).
 * - E.g. a model asked "What's the capital of France?":
 *   `contents` is `"The capital of"`, then `"The capital of France is Paris."`, as the words arrive.
 * - A `Loadable`, as `PlaceResult` is:  `load()` asks, `contents` is what's arrived so far, `loadError` why it stopped.
 *   - Every reader sees each new piece:  a check on `contents` sees what's come so far.
 * - `status`, in the words `PlaceResult` uses:
 *   - `"still waiting"`:  nothing's come yet
 *   - `"still arriving"`:  some has, and more is coming
 *   - `"complete"`:  the last piece is in
 *   - `"couldn't update"`:  it broke off;  what came is kept, `loadError` says why
 * - Asked ONCE (`Place.askAsItComes()`):  a break never asks again, as a model can't carry on from where it stood.
 * - `leave()`, when nothing shows it any more:  the request is aborted.
 * - Saving what holds it waits for the whole answer:  it's an `ArrivingValue`, for `PendingChanges.setField()`.
 * - NEVER saves:  a change holding it goes through `Places.pendingFor()`.
 * - Knows nothing of Things or Spell's words:  the program draws it (Solid's `from()`) and names it.
 ****************/
export class AnswerAsItComes extends Loadable<string> implements ArrivingValue {
  /** The name of the place it asks. */
  readonly placeName: string
  /** The operation it asks:  one whose answer comes as it's made (`RestOperation.answersAsItComes`). */
  readonly operation: string
  /** What it asks:  the operation's body, e.g. a model's question and settings. */
  readonly input: unknown
  /** The list of places:  STATIC for its life. */
  private readonly places: Places
  /** Settles once nothing more will come:  `"complete"`, or `"broke off"` with what came kept.  NEVER rejects. */
  readonly arrived: Promise<"complete" | "broke off">
  /** Settles `arrived`. */
  private arrivedNow!: (how: "complete" | "broke off") => void

  constructor({ placeName, operation, input }: AnswerAsItComesProps, { places }: { places: Places }) {
    super()
    this.placeName = placeName
    this.operation = operation
    this.input = input
    this.places = places
    this.arrived = new Promise((settle) => (this.arrivedNow = settle))
  }

  /** The place behind its name right now. */
  get place(): Place {
    return this.places.placeForOrDie(this.placeName)
  }

  ////////////////
  // ## What it knows
  ////////////////

  /** What it knows about its text -- see the class.  Not asked yet, or failed with nothing come:  `undefined`. */
  get status(): ResultStatus | undefined {
    const soFar = this.contents
    if (this.isLoading) return soFar ? "still arriving" : "still waiting"
    if (this.loadError) return soFar ? "couldn't update" : undefined
    return this.isLoaded ? "complete" : undefined
  }

  /** Is more still to come? */
  get isStillArriving(): boolean {
    return this.isLoading
  }

  /** What came before a break is worth more than nothing:  it stays, beside its `loadError`. */
  protected get keepsContentsOnFailedLoad(): boolean {
    return true
  }

  ////////////////
  // ## Asking
  ////////////////

  /** As `Loadable.load()`, following nothing:  asked inside a memo, its own pieces mustn't re-run it. */
  load() {
    return untrackReads(() => super.load())
  }

  /**
   * Nothing shows it any more:  the request is aborted, and what came stays.
   * - Safe to call twice.
   */
  leave(): this {
    const wasArriving = this.isLoading
    this.stopInflightLoadOrSave()
    if (wasArriving) this.arrivedNow("broke off")
    return this
  }

  /**
   * Ask, and grow `contents` with each piece as it arrives;  the whole text once the last is in.
   * - SIDE EFFECT:  `contents` changes as it reads, without ending the read (a plain set of `contents` would).
   * - throws `TypeError` for a place that can't answer as it comes;  what the place throws as it reads
   */
  async getLoader(_params: unknown, signal: AbortSignal): Promise<string> {
    const { place, placeName } = this
    let soFar = ""
    try {
      if (!place.askAsItComes) {
        throw new TypeError(`AnswerAsItComes:  "${placeName}" can't answer as it comes;  it has no askAsItComes()`)
      }
      for await (const piece of place.askAsItComes(this.operation, this.input, { signal })) {
        if (signal.aborted) break
        soFar += piece
        this.setProp("contents", soFar)
      }
      if (!signal.aborted) this.arrivedNow("complete")
      return soFar
    } catch (error) {
      this.arrivedNow("broke off")
      throw error
    }
  }

  /** NEVER saves.  - throws `TypeError`, always */
  getSaver(): Promise<never> {
    throw new TypeError(
      `AnswerAsItComes.save():  an answer can't be saved by itself;  hand it to Places.pendingFor()'s setField()`
    )
  }
}

/** Constructor props of an `AnswerAsItComes`. */
export type AnswerAsItComesProps = {
  /** The name of the place to ask. */
  placeName: string
  /** The operation to ask:  one whose answer comes as it's made. */
  operation: string
  /** What to ask it:  the operation's body. */
  input: unknown
}
