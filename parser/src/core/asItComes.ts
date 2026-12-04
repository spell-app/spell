/**
 * A model's reply drawn AS IT COMES (epic `solid-2-final` P35, Q39, Q43):  what
 * `its "answer" is the model's reply to the question, as it comes` compiles to.
 *
 * ```ts
 * get answer() { return core.answerAsItComes(this, "the model's reply ...", "the_model", "say", () => this.question) }
 * ```
 *
 * - Its value is the text that's come so far:  empty until the first words, longer with each piece.
 *   - Every reader sees each new piece:  a check on it sees what's come so far, a drawing grows with it.
 *   - It's the places' `AnswerAsItComes` underneath (epic `data` P66), read through its trackers as any value is:
 *     no `<loading>` slot, as there's text to show (empty) from the start.
 * - Or WHOLE (`the model's reply`, no `as it comes`):  empty until the last word is in, then all of it at once.
 * - Where its question comes from (Q43's Q2):
 *   - `question()`:  `to the question`, or the thing's own field `question`;  asked again as it changes
 *   - none:  it's asked only by a step, `ask the model the question` (`core.askModel()`), and is the reply to what
 *     was asked last
 * - Where it is, for `if the answer is ...` (Q43's Q4):  `still waiting` (asked, nothing come yet), `still arriving`
 *   (asked, its last word not in), `complete` (its last word in):  `repliesReadWhile()`, which `core`'s
 *   `isStillWaiting()`, `isStillArriving()` and `isComplete()` ask.
 * - A new question asks afresh:  the old answer is let go (`leave()`), its request aborted.
 *   - An empty question (nothing, or blank text) asks nothing:  the answer is empty.
 *   - The same question again asks nothing:  the reply there is its reply.
 * - Saving waits for the whole answer:  a saved thing's field set to the text of an answer still arriving
 *   holds its change until the last word (`arrivingAnswerHolding()`, `PendingChanges.setField()`'s `arriving`).
 * - What's sent:  the question as a model's one message, `{ messages: [{ role: "user", content }] }`;
 *   the place adds what its kind needs (the model, the longest reply:  `RestPlace`'s `modelQuestion()`).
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

/** The answers `repliesReadWhile()` is noting the reads of, while it runs one. */
let noting: Set<HeardAnswer> | undefined

/** Each thing's questions asked by a step before any reply of that place was read, by the place's name. */
const ASKED_FIRST = new WeakMap<object, Map<string, unknown>>()

/****************
 * ### `HeardAnswer`
 * One thing's answer to one question, asked again as the question changes -- see the module's docs.
 ****************/
export class HeardAnswer {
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
    readonly placeName: string,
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
   * SIDE EFFECT:  `question` is asked, if it's new, a moment later (never in the read itself, which may be a drawing's).
   */
  hear(question: unknown): void {
    if (isSameQuestion(question, this.asked)) return
    this.asked = question
    untrackReads(() => this.ask(question))
  }

  /** The text so far.  Reactive. */
  get textSoFar(): string {
    return this.answer?.contents ?? ""
  }

  /** The whole text once its last word is in, else empty.  Reactive. */
  get wholeText(): string {
    return this.isComplete ? this.textSoFar : ""
  }

  /** Is more still to come:  asked, and its last word not in?  Reactive. */
  get isStillArriving(): boolean {
    return this.isAsking || this.isAboutToAsk || !!this.answer?.isStillArriving
  }

  /** Asked, and nothing come yet?  Reactive. */
  get isStillWaiting(): boolean {
    return this.isAsking || this.isAboutToAsk || this.answer?.status === "still waiting"
  }

  /** Is its last word in?  Reactive. */
  get isComplete(): boolean {
    // its answer read first, always:  so a reader follows it, though a question's about to be asked
    const status = this.answer?.status
    return !this.isAboutToAsk && status === "complete"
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

/** `thing`'s answer from `placeName`, asked by the words `words`:  made the first time, asking what a step asked first. */
function heardAnswerOf(thing: object, words: string, placeName: string, operation: string): HeardAnswer {
  let heard = HEARD.get(thing)
  if (!heard) HEARD.set(thing, (heard = new Map()))
  let answer = heard.get(words)
  if (answer) return answer
  heard.set(words, (answer = new HeardAnswer(placeName, operation)))
  const asked = ASKED_FIRST.get(thing)
  if (asked?.has(placeName)) answer.hear(asked.get(placeName))
  return answer
}

/** `core`'s methods for a model's reply drawn as it comes -- see the module's docs. */
export const asItComesMethods = defineCoreModule({
  /**
   * The text so far of the place `placeName`'s reply to `question()`, as it comes:  what
   * `its "answer" is the model's reply to the question, as it comes` compiles to (epic `solid-2-final` P35, Q39, Q43).
   * - `thing` and `words`:  ONE answer per thing and the words that ask it, asked again as its question changes.
   * - `operation`:  the place's operation whose answer comes as it's made.
   * - `question`:  none, for a reply only a step asks (`core.askModel()`).
   * - `whole`:  empty until the last word is in, then all of it (`the model's reply`, no `as it comes`).
   * - Empty until the first words;  `if the answer is still arriving` until the last.
   * - NEVER throws:  a failure is said on the program's console, and what came stays.
   */
  answerAsItComes(
    thing: object,
    words: string,
    placeName: string,
    operation: string,
    question?: () => unknown,
    whole?: boolean
  ): string {
    const answer = heardAnswerOf(thing, words, placeName, operation)
    if (question) answer.hear(question())
    noting?.add(answer)
    return whole ? answer.wholeText : answer.textSoFar
  },

  /**
   * Ask the place `placeName` `question` for `thing`:  what `ask the model the question` compiles to
   * (epic `solid-2-final` P35, Q43's Q2 C).
   * - Every reply of `thing` from that place shows the reply to it;  one read later asks it too.
   * - The same question as its last asks nothing;  an empty one empties the reply.
   * - NEVER throws:  a failure is said on the program's console.
   */
  askModel(thing: object, placeName: string, question: unknown): void {
    let asked = ASKED_FIRST.get(thing)
    if (!asked) ASKED_FIRST.set(thing, (asked = new Map()))
    asked.set(placeName, question)
    for (const answer of HEARD.get(thing)?.values() ?? []) if (answer.placeName === placeName) answer.hear(question)
  }
})
Object.assign(core, asItComesMethods)

/**
 * The replies `read` reads (`core.answerAsItComes()`):  what `core.isStillWaiting()`, `isStillArriving()` and
 * `isComplete()` ask beside Solid's `isPending()`.
 * - `read` runs here, its reads followed as the caller's are.
 * - NEVER throws:  a read that throws read what it read so far.
 */
export function repliesReadWhile(read: () => unknown): HeardAnswer[] {
  const before = noting
  const heard = (noting = new Set())
  try {
    read()
  } catch (ignored) {
    // a read that isn't ready, or failed:  nothing it read so far is lost
  } finally {
    noting = before
  }
  return [...heard]
}

/** Does `read` read a reply that's still arriving?  See `repliesReadWhile()`. */
export function stillArrivingWhile(read: () => unknown): boolean {
  return repliesReadWhile(read).some((answer) => answer.isStillArriving)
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
