/**
 * `its` in a loop is the item's (epic `data-explorer` P10, Q3):  one its item has no such property of, but the action's
 * thing has, is an error saying so, and that `the X` reads the thing's.
 */
import { describe, expect, test } from "vite-plus/test"

import { parseSpellProject } from "spell/parser/spell/test"

/** A project of these lines:  its one file's errors and compiled code. */
function compiled(lines: readonly string[], path = "/A.spell") {
  return parseSpellProject([{ path, contents: `${lines.join("\n")}\n` }]).files[0]!
}

describe("`its` in a loop, its item lacking it (epic `data-explorer` P10, Q3)", () => {
  const PROGRAM = (...lines: string[]) => [
    `a "card" is a thing`,
    `\tits "rank" is a number`,
    `a "deck" is a thing`,
    `\tits "cards" is a list of cards`,
    `\tits "shown" is a number`,
    `\tto count`,
    ...lines.map((line) => `\t\t${line}`)
  ]

  test("`its shown` in a loop over cards, a deck's:  an error pointing at `the shown`", () => {
    const { errors } = compiled(PROGRAM(`for each card in its cards`, `\tprint its shown`))
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain(`"its" here is the card's, and a card has no "shown":  the deck's is "the shown"`)
  })

  test("`the shown`, and the item's own `its rank`, read as ever", () => {
    const { errors, compiled: code } = compiled(
      PROGRAM(`for each card in its cards`, `\tprint the shown`, `\tprint its rank`)
    )
    expect(errors).toEqual([])
    expect(code).toContain(`core.console.log(this.shown)`)
    expect(code).toContain(`core.console.log(card.rank)`)
  })

  test("not in a `where` or a sort key, where `its` is each item's own, whatever it holds", () => {
    const { errors } = compiled(PROGRAM(`print the cards in its cards where its rank is 1`))
    expect(errors).toEqual([])
  })

  test("in Spanish:  `su` in a loop", () => {
    const { errors } = compiled(
      [
        `una "carta" es una cosa`,
        `\tsu "rango" es un número`,
        `un "mazo" es una cosa`,
        `\tsus "cartas" son una lista de cartas`,
        `\tsu "mostrado" es un número`,
        `\tpara contar`,
        `\t\tpara cada carta en sus cartas`,
        `\t\t\timprimir su mostrado`
      ],
      "/A.es.spell"
    )
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain(`"su" aquí se refiere a carta, que no tiene "mostrado":  el mazo sí lo tiene`)
  })
})
