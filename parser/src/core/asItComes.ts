/**
 * A place's answer drawn AS IT COMES (epic `solid-2-final` P35, Q39):  what
 * `its "answer" is what the model says about the question, as it comes` compiles to.
 *
 * ```ts
 * get answer() { return core.answerAsItComes(this, "what the model says ...", "the_model", "say", () => this.question) }
 * ```
 *
 * - Its value is the text that's come so far:  empty until the first words, longer with each piece.
 *   - Every reader sees each new piece:  a check on it sees what's come so far, a drawing grows with it.
 *   - It's the places' `AnswerAsItComes` underneath (epic `data` P66), read through its trackers as any value is:
 *     no `<loading>` slot, as there's text to show (empty) from the start.
 * - `if the answer is still arriving` is true from the moment it's asked until its last word:
 *   `core.isStillArriving()` asks `stillArrivingWhile()` here.
 * - A new question asks afresh:  the old answer is let go (`leave()`), its request aborted.
 *   - An empty question (nothing, or blank text) asks nothing:  the answer is empty.
 * - Saving waits for the whole answer:  a saved thing's field set to the text of an answer still arriving
 *   holds its change until the last word (`arrivingAnswerHolding()`, `PendingChanges.setField()`'s `arriving`).
 * - What's sent:  the question as a model's one message, `{ messages: [{ role: "user", content }] }`,
 *   the part Anthropic's and OpenAI's questions share.
 * - A failure (no such place, the connection dropped) is said on the program's console;  what came stays.
 * - Imports only the core, and the places' types:  `spell/places` loads with the program's first place.
 * - NOT in Python's core:  a Python page has no answer that grows (`not_ported_yet.json5`).
 */
import { getState, setState } from "spell/util"
import { untrackReads } from "spell/util/reactive"
import type { AnswerAsItComes } from "spell/places/AnswerAsItComes"
import { core } from "./core"
import { defineCoreModule } from "./core.types"

/** Each thing's answers, by the words that ask them. */
const HEARD = new WeakMap<object, Map<string, HeardAnswer>>()

/** The answers still arriving:  what a field set to one's text waits for. */
const ARRIVING = new Set<AnswerAsItComes>()

/** The answers `stillArrivingWhile()` is noting the reads of, while it runs one. */
let noting: Set<HeardAnswer> | undefined

/****************
 * ### `HeardAnswer`
 * One thing's answer to one question, asked again as the question changes -- see the module's docs.
 ****************/
class HeardAnswer {
  /** The question asked last:  `NOT_ASKED` before the first. */
  private asked: unknown = NOT_ASKED
  /** Counts each ask, so an answer to an older one, landing late, is dropped. */
  private asks = 0
  /**
   * A question read, not asked yet:  still arriving from the read that asks it.
   * - Plain, not reactive:  the ask a moment later tells its readers, through `isAsking`.
   */
  private isAboutToAsk = false

  constructor(
    /** The place's name, as its line says it. */
    private readonly placeName: string,
    /** Its operation that answers as it comes. */
    private readonly operation: string
  ) {}

  /** The answer to the question asked last, once the places have loaded.  Reactive. */
  private get answer(): AnswerAsItComes | undefined {
    return getState(this, "answer")
  }

  /** Is an ask on its way to the place, before its answer exists?  Reactive. */
  private get isAsking(): boolean {
    return getState(this, "isAsking", () => false)
  }

  /**
   * The text so far of the answer to `question`, asked if it's new.
   * - SIDE EFFECT:  a new question asks the place a moment later (never in the read itself, which may be a drawing's).
   */
  textFor(question: unknown): string {
    if (!isSameQuestion(question, this.asked)) {
      this.asked = question
      untrackReads(() => this.ask(question))
    }
    noting?.add(this)
    return this.answer?.contents ?? ""
  }

  /** Is more still to come:  asked, and its last word not in?  Reactive. */
  get isStillArriving(): boolean {
    return this.isAsking || this.isAboutToAsk || !!this.answer?.isStillArriving
  }

  /** Ask the place `question`, letting the last answer go.  NEVER throws:  a failure is said on the console. */
  private ask(question: unknown): void {
    const ask = ++this.asks
    const text = questionText(question)
    this.isAboutToAsk = !!text
    void Promise.resolve().then(async () => {
      if (ask !== this.asks) return
      this.isAboutToAsk = false
      this.answer?.leave()
      setState(this, "answer", undefined)
      if (!text) return setState(this, "isAsking", false)
      setState(this, "isAsking", true)
      try {
        const { places, placeName } = await core._placeToAsk(this.placeName)
        if (ask !== this.asks) return
        const answer = places.askAsItComes({
          placeName,
          operation: this.operation,
          input: { messages: [{ role: "user", content: text }] }
        })
        ARRIVING.add(answer)
        void answer.arrived.then(() => ARRIVING.delete(answer))
        setState(this, "answer", answer)
        setState(this, "isAsking", false)
        await answer.load()
      } catch (error) {
        if (ask === this.asks) setState(this, "isAsking", false)
        core.console.warn(`${this.placeName}:  couldn't hear its answer`, error)
      }
    })
  }
}

/** What `HeardAnswer.asked` holds before its first question. */
const NOT_ASKED = Symbol("not asked")

/** Are two questions the same:  the same text, or the same thing? */
function isSameQuestion(one: unknown, other: unknown): boolean {
  if (one === other) return true
  return typeof one !== "object" && typeof other !== "object" && questionText(one) === questionText(other)
}

/** A question as the text a model is sent:  empty for nothing, or blank text. */
function questionText(question: unknown): string {
  if (question === undefined || question === null || question === NOT_ASKED) return ""
  return `${question as string}`.trim()
}

/** `core`'s methods for a place's answer drawn as it comes -- see the module's docs. */
export const asItComesMethods = defineCoreModule({
  /**
   * The text so far of what the place `placeName` says about `question()`, as it comes:  what
   * `its "answer" is what the model says about the question, as it comes` compiles to (epic `solid-2-final` P35, Q39).
   * - `thing` and `words`:  ONE answer per thing and the words that ask it, asked again as its question changes.
   * - `operation`:  the place's operation whose answer comes as it's made.
   * - Empty until the first words;  `if the answer is still arriving` until the last.
   * - NEVER throws:  a failure is said on the program's console, and what came stays.
   */
  answerAsItComes(thing: object, words: string, placeName: string, operation: string, question: () => unknown): string {
    let heard = HEARD.get(thing)
    if (!heard) HEARD.set(thing, (heard = new Map()))
    let answer = heard.get(words)
    if (!answer) heard.set(words, (answer = new HeardAnswer(placeName, operation)))
    return answer.textFor(question())
  }
})
Object.assign(core, asItComesMethods)

/**
 * Does `read` read an answer that's still arriving (`core.answerAsItComes()`)?  What `core.isStillArriving()` asks
 * beside Solid's `isPending()`.
 * - `read` runs here, its reads followed as the caller's are.
 * - NEVER throws:  a read that throws read nothing still arriving.
 */
export function stillArrivingWhile(read: () => unknown): boolean {
  const before = noting
  const heard = (noting = new Set())
  try {
    read()
  } catch (ignored) {
    // a read that isn't ready, or failed:  nothing it read so far is lost
  } finally {
    noting = before
  }
  for (const answer of heard) if (answer.isStillArriving) return true
  return false
}

/**
 * The answer still arriving whose text so far is `value`:  what a saved field set to it waits for, before it's saved.
 * - `undefined` for anything else.
 */
export function arrivingAnswerHolding(value: unknown): AnswerAsItComes | undefined {
  if (typeof value !== "string" || !value) return undefined
  for (const answer of ARRIVING) if (answer.isStillArriving && answer.contents === value) return answer
  return undefined
}
