import { describe, expect, test } from "vite-plus/test"

import { SP } from "spell/parser/spell"
import { parseSpellProject } from "spell/parser/spell/test"

/**
 * `if the matches are still arriving` in a project (epic `solid-2-final` P35, Q40):  what it compiles to in a drawing and in
 * an action, and a type's own `still arriving` property winning, with its warning (S130).
 * - The rule's own tests, in both languages:  the expressions module's.
 */

/** `contents`, parsed whole, as `path`:  what it compiled to, its errors and its warnings. */
function parsed(contents: string, path = "/Test.spell") {
  return parseSpellProject([{ path, contents }]).files[0]!
}

/** A search over a place, its matches drawn with a mark while they're still arriving. */
const SEARCH = `library is a web server at "https://example.org"
	check it every 30 seconds
	it searches titles with "q"
	books are searched at "/search.json"

a "book" is a thing
	it lives in library
	its "title" is text

shelf is an app
	its "search" is text
	its "matches" is every book where its title includes the search

	to note it
		if the matches are still arriving
			print "asking again"

	to draw it
		<stack>
			<if the matches are still arriving>
				<text>Asking again…</text>
			</if>
			<for its matches loading="Asking" />
		</stack>
`

describe("`is still arriving`, in a project", () => {
  test("in a drawing:  the read is the drawing's, never waited for, so nothing holds for a first load", () => {
    const { compiled, errors, warnings } = parsed(SEARCH)
    expect(errors).toEqual([])
    expect(warnings.join()).not.toContain("S130")
    expect(compiled).toContain("core.drawIf(() => core.isStillArriving(() => this.matches)")
    expect(compiled).not.toContain("core.isStillArriving(async")
  })

  test("in an action:  asked at once, never waited for", () => {
    const { compiled } = parsed(SEARCH)
    expect(compiled).toContain("if (core.isStillArriving(() => this.matches))")
  })

  test("a type with its own `still arriving` reads it, and warns that it hides the word", () => {
    const { compiled, errors, warnings } = parsed(`a "card" is a thing
	its "still arriving" is yes or no

	to check it
		if it is still arriving
			print "moving"
`)
    expect(errors).toEqual([])
    expect(compiled).toContain("if (this.stillArriving)")
    expect(compiled).not.toContain("isStillArriving")
    const found = warnings.filter((warning) => warning.includes(`its own "still arriving" property`))
    expect(found).toHaveLength(1)
    expect(found[0]).toContain("A card has")
  })

  test("Spanish:  `todavía están llegando`, and a type's own `llegando`", () => {
    const search = parsed(
      `una "biblioteca" es una cosa
	sus "coincidencias" es una lista de texto

	para mirarla
		si sus coincidencias todavía están llegando
			imprimir "otra vez"
		si sus coincidencias están llegando todavía
			imprimir "otra vez"
`,
      "/Test.es.spell"
    )
    expect(search.errors).toEqual([])
    expect(search.compiled.match(/core\.isStillArriving\(\(\) => this\.coincidencias\)/g)).toHaveLength(2)
    const card = parsed(
      `una "carta" es una cosa
	su "llegando" es sí o no

	para mirarla
		si eso todavía está llegando
			imprimir "moviéndose"
`,
      "/Test.es.spell"
    )
    expect(card.errors).toEqual([])
    expect(card.compiled).toContain("if (this.llegando)")
    expect(card.warnings.join()).toContain(`su propia propiedad "llegando"`)
  })

  test("its warning has a code", () => {
    expect(SP.WarningCodes.codeFor("field-hides-still-arriving")).toBe("S130")
  })
})
