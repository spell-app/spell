/**
 * A page that draws a program running ELSEWHERE, e.g. in Python (epic `python-target` P19):
 * it mirrors the program's state, draws it with the program's own classes, and sends its events back.
 *
 * ```ts
 * import * as elements from "./Solitaire.elements.spell.js"
 *
 * const page = startPage({ modules: [elements], state, send: (message) => socket.send(JSON.stringify(message)) })
 * socket.onmessage = (event) => page.receive(JSON.parse(event.data))
 * ```
 *
 * - `modules`:  the program's drawing half, `<Project>.elements.spell.js` (`P.ElementsWriter`),
 *   and those of the projects it imports:
 *   - their classes
 *   - the program's own `adopt()`, which binds the things it keeps from the state
 * - `state`:  the program's state, by id (`StateWriter`):  `{ "game": {...}, "stock": {...} }`.
 * - `send`:  where its messages go, as JSON:
 *   - a call, `{ "call": "play_from_the_stock_pile", "args": [] }`,
 *     of a thing's method, `{ "call": "turn_over", "on": "Card#queen-of-spades", "args": [] }` -- see `sendCall()`
 *   - an event, `{ "trigger": "card-click", "target": "Card#queen-of-spades" }` -- see `sendTrigger()`
 *   - each thing by reference (epic `python-target` P27), else by its id, `{ "$id": "3" }`
 * - The state names properties as Python does:  read as javascript names them (`javascriptName()`).
 * - `receive()` reads what comes back, a state or a patch, into the same things:  what they draw follows.
 *   - The app's undo history too (`"$history"`):  its Undo and Redo enable and retitle as the program's history
 *     changes (`REMOTE.history`, epic `language` P54).
 * - The app the state holds starts, drawn into the page as `App.start()` draws it.
 * - A dialog or a toast the program shows is a question to the page (`PageQuestion`, epic `language` I90):
 *   `{ "ui": "confirm", "args": ["Deal again?"], "asks": 3 }`.
 *   - The page shows it as a program running here would, with Spell UI's own (`core.confirm()` ...).
 *   - Then it answers:  `{ "answer": 3, "value": true }`.
 * - ONE page at a time:  the messages go to the last one started.
 */
import { Tracker } from "spell/util"
import { ReconnectingSocket } from "spell/util/ReconnectingSocket"

import { core, whileReading } from "./core"
import type { RemoteProgram } from "./elements"
import { App } from "./classes/App"
import { List } from "./classes/List"
import { Thing } from "./classes/Thing"
import { HISTORY_KEY, ID_KEY, StateMirror } from "./state"
import { closingCallNow } from "./ui"
import type { ShownHistory } from "./undoing"

/** What a page sends:  a call, an event, or its answer to a question -- see the file's docs. */
export type PageMessage =
  | { call: string; on?: PageMessageThing; args: unknown[]; closes?: { name: string; answer: unknown } }
  | { trigger: string; target?: PageMessageThing | PageMessageThing[]; details: Record<string, unknown> }
  | { answer: number; value: unknown }

/**
 * A question the program asks its page:  a dialog or a toast, which the page shows, then answers -- see the file's docs.
 * - `ui`:  the core's method that shows it, one of `QUESTIONS`
 * - `args`:  its arguments, as the program called it
 * - `asks`:  its number, which the answer names
 */
export type PageQuestion = { ui: (typeof QUESTIONS)[number]; args: unknown[]; asks: number }

/**
 * The core's methods a program running elsewhere may ask its page to run:  its dialogs and toasts, and printing;
 * `choose`'s dialog, with the rows it named itself (`choosePositions`, epic `language` P66);
 * showing or hiding what it drew and named, `show "you won"` (epic `language` P61);
 * and its sounds, `play "card slide"` (epic `mockup` P28).
 */
const QUESTIONS = [
  "notify",
  "alert",
  "warn",
  "confirm",
  "prompt",
  "choosePositions",
  "openPrinting",
  "showDrawn",
  "hideDrawn",
  "play",
  "stop",
  "loadSound"
] as const

/** A thing in a page's message:  by reference, `"Card#ace-of-hearts"`, else by its id, `{ "$id": "3" }`. */
export type PageMessageThing = string | { [ID_KEY]: string }

/** What `startPage()` takes -- see the file's docs. */
export type PageSpec = {
  modules: Array<Record<string, unknown>>
  state: unknown
  send: (message: PageMessage) => void
}

/** A started page:  `receive()` reads each state or patch the program sends. */
export type StartedPage = {
  receive(state: unknown): void
  /** Its mirror:  each thing by its id. */
  mirror: StateMirror
}

/** The page messages go to, the last one started. */
let current: { mirror: StateMirror; send: (message: PageMessage) => void } | undefined

/** Start a page:  see the file's docs. */
export function startPage({ modules, state, send }: PageSpec): StartedPage {
  const mirror = new StateMirror({ nameOf: javascriptName })
  current = { mirror, send }
  core.remote = REMOTE
  for (const module of modules) core.things.addClasses(module)
  const things = whileReading(() => mirror.read(state)) as Record<string, unknown>
  history = undefined
  noteHistory(state)
  for (const module of modules) (module.adopt as ((state: unknown) => void) | undefined)?.(things)
  const app = Object.values(things).find((value) => value instanceof App) as App | undefined
  app?.start()
  const receive = (next: unknown) => {
    // un-awaited on purpose:  the dialog stays up while the patches its program sends meanwhile come in
    if (isQuestion(next)) return void answerQuestion(next, send)
    whileReading(() => mirror.read(next))
    noteHistory(next)
  }
  return { mirror, receive }
}

/** Is `frame` a question from the program (`PageQuestion`), rather than a state or a patch? */
function isQuestion(frame: unknown): frame is PageQuestion {
  if (typeof frame !== "object" || frame === null || Array.isArray(frame)) return false
  const { ui, args, asks } = frame as Record<string, unknown>
  return QUESTIONS.includes(ui as PageQuestion["ui"]) && Array.isArray(args) && typeof asks === "number"
}

/**
 * Show `question` as the core shows it here (`core.confirm()` ...), then send its answer:  `null` for none.
 * - A thing among its arguments, by its id (`{ "$id": "3" }`), is the page's copy of it.
 * - NEVER throws:  one the page can't show is said in the console, and answered `null`.
 */
async function answerQuestion({ ui, args, asks }: PageQuestion, send: (message: PageMessage) => void): Promise<void> {
  let value: unknown
  try {
    // a thing it names, by its id:  the page's own copy, `show "edit card" with the card` (epic `language` P64)
    const things = args.map((arg) => (isThingId(arg) ? (current?.mirror.thingWithId(arg[ID_KEY]) ?? arg) : arg))
    value = await (core[ui] as (...args: unknown[]) => unknown)(...things)
  } catch (error) {
    logError(`the page couldn't show the program's ${ui}:  ${String(error)}`, error)
  }
  send({ answer: asks, value: value ?? null })
}

/** Is `value` a thing named by its id, `{ "$id": "3" }`, as a question's argument names one? */
function isThingId(value: unknown): value is { [ID_KEY]: string } {
  if (typeof value !== "object" || value === null) return false
  const keys = Object.keys(value)
  return keys.length === 1 && keys[0] === ID_KEY && typeof (value as Record<string, unknown>)[ID_KEY] === "string"
}

/** The program's undo history, as its last state or patch said:  `REMOTE.history`. */
let history: ShownHistory | undefined

/** Told each time `history` changes:  what reads `REMOTE.history` redraws. */
const historyChanged = new Tracker()

/**
 * SIDE EFFECT:  keep the app's undo history `frame` holds, if it holds one (`"$history"`), as `REMOTE.history`.
 * - The app is at the frame's top:  one of a state's things by name, or of a patch's things.
 * - Python's names, `can_undo`, read as javascript's, `canUndo`.
 */
function noteHistory(frame: unknown): void {
  const things = Array.isArray(frame) ? frame : typeof frame === "object" && frame ? Object.values(frame) : []
  const app = things.find((thing) => typeof thing === "object" && thing && HISTORY_KEY in thing) as
    | Record<string, Record<string, unknown>>
    | undefined
  if (!app) return
  history = Object.fromEntries(
    Object.entries(app[HISTORY_KEY]!).map(([name, value]) => [javascriptName(name), value])
  ) as ShownHistory
  historyChanged.changed()
}

/**
 * How a page runs what it does to the program:  in the program, by their Python names (`core.remote`).
 * - A list's drag handlers and its reorder (`core.moveBefore()`, as `move_before`):
 *   - `core.runHandler(pile, "whenCardDroppedOn", [card])` => `{ "call": "when_card_dropped_on", "on": "Pile#..." }`
 *   - `core.startWhile()` / `endWhile()` => `start_while` / `end_while` on the list, naming its handler:
 *     `{ "call": "start_while", "on": "Pile#...", "args": ["while_card_dragged_over", "Card#..."] }`
 * - A property the page set on a thing, e.g. a form's:  `set_prop`, naming the property.
 * - An event, e.g. `card-drop`:  `sendTrigger()`.
 * - Its undo history, as it last said:  `history`, live (`noteHistory()`).
 */
const REMOTE: RemoteProgram = {
  run: (owner, method, args) => sendCall(snakeCase(method), args, owner as Thing),
  startWhile: (owner, method, args) => sendCall("start_while", [snakeCase(method), ...args], owner as Thing),
  endWhile: (owner, method) => sendCall("end_while", [snakeCase(method)], owner as Thing),
  // one of the program's things, changed by the page;  what it takes in of the program's own state is never heard
  // here (`whileReading()`)
  set: (owner, property, value) => {
    if (!current?.mirror.idOf(owner as Thing)) return
    sendCall("set_prop", [snakeCase(property), value], owner as Thing)
  },
  trigger: (name, details) => sendTrigger(name, details),
  get history() {
    historyChanged.track()
    return history
  }
}

/**
 * SIDE EFFECT:  ask the program to run its `name`, e.g. `play_from_the_stock_pile`, with `args`:
 * a thing's method when it's `on` one.
 * - Sent by a modal's button (`core.drawAction()`'s `in-dialog`):  with what it `closes`, the modal's name and the
 *   button's answer, `{ "call": "deal_the_cards", "closes": { "name": "you-won", "answer": "ok" } }` (epic `language` T155).
 * - What a stand-in in `<Project>.elements.spell.js` calls, and a handler's call of a thing's method.
 */
export function sendCall(name: string, args: unknown[], on?: Thing | List): void {
  if (!current) return
  const { mirror, send } = current
  const message: Extract<PageMessage, { call: string }> = {
    call: name,
    args: args.map((arg) => byReference(arg, mirror)) as unknown[]
  }
  if (on) message.on = byReference(on, mirror) as PageMessageThing
  // a modal's button:  the program hides the modal once the call has run, with the button's answer (epic `language` T155)
  const closes = closingCallNow()
  if (closes) message.closes = closes
  send(message)
}

/**
 * SIDE EFFECT:  send event `name` to the program's handlers, with `details`:  `{ card: this }`.
 * - What it happened to goes as its `target`, by reference (epic `python-target` P27):
 *   `{ "trigger": "card-click", "target": "Card#ace-of-hearts" }`.
 *   - Each thing in `details`, at its top:  one is the target, several a list of them.
 *   - Left out of the details when its key is only its type's name (`card` for a Card):
 *     the program's handler gets it by that name anyway (`event.card`).
 *     Under any other key, `{ from: pile }`, it stays there too, by reference.
 * - The rest of `details` as it is, each thing in it by reference.
 */
export function sendTrigger(name: string, details: Record<string, unknown> = {}): void {
  if (!current) return
  const { mirror, send } = current
  const targets: unknown[] = []
  const rest: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(details)) {
    const isThing = value instanceof Thing || value instanceof List
    if (isThing) targets.push(byReference(value, mirror))
    if (!isThing || snakeCase(key) !== snakeCase(value.constructor.name)) rest[key] = byReference(value, mirror)
  }
  const message: Extract<PageMessage, { trigger: string }> = { trigger: name, details: rest }
  if (targets.length) message.target = (targets.length === 1 ? targets[0] : targets) as PageMessageThing
  send(message)
}

/** `name` in snake case, as Python names a type's thing:  `DiscardPile` and `discardPile` are `discard_pile`. */
function snakeCase(name: string): string {
  return name.replace(/([\p{Ll}\d])(\p{Lu})/gu, "$1_$2").toLowerCase()
}

/**
 * Python's `name` for a property, as javascript names it:  `is_set_up` => `isSetUp`, `it_2` => `it2`.
 * - The core's own that differ, by their javascript names:  a list's `item_type` is its `instanceType`.
 */
export function javascriptName(name: string): string {
  return CORE_NAMES[name] ?? name.replace(/_+([a-z0-9])/g, (_match, next: string) => next.toUpperCase())
}

/** The core's own properties that Python's core names differently -- see `javascriptName()`. */
const CORE_NAMES: Record<string, string> = { item_type: "instanceType" }

/**
 * `value`, each thing in it by reference, `"Card#ace-of-hearts"`:  plain values, arrays and objects all the way down.
 * - The reference is `core.referenceFor()`'s (epic `python-target` P27).
 * - A thing no reference finds (no name, not the program's):  its id, `{ "$id": "3" }`.
 */
function byReference(value: unknown, mirror: StateMirror): unknown {
  if (value instanceof Thing || value instanceof List) {
    return core.referenceFor(value) ?? { [ID_KEY]: mirror.idOf(value) }
  }
  if (Array.isArray(value)) return value.map((item) => byReference(item, mirror))
  if (typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, byReference(item, mirror)]))
  }
  return value
}

/**
 * Connect a page to its program over a WebSocket at `url`, e.g. a Quart app's `/ws` (epic `python-target` P20):
 * the first message is the whole state, which starts the page (`startPage()`);  each after it, a patch.
 * - What the page sends goes up the same socket, as JSON.
 * - The socket COMES BACK after a break, dropped wifi or a laptop asleep (epic `data` P63, the Solid TLDR's #54):
 *   it's a `ReconnectingSocket`, waiting by the one backoff, 1 s doubling to 10 s.
 *   - Each time it opens, the program sends its whole state again (a page of its own, its own ids):
 *     the page starts again from it, so the visitor's game carries on where the program has it.
 *   - What the page sends while it's away goes nowhere, and says so (`< ERROR  >`):  a click there does nothing.
 * - `modules`:  as `startPage()`'s.
 * - `log`:  write each frame to the browser's console, both ways (`logFrame()`):
 *   to watch the page and its program talk.
 *   Each line starts with a coloured badge:
 *   - `SENDING  >  event card-click (#26)`, in blue
 *   - `RECEIVED <  patch:  Card #26, StockPile #3`, in green
 * - Errors show whether or not `log` is on, as `< ERROR  >`, in red (`logError()`):
 *   - a message the program failed to run, which it answers with `{ "error": "..." }` (`ERROR_KEY`)
 *   - a frame the page couldn't read, and the connection closing
 */
export function connectPage({
  modules,
  url,
  log = false
}: {
  modules: PageSpec["modules"]
  url: string
  log?: boolean
}): ReconnectingSocket {
  let page: StartedPage | undefined
  // the next state is the whole of it:  the page opening, or coming back
  let isOpening = true
  const send = (message: PageMessage) => {
    const text = JSON.stringify(message)
    if (log) logFrame("sent", message, text.length)
    if (!socket.send(text)) logError("the page isn't connected to the program now, so this went nowhere", message)
  }
  const receive = (text: string) => {
    let data: unknown
    try {
      data = JSON.parse(text)
    } catch (error) {
      logError(`a frame the page couldn't read:  ${String(error)}`, text)
      return
    }
    if (isErrorFrame(data)) {
      logError(`the program couldn't run a message:  ${data[ERROR_KEY]}`, data)
      return
    }
    if (log) logFrame("received", data, text.length)
    try {
      if (page && !isOpening) page.receive(data)
      else page = startPage({ modules, state: data, send })
      isOpening = false
    } catch (error) {
      logError(`the page couldn't take a frame in:  ${String(error)}`, { frame: data, error })
    }
  }
  const socket = new ReconnectingSocket(url, {
    onOpen: () => {
      isOpening = true
    },
    onClose: () => logError(`the connection to the program closed:  trying again (${url})`, url),
    onMessage: receive
  })
  return socket
}

/** What an error frame names its message by:  `{ "error": "ValueError: ..." }`, the program's answer to a failure. */
export const ERROR_KEY = "error"

/** Is `frame` the program's error frame, `{ "error": "..." }`, rather than a state or a patch? */
function isErrorFrame(frame: unknown): frame is { [ERROR_KEY]: string } {
  return (
    typeof frame === "object" &&
    frame !== null &&
    !Array.isArray(frame) &&
    typeof (frame as Record<string, unknown>)[ERROR_KEY] === "string"
  )
}

/** Each badge:  its words, its colour. */
const BADGES = {
  // all three the width of "RECEIVED <":  a second space before the mark lines them up
  sent: ["SENDING  >", "#2185d0"],
  received: ["RECEIVED <", "#21ba45"],
  error: ["< ERROR  >", "#db2828"]
} as const

/** The console style of `badge`:  its words in white, on its colour. */
function badgeStyle(badge: keyof typeof BADGES): string {
  return `background: ${BADGES[badge][1]}; color: white; font-weight: bold; padding: 1px 6px; border-radius: 3px`
}

/**
 * SIDE EFFECT:  one frame between a page and its program, in the browser's console, folded.
 * - Its line:  a coloured badge (`SENDING  >` or `RECEIVED <`), what it is (`frameSummary()`), and its size.
 * - Inside:  the JSON.
 */
export function logFrame(direction: "sent" | "received", frame: unknown, size: number): void {
  console.groupCollapsed(
    `%c${BADGES[direction][0]}%c  ${frameSummary(frame)}  %c${size} characters`,
    badgeStyle(direction),
    "",
    "color: gray"
  )
  console.log(frame)
  console.groupEnd()
}

/** SIDE EFFECT:  what went wrong between a page and its program, in the console:  a red `< ERROR  >` badge, then `what`. */
export function logError(what: string, detail: unknown): void {
  console.error(`%c${BADGES.error[0]}%c  ${what}`, badgeStyle("error"), "", detail)
}

/**
 * What a frame is, in a line:
 * - the page's:
 *   - `call play_from_the_stock_pile()`, `call turn_over() on Card#3`
 *   - `event card-click (Card#ace-of-hearts)`
 *   - a thing by its id:  `#26`
 * - the program's:
 *   - its first:  `state:  game, stock, discards ...`
 *   - `patch:  Card #26, StockPile #3`
 *   - a question:  `confirm "Deal again?" (#3)`, and the page's answer, `answer #3:  true`
 */
export function frameSummary(frame: unknown): string {
  if (Array.isArray(frame)) return `patch:  ${frame.map(thingLabel).join(", ")}`
  if (typeof frame !== "object" || frame === null) return String(frame)
  const message = frame as Record<string, unknown>
  if (typeof message.call === "string") {
    const on = message.on ? ` on ${thingLabel(message.on)}` : ""
    return `call ${message.call}()${on}`
  }
  if (typeof message.trigger === "string") {
    const targets = [message.target ?? []].flat()
    const named = Object.values((message.details ?? {}) as Record<string, unknown>).filter(isThingInFrame)
    const things = [...targets, ...named].map(thingLabel)
    return `event ${message.trigger}${things.length ? ` (${things.join(", ")})` : ""}`
  }
  if (isQuestion(message)) return `${message.ui} ${JSON.stringify(message.args[0])} (#${message.asks})`
  if (typeof message.answer === "number") return `answer #${message.answer}:  ${JSON.stringify(message.value)}`
  return `state:  ${Object.keys(message).join(", ")}`
}

/** Is `value` a thing in a frame:  a reference, `"Card#3"`, or an id, `{ "$id": "3" }`? */
function isThingInFrame(value: unknown): boolean {
  if (typeof value === "string") return REFERENCE_TEXT.test(value)
  return typeof value === "object" && value !== null && ID_KEY in value
}

/** A reference's text:  `Card#ace-of-hearts`, `Tableau#1`. */
const REFERENCE_TEXT = /^[A-Za-z_$][\w$]*#.+$/

/**
 * A thing in a frame:  a reference as it is, `Card#26`;  else by its type and id, `Card #26`,
 * just `#26` when only its id is there.
 */
function thingLabel(value: unknown): string {
  if (typeof value === "string" && REFERENCE_TEXT.test(value)) return value
  if (typeof value !== "object" || value === null) return JSON.stringify(value)
  const thing = value as Record<string, unknown>
  if (!(ID_KEY in thing)) return JSON.stringify(value)
  const type = typeof thing["$type"] === "string" ? `${thing["$type"]} ` : ""
  return `${type}#${String(thing[ID_KEY])}`
}
