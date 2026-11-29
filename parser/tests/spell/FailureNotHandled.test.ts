import { beforeAll, describe, expect, test } from "vite-plus/test"

import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { parseSpellProject, registerTestComponentPack } from "spell/parser/spell/test"

/**
 * A drawing that shows a read of a place, with nothing for when it fails (epic `solid-2-final` P34, TLDR 83):
 * the warning `failure-not-handled`, `S129`, noted as the project compiles (`P.WriterProject.noteUnhandledFailure()`).
 * - A warning, never a refusal:  the drawing compiles as it is.
 * - A `<failed>` in an element round it, or a list's `if that fails:`, settles it.
 */

const REVIEWS = `reviews kept is a database on this device

a "review" is a thing:
	- it lives in reviews kept
	- its "stars" is a number
`

/** The warnings in a view whose drawing is `drawing`, once its project has compiled whole, on Solid. */
function warningsOf(drawing: string, more = ""): SP.SpellWarning[] {
  const contents = `a "shelf" is a view:
	its "rating" is a number
	to draw it:
		${drawing}
${more}`
  const { files, scope } = parseSpellProject([
    { path: "/Reviews.spell", contents: REVIEWS },
    { path: "/Shelf.spell", contents }
  ])
  expect(files[1]!.errors).toEqual([])
  const asts = files.map(({ match }) => match?.AST as P.ASTStatementGroup)
  SP.SpellProject.combineCompiled(asts, SP.TARGETS["js/solid"]!.writer, "", scope)
  return SP.SpellWarnings.in(files[1]!.match!)
}

/** The codes of `warnings`. */
const codesOf = (warnings: SP.SpellWarning[]) => warnings.map(({ code }) => code)

describe("a drawing's read of a place with nothing for when it fails", () => {
  beforeAll(registerTestComponentPack)

  test("a value read right in the drawing warns, with its code", () => {
    const warnings = warningsOf("<text>{every review}</text>")
    expect(codesOf(warnings)).toEqual(["S129"])
    expect(warnings[0]!.message).toContain('only a small "⚠" shows here')
  })

  test("so does a value of the program's own that reads a place, however far off", () => {
    const more = `	its "top" is:\n		return the first review\n	its "pick" is:\n		return its top`
    expect(codesOf(warningsOf("<text>{its pick}</text>", more))).toEqual(["S129"])
  })

  test("a value that only pauses never fails:  no warning", () => {
    const more = `	its "slow" is:\n		pause for 1 sec\n		return 1`
    expect(codesOf(warningsOf("<text>{its slow}</text>", more))).toEqual([])
  })

  test("a <failed> in the element round it settles it", () => {
    expect(codesOf(warningsOf("<segment>{every review}<failed>Couldn't load them.</failed></segment>"))).toEqual([])
  })

  test("a named part's outermost element keeps its <failed> as it takes the part's name", () => {
    const more = `	to draw its list:\n		<segment>{every review}<failed>Couldn't load them.</failed></segment>`
    expect(codesOf(warningsOf("<text>Reviews</text>", more))).toEqual([])
  })

  test("a list over a place shows Spell's message and Try again by itself:  no warning", () => {
    expect(codesOf(warningsOf("for review in every review\n\t\t\t<text>{review's stars}</text>"))).toEqual([])
  })

  test("once a drawing, at its first such read", () => {
    expect(codesOf(warningsOf("<text>{every review}</text><text>{the first review}</text>"))).toEqual(["S129"])
  })
})
