import { parseHTML } from "linkedom"
import { Errored, flush, createMemo, createSignal, getObserver } from "solid-js"
import { render } from "@solidjs/web"
import { describe, test, expect, vi, beforeAll, beforeEach, afterEach } from "vite-plus/test"

import { useSolid } from "spell/util"
import { core, App, Page, Thing, List, ViewableList, prop, drawn, h } from "spell/parser/core"
import type { MenuItem } from "spell/parser/core/acting"
import { isElementThunk, type ContextMenuElement, type Drawing } from "spell/parser/core/drawing"

// counts each error boundary drawn:  `drawing.ts` makes one with `createComponent(Errored, ...)`
vi.mock("solid-js", async (importOriginal) => {
  const solid = await importOriginal<typeof import("solid-js")>()
  return { ...solid, Errored: vi.fn(solid.Errored) }
})

/**
 * Each drawn thing in its own error boundary, ONE boundary for both targets:
 * - compiled JavaScript:  `core.drawThing(card)` puts a plain `draw()` in it
 * - compiled TypeScript and hand-written classes:  `@drawn draw()` puts itself in it, so a parent draws a child with
 *   a plain `card.draw()`, and `drawThing()` adds no second boundary
 * - Solid's CLIENT build (`vitest.config.ts`), drawing into a fake page (linkedom).
 */

////////////////
// ## Classes under test
////////////////

/** Card ranks, as compiled TypeScript writes a list:  `as const`, read-only. */
const RANKS = ["ace", 2, 3, "king"] as const

/** A card rank. */
type Rank = (typeof RANKS)[number]

/** How many times each thing's `draw()` ran:  OUTSIDE the thing, so it's no prop. */
const drawCalls = new Map<object, number>()

/** A hand-written card, as `ts/solid` writes one:  `@prop`s, and a `@drawn draw()`. */
class Card extends Thing {
  static Ranks = RANKS
  @prop({ oneOf: RANKS }) accessor rank!: Rank
  @prop({ type: "text", default: "hearts" }) accessor suit!: string
  @prop({ type: "choice", default: false }) accessor isBroken!: boolean

  /** Its index in `Card.Ranks`:  `positionOf()` takes a read-only list. */
  get value() {
    return core.positionOf(Card.Ranks, this.rank)
  }

  @drawn
  draw(): Drawing {
    drawCalls.set(this, (drawCalls.get(this) ?? 0) + 1)
    if (this.isBroken) throw new Error("this card is broken")
    return h("span", { class: "card" }, () => `${this.rank} ${this.suit}`) as unknown as Drawing
  }
}

/** Each node a `PlainCard` drew, as it was made. */
const madeNodes: Element[] = []

/**
 * A card as compiled JavaScript writes it:  a plain `draw()` returning `h()`'s thunk, which `drawThing()` puts in a
 * boundary, and the boundary makes.
 */
class PlainCard extends Card {
  override draw(): Drawing {
    drawCalls.set(this, (drawCalls.get(this) ?? 0) + 1)
    return h("i", { ref: (node: Element) => madeNodes.push(node) }, () => this.suit) as unknown as Drawing
  }
}

/** A pile as compiled JavaScript writes it:  `h()`'s thunk around its cards, `drawItems()`. */
class PlainPile extends List<Card> {
  override draw(): Drawing {
    drawCalls.set(this, (drawCalls.get(this) ?? 0) + 1)
    return h("div", { class: "pile", ref: (node: Element) => madeNodes.push(node) }, () =>
      core.drawItems(this)
    ) as unknown as Drawing
  }
}

/** A pile drawn as a FRAGMENT, as compiled JavaScript writes `<>...</>`:  a list of `h()`'s thunks. */
class PairPile extends List<Card> {
  override draw(): Drawing {
    drawCalls.set(this, (drawCalls.get(this) ?? 0) + 1)
    return [
      h("h3", { ref: (node: Element) => madeNodes.push(node) }, "Pile"),
      h("div", { ref: (node: Element) => madeNodes.push(node) }, () => core.drawItems(this))
    ] as unknown as Drawing
  }
}

/** A card whose drawing throws while `h()` MAKES it, not in `draw()`:  a part of it that can't be drawn. */
class HalfCard extends Card {
  override draw(): Drawing {
    const broken = () => {
      throw new Error("no face")
    }
    return h("div", { class: "half" }, h(broken)) as unknown as Drawing
  }
}

/** A card whose `draw()` returns a live value, not an element:  any function but `h()`'s stays live. */
class LiveCard extends Card {
  override draw(): Drawing {
    drawCalls.set(this, (drawCalls.get(this) ?? 0) + 1)
    return (() => this.suit) as unknown as Drawing
  }
}

/** A pile drawing its cards with a plain call, `card.draw()`, as hand-written code may:  `@drawn`'s own boundary holds. */
class Pile extends List<Card> {
  @drawn
  override draw(): Drawing {
    return h("div", ...this.items.map((card) => () => card.draw())) as unknown as Drawing
  }
}

////////////////
// ## Tests
////////////////

describe("@drawn", () => {
  let page: ReturnType<typeof parseHTML>
  let element: HTMLElement
  let dispose: (() => void) | undefined

  beforeAll(() => {
    page = parseHTML("<!doctype html><html><head></head><body></body></html>")
    for (const name of ["window", "document", "Node", "Element", "HTMLElement", "Event", "CustomEvent"]) {
      vi.stubGlobal(name, page[name as keyof typeof page])
    }
    useSolid({ createSignal, getObserver, flush })
  })

  beforeEach(() => {
    element = page.document.createElement("div")
    page.document.body.appendChild(element)
    core.appRoot = element
    drawCalls.clear()
    vi.mocked(Errored).mockClear()
    vi.spyOn(core.console, "error").mockImplementation(() => undefined)
  })

  afterEach(() => {
    dispose?.()
    dispose = undefined
    element.remove()
    core.appRoot = undefined
    vi.restoreAllMocks()
  })

  /** Draw `drawing()` into `element`, as `mountApp()` does. */
  function draw(drawing: () => Drawing) {
    dispose = render(drawing, element)
    core.flush()
  }

  test("draws ONCE:  a live value updates in place, and the parent's plain call never re-runs it", () => {
    const card = new Card({ rank: "ace" })
    draw(() => card.draw())
    expect(element.innerHTML).toBe(`<span class="card">ace hearts</span>`)

    card.suit = "spades"
    core.flush()
    expect(element.innerHTML).toBe(`<span class="card">ace spades</span>`)
    expect(drawCalls.get(card)).toBe(1)
  })

  test('<action "..." title="..."/>:  the tag\'s title is what it shows, on a button and a menu\'s row (Owen)', () => {
    class Game extends Thing {
      restartTheGame(): void {}
    }
    core.describeAction(Game, "restartTheGame", { title: "Restart The Game" })
    const game = new Game()
    draw(() => core.drawAction(game, "restartTheGame", { title: "Restart" }))
    expect(element.querySelector("ui-button")?.textContent).toBe("Restart")
    dispose?.()
    element.innerHTML = ""
    draw(() => core.drawAction(game, "restartTheGame", { title: "Restart", "in-menu": true }))
    const row = element.querySelector("ui-action") as (Element & { action?: { title: string } }) | null
    expect(row?.action?.title).toBe("Restart")
    expect(core.actionOf(game, "restartTheGame")?.title).toBe("Restart The Game")
  })

  test("<toolbar><action \"...\" icon-only/></toolbar>:  the menu's row is Spell UI's `<ui-action icon-only>` (mockup J107)", () => {
    class Game extends Thing {
      restartTheGame(): void {}
    }
    core.describeAction(Game, "restartTheGame", { title: "Restart The Game" })
    const game = new Game()
    draw(() => core.drawAction(game, "restartTheGame", { "icon-only": true, "in-menu": true }))
    expect(element.querySelector("ui-action")?.hasAttribute("icon-only")).toBe(true)
  })

  test('<modal><action "..."/></modal>:  its button closes the modal once its click has run (language T155)', () => {
    class Game extends Thing {
      restartTheGame(): void {}
    }
    core.describeAction(Game, "restartTheGame", { title: "Restart The Game" })
    const game = new Game()
    draw(() => core.drawAction(game, "restartTheGame", { class: "Big", answer: "ok", "in-dialog": true }))
    const button = element.querySelector("ui-button")
    expect(button?.getAttribute("class")).toBe("Big")
    expect(button?.hasAttribute("in-dialog")).toBe(false)
    expect(button?.hasAttribute("answer")).toBe(false)
  })

  test("<action ok />, <action cancel /> with no action of that name:  a button labelled OK or Cancel (language T155)", () => {
    const game = new Thing()
    draw(
      () =>
        [
          core.drawAction(game, "ok", { answer: "ok", "in-dialog": true }),
          core.drawAction(game, "cancel", { answer: "cancel", "in-dialog": true })
        ] as unknown as Drawing
    )
    const buttons = [...element.querySelectorAll("ui-button")]
    expect(buttons.map((button) => button.textContent)).toEqual(["OK", "Cancel"])
    expect(buttons.some((button) => button.hasAttribute("disabled"))).toBe(false)
  })

  test("<action discard /> with no action of that name:  a button labelled by its title, else its word (language P64)", () => {
    const game = new Thing()
    draw(
      () =>
        [
          core.drawAction(game, "discard", { answer: "discard", "in-dialog": true }),
          core.drawAction(game, "discard", { answer: "discard", title: "Discard your changes", "in-dialog": true })
        ] as unknown as Drawing
    )
    const buttons = [...element.querySelectorAll("ui-button")]
    expect(buttons.map((button) => button.textContent)).toEqual(["Discard", "Discard your changes"])
    expect(buttons.some((button) => button.hasAttribute("disabled"))).toBe(false)
  })

  test('<modal "edit card">:  draws what it was shown with, the thing itself;  never shown, the drawing\'s (language P64)', () => {
    core.resetRuntime()
    const game = new Card({ rank: "king" })
    const card = new Card({ rank: "ace" })
    const shown = (it: unknown) => h("ui-text", () => (it as Card).rank) as unknown as Drawing
    draw(() => h("ui-modal", { id: "edit-card" }, () => core.drawShown("edit card", game, shown)) as unknown as Drawing)
    expect(element.querySelector("ui-text")?.textContent).toBe("king")
    // as Spell UI's `<ui-modal>` has it
    ;(element.querySelector("ui-modal") as unknown as { visible: boolean }).visible = false
    void core.showDrawn("edit card", card)
    core.flush()
    expect(element.querySelector("ui-text")?.textContent).toBe("ace")
    // the thing itself:  a change to it shows, as it would anywhere it's drawn
    card.rank = 2
    core.flush()
    expect(element.querySelector("ui-text")?.textContent).toBe("2")
    core.hideDrawn("edit card")
  })

  test('<context-menu "game menu" />, context-menu="game menu":  a menu drawn with that name, reused (language T156)', () => {
    class Game extends Thing {
      restartTheGame(): void {}
      cheat(): void {}
    }
    core.describeAction(Game, "restartTheGame", { title: "Restart The Game" })
    core.describeAction(Game, "cheat", { title: "Cheat" })
    const game = new Game()
    // as `<menu "game menu">` draws:  its id, each action's row holding its action
    draw(
      () =>
        h(
          "ui-menu",
          { id: "game-menu" },
          core.drawAction(game, "restartTheGame", { "in-menu": true }),
          h("ui-action", { kind: "divider" }),
          core.drawAction(game, "cheat", { "in-menu": true }),
          core.drawContextMenu(game, ["cheat", "-", { menu: "game menu" }])
        ) as unknown as Drawing
    )
    const titles = (items: MenuItem[] | undefined) =>
      items?.map((item) => (item.kind === "action" ? item.title : item.kind))
    const reused = element.querySelector("spell-context-menu") as (Element & ContextMenuElement) | null
    // its own items first, then the menu's
    expect(titles(reused?.menuItems?.())).toEqual(["Cheat", "separator", "Restart The Game", "separator", "Cheat"])
    // no template's menu by that name:  the drawn one
    expect(titles(core.menuOf(game, "game menu"))).toEqual(["Restart The Game", "separator", "Cheat"])
    expect(core.menuOf(game, "no such menu")).toBeUndefined()
  })

  test('<context-menu><action "undo" icon-only/></context-menu>:  its item keeps its attributes (I102)', () => {
    class Game extends Thing {
      restartTheGame(): void {}
    }
    core.describeAction(Game, "restartTheGame", { title: "Restart The Game", icon: "refresh" })
    const game = new Game()
    const [plain, given] = core.menuItemsOf(game, [
      "restartTheGame",
      ["restartTheGame", { "icon-only": true, title: "Restart" }]
    ])
    expect(plain?.kind === "action" && plain.attributes).toBeUndefined()
    expect(given?.kind === "action" && [given.title, given.attributes, given.icon, given.isEnabled]).toEqual([
      "Restart",
      { "icon-only": true },
      "refresh",
      true
    ])
  })

  test("a part that throws shows its stand-in, in its own place;  the parts beside it stay (epic `notebook` I5)", () => {
    const card = new Card({ rank: 2 })
    const parts = () => [
      core.drawPart(card, () => h("p", { class: "one" }, "One") as unknown as Drawing),
      core.drawPart(card, () => {
        throw new Error("no such part")
      }),
      core.drawPart(card, () => h("p", { class: "three" }, "Three") as unknown as Drawing)
    ]
    draw(() => h("section", parts()) as unknown as Element)

    expect(element.innerHTML).toBe(
      `<section><p class="one">One</p>` +
        `<span class="spell-draw-error" role="alert" title="no such part">⚠ Card can't draw</span>` +
        `<p class="three">Three</p></section>`
    )
    expect(core.console.error).toHaveBeenCalledTimes(1)
  })

  test("a draw() that throws shows its stand-in, says so once and sends `ui-error`;  its pile keeps drawing", () => {
    const sentErrors: unknown[] = []
    element.addEventListener("ui-error", (event) => sentErrors.push((event as CustomEvent).detail.thing))
    const [good, bad] = [new Card({ rank: 2 }), new Card({ rank: 3, isBroken: true })]
    const pile = new Pile()
    pile.add(good, bad)
    draw(() => pile.draw())

    expect(element.innerHTML).toBe(
      `<div><span class="card">2 hearts</span>` +
        `<span class="spell-draw-error" role="alert" title="this card is broken">⚠ Card can't draw</span></div>`
    )
    expect(core.console.error).toHaveBeenCalledTimes(1)
    expect(sentErrors).toEqual([bad])

    good.suit = "clubs"
    core.flush()
    expect(element.querySelector(".card")!.textContent).toBe("2 clubs")
  })

  // epic `data`:  PokéSpell's console filled with "draw() failed AbortError" as its list scrolled
  test("a draw() given up on (an AbortError, a link nobody's waiting for) draws nothing, and says nothing", () => {
    class LeftCard extends Thing {
      @drawn
      draw(): Drawing {
        throw new DOMException("Nobody's waiting for this link any more", "AbortError")
      }
    }
    const sentErrors: unknown[] = []
    element.addEventListener("ui-error", (event) => sentErrors.push(event))
    draw(() => core.drawThing(new LeftCard()))
    expect(element.querySelector(".spell-draw-error")).toBeNull()
    expect(core.console.error).not.toHaveBeenCalled()
    expect(sentErrors).toEqual([])
  })

  test("a card added to a pile leaves a broken card's stand-in as it was:  not made again, not said again", () => {
    const pile = new PlainPile()
    pile.add(new PlainCard({ rank: "ace" }), new Card({ rank: 3, isBroken: true }))
    draw(() => core.drawThing(pile))
    const standIn = element.querySelector(".spell-draw-error")
    expect(standIn).not.toBeNull()

    pile.add(new PlainCard({ rank: 4, suit: "spades" }))
    core.flush()
    expect(element.querySelectorAll("i")).toHaveLength(2)
    expect(element.querySelector(".spell-draw-error")).toBe(standIn)
    expect(core.console.error).toHaveBeenCalledTimes(1)
  })

  test("drawThing() calls a @drawn draw() straight:  ONE boundary per thing, not two", () => {
    const card = new Card({ rank: "king" })
    draw(() => core.drawThing(card))
    expect(element.innerHTML).toBe(`<span class="card">king hearts</span>`)
    expect(Errored).toHaveBeenCalledTimes(1)
  })

  test("drawThing() puts a plain draw() in the same boundary, as compiled JavaScript draws", () => {
    const card = new PlainCard({ rank: "ace" })
    draw(() => core.drawThing(card))
    expect(element.innerHTML).toBe(`<i>hearts</i>`)
    expect(Errored).toHaveBeenCalledTimes(1)
  })

  test("mountApp() draws a @drawn app in its one boundary", () => {
    const card = new Card({ rank: "ace", suit: "clubs" })
    dispose = core.mountApp(card, element).unmount
    core.flush()
    expect(element.innerHTML).toBe(`<span class="card">ace clubs</span>`)
    expect(Errored).toHaveBeenCalledTimes(1)
  })

  test("an app mounts as its own element, `<test-app>`, its drawing that element's CHILDREN (epic `elemental-spell` Q62)", async () => {
    /** An app as compiled JavaScript writes it:  its element named for its project and `App`. */
    class Game extends App {
      static elementTag = core.defineElement(this, "test", "App")
      override draw(): Drawing {
        return h("div", { class: "Board" }, "board") as unknown as Drawing
      }
    }
    expect(Game.elementTag).toBe("test-app")
    // a page that defines elements:  the app is drawn as its element
    core.elementDefiner = () => undefined
    try {
      // the definer hears of the class a microtask after it's declared
      await Promise.resolve()
      dispose = core.mountApp(new Game({}), element).unmount
      core.flush()
      // its drawing is the element's child, in the same tree as the project's styles:  not in a shadow root
      expect(element.innerHTML).toBe(`<test-app><div class="Board">board</div></test-app>`)
    } finally {
      core.elementDefiner = undefined
    }
  })

  test("the boundary makes h()'s thunk ONCE:  a card added to a pile makes only that card, never the pile again", () => {
    madeNodes.length = 0
    const pile = new PlainPile()
    const [first, second] = [new PlainCard({ rank: "ace" }), new PlainCard({ rank: 2, suit: "clubs" })]
    pile.add(first, second)
    draw(() => core.drawThing(pile))
    expect(element.innerHTML).toBe(`<div class="pile"><i>hearts</i><i>clubs</i></div>`)
    const [pileNode, firstNode] = madeNodes

    pile.add(new PlainCard({ rank: 3, suit: "spades" }))
    first.suit = "diamonds"
    core.flush()
    expect(element.innerHTML).toBe(`<div class="pile"><i>diamonds</i><i>clubs</i><i>spades</i></div>`)
    expect(madeNodes).toHaveLength(4)
    expect(element.firstChild).toBe(pileNode)
    expect(pileNode!.firstChild).toBe(firstNode)
    expect([drawCalls.get(pile), drawCalls.get(first)]).toEqual([1, 1])
  })

  test("a fragment's thunks are made ONCE too:  a card added to its pile makes neither of its elements again", () => {
    madeNodes.length = 0
    const pile = new PairPile()
    const first = new PlainCard({ rank: "ace" })
    pile.add(first)
    draw(() => core.drawThing(pile))
    expect(element.innerHTML).toBe(`<h3>Pile</h3><div><i>hearts</i></div>`)
    const [heading, frame] = madeNodes

    pile.add(new PlainCard({ rank: 3, suit: "spades" }))
    first.suit = "diamonds"
    core.flush()
    expect(element.innerHTML).toBe(`<h3>Pile</h3><div><i>diamonds</i><i>spades</i></div>`)
    expect(madeNodes).toHaveLength(4)
    expect([element.childNodes[0], element.childNodes[1]]).toEqual([heading, frame])
    expect([drawCalls.get(pile), drawCalls.get(first)]).toEqual([1, 1])
  })

  test("a throw while h()'s thunk is made lands in the boundary:  the stand-in, said once", () => {
    const card = new HalfCard({ rank: "king" })
    draw(() => core.drawThing(card))
    expect(element.innerHTML).toBe(
      `<span class="spell-draw-error" role="alert" title="no face">⚠ HalfCard can't draw</span>`
    )
    expect(core.console.error).toHaveBeenCalledTimes(1)
    expect(Errored).toHaveBeenCalledTimes(1)
  })

  test("mountApp() makes a plain draw()'s h() thunk in its one boundary", () => {
    const card = new PlainCard({ rank: "ace", suit: "clubs" })
    dispose = core.mountApp(card, element).unmount
    core.flush()
    expect(element.innerHTML).toBe(`<i>clubs</i>`)
    expect(Errored).toHaveBeenCalledTimes(1)
  })

  test("only h()'s thunks are made:  any other function a draw() returns stays a live value", () => {
    expect(isElementThunk(h("i"))).toBe(true)
    expect(isElementThunk(() => "text")).toBe(false)
    expect(isElementThunk("text")).toBe(false)

    const card = new LiveCard({ rank: "ace" })
    draw(() => core.drawThing(card))
    expect(element.innerHTML).toBe(`hearts`)
    card.suit = "spades"
    core.flush()
    expect(element.innerHTML).toBe(`spades`)
    expect(drawCalls.get(card)).toBe(1)
  })

  describe("a viewable list:  `to draw it` wraps its items, `to draw each item` wraps each (epic `spanish` P20)", () => {
    /** A viewable list with neither of its own:  the defaults. */
    class Heap extends ViewableList<unknown> {}

    /** A viewable list that wraps each card in a spot. */
    class SpotPile extends ViewableList<Card> {
      override drawEachItem(item: Card): Drawing {
        if (item.isBroken) throw new Error("no spot for a broken card")
        return h("div", { class: "spot" }, () => core.drawThing(item)) as unknown as Drawing
      }
    }

    test("by default, its wrapper is just a slot, and each item is its own drawing -- or its text", () => {
      const heap = new Heap()
      heap.add(new PlainCard({ rank: "ace" }), 7)
      draw(() => [core.drawOwn(heap), core.drawItems(heap)] as unknown as Drawing)
      expect(element.innerHTML).toBe(`<slot></slot><i>hearts</i>7`)
      // the card's own boundary, and none around it:  the heap's own drawing has one
      expect(Errored).toHaveBeenCalledTimes(2)
    })

    // epic `language` T84:  Tic-Tac-Toe's board draws its squares itself;  each square, with no `to draw`, threw
    test("by default, a thing with no drawing of its own draws nothing:  no stand-in, nothing said", () => {
      class Square extends Thing {}
      const heap = new Heap()
      heap.add(new Square(), new PlainCard({ rank: "ace" }))
      draw(() => core.drawItems(heap))
      expect(element.innerHTML).toBe(`<i>hearts</i>`)
      expect(core.console.error).not.toHaveBeenCalled()
    })

    test("by default, its wrapper shows its placeholder while it's empty, before the slot", () => {
      class SpotHeap extends Heap {
        override drawItsPlaceholder(): Drawing {
          return h("b", "spot") as unknown as Drawing
        }
      }
      const heap = new SpotHeap()
      draw(() => core.drawOwn(heap))
      expect(element.innerHTML).toBe(`<b>spot</b><slot></slot>`)
      heap.add(7)
      core.flush()
      expect(element.innerHTML).toBe(`<slot></slot>`)
      heap.clear()
      core.flush()
      expect(element.innerHTML).toBe(`<b>spot</b><slot></slot>`)
    })

    test("`to draw each item` wraps each item;  one that throws shows its stand-in, and the rest keeps drawing", () => {
      const pile = new SpotPile()
      pile.add(new PlainCard({ rank: "ace" }), new Card({ rank: 3, isBroken: true }))
      draw(() => core.drawItems(pile))
      expect(element.innerHTML).toBe(
        `<div class="spot"><i>hearts</i></div>` +
          `<span class="spell-draw-error" role="alert" title="no spot for a broken card">⚠ SpotPile can't draw</span>`
      )

      pile.add(new PlainCard({ rank: 4, suit: "spades" }))
      core.flush()
      expect(element.querySelectorAll(".spot")).toHaveLength(2)
    })
  })

  test("@prop takes a read-only `as const` list", () => {
    expect(new Card({ rank: "king" }).value).toBe(3)
  })
})

describe("a page's sections appear top-down as their reads answer (epic `solid-2-final` P33, TLDR 68)", () => {
  let page: ReturnType<typeof parseHTML>
  let element: HTMLElement
  let dispose: (() => void) | undefined

  beforeAll(() => {
    page = parseHTML("<!doctype html><html><head></head><body></body></html>")
    for (const name of ["window", "document", "Node", "Element", "HTMLElement", "Event", "CustomEvent"]) {
      vi.stubGlobal(name, page[name as keyof typeof page])
    }
    useSolid({ createSignal, getObserver, flush })
  })

  beforeEach(() => {
    element = page.document.createElement("div")
    page.document.body.appendChild(element)
    core.appRoot = element
    vi.spyOn(core.console, "error").mockImplementation(() => undefined)
  })

  afterEach(() => {
    dispose?.()
    dispose = undefined
    element.remove()
    core.appRoot = undefined
    vi.restoreAllMocks()
  })

  /** A moment for the answers to land, then a flush. */
  async function settle() {
    await new Promise((resolve) => setTimeout(resolve, 5))
    core.flush()
  }

  /** What each of a drawing's sections shows, top-down. */
  function shown(): string[] {
    return [...element.querySelectorAll("section")].map((section) => section.textContent ?? "")
  }

  /**
   * Three sections, each a read that waits for its own answer:  what `answer` resolves.
   * - `Kind`:  the class drawing them, a page or a plain thing.
   */
  function drawThreeSlowSections(Kind: typeof Page | typeof Thing) {
    const answers: Record<string, (text: string) => void> = {}
    class Sections extends (Kind as typeof Thing) {
      draw(): Drawing {
        return ["top", "middle", "bottom"].map((name) => {
          const answer = new Promise<string>((resolve) => (answers[name] = resolve))
          const read = createMemo(() => answer)
          return h("section", {}, () => core.whileWaiting(() => read() as unknown as Drawing))
        }) as unknown as Drawing
      }
    }
    dispose = render(() => core.drawThing(new Sections()), element)
    core.flush()
    return answers
  }

  test("on a page:  the bottom read answering first waits for the two above it", async () => {
    const answers = drawThreeSlowSections(Page)
    const waiting = core.message("waiting")
    expect(shown()).toEqual([waiting, waiting, waiting])

    answers.bottom("Bottom")
    await settle()
    expect(shown()).toEqual([waiting, waiting, waiting])

    answers.top("Top")
    await settle()
    expect(shown()).toEqual(["Top", waiting, waiting])

    answers.middle("Middle")
    await settle()
    expect(shown()).toEqual(["Top", "Middle", "Bottom"])
  })

  test("anywhere else, each shows as it answers", async () => {
    const answers = drawThreeSlowSections(Thing)
    const waiting = core.message("waiting")
    answers.bottom("Bottom")
    await settle()
    expect(shown()).toEqual([waiting, waiting, "Bottom"])
  })
})
