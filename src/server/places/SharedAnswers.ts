/****************
 * ### `SharedAnswers`
 * One answer shared by everyone who asks the same question within a window:  so 100 pages checking one list every
 * 30 seconds are ONE request to its service every 30 seconds (epic `data` P60, Q2 A).
 *
 * ```ts
 * const answers = new SharedAnswers<ListAnswer>({ seconds: 30 })
 * answers.answer(`${collection}\n${query}`, collection, () => readNow())
 * ```
 *
 * - The same question while one's under way waits for it;  asked again within `seconds` of its answer, it gets that.
 * - A failure is nobody's answer but its own askers':  the next ask asks again.
 *   So is an answer `isKept` says no to (a web server's 500).
 * - `forget(group)`:  a write to what a group reads, so the next ask holds it.
 * - The question names WHO's asking when the answer depends on it:  each sign-in its own (up31 of epic `data`'s P60).
 * - Who:  `AirtablePlace`'s reads, `AuthenticatedPlaces`' `GET`s.
 * - Plain:  no timer of its own;  an old answer goes as the next ask finds it.
 ****************/
export class SharedAnswers<T> {
  /** How long an answer is shared, in seconds. */
  readonly seconds: number
  /** Whether an answer that came is shared. */
  private readonly isKept: (answer: T) => boolean
  /** What's been asked lately, by question. */
  private readonly asked = new Map<string, SharedAnswer<T>>()

  constructor({ seconds, isKept = () => true }: SharedAnswersProps<T>) {
    this.seconds = seconds
    this.isKept = isKept
  }

  /**
   * The answer to `question`:  one under way, or one new enough;  else `ask()`'s, shared from now.
   * - `group`:  what it reads, for `forget()`.
   * - throws what `ask()` throws
   */
  answer(question: string, group: string, ask: () => Promise<T>): Promise<T> {
    const now = Date.now()
    const held = this.asked.get(question)
    if (held && !this.isOld(held, now)) return held.answer
    for (const [other, each] of this.asked) if (this.isOld(each, now)) this.asked.delete(other)
    const shared: SharedAnswer<T> = { group, answer: ask() }
    this.asked.set(question, shared)
    const drop = () => {
      if (this.asked.get(question) === shared) this.asked.delete(question)
    }
    shared.answer.then((answer) => (this.isKept(answer) ? (shared.answeredAt = Date.now()) : drop()), drop)
    return shared.answer
  }

  /** The next ask of each question of `group` asks afresh:  something it reads was just written. */
  forget(group: string): void {
    for (const [question, { group: its }] of this.asked) if (its === group) this.asked.delete(question)
  }

  /** Is `shared`'s answer past its window?  One still under way never is. */
  private isOld({ answeredAt }: SharedAnswer<T>, now: number): boolean {
    return answeredAt !== undefined && now - answeredAt >= this.seconds * 1000
  }
}

/** Constructor props of `SharedAnswers`. */
export type SharedAnswersProps<T> = {
  /** How long an answer is shared, in seconds. */
  seconds: number
  /** Whether an answer is shared once it's come;  default every one. */
  isKept?: (answer: T) => boolean
}

/** One question's answer, shared. */
type SharedAnswer<T> = {
  /** What it reads:  `forget()`'s name for it. */
  group: string
  /** Its answer. */
  answer: Promise<T>
  /** When it came:  left out, it's under way. */
  answeredAt?: number
}
