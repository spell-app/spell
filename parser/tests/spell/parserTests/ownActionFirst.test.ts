import { beforeAll, describe, expect, test } from "vite-plus/test"

import { parseSpellProject, registerTestComponentPack } from "spell/parser/spell/test"

/**
 * Inside a view or a thing, its own action wins over a one of a kind's worded the same.
 * - A page's (or an app's) actions are callable from anywhere with the page left out (`DynamicMethodRule.theOnlyOne()`),
 *   so a view's `flip heading` read the page's `to flip (key as text)` too, and the page's won.
 * - Now the page's reading steps aside where the type the call is inside reads the same words itself.
 */
describe("a view's own action, worded as a page's, is the view's inside it", () => {
  beforeAll(registerTestComponentPack)

  const page = [
    "Shelves Screen is a page",
    '\tits "ticked" is a list of text',
    "",
    "\tto flip (key as text)",
    "\t\tadd key to the ticked",
    "",
    "\tto draw it",
    "\t\t<text>Shelves</text>"
  ]

  /** A view whose own `to flip (heading as text)` is `flip`:  `to try it` calls it, above its definition or below. */
  const chooser = (tryFirst: boolean) => {
    const trying = ["\tto try it", '\t\tflip "Status"', ""]
    const flipping = ["\tto flip (heading as text)", "\t\talert heading", ""]
    return [
      'a "column chooser" is a view',
      '\tits "columns" is a list of text',
      "",
      ...(tryFirst ? [...trying, ...flipping] : [...flipping, ...trying]),
      "\tto draw it",
      "\t\t<for heading in its columns>",
      "\t\t\t<checkbox label={heading} on-ui-changed={flip heading} />",
      "\t\t</for>"
    ]
  }

  /** `files`, one project:  their javascript joined, and every error. */
  const compiled = (files: Record<string, string[]>) => {
    const project = parseSpellProject(
      Object.entries(files).map(([path, lines]) => ({ path, contents: lines.join("\n") }))
    )
    return {
      javascript: project.files.map((file) => file.compiled).join("\n"),
      errors: project.files.flatMap((file) => file.errors)
    }
  }

  test("in its actions and its markup, above its definition or below, whichever file comes first", () => {
    for (const files of [
      { "/Shelves.spell": page, "/Chooser.spell": chooser(true) },
      { "/Shelves.spell": page, "/Chooser.spell": chooser(false) },
      { "/Chooser.spell": chooser(true), "/Shelves.spell": page },
      { "/Chooser.spell": chooser(false), "/Shelves.spell": page }
    ]) {
      const { javascript, errors } = compiled(files)
      expect(errors).toEqual([])
      expect(javascript).toContain('this.flipHeading("Status")')
      expect(javascript).toContain("this.flipHeading(heading)")
      expect(javascript).not.toContain("shelvesScreen.flipKey(")
    }
  })

  test("the same when both name their input the same, `flip (heading as text)`", () => {
    const samePage = page.map((line) =>
      line.replace("(key as text)", "(heading as text)").replace("add key", "add heading")
    )
    for (const files of [
      { "/Shelves.spell": samePage, "/Chooser.spell": chooser(true) },
      { "/Chooser.spell": chooser(false), "/Shelves.spell": samePage }
    ]) {
      const { javascript, errors } = compiled(files)
      expect(errors).toEqual([])
      expect(javascript).toContain('this.flipHeading("Status")')
      expect(javascript).toContain("this.flipHeading(heading)")
      expect(javascript).not.toContain("shelvesScreen.flipHeading(")
    }
  })

  test("the page's own actions still call its own, and the view still reaches what only the page says", () => {
    const onPage = [...page, "", "\tto try it", '\t\tflip "Status"']
    const { javascript, errors } = compiled({
      "/Shelves.spell": onPage,
      "/Chooser.spell": chooser(false)
    })
    expect(errors).toEqual([])
    expect(javascript).toContain('this.flipKey("Status")')
    expect(javascript).toContain('this.flipHeading("Status")')

    const reaching = compiled({
      "/Shelves.spell": page,
      "/Other.spell": ['a "box view" is a view', "\tto try it", '\t\tflip "Status"']
    })
    expect(reaching.errors).toEqual([])
    expect(reaching.javascript).toContain('shelvesScreen.flipKey("Status")')
  })
})
