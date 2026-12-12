import { describe, expect, test } from "vite-plus/test"

import { ReactWriter, type ReactExport } from "spell/parser/parser/writers/ReactWriter"
import { SAMPLE_REACT_PROFILE } from "spell/parser/parser/writers/SampleReactProfile"
import { parseSpellProject } from "spell/parser/spell/test"

/**
 * `ReactWriter`:  small Spell projects in, the React app's files out, as `SAMPLE_REACT_PROFILE` lays them out.
 * - Its value helpers, run against the core's own:  `ReactValues.test.ts`.
 * - Drawing and data are the next phase's:  here a component returns `null`, and its drawing is noted as not written.
 */

/** `contents`, one file, exported into the feature folder `cards`. */
function exported(contents: string): ReactExport {
  const { scope, files } = parseSpellProject([{ path: "/Cards.spell", contents }])
  return ReactWriter.exportProject({
    parts: files.map((file) => file.match?.AST),
    scope,
    profile: SAMPLE_REACT_PROFILE,
    feature: "cards"
  })
}

/** A card, with derived values, for the tests below. */
const CARD = `a "card" is a thing
	its "name" is text
	its "score" is a number
	its "tags" is a list of text
	its "short name" is its name before " "
	its "shouted" is its name as upper case
`

/** A page that holds cards, and searches them. */
const DECK_PAGE = `a "deck page" is a thing
	its "search" is text
	its "cards" is a list of cards
	its "found" is the cards where its name includes the search
	its "first" is the first card in its cards
	its "label" is its first's name or "-"
	its "count" is the number of cards in its cards

	to clear it
		set its search to ""
`

describe("ReactWriter", () => {
  test("a page is a default-exported function:  state, derived values (useMemo over a list), handlers, then its drawing", () => {
    const { files } = exported(CARD + "\n" + DECK_PAGE)
    expect(files.get("features/cards/pages/Deck.tsx")).toBe(`import { useMemo, useState } from "react"

import type { Card } from "../types"

export default function Deck() {
  const [search, setSearch] = useState("")
  const [cards, setCards] = useState<Card[]>([])

  const found = useMemo(() => cards.filter((card: Card) => card.name.toLocaleLowerCase().includes(search.toLocaleLowerCase())), [cards, search])
  const first = cards[0]
  const label = first?.name || "-"
  const count = cards.length

  function handleClear() {
    setSearch("")
  }

  return null
}
`)
  })

  test("a thing's type in types.ts;  its derived values plain functions of it in lib/, each helper they call beside them", () => {
    const { files } = exported(CARD)
    expect(files.get("features/cards/types.ts")).toBe(`export type Card = {
  name: string
  score: number
  tags: string[]
}
`)
    expect(files.get("features/cards/lib/card.ts")).toBe(`import type { Card } from "../types"

export function shortNameOf(card: Card) {
  return textBefore(card.name, " ")
}

export function shoutedOf(card: Card) {
  return card.name.toLocaleUpperCase()
}

function textBefore(text: string, mark: string): string {
  const at = mark ? text.toLocaleLowerCase().indexOf(mark.toLocaleLowerCase()) : -1
  return at < 0 ? text : text.slice(0, at)
}
`)
  })

  test("a page reads a thing's derived value through its lib/ function, imported", () => {
    const { files } = exported(`${CARD}
a "hand page" is a thing
	its "card" is a card
	its "title" is its card's shouted
`)
    const page = files.get("features/cards/pages/Hand.tsx")!
    expect(page).toContain(`import { shoutedOf } from "../lib/card"`)
    expect(page).toContain(`const [card, setCard] = useState<Card | undefined>()`)
    expect(page).toContain("const title = shoutedOf(card)")
  })

  test("what a place sends:  its id, the server's names for each field, a date as text;  a list it loads apart left out", () => {
    const { files } = exported(`shop is a web server at "https://shop.example.com"
	it writes names like "hair_color"

a "product" is a thing
	it is loaded from "/products"
	its "product name" is text
	its "stock" is a number, stored as "qty"
	its "added" is a date
	its "on sale" is yes or no
	its "label" is its product name or "-"
`)
    expect(files.get("features/cards/types.ts")).toBe(`export type Product = {
  id: number
  product_name: string
  qty: number
  added: string
  on_sale: boolean
}
`)
    expect(files.get("features/cards/lib/product.ts")).toContain(`return product.product_name || "-"`)
  })

  test("positions count from 1 in Spell:  item 3 is .at(2);  items 2 to 3 a slice", () => {
    const { files } = exported(`a "list page" is a thing
	its "words" is a list of text
	its "third" is item 3 of its words
	its "middle" is items 2 to 3 of its words
`)
    const page = files.get("features/cards/pages/List.tsx")!
    expect(page).toContain("const third = words.at(2)")
    expect(page).toContain("const middle = words.slice(1, 3)")
  })

  test("a page's list, added to:  its setter, handed a new array", () => {
    const { files } = exported(`a "note page" is a thing
	its "notes" is a list of text
	its "draft" is text

	to keep the draft
		add its draft to its notes
		set its draft to ""
`)
    expect(files.get("features/cards/pages/Note.tsx")).toContain(`function handleKeepTheDraft() {
    setNotes([...notes, draft])
    setDraft("")
  }`)
  })

  test("a Spell test of a thing becomes a Vitest test beside its lib/ file", () => {
    const { files, cantWrite } = exported(`${CARD}
	to test it
		set its name to "Ada Lovelace"
		expect its short name to be "Ada"
`)
    expect(cantWrite).toEqual([])
    expect(files.get("features/cards/lib/card.test.ts")).toBe(`import { expect, test } from "vitest"

import { shortNameOf } from "./card"

test("test it", () => {
  const it = { name: "", score: 0, tags: [] }

  it.name = "Ada Lovelace"
  expect(shortNameOf(it)).toEqual("Ada")
})
`)
  })

  test("a value helper it can't write yet, a drawing:  noted, and check() stops naming each", () => {
    const result = exported(`a "dice page" is a thing
	its "roll" is a random number between 1 and 6

	to draw it
		<text>{its roll}</text>
`)
    expect(result.cantWrite.map((it) => it.what)).toEqual(["'randomNumber'", "the drawing of 'DicePage'"])
    expect(result.cantWrite[0]!.helper).toBe("randomNumber")
    expect(() => result.check()).toThrow(
      /can't write these yet:\n- 'randomNumber', in "a random number between 1 and 6"/
    )
  })

  test("a value helper the profile names the app's own helper for:  called, and imported", () => {
    const { files, cantWrite } = exported(`a "post" is a thing
	its "sent" is a date
	its "sent at" is its sent as a date and time
`)
    expect(cantWrite).toEqual([])
    expect(files.get("features/cards/lib/post.ts")).toBe(`import { formatDate } from "@/lib/utils"
import type { Post } from "../types"

export function sentAtOf(post: Post) {
  return formatDate(post.sent)
}
`)
  })

  test("everything written:  check() hands back the files", () => {
    const result = exported(CARD)
    expect(result.check()).toBe(result.files)
  })
})
