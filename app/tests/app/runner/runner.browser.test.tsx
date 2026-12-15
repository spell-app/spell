import { afterEach, describe, expect, test, vi } from "vite-plus/test"
import { userEvent } from "vite-plus/test/browser"
import { flush } from "solid-js"
import { render } from "@solidjs/web"

import type { P } from "spell/parser/parser"
import { ElementFixture } from "spell/test-helpers/ElementFixture"
import { SolidDiagnostics } from "spell/test-helpers/SolidDiagnostics"
import type { FromRunnerMessage, SpellCompiled, ToRunnerMessage } from "spell/app/app/runner/runner.types"
import { uiReady } from "spell/app/app/solid/loadUI"
import { SpellAppRunner, type SpellAppControls, type SpellAppSource } from "spell/app/app/runner/SpellAppRunner"
import { VSCodeRunner } from "spell/app/app/runner/VSCodeRunner"
import type { DOMSpellViewerElement } from "spell/app/app/components/spell-viewer"
import { BUILD_STEP_PAGE_EVENT, type BuildStep } from "spell/app/spaces/models/buildSteps"

/**
 * The Solid runners, in the browser:
 * `<SpellAppRunner>` running compiled spell into its app root, live, and the `<spell-viewer>` element around it.
 * - The runtime:  `spellRuntime.ts` as vite serves it, imported by its URL.
 *   - It's ALSO the program's `@spell/core`, so the program and the runner share its `core`,
 *     as with a real `spell-runtime.js` copy.
 *   - `loadRuntime()`'s `blob:` copy can't load in dev:
 *     vite's imports are root-relative, which a `blob:` URL can't resolve.
 * - The program draws with Solid, into the runner's app root:  `h()` from `@spell/core`.
 *   As compiled spell writes it, a value that can change is a function (`() => this.count`).
 * - `adoptShadowStyles()` is stubbed:  the test server doesn't serve `static/` (Lato).
 */
vi.mock("spell/app/app/runner/loadRuntime", async (importOriginal) => {
  const original = await importOriginal<typeof import("spell/app/app/runner/loadRuntime")>()
  return { ...original, loadRuntime: testRuntime }
})
vi.mock("spell/app/app/runner/shadowStyles", async (importOriginal) => {
  const original = await importOriginal<typeof import("spell/app/app/runner/shadowStyles")>()
  return { ...original, adoptShadowStyles: async () => {} }
})

/** A program with an app:  a counter, drawn as a button that counts its clicks.  It logs as it starts. */
const COUNTER = `
import { core, Thing, App, h } from "@spell/core"
export class Counter extends App {
  get count() { return this.getProp('count') }
  set count(value) { this.setProp('count', value) }
  draw() {
    return h("button", { class: "count", onClick: (event) => { this.count = this.count + 1 } }, "Count: ", () => this.count)
  }
}
export let counter = new Counter()
counter.count = 1
core.console.log("started")
counter.start()
`

/**
 * The counter, as spell compiles a program with a test (epic `drawable-thing` P17):
 * - its start, skipped when an edit keeps its things:  calling its test, and starting its app
 * - a print at its top level, which isn't part of its start
 */
const TESTED_COUNTER = `
import { core, Thing, App, h } from "@spell/core"
export class Counter extends App {
  get count() { return this.getProp('count') }
  set count(value) { this.setProp('count', value) }
  draw() {
    return h("button", { class: "count", onClick: (event) => { this.count = this.count + 1 } }, "Count: ", () => this.count)
  }
}
export let counter = new Counter()
counter.count = 1
export function testTheCounter() {
  return core.test("test the counter", function testTheCounter() { core.console.log("testing the counter") })
}
if (!core.isCarryingOver) testTheCounter()
core.console.log("printed at the top")
if (!core.isCarryingOver) counter.start()
`

/** A page of two parts, as a notebook's examples compile (epic `notebook` P4). */
const PARTS = `
import { core, App, h } from "@spell/core"
export class Notes extends App {
  draw() {
    return h("section", { class: "notes" },
      core.drawPart(this, () => h("p", { class: "one" }, "One")),
      core.drawPart(this, () => h("p", { class: "two" }, "Two"))
    )
  }
}
export let notes = new Notes()
if (!core.isCarryingOver) notes.start()
`

/** Two sections of examples, each section a part too, as a notebook's page compiles (epic `notebook` I6). */
const SECTIONS = `
import { core, App, h } from "@spell/core"
export class Notes extends App {
  draw() {
    return [
      core.drawPart(this, () => h("section", { class: "first" },
        core.drawPart(this, () => h("p", { class: "one" }, "One")),
        core.drawPart(this, () => h("p", { class: "two" }, "Two"))
      )),
      core.drawPart(this, () => h("section", { class: "second" },
        core.drawPart(this, () => h("p", { class: "three" }, "Three"))
      ))
    ]
  }
}
export let notes = new Notes()
if (!core.isCarryingOver) notes.start()
`

/** `SECTIONS`, its second example moved to the end of the second section. */
const SECTIONS_MOVED = `
import { core, App, h } from "@spell/core"
export class Notes extends App {
  draw() {
    return [
      core.drawPart(this, () => h("section", { class: "first" },
        core.drawPart(this, () => h("p", { class: "one" }, "One"))
      )),
      core.drawPart(this, () => h("section", { class: "second" },
        core.drawPart(this, () => h("p", { class: "three" }, "Three")),
        core.drawPart(this, () => h("p", { class: "two" }, "Two"))
      ))
    ]
  }
}
export let notes = new Notes()
if (!core.isCarryingOver) notes.start()
`

/** The module compiled spell imports a code file by, for `call native`:  project `owen@spell/clip`'s `shout.ts`. */
const SHOUT_MODULE = "@spell/native/owen@spell/clip/shout.ts"

/** `shout.ts`'s javascript, its types taken out. */
const SHOUT_JS = "export function shout(text) { return text.toUpperCase() }"

/** A program that calls native code, as spell compiles `call native shout with "hello"`:  it prints `HELLO`. */
const CALLS_NATIVE = `
import { core } from "@spell/core"
import { shout } from "${SHOUT_MODULE}"
core.console.log(shout("hello"))
`

/** An app that draws what a code file says:  `shout "hi"`, `HI`. */
const SHOUTER = `
import { core, App, h } from "@spell/core"
import { shout } from "${SHOUT_MODULE}"
export class Shouter extends App {
  draw() {
    return h("p", { class: "shouted" }, () => shout("hi"))
  }
}
export let shouter = new Shouter()
shouter.start()
`

/** A program with no app:  it only prints. */
const PRINTER = `
import { core } from "@spell/core"
core.console.log("hello from a program")
`

/** A program that starts its app LATER, from a timer -- after the run has finished. */
const LATE = `
import { core, App, h } from "@spell/core"
export class Late extends App {
  draw() { return h("p", { class: "late" }, "late!") }
}
export let late = new Late()
setTimeout(() => late.start(), 50)
`

/**
 * A card table, as spell compiles it:
 * a viewable list whose frame has a named place, filled by a child that says it goes there.
 * - What its spell's `to draw a pile:` returns:
 *   `<div className="pile"><div className="header"><children name="header"/></div><children/></div>`.
 * - The table draws a pile, and one written by hand:
 *   `<test-project-pile><h3 in="header">Discards</h3></test-project-pile>`.
 */
const CARD_TABLE = `
import { core, Thing, List, App, View, ViewableList, h } from "@spell/core"
export class Card extends View {
  static elementTag = core.defineElement(this, "test-project")
  static { this.declareProp("rank", { type: "text" }) }
  get rank() { return this.getProp("rank") }
  set rank(value) { this.setProp("rank", value) }
  draw() {
    return h("div", { class: "card" }, () => this.rank)
  }
}
export class Pile extends ViewableList {
  static instanceType = Card
  static elementTag = core.defineElement(this, "test-project")
  static { this.declareProp("name", { type: "text" }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }
  draw() {
    return h("div", { class: "pile" }, h("div", { class: "header" }, h("slot", { name: "header" })), h("slot"))
  }
}
export class Table extends App {
  draw() {
    return h("div", { class: "table" },
      () => core.drawThing(pile),
      h("test-project-pile", h("h3", { slot: "header" }, "Discards"))
    )
  }
}
export const table = new Table()
export const pile = new Pile({ name: "Pile 1" })
pile.append(new Card({ rank: "A" }))
pile.append(new Card({ rank: "K" }))
if (!core.isCarryingOver) table.start()
`

/**
 * A view with a SLOT, as spell compiles it (epic `elemental-spell` P27):
 * `- it has slots "lid"`, `- to draw its lid:`, and its drawing placing it, `draw its lid`,
 * as the web's `<slot name="lid">` around the lid's own drawing.
 * - A fancy box draws its lid again.
 * - The table draws one of each, and a box written by hand whose lid it fills:
 *   `<test-project-box><i slot="lid">filled lid</i></test-project-box>`.
 */
const BOXES = `
import { core, App, View, h } from "@spell/core"
export class Box extends View {
  static elementTag = core.defineElement(this, "test-project")
  static slots = ["lid"]
  draw() {
    return h("div", { class: "box" }, h("slot", { name: "lid" }, () => this.drawLid()))
  }
  drawLid() {
    return h("b", { part: "lid" }, "plain lid")
  }
}
export class FancyBox extends Box {
  static elementTag = core.defineElement(this, "test-project")
  drawLid() {
    return h("b", { part: "lid" }, "fancy lid")
  }
}
export class Table extends App {
  draw() {
    return h("div", { class: "table" },
      () => core.drawThing(box),
      () => core.drawThing(fancy),
      h("test-project-box", h("i", { slot: "lid" }, "filled lid"))
    )
  }
}
export const table = new Table()
export const box = new Box()
export const fancy = new FancyBox()
if (!core.isCarryingOver) table.start()
`

/**
 * A getter that waits, as spell compiles it (epic `language` P12):  drawn as a value, in the app, with its own "…";
 * and in a view's `if`, with no spot for one, so that view's element is held whole.
 * - Each answers when the page says, `window.answerSlow("total", 10)`.
 */
const SLOW_VALUES = `
import { core, App, View, h } from "@spell/core"
const answers = {}
window.answerSlow = (name, value) => answers[name]?.(value)
const answered = (name) => new Promise((answer) => { answers[name] = answer })
export class Tile extends View {
  static elementTag = core.defineElement(this, "test-project")
  get slowFace() { return core.waitedValue(this, "slowFace", async () => await answered("face")) }
  static drawsWaiting = true
  draw() {
    if (this.slowFace === "a") return h("b", { class: "tile" }, "A")
    return h("b", { class: "tile" }, "other")
  }
}
export class Table extends App {
  get moves() { return this.getProp('moves') }
  set moves(value) { this.setProp('moves', value) }
  get rank() { return this.getProp('rank') }
  set rank(value) { this.setProp('rank', value) }
  get slowTotal() { return core.waitedValue(this, "slowTotal", async () => (await answered("total")) + this.rank, () => [this.rank]) }
  draw() {
    return h("div", { class: "table" },
      h("span", { class: "moves" }, () => this.moves),
      h("span", { class: "total" }, () => core.whileWaiting(() => this.slowTotal)),
      () => core.drawThing(tile)
    )
  }
}
export const tile = new Tile()
export const table = new Table()
table.moves = 0
table.rank = 1
window.slowTable = table
if (!core.isCarryingOver) table.start()
`

/**
 * A card game, as compiled spell draws it:
 * - a card's `draw()` chooses its face by an `if` (read OUTSIDE its live values)
 * - its rank is a live value
 * - the pile draws its cards with `drawItems()`
 * - one card can't draw
 * - Drawn with Solid's own `h()`, from `@spell/core`, in the page's spellings (`class`, `colspan`),
 *   as the javascript writer writes them (epic `output-targets` P20).
 *   `draw()` returns `h()`'s thunk:  the error boundary makes it.
 */
const CARDS = `
import { core, Thing, List, App, h } from "@spell/core"
export class Card extends Thing {
  get rank() { return this.getProp('rank') }
  set rank(value) { this.setProp('rank', value) }
  get isFaceDown() { return this.getProp('isFaceDown') }
  set isFaceDown(value) { this.setProp('isFaceDown', value) }
  draw() {
    if (this.isFaceDown) return h("div", { class: "card back" })
    return h("div", { class: () => "card " + this.rank }, () => this.rank)
  }
}
export class Joker extends Card {
  draw() { throw new Error("no face") }
}
export class Pile extends List {}
export class Game extends App {
  draw() {
    return h("table",
      h("tr",
        h("td", { colspan: "2", class: "pile" }, () => core.drawThing(this.pile))
      )
    )
  }
}
export let ace = new Card({ rank: "A" })
export let king = new Card({ rank: "K", isFaceDown: true })
export let joker = new Joker({ rank: "J" })
export let game = new Game()
game.pile = new Pile()
game.pile.add(ace, king, joker)
game.start()
globalThis.cardGame = { ace, king, game, Card }
`

/**
 * A tile that's a view, with an element class of its own handed to the page,
 * as compiled TypeScript does (epic `drawable-thing` P10).
 * - `TileElement`, from `@spell/elements`, with a method of its own
 * - Plain javascript, so no decorators:  its vocabulary and sheet are the page's, as for a bare element.
 */
const HANDED = `
import { core, App, View, h } from "@spell/core"
import { SpellElement } from "@spell/elements"
export class Tile extends View {
  static elementTag = core.defineElement(this, "Handed")
  get label() { return this.getProp('label') }
  set label(value) { this.setProp('label', value) }
  tap() { return "tapped " + this.label }
  poke() { return "poked " + this.label }
  draw() { return h("span", { class: "tile" }, () => this.label) }
}
export class TileElement extends SpellElement {
  tap() { return "tapped by its element:  " + this.currentThing?.label }
}
core.useElement(Tile, TileElement)
export class Board extends App {
  draw() { return h("div", { class: "board" }, () => core.drawThing(tile)) }
}
export let tile = new Tile({ label: "A" })
export let board = new Board()
board.start()
`

/** What `CARDS` leaves on `globalThis`, for a test to play with. */
type CardGame = {
  ace: { rank: string; isFaceDown: boolean }
  king: { rank: string; isFaceDown: boolean }
  game: { pile: { add(...cards: unknown[]): void; removeItem(oneIndex: number): void } }
  Card: new (props: Record<string, unknown>) => { rank: string }
}

/** Undo for each test:  unmount, remove. */
const cleanups: (() => void)[] = []

afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup()
})

describe("<SpellAppRunner>", () => {
  test("runs a program into its app root, with a toolbar naming it", async () => {
    const host = await mount(source(COUNTER))
    const button = await waitFor(() => host.querySelector<HTMLButtonElement>(".SpellAppApp .App button.count"))
    expect(button.textContent).toBe("Count: 1")
    expect(host.querySelector(".SpellAppApp")!.classList.contains("hidden")).toBe(false)
    expect(host.querySelector(".SpellAppToolbar ui-item[kind=header]")!.textContent).toBe("Counter")
  })

  test("the Thing Explorer follows the program's things, live", async () => {
    const host = await mount(source(COUNTER), { debug: "things" })
    const button = await waitFor(() => host.querySelector<HTMLButtonElement>("button.count"))
    // its one top-level thing, selected
    ;(await waitFor(() => host.querySelector<HTMLElement>(".ThingTreeNode"))).click()
    flush()
    expect(await waitFor(() => valueOf(host, "count"))).toBe("1")

    button.click()
    await waitFor(() => valueOf(host, "count") === "2")
    expect(button.textContent).toBe("Count: 2")
  })

  test("the Thing Explorer shows a thing's members in spell's words, from the program's words file", async () => {
    const words = `export const words = { lang: "en", types: { Counter: { count: "the count" } } }`
    const wordsUrl = `data:text/javascript,${encodeURIComponent(words)}`
    const host = await mount({ ...source(COUNTER), wordsUrl }, { debug: "things" })
    ;(await waitFor(() => host.querySelector<HTMLElement>(".ThingTreeNode"))).click()
    flush()
    expect(await waitFor(() => valueOf(host, "the count"))).toBe("1")
  })

  test("the debug pane:  toggled by Debug, its tabs switch, the console shows what was printed", async () => {
    const host = await mount(source(COUNTER))
    await waitFor(() => host.querySelector("button.count"))
    expect(host.querySelector(".RunnerSplitBottom")).toBeNull()

    host.querySelector<HTMLElement>(".SpellAppToolbar ui-item.debug")!.click()
    flush()
    const tabs = await waitFor(() =>
      host.querySelectorAll<HTMLElement>(".RunnerSplitBottom .RunnerPaneToolbar ui-item")
    )
    // no scope pack:  no Type Explorer
    expect([...tabs].map((tab) => tab.dataset.tab)).toEqual(["things", "console"])
    expect(host.querySelector(".RunnerSplitBottom .ThingExplorer")).not.toBeNull()

    tabs[1]!.click()
    flush()
    expect(await waitFor(() => host.querySelector(".RunnerSplitBottom .RunnerConsole")?.textContent)).toContain(
      "started"
    )
    expect(tabs[1]!.hasAttribute("selected")).toBe(true)
  })

  test("a program with no app:  its console on top, the app root hidden but kept", async () => {
    const host = await mount(source(PRINTER))
    const output = await waitFor(() => host.querySelector(".RunnerSplitTop > .RunnerPane .RunnerConsole"))
    await waitFor(() => output.textContent?.includes("hello from a program"))
    expect(host.querySelector(".SpellAppApp")!.classList.contains("hidden")).toBe(true)
    expect(host.querySelector(".SpellAppApp > .App")).not.toBeNull()
  })

  test("an app started after the run finished shows once it draws", async () => {
    const host = await mount(source(LATE))
    await waitFor(() => host.querySelector(".SpellAppApp.hidden"))
    await waitFor(() => host.querySelector(".SpellAppApp .late"))
    await waitFor(() => !host.querySelector(".SpellAppApp")!.classList.contains("hidden"))
  })

  test("a program that throws:  its error in the toolbar", async () => {
    const host = await mount(source(`throw new Error("oops")`))
    const error = await waitFor(() => host.querySelector(".SpellAppToolbar ui-item.error"))
    expect(error.textContent).toBe("oops")
  })

  test("a recompile keeps the program's things:  a counter keeps its count;  restart starts afresh (P16)", async () => {
    let controls: SpellAppControls | undefined
    const { host, setSource } = await mountSettable(source(COUNTER), (it) => (controls = it))
    ;(await waitFor(() => host.querySelector<HTMLButtonElement>("button.count"))).click()
    await waitFor(() => host.querySelector("button.count")?.textContent === "Count: 2")

    // edited:  a new label, and its start still sets the count to 1
    setSource(source(COUNTER.replace('"Count: "', '"Clicks: "')))
    await waitFor(() => host.querySelector("button.count")?.textContent === "Clicks: 2")

    controls!.restart()
    await waitFor(() => host.querySelector("button.count")?.textContent === "Clicks: 1")
  })

  test("restart runs it afresh;  a new source runs that", async () => {
    let controls: SpellAppControls | undefined
    const [first] = [source(COUNTER)]
    const { host, setSource } = await mountSettable(first, (it) => (controls = it))
    const button = await waitFor(() => host.querySelector<HTMLButtonElement>("button.count"))
    button.click()
    await waitFor(() => host.querySelector("button.count")?.textContent === "Count: 2")

    controls!.restart()
    await waitFor(() => host.querySelector("button.count")?.textContent === "Count: 1")

    setSource(source(PRINTER, "Printer"))
    await waitFor(() =>
      host.querySelector(".RunnerSplitTop > .RunnerPane .RunnerConsole")?.textContent?.includes("hello")
    )
    expect(host.querySelector(".SpellAppToolbar ui-item[kind=header]")!.textContent).toBe("Printer")
  })
})

describe("compiled spell draws with Solid", () => {
  /** The cards on the page, in order, by class name. */
  const cardsIn = (host: HTMLElement) => [...host.querySelectorAll<HTMLElement>(".pile .card, .pile .spell-draw-error")]

  test("a live value updates its own node;  an `if` in `draw()` re-draws that card alone", async () => {
    const host = await mount(source(CARDS, "Game"))
    await waitFor(() => cardsIn(host).length === 3)
    const { ace, king } = (globalThis as unknown as { cardGame: CardGame }).cardGame
    const [aceNode, kingNode] = cardsIn(host)
    expect(aceNode!.className).toBe("card A")
    expect(kingNode!.className).toBe("card back")

    ace.rank = "2"
    await waitFor(() => aceNode!.textContent === "2")
    expect(cardsIn(host)[0]).toBe(aceNode)
    expect(aceNode!.className).toBe("card 2")

    king.isFaceDown = false
    await waitFor(() => cardsIn(host)[1]!.textContent === "K")
    expect(cardsIn(host)[0]).toBe(aceNode)
    expect(cardsIn(host)[1]).not.toBe(kingNode)
  })

  test("a list keeps each item's node:  one added or removed changes only its own", async () => {
    const host = await mount(source(CARDS, "Game"))
    await waitFor(() => cardsIn(host).length === 3)
    const { game, Card } = (globalThis as unknown as { cardGame: CardGame }).cardGame
    const [aceNode, , jokerNode] = cardsIn(host)

    game.pile.add(new Card({ rank: "Q" }))
    await waitFor(() => cardsIn(host).length === 4)
    expect(cardsIn(host)[0]).toBe(aceNode)
    expect(cardsIn(host)[3]!.textContent).toBe("Q")

    game.pile.removeItem(1) // the ace
    await waitFor(() => cardsIn(host).length === 3)
    expect(cardsIn(host)[1]).toBe(jokerNode)
  })

  test("an empty list draws its placeholder;  a card in, it goes, and the card keeps its node", async () => {
    const program = CARDS.replace(
      "export class Pile extends List {}",
      'export class Pile extends List {\n  drawItsPlaceholder() { return h("div", { class: "card placeholder" }) }\n}'
    ).replace("game.pile.add(ace, king, joker)", "")
    const host = await mount(source(program, "Game"))
    await waitFor(() => cardsIn(host).length === 1)
    expect(cardsIn(host)[0]!.classList.contains("placeholder")).toBe(true)
    const { game, Card } = (globalThis as unknown as { cardGame: CardGame }).cardGame
    game.pile.add(new Card({ rank: "Q" }))
    await waitFor(() => cardsIn(host).length === 1 && !cardsIn(host)[0]!.classList.contains("placeholder"))
    const queenNode = cardsIn(host)[0]
    game.pile.add(new Card({ rank: "K" }))
    await waitFor(() => cardsIn(host).length === 2)
    expect(cardsIn(host)[0]).toBe(queenNode)
  })

  test("a thing that can't draw shows a stand-in, says so once, and sends `ui-error`;  the rest draws", async () => {
    const errors: unknown[] = []
    const onError = (event: Event) => errors.push((event as CustomEvent<{ error: unknown }>).detail.error)
    document.addEventListener("ui-error", onError)
    cleanups.push(() => document.removeEventListener("ui-error", onError))
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {})
    cleanups.push(() => quiet.mockRestore())

    const host = await mount(source(CARDS, "Game"))
    await waitFor(() => cardsIn(host).length === 3)
    const standIn = cardsIn(host)[2]!
    expect(standIn.classList.contains("spell-draw-error")).toBe(true)
    expect(standIn.textContent).toBe("⚠ Joker can't draw")
    expect(standIn.title).toBe("no face")
    expect((errors[0] as Error).message).toBe("no face")
    expect(cardsIn(host)[0]!.textContent).toBe("A")
  })

  test('a getter that waits:  a "…" in its spot, its view held whole behind a spinner, the rest drawn;  later changes fill in (epic `language` P12)', async () => {
    const host = await mount(source(SLOW_VALUES, "Table"))
    const page = window as unknown as {
      slowTable: { moves: number; rank: number }
      answerSlow(name: string, value: unknown): void
    }
    const total = () => host.querySelector(".total")?.textContent
    const tileElement = () => host.querySelector("test-project-tile")
    // a view held whole shows Spell UI's spinner, a value a "…" (epic `old-console-redo` T35)
    const tileWaits = () => !!tileElement()!.shadowRoot!.querySelector("ui-loader")
    await waitFor(() => total() === "…" && !!tileElement())
    expect(tileWaits()).toBe(true)
    expect(host.querySelector(".moves")!.textContent).toBe("0")

    // each fills in when its own answer lands
    page.answerSlow("total", 10)
    await waitFor(() => total() === "11")
    expect(tileWaits()).toBe(true)
    page.answerSlow("face", "a")
    await waitFor(() => tileElement()!.shadowRoot!.querySelector(".tile")?.textContent === "A")

    // a later change:  the rest moves on, the old value staying until the new one lands
    page.slowTable.rank = 5
    page.slowTable.moves = 1
    await waitFor(() => host.querySelector(".moves")!.textContent === "1")
    expect(total()).toBe("11")
    page.answerSlow("total", 10)
    await waitFor(() => total() === "15")
  })

  test("`notify` shows a toast, on the page's Spell UI", async () => {
    await mount(source(`import { core } from "@spell/core"\ncore.notify("hello from spell")`, "Notifier"))
    const toast = await waitFor(() =>
      [...document.querySelectorAll("ui-toast")].find((it) => it.getAttribute("message") === "hello from spell")
    )
    cleanups.push(() => toast.remove())
  })

  test("the `Todos - Form Based` example:  a form bound to the app, a row per task, Add Task adds one", async () => {
    const host = await mount(source(await fixtureCompiled("todos-form-based"), "Todos"))
    const titles = () =>
      [...host.querySelectorAll<HTMLElement & { value: string }>("ui-repeat ui-input[name=title]")].map(
        (input) => input.value
      )
    await waitFor(() => titles().length === 3)
    expect(titles()).toEqual(["Create todos app", "Teach it to draw", "Test app"])
    const done = [...host.querySelectorAll<HTMLElement & { selected: boolean }>("ui-repeat ui-checkbox")]
    expect(done.map((checkbox) => checkbox.selected)).toEqual([true, false, false])
    expect(host.querySelector(".spell-draw-error")).toBeNull()

    const newTask = host.querySelector<HTMLElement & { value: string }>("ui-input[name=newTaskName]")!
    const add = [...host.querySelectorAll<HTMLElement & { disabled: boolean }>("ui-button")].find(
      (button) => button.textContent === "Add Task"
    )!
    expect(add.disabled).toBe(true)
    newTask.value = "Ship it"
    newTask.dispatchEvent(new Event("input", { bubbles: true, composed: true }))
    await waitFor(() => !add.disabled)
    add.click()
    await waitFor(() => titles()[3] === "Ship it")
  })

  test("an action the program's top level calls, not waiting, is no undo step:  its whole opening can't be undone (epic `language` J180)", async () => {
    const program = `
import { core, Thing } from "@spell/core"
export class Card extends Thing {
  static {
    this.declareProp("faceUp", { type: "choice" })
  }
  get faceUp() { return this.getProp("faceUp") }
  set faceUp(faceUp) { this.setProp("faceUp", faceUp) }
  turnOver() { this.faceUp = !this.faceUp }
  static {
    this.declareAction("turnOver", { undoneAs: "Turn Card" })
  }
}
export const card = new Card()
card.turnOver()
`
    await mount(source(program, "Turned"))
    await waitFor(() => topLevelNames().includes("card"))
    const card = testCore!.things.topLevel().find(({ name }) => name === "card")!.thing as unknown as {
      faceUp: boolean
      turnOver(): void
    }
    const steps = () => testCore!.RUNTIME.history.steps.map((step) => step.title)
    expect([card.faceUp, steps()]).toEqual([true, []])
    // once it's open, a move is a step as before
    card.turnOver()
    expect([card.faceUp, steps()]).toEqual([false, ["Turn Card"]])
  })

  test("the `Solitaire` example:  each pile and card its own element, laid out by its styles.css;  a click still plays", async () => {
    const host = await mount(await solitaireSource())
    type Element = HTMLElement & { ready: Promise<void> }
    const cards = () => [...host.querySelectorAll<Element>("test-project-card")]
    await waitFor(() => cards().length === 52)
    await ElementFixture.settle(host)
    expect(host.querySelector(".spell-draw-error")).toBeNull()
    // each pile holds its cards' elements, shown through its frame's place for them, a <slot> on the page
    const columns = () => [...host.querySelectorAll<Element>("test-project-column")]
    // dealt with a pause between cards:  wait for the last
    await waitFor(() => columns()[6]?.children.length === 7, 10_000)
    await ElementFixture.settle(host)
    expect(columns().map((pile) => pile.children.length)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(columns()[0]!.shadowRoot!.querySelector("slot")).not.toBeNull()
    // styles.css lays them out (outline-spell P27):  a column is vertical, each card a step below the one before,
    // and every card as wide as its pile, inside its cell's gutters
    const column = columns()[6]!
    // once the deal's cards have glided into place
    await Promise.all([...column.children].flatMap((card) => card.getAnimations().map((glide) => glide.finished)))
    const tops = [...column.children].map((card) => card.getBoundingClientRect().top)
    for (const [index, top] of tops.entries()) if (index) expect(top).toBeGreaterThan(tops[index - 1]!)
    const widthOf = (element: globalThis.Element) => Math.round(element.getBoundingClientRect().width)
    const { paddingLeft, paddingRight } = getComputedStyle(column)
    const inside = column.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight)
    expect(widthOf(column.lastElementChild!)).toBe(Math.round(inside))
    // ... numbered by their pile, for that:  --index from 0, the pile's --count
    expect((column.lastElementChild as HTMLElement).style.getPropertyValue("--index")).toBe("6")
    expect(column.style.getPropertyValue("--count")).toBe("7")
    // a stacked pile's cards sit on each other
    const stock = host.querySelector<Element>("test-project-stock-pile")!
    expect(stock.getAttribute("layout")).toBe("stacked")
    expect(getComputedStyle(stock.lastElementChild!).position).toBe("absolute")

    // each card shows its thing's rank, suit and direction as attributes, for the inspector (P13)
    for (const card of cards()) {
      expect(card.getAttribute("direction")).toMatch(/^(up|down)$/)
      expect(card.getAttribute("suit")).toMatch(/^(clubs|diamonds|hearts|spades)$/)
    }
    // each pile drawn by its tag, `<column "C1"/>`:  its id, its member's name (Owen, 2026-11-12);
    // in the order Solitaire.spell draws them, which needn't be by name
    expect(
      columns()
        .map((pile) => pile.id)
        .toSorted()
    ).toEqual(["C1", "C2", "C3", "C4", "C5", "C6", "C7"])
    // ... and the pile holding it, as that pile's reference (P18):  each column's cards say so
    expect(columns().map((pile) => [...pile.children].map((card) => card.getAttribute("pile")))).toEqual(
      columns().map((pile, index) => Array<string>(index + 1).fill(`Column#${pile.id}`))
    )
    expect(stock.lastElementChild!.getAttribute("pile")).toBe("StockPile#stock")
    // ... and each element is named after its thing, by its id (J43):  the inspector says which card it is
    expect(stock.id).toBe("stock")
    for (const card of cards()) expect(card.id).toBe(`${card.getAttribute("rank")}-of-${card.getAttribute("suit")}`)

    // the deal ends by playing the stock's top card onto the discards
    const discards = () => host.querySelector("test-project-discard-pile")!.children.length
    await waitFor(() => discards() === 1)
    const played = stock.lastElementChild as HTMLElement
    expect(played.getAttribute("direction")).toBe("down")
    // a click on the card, face down:  its back, which the card's own click handler plays
    played.shadowRoot!.querySelector<HTMLElement>("[part=back]")!.click()
    await waitFor(() => discards() > 1)
    // ... and they follow as the game plays:  the card played from the stock is face up, on the discards
    // - the discards draw an element of their own for it:  the stock's is let go as it leaves (epic `solid-2-final` I34)
    const moved = () => host.querySelector(`test-project-discard-pile > [id="${played.id}"]`)
    await waitFor(() => moved()?.getAttribute("direction") === "up")
    await waitFor(() => moved()?.getAttribute("pile") === "DiscardPile#discard-pile")
  })

  test("a `Solitaire` move re-runs no more than it did:  the stock's card onto the discards, about 110 computations", async () => {
    const host = await mount(await solitaireSource())
    await waitFor(() => dealtAndPlayed(host), 10_000)
    await ElementFixture.settle(host)
    const discards = () => host.querySelector("test-project-discard-pile")!.children.length
    const card = host.querySelector("test-project-stock-pile")!.lastElementChild as HTMLElement
    // measured 109 to 110 (2026-11-26, Solid 2.0.4):  a change that makes every move re-run more fails here
    await SolidDiagnostics.expectRerunBudget(async () => {
      card.shadowRoot!.querySelector<HTMLElement>("[part=back]")!.click()
      await waitFor(() => discards() > 1)
      await ElementFixture.settle(host)
    }, MOVE_RERUNS)
  })

  describe("a card dragged in Solitaire, and in Solitario, sends the page its drag events (epic `language` I171)", () => {
    /** Drag `card` over `target` with the pointer, as a mouse does, and let go there. */
    async function dragTo(card: HTMLElement, target: HTMLElement) {
      const middle = (element: HTMLElement) => {
        const box = element.getBoundingClientRect()
        return { clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 }
      }
      const send = (on: EventTarget, type: string, at: { clientX: number; clientY: number }) =>
        on.dispatchEvent(
          new PointerEvent(type, { bubbles: true, composed: true, pointerId: 7, pointerType: "mouse", ...at })
        )
      const [from, to] = [middle(card), middle(target)]
      send(card, "pointerdown", from)
      for (const step of [0.25, 0.5, 0.75, 1]) {
        send(window, "pointermove", {
          clientX: from.clientX + (to.clientX - from.clientX) * step,
          clientY: from.clientY + (to.clientY - from.clientY) * step
        })
      }
      send(window, "pointerup", to)
      await ElementFixture.settle(document.body)
    }

    /** Run `source`, deal, drag the discards' top card over the first column:  the events `host` heard, in order. */
    async function dragInto(source: SpellAppSource, tags: { column: string; discards: string }, names: string[]) {
      const host = await mount(source)
      await waitFor(
        () =>
          host.querySelectorAll(tags.column)[6]?.children.length === 7 &&
          host.querySelector(tags.discards)?.children.length === 1,
        10_000
      )
      await ElementFixture.settle(host)
      const heard: Array<{ type: string; thing?: unknown; list?: unknown }> = []
      const listen = (event: Event) => heard.push({ type: event.type, ...(event as CustomEvent).detail })
      for (const name of names) host.addEventListener(name, listen)
      const card = host.querySelector(tags.discards)!.lastElementChild as HTMLElement
      const column = host.querySelector<HTMLElement>(tags.column)!
      await dragTo(card, column)
      for (const name of names) host.removeEventListener(name, listen)
      return { heard, column }
    }

    test("Solitaire:  ui-dragged-over as the card comes over a column, then ui-dropped or ui-dragged-out, the card and the column in each", async () => {
      const names = ["ui-dragged-over", "ui-dragged-out", "ui-dropped"]
      const { heard } = await dragInto(
        await solitaireSource(),
        { column: "test-project-column", discards: "test-project-discard-pile" },
        names
      )
      expect(heard[0]?.type).toBe("ui-dragged-over")
      // the column takes it, or not, by Solitaire's own rule:  either way the page hears which
      expect(["ui-dropped", "ui-dragged-out"]).toContain(heard.at(-1)?.type)
      // the same card in each, and a pile:  on its way it may cross another pile, which hears it too
      expect(new Set(heard.map((each) => each.thing)).size).toBe(1)
      for (const each of heard) expect(each.list).toBeDefined()
    })

    test("Solitario, in Spanish:  the same events by their Spanish names", async () => {
      const program = await snapshotText("Solitario", "Solitario.snapshot.js")
      const words = (await import(
        /* @vite-ignore */ new URL("../../spell/__examples__/Solitario/Solitario.es.snapshot.js", import.meta.url)
          .pathname
      )) as { words: SpellAppSource["words"] }
      const names = ["arrastrado-sobre", "arrastrado-fuera", "soltado", "ui-dragged-over", "ui-dropped"]
      const { heard } = await dragInto(
        { ...source(program, "Solitario"), words: words.words },
        { column: "test-project-columna", discards: "test-project-pila-de-descartes" },
        names
      )
      expect(heard[0]?.type).toBe("arrastrado-sobre")
      expect(["soltado", "arrastrado-fuera"]).toContain(heard.at(-1)?.type)
      expect(heard.some((each) => each.type.startsWith("ui-"))).toBe(false)
    })
  })

  test('a viewable list\'s frame:  its cards in its <children/>, a child written in="header" in its <children name="header"/>', async () => {
    const host = await mount(source(CARD_TABLE, "Table"))
    type Element = HTMLElement & { ready: Promise<void> }
    const piles = () => [...host.querySelectorAll<Element>("test-project-pile")]
    await waitFor(() => piles().length === 2 && piles().every((pile) => pile.shadowRoot?.querySelector(".pile")))
    await ElementFixture.settle(host)
    expect(host.querySelector(".spell-draw-error")).toBeNull()
    const [drawn, byHand] = piles()
    // the pile spell drew:  its cards are its children, shown through the unnamed slot
    const cards = [...drawn!.children]
    expect(cards.map((card) => card.localName)).toEqual(["test-project-card", "test-project-card"])
    for (const card of cards) expect(card.assignedSlot?.name).toBe("")
    // the pile written by hand:  its <h3 in="header"> is written slot="header", and shows in the header place
    const header = byHand!.querySelector("h3")!
    expect(header.getAttribute("slot")).toBe("header")
    expect(header.assignedSlot?.name).toBe("header")
    expect(header.assignedSlot?.parentElement?.className).toBe("header")
  })

  test("a view's slot:  its own drawing until the page fills it, slot=, for that one element (epic `elemental-spell` P27)", async () => {
    const host = await mount(source(BOXES, "Table"))
    const boxes = () => [...host.querySelectorAll<HTMLElement>("test-project-box, test-project-fancy-box")]
    await waitFor(() => boxes().length === 3 && boxes().every((box) => box.shadowRoot?.querySelector(".box")))
    await ElementFixture.settle(host)
    expect(host.querySelector(".spell-draw-error")).toBeNull()
    const [plain, fancy, byHand] = boxes()
    const lidOf = (box: HTMLElement) => box.shadowRoot!.querySelector<HTMLSlotElement>("slot[name=lid]")!
    // unfilled:  the slot shows its own drawing, which still styles as ::part(lid)
    expect(lidOf(plain!).assignedNodes()).toEqual([])
    expect(lidOf(plain!).querySelector("[part=lid]")!.textContent).toBe("plain lid")
    // a box built on it draws the slot again:  its own drawing, in the same slot
    expect(fancy!.localName).toBe("test-project-fancy-box")
    expect(lidOf(fancy!).querySelector("[part=lid]")!.textContent).toBe("fancy lid")
    // filled from outside:  what the page put in it takes its place, for that box alone
    const filling = byHand!.querySelector("i")!
    expect(filling.assignedSlot).toBe(lidOf(byHand!))
    expect(lidOf(byHand!).assignedElements()).toEqual([filling])
  })

  test("an element class the program hands over, from `@spell/elements`:  the page defines its tag on it (P10)", async () => {
    const host = await mount(source(HANDED, "Board"))
    type TileElement = HTMLElement & { tap(): string; poke(): string }
    const tile = await waitFor(() => host.querySelector<TileElement>("handed-tile"))
    await ElementFixture.settle(host)
    await waitFor(() => tile.shadowRoot?.querySelector(".tile")?.textContent === "A")
    expect(host.querySelector(".spell-draw-error")).toBeNull()
    // its own method, and the tile's other one, through the tile
    expect(tile.tap()).toBe("tapped by its element:  A")
    expect(tile.poke()).toBe("poked A")
  })

  test("`Solitaire` run again, edited, on the same page:  its tags stay, its new piles draw the new way", async () => {
    const solitaire = await solitaireSource()
    const first = await mount(solitaire)
    await waitFor(() => first.querySelectorAll("test-project-card").length === 52)
    // its deal done first:  this file's runners share one core, and two deals at once would share its flags for what's
    // running (`restart the game`, `turn over the next card`), so one game's play would block the other's (debut I52)
    await waitFor(() => dealtAndPlayed(first), 10_000)
    const defined = customElements.get("test-project-foundation")
    // what an empty foundation shows, edited:  a placeholder of another kind
    const edited = solitaire.compiled!.replace(PLACEHOLDER, EDITED_PLACEHOLDER)
    expect(edited).not.toBe(solitaire.compiled)
    const second = await mount({ ...solitaire, compiled: edited })
    await waitFor(() => second.querySelectorAll("test-project-card").length === 52)
    await ElementFixture.settle(second)
    expect(second.querySelector(".spell-draw-error")).toBeNull()
    // one tag per type:  defined once, its elements drawing the latest program
    expect(customElements.get("test-project-foundation")).toBe(defined)
    const placeholders = (host: HTMLElement) =>
      [...host.querySelectorAll("test-project-foundation")].map((pile) => pile.shadowRoot?.querySelector("[part]"))
    // the new program's foundations draw the edit;  the old program's keep drawing their own things
    expect(placeholders(second).map((place) => place?.getAttribute("part"))).toEqual(Array(4).fill("edited"))
    expect(placeholders(first).map((place) => place?.getAttribute("part"))).toEqual(Array(4).fill("placeholder"))
    // and its deal done too, before the next test's program starts on the same core
    await waitFor(() => dealtAndPlayed(second), 10_000)
  })

  test("the counter app counted, then its counter library recompiled to draw differently:  the same count, drawn the new way (P16)", async () => {
    const { host, setSource } = await mountSettable(await counterAppSource())
    const button = () => counterButton(host)
    // drawn, and its run finished:  its things are the runtime's, to carry over
    await waitFor(() => button()?.textContent === "Count: 0" && topLevelNames().includes("tally"), 10_000)
    await ElementFixture.settle(host)
    // counted:  two clicks
    button()!.click()
    button()!.click()
    await waitFor(() => button()?.textContent === "Count: 2")
    expect(consoleText()).toContain("test the imported counter")
    expect(consoleText()).toContain("test counting")

    // the counter library's drawing, edited:  a new label
    // (Solitaire imported a card library until epic `spanish` P21, and showed the game kept, drawn the new way;
    //  an edit to the counter app's own file would start afresh (P17, below), as that file starts the app)
    // what the console held:  an edit taken as it runs (epic `editor`, Live Edit Everywhere) leaves it as it was
    const printedBefore = consoleText()
    let asked = false
    const edited = await counterAppSource((counter) => counter.replace("`Count: ", "`Clicks: "))
    setSource({ ...edited, importUrl: (id) => ((asked = true), edited.importUrl!(id)) })
    await waitFor(() => asked, 10_000)
    // the same count, drawn the new way:  the counter carried over
    await waitFor(() => button()?.textContent === "Clicks: 2", 10_000)
    await ElementFixture.settle(host)
    expect(host.querySelector(".spell-draw-error")).toBeNull()
    // neither the app's tests nor the library's run again:  the same program, its things kept
    const printed = consoleText().replace(printedBefore, "")
    expect(printed).not.toContain("test the imported counter")
    expect(printed).not.toContain("test counting")
  })

  test("`Solitaire`'s clicks during its deal wait their turn, and the board stays whole (epic `language`, Q6)", async () => {
    const { host } = await mountSettable(await solitaireSource())
    const columns = () => [...host.querySelectorAll<HTMLElement>("test-project-column")]
    const stock = () => host.querySelector<HTMLElement>("test-project-stock-pile")!
    const discards = () => host.querySelector<HTMLElement>("test-project-discard-pile")!
    await waitFor(() => (host.querySelector("test-project-stock-pile")?.children.length ?? 0) > 0)
    // mid-deal:  three clicks on the stock's card, each a person's, the last one kept
    for (let click = 0; click < 3; click++) {
      const card = stock().lastElementChild as HTMLElement
      card.shadowRoot?.querySelector<HTMLElement>("[part=back]")?.click()
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    await waitFor(() => columns()[6]?.children.length === 7 && discards().children.length >= 1, 10_000)
    await ElementFixture.settle(host)
    expect(columns().map((pile) => pile.children.length)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(consoleTextBesidesSounds()).not.toContain("failed")
  })

  test('`Solitaire`\'s "you won" modal:  New game deals again, then closes it (epic `language` T155)', async () => {
    const host = await mount(await solitaireSource())
    const columns = () => [...host.querySelectorAll<HTMLElement>("test-project-column")]
    const stock = () => host.querySelector<HTMLElement>("test-project-stock-pile")!
    const discards = () => host.querySelector<HTMLElement>("test-project-discard-pile")!
    await waitFor(() => columns()[6]?.children.length === 7 && discards().children.length === 1, 10_000)
    await ElementFixture.settle(host)
    // a card played from the stock, so a new deal shows:  the discards back to one card
    ;(stock().lastElementChild as HTMLElement).shadowRoot!.querySelector<HTMLElement>("[part=back]")!.click()
    await waitFor(() => discards().children.length === 2)
    // the modal, shown as `show "you won"` shows it
    const modal = host.querySelector("#you-won") as HTMLElement & { visible: boolean; ready: Promise<void> }
    await modal.ready
    modal.visible = true
    const newGame = [...modal.querySelectorAll<HTMLElement & { ready: Promise<void> }>("ui-button")].find(
      (button) => button.textContent === "New game"
    )!
    await newGame.ready
    newGame.shadowRoot!.querySelector("button")!.click()
    // it deals, then closes:  open while the cards go back
    expect(modal.visible).toBe(true)
    await waitFor(() => !modal.visible, 10_000)
    expect(discards().children.length).toBe(1)
    expect(columns().map((pile) => pile.children.length)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(consoleTextBesidesSounds()).not.toContain("failed")
  })

  test("`Solitaire` played, then a line at its top level edited, in a runner with no way to say Restart:  the game's kept (epic `editor`)", async () => {
    const solitaire = await solitaireSource()
    const { host, setSource } = await mountSettable(solitaire)
    type Element = HTMLElement & { ready: Promise<void> }
    const columns = () => [...host.querySelectorAll<Element>("test-project-column")]
    const stock = () => host.querySelector<Element>("test-project-stock-pile")!
    const discards = () => host.querySelector<Element>("test-project-discard-pile")!
    // dealt, and the deal's own turn of the next card done:  a click while it runs would wait its turn
    await waitFor(() => columns()[6]?.children.length === 7 && discards().children.length === 1, 10_000)
    await ElementFixture.settle(host)
    ;(stock().lastElementChild as HTMLElement).shadowRoot!.querySelector<HTMLElement>("[part=back]")!.click()
    await waitFor(() => discards().children.length === 2)
    expect(consoleText()).toContain("test the moves")

    // Solitaire's own file, which makes the app:  a new line at its top level, a new score to start from
    const edited = solitaire.compiled!.replace(
      "export const solitaire = new Solitaire()\n",
      "export const solitaire = new Solitaire()\nsolitaire.score = 1\n"
    )
    expect(edited).not.toBe(solitaire.compiled)
    setSource({ ...solitaire, compiled: edited })
    // nothing in it says `start`, so nothing's changed how it starts:  carried over, and not dealt again
    await waitFor(() => consoleText().includes("Kept solitaire"))
    await waitFor(() => discards().children.length === 2)
  })

  test("`Solitaire` deals card by card:  its pauses let the screen catch up, so the frames climb through the deal (epic `solid-2-final` J100)", async () => {
    const host = await mount(await solitaireSource())
    const dealt = () =>
      [...host.querySelectorAll("test-project-column")].reduce((count, column) => count + column.children.length, 0)
    // what each frame showed, while it deals
    const frames = new Set<number>()
    let watching = true
    const watch = () => {
      frames.add(dealt())
      if (watching) requestAnimationFrame(watch)
    }
    requestAnimationFrame(watch)
    await waitFor(() => dealtAndPlayed(host), 10_000)
    watching = false
    // each pause inside the deal shows what it dealt so far:  many frames between the empty board and the dealt one,
    // not 0, 1, then 28 at once as when the whole deal was held (P27)
    const between = [...frames].filter((count) => count > 1 && count < 28)
    expect(between.length).toBeGreaterThan(10)
    expect(frames.has(28)).toBe(true)
  })

  test("an edit with its app on the page runs nothing again:  its tests, its app's start, a print (epic `editor`)", async () => {
    let controls: SpellAppControls | undefined
    const { host, setSource } = await mountSettable(source(TESTED_COUNTER), (it) => (controls = it))
    ;(await waitFor(() => host.querySelector<HTMLButtonElement>("button.count"))).click()
    await waitFor(() => host.querySelector("button.count")?.textContent === "Count: 2")
    expect(consoleText()).toContain("testing the counter")

    // edited:  a new label
    setSource(source(TESTED_COUNTER.replace('"Count: "', '"Clicks: "')))
    await waitFor(() => host.querySelector("button.count")?.textContent === "Clicks: 2")
    const printed = consoleText()
    expect(printed.split("printed at the top")).toHaveLength(2)
    expect(printed.split("testing the counter")).toHaveLength(2)

    controls!.restart()
    await waitFor(() => host.querySelector("button.count")?.textContent === "Clicks: 1")
    expect(consoleText()).toContain("testing the counter")
  })

  test("an edit to one part of a drawing draws that part alone;  the rest keeps its elements (epic `notebook` P4)", async () => {
    const { host, setSource } = await mountSettable(source(PARTS, "Notes"))
    const two = await waitFor(() => host.querySelector<HTMLElement>("p.two"))
    const [section, one] = [host.querySelector("section.notes")!, host.querySelector("p.one")!]
    expect(two.textContent).toBe("Two")

    setSource(source(PARTS.replace('"Two"', '"Deux"'), "Notes"))
    await waitFor(() => host.querySelector("p.two")?.textContent === "Deux")
    expect(host.querySelector("section.notes")).toBe(section)
    expect(host.querySelector("p.one")).toBe(one)
    expect(host.querySelector("p.two")).not.toBe(two)
    expect([...section.children].map((each) => each.className)).toEqual(["one", "two"])

    // and again:  the part is found by its new code
    setSource(source(PARTS.replace('"Two"', '"Zwei"'), "Notes"))
    await waitFor(() => host.querySelector("p.two")?.textContent === "Zwei")
    expect(host.querySelector("p.one")).toBe(one)
  })

  test("a part moved:  it's kept, the same element, and what's around it draws again (epic `notebook` I6)", async () => {
    const { host, setSource } = await mountSettable(source(SECTIONS, "Notes"))
    const two = await waitFor(() => host.querySelector<HTMLElement>("p.two"))
    const [one, three] = [host.querySelector("p.one")!, host.querySelector("p.three")!]
    const [first, second] = [host.querySelector("section.first")!, host.querySelector("section.second")!]

    // `two` goes to the second section:  they draw again, the examples kept
    setSource(source(SECTIONS_MOVED, "Notes"))
    await waitFor(() => host.querySelector("section.second")?.contains(host.querySelector("p.two")))
    expect(host.querySelector("p.two")).toBe(two)
    expect(host.querySelector("p.one")).toBe(one)
    expect(host.querySelector("p.three")).toBe(three)
    expect([...host.querySelector("section.second")!.children].map((each) => each.className)).toEqual(["three", "two"])
    expect(host.querySelector("section.first")).not.toBe(first)
    expect(host.querySelector("section.second")).not.toBe(second)

    // a kept part still draws again alone:  it's found by its new code
    setSource(source(SECTIONS_MOVED.replace('"Three"', '"Trois"'), "Notes"))
    await waitFor(() => host.querySelector("p.three")?.textContent === "Trois")
    expect(host.querySelector("p.two")).toBe(two)
    expect(host.querySelector("p.one")).toBe(one)
  })

  test("a part kept stays live:  what it reads still draws it (epic `notebook` I6)", async () => {
    const { host, setSource } = await mountSettable(source(SECTIONS, "Notes"))
    const two = await waitFor(() => host.querySelector<HTMLElement>("p.two"))
    setSource(source(SECTIONS_MOVED, "Notes"))
    await waitFor(() => host.querySelector("section.second")?.contains(host.querySelector("p.two")))
    expect(host.querySelector("p.two")).toBe(two)
    expect(two.isConnected).toBe(true)
  })

  test("a thing that can't come over:  the program starts afresh as a whole, and the console says why (P17)", async () => {
    const { host, setSource } = await mountSettable(source(TESTED_COUNTER))
    ;(await waitFor(() => host.querySelector<HTMLButtonElement>("button.count"))).click()
    await waitFor(() => host.querySelector("button.count")?.textContent === "Count: 2")

    // the counter is a `Tally` now:  its type changed, and its start didn't
    setSource(source(TESTED_COUNTER.replace("class Counter", "class Tally").replace("new Counter", "new Tally")))
    await waitFor(() => consoleText().includes("Started afresh:  counter:  its type was Counter, now Tally."))
    await waitFor(() => host.querySelector("button.count")?.textContent === "Count: 1")
    const printed = consoleText()
    expect(printed).toContain("testing the counter")
    expect(printed.split("printed at the top")).toHaveLength(2)
  })

  test("`Todos - Form Based`:  ticking a task shows in the debug JSON;  Active / Completed show only those tasks", async () => {
    const host = await mount(source(await fixtureCompiled("todos-form-based"), "Todos"))
    const titles = () =>
      [...host.querySelectorAll<HTMLElement & { value: string }>("ui-repeat ui-input[name=title]")].map(
        (input) => input.value
      )
    const debugJSON = () => JSON.parse(host.querySelector("ui-form")!.shadowRoot!.querySelector("pre")!.textContent!)
    const menuItem = (text: string) =>
      [...host.querySelectorAll<HTMLElement>("ui-item")].find((item) => item.textContent === text)!
    await waitFor(() => titles().length === 3)
    // each object says its class;  a list shows its items (it was `"tasks": {}`)
    expect(debugJSON()["$type"]).toBe("TodosApp")
    expect(debugJSON().tasks).toEqual({
      $type: "List",
      $items: [
        { $type: "Task", title: "Create todos app", completed: true },
        { $type: "Task", title: "Teach it to draw", completed: false },
        { $type: "Task", title: "Test app", completed: false }
      ]
    })

    // a real click, on the checkbox as the person sees it
    await userEvent.click(host.querySelectorAll("ui-repeat ui-checkbox")[1]!)
    await waitFor(() => debugJSON().tasks["$items"][1].completed === true)

    menuItem("Active").click()
    // a row coming back is a new one:  its controls are bound as it joins the form
    await waitFor(() => titles().join() === "Test app")
    menuItem("Completed").click()
    await waitFor(() => titles().join() === "Create todos app,Teach it to draw")

    // a change from outside the form shows in the JSON too
    menuItem("Change name").click()
    await waitFor(() => debugJSON().tasks["$items"][0].title === "New title")
    menuItem("All").click()
    await waitFor(() => titles().length === 3)
  })
})

describe("<SpellAppRunner>'s waiting box, while the server makes its project ready (epic `editor` P45)", () => {
  /** The program's fetch, held until the test answers it:  a slow build on the server. */
  function slowBuild(): { answer: (response: Response) => void } {
    const realFetch = globalThis.fetch
    let answer!: (response: Response) => void
    const held = new Promise<Response>((resolve) => (answer = resolve))
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const url = String(input instanceof Request ? input.url : input)
      return url.includes("/slow/") ? held : realFetch(input, init)
    })
    cleanups.push(() => fetch.mockRestore())
    return { answer }
  }

  /** The page server's step, as the live client hands it on. */
  function serverSays(step: BuildStep["step"]) {
    dispatchEvent(new CustomEvent<BuildStep>(BUILD_STEP_PAGE_EVENT, { detail: { projectId: SLOW_PROJECT, step } }))
  }

  /** A program the server builds as it's asked for. */
  const slowSource: SpellAppSource = {
    name: "Counter",
    projectId: SLOW_PROJECT,
    compiledUrl: "/slow/Counter.spell.js",
    importUrl: (id) => `/nowhere/${id}`
  }

  /** The waiting box's words, `undefined` while there's none. */
  function waitingText(host: HTMLElement): string | undefined {
    return host.querySelector(".SpellAppWaiting")?.textContent?.trim()
  }

  test("shown after half a second, saying each step, naming the program:  loading, preparing as the server compiles;  gone once it runs", async () => {
    const { answer } = slowBuild()
    const host = await mount(slowSource)
    expect(waitingText(host)).toBeUndefined()
    expect(await waitFor(() => waitingText(host))).toBe("Loading Counter…")
    expect(host.querySelector(".SpellAppWaiting ui-loader")).not.toBeNull()
    serverSays("compiling")
    expect(await waitFor(() => waitingText(host) === "Preparing Counter…" && waitingText(host))).toBe(
      "Preparing Counter…"
    )
    serverSays("built")
    answer(new Response(COUNTER, { headers: { "content-type": "text/javascript" } }))
    await waitFor(() => host.querySelector("button.count"))
    await waitFor(() => waitingText(host) === undefined)
  })

  test("a project built already never flashes it", async () => {
    const { answer } = slowBuild()
    answer(new Response(COUNTER, { headers: { "content-type": "text/javascript" } }))
    const host = await mount(slowSource)
    await waitFor(() => host.querySelector("button.count"))
    await new Promise((resolve) => setTimeout(resolve, 700))
    expect(waitingText(host)).toBeUndefined()
  })

  test("a project with mistakes that can't run:  says so, with a button opening it in the editor", async () => {
    const { answer } = slowBuild()
    const host = await mount(slowSource, { editUrl: "/edit/@spell/test/Slow" })
    await waitFor(() => waitingText(host))
    serverSays("mistakes")
    answer(new Response("not found", { status: 404 }))
    await waitFor(() => waitingText(host)?.includes("mistakes"))
    expect(host.querySelector(".SpellAppMistakes p")!.textContent).toBe("This app has mistakes, so it can't run yet.")
    expect(host.querySelector(".SpellAppMistakes ui-button")!.textContent).toBe("Open it in the editor")
  })
})

/** The project `<SpellAppRunner>`'s waiting box tests run. */
const SLOW_PROJECT = "@spell/test/Slow"

describe("<SpellAppRunner>, a program that calls native code (from-console J110)", () => {
  test("each code file comes from its source's `nativeUrl`, and the program runs", async () => {
    const asked: string[] = []
    const nativeUrl = (module: string) => {
      asked.push(module)
      return `data:text/javascript,${encodeURIComponent(SHOUT_JS)}`
    }
    const host = await mount({ ...source(CALLS_NATIVE, "Shout"), nativeUrl }, { debug: "console" })
    await waitFor(() => testCore && consoleText().includes("HELLO"), 10_000)
    expect(asked).toEqual([SHOUT_MODULE])
    expect(host.querySelector(".SpellAppToolbar .error")).toBeNull()
  })

  test("a recompile with an app running:  a code file changed since runs it again, with the new code (from-console I37)", async () => {
    let shoutJs = SHOUT_JS
    const nativeUrl = () => `data:text/javascript,${encodeURIComponent(shoutJs)}`
    const { host, setSource } = await mountSettable({ ...source(SHOUTER, "Shouter"), nativeUrl })
    await waitFor(() => host.querySelector(".shouted")?.textContent === "HI", 10_000)

    // the code file edited and saved;  the program recompiled, as a live edit would take it
    shoutJs = SHOUT_JS.replace("()", '() + "!"')
    setSource({ ...source(`${SHOUTER}\n// edited`, "Shouter"), nativeUrl })
    await waitFor(() => host.querySelector(".shouted")?.textContent === "HI!", 10_000)
  })

  test("a source with no `nativeUrl`:  it says it can't load the code file", async () => {
    const host = await mount(source(CALLS_NATIVE, "Shout"))
    const error = await waitFor(() => host.querySelector(".SpellAppToolbar .error"))
    expect(error.textContent).toContain("calls code from shout.ts")
  })
})

describe("<SpellAppRunner>, a program drawing with a project's own elements, its component pack", () => {
  /** A library project with a pack of its own, as spell compiles it:  its pack's import first. */
  const WIDGETS = "@spell/test/widgets"
  const WIDGETS_PACK = "@spell/pack/@spell/test/widgets/__pack/widgets.pack.js"
  const APP_PACK = "@spell/pack/@spell/test/widget-app/__pack/app.pack.js"
  const LIBRARY = `import {} from "${WIDGETS_PACK}"
import { core, Thing } from "@spell/core"
export class Widget extends Thing {}
`
  /** A program importing it, with a pack of its own too:  it says whether the packs' tags are defined as it runs. */
  const PROGRAM = `import {} from "${WIDGETS_PACK}"
import {} from "${APP_PACK}"
import { core } from "@spell/core"
import { Widget } from "@spell/project/${WIDGETS}"
core.console.log(customElements.get("test-pack-widget") && customElements.get("test-pack-app") ? "packs in" : "packs missing")
`

  test("each pack loads once through the page's `loadPack`, the imported project's first, before the program runs", async () => {
    const asked: Array<[string, string]> = []
    const page = ((globalThis as { SpellUI?: Record<string, unknown> }).SpellUI ??= {})
    const before = page.loadPack
    page.loadPack = async (module: string, url: string) => {
      asked.push([module, url])
      const tag = module === WIDGETS_PACK ? "test-pack-widget" : "test-pack-app"
      if (!customElements.get(tag)) customElements.define(tag, class extends HTMLElement {})
    }
    try {
      const library = URL.createObjectURL(new Blob([LIBRARY], { type: "text/javascript" }))
      await mount(
        {
          ...source(PROGRAM, "widget-app"),
          importUrl: (id) => (id === WIDGETS ? library : `/nowhere/${id}`),
          packUrl: (module) => `/packs/${module}`
        },
        { debug: "console" }
      )
      await waitFor(() => testCore && /packs (in|missing)/.test(consoleText()), 10_000)
      expect(consoleText()).toContain("packs in")
      expect(asked).toEqual([
        [WIDGETS_PACK, `/packs/${WIDGETS_PACK}`],
        [APP_PACK, `/packs/${APP_PACK}`]
      ])
    } finally {
      page.loadPack = before
    }
  })
})

describe("<VSCodeRunner>", () => {
  test("a project that imports another:  it asks the extension for the import's javascript, and runs (counter-app)", async () => {
    const [program, counter] = await Promise.all([fixtureCompiled("counter-app"), fixtureCompiled("counter")])
    const { host, posted } = await mountVSCode()
    await waitFor(() => posted.some(({ type }) => type === "ready"))
    tellRunner({ type: "run", compiled: program })
    const asked = await waitFor(() => posted.find((message) => message.type === "loadImport"))
    expect(asked).toEqual({ type: "loadImport", projectId: COUNTER_LIBRARY })
    tellRunner({ type: "imported", projectId: COUNTER_LIBRARY, compiled: counter })
    // it runs:  the counter app draws the library's counter
    await waitFor(() => counterButton(host)?.textContent === "Count: 0", 10_000)
    expect(host.querySelector(".VSCodeRunnerToolbar .error")).toBeNull()
  })

  test("an import the extension couldn't load:  its reason, as the run's error", async () => {
    const program = await fixtureCompiled("counter-app")
    const { host, posted } = await mountVSCode()
    tellRunner({ type: "run", compiled: program })
    await waitFor(() => posted.some(({ type }) => type === "loadImport"))
    tellRunner({ type: "imported", projectId: COUNTER_LIBRARY, error: "Couldn't load project 'x'" })
    const error = await waitFor(() => host.querySelector(".VSCodeRunnerToolbar .error"))
    expect(error.textContent).toContain("Couldn't load project 'x'")
  })

  test("a program that calls native code:  it asks the extension for the code file's javascript, and runs (from-console J110)", async () => {
    const { posted } = await mountVSCode()
    await waitFor(() => posted.some(({ type }) => type === "ready"))
    tellRunner({ type: "run", compiled: CALLS_NATIVE })
    const asked = await waitFor(() => posted.find((message) => message.type === "loadNative"))
    expect(asked).toEqual({ type: "loadNative", module: SHOUT_MODULE })
    tellRunner({ type: "native", module: SHOUT_MODULE, javascript: SHOUT_JS })
    await waitFor(() => testCore && consoleText().includes("HELLO"), 10_000)
    // a program with no app runs its tests next, on a runtime of their own:  it asks again, as each run does
    await waitFor(() => posted.filter(({ type }) => type === "loadNative").length === 2)
    tellRunner({ type: "native", module: SHOUT_MODULE, javascript: SHOUT_JS })
    await waitFor(() => posted.some(({ type }) => type === "testResults"))
  })

  test("Restart asks for the code file again:  an edit to it shows (from-console I37)", async () => {
    const { host, posted } = await mountVSCode()
    await waitFor(() => posted.some(({ type }) => type === "ready"))
    const asked = () => posted.filter(({ type }) => type === "loadNative").length
    tellRunner({ type: "run", compiled: CALLS_NATIVE })
    await waitFor(() => asked() === 1)
    tellRunner({ type: "native", module: SHOUT_MODULE, javascript: SHOUT_JS })
    await waitFor(() => testCore && consoleText().includes("HELLO"), 10_000)
    // its tests, on a runtime of their own
    await waitFor(() => asked() === 2)
    tellRunner({ type: "native", module: SHOUT_MODULE, javascript: SHOUT_JS })
    await waitFor(() => posted.some(({ type }) => type === "testResults"))

    host.querySelector<HTMLElement>(".VSCodeRunnerToolbar .restart")!.click()
    await waitFor(() => posted.some(({ type }) => type === "restart"))
    // the extension compiles, and sends the same program again
    tellRunner({ type: "run", compiled: CALLS_NATIVE })
    await waitFor(() => asked() === 3)
    const edited = SHOUT_JS.replace("()", '() + "!"')
    tellRunner({ type: "native", module: SHOUT_MODULE, javascript: edited })
    await waitFor(() => asked() === 4)
    tellRunner({ type: "native", module: SHOUT_MODULE, javascript: edited })
    await waitFor(() => posted.filter(({ type }) => type === "testResults").length === 2)
    expect(consoleText()).toContain("HELLO!")
    // and Output shows it
    await waitFor(() => host.querySelector(".RunnerConsole")?.textContent?.includes("HELLO!"))
  })

  test("a code file that imports @spell/core:  linked onto the program's runtime (netlists I78)", async () => {
    const { posted } = await mountVSCode()
    await waitFor(() => posted.some(({ type }) => type === "ready"))
    tellRunner({ type: "run", compiled: CALLS_NATIVE })
    await waitFor(() => posted.some((message) => message.type === "loadNative"))
    // a blob URL can't resolve "@spell/core" by itself:  it loads only once it's linked onto the runtime
    const usesCore = `import { core } from "@spell/core"
export function shout(text) { return core.untracked(() => text.toUpperCase()) }`
    tellRunner({ type: "native", module: SHOUT_MODULE, javascript: usesCore })
    await waitFor(() => testCore && consoleText().includes("HELLO"), 10_000)
    // its tests next, on a runtime of their own:  answered too, so no run is left waiting on the extension
    await waitFor(() => posted.filter(({ type }) => type === "loadNative").length === 2)
    tellRunner({ type: "native", module: SHOUT_MODULE, javascript: usesCore })
    await waitFor(() => posted.some(({ type }) => type === "testResults"))
  })

  test("a code file the extension couldn't load:  its reason, as the run's error", async () => {
    const { host, posted } = await mountVSCode()
    tellRunner({ type: "run", compiled: CALLS_NATIVE })
    await waitFor(() => posted.some(({ type }) => type === "loadNative"))
    tellRunner({ type: "native", module: SHOUT_MODULE, error: "Couldn't load shout.ts" })
    const error = await waitFor(() => host.querySelector(".VSCodeRunnerToolbar .error"))
    expect(error.textContent).toContain("Couldn't load shout.ts")
  })
})

describe("<VSCodeRunner>, a site's theme (editor I378)", () => {
  /** A site of one page wearing theme `name`, as spell compiles `shop is a site with theme "<name>"`. */
  const themedSite = (name: string) => `
import { core, Page, Site, h } from "@spell/core"
export class HomePage extends Page {
  draw() { return h("p", { class: "welcome" }, "Welcome") }
}
export class Shop extends Site {
  get theme() { return "${name}" }
  static pages = [{ name: "home page", page: "HomePage", address: "/", title: "Home" }]
}
export const shop = new Shop()
if (!core.isCarryingOver) shop.start()
`

  /** The project's own theme file, `shop.theme.json5`:  Matrix, with a token of its own. */
  const SHOP_THEME = `{ "extends": "matrix", "own": { "shop-rail": "#0a6f8f" } }`

  /** The inline style of the site's frame in `host`, once it wears a theme. */
  const frameStyle = (host: HTMLElement) =>
    waitFor(() => host.querySelector<HTMLElement>(".spell-site-frame")?.getAttribute("style"), 10_000)

  test("one of Spell UI's, `with theme \"mockup\"`:  the site's frame wears Mockup's tokens", async () => {
    const { host, posted } = await mountVSCode()
    await waitFor(() => posted.some(({ type }) => type === "ready"))
    tellRunner({ type: "run", compiled: themedSite("mockup") })
    // the project has no `mockup.theme.json5`:  Spell UI's Mockup
    const asked = await waitFor(() => posted.find((message) => message.type === "loadThemeFile"))
    expect(asked).toEqual({ type: "loadThemeFile", fileName: "mockup.theme.json5" })
    tellRunner({ type: "themeFile", fileName: "mockup.theme.json5" })
    const style = await frameStyle(host)
    expect(style).toContain("--ui-")
    expect(host.querySelector(".spell-site-frame")!.getAttribute("data-theme")).toBe("mockup")
    expect(host.querySelector(".VSCodeRunnerToolbar .error")).toBeNull()
  })

  test("the project's own, `shop.theme.json5` beside its Spell:  read through the extension", async () => {
    const { host, posted } = await mountVSCode()
    await waitFor(() => posted.some(({ type }) => type === "ready"))
    tellRunner({ type: "run", compiled: themedSite("shop") })
    await waitFor(() => posted.some((message) => message.type === "loadThemeFile"))
    tellRunner({ type: "themeFile", fileName: "shop.theme.json5", text: SHOP_THEME })
    // what it extends, Matrix, is looked for in the project first:  it has none, so Spell UI's
    const extended = await waitFor(() =>
      posted.find((message) => message.type === "loadThemeFile" && message.fileName !== "shop.theme.json5")
    )
    expect(extended).toEqual({ type: "loadThemeFile", fileName: "matrix.theme.json5" })
    tellRunner({ type: "themeFile", fileName: "matrix.theme.json5" })
    const style = await frameStyle(host)
    // its own token, and Matrix's, which it extends
    expect(style).toContain("--shop-rail: #0a6f8f")
    expect(style).toContain("--matrix-page")
  })
})

describe("<VSCodeRunner>'s Run Tests", () => {
  /** A project with no app:  two tests, the first run by the program itself as it loads, as spell compiles it. */
  const TESTS_ONLY = `
import { core } from "@spell/core"
export function testMath() {
  return core.test("test math", function testMath() {
    core.expect(4, \`2 + 2\`, 4, \`4\`)
    core.expect(5, \`2 + 3\`, 4, \`4\`)
  })
}
export function testLetters() {
  return core.test("test letters", function testLetters() { core.expect("a", \`the letter\`, "a", \`"a"\`) })
}
if (!core.isCarryingOver) testMath()
`
  /** Its words, in Spanish:  what the core says as its tests run. */
  const SPANISH_WORDS = `export const words = { lang: "es", types: {}, messages: {
    "expect-failed": "Inesperado: {what} debería ser {expected} pero en realidad es {actual}"
  } }`

  test("a project with no app runs its tests by itself:  how they went in Output, and to the extension", async () => {
    const { posted } = await mountVSCode()
    tellRunner({ type: "run", compiled: TESTS_ONLY, words: [SPANISH_WORDS] })
    const sent = await waitFor(() => posted.find((message) => message.type === "testResults"))
    // each test once:  `test math` as the program loaded, `test letters` after;  a failed check in the program's words
    expect(sent).toEqual({
      type: "testResults",
      tests: [
        {
          name: "test math",
          method: "testMath",
          passed: false,
          failures: [
            {
              what: "2 + 3",
              expected: "4",
              message: "Inesperado: `2 + 3` debería ser `4` pero en realidad es `5`",
              occurrence: 0
            }
          ]
        },
        { name: "test letters", method: "testLetters", passed: true, failures: [] }
      ]
    })
    const output = consoleText()
    expect(output).toContain("Tests:  1 passed, 1 failed")
    expect(output).toContain("✗ test math\nInesperado: `2 + 3` debería ser `4` pero en realidad es `5`")
    expect(output).toContain("✓ test letters")
  })

  test("the Run Tests button and the extension's `runTests` each run them again", async () => {
    const { host, posted } = await mountVSCode()
    const results = () => posted.filter((message) => message.type === "testResults").length
    tellRunner({ type: "run", compiled: TESTS_ONLY })
    await waitFor(() => results() === 1)
    tellRunner({ type: "runTests" })
    await waitFor(() => results() === 2)
    const button = await waitFor(() => host.querySelector<HTMLElement>(".VSCodeRunnerToolbar .run-tests"))
    await userEvent.click(button)
    await waitFor(() => results() === 3)
  })
})

describe("<spell-viewer>", () => {
  test("defined once;  `width` / `height` set its inline size", async () => {
    await import("spell/app/app/components/spell-viewer")
    expect(customElements.get("spell-viewer")).toBeDefined()
    const app = await mountApp(`<spell-viewer width="300px" height="200px"></spell-viewer>`)
    expect(app.style.width).toBe("300px")
    expect(app.style.height).toBe("200px")
    app.setAttribute("width", "fluid")
    flush()
    await ElementFixture.tick()
    expect(app.style.width).toBe("")
  })

  test("nothing to run:  says so -- or that it waits for its editor", async () => {
    const app = await mountApp(`<spell-viewer></spell-viewer>`)
    expect(app.shadowRoot!.querySelector(".SpellAppError")!.textContent).toBe(
      "Give <spell-viewer> a project or src to run."
    )
    app.setAttribute("editor", "#ed")
    flush()
    expect(app.shadowRoot!.querySelector(".SpellAppError")!.textContent).toBe(
      "Waiting for its editor, #ed, to compile…"
    )
  })

  test("runs code pushed to it, in its shadow root;  a root itself, with Fomantic's icon names", async () => {
    const app = await mountApp(`<spell-viewer toolbar></spell-viewer>`)
    app.run(compiled(COUNTER))
    const root = app.shadowRoot!
    await waitFor(() => root.querySelector("button.count"))
    expect(root.querySelector("ui-root")).toBeNull()
    expect(app.icons).toBe("fomantic")
    expect(root.querySelector(".SpellAppToolbar ui-item[kind=header]")!.textContent).toBe("Test")
  })

  test("an editor's compile runs, from `editor`;  a change of what to run drops it", async () => {
    const editor = document.createElement("div")
    editor.id = "ed"
    document.body.append(editor)
    cleanups.push(() => editor.remove())
    const app = await mountApp(`<spell-viewer editor="#ed" toolbar></spell-viewer>`)
    editor.dispatchEvent(
      new CustomEvent("spell-compiled", { detail: compiled(COUNTER), bubbles: true, composed: true })
    )
    const root = app.shadowRoot!
    await waitFor(() => root.querySelector("button.count"))
    expect(app.pushed).toBeDefined()

    app.setAttribute("name", "Renamed")
    flush()
    expect(app.pushed).toBeUndefined()
    // nothing else to run:  waits for its editor again
    await waitFor(() => root.querySelector(".SpellAppError"))
  })

  test("a program that calls native code:  each code file from its project's server, as javascript (from-console J110)", async () => {
    const realFetch = globalThis.fetch
    const asked: string[] = []
    // the page server's `?as=javascript`, stood in for:  the test server serves no `/spaces/`
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const url = String(input instanceof Request ? input.url : input)
      if (!url.includes("?as=javascript")) return realFetch(input, init)
      asked.push(new URL(url, location.href).pathname + new URL(url, location.href).search)
      return Promise.resolve(new Response(SHOUT_JS, { headers: { "content-type": "text/javascript" } }))
    })
    cleanups.push(() => fetch.mockRestore())
    const app = await mountApp(`<spell-viewer toolbar></spell-viewer>`)
    app.run(compiled(CALLS_NATIVE))
    await waitFor(() => testCore && consoleText().includes("HELLO"), 10_000)
    expect(asked).toEqual(["/spaces/owen@spell/clip/shout.ts?as=javascript"])
    expect(app.shadowRoot!.querySelector(".SpellAppToolbar .error")).toBeNull()
  })

  test("`restart()` runs pushed code afresh", async () => {
    const app = await mountApp(`<spell-viewer toolbar></spell-viewer>`)
    app.run(compiled(COUNTER))
    const root = app.shadowRoot!
    ;(await waitFor(() => root.querySelector<HTMLButtonElement>("button.count"))).click()
    await waitFor(() => root.querySelector("button.count")?.textContent === "Count: 2")
    app.restart()
    await waitFor(() => root.querySelector("button.count")?.textContent === "Count: 1")
  })

  test("a move in one go keeps the app;  leaving the page lets go of it, a microtask later", async () => {
    const app = await mountApp(`<spell-viewer toolbar></spell-viewer>`)
    app.run(compiled(COUNTER))
    const root = app.shadowRoot!
    await waitFor(() => root.querySelector("button.count"))
    const holder = document.createElement("div")
    document.body.append(holder)
    cleanups.push(() => holder.remove())
    holder.append(app)
    await ElementFixture.tick()
    expect(root.querySelector("button.count")).not.toBeNull()
    app.remove()
    await ElementFixture.tick()
    expect(root.childNodes).toHaveLength(0)
    // back on the page:  a new component, running the code pushed before
    holder.append(app)
    await waitFor(() => root.querySelector("button.count"))
  })

  test("Type Explorer links go out as `spell-exploring`", async () => {
    const app = await mountApp(`<spell-viewer></spell-viewer>`)
    expect(app.component!.elementDefinition.event("spell-exploring")).toBe("spell-exploring")
  })
})

////////////////
// ## Helpers
////////////////

/** The runtime, as `loadRuntime()` would hand it over -- see the file's docs. */
async function testRuntime() {
  const url = new URL("/src/app/runner/spellRuntime.ts", location.href).href
  const runtime = (await import(/* @vite-ignore */ url)) as typeof import("spell/app/app/runner/spellRuntime")
  testCore = runtime.core
  return { runtime, coreUrl: url, release: () => {} }
}

/** What the runtime's console holds, as text:  every line's message, in groups too. */
function consoleText(): string {
  type Line = { message?: unknown[]; lines?: Line[] }
  const textOf = (lines: Line[]): string[] =>
    lines.flatMap((line) => [(line.message ?? []).map(String).join(" "), ...textOf(line.lines ?? [])])
  return textOf(testCore!.console.lines as Line[]).join("\n")
}

/**
 * The console's text, less the sounds the browser wouldn't play.
 * - A test's clicks are no person's, so Chrome refuses a sound (`play:  can't play ... play() failed`):
 *   Solitaire's card slides, places and win (epic `mockup` P28).
 */
function consoleTextBesidesSounds(): string {
  return consoleText().replace(/^play:  can't play .*$/gm, "")
}

/** Names of the things the running program made at its top level, e.g. `tally`:  what a recompile carries over. */
function topLevelNames(): string[] {
  return (testCore?.things.topLevel() ?? []).map(({ name }) => name)
}

/** The test runtime's `core`, once a runner has loaded it -- see `testRuntime()`. */
let testCore: (typeof import("spell/app/app/runner/spellRuntime"))["core"] | undefined

/**
 * The Solitaire example, as a runner runs it:
 * its compiled javascript, its blessed snapshot as text (`tests/spell/__examples__/Solitaire/Solitaire.snapshot.js`).
 * - Vite serves a file by its path.
 * - A snapshot, never the example's build:  an example's compiled output is built when needed, in `build/`
 *   (epic `people-and-orgs` P11), so a fresh checkout has none.
 */
async function solitaireSource(): Promise<SpellAppSource> {
  return source(await snapshotText("Solitaire", "Solitaire.snapshot.js"), "Solitaire")
}

/**
 * The frozen `counter-app`, as a runner runs it:  its compiled javascript, and the counter library's it imports
 * (`@spell/test/counter`), each its blessed snapshot.
 * - The import is handed over as a `blob:` URL, which the runner fetches.
 * - `editCounter`:  an edit to the counter library's, as recompiling it would make.
 */
async function counterAppSource(editCounter = (counter: string) => counter): Promise<SpellAppSource> {
  const [program, written] = await Promise.all([fixtureCompiled("counter-app"), fixtureCompiled("counter")])
  const counterUrl = URL.createObjectURL(new Blob([editCounter(written)], { type: "text/javascript" }))
  return {
    ...source(program, "counter-app"),
    importUrl: (id) => (id === COUNTER_LIBRARY ? counterUrl : `/nowhere/${id}`)
  }
}

/** The frozen counter library `counter-app` imports. */
const COUNTER_LIBRARY = "@spell/test/counter"

/** The counter's button, in `host`:  in the counter's own element, `<test-project-counter>`, its shadow root. */
function counterButton(host: HTMLElement): HTMLElement | null | undefined {
  return host.querySelector("test-project-counter")?.shadowRoot?.querySelector<HTMLElement>("ui-button.Counter")
}

/** Fixture project `name`'s compiled javascript, as text:  its blessed snapshot, `<name>.snapshot.js`. */
async function fixtureCompiled(name: string): Promise<string> {
  return fixtureText(name, `${name}.snapshot.js`)
}

/** File `file` of fixture project `name`, as text. */
async function fixtureText(name: string, file: string): Promise<string> {
  // spell's frozen test projects, beside the built-in groups:  `spaces/@spell/test/` at the repo's root
  return rawText(new URL(`../../../spaces/@spell/test/${name}/${file}`, import.meta.url).pathname)
}

/** Snapshot `file` of example `name`, tested as it is:  in `tests/spell/__examples__/<name>/`. */
async function snapshotText(name: string, file: string): Promise<string> {
  return rawText(new URL(`../../spell/__examples__/${name}/${file}`, import.meta.url).pathname)
}

/** The text of the file at `path`, as Vite serves it. */
async function rawText(path: string): Promise<string> {
  const { default: text } = (await import(/* @vite-ignore */ `${path}?raw`)) as { default: string }
  return text
}

/**
 * Has Solitaire in `host` finished its deal?  Seven columns dealt, and the stock's top card played onto the discards.
 * - Solitaire's deal ends by playing from the stock:  both are animations, flagged on the core while they run.
 */
function dealtAndPlayed(host: HTMLElement): boolean {
  return (
    host.querySelectorAll("test-project-column")[6]?.children.length === 7 &&
    host.querySelector("test-project-discard-pile")?.children.length === 1
  )
}

/** The most computations one `Solitaire` move may re-run:  the 110 measured, and two for a slow frame's extra one. */
const MOVE_RERUNS = 112

/** What an empty foundation shows, in Solitaire's compiled javascript, and an edit of it. */
const PLACEHOLDER = '"prop:suit": () => this.suit, part: "placeholder" })'
/** `PLACEHOLDER`, edited:  another part name. */
const EDITED_PLACEHOLDER = '"prop:suit": () => this.suit, part: "edited" })'

/** What to run:  `program`, in memory. */
function source(program: string, name = "Counter"): SpellAppSource {
  return { name, compiledUrl: "/nowhere.spell.js", compiled: program, importUrl: (id) => `/nowhere/${id}` }
}

/** What an editor would push:  `program`, of project `@spell/test/Test`. */
function compiled(program: string): SpellCompiled {
  return { projectId: "@spell/test/Test", compiled: program }
}

/** Render a `<SpellAppRunner>` of `source` in a fresh `<div>`;  unmounted after the test. */
async function mount(
  source: SpellAppSource,
  { debug, editUrl }: { debug?: "things" | "console"; editUrl?: string } = {}
) {
  return (await mountSettable(source, undefined, debug, editUrl)).host
}

/** Render a `<SpellAppRunner>` whose source can be changed. */
async function mountSettable(
  first: SpellAppSource,
  onControls?: (controls: SpellAppControls) => void,
  debug?: "things" | "console",
  editUrl?: string
) {
  await uiReady
  const { createSignal } = await import("solid-js")
  const host = document.createElement("div")
  host.style.height = "600px"
  document.body.append(host)
  let setSource!: (source: SpellAppSource) => void
  const dispose = render(() => {
    const [current, set] = createSignal(first)
    setSource = (source) => set(() => source)
    return (
      <ui-root icons="fomantic" display="immediately">
        <SpellAppRunner
          source={current()}
          toolbar
          debug={debug}
          fluid={false}
          runtimeUrl="/test-runtime.js"
          builtInsUrl="/nowhere.scopes.js"
          onOpen={() => {}}
          onControls={onControls}
          editUrl={editUrl}
        />
      </ui-root>
    )
  }, host)
  cleanups.push(() => {
    dispose()
    host.remove()
  })
  flush()
  await ElementFixture.settle(host)
  return { host, setSource }
}

/**
 * Render a `<VSCodeRunner>` in a fresh `<div>`, as the extension's webview does;  unmounted after the test.
 * - `posted`:  every message it sent the extension.
 */
async function mountVSCode() {
  await uiReady
  const host = document.createElement("div")
  host.style.height = "600px"
  document.body.append(host)
  const posted: FromRunnerMessage[] = []
  const dispose = render(
    () => (
      <ui-root icons="fomantic" display="immediately">
        <VSCodeRunner post={(message) => posted.push(message)} runtimeUrl="/test-runtime.js" />
      </ui-root>
    ),
    host
  )
  cleanups.push(() => {
    dispose()
    host.remove()
  })
  flush()
  return { host, posted }
}

/** Send the `<VSCodeRunner>` `message`, as the extension does. */
function tellRunner(message: ToRunnerMessage) {
  window.dispatchEvent(new MessageEvent("message", { data: message }))
}

/** Add `<spell-viewer>` markup `html` to the page;  removed after the test. */
async function mountApp(html: string): Promise<DOMSpellViewerElement> {
  await uiReady
  await import("spell/app/app/components/spell-viewer")
  const holder = document.createElement("div")
  holder.innerHTML = html
  const app = holder.firstElementChild as DOMSpellViewerElement
  document.body.append(app)
  cleanups.push(() => app.remove())
  await ElementFixture.settle(app)
  return app
}

/** Text of the Thing Explorer's property `name`, in the details. */
function valueOf(host: ParentNode, name: string): string | undefined {
  const rows = [...host.querySelectorAll<HTMLTableRowElement>(".ThingDetails .ThingValues tr")]
  return (
    rows.find((row) => row.querySelector("th")?.textContent === name)?.querySelector("td")?.textContent ?? undefined
  )
}

/**
 * `check()`'s answer once it's truthy -- flushing Solid and letting tasks run between tries.
 * - Fails after `timeout` msec.
 */
async function waitFor<T>(check: () => T, timeout = 5000): Promise<NonNullable<T>> {
  const until = Date.now() + timeout
  for (;;) {
    flush()
    const value = check()
    if (value && !(value instanceof NodeList && value.length === 0)) return value as NonNullable<T>
    if (Date.now() > until) throw new Error(`timed out waiting for ${check}`)
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

////////////////
// ## An app's widget defaults (epic `language` P29)
////////////////

describe("<SpellAppRunner>, an app's widget defaults (`<ui-defaults>`)", () => {
  /** An app drawing two buttons:  one says nothing of its look, one says `basic`. */
  const SHOP = [
    "shop app is an app where:",
    "\t- to draw it:",
    '\t\treturn <div><ui-button id="go">Go</ui-button><ui-button id="own" appearance="basic">Own</ui-button></div>'
  ]

  /** A `<ui-defaults>` block of `samples`. */
  const defaults = (...samples: string[]) => ["<ui-defaults>", ...samples.map((it) => `\t${it}`), "</ui-defaults>"]

  /** The classes `<ui-button>` `id` draws on its shadow button, in `host`. */
  const buttonClasses = (host: HTMLElement, id: string) =>
    host.querySelector(`#${id}`)?.shadowRoot?.querySelector<HTMLElement>("[part~=button]")?.className

  /** `files` compiled as a project, over `imports`, as code a runner runs:  its imports, `@spell/core`'s alone. */
  async function compiledApp(files: { path: string; contents: string }[], imports?: P.Scope) {
    await import("spell/app/spaces/models/spellUIPack")
    const { compiledSpellProject } = await import("spell/parser/spell/test/parseSpellProject")
    const { SP } = await import("spell/parser/spell")
    // as a project does before it parses:  a language past English loads on first use
    await SP.Language.loadFor(files.map(({ path }) => path))
    const project = compiledSpellProject(files, { parentScope: imports })
    expect(project.code).not.toContain("PARSE ERROR")
    // a project with no imports compiles with `h` alone here:  the rest of `@spell/core`, as a compile writes it
    const code = project.code.replace(/^import .* from "@spell\/(project\/|core").*$/gm, "")
    return { code: `import { core, Thing, List, App, View, h } from "@spell/core"\n${code}`, project }
  }

  test("an inline block draws every button as a pill;  a button's own appearance wins", async () => {
    const { code } = await compiledApp([
      { path: "/Shop.spell", contents: [...defaults('<ui-button appearance="pill"/>'), ...SHOP].join("\n") }
    ])
    expect(code).toContain('core.useDefaults("/Shop.spell", {\n  "ui-button": { appearance: "pill" }\n})')
    const host = await mount(source(code, "Shop"))
    await expect.poll(() => buttonClasses(host, "go")).toBe("ui circular button")
    expect(buttonClasses(host, "own")).toBe("ui basic button")
    expect(host.querySelector("#go")!.hasAttribute("appearance")).toBe(false)
    expect(testCore!.uiDefaults()?.sources["ui-button"]).toEqual({ appearance: "/Shop.spell" })
  })

  test("a Spanish block, in Spell UI's Spanish words, draws the same", async () => {
    const { code } = await compiledApp([
      { path: "/Shop.spell", contents: SHOP.join("\n") },
      { path: "/Tema.es.spell", contents: defaults('<es-boton apariencia="píldora"/>').join("\n") }
    ])
    expect(code).toContain('"ui-button": { appearance: "pill" }')
    const host = await mount(source(code, "Shop"))
    await expect.poll(() => buttonClasses(host, "go")).toBe("ui circular button")
  })

  test("source= takes them from a second project's defaults file", async () => {
    const { SP } = await import("spell/parser/spell")
    const theme = await compiledApp([
      { path: "/ui-defaults.spell", contents: defaults('<ui-button appearance="pill"/>').join("\n") }
    ])
    const imports = SP.SpellDeclarations.importScope(SP.Language.rootScopeFor([SP.Language.default]), [
      { from: "@spell/test/theme", projectId: "@spell/test/theme", declarations: theme.project.declarations }
    ])
    const { code } = await compiledApp(
      [
        {
          path: "/Shop.spell",
          contents: ['<ui-defaults source="@spell/test/theme/ui-defaults.spell"/>', ...SHOP].join("\n")
        }
      ],
      imports
    )
    expect(code).toContain('core.useDefaults("@spell/test/theme/ui-defaults.spell"')
    const host = await mount(source(code, "Shop"))
    await expect.poll(() => buttonClasses(host, "go")).toBe("ui circular button")
    expect(testCore!.uiDefaults()?.sources["ui-button"]).toEqual({ appearance: "@spell/test/theme/ui-defaults.spell" })
  })
})
