import { describe, expect, test } from "vite-plus/test"

import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { parseSpellProject } from "spell/parser/spell/test"

const DECK = `a "card" is a thing
	its "name" is text

a "deck page" is a thing
	its "search" is text
	its "cards" is a list of cards
	its "count" is the number of cards in its cards
`

describe("the react target", () => {
  test("is shown but never run, and reads as one file", async () => {
    const target = await SP.loadTarget("react")
    expect(target.can.run).toBe(false)
    expect(target.readsAsOneFile).toBe(true)
  })

  test("one file:  imports once at the top, each file under its path", async () => {
    const { ReactOneFile } = await import("spell/parser/parser/writers/ReactOneFile")
    const { scope, files } = parseSpellProject([{ path: "/Cards.spell", contents: DECK }])
    const code = ReactOneFile.instance.oneFile({ parts: files.map((file) => file.match?.AST), scope, feature: "cards" })
    expect(code.match(/^import .*"react"$/gm)).toHaveLength(1)
    expect(code).toContain("// features/cards/pages/Deck.tsx")
    expect(code).toContain("export default function Deck")
    expect(code.indexOf("export type Card")).toBeLessThan(code.indexOf("export default function Deck"))
  })

  test("its source marks come out as a source map, and the code is the same as unmarked", async () => {
    const { ReactOneFile } = await import("spell/parser/parser/writers/ReactOneFile")
    const { scope, files } = parseSpellProject([{ path: "/Cards.spell", contents: DECK }])
    const input = { parts: files.map((file) => file.match?.AST), scope, feature: "cards" }
    const unmarked = ReactOneFile.instance.oneFile(input)
    const marks = new P.SourceMarks(SP.SpellProject.sourcePlaceOf, SP.SpellProject.partPlaceOf)
    const marked = P.SourceMarks.during(marks, () => ReactOneFile.instance.oneFile(input))
    const { code, map } = marks.extract(marked, { file: "Cards.react.tsx" })
    expect(code).toBe(unmarked)
    expect(map.version).toBe(3)
    expect(map.mappings.replace(/[;,]/g, "")).not.toBe("")
  })
  test("types and derived values are marked too:  their lines map back to their Spell lines", async () => {
    const { ReactOneFile } = await import("spell/parser/parser/writers/ReactOneFile")
    const spell = `a "card" is a thing
	its "name" is text
	its "label" is its name

a "deck page" is a thing
	its "cards" is a list of cards
`
    const { scope, files } = parseSpellProject([{ path: "/Cards.spell", contents: spell }])
    const input = { parts: files.map((file) => file.match?.AST), scope, feature: "cards" }
    const marks = new P.SourceMarks(SP.SpellProject.sourcePlaceOf, SP.SpellProject.partPlaceOf)
    const marked = P.SourceMarks.during(marks, () => ReactOneFile.instance.oneFile(input))
    const { code, map } = marks.extract(marked, { file: "Cards.react.tsx" })
    const lines = new P.SourceMapLines(map)
    const lineOf = (text: string) => code.split("\n").findIndex((line) => line.includes(text))
    const typeLine = lineOf("export type Card")
    const typeAt = lines.placeOfLine(typeLine)
    expect(typeAt).toBeDefined()
    expect(typeAt!.line).toBe(0)
    const libLine = lineOf("export function labelOf")
    expect(libLine).toBeGreaterThan(-1)
    expect(lines.placeOfLine(libLine)!.line).toBe(2)
    expect(lines.placeOfLine(lineOf("export default function Deck"))!.line).toBe(4)
  })

  test("what it can't write leads it, a comment a line, and the rest is still written", async () => {
    const { ReactOneFile } = await import("spell/parser/parser/writers/ReactOneFile")
    const spell = `a "dice page" is a thing
	its "roll" is a random number between 1 and 6
	its "label" is "Roll"

	to draw it
		<text>{its label}</text>
`
    const { scope, files } = parseSpellProject([{ path: "/Dice.spell", contents: spell }])
    const code = ReactOneFile.instance.oneFile({ parts: files.map((file) => file.match?.AST), scope, feature: "dice" })
    expect(code).toMatch(
      /^\/\/ Not written yet \(an export stops on these\):\n\/\/ - 'randomNumber', in "a random number between 1 and 6"/
    )
    expect(code).toContain("export default function Dice")
    expect(code).toContain('const label = "Roll"')
  })
})
