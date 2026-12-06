import { describe, test, expect } from "vite-plus/test"

import { sourcesReadBy } from "spell/util"

import { core, Thing, List, View } from "spell/parser/core"

/** Thing references:  `Tableau#T1`, `Pile#T1`, `Tableau#1` (epic `drawable-thing` P18). */
describe("thing references", () => {
  /** Piles of cards, as Drawable Solitaire's:  a tableau and a foundation are piles;  `name` is every list's, built in. */
  class Pile extends List {}
  class Tableau extends Pile {}
  class Foundation extends Pile {}
  const t1 = new Tableau({ name: "T1" })
  const t2 = new Tableau({ name: "T2" })
  const clubs = new Foundation({ name: "clubs" })

  test("Type#name finds the thing of that type with that name;  a super-type finds its sub-types' things", () => {
    expect(core.thingForReference("Tableau#T1")).toBe(t1)
    expect(core.thingForReference("Tableau#T2")).toBe(t2)
    expect(core.thingForReference("Pile#T1")).toBe(t1)
    expect(core.thingForReference("Pile#clubs")).toBe(clubs)
    expect(core.thingForReference("Tableau#clubs")).toBeUndefined()
    expect(core.thingNamed(Pile, "T2")).toBe(t2)
  })

  test("Type#1 finds the first of that type made, counting from 1;  a negative place counts from the end", () => {
    expect(core.thingForReference("Tableau#1")).toBe(t1)
    expect(core.thingForReference("Tableau#2")).toBe(t2)
    expect(core.thingForReference("Tableau#9")).toBeUndefined()
    expect(core.thingAtPlace(Tableau, -1)).toBe(t2)
    expect(core.thingAtPlace(Tableau, 0)).toBeUndefined()
    // a place counts its own type's things only, for now (T10)
    expect(core.thingForReference("Pile#1")).toBeUndefined()
  })

  test("what isn't a reference, or names a type the program hasn't, finds nothing", () => {
    for (const text of ["T1", "Tableau#", "#T1", "tableau#T1", "Joker#T1"]) {
      expect(core.thingForReference(text)).toBeUndefined()
    }
  })

  test("a thing's reference finds it again:  its name, else its top-level name, else its place", () => {
    expect(core.referenceFor(t1)).toBe("Tableau#T1")
    expect(core.referenceFor(clubs)).toBe("Foundation#clubs")
    // a name an earlier thing has:  its place instead
    class Hand extends Pile {}
    const first = new Hand({ name: "mine" })
    const second = new Hand({ name: "mine" })
    expect(core.thingNamed(Hand, "mine")).toBe(first)
    expect(core.referenceFor(second)).toBe("Hand#2")
    // no name:  its place
    class Note extends Thing {}
    // kept, as a program keeps them:  the registry holds things weakly
    const notes = [new Note(), new Note()]
    expect(core.referenceFor(notes[1])).toBe("Note#2")
    // not the program's thing:  none
    expect(core.referenceFor(new List())).toBeUndefined()
    expect(core.referenceFor(3)).toBeUndefined()
  })

  test("a thing's reference follows its own name, not the names of the things made before it (netlists I78)", () => {
    // a view's element shows each thing it holds by its reference:  one late among thousands followed every name
    class Part extends List {}
    const parts = Array.from({ length: 3000 }, (_, i) => new Part({ name: `part-${i}` }))
    const last = parts.at(-1)!
    expect(core.referenceFor(last)).toBe("Part#part-2999")
    expect(sourcesReadBy(() => core.referenceFor(last)).size).toBeLessThan(10)
  })

  test("a tag's id is what follows the #:  digits a place, else a name, a sub-type's thing too", () => {
    expect(core.thingCalled(Tableau, "T2")).toBe(t2)
    expect(core.thingCalled(Tableau, "1")).toBe(t1)
    expect(core.thingCalled(Pile, "clubs")).toBe(clubs)
    expect(core.thingFor(Tableau, "2")).toBe(t2)
    expect(core.thingFor(Tableau, "T9")).toBeUndefined()
  })

  test("a top-level thing with no name goes by the name the program keeps it under", () => {
    class Game extends Thing {}
    const game = new Game()
    core.things.setTopLevel({ game })
    try {
      expect(core.referenceFor(game)).toBe("Game#game")
      expect(core.thingForReference("Game#game")).toBe(game)
    } finally {
      core.things.setTopLevel({})
    }
  })

  test("a thing with no name goes by the id the program chose for it;  a name still wins;  a made-up id never counts", () => {
    // `"T7" is a new tableau` compiles so (Owen, 2026-11-12)
    const t7 = new Tableau({ id: "T7" })
    expect(core.thingForReference("Tableau#T7")).toBe(t7)
    expect(core.thingForReference("Pile#T7")).toBe(t7)
    expect(core.thingFor(Tableau, "T7")).toBe(t7)
    expect(core.referenceFor(t7)).toBe("Tableau#T7")
    // a name wins over an id:  this one's id is T1, but the tableau NAMED T1 is found
    const other = new Tableau({ id: "T1" })
    expect(core.thingNamed(Tableau, "T1")).toBe(t1)
    expect(core.referenceFor(other)).toMatch(/^Tableau#\d+$/)
    // a made-up id is no name
    const unnamed = new Tableau()
    expect(core.thingNamed(Tableau, unnamed.id)).toBeUndefined()
  })

  test("a member's id is its words joined by `-`:  its words as written find it too (language T147)", () => {
    // `"discard pile" is a new foundation` compiles to `new Foundation({ id: "discard-pile" })`
    const discards = new Foundation({ id: "discard-pile" })
    expect(core.thingNamed(Foundation, "discard-pile")).toBe(discards)
    expect(core.thingNamed(Foundation, "discard pile")).toBe(discards)
    expect(core.thingForReference("Pile#discard pile")).toBe(discards)
    expect(core.referenceFor(discards)).toBe("Foundation#discard-pile")
  })

  describe("elementIdFor():  the id of an element the program draws (J43)", () => {
    /** A card whose name follows its rank and suit, as Drawable Solitaire's does. */
    class Card extends View {
      static elementTag = core.defineElement(this, "View Deck")
      get rank(): string | undefined {
        return this.getProp("rank") as string | undefined
      }
      set rank(value) {
        this.setProp("rank", value)
      }
      get name() {
        return this.rank === undefined ? undefined : `${this.rank}-of-spades`
      }
    }
    /** A sign with a name of its own, which may have spaces. */
    class Sign extends View {
      static elementTag = core.defineElement(this, "View Deck")
      get name() {
        return this.getProp("name")
      }
      set name(value) {
        this.setProp("name", value)
      }
    }

    test("its thing's name;  a second thing of that name is -2, a third -3;  each keeps its id", () => {
      // kept, as a program keeps them:  the registry holds things weakly
      const cards = [new Card({ rank: "queen" }), new Card({ rank: "queen" }), new Card({ rank: "queen" })]
      expect(cards.map((card) => core.elementIdFor(card))).toEqual([
        "queen-of-spades",
        "queen-of-spades-2",
        "queen-of-spades-3"
      ])
      // asked again, in any order:  the same
      expect(core.elementIdFor(cards[1])).toBe("queen-of-spades-2")
    })

    test("it follows the thing's name;  no name, no id;  a space is a dash", () => {
      const card = new Card({ rank: "jack" })
      expect(core.elementIdFor(card)).toBe("jack-of-spades")
      card.rank = "king"
      expect(core.elementIdFor(card)).toBe("king-of-spades")
      const sign = new Sign()
      expect(core.elementIdFor(sign)).toBeUndefined()
      sign.name = "discard  pile"
      expect(core.elementIdFor(sign)).toBe("discard-pile")
      expect(core.elementIdFor(3)).toBeUndefined()
    })

    test("a thing with no name:  the id the program chose for it", () => {
      const sign = new Sign({ id: "welcome" })
      expect(core.elementIdFor(sign)).toBe("welcome")
      sign.name = "hello"
      expect(core.elementIdFor(sign)).toBe("hello")
      expect(core.elementIdFor(new Sign())).toBeUndefined()
    })

    test("only views count:  a pile named like a card leaves the card its plain id", () => {
      const pile = new Pile({ name: "ace-of-spades" })
      const card = new Card({ rank: "ace" })
      expect(core.elementIdFor(card)).toBe("ace-of-spades")
      expect(pile.name).toBe("ace-of-spades")
    })
  })
})

/** `the card is in a column`:  `core.isInA(card, Column)` (epic `language` P55, J148). */
describe("in any list of a type", () => {
  class Card extends Thing {}

  test("a family's class:  the one list holding the thing says, no search", () => {
    class Pile extends List {
      static exclusive = true
    }
    class Column extends Pile {}
    const card = new Card()
    const pile = new Pile().append(card)
    expect(core.isInA(card, Pile)).toBe(true)
    expect(core.isInA(card, Column)).toBe(false)
    new Column().append(card)
    expect(pile.includes(card)).toBe(false)
    expect(core.isInA(card, Column)).toBe(true)
    // a number is held, never owned:  the search
    new Column().append(7)
    expect(core.isInA(7, Column)).toBe(true)
  })

  test("not a family's:  every list of it the program made", () => {
    class Deck extends List {}
    const card = new Card()
    new Deck().append(card)
    expect(core.isInA(card, Deck)).toBe(true)
    expect(core.isInA(new Card(), Deck)).toBe(false)
  })
})
