import { describe, test, expect } from "vite-plus/test"

import type { List } from "spell/parser/core"
import { runSpell } from "spell/parser/spell/test"

/**
 * Membership and guards END TO END:  spell compiled, then RUN on `core`'s source.
 * - What `a card belongs to one pile` does to a running program (epic page D7, D8, Q22 of precedence-and-types),
 *   and the guards `move` asks (Q23 - Q25).
 * - The runtime alone is `core`'s `src/classes/List.test.ts`;  the parse alone, `grammar.probes.test.ts` (`X1` ...).
 */
describe("membership, compiled and run", () => {
  const CARDS = [
    "a card is a thing",
    "cards have a name as text",
    "a deck is a list of cards",
    "a pile is a list of cards",
    "a card belongs to one pile",
    "a tableau is a pile"
  ]

  test("adding to a second pile moves the card;  the deck keeps it;  removing leaves no pile", () => {
    const run = runSpell([
      ...CARDS,
      "the deck is a new deck",
      "the stock is a new pile",
      "the tableau is a new tableau",
      "for each number from 1 to 3",
      '\tget a new card with name = ("C" + the number)',
      "\tadd it to the deck",
      "\tmove it to the stock",
      "set the card to the first card of the deck",
      "move the card to the tableau",
      "set first-pile to the pile of the card",
      "set the other to the last card of the deck",
      "remove the other from the stock",
      "set other-pile to the pile of the other"
    ])
    const { deck, stock, tableau, card, first_pile, other_pile } = run(
      "deck, stock, tableau, card, first_pile, other_pile"
    )
    expect(names(deck)).toEqual(["C1", "C2", "C3"])
    expect(names(stock)).toEqual(["C2"])
    expect(names(tableau)).toEqual(["C1"])
    expect(first_pile).toBe(tableau)
    expect((card as { pile: unknown }).pile).toBe(tableau)
    expect(other_pile).toBe(undefined)
  })

  test("scratch results own nothing:  `where`, a copy, a merge -- the piles keep their cards", () => {
    const run = runSpell([
      ...CARDS,
      "the stock is a new pile",
      "the tableau is a new tableau",
      "for each number from 1 to 4",
      '\tget a new card with name = ("C" + the number)',
      "\tadd it to the stock",
      "move the last card of the stock to the tableau",
      'set picked to the cards in the stock where its name is not "C1"',
      "set copied to a copy of list the stock as a pile",
      "set both to a new list",
      "add the stock to both",
      "add the tableau to both",
      "set merged to merge both into a new pile"
    ])
    const { stock, tableau, picked, copied, merged } = run("stock, tableau, picked, copied, merged")
    expect(names(picked)).toEqual(["C2", "C3"])
    expect(names(copied)).toEqual(["C1", "C2", "C3"])
    expect(names(merged)).toEqual(["C1", "C2", "C3", "C4"])
    expect(names(stock)).toEqual(["C1", "C2", "C3"])
    expect(names(tableau)).toEqual(["C4"])
    for (const card of (stock as List).getValues()) expect((card as { pile: unknown }).pile).toBe(stock)
  })

  test("guards:  `move` asks them and answers yes or no;  `add` and `remove` never do", () => {
    const run = runSpell([
      ...CARDS,
      'a tableau can take a card if: its name is "open"',
      "a tableau can never let go of a card",
      'the open is a new tableau with name = "open"',
      'the shut is a new tableau with name = "shut"',
      "the stock is a new pile",
      "for each number from 1 to 3",
      '\tget a new card with name = ("C" + the number)',
      "\tadd it to the stock",
      "set card-a to the first card of the stock",
      "set refused to move card-a to the shut",
      "set moved to move card-a to the open",
      "set stuck to move card-a to the stock",
      "set card-b to the second card of the stock",
      "add card-b to the shut",
      "set took to the open can take card-b",
      "set gave to the shut can give up card-b",
      "remove card-a from the open"
    ])
    const { stock, open, shut, card_a, refused, moved, stuck, took, gave } = run(
      "stock, open, shut, card_a, refused, moved, stuck, took, gave"
    )
    expect([refused, moved, stuck, took, gave]).toEqual([false, true, false, true, false])
    expect(names(stock)).toEqual(["C2"])
    expect(names(open)).toEqual([])
    expect(names(shut)).toEqual(["C3"])
    expect((card_a as { pile: unknown }).pile).toBe(undefined)
  })

  test("a card in no pile:  what reads its pile is nothing, never a throw (editor I394)", () => {
    const run = runSpell([
      ...CARDS,
      'a card "is on top" if it is the top card of its pile',
      'a card "is on bottom" if it is the first card of its pile',
      "the stock is a new pile",
      'set loose to a new card with name = "C1"',
      'set held to a new card with name = "C2"',
      "add held to the stock"
    ])
    const { loose, held } = run("loose, held") as Record<string, { isOnTop: boolean; isOnBottom: boolean }>
    expect(loose.isOnTop).toBe(false)
    expect(loose.isOnBottom).toBe(false)
    expect(held.isOnTop).toBe(true)
    expect(held.isOnBottom).toBe(true)
  })
})

/**
 * `lines`, one project file, parsed + compiled as a project is.
 * - Returns a function running the compiled code on `core`'s source,
 *   returning the top-level variables `names` lists, e.g. `"deck, card"`.
 * - Fails on any parse error:  these programs MUST parse.
 */

/** Each card's `name` in `list`. */
function names(list: unknown): string[] {
  return (list as List).getValues().map((card) => (card as { name: string }).name)
}
