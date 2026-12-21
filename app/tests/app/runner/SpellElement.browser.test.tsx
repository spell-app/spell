import { describe, expect, onTestFinished, test, vi } from "vite-plus/test"
import { flush } from "solid-js"
import h from "@solidjs/h"

import { Steps, peekProp } from "spell/util"
import { core, h as coreH, App, List, View, ViewableList, Thing } from "spell/parser/core"
import { TSWriter } from "spell/parser/parser/writers/TSWriter"
import { E } from "spell/ui/core"
import { RootLoader } from "spell/ui/components/ui-root"
import { ElementFixture } from "spell/test-helpers/ElementFixture"
import { SolidDiagnostics } from "spell/test-helpers/SolidDiagnostics"
import { spanishMessages } from "spell/parser/spell/languages/es/messages"
import { installSpellElements, SpellElement } from "spell/app/app/runner/SpellElement"

import "spell/app/app/solid/trackersOnSolid"

/**
 * A view's own element (epic `drawable-thing`, P3).
 * - A project's last line defines its view classes' elements,
 *   and each draws its `thing` in its own shadow root, as a Spell UI element does.
 */
describe("SpellElement", () => {
  installSpellElements(core)

  /** A card that draws its rank. */
  class Card extends View {
    get rank() {
      return this.getProp("rank")
    }
    set rank(value) {
      this.setProp("rank", value)
    }
    draw(): ReturnType<View["draw"]> {
      return (h("span", { class: "rank" }, () => `${this.rank}`) as unknown as () => ReturnType<View["draw"]>)()
    }
  }

  test("a project's view class gets its tag, defined on the page once the class is whole", async () => {
    core.defineElement(Card, "Solitaire")
    await Promise.resolve()
    expect(customElements.get("solitaire-card")).toBeDefined()
  })

  test("the element draws its thing, live, in its own shadow root, with the page's styles", async () => {
    core.defineElement(Card, "Solitaire")
    await Promise.resolve()
    const card = new Card()
    card.rank = "ace"
    const element = await ElementFixture.render<HTMLElement & { thing?: Card }>("<solitaire-card></solitaire-card>")
    element.thing = card
    flush()
    expect(element.shadowRoot!.querySelector(".rank")?.textContent).toBe("ace")
    expect(element.shadowRoot!.adoptedStyleSheets.length).toBeGreaterThan(0)

    card.rank = "king"
    core.flush()
    expect(element.shadowRoot!.querySelector(".rank")?.textContent).toBe("king")
  })

  test("the project's stylesheet reaches inside a view, and one installed later too (epic `language`, Q13)", async () => {
    class Shelf extends View {
      draw(): ReturnType<View["draw"]> {
        return (h("p", { class: "inside-a-view" }, "hi") as unknown as () => ReturnType<View["draw"]>)()
      }
    }
    core.defineElement(Shelf, "Styled")
    await Promise.resolve()
    core.installStyles("project-a", ".inside-a-view { color: rgb(1, 2, 3) }")
    const element = await ElementFixture.render<HTMLElement & { thing?: Shelf }>("<styled-shelf></styled-shelf>")
    element.thing = new Shelf()
    flush()
    const inside = element.shadowRoot!.querySelector(".inside-a-view")!
    expect(getComputedStyle(inside).color).toBe("rgb(1, 2, 3)")
    core.installStyles("project-b", ".inside-a-view { background-color: rgb(4, 5, 6) }")
    expect(getComputedStyle(inside).backgroundColor).toBe("rgb(4, 5, 6)")
  })

  test("each `.css` file keeps its own sheet, named by its path:  installing one replaces only it", () => {
    const page = "@group/console/page.css"
    const explorer = "@group/explorer/explorer.css"
    onTestFinished(() => {
      for (const name of [page, explorer]) {
        core.installStyles(name, "")
        document.getElementById(`--spell-styles--${name}--`)?.remove()
      }
    })
    const sheetText = () => [...core.projectSheet()!.cssRules].map((rule) => rule.cssText).join(" ")
    const styleText = (name: string) => document.getElementById(`--spell-styles--${name}--`)?.textContent

    core.installStyles(page, ".page-layout { color: red; }")
    core.installStyles(explorer, ".tree-pane { color: blue; }")
    expect(sheetText()).toContain(".page-layout")
    expect(sheetText()).toContain(".tree-pane")
    expect(styleText(page)).toBe(".page-layout { color: red; }")
    expect(styleText(explorer)).toBe(".tree-pane { color: blue; }")

    core.installStyles(page, ".page-layout { color: green; }")
    expect(sheetText()).toContain("color: green")
    expect(sheetText()).not.toContain("color: red")
    expect(sheetText()).toContain(".tree-pane")
    expect(styleText(page)).toBe(".page-layout { color: green; }")
    expect(styleText(explorer)).toBe(".tree-pane { color: blue; }")
  })

  test("a loop in a live value draws its items, and follows them (epic `language`, r2)", async () => {
    class Books extends View {
      get names() {
        return this.getProp("names") as List<string>
      }
      set names(value) {
        this.setProp("names", value)
      }
      draw(): ReturnType<View["draw"]> {
        // as compiled:  `{for each name in its names: <span>...}`
        const live = () => core.listDrawn(core.map(this.names, (name: string) => h("span", { class: "book" }, name)))
        return (h("div", { class: "x" }, live) as unknown as () => ReturnType<View["draw"]>)()
      }
    }
    core.defineElement(Books, "Looped")
    await Promise.resolve()
    const books = new Books()
    books.names = new List<string>().append("a", "b")
    const element = await ElementFixture.render<HTMLElement & { thing?: Books }>("<looped-books></looped-books>")
    element.thing = books
    flush()
    const shown = () => [...element.shadowRoot!.querySelectorAll(".book")].map((it) => it.textContent)
    expect(shown()).toEqual(["a", "b"])
    books.names = new List<string>().append("c")
    core.flush()
    expect(shown()).toEqual(["c"])
  })

  test("a live value holding a listener reaches the element's own event (Star Wars' modal)", async () => {
    // as compiled:  core's `h()` hands `on-ui-closed` to the element by a ref, so Solid's dev build logs no
    // `LOWERCASE_EVENT_ATTRIBUTE` (the test fails on any warning)
    let closed = 0
    class Crawl extends View {
      draw(): ReturnType<View["draw"]> {
        return (
          coreH("ui-modal", { "on-ui-closed": () => () => closed++ }) as unknown as () => ReturnType<View["draw"]>
        )()
      }
    }
    core.defineElement(Crawl, "Listened")
    await Promise.resolve()
    const element = await ElementFixture.render<HTMLElement & { thing?: Crawl }>("<listened-crawl></listened-crawl>")
    element.thing = new Crawl()
    flush()
    const modal = element.shadowRoot!.querySelector("ui-modal")!
    expect(closed).toBe(0)
    modal.dispatchEvent(new CustomEvent("ui-closed"))
    expect(closed).toBe(1)
  })

  test("a tick box's or select's `ui-changed` reaches a listener written either way:  `on-ui-changed` or `onUi-changed`", async () => {
    // as compiled:  `on-ui-changed`, the documented spelling, a live value holding it;
    // `onUi-changed`, Solid's own, the listener itself;  neither warns (the test fails on any warning)
    const heard: string[] = []
    class Choices extends View {
      draw(): ReturnType<View["draw"]> {
        return (
          coreH(
            "div",
            coreH("ui-checkbox", { "on-ui-changed": () => () => heard.push("dashed tick") }, "A"),
            coreH("ui-checkbox", { "onUi-changed": () => heard.push("Solid's tick") }, "B"),
            coreH("ui-select", { "onUi-changed": (event: CustomEvent) => heard.push(`picked ${event.detail.value}`) })
          ) as unknown as () => ReturnType<View["draw"]>
        )()
      }
    }
    core.defineElement(Choices, "Either")
    await Promise.resolve()
    const element = await ElementFixture.render<HTMLElement & { thing?: Choices }>("<either-choices></either-choices>")
    element.thing = new Choices()
    flush()
    const [a, b] = element.shadowRoot!.querySelectorAll("ui-checkbox")
    a!.dispatchEvent(new CustomEvent("ui-changed"))
    b!.dispatchEvent(new CustomEvent("ui-changed"))
    element
      .shadowRoot!.querySelector("ui-select")!
      .dispatchEvent(new CustomEvent("ui-changed", { detail: { value: "x" } }))
    expect(heard).toEqual(["dashed tick", "Solid's tick", "picked x"])
  })

  test("its type's own <css> is adopted after the page's, its super-types' first", async () => {
    class Note extends View {
      static css = ".note { color: rgb(1, 2, 3) }"
      draw(): ReturnType<View["draw"]> {
        return (h("p", { class: "note" }, "hi") as unknown as () => ReturnType<View["draw"]>)()
      }
    }
    class Memo extends Note {
      static css = ".note { background-color: rgb(4, 5, 6) }"
    }
    core.defineElement(Note, "Note")
    core.defineElement(Memo, "Note")
    await Promise.resolve()
    const element = await ElementFixture.render<HTMLElement & { thing?: Memo }>("<note-memo></note-memo>")
    element.thing = new Memo()
    flush()
    const note = element.shadowRoot!.querySelector(".note")!
    expect(getComputedStyle(note).color).toBe("rgb(1, 2, 3)")
    expect(getComputedStyle(note).backgroundColor).toBe("rgb(4, 5, 6)")
  })

  test("loads the Spell UI families its drawing uses, a Spanish program's <es-*> tags and values too (J96)", async () => {
    // what the runner does for a Spanish program, before it runs it
    await RootLoader.useLanguage("es")
    /** A Spanish card:  its own colour words, as Spell UI's Spanish tag takes them. */
    class Carta extends View {
      color = "rojo"
      draw(): ReturnType<View["draw"]> {
        const text = h("es-texto", { tamano: "gigante", "prop:color": () => this.color }, "🂱")
        return (text as unknown as () => ReturnType<View["draw"]>)()
      }
    }
    core.defineElement(Carta, "Solitario")
    await Promise.resolve()
    const element = await ElementFixture.render<HTMLElement & { thing?: Carta }>("<solitario-carta></solitario-carta>")
    element.thing = new Carta()
    flush()
    // nothing but the card loads `<ui-text>`'s family:  the card's shadow root is no root's content
    await customElements.whenDefined("es-texto")
    const texto = element.shadowRoot!.querySelector("es-texto") as E.DOMElement
    await texto.ready
    await ElementFixture.settle()
    expect(texto.shadowRoot!.querySelector("span")!.className).toBe("ui massive red text")
  })

  test("defining it again, as a program run again does, keeps the tag", () => {
    const defined = customElements.get("solitaire-card")
    core.defineElement(Card, "Solitaire")
    expect(customElements.get("solitaire-card")).toBe(defined)
  })

  test("an app mounts as <arcade-app>:  its shadow root a slot, its drawing the element's children (elemental-spell Q62)", async () => {
    /** An app, its element named for its project:  `core.defineElement(this, "Arcade", "App")`. */
    class Arcade extends App {
      static elementTag = core.defineElement(this, "Arcade", "App")
      draw(): ReturnType<View["draw"]> {
        return (h("div", { class: "Board" }, "board") as unknown as () => ReturnType<View["draw"]>)()
      }
    }
    expect(Arcade.elementTag).toBe("arcade-app")
    await Promise.resolve()
    const root = document.createElement("div")
    document.body.append(root)
    core.mountApp(new Arcade(), root)
    flush()
    const element = root.querySelector("arcade-app")!
    expect(element).not.toBeNull()
    // the board is the element's child, where the project's styles reach it:  not inside its shadow root
    expect(element.querySelector(":scope > .Board")?.textContent).toBe("board")
    expect(element.shadowRoot!.querySelector("slot")).not.toBeNull()
    expect(element.shadowRoot!.querySelector(".Board")).toBeNull()
    root.remove()
  })

  describe("a plain view lays out as its drawing:  no box of its own between its parent and what it draws", () => {
    /** A view drawing one `<ui-card>`, as an entity card does. */
    class Tile extends View {
      draw(): ReturnType<View["draw"]> {
        return (h("ui-card", {}, "a tile") as unknown as () => ReturnType<View["draw"]>)()
      }
    }
    /** A view drawing one `<ui-segment height="fluid">`, as a panel filling its column does. */
    class Panel extends View {
      draw(): ReturnType<View["draw"]> {
        return (h("ui-segment", { height: "fluid" }, "a panel") as unknown as () => ReturnType<View["draw"]>)()
      }
    }
    /** A view drawing two elements:  one box still holds them. */
    class Pair extends View {
      draw(): ReturnType<View["draw"]> {
        const pair = [h("ui-card", {}, "one"), h("ui-card", {}, "two")]
        return pair.map((it) => (it as unknown as () => unknown)()) as unknown as ReturnType<View["draw"]>
      }
    }

    /** Render `html`, once `Tile`, `Panel` and `Pair` and the Spell UI families they draw are defined. */
    async function rendered(html: string): Promise<HTMLElement> {
      await Promise.all([import("spell/ui/components/ui-card"), import("spell/ui/components/ui-segment")])
      await import("spell/ui/components/ui-stack")
      core.defineElement(Tile, "Layout")
      core.defineElement(Panel, "Layout")
      core.defineElement(Pair, "Layout")
      await Promise.resolve()
      const element = await ElementFixture.render<HTMLElement>(html)
      onTestFinished(() => element.remove())
      await ElementFixture.settle(element)
      await ElementFixture.settle(element)
      return element
    }

    /** The `.ui.card` box `<ui-card>` draws inside `view`. */
    function cardIn(view: Element): HTMLElement {
      const card = view.shadowRoot!.querySelector("ui-card") as E.DOMElement
      return card.shadowRoot!.querySelector(".ui.card") as HTMLElement
    }

    test("a <ui-card> it draws is a card of the <ui-cards columns> around it:  two to a row, filling the width", async () => {
      const cards = await rendered(
        `<ui-cards columns="2" style="display: block; width: 800px"><layout-tile></layout-tile><layout-tile></layout-tile><layout-tile></layout-tile></ui-cards>`
      )
      const tiles = [...cards.querySelectorAll("layout-tile")]
      for (const tile of tiles) expect(getComputedStyle(tile).display).toBe("contents")
      const card = tiles[0]!.shadowRoot!.querySelector("ui-card") as E.DOMElement
      await expect.poll(() => card.matches(":state(in-cards)")).toBe(true)
      const [first, second, third] = tiles.map((tile) => cardIn(tile).getBoundingClientRect())
      // two to a row:  each near half the group's width, the third on the next row
      expect(first!.width).toBeGreaterThan(300)
      expect(first!.width).toBeLessThan(400)
      expect(second!.top).toBe(first!.top)
      expect(third!.top).toBeGreaterThan(first!.bottom)
    })

    test("its card's climb past it reads its state, never its computed style:  no style recalculation per part", async () => {
      const cards = await rendered(
        `<ui-cards columns="2" style="display: block; width: 800px"><layout-tile></layout-tile><layout-tile></layout-tile></ui-cards>`
      )
      const tiles = [...cards.querySelectorAll("layout-tile")]
      const spy = vi.spyOn(window, "getComputedStyle")
      onTestFinished(() => spy.mockRestore())
      for (const tile of tiles) E.PartContext.refreshInside(tile)
      expect(spy).not.toHaveBeenCalled()
      for (const tile of tiles) {
        const card = tile.shadowRoot!.querySelector("ui-card") as E.DOMElement
        expect(card.matches(":state(in-cards)")).toBe(true)
      }
    })

    test("a <ui-segment height=fluid> it draws fills its column's height", async () => {
      const stack = await rendered(`<ui-stack style="height: 400px"><layout-panel></layout-panel></ui-stack>`)
      const panel = stack.querySelector("layout-panel")!
      const segment = panel.shadowRoot!.querySelector("ui-segment") as E.DOMElement
      const box = () => (segment.shadowRoot!.querySelector(".ui.segment") as HTMLElement).getBoundingClientRect()
      await expect.poll(() => Math.round(box().height)).toBe(400)
    })

    /**
     * A share of a row inside a view (epic `editor` P50):  the work project's repro, 800px wide.
     * - `<space width="50%" />` drawn by a view, then a segment, in a horizontal stack:
     *   the space is half the row, and the segment starts where it ends.
     * - Written straight into the stack it always was;  inside a view with a box of its own it was 50% of nothing.
     */
    describe('a share of a row it draws (`width="50%"`) is a share of the row around it', () => {
      /** A view drawing one `<ui-space width="50%">`, as the repro's `gap` does. */
      class Gap extends View {
        draw(): ReturnType<View["draw"]> {
          return (h("ui-space", { width: "50%", height: "2em" }) as unknown as () => ReturnType<View["draw"]>)()
        }
      }
      /** The same, through an if-chain, as `<if its wide is yes> ... <otherwise> ... </>` compiles. */
      class ChosenGap extends View {
        get wide() {
          return this.getProp("wide")
        }
        set wide(value) {
          this.setProp("wide", value)
        }
        draw(): ReturnType<View["draw"]> {
          const space = (width: string) => () => [h("ui-space", { width, height: "2em" })]
          return [() => core.drawIf(() => this.wide, space("50%"), space("25%"))] as unknown as ReturnType<View["draw"]>
        }
      }

      /** A view drawing TWO spaces, a quarter each:  it keeps a box of its own. */
      class TwoGaps extends View {
        draw(): ReturnType<View["draw"]> {
          const gaps = [h("ui-space", { width: "25%", height: "2em" }), h("ui-space", { width: "25%", height: "2em" })]
          return gaps.map((it) => (it as unknown as () => unknown)()) as unknown as ReturnType<View["draw"]>
        }
      }
      /** The repro's gap, draggable:  its box carries the drag, so it keeps it. */
      class DraggableGap extends Gap {
        static draggable = true
      }

      /** What `Row` draws next:  the view's tag, and its thing. */
      let inTheRow: { tag: string; thing: View } | undefined

      /** The repro's `row`:  a view drawing a horizontal stack, 800px wide, of `inTheRow`'s view, then a segment. */
      class Row extends View {
        draw(): ReturnType<View["draw"]> {
          const { tag, thing } = inTheRow!
          const view = h(tag, { ref: (element: HTMLElement & { thing?: View }) => (element.thing = thing) })
          const segment = h("ui-segment", null, "Right half")
          const stack = h("ui-stack", { direction: "horizontal", style: "width: 800px; gap: 0" }, view, segment)
          return (stack as unknown as () => ReturnType<View["draw"]>)()
        }
      }

      /**
       * The repro's row, drawn by a view, as Spell draws it:  `tag`'s view, then a segment;  its stack and both boxes.
       * - In a view's shadow root, where the row's rule for a view that keeps its box is (`STATES_CSS`).
       */
      async function row(tag: string, thing: View) {
        await Promise.all([import("spell/ui/components/ui-space"), import("spell/ui/components/ui-segment")])
        await import("spell/ui/components/ui-stack")
        for (const Class of [Gap, ChosenGap, TwoGaps, DraggableGap, Row]) core.defineElement(Class, "Shares")
        await Promise.resolve()
        inTheRow = { tag, thing }
        const rowElement = await ElementFixture.render<HTMLElement & { thing?: View }>("<shares-row></shares-row>")
        onTestFinished(() => rowElement.remove())
        rowElement.thing = new Row()
        flush()
        await ElementFixture.settle(rowElement)
        await expect.poll(() => rowElement.shadowRoot?.querySelector("ui-stack")).toBeTruthy()
        const stack = rowElement.shadowRoot!.querySelector("ui-stack") as HTMLElement
        const view = stack.querySelector(tag) as HTMLElement & { thing?: View }
        await ElementFixture.settle(stack)
        await ElementFixture.settle(stack)
        const left = stack.getBoundingClientRect().left
        const space = () => view.shadowRoot!.querySelector("ui-space")!.getBoundingClientRect()
        const segment = () => {
          const host = stack.querySelector("ui-segment") as E.DOMElement
          return (host.shadowRoot!.querySelector(".ui.segment") as HTMLElement).getBoundingClientRect()
        }
        return { view, left, space, segment, stack }
      }

      /**
       * A view that keeps its box shares the row (Q102, C):  it grows to the room the segment leaves, so a share of
       * the row it draws is that share of its box, never of nothing.
       */
      async function expectSharesTheRow(tag: string, thing: View, share: number): Promise<void> {
        const { view, left, space, segment } = await row(tag, thing)
        await expect.poll(() => view.matches(":state(keeps-its-box)")).toBe(true)
        expect(view.matches(":state(lays-out-as-drawing)")).toBe(false)
        const box = () => view.getBoundingClientRect()
        // the view and the segment fill the row between them, the segment as wide as its words
        await expect.poll(() => Math.round(box().width + segment().width)).toBe(800)
        expect(box().width).toBeGreaterThan(500)
        expect(Math.round(segment().left - left)).toBe(Math.round(box().width))
        // what it draws is its share of the view's box, which is no longer 0
        expect(Math.round(space().width)).toBe(Math.round(box().width * share))
      }

      test("a plain view's:  the space is 400px of 800, the segment starts at 400", async () => {
        const { view, left, space, segment } = await row("shares-gap", new Gap())
        await expect.poll(() => view.matches(":state(lays-out-as-drawing)")).toBe(true)
        await expect.poll(() => Math.round(space().width)).toBe(400)
        expect(Math.round(segment().left - left)).toBe(400)
      })

      test("through an <if> / <otherwise>:  the same, and the other branch's share once it flips", async () => {
        const gap = new ChosenGap()
        gap.wide = true
        const { view, left, space, segment } = await row("shares-chosen-gap", gap)
        await expect.poll(() => view.matches(":state(lays-out-as-drawing)")).toBe(true)
        await expect.poll(() => Math.round(space().width)).toBe(400)
        expect(Math.round(segment().left - left)).toBe(400)
        gap.wide = false
        core.flush()
        await expect.poll(() => Math.round(space().width)).toBe(200)
        expect(Math.round(segment().left - left)).toBe(200)
      })

      test("a view drawing two elements keeps its box, and shares the row:  each quarter is a quarter of its box", async () => {
        await expectSharesTheRow("shares-two-gaps", new TwoGaps(), 0.25)
      })

      test("a draggable view keeps its box, and shares the row:  its half is half its box", async () => {
        await expectSharesTheRow("shares-draggable-gap", new DraggableGap(), 0.5)
      })
    })

    test("a view drawing several elements, or whose tag the page gives a display, keeps its box;  its card is no group's", async () => {
      const cards = await rendered(
        `<ui-cards columns="2" style="display: block; width: 800px"><layout-pair></layout-pair><layout-tile style="display: block"></layout-tile></ui-cards>`
      )
      const pair = cards.querySelector("layout-pair")!
      const tile = cards.querySelector("layout-tile")!
      expect(getComputedStyle(pair).display).not.toBe("contents")
      expect(pair.matches(":state(lays-out-as-drawing)")).toBe(false)
      expect(getComputedStyle(tile).display).toBe("block")
      expect(tile.matches(":state(lays-out-as-drawing)")).toBe(false)
      const card = tile.shadowRoot!.querySelector("ui-card")!
      await ElementFixture.tick()
      expect(card.matches(":state(in-cards)")).toBe(false)
    })
  })

  describe("a program draws a view as its element (P5)", () => {
    /** A card that draws its rank as a button, counting its clicks;  a rank of `bad` throws. */
    class Ace extends View {
      static elementTag = core.defineElement(this, "Game")
      clicks = 0
      get rank() {
        return this.getProp("rank")
      }
      set rank(value) {
        this.setProp("rank", value)
      }
      draw(): ReturnType<View["draw"]> {
        if (this.rank === "bad") throw new Error("no such rank")
        const button = h("button", { onClick: (_event: Event) => this.clicks++ }, () => `${this.rank}`)
        return (button as unknown as () => ReturnType<View["draw"]>)()
      }
    }
    /** The game:  draws its two cards. */
    class Table extends App {
      cards = [new Ace(), new Ace()]
      draw(): ReturnType<View["draw"]> {
        const children = this.cards.map((card) => () => core.drawThing(card))
        return (h("div", { class: "table" }, ...children) as unknown as () => ReturnType<View["draw"]>)()
      }
    }

    test("each card is its own element;  one that can't draw shows its own error;  a change redraws only its card", async () => {
      const table = new Table()
      table.cards[0]!.rank = "ace"
      table.cards[1]!.rank = "bad"
      const root = document.createElement("div")
      document.body.append(root)
      core.mountApp(table, root)
      flush()
      const [ace, bad] = [...root.querySelectorAll("game-ace")] as Array<HTMLElement & { ready: Promise<void> }>
      await Promise.all([ace!.ready, bad!.ready])
      flush()
      const button = ace!.shadowRoot!.querySelector("button")!
      expect(button.textContent).toBe("ace")
      expect(bad!.shadowRoot!.textContent).toContain("can't draw")

      // `draw()` read the rank to choose:  it runs again, inside the card's element;  nothing else is drawn again
      const badDrawing = bad!.shadowRoot!.firstElementChild
      table.cards[0]!.rank = "king"
      core.flush()
      expect([...root.querySelectorAll("game-ace")]).toEqual([ace, bad])
      expect(bad!.shadowRoot!.firstElementChild).toBe(badDrawing)
      expect(ace!.shadowRoot!.querySelector("button")!.textContent).toBe("king")
      expect(button.isConnected).toBe(false)

      ace!.shadowRoot!.querySelector("button")!.click()
      expect(table.cards[0]!.clicks).toBe(1)
      root.remove()
    })
  })

  describe("a view's outline handlers run for its element's own mouse events (epic elemental-spell P5)", () => {
    /** A chit, its handlers what `- on mouse down:` and `- on right click:` in its outline compile to. */
    class Chit extends View {
      static elementTag = core.defineElement(this, "Tray")
      heard: unknown[] = []
      onMouseDown(event: { type: string }) {
        this.heard.push({ type: event.type })
      }
      onRightClick(event: { type: string }) {
        this.heard.push({ type: event.type })
      }
      draw(): ReturnType<View["draw"]> {
        return (h("span", {}, "chit") as unknown as () => ReturnType<View["draw"]>)()
      }
    }
    /** A board drawing its chit, with a `- on mouse down:` of its own. */
    class Board extends View {
      static elementTag = core.defineElement(this, "Tray")
      chit = new Chit()
      heard: unknown[] = []
      onMouseDown(event: { type: string }) {
        this.heard.push({ type: event.type })
      }
      draw(): ReturnType<View["draw"]> {
        return (h("div", {}, () => core.drawThing(this.chit)) as unknown as () => ReturnType<View["draw"]>)()
      }
    }

    test("the innermost thing with a handler takes the event, handed spell's name for it", async () => {
      const board = new Board()
      const root = document.createElement("div")
      document.body.append(root)
      root.append(core.drawThing(board) as unknown as Node)
      flush()
      const boardElement = root.querySelector("tray-board") as HTMLElement & { ready: Promise<void> }
      await boardElement.ready
      flush()
      const chitElement = boardElement.shadowRoot!.querySelector("tray-chit") as HTMLElement & { ready: Promise<void> }
      await chitElement.ready
      const press = (element: HTMLElement, type: string) =>
        element.dispatchEvent(new MouseEvent(type, { bubbles: true, composed: true }))

      // the chit's handler runs, and the board's doesn't:  spell swallows an event its handler caught
      press(chitElement, "mousedown")
      await Promise.resolve()
      expect(board.chit.heard).toEqual([{ type: "mouse-down" }])
      expect(board.heard).toEqual([])
      // the board's, for a press on the board itself
      press(boardElement, "mousedown")
      await Promise.resolve()
      expect(board.heard).toEqual([{ type: "mouse-down" }])
      // a right click is `contextmenu`;  an event with no handler does nothing
      press(chitElement, "contextmenu")
      press(chitElement, "mouseup")
      await Promise.resolve()
      expect(board.chit.heard).toEqual([{ type: "mouse-down" }, { type: "right-click" }])
      root.remove()
    })
  })

  describe("a view's dates line reaches the views inside it, however deep (epic `spell-main` P15, Q14)", () => {
    // this year's December 9th:  short numeric leaves its year out
    const year = new Date().getFullYear()
    const yy = String(year % 100).padStart(2, "0")
    const created = new Date(year, 11, 9, 12, 11, 5)
    type Drawn = ReturnType<View["draw"]>
    /** A fact:  its date, as the views around it say;  no line of its own. */
    class Fact extends View {
      static elementTag = core.defineElement(this, "Dated")
      draw(): Drawn {
        return (h("span", { class: "when" }, () => core.dateShown(created)) as unknown as () => Drawn)()
      }
    }
    /** A fact that says its own:  short numeric. */
    class ShortFact extends Fact {
      static elementTag = core.defineElement(this, "Dated")
      static datesShown = "short numeric date and time"
    }
    /** A card holding a fact and a short fact;  no line of its own. */
    class Card extends View {
      static elementTag = core.defineElement(this, "Dated")
      fact = new Fact()
      short = new ShortFact()
      draw(): Drawn {
        return (
          h(
            "div",
            {},
            () => core.drawThing(this.fact),
            () => core.drawThing(this.short)
          ) as unknown as () => Drawn
        )()
      }
    }
    /** A job title:  numeric datetimes, with seconds, for all it draws. */
    class JobTitle extends View {
      static elementTag = core.defineElement(this, "Dated")
      static datesShown = "numeric date and time"
      card = new Card()
      draw(): Drawn {
        return (h("div", {}, () => core.drawThing(this.card)) as unknown as () => Drawn)()
      }
      /** What a click handler's `&` compiles to in a view's method. */
      clicked() {
        return core.joined("Created ", created, "", this)
      }
    }

    /** The element drawn for `tag` inside `host`'s shadow root, once it's ready. */
    async function inside(host: Element, tag: string): Promise<HTMLElement> {
      const element = host.shadowRoot!.querySelector(tag) as HTMLElement & { ready: Promise<void> }
      await element.ready
      flush()
      return element
    }

    test("a view inside follows the outer view's line, two views deep;  one with its own keeps its own", async () => {
      const title = new JobTitle()
      const root = document.createElement("div")
      document.body.append(root)
      onTestFinished(() => root.remove())
      root.append(core.drawThing(title) as unknown as Node)
      flush()
      const titleElement = root.querySelector("dated-job-title") as HTMLElement & { ready: Promise<void> }
      await titleElement.ready
      flush()
      const card = await inside(titleElement, "dated-card")
      const fact = await inside(card, "dated-fact")
      const short = await inside(card, "dated-short-fact")
      expect(fact.shadowRoot!.querySelector(".when")?.textContent).toBe(`12/09/${yy} 12:11:05`)
      expect(short.shadowRoot!.querySelector(".when")?.textContent).toBe("12/09 12:11")
      // its handler, with no drawing around it, says it as its view was drawn;  code outside any view, the program's
      expect(title.clicked()).toBe(`Created 12/09/${yy} 12:11:05`)
      expect(core.joined("Created ", created)).toBe(`Created December 9, ${year}`)
    })

    test("a fact drawn on its own, outside the job title, follows the program's line", async () => {
      core.showDatesAs("short numeric date and time")
      onTestFinished(() => core.showDatesAs("plain"))
      const root = document.createElement("div")
      document.body.append(root)
      onTestFinished(() => root.remove())
      root.append(core.drawThing(new Fact()) as unknown as Node)
      flush()
      const fact = root.querySelector("dated-fact") as HTMLElement & { ready: Promise<void> }
      await fact.ready
      flush()
      expect(fact.shadowRoot!.querySelector(".when")?.textContent).toBe("12/09 12:11")
    })
  })

  describe("a viewable list's items are its element's children (P6)", () => {
    /** A card, drawn as its name. */
    class Chip extends View {
      static elementTag = core.defineElement(this, "Game")
      constructor(public label = "") {
        super()
      }
      draw(): ReturnType<View["draw"]> {
        return (h("b", {}, this.label) as unknown as () => ReturnType<View["draw"]>)()
      }
    }
    /** A pile:  its outside a box around its slot. */
    class Heap extends ViewableList<Chip> {
      static elementTag = core.defineElement(this, "Game")
      static instanceType = Chip
      draw(): ReturnType<View["draw"]> {
        return (h("div", { class: "heap" }, h("slot", {})) as unknown as () => ReturnType<View["draw"]>)()
      }
    }
    /** Two heaps, side by side. */
    class Board extends App {
      left = new Heap()
      right = new Heap()
      draw(): ReturnType<View["draw"]> {
        const heaps = [() => core.drawThing(this.left), () => core.drawThing(this.right)]
        return (h("div", {}, ...heaps) as unknown as () => ReturnType<View["draw"]>)()
      }
    }

    test("<game-heap> holds <game-chip>s, shown through its frame's slot;  a chip moved moves to the other heap", async () => {
      const board = new Board()
      const [a, b] = [new Chip("a"), new Chip("b")]
      core.append(board.left, a)
      core.append(board.left, b)
      const root = document.createElement("div")
      document.body.append(root)
      core.mountApp(board, root)
      flush()
      const [left, right] = [...root.querySelectorAll("game-heap")] as HTMLElement[]
      await ElementFixture.settle(root)
      const labels = (heap: HTMLElement) =>
        [...heap.children].map((chip) => `${chip.localName} ${chip.shadowRoot?.textContent}`)
      expect(labels(left!)).toEqual(["game-chip a", "game-chip b"])
      expect(left!.shadowRoot!.querySelector(".heap slot")).not.toBeNull()
      expect((left!.children[0] as HTMLElement).assignedSlot).toBe(left!.shadowRoot!.querySelector("slot"))

      core.remove(board.left, a)
      core.append(board.right, a)
      core.flush()
      await ElementFixture.settle(root)
      expect(labels(left!)).toEqual(["game-chip b"])
      expect(labels(right!)).toEqual(["game-chip a"])
      root.remove()
    })

    /** A heap with no drawing of its own:  its wrapper just the slot, each chip as itself. */
    class Bare extends ViewableList<Chip> {
      static elementTag = core.defineElement(this, "Game")
      static instanceType = Chip
    }
    /** A heap that draws each chip in a spot of its own (`to draw each item`). */
    class Spots extends ViewableList<Chip> {
      static elementTag = core.defineElement(this, "Game")
      static instanceType = Chip
      drawEachItem(chip: Chip): ReturnType<View["draw"]> {
        const spot = h("div", { class: "spot" }, () => core.drawThing(chip))
        return (spot as unknown as () => ReturnType<View["draw"]>)()
      }
    }

    test("by default its wrapper is just its slot;  `to draw each item` puts each chip in a spot, as its children (P20)", async () => {
      const [bare, spots] = [new Bare(), new Spots()]
      core.append(bare, new Chip("a"))
      core.append(spots, new Chip("b"))
      const root = document.createElement("div")
      document.body.append(root)
      const dispose = core.mountApp({ draw: () => [core.drawThing(bare), core.drawThing(spots)] }, root)
      flush()
      await ElementFixture.settle(root)
      const [bareElement, spotsElement] = [root.querySelector("game-bare")!, root.querySelector("game-spots")!]
      expect(bareElement.shadowRoot!.innerHTML).toContain("<slot></slot>")
      expect([...bareElement.children].map((child) => child.localName)).toEqual(["game-chip"])
      expect([...spotsElement.children].map((child) => child.outerHTML)).toEqual([
        expect.stringMatching(/^<div class="spot"[^>]*><game-chip[^>]*><\/game-chip><\/div>$/)
      ])
      dispose.unmount()
      root.remove()
    })

    /** A heap of a family:  a chip is in one pot at a time, so putting it in another MOVES it. */
    class Pot extends ViewableList<Chip> {
      static elementTag = core.defineElement(this, "Game")
      static instanceType = Chip
      static exclusive = true
    }

    /** `pots` drawn side by side, apart, in a new root on the page:  returns the root and how to take it down. */
    async function drawPots(...pots: Pot[]) {
      const root = document.createElement("div")
      root.style.cssText = "display: flex; gap: 50px"
      document.body.append(root)
      const mounted = core.mountApp({ draw: () => pots.map((pot) => core.drawThing(pot)) }, root)
      flush()
      await ElementFixture.settle(root)
      return { root, done: () => (mounted.unmount(), root.remove()) }
    }

    test("numbers its children for CSS:  each one's --index from 0, its own --count;  again as they change (outline-spell P27)", async () => {
      const pot = new Pot()
      core.append(pot, new Chip("a"), new Chip("b"))
      const { root, done } = await drawPots(pot)
      const element = root.querySelector("game-pot") as HTMLElement
      const indexes = () => [...element.children].map((chip) => (chip as HTMLElement).style.getPropertyValue("--index"))
      expect(indexes()).toEqual(["0", "1"])
      expect(element.style.getPropertyValue("--count")).toBe("2")

      core.append(pot, new Chip("c"))
      core.flush()
      await ElementFixture.settle(root)
      expect(indexes()).toEqual(["0", "1", "2"])
      expect(element.style.getPropertyValue("--count")).toBe("3")
      // a chip numbers no children of its own:  it would hide its pot's --count
      expect((element.children[0] as HTMLElement).style.getPropertyValue("--count")).toBe("")
      done()
    })

    /**
     * Drag `element` from its middle to `target`'s, with pointer events, as a finger does.
     * - `before`:  what to check over the target, before the pointer's let go.
     * - `pointerType`:  a finger, unless it says a mouse.
     */
    async function drag(element: HTMLElement, target: HTMLElement, before?: () => void, pointerType = "touch") {
      const at = (box: HTMLElement) => {
        const rect = box.getBoundingClientRect()
        return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
      }
      const [from, to] = [at(element), at(target)]
      const send = (on: EventTarget, type: string, { x, y }: { x: number; y: number }) =>
        on.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            composed: true,
            pointerId: 3,
            pointerType,
            clientX: x,
            clientY: y
          })
        )
      send(element, "pointerdown", from)
      for (const step of [0.25, 0.5, 0.75, 1]) {
        send(window, "pointermove", { x: from.x + (to.x - from.x) * step, y: from.y + (to.y - from.y) * step })
      }
      if (before) {
        // the page's states, as the browser draws them
        core.flush()
        await ElementFixture.settle(document.body)
        before()
      }
      send(window, "pointerup", to)
      core.flush()
      // the dragged element is gone once its thing moves:  drawn again in its new list
      await ElementFixture.settle(document.body)
      // a task:  the drag stops swallowing the click its let-go makes, which a synthetic one never does
      await new Promise((resolve) => setTimeout(resolve))
    }

    // a tray of tokens, each in one tray at a time, as `a token belongs to one tray` compiles:
    // made before any token is drawn, so the token's tag knows its `tray` (`core.elementApiOf()`)
    /** A list of a family:  dragging a token from one to another moves it. */
    class Tray extends ViewableList<Token> {
      static elementTag = core.defineElement(this, "Game")
      static exclusive = true
      // `a tray can be dropped on`
      static droppable = true
    }
    const trays = [new Tray(), new Tray()]
    /** A token, drawn as its label;  its tray is the one holding it. */
    class Token extends View {
      static elementTag = core.defineElement(this, "Game")
      // `a token can be dragged`
      static draggable = true
      constructor(public label = "") {
        super()
      }
      draw(): ReturnType<View["draw"]> {
        return (h("b", {}, this.label) as unknown as () => ReturnType<View["draw"]>)()
      }
    }
    Object.defineProperty(Token.prototype, "tray", {
      get(this: Token) {
        return Tray.ownerOf(this)
      },
      configurable: true
    })
    Object.assign(Tray, { instanceType: Token })
    /** A token whose type never says `can be dragged`. */
    class Pebble extends Token {
      static elementTag = core.defineElement(this, "Game")
      static draggable = false
    }

    /** `trays`, drawn side by side, big enough to drop on even empty:  returns the root and how to take it down. */
    async function drawTrays() {
      const root = document.createElement("div")
      root.style.cssText = "display: flex; gap: 50px"
      root.innerHTML = "<style>game-tray { display: block; min-width: 60px; min-height: 30px }</style>"
      document.body.append(root)
      const mounted = core.mountApp({ draw: () => trays.map((tray) => core.drawThing(tray)) }, root)
      flush()
      await ElementFixture.settle(root)
      return { root, done: () => (mounted.unmount(), root.remove(), trays.forEach((tray) => tray.clear())) }
    }

    test("a token its tray gives up can be dragged to another tray:  it moves there, by the trays' rules (outline-spell P28)", async () => {
      const token = new Token("a")
      core.append(trays[0]!, token)
      const { root, done } = await drawTrays()
      const element = root.querySelector("game-token") as HTMLElement
      expect(element.matches(":state(draggable)")).toBe(true)
      await drag(element, root.querySelectorAll<HTMLElement>("game-tray")[1]!)
      // nobody listens for token-drop:  it moved, as the trays' rules let it
      expect([...trays[1]!.items]).toEqual([token])
      done()
    })

    test("a mouse drag covers the page with the closed hand, and leaves nothing behind;  a finger shows no cursor", async () => {
      const token = new Token("a")
      core.append(trays[0]!, token)
      const { root, done } = await drawTrays()
      const covers = () =>
        [...document.body.children].filter((child) => (child as HTMLElement).style.cursor === "grabbing")
      const element = root.querySelector("game-token") as HTMLElement
      const target = root.querySelectorAll<HTMLElement>("game-tray")[1]!
      await drag(element, target, () => expect(covers()).toHaveLength(1), "mouse")
      // the cover hid nothing from the drop:  it landed
      expect([...trays[1]!.items]).toEqual([token])
      // gone before the next paint (`Dragging.settle()`), which a run under load may not have reached yet
      await vi.waitFor(() => expect(covers()).toEqual([]))
      const moved = root.querySelector("game-token") as HTMLElement
      await drag(moved, root.querySelectorAll<HTMLElement>("game-tray")[0]!, () => expect(covers()).toEqual([]))
      expect([...trays[0]!.items]).toEqual([token])
      done()
    })

    test("the window losing focus mid-drag takes the cover down, and puts the token back (epic `language` T29)", async () => {
      const token = new Token("a")
      core.append(trays[0]!, token)
      const { root, done } = await drawTrays()
      const covers = () =>
        [...document.body.children].filter((child) => (child as HTMLElement).style.cursor === "grabbing")
      const element = root.querySelector("game-token") as HTMLElement
      const target = root.querySelectorAll<HTMLElement>("game-tray")[1]!
      // its let-go never reaches the page:  the window lost focus first
      await drag(
        element,
        target,
        () => {
          expect(covers()).toHaveLength(1)
          window.dispatchEvent(new FocusEvent("blur"))
          expect(covers()).toEqual([])
        },
        "mouse"
      )
      expect([...trays[0]!.items]).toEqual([token])
      done()
    })

    test("`draggable when it is face up`:  a face-down token can't be dragged, a face-up one can (debut P27)", async () => {
      /** A token that drags only face up:  `- draggable when it is face up`. */
      class Domino extends Token {
        static elementTag = core.defineElement(this, "Game")
        faceUp = false
        get draggableWhen() {
          return this.faceUp
        }
      }
      const [down, up] = [new Domino("down"), new Domino("up")]
      up.faceUp = true
      core.append(trays[0]!, down)
      core.append(trays[0]!, up)
      const { root, done } = await drawTrays()
      const [downElement, upElement] = [...root.querySelectorAll("game-domino")] as HTMLElement[]
      expect(downElement!.matches(":state(draggable)")).toBe(false)
      expect(upElement!.matches(":state(draggable)")).toBe(true)
      done()
    })

    test("`on drag` runs as a drag starts, once;  `on drag cancelled` for a drop nobody takes and at Escape, never after a drop that's taken (debut P27)", async () => {
      const heard: string[] = []
      /** A token that hears its own drags. */
      class Puck extends Token {
        static elementTag = core.defineElement(this, "Game")
        onDrag() {
          heard.push("drag")
        }
        onDragCancelled() {
          heard.push("cancelled")
        }
      }
      const puck = new Puck("a")
      core.append(trays[0]!, puck)
      const { root, done } = await drawTrays()
      const nowhere = document.createElement("div")
      nowhere.style.cssText = "width: 60px; height: 60px; margin-top: 80px"
      root.after(nowhere)
      const puckElement = () => root.querySelector("game-puck") as HTMLElement
      try {
        // dropped where nothing takes it:  it slides back, and hears so
        expect(puckElement().matches(":state(draggable)")).toBe(true)
        await drag(puckElement(), nowhere)
        expect(heard).toEqual(["drag", "cancelled"])
        // taken:  no cancel
        heard.length = 0
        await drag(puckElement(), root.querySelectorAll<HTMLElement>("game-tray")[1]!)
        expect(heard).toEqual(["drag"])
        expect([...trays[1]!.items]).toEqual([puck])
        // Escape, mid-drag:  it slides back, stays where it was, and hears so
        heard.length = 0
        const element = puckElement()
        const box = element.getBoundingClientRect()
        const point = (dx: number) => ({ clientX: box.x + box.width / 2 + dx, clientY: box.y + box.height / 2 })
        const pointer = (on: EventTarget, type: string, dx: number) =>
          on.dispatchEvent(
            new PointerEvent(type, { bubbles: true, composed: true, pointerId: 3, pointerType: "touch", ...point(dx) })
          )
        pointer(element, "pointerdown", 0)
        pointer(window, "pointermove", 40)
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
        pointer(window, "pointerup", 40)
        core.flush()
        await ElementFixture.settle(document.body)
        expect(heard).toEqual(["drag", "cancelled"])
        expect([...trays[1]!.items]).toEqual([puck])
      } finally {
        nowhere.remove()
        done()
      }
    })

    test("the program hears <thing>-drop, with the thing and the list it landed on, by each of its types (outline-spell P28)", async () => {
      const token = new Token("a")
      core.append(trays[0]!, token)
      const { root, done } = await drawTrays()
      // what the program hears:  a handler answers, so the page leaves the move to it
      const heard: Array<[unknown, Record<string, unknown>]> = []
      const trigger = vi.spyOn(core, "trigger").mockImplementation((event, details) => {
        heard.push([event, details as Record<string, unknown>])
        return [true]
      })
      try {
        await drag(root.querySelector("game-token") as HTMLElement, root.querySelectorAll<HTMLElement>("game-tray")[1]!)
        expect(heard).toHaveLength(1)
        expect(heard[0]![0]).toBe("token-drop")
        expect(heard[0]![1]).toMatchObject({ token, tray: trays[1] })
        // the program decides:  it didn't move it
        expect([...trays[0]!.items]).toEqual([token])
      } finally {
        trigger.mockRestore()
        done()
      }
    })

    test("the tray under a token it would take glows;  the web's own drag events say so (outline-spell P28)", async () => {
      const token = new Token("a")
      core.append(trays[0]!, token)
      const { root, done } = await drawTrays()
      const element = root.querySelector("game-token") as HTMLElement
      const [from, to] = [...root.querySelectorAll<HTMLElement>("game-tray")] as [HTMLElement, HTMLElement]
      const heard: string[] = []
      for (const type of ["dragstart", "dragend"]) element.addEventListener(type, (event) => heard.push(event.type))
      for (const type of ["dragenter", "drop"]) to.addEventListener(type, (event) => heard.push(`tray ${event.type}`))
      await drag(element, to, () => {
        expect(to.matches(":state(accepting-drop)")).toBe(true)
        expect(from.matches(":state(accepting-drop)")).toBe(false)
        expect(element.matches(":state(dragging)")).toBe(true)
      })
      await new Promise((resolve) => requestAnimationFrame(resolve))
      expect(to.matches(":state(accepting-drop)")).toBe(false)
      expect(heard).toEqual(["dragstart", "tray dragenter", "tray drop", "dragend"])
      done()
    })

    test("a tray's own handlers hear a token come over it and land:  `dropped on it` takes the place of <thing>-drop (outline-spell P28)", async () => {
      /** A token of a sub-type:  its tray's `when a token ...` handlers run for it too. */
      class Coin extends Token {
        static elementTag = core.defineElement(this, "Game")
      }
      const coin = new Coin("a")
      core.append(trays[0]!, coin)
      const { root, done } = await drawTrays()
      // `- when a token is dragged over it:` ... as compiled, on the tray
      const heard: string[] = []
      const to = trays[1]! as Tray & Record<string, unknown>
      to.whenTokenDraggedOver = (token: Token) => heard.push(`over ${token.label}`)
      to.whenTokenDraggedOutOf = (token: Token) => heard.push(`out of ${token.label}`)
      to.whenTokenDroppedOn = (token: Token) => heard.push(`dropped ${token.label}`)
      const trigger = vi.spyOn(core, "trigger")
      try {
        await drag(root.querySelector("game-coin") as HTMLElement, root.querySelectorAll<HTMLElement>("game-tray")[1]!)
        expect(heard).toEqual(["over a", "dropped a"])
        // its handler answered:  no `coin-drop`, and the move is the handler's to make
        expect(trigger).not.toHaveBeenCalled()
        expect([...trays[0]!.items]).toEqual([coin])
      } finally {
        trigger.mockRestore()
        for (const name of ["whenTokenDraggedOver", "whenTokenDraggedOutOf", "whenTokenDroppedOn"]) delete to[name]
        done()
      }
    })

    test("a drop a tray won't take runs its `dragged out of it`, and a handler that throws goes to the console (outline-spell P28)", async () => {
      const token = new Token("a")
      core.append(trays[0]!, token)
      const { root, done } = await drawTrays()
      const heard: string[] = []
      const to = trays[1]! as Tray & Record<string, unknown>
      to.canTake = () => false
      to.whenTokenDraggedOver = () => {
        heard.push("over")
        throw new Error("oops")
      }
      to.whenTokenDraggedOutOf = () => heard.push("out of")
      to.whenTokenDroppedOn = () => heard.push("dropped")
      const error = vi.spyOn(core.console, "error").mockImplementation(() => {})
      try {
        await drag(root.querySelector("game-token") as HTMLElement, root.querySelectorAll<HTMLElement>("game-tray")[1]!)
        expect(heard).toEqual(["over", "out of"])
        expect(error).toHaveBeenCalledWith(expect.objectContaining({ message: "oops" }))
        expect([...trays[0]!.items]).toEqual([token])
      } finally {
        error.mockRestore()
        for (const name of ["canTake", "whenTokenDraggedOver", "whenTokenDraggedOutOf", "whenTokenDroppedOn"])
          delete to[name]
        done()
      }
    })

    test("a tray's `while a token is dragged over it` sets what goes back as the token lands (outline-spell P28)", async () => {
      const token = new Token("a")
      core.append(trays[0]!, token)
      const { root, done } = await drawTrays()
      /** What the handler sets:  a prop, as compiled spell's are. */
      class Sign extends Thing {
        get hint(): string {
          return this.getProp("hint") ?? ""
        }
        set hint(value: string) {
          this.setProp("hint", value)
        }
      }
      const sign = new Sign()
      const to = trays[1]! as Tray & Record<string, unknown>
      // `- while something is dragged over it:` too, but a token's own runs instead
      to.whileThingDraggedOver = () => (sign.hint = "not this one")
      to.whileTokenDraggedOver = (dragged: Token) => (sign.hint = `drop ${dragged.label} here`)
      try {
        await drag(
          root.querySelector("game-token") as HTMLElement,
          root.querySelectorAll<HTMLElement>("game-tray")[1]!,
          () => expect(sign.hint).toBe("drop a here")
        )
        expect(sign.hint).toBe("")
        expect([...trays[1]!.items]).toEqual([token])
      } finally {
        for (const name of ["whileThingDraggedOver", "whileTokenDraggedOver"]) delete to[name]
        done()
      }
    })

    test("a drag sends the page ui-dragged-over, ui-dragged-out and ui-dropped, the thing and the list in each (epic `language` P67)", async () => {
      const token = new Token("a")
      core.append(trays[0]!, token)
      const { root, done } = await drawTrays()
      const heard: Array<{ type: string; thing: unknown; list: unknown }> = []
      const names = ["ui-dragged-over", "ui-dragged-out", "ui-dropped"]
      const listen = (event: Event) => {
        const { thing, list } = (event as CustomEvent).detail
        heard.push({ type: event.type, thing, list })
      }
      for (const name of names) root.addEventListener(name, listen)
      try {
        await drag(root.querySelector("game-token") as HTMLElement, root.querySelectorAll<HTMLElement>("game-tray")[1]!)
        expect(heard[0]).toEqual({ type: "ui-dragged-over", thing: token, list: trays[1] })
        expect(heard.at(-1)).toEqual({ type: "ui-dropped", thing: token, list: trays[1] })
        expect(heard.some((each) => each.type === "ui-dragged-out")).toBe(false)
        // a drop the tray won't take:  it left
        heard.length = 0
        const to = trays[0]! as Tray & Record<string, unknown>
        to.canTake = () => false
        await drag(root.querySelector("game-token") as HTMLElement, root.querySelectorAll<HTMLElement>("game-tray")[0]!)
        Reflect.deleteProperty(to, "canTake")
        expect(heard.map((each) => each.type)).toEqual(["ui-dragged-over", "ui-dragged-out"])
      } finally {
        for (const name of names) root.removeEventListener(name, listen)
        done()
      }
    })

    test("with the program running elsewhere (a Python app's page):  a drag still sends the page events, its lines go to the program, and a desktop file is left to the browser (language I171, I166)", async () => {
      const token = new Token("a")
      core.append(trays[0]!, token)
      const { root, done } = await drawTrays()
      const to = trays[1]! as Tray & Record<string, unknown>
      // `- when a token is dropped on it:` and `- when a file is dropped on it:`, as the page file has them
      to.whenTokenDroppedOn = () => {}
      to.whenFileDroppedOn = () => {}
      const calls: string[] = []
      core.remote = {
        run: (_owner, method) => void calls.push(method),
        startWhile: (_owner, method) => void calls.push(`start ${method}`),
        endWhile: (_owner, method) => void calls.push(`end ${method}`),
        set: () => {},
        trigger: (name) => void calls.push(`trigger ${name}`)
      }
      const heard: string[] = []
      const names = ["ui-dragged-over", "ui-dragged-out", "ui-dropped", "ui-file-dragged-over"]
      const listen = (event: Event) => heard.push(event.type)
      for (const name of names) root.addEventListener(name, listen)
      try {
        const tray = root.querySelectorAll<HTMLElement>("game-tray")[1]!
        await drag(root.querySelector("game-token") as HTMLElement, tray)
        expect(heard[0]).toBe("ui-dragged-over")
        expect(heard).toContain("ui-dropped")
        expect(calls).toContain("whenTokenDroppedOn")
        // a file from the desktop:  the program can't take it there, so the browser keeps it
        const transfer = new DataTransfer()
        transfer.items.add(new File(["hi"], "notes.txt", { type: "text/plain" }))
        const enter = new DragEvent("dragenter", {
          bubbles: true,
          composed: true,
          cancelable: true,
          dataTransfer: transfer
        })
        tray.dispatchEvent(enter)
        expect(enter.defaultPrevented).toBe(false)
        expect(heard).not.toContain("ui-file-dragged-over")
      } finally {
        core.remote = undefined
        for (const name of names) root.removeEventListener(name, listen)
        for (const name of ["whenTokenDroppedOn", "whenFileDroppedOn"]) delete to[name]
        done()
      }
    })

    test("a fast drag over a tray sends ui-dragged-over at once, then at most one every 100ms, with the last place (P67, Q77)", async () => {
      const token = new Token("a")
      core.append(trays[0]!, token)
      const { root, done } = await drawTrays()
      const overs: number[] = []
      const listen = (event: Event) => overs.push((event as CustomEvent).detail.x)
      root.addEventListener("ui-dragged-over", listen)
      try {
        const element = root.querySelector("game-token") as HTMLElement
        const target = root.querySelectorAll<HTMLElement>("game-tray")[1]!
        const box = target.getBoundingClientRect()
        const from = element.getBoundingClientRect()
        const send = (on: EventTarget, type: string, x: number, y: number) =>
          on.dispatchEvent(
            new PointerEvent(type, { bubbles: true, composed: true, pointerId: 3, clientX: x, clientY: y })
          )
        send(element, "pointerdown", from.x + 5, from.y + 5)
        const y = box.y + box.height / 2
        // 20 moves over the tray, one after another
        for (let step = 0; step < 20; step++) send(window, "pointermove", box.x + 5 + step, y)
        expect(overs).toHaveLength(1)
        await new Promise((resolve) => setTimeout(resolve, 150))
        expect(overs).toEqual([overs[0], box.x + 5 + 19])
        send(window, "pointerup", box.x + 24, y)
        core.flush()
        await ElementFixture.settle(document.body)
      } finally {
        root.removeEventListener("ui-dragged-over", listen)
        done()
      }
    })

    test("a file dragged in from the desktop runs a view's file lines and sends ui-file-*;  the browser never opens it (P67, Q78)", async () => {
      /** `a drop area is a view` with `when a file is dropped on it:` and the rest, as compiled. */
      class DropArea extends View {
        static elementTag = core.defineElement(this, "Game")
        heard: string[] = []
        draw(): ReturnType<View["draw"]> {
          return (h("i", {}, "drop here") as unknown as () => ReturnType<View["draw"]>)()
        }
        whenFileDraggedOver() {
          this.heard.push("over")
        }
        whenFileDraggedOutOf() {
          this.heard.push("out")
        }
        whenFileDroppedOn(file: File) {
          this.heard.push(`dropped ${file.name}`)
        }
      }
      const area = new DropArea()
      const root = document.createElement("div")
      document.body.append(root)
      const mounted = core.mountApp({ draw: () => core.drawThing(area) }, root)
      flush()
      await ElementFixture.settle(root)
      const events: string[] = []
      const listen = (event: Event) => events.push(event.type)
      const names = ["ui-file-dragged-over", "ui-file-dragged-out", "ui-file-dropped"]
      for (const name of names) root.addEventListener(name, listen)
      const element = root.querySelector("game-drop-area") as HTMLElement
      const files = () => {
        const transfer = new DataTransfer()
        transfer.items.add(new File(["hello"], "notes.txt", { type: "text/plain" }))
        return transfer
      }
      const send = (type: string) => {
        const event = new DragEvent(type, { bubbles: true, composed: true, cancelable: true, dataTransfer: files() })
        element.dispatchEvent(event)
        return event
      }
      try {
        expect(send("dragenter").defaultPrevented).toBe(true)
        send("dragover")
        await ElementFixture.settle(root)
        expect(element.matches(":state(accepting-drop)")).toBe(true)
        send("dragleave")
        await new Promise((resolve) => setTimeout(resolve, 150))
        expect(area.heard).toEqual(["over", "out"])
        send("dragenter")
        // leaving and coming back within 100ms is never having left
        send("dragleave")
        send("dragover")
        await new Promise((resolve) => setTimeout(resolve, 150))
        expect(send("drop").defaultPrevented).toBe(true)
        await vi.waitFor(() => expect(area.heard).toContain("dropped notes.txt"))
        expect(area.heard).toEqual(["over", "out", "over", "dropped notes.txt"])
        // each dragover asked for one more, 100ms later
        expect(events).toEqual([
          "ui-file-dragged-over",
          "ui-file-dragged-over",
          "ui-file-dragged-out",
          "ui-file-dragged-over",
          "ui-file-dragged-over",
          "ui-file-dropped"
        ])
      } finally {
        for (const name of names) root.removeEventListener(name, listen)
        mounted.unmount()
        root.remove()
      }
    })

    test("a file dropped on a view in a list that isn't one, and isn't droppable, runs its file line, not the list's;  every ui-file-dragged-over has x / y (language I174)", async () => {
      /** `a stamp is a token` with `when a file is dropped on it:`:  no list, never `can be dropped on`. */
      class Stamp extends Token {
        static elementTag = core.defineElement(this, "Game")
        static draggable = false
        heard: string[] = []
        whenFileDroppedOn(file: File) {
          this.heard.push(`dropped ${file.name}`)
        }
      }
      const stamp = new Stamp("s")
      core.append(trays[0]!, stamp)
      const trayHeard: string[] = []
      const trayLine = (file: File) => trayHeard.push(`dropped ${file.name}`)
      Object.assign(trays[0]!, { whenFileDroppedOn: trayLine })
      const { root, done } = await drawTrays()
      const overs: CustomEvent[] = []
      const listen = (event: Event) => overs.push(event as CustomEvent)
      root.addEventListener("ui-file-dragged-over", listen)
      const element = root.querySelector("game-stamp") as HTMLElement
      const box = element.getBoundingClientRect()
      const send = (type: string) => {
        const transfer = new DataTransfer()
        transfer.items.add(new File(["hi"], "stamp.png", { type: "image/png" }))
        const event = new DragEvent(type, {
          bubbles: true,
          composed: true,
          cancelable: true,
          dataTransfer: transfer,
          clientX: box.x + 2,
          clientY: box.y + 3
        })
        element.dispatchEvent(event)
        return event
      }
      try {
        expect(send("dragenter").defaultPrevented).toBe(true)
        send("dragover")
        await new Promise((resolve) => setTimeout(resolve, 150))
        expect(send("drop").defaultPrevented).toBe(true)
        await vi.waitFor(() => expect(stamp.heard).toEqual(["dropped stamp.png"]))
        // the innermost view takes it:  the tray around it hears nothing
        expect(trayHeard).toEqual([])
        expect(overs.length).toBeGreaterThanOrEqual(2)
        for (const over of overs) expect(over.detail).toMatchObject({ x: box.x + 2, y: box.y + 3 })
      } finally {
        root.removeEventListener("ui-file-dragged-over", listen)
        Reflect.deleteProperty(trays[0]!, "whenFileDroppedOn")
        done()
      }
    })

    test("a Spell UI element's events reach the view's program:  `cancel uploading` cancels the page's, `while uploading` puts back (P67, r32)", async () => {
      /** `a photo box is a view` with the uploader's lines, as compiled. */
      class PhotoBox extends View {
        static elementTag = core.defineElement(this, "Game")
        heard: string[] = []
        isFull = true
        draw(): ReturnType<View["draw"]> {
          return (h("i", {}, "photos") as unknown as () => ReturnType<View["draw"]>)()
        }
        get note(): string {
          return this.getProp("note") ?? ""
        }
        set note(value: string) {
          this.setProp("note", value)
        }
        onUploading(event: { cancel(): void }) {
          this.heard.push("uploading")
          if (this.isFull) event.cancel()
        }
        whileUploading() {
          this.note = "uploading"
        }
        whenFileUploaded(file: File) {
          this.heard.push(`uploaded ${file.name}`)
        }
      }
      const box = new PhotoBox()
      const root = document.createElement("div")
      document.body.append(root)
      const mounted = core.mountApp({ draw: () => core.drawThing(box) }, root)
      flush()
      await ElementFixture.settle(root)
      const element = root.querySelector("game-photo-box") as HTMLElement & { renderRoot: ShadowRoot }
      // an element in its drawing:  a stand-in for `<ui-uploader>`, sending its events
      const uploader = document.createElement("div")
      element.renderRoot.append(uploader)
      const file = new File(["x"], "cat.png")
      const send = (type: string, detail: object) => {
        const event = new CustomEvent(type, { bubbles: true, composed: true, cancelable: true, detail })
        uploader.dispatchEvent(event)
        return event
      }
      try {
        // full:  cancelled, so nothing is posted, and `while uploading` never starts
        expect(send("ui-uploading", { files: [file] }).defaultPrevented).toBe(true)
        expect(box.note).toBe("")
        box.isFull = false
        expect(send("ui-uploading", { files: [file] }).defaultPrevented).toBe(false)
        core.flush()
        expect(box.note).toBe("uploading")
        send("ui-uploaded", { file, response: {} })
        core.flush()
        await vi.waitFor(() => expect(box.note).toBe(""))
        expect(box.heard).toEqual(["uploading", "uploading", "uploaded cat.png"])
      } finally {
        mounted.unmount()
        root.remove()
      }
    })

    test("`can take a file when:` (canTakeFile) turns a file away as it's dropped:  no line, no ui-file-dropped (language I167)", async () => {
      /** `a text area is a view` with `can take a file when: the file's type is "text/plain"` and a drop line. */
      class TextArea extends View {
        static elementTag = core.defineElement(this, "Game")
        heard: string[] = []
        draw(): ReturnType<View["draw"]> {
          return (h("i", {}, "text only") as unknown as () => ReturnType<View["draw"]>)()
        }
        canTakeFile(file: File) {
          return file.type === "text/plain"
        }
        whenFileDroppedOn(file: File) {
          this.heard.push(`dropped ${file.name}`)
        }
      }
      /** `a sink is a view` with only `can take a file when: yes`:  it takes the drop, though no line hears it. */
      class Sink extends View {
        static elementTag = core.defineElement(this, "Game")
        draw(): ReturnType<View["draw"]> {
          return (h("i", {}, "sink") as unknown as () => ReturnType<View["draw"]>)()
        }
        canTakeFile() {
          return true
        }
      }
      const area = new TextArea()
      const sink = new Sink()
      const root = document.createElement("div")
      document.body.append(root)
      const mounted = core.mountApp({ draw: () => [core.drawThing(area), core.drawThing(sink)] }, root)
      flush()
      await ElementFixture.settle(root)
      const dropped: string[] = []
      const listen = (event: Event) => dropped.push((event as CustomEvent).detail.name)
      root.addEventListener("ui-file-dropped", listen)
      const drop = (element: Element, type: string) => {
        const transfer = new DataTransfer()
        transfer.items.add(new File(["hello"], "notes.txt", { type: "text/plain" }))
        transfer.items.add(new File(["png"], "cat.png", { type: "image/png" }))
        const event = new DragEvent(type, { bubbles: true, composed: true, cancelable: true, dataTransfer: transfer })
        element.dispatchEvent(event)
        return event
      }
      try {
        const element = root.querySelector("game-text-area")!
        expect(drop(element, "dragenter").defaultPrevented).toBe(true)
        expect(drop(element, "drop").defaultPrevented).toBe(true)
        await vi.waitFor(() => expect(area.heard).toEqual(["dropped notes.txt"]))
        expect(dropped).toEqual(["notes.txt"])
        // a rule alone takes desktop files too:  the browser never opens them
        expect(drop(root.querySelector("game-sink")!, "dragenter").defaultPrevented).toBe(true)
      } finally {
        root.removeEventListener("ui-file-dropped", listen)
        mounted.unmount()
        root.remove()
      }
    })

    test("in a Spanish program:  a file's page events take Spanish names, and a Spanish uploader's events still reach its lines (language I168, I171)", async () => {
      /** `una zona es una vista` with `cuando un archivo se suelta sobre ella:` and the uploader's `al subir:`, as compiled. */
      class Zona extends View {
        static elementTag = core.defineElement(this, "Game")
        heard: string[] = []
        draw(): ReturnType<View["draw"]> {
          return (h("i", {}, "suelta aquí") as unknown as () => ReturnType<View["draw"]>)()
        }
        whenFileDroppedOn(archivo: File) {
          this.heard.push(`soltado ${archivo.name}`)
        }
        onUploading(event: { cancel(): void }) {
          this.heard.push("subiendo")
          event.cancel()
        }
      }
      // what the runner does for a Spanish program, before it runs it
      await RootLoader.useLanguage("es")
      core.useMessages(spanishMessages)
      const zona = new Zona()
      const root = document.createElement("div")
      document.body.append(root)
      const mounted = core.mountApp({ draw: () => core.drawThing(zona) }, root)
      flush()
      await ElementFixture.settle(root)
      const events: string[] = []
      const listen = (event: Event) => events.push(event.type)
      const names = ["archivo-arrastrado-sobre", "archivo-soltado", "ui-file-dropped"]
      for (const name of names) root.addEventListener(name, listen)
      const element = root.querySelector("game-zona") as HTMLElement & { renderRoot: ShadowRoot }
      const files = () => {
        const transfer = new DataTransfer()
        transfer.items.add(new File(["hola"], "notas.txt", { type: "text/plain" }))
        return transfer
      }
      const drag = (type: string) =>
        element.dispatchEvent(
          new DragEvent(type, { bubbles: true, composed: true, cancelable: true, dataTransfer: files() })
        )
      // a stand-in for `<es-cargador-archivos>`, sending its Spanish events
      const uploader = document.createElement("div")
      element.renderRoot.append(uploader)
      try {
        drag("dragenter")
        drag("drop")
        await vi.waitFor(() => expect(zona.heard).toEqual(["soltado notas.txt"]))
        expect(events).toEqual(["archivo-arrastrado-sobre", "archivo-soltado"])
        const uploading = new CustomEvent("es-subiendo", {
          bubbles: true,
          composed: true,
          cancelable: true,
          detail: {}
        })
        uploader.dispatchEvent(uploading)
        expect(zona.heard).toEqual(["soltado notas.txt", "subiendo"])
        expect(uploading.defaultPrevented).toBe(true)
      } finally {
        for (const name of names) root.removeEventListener(name, listen)
        core.useMessages(undefined)
        mounted.unmount()
        root.remove()
      }
    })

    test("a click selects a thing in its list;  command adds or takes one away, shift selects a range (outline-spell P29)", async () => {
      /** A token people may select:  `a bead can be selected`. */
      class Bead extends Token {
        static elementTag = core.defineElement(this, "Game")
        static selectable = true
      }
      const beads = ["a", "b", "c", "d"].map((label) => new Bead(label))
      core.append(trays[0]!, ...beads)
      const pebble = new Pebble("e")
      core.append(trays[0]!, pebble)
      const { root, done } = await drawTrays()
      const elements = [...root.querySelectorAll<HTMLElement>("game-bead")]
      const click = async (element: HTMLElement, keys: MouseEventInit = {}) => {
        element.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, ...keys }))
        core.flush()
        await ElementFixture.settle(root)
      }
      const selected = () => [...trays[0]!.selection].map((bead) => (bead as Token).label)
      try {
        await click(elements[1]!)
        expect(selected()).toEqual(["b"])
        expect(elements[1]!.matches(":state(selected)")).toBe(true)
        await click(elements[3]!, { metaKey: true })
        expect(selected()).toEqual(["b", "d"])
        await click(elements[1]!, { ctrlKey: true })
        expect(selected()).toEqual(["d"])
        expect(elements[1]!.matches(":state(selected)")).toBe(false)
        // from the pivot, which command moved to d and taking b away left there, to b:  in the list's order
        await click(elements[1]!, { shiftKey: true })
        expect(selected()).toEqual(["b", "c", "d"])
        // another shift-click swaps the run;  the pivot stays
        await click(elements[2]!, { shiftKey: true })
        expect(selected()).toEqual(["c", "d"])
        // what command adds outside the run stays, and is the new pivot
        await click(elements[0]!, { metaKey: true })
        await click(elements[1]!, { shiftKey: true })
        expect(selected()).toEqual(["c", "d", "a", "b"].sort())
        await click(elements[0]!)
        await click(elements[1]!, { shiftKey: true })
        expect(selected()).toEqual(["a", "b"])
        // a thing whose type doesn't say `can be selected`:  its click selects nothing
        await click(root.querySelector("game-pebble") as HTMLElement)
        expect(selected()).toEqual(["a", "b"])
        // taken out of the list, it leaves the selection
        core.remove(trays[0]!, beads[0])
        expect(selected()).toEqual(["b"])
      } finally {
        done()
      }
    })

    test("dragging is opt-in:  a thing whose type doesn't say `can be dragged` can't be dragged (outline-spell P28)", async () => {
      core.append(trays[0]!, new Token("a"), new Pebble("b"))
      const { root, done } = await drawTrays()
      expect((root.querySelector("game-token") as HTMLElement).matches(":state(draggable)")).toBe(true)
      expect((root.querySelector("game-pebble") as HTMLElement).matches(":state(draggable)")).toBe(false)
      done()
    })

    test("a thing a click does something to shows the pointer:  its type handles a click, or can be selected", async () => {
      /** A token with a click handler:  `- on click: ...`. */
      class Button extends Pebble {
        static elementTag = core.defineElement(this, "Game")
        onClick() {}
      }
      core.append(trays[0]!, new Button("a"), new Pebble("b"))
      const { root, done } = await drawTrays()
      const button = root.querySelector("game-button") as HTMLElement
      expect(button.matches(":state(clickable)")).toBe(true)
      expect(getComputedStyle(button).cursor).toBe("pointer")
      expect((root.querySelector("game-pebble") as HTMLElement).matches(":state(clickable)")).toBe(false)
      done()
    })

    test("a chip its pot won't give up can't be dragged (outline-spell P28)", async () => {
      /** A pot that never lets a chip go. */
      class Jar extends Pot {
        static elementTag = core.defineElement(this, "Game")
        canGiveUp() {
          return false
        }
      }
      const jar = new Jar()
      core.append(jar, new Chip("a"))
      const { root, done } = await drawPots(jar)
      expect((root.querySelector("game-chip") as HTMLElement).matches(":state(draggable)")).toBe(false)
      done()
    })

    /** A column whose chits people may reorder:  `- its items can be reordered`, waiting a tenth of a second. */
    class Column extends ViewableList<Chit> {
      static elementTag = core.defineElement(this, "Game")
      static exclusive = true
      static reorderItemsAfter = 0.1
    }
    /** A chit, drawn as its label and a field:  `a chit can be dragged`, `can be selected`. */
    class Chit extends View {
      static elementTag = core.defineElement(this, "Game")
      static draggable = true
      static selectable = true
      constructor(public label = "") {
        super()
      }
      draw(): ReturnType<View["draw"]> {
        return (
          h("b", {}, this.label, h("input", { "aria-label": "field" })) as unknown as () => ReturnType<View["draw"]>
        )()
      }
    }
    Object.defineProperty(Chit.prototype, "column", {
      get(this: Chit) {
        return Column.ownerOf(this)
      },
      configurable: true
    })
    Object.assign(Column, { instanceType: Chit })

    /** A column of chits `labels`, drawn down the page:  returns it, its element, its chits' elements, and the end. */
    async function drawColumn(...labels: string[]) {
      const column = new Column()
      core.append(column, ...labels.map((label) => new Chit(label)))
      const root = document.createElement("div")
      root.innerHTML = `<style>
        game-column { display: flex; flex-direction: column; width: 120px; padding-bottom: 30px }
        game-chit { display: block; height: 24px }
      </style>`
      document.body.append(root)
      const mounted = core.mountApp({ draw: () => core.drawThing(column) }, root)
      flush()
      await ElementFixture.settle(root)
      const element = root.querySelector("game-column") as HTMLElement
      const chits = () => [...root.querySelectorAll<HTMLElement>("game-chit")]
      const labelsNow = () => [...column].map((chit) => chit.label)
      return { column, element, chits, labelsNow, done: () => (mounted.unmount(), root.remove()) }
    }

    /** Press `element`, then move the pointer to (`x`, `y`) in steps:  a drag under way;  returns how to let go there. */
    function pressAndMove(element: Element, x: number, y: number, on: Element = element) {
      const box = element.getBoundingClientRect()
      const from = { x: box.x + 10, y: box.y + box.height / 2 }
      const send = (target: EventTarget, type: string, at: { x: number; y: number }) =>
        target.dispatchEvent(
          new PointerEvent(type, { bubbles: true, composed: true, pointerId: 4, clientX: at.x, clientY: at.y })
        )
      send(on, "pointerdown", from)
      for (const step of [0.25, 0.5, 0.75, 1]) {
        send(window, "pointermove", { x: from.x + (x - from.x) * step, y: from.y + (y - from.y) * step })
      }
      return async () => {
        send(window, "pointerup", { x, y })
        core.flush()
        await ElementFixture.settle(document.body)
        // the drag ends just before the next paint (`dragend`);  then a task, so it stops swallowing the click
        await new Promise((resolve) => requestAnimationFrame(resolve))
        await new Promise((resolve) => setTimeout(resolve))
      }
    }

    test("a reordered list:  the dragged item dims, a line shows where it goes, and the drop puts it there (outline-spell P30)", async () => {
      motionOn()
      const { element, chits, labelsNow, done } = await drawColumn("a", "b", "c")
      try {
        const [a, , c] = chits()
        const below = c!.getBoundingClientRect().bottom + 5
        const letGo = pressAndMove(a!, a!.getBoundingClientRect().x + 10, below)
        core.flush()
        await ElementFixture.settle(element)
        expect(a!.matches(":state(lifted)")).toBe(true)
        expect(element.matches(":state(placing)")).toBe(true)
        expect(element.shadowRoot!.querySelector("[part~=drop-line]")).not.toBeNull()
        // dragged where it is:  it never follows the pointer
        expect(a!.style.translate).toBe("")
        await letGo()
        expect(labelsNow()).toEqual(["b", "c", "a"])
        // each moved item glides to its new place:  `a` down, `b` and `c` up
        expect(chits().filter((chit) => chit.getAnimations().length > 0)).toHaveLength(3)
        expect(element.matches(":state(placing)")).toBe(false)
        expect(chits().some((chit) => chit.matches(":state(lifted)"))).toBe(false)
      } finally {
        done()
      }
    })

    test("the pointer resting on a place:  the items move there while the drag goes on;  `move-delay` says how long (outline-spell P30)", async () => {
      const { element, chits, labelsNow, done } = await drawColumn("a", "b", "c")
      try {
        element.setAttribute("move-delay", "0.05")
        const [, b, c] = chits()
        const letGo = pressAndMove(c!, c!.getBoundingClientRect().x + 10, b!.getBoundingClientRect().top + 2)
        await new Promise((resolve) => setTimeout(resolve, 150))
        core.flush()
        expect(labelsNow()).toEqual(["a", "c", "b"])
        await letGo()
        expect(labelsNow()).toEqual(["a", "c", "b"])
      } finally {
        done()
      }
    })

    test("reordered immediately:  no line, the item moves as the pointer goes, once a place, steady while items glide (outline-spell P30)", async () => {
      const { element, chits, labelsNow, done } = await drawColumn("a", "b", "c", "d")
      const moves = vi.spyOn(core, "moveBefore")
      try {
        element.setAttribute("move-delay", "0")
        const [a, , , d] = chits()
        const box = a!.getBoundingClientRect()
        const send = (target: EventTarget, type: string, y: number) =>
          target.dispatchEvent(
            new PointerEvent(type, { bubbles: true, composed: true, pointerId: 5, clientX: box.x + 10, clientY: y })
          )
        send(a!, "pointerdown", box.y + 5)
        // slowly down past `b`, `c` and `d`, a few pixels a step:  each new place moves it once
        const end = d!.getBoundingClientRect().top + 2
        for (let y = box.y + 5; y <= end; y += 3) {
          send(window, "pointermove", y)
          await new Promise((resolve) => setTimeout(resolve, 5))
          core.flush()
          expect(element.shadowRoot!.querySelector("[part~=drop-line]")).toBeNull()
        }
        // held as pressed, `a` now covers most of `d`:  so `d` has swapped above it too
        expect(labelsNow()).toEqual(["b", "c", "d", "a"])
        expect(moves).toHaveBeenCalledTimes(3)
        send(window, "pointerup", end)
        core.flush()
        await ElementFixture.settle(document.body)
        await new Promise((resolve) => requestAnimationFrame(resolve))
        await new Promise((resolve) => setTimeout(resolve))
        expect(labelsNow()).toEqual(["b", "c", "d", "a"])
      } finally {
        moves.mockRestore()
        done()
      }
    })

    test("a dragged item lands under the pointer as it was held:  its middle decides, not the pointer (outline-spell P30)", async () => {
      const { element, chits, labelsNow, done } = await drawColumn("a", "b", "c")
      try {
        element.setAttribute("move-delay", "0")
        const [a] = chits()
        const box = a!.getBoundingClientRect()
        const send = (target: EventTarget, type: string, y: number) =>
          target.dispatchEvent(
            new PointerEvent(type, { bubbles: true, composed: true, pointerId: 6, clientX: box.x + 10, clientY: y })
          )
        // held by its top edge, then a little more than one item down:  the pointer is above `b`'s middle,
        // but the held item's middle is past it
        send(a!, "pointerdown", box.top + 2)
        for (const step of [8, 16, 24, box.height + 1]) {
          send(window, "pointermove", box.top + 2 + step)
          await new Promise((resolve) => setTimeout(resolve, 5))
          core.flush()
        }
        expect(labelsNow()).toEqual(["b", "a", "c"])
        send(window, "pointerup", box.top + 2 + box.height + 1)
        core.flush()
        await ElementFixture.settle(document.body)
        await new Promise((resolve) => requestAnimationFrame(resolve))
        await new Promise((resolve) => setTimeout(resolve))
      } finally {
        done()
      }
    })

    test("selected items drag together;  a press in a field inside one starts no drag (outline-spell P30)", async () => {
      const { element, chits, labelsNow, done } = await drawColumn("a", "b", "c", "d")
      try {
        const [a, , c, d] = chits()
        const click = (chit: HTMLElement, keys: MouseEventInit = {}) =>
          chit.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, ...keys }))
        click(a!)
        click(c!, { metaKey: true })
        core.flush()
        await ElementFixture.settle(element)
        const letGo = pressAndMove(a!, a!.getBoundingClientRect().x + 10, d!.getBoundingClientRect().bottom + 5)
        await letGo()
        expect(labelsNow()).toEqual(["b", "d", "a", "c"])
        // the field:  its press is the field's
        const [, , , last] = chits()
        const field = last!.shadowRoot!.querySelector("input")!
        const release = pressAndMove(
          last!,
          last!.getBoundingClientRect().x + 10,
          chits()[0]!.getBoundingClientRect().top,
          field
        )
        expect(last!.matches(":state(dragging)")).toBe(false)
        await release()
        expect(labelsNow()).toEqual(["b", "d", "a", "c"])
      } finally {
        done()
      }
    })

    test("a chip moved to another pot glides there from where it was (outline-spell P27)", async () => {
      motionOn()
      const [from, to] = [new Pot(), new Pot()]
      const chip = new Chip("a")
      core.append(from, new Chip("stays"), chip)
      const { root, done } = await drawPots(from, to)
      core.append(to, chip)
      core.flush()
      await ElementFixture.settle(root)
      // the glide starts before the next paint
      await new Promise((resolve) => requestAnimationFrame(resolve))
      const moved = root.querySelectorAll("game-pot")[1]!.firstElementChild as HTMLElement
      expect(moved.localName).toBe("game-chip")
      expect(moved.getAnimations()).toHaveLength(1)
      done()
    })

    test("a chip moved inside an action that holds the screen glides once it's drawn, as the action ends (P33)", async () => {
      motionOn()
      const [from, to] = [new Pot(), new Pot()]
      const chip = new Chip("a")
      core.append(from, new Chip("stays"), chip)
      const { root, done } = await drawPots(from, to)
      let answer!: () => void
      const answered = new Promise<void>((resolve) => (answer = resolve))
      const steps = new Steps(
        (function* () {
          yield answered
          core.append(to, chip)
          // a wait for data:  the screen stays held, past a paint or two
          yield new Promise((resolve) => setTimeout(resolve, 60))
        })()
      )
      const held = Steps.held(steps)
      answer()
      await held
      core.flush()
      await ElementFixture.settle(root)
      await new Promise((resolve) => requestAnimationFrame(resolve))
      const moved = root.querySelectorAll("game-pot")[1]!.firstElementChild as HTMLElement
      expect(moved.localName).toBe("game-chip")
      expect(moved.getAnimations()).toHaveLength(1)
      done()
    })

    test("a pot put in another order:  each chip glides to its new place (P33)", async () => {
      motionOn()
      const pot = new Pot()
      const [a, b] = [new Chip("a"), new Chip("b")]
      core.append(pot, a, b)
      const { root, done } = await drawPots(pot)
      pot.items = [b, a]
      core.flush()
      await ElementFixture.settle(root)
      await new Promise((resolve) => requestAnimationFrame(resolve))
      const chips = [...root.querySelector("game-pot")!.children] as HTMLElement[]
      expect(chips.filter((chip) => chip.getAnimations().length > 0)).toHaveLength(2)
      done()
    })

    test("the pot a chip leaves keeps its gap:  the chip after it slides over from where it was (editor I100)", async () => {
      motionOn()
      const [from, to] = [new Pot(), new Pot()]
      const chip = new Chip("a")
      core.append(from, chip, new Chip("stays"))
      const { root, done } = await drawPots(from, to)
      const stays = root.querySelector("game-pot")!.lastElementChild as HTMLElement
      const wasAt = stays.getBoundingClientRect().left
      core.append(to, chip)
      core.flush()
      await ElementFixture.settle(root)
      await new Promise((resolve) => requestAnimationFrame(resolve))
      expect(stays.isConnected).toBe(true)
      const [slide] = stays.getAnimations() as Animation[]
      // it starts where it was:  a chip's width to the right of where it is now
      const startsAt = (slide?.effect as KeyframeEffect | undefined)?.getKeyframes()[0]?.translate
      const shift = wasAt - stays.getBoundingClientRect().left
      expect(shift).toBeGreaterThan(0)
      expect(String(startsAt).split(" ")[0]).toBe(`${shift}px`)
      done()
    })

    test("two chips moved in one step:  every place measured before any slide starts;  the chip they leave slides once", async () => {
      motionOn()
      const [from, to] = [new Pot(), new Pot()]
      const [a, b] = [new Chip("a"), new Chip("b")]
      core.append(from, a, b, new Chip("stays"))
      const { root, done } = await drawPots(from, to)
      const stays = root.querySelector("game-pot")!.lastElementChild as HTMLElement
      const wasAt = stays.getBoundingClientRect().left
      // what the page does, in order, from the move to the next paint
      const order: string[] = []
      const { getBoundingClientRect: read, animate } = Element.prototype
      const reads = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
        order.push("read")
        return read.call(this)
      })
      const starts = vi.spyOn(Element.prototype, "animate").mockImplementation(function (
        this: Element,
        ...args: Parameters<Element["animate"]>
      ) {
        order.push("animate")
        return animate.apply(this, args)
      })
      try {
        core.append(to, a, b)
        core.flush()
        await ElementFixture.settle(root)
        await new Promise((resolve) => requestAnimationFrame(resolve))
      } finally {
        reads.mockRestore()
        starts.mockRestore()
      }
      expect(order.filter((step) => step === "animate")).toHaveLength(3)
      expect(order.lastIndexOf("read")).toBeLessThan(order.indexOf("animate"))
      const slides = stays.getAnimations() as Animation[]
      expect(slides).toHaveLength(1)
      const startsAt = (slides[0]?.effect as KeyframeEffect | undefined)?.getKeyframes()[0]?.translate
      // from where it was:  both chips' room to the right
      expect(Number.parseFloat(String(startsAt))).toBeCloseTo(wasAt - stays.getBoundingClientRect().left, 2)
      done()
    })
  })

  describe("a program run again swaps what's behind its tags (P7)", () => {
    /** A version of a view class, `Badge`:  its CSS colours its text `color`, and it draws `text`. */
    function badgeVersion(color: string, text: string) {
      return class Badge extends View {
        static css = `.badge { color: ${color} }`
        draw(): ReturnType<View["draw"]> {
          return (h("i", { class: "badge" }, text) as unknown as () => ReturnType<View["draw"]>)()
        }
      }
    }

    test("its CSS changes in the elements already on the page;  its new things draw with its new draw()", async () => {
      const First = badgeVersion("rgb(1, 2, 3)", "first")
      core.defineElement(First, "Swap")
      await Promise.resolve()
      const old = await ElementFixture.render<HTMLElement & { thing?: unknown }>("<swap-badge></swap-badge>")
      old.thing = new First()
      flush()
      const oldBadge = old.shadowRoot!.querySelector(".badge")!
      expect(getComputedStyle(oldBadge).color).toBe("rgb(1, 2, 3)")

      // the edited program, run again:  a new class for the same tag
      const Second = badgeVersion("rgb(7, 8, 9)", "second")
      core.defineElement(Second, "Swap")
      await Promise.resolve()
      expect(old.shadowRoot!.querySelector(".badge")).toBe(oldBadge)
      expect(getComputedStyle(oldBadge).color).toBe("rgb(7, 8, 9)")

      const fresh = document.createElement("swap-badge") as HTMLElement & { thing?: unknown; ready: Promise<void> }
      fresh.thing = new Second()
      old.after(fresh)
      await fresh.ready
      flush()
      expect(fresh.shadowRoot!.querySelector(".badge")!.textContent).toBe("second")
    })
  })

  describe("its outside is its type's:  attributes, properties, methods (P8)", () => {
    /** A playing card:  its rank (one of ace, 2 ... 12), suit and side, drawn as e.g. `ace of spades`. */
    class Ace2 extends View {
      static elementTag = core.defineElement(this, "Plain")
      get rank() {
        return this.getProp("rank")
      }
      set rank(value) {
        this.setProp("rank", value)
      }
      get suit() {
        return this.getProp("suit")
      }
      set suit(value) {
        this.setProp("suit", value)
      }
      get face_up() {
        return this.getProp("face_up")
      }
      set face_up(value) {
        this.setProp("face_up", value)
      }
      turn_over() {
        this.face_up = !this.face_up
      }
      draw(): ReturnType<View["draw"]> {
        const text = () => (this.face_up ? `${this.rank} of ${this.suit}` : "back")
        return (h("span", { class: "face" }, text) as unknown as () => ReturnType<View["draw"]>)()
      }
    }
    Ace2.declareProp("rank", { oneOf: ["ace", 2, 3, 12] })
    Ace2.declareProp("suit", { type: "text" })
    Ace2.declareProp("face_up", { type: "choice" })
    /** A pile of them. */
    class Stack2 extends ViewableList<Ace2> {
      static elementTag = core.defineElement(this, "Plain")
      static instanceType = Ace2
    }

    test("a plain page writes <plain-stack><plain-ace2 rank=... suit=...>:  each makes its own thing and draws it", async () => {
      await Promise.resolve()
      expect(Stack2.elementTag).toBe("plain-stack2")
      const stack = await ElementFixture.render<HTMLElement>(
        '<plain-stack2><plain-ace2 rank="ace" suit="spades" face-up></plain-ace2></plain-stack2>'
      )
      await ElementFixture.settle(stack)
      core.flush()
      flush()
      const card = stack.firstElementChild as HTMLElement & {
        rank: unknown
        faceUp: boolean
        turnOver(): void
        component?: { currentThing?: Ace2 }
      }
      expect(card.shadowRoot!.querySelector(".face")!.textContent).toBe("ace of spades")
      expect(stack.shadowRoot!.querySelector("slot")).not.toBeNull()

      // a legal value given as text is the value:  "2" is 2
      card.rank = "2"
      core.flush()
      flush()
      expect(card.component!.currentThing!.rank).toBe(2)
      expect(card.shadowRoot!.querySelector(".face")!.textContent).toBe("2 of spades")

      card.turnOver()
      core.flush()
      flush()
      expect(card.shadowRoot!.querySelector(".face")!.textContent).toBe("back")
    })
  })

  describe("the element and its thing agree, both ways (P13)", () => {
    /** A card:  its rank (one of ace, 2, 3, 12), suit, direction (up or down) and whether it's marked. */
    class Deuce extends View {
      static elementTag = core.defineElement(this, "Agree")
      get rank() {
        return this.getProp("rank")
      }
      set rank(value) {
        this.setProp("rank", value)
      }
      get suit() {
        return this.getProp("suit")
      }
      set suit(value) {
        this.setProp("suit", value)
      }
      get direction() {
        return this.getProp("direction")
      }
      set direction(value) {
        this.setProp("direction", value)
      }
      get marked() {
        return this.getProp("marked")
      }
      set marked(value) {
        this.setProp("marked", value)
      }
      turn_over() {
        this.direction = this.direction === "up" ? "down" : "up"
      }
      draw(): ReturnType<View["draw"]> {
        const text = () => (this.direction === "up" ? `${this.rank} of ${this.suit}` : "back")
        return (h("span", { class: "face" }, text) as unknown as () => ReturnType<View["draw"]>)()
      }
    }
    Deuce.declareProp("rank", { oneOf: ["ace", 2, 3, 12] })
    Deuce.declareProp("suit", { type: "text" })
    Deuce.declareProp("direction", { oneOf: ["up", "down"] })
    Deuce.declareProp("marked", { type: "choice" })

    /** A card's element, as a page's script sees it. */
    type CardElement = HTMLElement & {
      rank: unknown
      direction: unknown
      turnOver(): void
      component?: { currentThing?: Deuce }
    }

    /** Let the thing's and Solid's changes run. */
    function settle() {
      core.flush()
      flush()
    }

    /** The attribute changes `element` hears while `act()` runs, as `name=value`, in order. */
    function attributeChangesDuring(element: HTMLElement, act: () => void): string[] {
      const observer = new MutationObserver(() => {})
      observer.observe(element, { attributes: true })
      act()
      return observer
        .takeRecords()
        .map((record) => `${record.attributeName}=${element.getAttribute(record.attributeName!)}`)
    }

    test("ace.turnOver() sets direction on the tag;  reading ace.direction gives the thing's, at once", async () => {
      const ace = await ElementFixture.render<CardElement>(
        '<agree-deuce rank="ace" suit="spades" direction="up"></agree-deuce>'
      )
      await ElementFixture.settle(ace)
      settle()
      const thing = ace.component!.currentThing!
      // the tag's attributes won:  the thing it made took them
      expect([thing.rank, thing.suit, thing.direction]).toEqual(["ace", "spades", "up"])
      expect(ace.shadowRoot!.querySelector(".face")!.textContent).toBe("ace of spades")

      const changes = attributeChangesDuring(ace, () => {
        ace.turnOver()
        expect(ace.direction).toBe("down")
        settle()
      })
      expect(ace.getAttribute("direction")).toBe("down")
      expect(ace.shadowRoot!.querySelector(".face")!.textContent).toBe("back")
      // written once, never bounced back
      expect(changes).toEqual(["direction=down"])
    })

    test("a thing made for a tag sees the tag's attributes as it's created (epic `language` T139)", async () => {
      /** A card's picture, which names its card as it's created:  `when creating a picture`. */
      class Picture extends View {
        get rank() {
          return this.getProp("rank")
        }
        set rank(value) {
          this.setProp("rank", value)
        }
        get suit() {
          return this.getProp("suit")
        }
        set suit(value) {
          this.setProp("suit", value)
        }
        /** What its creation hook saw:  a property, as compiled classes have no fields. */
        get seen() {
          return this.getProp("seen")
        }
        set seen(value) {
          this.setProp("seen", value)
        }
        create() {
          this.seen = `${this.rank} of ${this.suit}`
        }
        draw(): ReturnType<View["draw"]> {
          return (h("span", { class: "face" }, () => `${this.seen}`) as unknown as () => ReturnType<View["draw"]>)()
        }
      }
      Picture.declareProp("rank", { oneOf: ["ace", 2, 3] })
      Picture.declareProp("suit", { type: "text" })
      core.defineElement(Picture, "Created")
      await Promise.resolve()

      const two = await ElementFixture.render<CardElement>('<created-picture rank="2" suit="hearts"></created-picture>')
      await ElementFixture.settle(two)
      settle()
      const thing = two.component!.currentThing as unknown as Picture
      // made with them, so its creation hook read them:  "2" is the number 2
      expect(thing.seen).toBe("2 of hearts")
      expect(thing.rank).toBe(2)
      expect(two.shadowRoot!.querySelector(".face")!.textContent).toBe("2 of hearts")
    })

    test("setting the attribute still writes the thing and redraws;  a number reads back as the number", async () => {
      const ace = await ElementFixture.render<CardElement>(
        '<agree-deuce rank="ace" suit="spades" direction="up"></agree-deuce>'
      )
      await ElementFixture.settle(ace)
      settle()
      const thing = ace.component!.currentThing!
      const writes = vi.spyOn(thing, "setProp")

      const changes = attributeChangesDuring(ace, () => {
        ace.setAttribute("rank", "2")
        expect(thing.rank).toBe(2)
        expect(ace.rank).toBe(2)
        settle()
      })
      expect(ace.shadowRoot!.querySelector(".face")!.textContent).toBe("2 of spades")
      expect(changes).toEqual(["rank=2"])
      expect(writes.mock.calls).toEqual([["rank", 2]])

      ace.rank = 12
      settle()
      expect(ace.getAttribute("rank")).toBe("12")
      expect(thing.rank).toBe(12)
    })

    test("a property its type always gives the same value can't be set:  the attribute shows the thing's again (outline-spell P27)", async () => {
      /** `- its suit is spades`:  a getter, with no setter. */
      class Spade extends Deuce {
        static elementTag = core.defineElement(this, "Agree")
        get suit() {
          return "spades"
        }
      }
      const spade = await ElementFixture.render<CardElement>('<agree-spade rank="2"></agree-spade>')
      await ElementFixture.settle(spade)
      settle()
      expect(spade.component!.currentThing).toBeInstanceOf(Spade)
      expect(spade.getAttribute("suit")).toBe("spades")
      spade.setAttribute("suit", "hearts")
      settle()
      expect(spade.component!.currentThing!.suit).toBe("spades")
      expect(spade.getAttribute("suit")).toBe("spades")
    })

    test("a yes / no property is its attribute there or not;  nothing is no attribute", async () => {
      const card = await ElementFixture.render<CardElement>('<agree-deuce rank="3"></agree-deuce>')
      await ElementFixture.settle(card)
      settle()
      const thing = card.component!.currentThing!
      expect(card.hasAttribute("suit")).toBe(false)
      expect(card.hasAttribute("marked")).toBe(false)

      thing.marked = true
      settle()
      expect(card.getAttribute("marked")).toBe("")
      thing.marked = false
      settle()
      expect(card.hasAttribute("marked")).toBe(false)

      thing.suit = "hearts"
      settle()
      expect(card.getAttribute("suit")).toBe("hearts")
      card.removeAttribute("suit")
      // unset again:  it reads as text's default (epic `prefs-and-undo` P7)
      expect(peekProp(thing, "suit")).toBeUndefined()
      expect(thing.suit).toBe("")
    })

    test("a card the program draws shows its thing's values as attributes, and they follow it", async () => {
      /** Two cards on a table. */
      class Felt extends App {
        cards = [new Deuce({ rank: 2, suit: "clubs", direction: "down", marked: false }), new Deuce({ rank: "ace" })]
        draw(): ReturnType<View["draw"]> {
          const children = this.cards.map((card) => () => core.drawThing(card))
          return (h("div", {}, ...children) as unknown as () => ReturnType<View["draw"]>)()
        }
      }
      const felt = new Felt()
      const root = document.createElement("div")
      document.body.append(root)
      core.mountApp(felt, root)
      flush()
      await ElementFixture.settle(root)
      settle()
      const [first, second] = [...root.querySelectorAll<CardElement>("agree-deuce")]
      expect(["rank", "suit", "direction"].map((name) => first!.getAttribute(name))).toEqual(["2", "clubs", "down"])
      expect(first!.hasAttribute("marked")).toBe(false)
      expect(second!.getAttribute("rank")).toBe("ace")
      expect(second!.hasAttribute("suit")).toBe(false)
      // the element's empty values were never written to the thing it was handed
      expect(peekProp(felt.cards[1], "marked")).toBeUndefined()

      felt.cards[0]!.turn_over()
      settle()
      expect(first!.getAttribute("direction")).toBe("up")
      root.remove()
    })

    test("a property worked out by waiting shows as its attribute, read tracked:  no `STRICT_READ_UNTRACKED`", async () => {
      /** A shelf whose count takes a while:  `its "count" is:` with a wait in it. */
      class Shelf extends View {
        static elementTag = core.defineElement(this, "Waited")
        get size() {
          return this.getProp("size")
        }
        set size(value) {
          this.setProp("size", value)
        }
        get count() {
          return core.waitedValue(this, "count", async () => (this.size as number) * 2)
        }
        draw(): ReturnType<View["draw"]> {
          return (h("span", { class: "size" }, () => `${this.size}`) as unknown as () => ReturnType<View["draw"]>)()
        }
      }
      Shelf.declareProp("size", { type: "number" })
      Shelf.declareProp("count", { type: "number" })
      await Promise.resolve()

      await SolidDiagnostics.expectNone(
        async () => {
          const shelf = await ElementFixture.render<HTMLElement & { thing?: Shelf }>("<waited-shelf></waited-shelf>")
          const thing = new Shelf({ size: 2 })
          shelf.thing = thing
          settle()
          await vi.waitFor(() => expect(shelf.getAttribute("count")).toBe("4"))
          thing.size = 5
          settle()
          await vi.waitFor(() => expect(shelf.getAttribute("count")).toBe("10"))
          expect(shelf.shadowRoot!.querySelector(".size")!.textContent).toBe("5")
        },
        { only: ["STRICT_READ_UNTRACKED"] }
      )
    })
  })

  describe("a view's own title:  the page's title reaches it, never the browser's tooltip", () => {
    /** A panel with a title, shown as its heading. */
    class Panel extends View {
      static elementTag = core.defineElement(this, "Titled")
      get title() {
        return this.getProp("title")
      }
      set title(value) {
        this.setProp("title", value)
      }
      draw(): ReturnType<View["draw"]> {
        return (h("h2", {}, () => `${this.title}`) as unknown as () => ReturnType<View["draw"]>)()
      }
    }
    Panel.declareProp("title", { type: "text" })

    /** A panel's element, as a page's script sees it. */
    type PanelElement = HTMLElement & { component?: { currentThing?: Panel } }

    /** Let the thing's and Solid's changes run. */
    function settle() {
      core.flush()
      flush()
    }

    test("a script's el.title = ... is its thing's, with no tooltip;  reading it reads the thing's", async () => {
      await Promise.resolve()
      const root = document.createElement("div")
      document.body.append(root)
      onTestFinished(() => root.remove())
      const panel = document.createElement("titled-panel") as PanelElement
      panel.title = "Accounts"
      root.append(panel)
      await ElementFixture.settle(panel)
      settle()
      const thing = panel.component!.currentThing!
      expect(thing.title).toBe("Accounts")
      expect(panel.shadowRoot!.querySelector("h2")!.textContent).toBe("Accounts")
      expect(panel.hasAttribute("title")).toBe(false)

      // the thing's own title reads through the element's, and still writes no tooltip
      thing.title = "Ledgers"
      settle()
      expect(panel.title).toBe("Ledgers")
      expect(panel.hasAttribute("title")).toBe(false)
      expect(panel.shadowRoot!.querySelector("h2")!.textContent).toBe("Ledgers")

      panel.title = "Payments"
      settle()
      expect(thing.title).toBe("Payments")
    })

    test("a title=\"...\" attribute reaches its thing too:  a page's, or a drawing's (Solid writes it as one)", async () => {
      const panel = await ElementFixture.render<PanelElement>('<titled-panel title="Accounts"></titled-panel>')
      await ElementFixture.settle(panel)
      settle()
      expect(panel.component!.currentThing!.title).toBe("Accounts")
      expect(panel.shadowRoot!.querySelector("h2")!.textContent).toBe("Accounts")
    })

    test("a view that declares no title keeps the browser's:  its tooltip", async () => {
      /** A label:  its text, and no title. */
      class Label extends View {
        get text() {
          return this.getProp("text")
        }
        set text(value) {
          this.setProp("text", value)
        }
      }
      Label.declareProp("text", { type: "text" })
      core.defineElement(Label, "Titled")
      await Promise.resolve()
      const label = await ElementFixture.render<HTMLElement>('<titled-label text="Total"></titled-label>')
      await ElementFixture.settle(label)
      label.title = "The total"
      expect(label.getAttribute("title")).toBe("The total")
    })
  })

  describe("thing references:  Type#name, Type#1, an attribute holding a thing (P18)", () => {
    /** A chip:  drawn as its label;  its home a stack, declared;  the stack holding it, worked out. */
    class Chip extends View {
      static elementTag = core.defineElement(this, "Drawable Board")
      get label() {
        return this.getProp("label")
      }
      set label(value) {
        this.setProp("label", value)
      }
      get home() {
        return this.getProp("home")
      }
      set home(value) {
        this.setProp("home", value)
      }
      draw(): ReturnType<View["draw"]> {
        return (h("i", {}, () => `${this.label}`) as unknown as () => ReturnType<View["draw"]>)()
      }
    }
    Chip.declareProp("label", { type: "text" })
    Chip.declareProp("home", { type: "Stack" })
    /** A stack of chips, each in one stack at a time:  drawn as its name, every list's, built in. */
    class Stack extends ViewableList<Chip> {
      static elementTag = core.defineElement(this, "Drawable Board")
      static instanceType = Chip
      draw(): ReturnType<View["draw"]> {
        return (h("b", {}, () => `${this.name}`) as unknown as () => ReturnType<View["draw"]>)()
      }
    }
    Stack.declareProp("name", { type: "text" })
    Stack.exclusive = true
    // `a chip belongs to one stack`, as spell compiles it
    Object.defineProperty(Chip.prototype, "stack", {
      get(this: Chip) {
        return Stack.ownerOf(this)
      },
      configurable: true
    })
    /** A column is a stack. */
    class Column extends Stack {
      static elementTag = core.defineElement(this, "Drawable Board")
    }
    /** A stack that takes nothing. */
    class Locked extends Stack {
      static elementTag = core.defineElement(this, "Drawable Board")
      canTake() {
        return false
      }
    }
    // the program's things, made before its tags are defined, as a program's are;
    // kept, as a program keeps them:  the registry holds things weakly
    const c1 = new Column({ name: "C1" })
    const c2 = new Column({ name: "C2" })
    const l1 = new Locked({ name: "L1" })

    /** A chip's element, as a page's script sees it. */
    type ChipElement = HTMLElement & { stack: unknown; home: unknown; component?: { currentThing?: Chip } }

    /** Let the things' and Solid's changes run. */
    function settle() {
      core.flush()
      flush()
    }

    test("the tag leaves the project's word drawable out:  <board-column>", () => {
      expect(customElements.get("board-column")).toBeDefined()
      expect(customElements.get("drawable-board-column")).toBeUndefined()
    })

    test("a tag's id is its thing's reference:  id=C1 and id=1 find column C1, <board-stack id=C1> too;  one that finds nothing says so", async () => {
      const root = await ElementFixture.render<HTMLElement>(
        "<div>" +
          '<board-column id="C1"></board-column>' +
          '<board-column id="1"></board-column>' +
          '<board-stack id="C1"></board-stack>' +
          '<board-column id="2"></board-column>' +
          '<board-column id="C9"></board-column>' +
          "</div>"
      )
      await ElementFixture.settle(root)
      settle()
      const drawn = () => [...root.children].map((element) => element.shadowRoot?.textContent)
      expect(drawn()).toEqual(["C1", "C1", "C1", "C2", '⚠ no Column named "C9"'])
      const things = [...root.children].map((element) => SpellElement.thingOf(element))
      expect(things.slice(0, 3)).toEqual([c1, c1, c1])

      // the page changes an id:  the tag draws the thing the new id names
      root.lastElementChild!.id = "C2"
      await ElementFixture.settle(root)
      settle()
      expect(drawn()[4]).toBe("C2")
      expect(SpellElement.thingOf(root.lastElementChild!)).toBe(c2)
    })

    test("a thing attribute written in markup names nothing:  the tag makes its own thing, as one with no id does", async () => {
      const column = await ElementFixture.render<HTMLElement>('<board-column thing="Column#C1"></board-column>')
      await ElementFixture.settle(column)
      settle()
      const thing = SpellElement.thingOf(column)
      expect(thing).toBeInstanceOf(Column)
      expect(thing).not.toBe(c1)
    })

    test("a chip's stack shows as that stack's reference and follows it;  setting it moves the chip, if the stack takes it", async () => {
      const chip = await ElementFixture.render<ChipElement>('<board-chip label="red"></board-chip>')
      await ElementFixture.settle(chip)
      settle()
      const thing = chip.component!.currentThing!
      expect(chip.hasAttribute("stack")).toBe(false)

      chip.setAttribute("stack", "Column#C1")
      settle()
      expect(Stack.ownerOf(thing)).toBe(c1)
      expect(chip.stack).toBe("Column#C1")

      core.move(thing, c2)
      settle()
      expect(chip.getAttribute("stack")).toBe("Column#C2")

      // a stack that won't take it:  it stays, and the attribute says where it is
      chip.setAttribute("stack", "Locked#L1")
      settle()
      expect(Stack.ownerOf(thing)).toBe(c2)
      expect(l1.items).toEqual([])
      expect(chip.getAttribute("stack")).toBe("Column#C2")

      // the stack itself, as a page's script might hand it over
      chip.stack = c1
      settle()
      expect(Stack.ownerOf(thing)).toBe(c1)
      expect(chip.getAttribute("stack")).toBe("Column#C1")
    })

    test("a property declared as a thing:  its attribute is the thing's reference, both ways", async () => {
      const chip = await ElementFixture.render<ChipElement>('<board-chip label="blue" home="Stack#C2"></board-chip>')
      await ElementFixture.settle(chip)
      settle()
      const thing = chip.component!.currentThing!
      // the tag's attribute won:  the thing it made took the column it names
      expect(thing.home).toBe(c2)

      thing.home = c1
      settle()
      expect(chip.getAttribute("home")).toBe("Column#C1")
      expect(chip.home).toBe("Column#C1")

      chip.removeAttribute("home")
      expect(thing.home).toBeUndefined()
    })
  })

  describe("an element the program draws is named after its thing, by its id (J43)", () => {
    /** A playing card, named for its rank and suit as Drawable Solitaire's is;  drawn as its name. */
    class Playing extends View {
      static elementTag = core.defineElement(this, "Drawable Parlor")
      get rank(): string | undefined {
        return this.getProp("rank") as string | undefined
      }
      set rank(value) {
        this.setProp("rank", value)
      }
      get suit(): string | undefined {
        return this.getProp("suit") as string | undefined
      }
      set suit(value) {
        this.setProp("suit", value)
      }
      get name() {
        // unset, a rank reads as "" (epic `prefs-and-undo` P7):  no rank, no name
        return this.rank ? `${this.rank}-of-${this.suit}` : undefined
      }
      draw(): ReturnType<View["draw"]> {
        return (h("i", {}, () => `${this.name ?? "blank"}`) as unknown as () => ReturnType<View["draw"]>)()
      }
    }
    Playing.declareProp("rank", { type: "text" })
    Playing.declareProp("suit", { type: "text" })
    /** A table with two decks' queens of one suit, and a blank card with no name -- see `parlorOf()`. */
    class Parlor extends App {
      cards: Playing[] = []
      draw(): ReturnType<View["draw"]> {
        const children = this.cards.map((card) => () => core.drawThing(card))
        return (h("div", {}, ...children) as unknown as () => ReturnType<View["draw"]>)()
      }
    }

    /** Let the things' and Solid's changes run. */
    function settle() {
      core.flush()
      flush()
    }

    /**
     * A table with two queens of `suit`, from two decks, and a blank card.
     * - A suit of its own per test:  the program's things outlive a test, and count when ids are numbered.
     */
    function parlorOf(suit: string): Parlor {
      const parlor = new Parlor()
      parlor.cards = [new Playing({ rank: "queen", suit }), new Playing({ rank: "queen", suit }), new Playing()]
      return parlor
    }

    /** `app` drawn in a new root on the page, settled:  the root, and its card elements. */
    async function drawn(app: View) {
      const root = document.createElement("div")
      document.body.append(root)
      core.mountApp(app, root)
      flush()
      await ElementFixture.settle(root)
      settle()
      return { root, cards: [...root.querySelectorAll<HTMLElement>("parlor-playing")] }
    }

    test("each card's id is its thing's name;  a second deck's queen is -2;  a card with no name has no id", async () => {
      const { root, cards } = await drawn(parlorOf("spades"))
      expect(cards.map((card) => card.id)).toEqual(["queen-of-spades", "queen-of-spades-2", ""])
      expect(cards[2]!.hasAttribute("id")).toBe(false)
      root.remove()
    })

    test("its id follows its thing's name;  another element drawing the same thing has the same id", async () => {
      const parlor = parlorOf("clubs")
      const { root, cards } = await drawn(parlor)
      expect(cards[0]!.id).toBe("queen-of-clubs")
      parlor.cards[0]!.rank = "king"
      settle()
      expect(cards[0]!.id).toBe("king-of-clubs")
      // the blank card gets a name:  it gets an id
      parlor.cards[2]!.rank = "ace"
      parlor.cards[2]!.suit = "hearts"
      settle()
      expect(cards[2]!.id).toBe("ace-of-hearts")

      // drawn again elsewhere, as a card moved to another pile is:  the same id, never a new number
      const again = await drawn(parlor.cards[1]!)
      expect(again.root.firstElementChild!.id).toBe(cards[1]!.id)
      root.remove()
      again.root.remove()
    })

    test("the handed thing always wins:  an id never makes it draw another thing;  an id the page writes is kept", async () => {
      const parlor = parlorOf("diamonds")
      const { root, cards } = await drawn(parlor)
      const [first, second] = cards as [HTMLElement, HTMLElement]
      expect(second.id).toBe("queen-of-diamonds-2")
      // a hand-written tag with this id would draw the FIRST deck's queen:  the second's element keeps its own
      second.id = "queen-of-diamonds"
      await ElementFixture.settle(root)
      settle()
      expect(SpellElement.thingOf(second)).toBe(parlor.cards[1])
      expect(second.shadowRoot!.textContent).toBe("queen-of-diamonds")
      // the page's id stays, even when the thing's name changes
      parlor.cards[1]!.rank = "jack"
      settle()
      expect(second.id).toBe("queen-of-diamonds")
      expect(second.shadowRoot!.textContent).toBe("jack-of-diamonds")
      // writing ids never wrote the things:  each element shows its own card's values
      expect([first, second].map((card) => card.getAttribute("rank"))).toEqual(["queen", "jack"])
      root.remove()
    })
  })

  describe("an element class compiled TypeScript hands over:  the page builds the tag on it (P10)", () => {
    /** A tile, labelled, drawn as its label. */
    class Tile extends View {
      static elementTag = core.defineElement(this, "Board")
      static css = ".tile { color: rgb(7, 8, 9) }"
      get label() {
        return this.getProp("label")
      }
      set label(value) {
        this.setProp("label", value)
      }
      get size() {
        return this.getProp("size")
      }
      set size(value) {
        this.setProp("size", value)
      }
      flip() {
        return `flipped ${this.label}`
      }
      poke() {
        return "poked"
      }
      draw(): ReturnType<View["draw"]> {
        return (h("span", { class: "tile" }, () => `${this.label}`) as unknown as () => ReturnType<View["draw"]>)()
      }
    }
    Tile.declareProp("label", { type: "text" })
    Tile.declareProp("size", { type: "number" })

    /** Its element class, as compiled TypeScript writes one:  only what's the tile's own, and a method of its own. */
    class TileElement extends SpellElement<Tile> {
      @E.proto static vocabulary = SpellElement.vocabularyFor("board-tile", "tile", [
        { name: "label", kind: "string", description: "Its label, as written." },
        { name: "glow", kind: "boolean", description: "None of a tile's properties." }
      ])
      @E.protoMerged static elementSetup = {
        styleSheets: { "board-tile": Tile.css }
      } satisfies Partial<E.ElementSetup>

      flip() {
        return `element: ${this.currentThing?.flip()}`
      }
    }
    core.useElement(Tile, TileElement)

    /** A tile with a sheet of its own too, and an element class saying only that. */
    class Gem extends Tile {
      static elementTag = core.defineElement(this, "Board")
      static css = ".tile { background-color: rgb(4, 5, 6) }"
    }
    class GemElement extends SpellElement<Gem> {
      @E.proto static vocabulary = SpellElement.vocabularyFor("board-gem", "gem", [])
      @E.protoMerged static elementSetup = {
        styleSheets: { "board-gem": Gem.css }
      } satisfies Partial<E.ElementSetup>
    }
    core.useElement(Gem, GemElement)

    type TileTag = HTMLElement & {
      label: unknown
      size: unknown
      flip(): string
      poke(): string
      component?: SpellElement<Tile>
    }

    test("its tag is built on the class:  its attributes, then the type's it left out;  its sheet", async () => {
      await Promise.resolve()
      const element = await ElementFixture.render<TileTag>('<board-tile label="A" glow></board-tile>')
      await ElementFixture.settle(element)
      core.flush()
      flush()
      expect(element.component).toBeInstanceOf(TileElement)
      const attributes = element.component!.vocabulary.attributes as readonly E.AttributeSpec[]
      expect(attributes.map((attribute) => attribute.name)).toEqual(["thing", "move-delay", "label", "size", "glow"])
      expect(attributes.find((attribute) => attribute.name === "label")!.description).toBe("Its label, as written.")
      const tile = element.shadowRoot!.querySelector(".tile")!
      expect(tile.textContent).toBe("A")
      expect(getComputedStyle(tile).color).toBe("rgb(7, 8, 9)")

      // the element and its thing agree, as for a bare element:  one the class names, and one it left out
      element.label = "B"
      element.size = 3
      core.flush()
      flush()
      expect(element.component!.currentThing!.label).toBe("B")
      expect(element.component!.currentThing!.size).toBe(3)
    })

    test("a method the class writes is the element's;  the type's others call its thing", async () => {
      const element = await ElementFixture.render<TileTag>('<board-tile label="C"></board-tile>')
      await ElementFixture.settle(element)
      expect(element.flip()).toBe("element: flipped C")
      expect(element.poke()).toBe("poked")
    })

    test("its own sheet comes after its super-types', as for javascript", async () => {
      const element = await ElementFixture.render<TileTag>('<board-gem label="D"></board-gem>')
      await ElementFixture.settle(element)
      flush()
      const tile = element.shadowRoot!.querySelector(".tile")!
      expect(getComputedStyle(tile).color).toBe("rgb(7, 8, 9)")
      expect(getComputedStyle(tile).backgroundColor).toBe("rgb(4, 5, 6)")
    })

    test("the page defines the tag once:  defining it again keeps it", () => {
      const defined = customElements.get("board-tile")
      SpellElement.defineFor("board-tile", Tile, core)
      expect(customElements.get("board-tile")).toBe(defined)
    })

    test("the TypeScript writer knows every member an element has:  a type's method of that name is left out", async () => {
      const element = await ElementFixture.render<TileTag>("<board-tile></board-tile>")
      await ElementFixture.settle(element)
      const names = new Set(Object.getOwnPropertyNames(element.component))
      for (
        let at: object | null = SpellElement.prototype;
        at && at !== Object.prototype;
        at = Object.getPrototypeOf(at)
      ) {
        for (const name of Object.getOwnPropertyNames(at)) names.add(name)
      }
      names.delete("constructor")
      expect([...names].filter((name) => !TSWriter.ELEMENT_MEMBERS.has(name)).sort()).toEqual([])
    })
  })
})

/**
 * Motion ON for this test:  `prefers-reduced-motion: reduce` reads false, in this file's frame only.
 * - Every browser test's page asks for reduced motion (the kit's `browserMode()`;  epic `debut` I77),
 *   and nothing glides then (`Glides`).
 * - Not the page's own setting:  the files beside this one share the page.
 */
function motionOn(): void {
  const matchMedia = window.matchMedia.bind(window)
  const spy = vi.spyOn(window, "matchMedia").mockImplementation((query) => {
    const list = matchMedia(query)
    // the real list, `matches` overridden:  the program's core listens to its `change` (epic `solid-2-final` P35),
    // which a copy (`{ ...list }`) hasn't got
    if (/prefers-reduced-motion:\s*reduce/.test(query)) Object.defineProperty(list, "matches", { value: false })
    return list
  })
  onTestFinished(() => spy.mockRestore())
}
