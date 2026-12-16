/**
 * A value that takes a while:  what a compiled getter that waits stands on, and how a drawing and an action read it.
 * - `its "total" is:` with a pause or a slow call in it compiles to `core.waitedValue()`:
 *   - A drawing reads it as any getter:  "not yet" passes up through plain getters to the nearest `<Loading>`,
 *     and Solid runs the read again when the answer lands.
 *   - It's Solid's `createDeferred()`, never an async `createMemo()`:
 *     a memo holds the drawing back until its answer lands, which freezes a deal that changes what it read
 *     (epic `language` P8:  the counter froze at 28, then jumped to 56).
 *     `lazy`, so a value nobody reads runs no slow work again.
 * - Its work is steps, `core.waitedSteps()`:  after each wait it goes on under its value's computation, so what it
 *   reads from a place after a wait is held by the value, as what it reads before one is.
 * - `core.whileWaiting()`:  the "…" around one read in a drawing.  A whole thing held has one too (`drawInBoundary()`).
 * - `core.drawLooking()`:  how what waits inside an element looks meanwhile, `<card loading="skeleton">`;
 *   a site's for every page, `galaxy guide is a site with loading "skeleton"` (`WaitingLook`).
 * - `core.answerOf()`:  what an action reads it with, waiting for the answer;  `core.answerNamed()`, a property read
 *   by a name held in a variable, `row's (prop) property`.
 *   - Solid's own `resolve()` gives the OLD answer just after a write, so it's not used:
 *     it brings the writes in, reads, then waits for the latest promise (P8).
 * - Loads Solid:  NEVER imported by `core/model`.  A library's getter is a plain async getter (`LibraryWriter`).
 * - Part of `core`:  imported by `spell/parser/core`'s barrel for its side effect.
 */

import { createComponent } from "@solidjs/web"
import {
  Errored,
  Loading,
  createContext,
  createDeferred,
  createRoot,
  getObserver,
  getOwner,
  isPending,
  onCleanup,
  runWithOwner,
  useContext
} from "solid-js"

import { guardedDrawing } from "spell/util/reactive"
// its live values guarded:  a write one makes to what it read never runs it again
import { h } from "spell/parser/core/liveValues"
import { core } from "./core"
import { defineCoreModule } from "./core.types"
import type { Drawing } from "./drawing"
import { SKELETON_TAGS, SkeletonShapes, type SkeletonShape } from "spell/element/SkeletonShapes"
import type { SkeletonSpec } from "spell/element/vocabulary.types"
import { failureWords, lookSaid, type WaitingLook } from "./looks"
import { repliesReadWhile, stillArrivingWhile } from "./asItComes"

/** One getter's value on one thing. */
type WaitedValue = {
  /** Its value now:  throws Solid's "not yet" before its first answer. */
  read: () => unknown
  /** The promise its last run started:  what an action waits for. */
  latest?: Promise<unknown>
  /** Works it out afresh. */
  compute: () => Promise<unknown>
  /** Has a drawing or a memo read it?  Then Solid runs it again when what it read changes;  until then, nothing does. */
  isFollowed?: boolean
  /** The answer its newest run landed with, once one has:  what `answerSoFar()` reads, starting nothing. */
  landed?: { answer: unknown }
}

/** One `answerOf()` reading:  the answers it has, and the values it found it still needs. */
type Answering = {
  answers: Map<WaitedValue, unknown>
  needed: WaitedValue[]
  /** `answerSoFar()`'s:  a value's landed answer counts as its answer, and one with none stops the read. */
  landedOnly?: boolean
}

/** Each thing's waited values, by name. */
const WAITED_VALUES = new WeakMap<object, Map<string, WaitedValue>>()

/** What `waitedValueKeyFor()` handed out, by what it was handed. */
const WAITED_VALUE_KEYS = new WeakMap<object, Map<unknown, object>>()

/**
 * What owns every waited value:  never disposed, as each lives with its thing, not with what first read it.
 * - Made here, as a read may come from anywhere, even an effect's apply, where a new root with no owner is refused.
 */
const WAITING_OWNER = createRoot(() => getOwner())

/** Stops a read inside `answerOf()` at a value it has no answer for yet. */
const NOT_ANSWERED = Symbol("not answered")

/** The `answerOf()` reading right now. */
let answering: Answering | undefined

/** The getter `drawnValue()` is reading for a drawing right now:  its thing and name. */
let drawing: { thing: object; name: string } | undefined

/** How a getter that reads a place is read for a drawing:  `core.savedThings()`'s `how`. */
const AS_DRAWN = "as drawn"

/** The key of a getter's value read for a drawing, beside its own (`drawnValue()`). */
const DRAWN_KEY = " (as drawn)"

/** `core`'s methods for a value that takes a while. */
export const waitingMethods = defineCoreModule({
  /**
   * The value of `thing`'s getter `name`, worked out by `compute`, which waits:  what a getter that waits compiles to.
   * - Before its first answer it throws Solid's "not yet", which a `<Loading>` above catches.
   * - After that, its old answer until a new one lands:  the rest of the page moves on meanwhile.
   * - `follows`:  reads what `compute` reads after its first wait, which Solid wouldn't see, so they're followed too.
   * - ONE value per thing and name, made on first read.
   * - A getter that's a read of a place, alone, `its "rows" is every recipe`, is told how it's read (`compute(how)`):
   *   read for a drawing (`drawnValue()`), a value of its own, `"as drawn"`, its later pages read as they come near
   *   the view;  read anywhere else, whole.  Both are the one read of the place, so they're the one list
   *   (epic `data-explorer` I18).
   */
  waitedValue<Value>(
    thing: object,
    name: string,
    compute: (how?: typeof AS_DRAWN) => Promise<Value>,
    follows?: () => unknown
  ): Value {
    const forDrawing = drawing?.thing === thing && drawing.name === name && compute.length > 0
    drawing = undefined
    const key = forDrawing ? `${name}${DRAWN_KEY}` : name
    let values = WAITED_VALUES.get(thing)
    if (!values) WAITED_VALUES.set(thing, (values = new Map()))
    let value = values.get(key)
    if (!value) {
      value = newWaitedValue(forDrawing ? () => compute(AS_DRAWN) : () => compute(), follows)
      values.set(key, value)
    }
    if (!answering) {
      if (getObserver()) value.isFollowed = true
      return value.read() as Value
    }
    if (answering.answers.has(value)) return answering.answers.get(value) as Value
    if (answering.landedOnly && value.landed) return value.landed.answer as Value
    answering.needed.push(value)
    throw NOT_ANSWERED
  },

  /**
   * The work of a getter that waits, `run`, on `self`:  each wait a `yield`, as an action's steps' are.  What a getter
   * that waits compiles to, inside `waitedValue()`:
   * `core.waitedValue(this, "rows", (how) => core.waitedSteps(this, function* () {...}))`.
   * - After each wait it goes on under what was running it as it started, its value's own computation
   *   (`runWithOwner()`), which an `async` function's rest never is:  so a read of a place it starts after a wait is
   *   held by its value, as one before any wait is, and its later pages are read as they're drawn (`hold()`).
   *   Before, held by nothing, it was let go as its first page came:  e.g. after the `core.answerOf()` the compiler
   *   puts in, for a name another type's getter that waits shares.
   * - Untracked after a wait, as an `async` function's rest is:  `follows` is what it reads then (`waitedValue()`).
   * - Once that computation has run again, or been let go, the rest goes on under none, as it would have.
   * - Not an action's steps (`core.steps()`):  nothing holds the page while it runs.
   * - throws what `run` throws, as its promise's rejection
   */
  waitedSteps<S, T>(self: S, run: (this: S) => Generator<unknown, T, unknown>): Promise<T> {
    const owner = getOwner()
    let over = !owner
    if (owner) onCleanup(() => void (over = true))
    const steps = run.call(self)
    const resumed = (step: () => IteratorResult<unknown, T>) => (over ? step() : runWithOwner(owner, step))
    return new Promise<T>((resolve, reject) => {
      const go = (step: () => IteratorResult<unknown, T>) => {
        let next: IteratorResult<unknown, T>
        try {
          next = step()
        } catch (error) {
          reject(error)
          return
        }
        if (next.done) return resolve(next.value)
        Promise.resolve(next.value).then(
          (answer) => go(() => resumed(() => steps.next(answer))),
          (error: unknown) => go(() => resumed(() => steps.throw(error)))
        )
      }
      // its first step as it's called:  inside its value's computation, followed, as an `async` function's is
      go(() => steps.next())
    })
  },

  /**
   * `thing`'s getter `name`, read by `read`, for a drawing that draws it a page at a time:
   * `core.drawRead(() => core.drawnValue(this, "rows", () => this.rows), ...)`.
   * - A getter that's a read of a place is read `"as drawn"` (`waitedValue()`):  its first page, then the rest as it
   *   comes near the view.  Any other getter reads as it always does.
   */
  drawnValue<Value>(thing: object, name: string, read: () => Value): Value {
    drawing = { thing, name }
    try {
      return read()
    } finally {
      drawing = undefined
    }
  },

  /**
   * ONE object for `thing` and each of `parts`, the `thing` of a `waitedValue()` with a loop's item in it:
   * `rows={every review where its film is film}` is another read for each film, in the same words.
   * - The same object every time it's asked, so each read keeps its one value.
   * - A part may be a text or a number, as a loop's item may.
   */
  waitedValueKeyFor(thing: object, ...parts: unknown[]): object {
    let key = thing
    for (const part of parts) {
      let byPart = WAITED_VALUE_KEYS.get(key)
      if (!byPart) WAITED_VALUE_KEYS.set(key, (byPart = new Map()))
      let next = byPart.get(part)
      if (!next) byPart.set(part, (next = {}))
      key = next
    }
    return key
  },

  /**
   * `read`'s drawing, or a "…" until its first answer:  a value in a drawing that waits, `{the total}`.
   * - Failed:  a small "⚠" in its place, saying why when pointed at;  the drawing around it stays
   *   (one failed read once took the whole page down to the site's error page).
   * - Its `<Loading>` outside its `<Errored>`:  so a page's `<Reveal>` sees it (`drawInBoundary()`), as an error
   *   boundary between them hides it.
   */
  whileWaiting(read: () => Drawing): Drawing {
    return standInFor(() =>
      createComponent(Errored, {
        fallback: (error: () => unknown) => valueFailed(error()),
        get children() {
          return read()
        }
      })
    )
  },

  /**
   * `draw`, with what waits inside it looking as `said` says meanwhile:  an element's `loading="..."`, taken by
   * Spell when its value is quoted (`SpellJSX`), never handed to the element.
   * - `said`:  `"skeleton"`, `"spinner"`, `"none"`, or the words a spinner says, as `<for loading>` takes them
   *   (`lookSaid()`);  a skeleton with its own shape comes compiled (`lookOfWords()`).  Words alone keep the look
   *   around:  a skeleton announces them.
   * - `ownsState`:  the element has a loading state of its own (Spell UI's segment, card, section, tab, form,
   *   popup):  with a spinner, that state turns on while anything inside waits, instead of a second spinner inside it.
   * - Every loader inside reads it (`waitingLoader()`), nearest first;  none:  the site's, else a spinner.
   * - `riders`:  its `<loading>` and `<failed>`, what shows while what's inside waits, or once it failed
   *   (`the error` its words);  in its `loading` / `error` slots where it has them (`riders.slots`, Spell UI's panes),
   *   else in place of what waits, as a list's riders show.
   * - With a state of its own, a failure inside turns its `error` on, its words the error's (`OwnLoadingState`),
   *   and its Try again (`ui-retry`) reads again.
   */
  drawLooking(said: string, draw: () => Drawing, ownsState?: boolean, riders?: LookRiders): Drawing {
    const here = lookHere()
    const named = said ? lookSaid(said) : undefined
    // no look of its own, or words alone:  the look around, saying them;  a skeleton announces them
    const look: WaitingLook =
      !named || named.text ? { look: here.look, skeleton: here.skeleton, text: named?.text ?? here.text } : named
    const own = ownsState ? new OwnLoadingState(!!riders?.slots) : undefined
    const value: WaitingLook = { ...look, ...(own && { own }), ...(riders && { riders }) }
    return createComponent(
      WAITING_LOOK as never,
      {
        value,
        get children() {
          const drawing = draw()
          if (!own) return drawing
          const element = madeElement(drawing)
          if (element) own.element = element
          return (element ?? drawing) as Drawing
        }
      } as never
    ) as unknown as Drawing
  },

  /**
   * Is what `read` reads being fetched again, after it has already shown?  What `if the matches are still arriving`
   * compiles to (epic `solid-2-final` P35, Q40).
   * - The same words a read's status uses for a first load, `still waiting`.
   * - A place's answer drawn as it comes is still arriving from its ask to its last word (`core.answerAsItComes()`,
   *   Q39):  `if the answer is still arriving`.
   * - It's Solid's `isPending()`:  true while a waited value that has an answer works out a new one, its old answer
   *   showing meanwhile.  A new search, or `reload the books`, does that (`SavedRead.refresh()`).
   * - A first load is never still arriving:  that's the `<loading>` slot, so it's `false` until the first answer.
   * - Only values read from a place, and values worked out from them, can be:  anything else is `false`
   *   (a card being dragged, an action that's running).
   * - A place's own background checks (`check it every ...`, after a save of this page's) are quiet:  not still arriving.
   * - Read in a drawing, it follows:  the mark goes as the answer lands.
   * - NEVER throws:  a read that failed isn't still arriving.
   */
  isStillArriving(read: () => unknown): boolean {
    if (stillArrivingWhile(read)) return true
    try {
      return isPending(read)
    } catch (ignored) {
      // a failed read, or one Solid can't follow here:  nothing on its way
      return false
    }
  },

  /**
   * Has what `read` reads been asked, with nothing come yet?  What `if the answer is still waiting` compiles to
   * (epic `solid-2-final` P35, Q43's Q4 B, data's own word for it).
   * - A model's reply (`core.answerAsItComes()`):  from its ask to its first word.
   * - Anything else:  `false`;  a first load of a read is its `<loading>` slot.
   * - Read in a drawing, it follows.
   * - NEVER throws.
   */
  isStillWaiting(read: () => unknown): boolean {
    return repliesReadWhile(read).some((answer) => answer.isStillWaiting)
  },

  /**
   * Is what `read` reads all in?  What `if the answer is complete` compiles to (epic `solid-2-final` P35, Q43's Q4 B).
   * - A model's reply:  its last word is in;  `false` before it's asked, and while a new question's reply comes.
   * - Anything else:  it reads without failing, and isn't being fetched again (`isStillArriving()`).
   * - A program's own field `complete` wins:  the compiler reads that instead (`is_still_arriving`'s `ownField`).
   * - Read in a drawing, it follows.
   * - NEVER throws.
   */
  isComplete(read: () => unknown): boolean {
    const replies = repliesReadWhile(read)
    if (replies.length) return replies.every((answer) => answer.isComplete)
    try {
      read()
      return !isPending(read)
    } catch (ignored) {
      // not ready yet, or failed:  not all in
      return false
    }
  },

  /**
   * The answer of `thing`'s member `name`, once it has one:  what an action writes for reading what waits.
   * - The newest answer:  writes before the read count, and a change while it waits starts the wait again.
   * - A getter over one that waits works too:  it's read again with the answers.
   * - throws what the getter throws.
   */
  async answerOf(thing: unknown, name: string): Promise<any> {
    return answerFor(() => (thing as Record<string, unknown> | undefined)?.[name])
  },

  /**
   * The answer of `owner`'s property that `name` names, once it has one:  what `row's (prop) property` compiles to in a
   * function that waits, an action (epic `data-explorer` I24).
   * - Read as `core.propertyNamed()` reads it:  a link not read yet, or any value that waits, is waited for, as
   *   `answerOf()` waits;  one already known answers at once.
   * - throws what the read throws.
   */
  async answerNamed(owner: unknown, name: unknown): Promise<any> {
    return answerFor(() => core.propertyNamed(owner, name))
  },

  /**
   * What `read` reads with the answers already in:  `undefined` while a value that waits in it has none yet.
   * - For what only SHOWS a value, and mustn't fetch it:  the editor's Inspector naming a thing the page doesn't draw
   *   (epic `spell-main` I27:  reading a system's name for its row fetched the systems table, and held the whole
   *   Inspector until it came).
   * - NEVER starts a value's work, never waits, and never holds a drawing:  a value read only here stays unread.
   * - A value's answer is its newest run's, once that's landed:  its old answer while a new run works.
   * - Doesn't follow the answers:  a drawing calling it isn't drawn again as one lands.
   * - throws what `read` throws.
   */
  answerSoFar<Value>(read: () => Value): Value | undefined {
    const { value, needed } = readWith(new Map(), read, true)
    return needed.length ? undefined : (value as Value)
  }
})
Object.assign(core, waitingMethods)

/** Forget `thing`'s value `name`:  the next read works it out afresh, as a value nobody's waiting for any more. */
export function forgetWaitedValue(thing: object, name: string): void {
  WAITED_VALUES.get(thing)?.delete(name)
  WAITED_VALUES.get(thing)?.delete(`${name}${DRAWN_KEY}`)
}

/**
 * `read`'s drawing, or a stand-in until its first answer:  the "…" a value shows, unless `shows` makes another.
 * - `shows`:  made each time the stand-in shows, e.g. `waitingLoader`, for a part of a page that waits.
 */
export function standInFor(read: () => Drawing, shows?: () => Drawing): Drawing {
  return createComponent(Loading, {
    get fallback() {
      return shows ? shows() : core.message("waiting")
    },
    get children() {
      return read()
    }
  })
}

/** The look nearest:  `core.drawLooking()`'s, or a site's.  `null`:  none set. */
const WAITING_LOOK = createContext<WaitingLook | null>(null)

/** The look here:  read only with an owner (`useContext` needs one);  none set, a plain spinner. */
function lookHere(): WaitingLook {
  // oxlint-disable-next-line react-hooks/rules-of-hooks -- Solid's `useContext()` is no React hook:  any owner reads it
  const nearest = getOwner() ? useContext(WAITING_LOOK) : null
  return nearest ?? siteLook ?? { look: "spinner" }
}

/**
 * The running site's look (`drawnWithLook()`), for a loader no context reaches:  inside a view's own element, which
 * draws in a root of its own, so the site's context stops at its edge.
 */
let siteLook: WaitingLook | undefined

/**
 * A site's look for all it draws, `galaxy guide is a site with loading "skeleton"` (`SiteBase.draw()`).
 * - `said` is read each time a loader shows, so changing the site's line changes the next one.
 */
export function drawnWithLook(said: () => unknown, draw: () => Drawing): Drawing {
  const value = {
    get look() {
      return lookSaid(said()).look
    },
    get text() {
      return lookSaid(said()).text
    },
    get skeleton() {
      return lookSaid(said()).skeleton
    }
  } as WaitingLook
  siteLook = value
  onCleanup(() => {
    if (siteLook === value) siteLook = undefined
  })
  return createComponent(
    WAITING_LOOK as never,
    {
      value,
      get children() {
        return draw()
      }
    } as never
  ) as unknown as Drawing
}

/**
 * An element's own loading state (`core.drawLooking()`'s `ownsState`):  on while any loader inside it shows.
 * - Its `loading` attribute, Spell UI's:  set and taken off here, so it dims under its own spinner (`aria-busy` too).
 */
class OwnLoadingState {
  /** The element, once it's made:  a loader inside may show while it's being made. */
  private made?: Element
  /** How many loaders inside it show. */
  private showing = 0
  /** The failures inside it, newest last:  its `error` says the newest's words. */
  private readonly failures: string[] = []
  /** What's in its `loading` and `error` slots, by slot, while they show. */
  private readonly slotted = new Map<string, Element>()

  /** `hasSlots`:  it has `loading` and `error` slots (Spell UI's panes), which stand in for its content. */
  constructor(readonly hasSlots: boolean) {}

  set element(element: Element) {
    this.made = element
    // Try again, in its error pane:  read again
    element.addEventListener(RETRY_EVENT, () => void core.reloadSaved())
    // filled while it was being made
    for (const box of this.slotted.values()) if (box.parentNode !== element) element.append(box)
    this.apply()
  }

  /**
   * One more loader shows, until its owner goes:  the element's state on meanwhile;  `drawing`, if any, in its
   * `loading` slot (a skeleton, its `<loading>`).
   */
  hold(drawing?: () => Drawing): void {
    this.showing++
    const slotted = drawing && this.hasSlots ? this.slot(LOADING, drawing) : undefined
    this.apply()
    onCleanup(() => {
      this.showing--
      slotted?.remove()
      this.apply()
    })
  }

  /**
   * A failure inside it, until its owner goes:  its `error` on, saying `words`;  `drawing`, if any, in its `error`
   * slot (its `<failed>`).
   */
  fail(words: string, drawing?: () => Drawing): void {
    this.failures.push(words)
    const slotted = drawing && this.hasSlots ? this.slot(ERROR, drawing) : undefined
    this.apply()
    onCleanup(() => {
      this.failures.splice(this.failures.lastIndexOf(words), 1)
      slotted?.remove()
      this.apply()
    })
  }

  /** `drawing`, made and put in its slot `name`;  taken out again with `remove()`. */
  private slot(name: string, drawing: () => Drawing): { remove(): void } {
    const box = madeElement(h("div", { slot: name, style: "display: contents" }, drawing))!
    this.slotted.set(name, box)
    this.made?.append(box)
    return {
      remove: () => {
        box.remove()
        if (this.slotted.get(name) === box) this.slotted.delete(name)
      }
    }
  }

  /** Its states:  loading while anything inside waits, its error while anything failed. */
  private apply(): void {
    const element = this.made
    if (!element) return
    if (this.showing) element.setAttribute(LOADING, "")
    else element.removeAttribute(LOADING)
    const failure = this.failures.at(-1)
    if (failure !== undefined) element.setAttribute(ERROR, failure)
    else element.removeAttribute(ERROR)
  }
}

/**
 * An element's `<loading>` and `<failed>`, as Spell compiles them (`core.drawLooking()`).
 * - `slots`:  it has `loading` and `error` slots (Spell UI's panes), which they fill.
 */
export type LookRiders = {
  waiting?: () => Drawing
  failed?: (error: string) => Drawing
  slots?: boolean
}

/** What a failure inside an element whose look said shows (`drawRead()`'s default):  `undefined`, a list's own. */
export function failedHere(error: unknown, why: string): Drawing | undefined {
  // a read given up on as its drawing went away:  no failure of its element's
  if ((error as Error | undefined)?.name === "AbortError") return undefined
  const here = lookHere()
  const failed = here.riders?.failed as ((error: string) => Drawing) | undefined
  // `the error` is its words, and `the error is "limit"` still tells its kind
  failureWords(error, why)
  if (here.own) {
    here.own.fail(why, failed && (() => failed(why)))
    // in its error slot, or its own error look:  nothing here
    if (here.own.hasSlots || !failed) return null as unknown as Drawing
  }
  return failed ? failed(why) : undefined
}

/** Spell UI's error state, on an element that has one (the shared `error`). */
const ERROR = "error"

/** What an element's Try again dispatches (Spell UI's `StatePanes`). */
const RETRY_EVENT = "ui-retry"

/** Spell UI's loading state, on an element that has one. */
const LOADING = "loading"

/**
 * The shape of what's coming, which a skeleton takes when nothing gave it one:  `lines` (a list, a card's facts, a
 * tree), `image` (a picture, a chart, a graph), `page` (a heading over paragraphs).
 */
export type WaitingShape = "lines" | "image" | "page"

/** Each `WaitingShape`'s skeleton, in `SkeletonText`'s terms. */
const SHAPES: Readonly<Record<WaitingShape, SkeletonSpec>> = {
  lines: { parts: [{ shape: "paragraph" }] },
  image: { parts: [{ shape: "image" }] },
  page: { parts: [{ shape: "header" }, { shape: "paragraph", lines: 4 }, { shape: "paragraph" }] }
}

/** Tags that draw a picture, whose vocabulary may say no skeleton of its own:  an image's. */
const PICTURE_TAGS = new Set(["img", "picture", "svg", "canvas", "video"])

/**
 * What an element whose attributes wait stands in with (`core.drawWaiting()`):
 * - itself, empty, in its own loading state, when it has one and the look here is a spinner (`ownsState`)
 * - else the loader here:  a skeleton is `skeleton`, its vocabulary's (`<ui-root display="skeleton">`'s), given as
 *   it compiled, else an image's for a picture, else lines
 */
export function elementWaitingLoader(tag: string | undefined, ownsState?: boolean, skeleton?: SkeletonSpec): Drawing {
  const here = lookHere()
  if (ownsState && tag && here.look === "spinner" && !here.own)
    return h(tag, { [LOADING]: true, "aria-label": here.text }) as unknown as Drawing
  return waitingLoader(tag && PICTURE_TAGS.has(tag) ? "image" : "lines", undefined, skeleton)
}

/**
 * What a part of a drawing shows while it waits, as the look here says (`WaitingLook`):  Spell UI's spinner, in
 * the text's flow, by default.
 * - A list's (`<for>` with no `loading`), an element whose attributes wait, a view whose whole drawing waits.
 * - `shape`:  what's coming, for a skeleton;  `text`:  this loader's own words (`<for loading="...">`);
 *   `skeleton`:  the element's own skeleton, when the look here names none.
 * - In an element whose own loading state stands in (`WaitingLook.own`):  nothing here, that state on meanwhile.
 */
export function waitingLoader(shape: WaitingShape = "lines", text?: string, skeleton?: SkeletonSpec): Drawing {
  const here = lookHere()
  const said = text ?? here.text
  if (here.look === "none") return null as unknown as Drawing
  const rider = here.riders?.waiting as (() => Drawing) | undefined
  const skeletonLook = () => skeletonOf(here.skeleton ?? skeleton ?? SHAPES[shape], said)
  const drawn = rider ?? (here.look === "skeleton" ? skeletonLook : undefined)
  if (here.own && (here.own.hasSlots || !drawn)) {
    // its own loading state, and what it said in its loading slot
    here.own.hold(drawn)
    return null as unknown as Drawing
  }
  return drawn ? drawn() : spinner(said)
}

/**
 * What a list's table shows under its head while it waits, as the look here says, or `said` (its `loading="..."`):
 * - a skeleton look:  `count` rows like `row`, a skeleton line in each cell, a cell for each of `spans` (the head's
 *   cells, each as many columns as it covers);  the first says it's busy, and `said`'s words, to a screen reader
 * - a spinner:  one row across the table, the spinner and its words;  inside an element whose own loading state
 *   stands in, none, that state on meanwhile (`waitingLoader()`)
 * - `none`:  no rows, the head alone
 */
export function waitingTableRows(row: Element, spans: readonly number[], count: number, said?: unknown): Element[] {
  const here = lookHere()
  const named = said === undefined || said === null || said === "" ? undefined : lookSaid(said)
  const look: WaitingLook = !named || named.text ? { ...here, text: named?.text ?? here.text } : named
  if (look.look === "none") return []
  const rowOf = (cells: unknown[]) => {
    const made = row.cloneNode(false) as Element
    made.setAttribute(WAITING_ROW, "")
    for (const cell of cells) made.append(madeElement(cell)!)
    return made
  }
  if (look.look === "skeleton" && !here.own) {
    const line = { parts: [{ shape: "line" as const }] }
    return Array.from({ length: count }, (_, at) =>
      rowOf(
        spans.map((span, column) =>
          h(
            CELL,
            { [COLUMNS]: span > 1 ? `${span}` : undefined },
            at || column
              ? h(SKELETON_TAGS.placeholder, { fluid: true, "aria-hidden": "true" }, h(SKELETON_TAGS.line))
              : skeletonOf(line, look.text)
          )
        )
      )
    )
  }
  // a look named here, a spinner:  its own words;  else the loader here, which knows what stands in for it
  const loader = named && !named.text ? spinner(look.text) : waitingLoader("lines", look.text)
  if (!loader) return []
  const across = spans.reduce((sum, span) => sum + span, 0)
  return [rowOf([h(CELL, { [COLUMNS]: across > 1 ? `${across}` : undefined }, loader)])]
}

/** Spell UI's table cell. */
const CELL = "ui-cell"

/** A cell's columns:  how many it covers (`<ui-cell columns>`). */
const COLUMNS = "columns"

/** The mark on a waiting row of a list's table. */
const WAITING_ROW = "data-waiting-row"

/** Spell UI's spinner, in the text's flow, saying `text` if there is one. */
function spinner(text: string | undefined): Drawing {
  return (text
    ? h("ui-loader", { visible: true, inline: true, text: true }, text)
    : h("ui-loader", { visible: true, inline: true })) as unknown as Drawing
}

/**
 * `spec` drawn:  Spell UI's `<ui-placeholder>`, as wide as its room, its shapes `SkeletonShapes`' (as
 * `<ui-root display="skeleton">` draws them).
 * - The placeholder is hidden from a screen reader:  the box around it says it's busy, and `text` if there is one.
 */
function skeletonOf(spec: SkeletonSpec, text: string | undefined): Drawing {
  const made = (shape: SkeletonShape): unknown =>
    h(
      shape.tag,
      {
        ...shape.attributes,
        ...(shape.style && {
          style: Object.entries(shape.style)
            .map(([name, value]) => `${name}: ${value}`)
            .join("; ")
        })
      },
      ...(shape.children ?? []).map(made)
    )
  const box = spec.width ? { fluid: false, style: `--ui-placeholder-max-width: ${spec.width}` } : { fluid: true }
  return h(
    "div",
    { class: "spell-waiting-skeleton", role: "status", "aria-busy": "true", "aria-label": text },
    h(SKELETON_TAGS.placeholder, box, ...SkeletonShapes.of(spec).map(made))
  ) as unknown as Drawing
}

/**
 * What a page shows while its whole drawing waits, under its layout's menus, which drew at once:  a bigger spinner
 * in the middle of the page's room, or the page's skeleton when the look here is one.
 */
export function pageWaitingLoader(): Drawing {
  const here = lookHere()
  if (here.look !== "spinner") return waitingLoader("page")
  return h(
    "div",
    { class: "spell-page-waiting", role: "presentation" },
    here.text
      ? h("ui-loader", { visible: true, inline: true, align: "center", size: "large", text: true }, here.text)
      : h("ui-loader", { visible: true, inline: true, align: "center", size: "large" })
  ) as unknown as Drawing
}

/** The element a drawing made, if it's one:  `h()` hands back a function that makes it. */
function madeElement(drawing: unknown): Element | undefined {
  let value = drawing
  while (typeof value === "function") value = (value as () => unknown)()
  return value instanceof Element ? value : undefined
}

/**
 * What a value that failed shows, `whileWaiting()`'s:  "⚠", why in its tooltip, and on the program's console.
 * - Nothing for an `AbortError`:  a read given up on as its drawing went away, as `drawingFailed()` says.
 * - Inside an element with a `<failed>`, or a loading state of its own:  what that says instead (`failedHere()`),
 *   as a list's read shows (epic `solid-2-final` P34).
 */
function valueFailed(error: unknown): Drawing {
  if ((error as Error | undefined)?.name === "AbortError") return null as unknown as Drawing
  const why = error instanceof Error ? error.message : String(error)
  core.console.error("A value couldn't be read:", error)
  const here = failedHere(error, why)
  if (here !== undefined) return here
  return h(
    "span",
    { class: "spell-draw-error", title: why, role: "alert" },
    core.message("value-failed")
  ) as unknown as Drawing
}

/** A new value, owned for good:  see `WAITING_OWNER`. */
function newWaitedValue<Value>(compute: () => Promise<Value>, follows?: () => unknown): WaitedValue {
  const value: WaitedValue = { read: () => undefined, compute }
  value.read = runWithOwner(WAITING_OWNER, () =>
    createRoot(() =>
      createDeferred(
        // the program's code:  a write it makes to what it read never runs it again
        guardedDrawing(() => {
          try {
            follows?.()
          } catch (ignored) {
            // only to be followed:  `compute` says what's wrong when it reads it
          }
          const latest = compute()
          value.latest = latest
          latest.then(
            (answer) => {
              if (value.latest === latest) value.landed = { answer }
            },
            () => undefined
          )
          return latest
        }),
        { lazy: true }
      )
    )
  ) as () => unknown
  return value
}

/**
 * What `read` reads, once every value that waits in it has its answer:  `answerOf()`'s and `answerNamed()`'s.
 * - Read again with the answers it has, until it needs no more.
 */
async function answerFor(read: () => unknown): Promise<any> {
  // in another waited value's work Solid is following the reads:  a flush there would be refused
  if (!getObserver()) core.flush()
  const answers = new Map<WaitedValue, unknown>()
  for (;;) {
    const { value, needed } = readWith(answers, read)
    if (!needed.length) return value
    for (const each of needed) answers.set(each, await latestAnswer(each))
  }
}

/** What `read` reads with `answers`:  its value, or the values it still needs to be read. */
function readWith(answers: Map<WaitedValue, unknown>, read: () => unknown, landedOnly = false) {
  const outer = answering
  const needed: WaitedValue[] = []
  answering = { answers, needed, landedOnly }
  try {
    return { value: read(), needed }
  } catch (error) {
    if (error !== NOT_ANSWERED) throw error
    return { value: undefined, needed }
  } finally {
    answering = outer
  }
}

/** `value`'s newest answer:  started by a read, if nothing has run it yet, and again if a change starts another. */
async function latestAnswer(value: WaitedValue): Promise<unknown> {
  // `lazy`:  nothing draws it, so nothing runs it again, and its old answer stays:  an action asks for itself (epic `data` P11)
  if (!value.isFollowed) return value.compute()
  try {
    value.read()
  } catch (ignored) {
    // Solid's "not yet":  it's started
  }
  for (;;) {
    const latest = value.latest
    const answer = await latest
    if (value.latest === latest) return answer
  }
}
