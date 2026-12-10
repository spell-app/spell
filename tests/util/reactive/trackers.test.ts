import { describe, test, expect, vi, afterEach } from "vite-plus/test"

import {
  Observable,
  TYPE_KEY,
  trackersContext,
  trackersOf,
  derived,
  deriveWith,
  flushTrackers,
  getProps,
  observe,
  prop,
  schemaOf,
  sourcesReadBy,
  thing,
  typedJSON,
  type PropInfo
} from "spell/util"

/**
 * Trackers, pinned:  the measured design of `guides/solid/experiments/spell-cells.ts` and `decorators.ts`,
 * on the REAL `Observable`.  Solid's half (each tracker's signal, staged DOM writes) is the app's
 * `trackersOnSolid.browser.test.tsx`:  it needs Solid's client build.
 * - `observe()` stands in for a Solid computation here.
 */

/** Rank and suit, as compiled spell declares them:  `static { this.declareProp(...) }` + accessor pairs. */
class Card extends Observable {
  static {
    this.declareProp("suit", { type: "text", default: "hearts" })
    this.declareProp("rank", { type: "number", default: 1 })
  }
  get suit(): string {
    return this.getProp("suit")
  }
  set suit(value: string) {
    this.setProp("suit", value)
  }
  get rank(): number {
    return this.getProp("rank")
  }
  set rank(value: number) {
    this.setProp("rank", value)
  }
  /** Plain getter:  re-computed on every read. */
  get color() {
    colorRuns.plain++
    return this.suit === "hearts" || this.suit === "diamonds" ? "red" : "black"
  }
  /** Same as `color`, memoized -- the equality-cutoff tests read this. */
  get cachedColor(): string {
    return this.derive("cachedColor", function (): string {
      colorRuns.cached++
      return this.suit === "hearts" || this.suit === "diamonds" ? "red" : "black"
    })
  }
  get label() {
    return `${this.rank} of ${this.suit} (${this.color})`
  }
  /** For tests to set an undeclared prop. */
  set(name: string, value: unknown) {
    this.setProp(name, value)
  }
}

/** How often each color getter computed. */
const colorRuns = { plain: 0, cached: 0 }

afterEach(() => {
  vi.restoreAllMocks()
})

describe("read-after-write", () => {
  test("a read right after a write sees it", () => {
    const card = new Card({ rank: 7 })
    card.suit = "spades"
    expect(card.label).toBe("7 of spades (black)")
  })

  test("a reader re-runs on a write, once per real change", () => {
    const card = new Card({ rank: 7 })
    const drawn: string[] = []
    const stop = observe(() => {
      drawn.push(card.label)
    })
    card.suit = "spades"
    card.suit = "spades" // `===`:  nobody's notified
    stop()
    card.suit = "clubs" // stopped
    expect(drawn).toEqual(["7 of hearts (red)", "7 of spades (black)"])
  })

  test("a reader never re-runs for a write it makes itself while running", () => {
    const card = new Card({})
    let runs = 0
    const stop = observe(() => {
      runs++
      card.rank = card.rank + 1
    })
    expect(runs).toBe(1)
    expect(card.rank).toBe(2)
    card.rank = 10
    expect(runs).toBe(2)
    stop()
  })

  test("an unset prop is tracked too:  its first write re-runs a reader", () => {
    const card = new Card({})
    const seen: unknown[] = []
    const stop = observe(() => {
      seen.push((card as unknown as Record<string, unknown>).nickname ?? card.toJSON().nickname)
    })
    card.set("nickname", "Ace")
    stop()
    // `nickname` has no accessor:  read through `toJSON()`, which tracks the key set
    expect(seen).toEqual([undefined, "Ace"])
  })

  test("`toJSON()` tracks each value too:  a reader re-runs when one changes (output-targets V14, `<ui-form debug>`)", () => {
    const card = new Card({ rank: 7 })
    const seen: string[] = []
    const stop = observe(() => {
      seen.push(JSON.stringify(card))
    })
    card.rank = 8
    card.rank = 8
    stop()
    expect(seen).toEqual(['{"rank":7}', '{"rank":8}'])
  })
})

describe("keys in creation order", () => {
  test("overwrite keeps its place, delete removes, re-set appends;  readers re-run only when the SET changes", () => {
    const card = new Card({})
    const seen: string[][] = []
    const stop = observe(() => {
      seen.push(card.keys())
    })
    card.suit = "clubs"
    card.rank = 3
    card.set("nickname", "Ace")
    card.suit = "diamonds" // overwrite:  same order, no re-run
    card.deleteProp("rank")
    card.rank = 9
    stop()
    expect(seen).toEqual([
      [],
      ["suit"],
      ["suit", "rank"],
      ["suit", "rank", "nickname"],
      ["suit", "nickname"],
      ["suit", "nickname", "rank"]
    ])
  })

  test("integer-like keys keep their places (a `Map`, not a plain object)", () => {
    const card = new Card({})
    card.set("10", "ten")
    card.set("2", "two")
    card.set("a", "letter")
    expect(card.keys()).toEqual(["10", "2", "a"])
    // NOTE: `toJSON()` is a plain object, so it DOES hoist them:  `keys()` is the order
    expect(Object.keys(card.toJSON())).toEqual(["2", "10", "a"])
  })

  test("setting `undefined` deletes", () => {
    const card = new Card({ rank: 4 })
    card.set("rank", undefined)
    expect(card.keys()).toEqual([])
    expect(card.rank).toBe(1) // its declared default
  })

  test("a declared `default` isn't stored;  an `init` is, once per instance", () => {
    class Hand extends Observable {
      static {
        this.declareProp("cards", { init: () => [] })
      }
      get cards(): string[] {
        return this.getProp("cards")
      }
    }
    const card = new Card({})
    expect(card.suit).toBe("hearts")
    expect(card.keys()).toEqual([])
    const hand = new Hand({})
    expect(hand.cards).toBe(hand.cards)
    expect(new Hand({}).cards).not.toBe(hand.cards)
    expect(hand.keys()).toEqual(["cards"])
  })
})

describe("typed JSON (output-targets P15, Q49)", () => {
  test('`typedJSON()`:  `"$type"`, the class\'s name, first -- then the props, in `keys()` order', () => {
    const card = new Card({ suit: "clubs", rank: 3 })
    expect(JSON.stringify(typedJSON(card))).toBe('{"$type":"Card","suit":"clubs","rank":3}')
    expect(typedJSON(card, "Joker")[TYPE_KEY]).toBe("Joker")
  })

  test('`"$type"` is never a prop:  not in `keys()`, nor `getProps()`', () => {
    const card = new Card({ rank: 3 })
    typedJSON(card)
    expect(card.keys()).toEqual(["rank"])
    expect(getProps(card)).toEqual({ rank: 3 })
    expect(card.toJSON()).toEqual({ rank: 3 })
  })

  test("tracked, as `getProps()`:  a reader re-runs when a value changes", () => {
    const card = new Card({ rank: 7 })
    const seen: string[] = []
    const stop = observe(() => {
      seen.push(JSON.stringify(typedJSON(card)))
    })
    card.rank = 8
    stop()
    expect(seen).toEqual(['{"$type":"Card","rank":7}', '{"$type":"Card","rank":8}'])
  })
})

describe("property types", () => {
  test("declared types win:  a mismatch is checked (`checkPropType()`), and stored anyway", () => {
    const check = vi.spyOn(Card.prototype as any, "checkPropType").mockImplementation(() => {})
    const card = new Card({})
    card.set("rank", "seven")
    expect(check).toHaveBeenCalledWith("rank", "seven", { type: "number", default: 1 })
    expect(card.rank).toBe("seven")
  })

  test("undeclared:  observed per class, WIDENED on a mismatch with a dev warning -- never thrown", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    class Scored extends Card {}
    const card = new Scored({})
    card.set("score", 10)
    card.set("score", 11)
    card.set("score", null) // nothing:  doesn't count
    card.set("score", "high")
    expect(Scored.schema.typeOf("score")).toBe("number | text")
    expect(Scored.schema.typeOf("rank")).toBe("number")
    expect(warn).toHaveBeenCalledTimes(1)
  })

  test("an object counts by class, with `instanceof`:  a subclass where its class was is no widening", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    class Held extends Card {}
    class Ace extends Card {}
    const card = new Held({})
    card.set("other", new Card({}))
    card.set("other", new Ace({}))
    expect(warn).not.toHaveBeenCalled()
    expect(Held.schema.typeOf("other")).toBe("Card")
  })

  test("a subclass's schema chains to its parent's", () => {
    class Joker extends Card {
      static {
        this.declareProp("color", { oneOf: ["red", "black"] })
      }
    }
    expect(schemaOf(Joker).info("suit")).toEqual({ type: "text", default: "hearts" })
    expect(schemaOf(Joker).info("color")?.oneOf).toEqual(["red", "black"])
    expect(schemaOf(Card).info("color")).toBeUndefined()
  })

  test("`itemType`:  the class a list prop holds, kept in the schema -- nothing checks it yet", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    class Project extends Observable {
      static {
        this.declareProp("tasks", { itemType: "Task", init: () => [] })
      }
      get tasks(): unknown[] {
        return this.getProp("tasks")
      }
      set tasks(tasks: unknown[]) {
        this.setProp("tasks", tasks)
      }
    }
    const project = new Project({})
    expect(schemaOf(Project).info("tasks")?.itemType).toBe("Task")
    expect(project.tasks).toEqual([])
    project.tasks = ["not a task"]
    expect(warn).not.toHaveBeenCalled()
    expect(project.tasks).toEqual(["not a task"])
  })
})

describe("updates only on differences:  the equality cutoff", () => {
  test("a memoized derived value's readers re-run only when its value changes", () => {
    const card = new Card({})
    const runs = { plain: 0, cached: 0 }
    const stops = [
      observe(() => {
        runs.plain++
        void card.color
      }),
      observe(() => {
        runs.cached++
        void card.cachedColor
      })
    ]
    card.suit = "diamonds" // still red
    flushTrackers()
    expect([runs.plain, runs.cached]).toEqual([2, 1])
    card.suit = "clubs" // black
    flushTrackers()
    expect([runs.plain, runs.cached]).toEqual([3, 2])
    stops.forEach((stop) => stop())
  })

  test("a derived value is current on the next line, and computes only when what it read changed", () => {
    const card = new Card({})
    colorRuns.cached = 0
    expect(card.cachedColor).toBe("red")
    expect(card.cachedColor).toBe("red")
    card.suit = "spades"
    expect(card.cachedColor).toBe("black")
    expect(colorRuns.cached).toBe(2)
  })
})

describe("`deriveWith()`:  a getter that can be swapped, as a live edit swaps it", () => {
  /** Two getters for one name, as a class's before and after an edit. */
  const before = function (this: Card) {
    return `${this.rank}`
  }
  const after = function (this: Card) {
    return `rank ${this.rank}`
  }

  test("the same getter:  worked out once, until what it read changes", () => {
    const card = new Card({})
    const getter = vi.fn(before)
    expect(deriveWith(card, "shown", getter)).toBe("1")
    expect(deriveWith(card, "shown", getter)).toBe("1")
    expect(getter).toHaveBeenCalledTimes(1)
    card.rank = 2
    expect(deriveWith(card, "shown", getter)).toBe("2")
    expect(getter).toHaveBeenCalledTimes(2)
  })

  test("another getter:  worked out again with it, and its readers hear of it", () => {
    const card = new Card({})
    let getter = before
    const seen: string[] = []
    const stop = observe(() => void seen.push(deriveWith(card, "shown", getter)))
    getter = after
    expect(deriveWith(card, "shown", getter)).toBe("rank 1")
    flushTrackers()
    expect(seen).toEqual(["1", "rank 1"])
    card.rank = 3
    flushTrackers()
    expect(seen.at(-1)).toBe("rank 3")
    stop()
  })
})

describe("state", () => {
  test("a dotted path sets inside its object and notifies the top-level name's readers", () => {
    class Loader extends Observable {
      get loadState(): { isLoaded?: boolean; isDirty?: boolean } {
        return this.getState("loadState", () => ({}))
      }
      mark(path: string, value: unknown) {
        this.setState(path, value)
      }
      reset() {
        this.resetState()
      }
    }
    const loader = new Loader({})
    const seen: unknown[] = []
    const stop = observe(() => {
      seen.push(loader.loadState.isDirty)
    })
    loader.mark("loadState.isDirty", true)
    loader.mark("loadState.isDirty", true) // `===`:  nothing
    loader.mark("loadState.isDirty", false)
    loader.reset()
    stop()
    expect(seen).toEqual([undefined, true, false, undefined])
    expect(loader.keys()).toEqual([])
  })
})

describe("decorators:  the same runtime shape as compiled spell", () => {
  /** `Card` again, hand-written. */
  @thing
  class DecoratedCard extends Observable {
    @prop({ type: "text", default: "hearts" })
    accessor suit!: string

    @prop({ type: "number", default: 1 })
    accessor rank!: number

    @prop({ init: () => [] })
    accessor notes!: string[]

    /** A PLAIN field:  safe only because `@thing` runs `create()` after it. */
    created = ""

    create() {
      this.created = `${this.rank} of ${this.suit}`
    }

    @derived
    get cachedColor() {
      decoratedColorRuns++
      return this.suit === "hearts" || this.suit === "diamonds" ? "red" : "black"
    }
  }
  let decoratedColorRuns = 0

  test("`@prop` reads, writes, defaults and per-instance `init`", () => {
    const card = new DecoratedCard({ rank: 7 })
    card.suit = "spades"
    expect([card.suit, card.rank]).toEqual(["spades", 7])
    expect(card.keys()).toEqual(["rank", "suit"])
    card.notes.push("lucky")
    expect(card.notes).toEqual(["lucky"])
    expect(new DecoratedCard({}).notes).toEqual([])
    expect(new DecoratedCard({}).suit).toBe("hearts")
  })

  test("`@thing` runs `create()` after the plain field's initializer", () => {
    expect(new DecoratedCard({ rank: 3 }).created).toBe("3 of hearts")
  })

  test("`@derived`:  the equality cutoff", () => {
    const card = new DecoratedCard({})
    let readerRuns = 0
    const stop = observe(() => {
      readerRuns++
      void card.cachedColor
    })
    card.suit = "diamonds"
    flushTrackers()
    expect(readerRuns).toBe(1)
    card.suit = "clubs"
    flushTrackers()
    expect(readerRuns).toBe(2)
    stop()
  })

  test("decorated and compiled-style classes build the same schema, keys and accessors", () => {
    const declared = (Class: Function) => Object.fromEntries(schemaOf(Class).declared) as Record<string, PropInfo>
    expect(declared(DecoratedCard).suit).toEqual(declared(Card).suit)
    expect(declared(DecoratedCard).rank).toEqual(declared(Card).rank)
    // up the chain:  `@thing` wraps the decorated class in a subclass
    const kinds = (Class: Function, name: string) => {
      let proto = Class.prototype
      while (!Object.hasOwn(proto, name)) proto = Object.getPrototypeOf(proto)
      const descriptor = Object.getOwnPropertyDescriptor(proto, name)!
      return [typeof descriptor.get, typeof descriptor.set]
    }
    expect(kinds(DecoratedCard, "suit")).toEqual(kinds(Card, "suit"))
    const compiled = new Card({ rank: 2, suit: "clubs" })
    const decorated = new DecoratedCard({ rank: 2, suit: "clubs" })
    expect(decorated.keys()).toEqual(compiled.keys())
    expect(decorated.toJSON()).toEqual(compiled.toJSON())
  })

  test("a decorated subclass inherits its parent's schema", () => {
    @thing
    class FaceCard extends DecoratedCard {
      @prop({ type: "text" })
      accessor face!: string
    }
    expect(["suit", "rank", "face"].map((name) => FaceCard.schema.typeOf(name))).toEqual(["text", "number", "text"])
    expect(new FaceCard({ face: "king" }).keys()).toEqual(["face"])
  })
})

describe("one context per page", () => {
  test("a second copy of the module shares the page's context", async () => {
    // `?copy`:  Vite loads the file again, as a separate module -- as a `spell-runtime.js` beside the app's
    // `spell/util`
    type Trackers = typeof import("spell/util/reactive/trackers")
    // @ts-expect-error -- a query on purpose:  Vite loads the file again, a second module
    const copy = (await import("spell/util/reactive/trackers.ts?copy")) as Trackers
    expect(copy.trackersContext).toBe(trackersContext)
  })
})

describe("sourcesReadBy()", () => {
  /** A dish with a title, and a label worked out from it, and a derived one worked out from that. */
  class Dish extends Observable {
    @prop({ type: "text", default: "Soup" })
    accessor title!: string

    get label() {
      return `A ${this.title}`
    }
    @derived get shout() {
      return this.label.toUpperCase()
    }
  }

  /** Has anything read one of `dish`'s trackers? */
  const hasRead = (sources: Set<unknown>, dish: object) => trackersOf(dish).some((cell) => sources.has(cell))

  test("what a getter read, through other getters", () => {
    const dish = new Dish()
    const other = new Dish()
    const sources = sourcesReadBy(() => dish.label)
    expect(hasRead(sources, dish)).toBe(true)
    expect(hasRead(sources, other)).toBe(false)
  })

  test("what a derived value read, even when it's already worked out", () => {
    const dish = new Dish()
    expect(dish.shout).toBe("A SOUP")
    expect(
      hasRead(
        sourcesReadBy(() => dish.shout),
        dish
      )
    ).toBe(true)
  })

  test("leaves nothing linked:  nothing's told of a later change", () => {
    const dish = new Dish()
    sourcesReadBy(() => dish.title)
    expect(trackersOf(dish).every((tracker) => !tracker.subs?.size)).toBe(true)
  })

  test("only what this run read:  a branch not taken isn't there", () => {
    const dish = new Dish()
    const other = new Dish()
    expect(
      hasRead(
        sourcesReadBy(() => dish.title || other.title),
        other
      )
    ).toBe(false)
  })

  test("what it throws, it throws, and leaves nothing linked", () => {
    const dish = new Dish()
    const read = () => {
      void dish.title
      throw new Error("no")
    }
    expect(() => sourcesReadBy(read)).toThrow("no")
    expect(trackersOf(dish).every((tracker) => !tracker.subs?.size)).toBe(true)
  })
})
