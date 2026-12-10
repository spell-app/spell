import { beforeAll, describe, expect, test } from "vite-plus/test"

import { SP } from "spell/parser/spell"
import { parseSpellProject, registerTestComponentPack } from "spell/parser/spell/test"

/**
 * A stack's `spacing`, or a space's `width` or `height`, written as a length that equals a step of the theme's space
 * scale:  the warning `space-is-a-step`, `S134` (epic `spell-main` T4).
 * - A warning, never a refusal:  the drawing compiles as it is.
 */

/** The warnings in a view whose drawing is `drawing`. */
function warningsOf(drawing: string): SP.SpellWarning[] {
  const contents = `a "shelf" is a view:
	to draw it:
		${drawing}
`
  const { files } = parseSpellProject([{ path: "/Shelf.spell", contents }])
  expect(files[0]!.errors).toEqual([])
  return SP.SpellWarnings.in(files[0]!.match!)
}

/** The codes of `warnings`. */
const codesOf = (warnings: SP.SpellWarning[]) => warnings.map(({ code }) => code)

describe("a space written as a length that equals a step", () => {
  beforeAll(registerTestComponentPack)

  test("16px is md:  warns, with its code and the step to write", () => {
    const warnings = warningsOf(`<stack spacing="16px"><text>a</text></stack>`)
    expect(codesOf(warnings)).toEqual(["S134"])
    expect(warnings[0]!.message).toBe(
      'spacing="16px" is the step md:  write spacing="md", which grows with the text as a length doesn\'t'
    )
  })

  test.each([
    ["2", "3xs"],
    ["4px", "2xs"],
    ["0.5em", "xs"],
    ["24px", "lg"],
    ["0", "none"]
  ])("%s is %s", (value, step) => {
    const warnings = warningsOf(`<stack spacing="${value}"><text>a</text></stack>`)
    expect(warnings[0]?.message).toContain(`is the step ${step}:`)
  })

  test("a space's width too", () => {
    expect(codesOf(warningsOf(`<stack><space width="8px"/></stack>`))).toEqual(["S134"])
  })

  test.each(["md", "20px", "15", "1.25em", "50%"])("%s:  a step, or no step's size:  no warning", (value) => {
    expect(codesOf(warningsOf(`<stack spacing="${value}"><text>a</text></stack>`))).toEqual([])
  })

  test("in Spanish:  its Spanish name, and its message", () => {
    const contents = `una "repisa" es una vista:\n\tpara dibujarla:\n\t\t<pila separacion="16px"><texto>a</texto></pila>\n`
    const { files } = parseSpellProject([{ path: "/Repisa.es.spell", contents }])
    const warnings = SP.SpellWarnings.in(files[0]!.match!)
    expect(warnings.map(({ message }) => message)).toEqual([
      'separacion="16px" es el paso md:  escribe separacion="md", que crece con el texto y una longitud no'
    ])
  })

  test("a value worked out is left unchecked", () => {
    expect(codesOf(warningsOf(`<stack spacing={"16px"}><text>a</text></stack>`))).toEqual([])
  })

  test("the step is found in em and pixels alike", () => {
    expect(["16px", "16", "1em", "1.0em", "17px"].map((value) => SP.SpellJSX.spaceStepOf(value))).toEqual([
      "md",
      "md",
      "md",
      "md",
      undefined
    ])
  })
})
