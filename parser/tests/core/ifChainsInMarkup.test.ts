import { parseHTML } from "linkedom"
import { flush, createSignal, getObserver } from "solid-js"
import { render } from "@solidjs/web"
import { describe, test, expect, vi, beforeAll, beforeEach, afterEach } from "vite-plus/test"

import { useSolid } from "spell/util"
import { core } from "spell/parser/core"
import type { Drawing } from "spell/parser/core/drawing"
import { parseSpellProject, registerTestComponentPack, runSpellFiles } from "spell/parser/spell/test"

/**
 * An IF-CHAIN INSIDE MARKUP, drawn (epic `elemental-spell`, Owen 2026-10-25):  ONLY the branch whose phrase holds is
 * on the page, `core.drawIf()`.
 * - A branch that isn't the one draws nothing, so reads nothing:  a place's read under it waits until it shows.
 * - A flip draws the new branch;  a change that keeps the branch keeps its elements.
 * - The same with a drawing's bare names (`<segment>`) and Spell UI's own (`<ui-segment>`):  the same program.
 * - Compiled, then run on `core`'s source, into a fake page (linkedom), as `drawing.test.ts` draws.
 */
describe("an <if> inside markup", () => {
  /** A card whose drawing picks one of three things inside its segment. */
  const BARE = [
    'a "card" is a view:',
    '\tits "up" is yes or no',
    '\tits "rank" is a number',
    '\tits "face" is text',
    "\tto draw it:",
    "\t\t<segment>",
    "\t\t\t<if its up is yes>",
    "\t\t\t\t<text>{its face}</text>",
    "\t\t\t<otherwise if its rank is 1>",
    "\t\t\t\tAce down",
    "\t\t\t<otherwise>",
    "\t\t\t\t<button>down</button>",
    "\t\t\t</>",
    "\t\t</segment>",
    "set card to a new card with rank = 5"
  ]
  /** The same card with Spell UI's own tags. */
  const CODE_SPELL = [
    'a "card" is a view where:',
    '\t- its "up" is yes or no',
    '\t- its "rank" is a number',
    '\t- its "face" is text',
    "\t- to draw it:",
    "\t\t<ui-segment>",
    "\t\t\t<if its up is yes>",
    "\t\t\t\t<ui-text>{its face}</ui-text>",
    "\t\t\t<otherwise if its rank is 1>",
    "\t\t\t\tAce down",
    "\t\t\t<otherwise>",
    "\t\t\t\t<ui-button>down</ui-button>",
    "\t\t\t</>",
    "\t\t</ui-segment>",
    "set card to a new card with rank = 5"
  ]

  let page: ReturnType<typeof parseHTML>
  let element: HTMLElement
  let dispose: (() => void) | undefined

  beforeAll(() => {
    registerTestComponentPack()
    page = parseHTML("<!doctype html><html><head></head><body></body></html>")
    for (const name of ["window", "document", "Node", "Element", "HTMLElement", "Event", "CustomEvent"]) {
      vi.stubGlobal(name, page[name as keyof typeof page])
    }
    useSolid({ createSignal, getObserver, flush })
  })

  beforeEach(() => {
    element = page.document.createElement("div")
    page.document.body.appendChild(element)
  })

  afterEach(() => {
    dispose?.()
    dispose = undefined
    element.remove()
  })

  /** The card `lines` make, drawn into `element`;  `reads` counts each read of its face. */
  function drawnCard(path: string, lines: string[]) {
    const { card } = runSpellFiles([{ path, contents: lines.join("\n") }])("card") as {
      card: { up: boolean; rank: number; face: string; draw(): Drawing }
    }
    const face = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(card), "face")!
    const reads = { face: 0 }
    Object.defineProperty(card, "face", {
      get() {
        reads.face++
        return face.get!.call(card)
      },
      set(value: string) {
        face.set!.call(card, value)
      }
    })
    card.face = "Five"
    dispose = render(() => card.draw(), element)
    core.flush()
    return { card, reads }
  }

  /** What the segment holds:  each element by its tag, each text as it reads. */
  function drawn(): string[] {
    const segment = element.firstElementChild!
    return [...segment.childNodes]
      .map((node) => (node.nodeType === 1 ? (node as Element).localName : node.textContent!.trim()))
      .filter(Boolean)
  }

  test("only the branch whose phrase holds is on the page:  no branch drawn hidden", () => {
    drawnCard("/Card.spell", BARE)
    expect(drawn()).toEqual(["ui-button"])
    expect(element.querySelector("[hidden]")).toBe(null)
  })

  test("a branch that isn't the one reads nothing:  its face is read once it shows", () => {
    const { card, reads } = drawnCard("/Card.spell", BARE)
    expect(reads.face).toBe(0)
    card.up = true
    core.flush()
    expect(drawn()).toEqual(["ui-text"])
    expect(element.textContent).toBe("Five")
    expect(reads.face).toBeGreaterThan(0)
  })

  test("a flip draws the new branch and lets the old one go;  a change that keeps the branch keeps its elements", () => {
    const { card } = drawnCard("/Card.spell", BARE)
    // `<otherwise if its rank is 1>`
    card.rank = 1
    core.flush()
    expect(drawn()).toEqual(["Ace down"])
    // `<if its up is yes>` wins over every branch after it
    card.up = true
    core.flush()
    expect(drawn()).toEqual(["ui-text"])
    const text = element.firstElementChild!.firstElementChild
    // the same branch:  the same element, only its text changes
    card.rank = 7
    card.face = "Seven"
    core.flush()
    expect(element.firstElementChild!.firstElementChild).toBe(text)
    expect(element.textContent).toBe("Seven")
    // `<otherwise>`, again
    card.up = false
    core.flush()
    expect(drawn()).toEqual(["ui-button"])
  })

  test("Spell UI's own tags draw the same", () => {
    drawnCard("/Card.spell", CODE_SPELL)
    expect(drawn()).toEqual(["ui-button"])
  })

  test("both compile to the same program", () => {
    const code = (path: string, lines: string[]) => {
      const [file] = parseSpellProject([{ path, contents: lines.join("\n") }]).files
      expect(file!.errors).toEqual([])
      return file!.compiled
        .replace(/\/\*! SPELL: DECLARES[^]*?\*\//g, "")
        .split("\n")
        .filter((line) => line.trim() && !line.trim().startsWith("//"))
        .join("\n")
    }
    expect(code("/Card.spell", BARE)).toBe(code("/Card.spell", CODE_SPELL))
  })
})

/**
 * AN IF-CHAIN INSIDE A BRANCH (a project's part pane, 2026-12-02):  `<if>` ... `</if>` `<otherwise>` ... right inside
 * an `<otherwise>`, or indented under an `<if>`, is a chain of its own, its `<otherwise>` its own.
 * - Read once as the outer chain's next branch:  "<otherwise> needs an "if" before it", and the closers after it lost.
 * - An `<otherwise>` in line with the outer `<if>` is still the outer chain's.
 */
describe("an <if> chain inside a branch", () => {
  /** A card drawing `<if> inner chain <otherwise> another` with `branch` lines around its inner chain. */
  const card = (draw: string[]) => [
    'a "card" is a view:',
    '\tits "up" is yes or no',
    '\tits "rank" is a number',
    "\tto draw it:",
    "\t\t<segment>",
    ...draw.map((line) => `\t\t\t${line}`),
    "\t\t</segment>",
    "set card to a new card with rank = 5"
  ]
  /** As the part pane wrote it:  the inner chain right inside the outer `<otherwise>`, every branch closed. */
  const IN_OTHERWISE = card([
    "<if its up is yes>",
    "\t<text>up</text>",
    "</if>",
    "<otherwise>",
    "\t<if its rank is 1>",
    "\t\t<text>ace</text>",
    "\t</if>",
    "\t<otherwise>",
    "\t\t<text>other</text>",
    "\t</otherwise>",
    "\t<text>down</text>",
    "</otherwise>"
  ])
  /** The inner chain under an `<if>`, its branches not closed but by `</>`:  their indents say whose they are. */
  const IN_IF = card([
    "<if its up is yes>",
    "\t<if its rank is 1>",
    "\t\t<text>ace</text>",
    "\t<otherwise if its rank is 2>",
    "\t\t<text>two</text>",
    "\t<otherwise>",
    "\t\t<text>other</text>",
    "\t</>",
    "<otherwise>",
    "\t<text>down</text>",
    "</>"
  ])

  let page: ReturnType<typeof parseHTML>
  let element: HTMLElement
  let dispose: (() => void) | undefined

  beforeAll(() => {
    registerTestComponentPack()
    page = parseHTML("<!doctype html><html><head></head><body></body></html>")
    for (const name of ["window", "document", "Node", "Element", "HTMLElement", "Event", "CustomEvent"]) {
      vi.stubGlobal(name, page[name as keyof typeof page])
    }
    useSolid({ createSignal, getObserver, flush })
  })

  beforeEach(() => {
    element = page.document.createElement("div")
    page.document.body.appendChild(element)
  })

  afterEach(() => {
    dispose?.()
    dispose = undefined
    element.remove()
  })

  /** `lines`' card, drawn:  it and what its segment's texts say, each time `look()` asks. */
  function drawnCard(lines: string[]) {
    const [file] = parseSpellProject([{ path: "/Card.spell", contents: lines.join("\n") }]).files
    expect(file!.errors.map(String)).toEqual([])
    const { card } = runSpellFiles([{ path: "/Card.spell", contents: lines.join("\n") }])("card") as {
      card: { up: boolean; rank: number; draw(): Drawing }
    }
    dispose = render(() => card.draw(), element)
    core.flush()
    const look = () => {
      core.flush()
      return [...element.querySelectorAll("ui-text")].map((text) => text.textContent)
    }
    return { card, look }
  }

  test("right inside an <otherwise>:  its own chain, the outer one's branch around it", () => {
    const { card, look } = drawnCard(IN_OTHERWISE)
    expect(look()).toEqual(["other", "down"])
    card.rank = 1
    expect(look()).toEqual(["ace", "down"])
    card.up = true
    expect(look()).toEqual(["up"])
  })

  test("under an <if>:  an <otherwise> in line with the inner <if> is its, one in line with the outer <if> the outer's", () => {
    const { card, look } = drawnCard(IN_IF)
    expect(look()).toEqual(["down"])
    card.up = true
    expect(look()).toEqual(["other"])
    card.rank = 2
    expect(look()).toEqual(["two"])
    card.rank = 1
    expect(look()).toEqual(["ace"])
  })
})

/**
 * AN `<if>` STRAIGHT INSIDE A `<for>`, as an item's whole drawing (or one of its lines):  `core.drawIf()`, as inside
 * markup, so the branch drawn follows its condition.
 * - An item is drawn once:  a plain `if` there read its condition once, so an item whose condition first didn't
 *   hold drew nothing for good (wrapped in a `<stack>`, it followed).
 * - A `<for>` in an item's drawing is a read (`core.drawRead()`), its items made once:  as a status page's reports are.
 */
describe("an <if> straight inside a <for>", () => {
  /** A shelf of rows, each row's films;  each film drawn only while it's `up`, `lines` its loop's body. */
  const shelf = (body: string[]) => [
    'a "film" is a thing:',
    '\tits "up" is yes or no',
    '\tits "title" is text',
    'a "row" is a thing:',
    '\tits "films" is a list of films',
    'a "shelf" is a view:',
    '\tits "rows" is a list of rows',
    "\tto draw it:",
    "\t\t<segment>",
    "\t\t\t<for row in its rows>",
    "\t\t\t\t<for film in row's films>",
    ...body.map((line) => `\t\t\t\t\t${line}`),
    "\t\t\t\t</for>",
    "\t\t\t</for>",
    "\t\t</segment>",
    'set film to a new film with title = "Alien"',
    "set row to a new row",
    "add film to row's films",
    "set shelf to a new shelf",
    "add row to shelf's rows"
  ]

  let page: ReturnType<typeof parseHTML>
  let element: HTMLElement
  let dispose: (() => void) | undefined

  beforeAll(() => {
    registerTestComponentPack()
    page = parseHTML("<!doctype html><html><head></head><body></body></html>")
    for (const name of ["window", "document", "Node", "Element", "HTMLElement", "Event", "CustomEvent"]) {
      vi.stubGlobal(name, page[name as keyof typeof page])
    }
    useSolid({ createSignal, getObserver, flush })
  })

  beforeEach(() => {
    element = page.document.createElement("div")
    page.document.body.appendChild(element)
  })

  afterEach(() => {
    dispose?.()
    dispose = undefined
    element.remove()
  })

  /** `lines`' shelf, drawn:  its film, and what its texts say each time `look()` asks. */
  function drawnShelf(lines: string[]) {
    const [file] = parseSpellProject([{ path: "/Shelf.spell", contents: lines.join("\n") }]).files
    expect(file!.errors.map(String)).toEqual([])
    const { shelf, film } = runSpellFiles([{ path: "/Shelf.spell", contents: lines.join("\n") }])("shelf, film") as {
      shelf: { draw(): Drawing }
      film: { up: boolean }
    }
    dispose = render(() => shelf.draw(), element)
    const look = () => {
      core.flush()
      return [...element.querySelectorAll("ui-text")].map((text) => text.textContent)
    }
    return { film, look }
  }

  test("alone:  the film shows once it's up, and goes when it isn't", () => {
    const { film, look } = drawnShelf(shelf(["<if film's up is yes>", "\t<text>{film's title}</text>", "</if>"]))
    expect(look()).toEqual([])
    film.up = true
    expect(look()).toEqual(["Alien"])
    film.up = false
    expect(look()).toEqual([])
  })

  test("beside other markup, and with an <otherwise>", () => {
    const { film, look } = drawnShelf(
      shelf([
        "<if film's up is yes>",
        "\t<text>{film's title}</text>",
        "<otherwise>",
        "\t<text>down</text>",
        "</otherwise>",
        "<text>after</text>"
      ])
    )
    expect(look()).toEqual(["down", "after"])
    film.up = true
    expect(look()).toEqual(["Alien", "after"])
  })
})

/**
 * A DRAWING THAT'S ONE `<if>`, with nothing around it:  a branch standing alone, an error saying so (write `if ...` on
 * a line of its own), but drawn only while its phrase holds, a chain of its own.
 * - It drew its children whatever its phrase said:  the `<if>` was left out as it compiled.
 * - Beside other markup at a drawing's top, or with an `<otherwise>` after it, it was a chain already.
 */
describe("a drawing that's one <if>", () => {
  /** A card whose whole drawing is `<if its up is yes>` around a button. */
  const LONE = [
    'a "card" is a view:',
    '\tits "up" is yes or no',
    "\tto draw it:",
    "\t\t<if its up is yes>",
    "\t\t\t<button>shown</button>",
    "\t\t</if>",
    "set card to a new card"
  ]

  beforeAll(() => registerTestComponentPack())

  test("still an error, saying to write `if ...` on a line of its own", () => {
    const [file] = parseSpellProject([{ path: "/Card.spell", contents: LONE.join("\n") }]).files
    expect(file!.errors.map(String).join("\n")).toContain("on a line of its own")
  })

  test("its button drawn only while its phrase holds:  a chain of its own, `core.drawIf()`", () => {
    const [file] = parseSpellProject([{ path: "/Card.spell", contents: LONE.join("\n") }]).files
    expect(file!.compiled).toContain(`return [() => core.drawIf(() => this.up, () => [h("ui-button", "shown")])]`)
    expect(file!.compiled).not.toContain(`return [h("ui-button", "shown")]`)
  })

  test("drawn the same as the chain beside other markup, which always was one", () => {
    const drawOf = (lines: string[]) => {
      const [file] = parseSpellProject([{ path: "/Card.spell", contents: lines.join("\n") }]).files
      return /draw\(\) \{[^]*?\n {2}\}/.exec(file!.compiled)![0]
    }
    const beside = [...LONE.slice(0, 3), "\t\t<text>first</text>", ...LONE.slice(3)]
    expect(drawOf(beside)).toContain(`() => core.drawIf(() => this.up, () => [h("ui-button", "shown")])`)
  })
})
