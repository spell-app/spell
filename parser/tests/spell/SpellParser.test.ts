import { describe, expect, test } from "vite-plus/test"

import { SP } from "spell/parser/spell"
import { parseSpellProject } from "spell/parser/spell/test"

describe("SpellParser's tokenizer", () => {
  // an if-chain inside markup (epic `elemental-spell`, Owen 2026-10-25):  every language's own words for its tags
  test("reads an if-chain's tags in markup in every language's words:  its `page.controls`, but `for each`", () => {
    const words: Record<string, string> = {}
    for (const lang of ["en", "es"]) {
      for (const [word, kind] of Object.entries(SP.Language.for(lang).words.page?.controls ?? {})) {
        if (kind !== "for each" && !kind.startsWith("for ")) words[word] = kind
      }
    }
    expect(SP.CHAIN_TAGS).toEqual(words)
  })
})

/**
 * A page's drawings, known before their lines parse (`stubDeclaredMethods()`), whatever the page is called.
 * - `send a system notification` starts with `send`:  a page called `System ...` (or `Notification ...`) is still one of
 *   a kind, so its drawings are known above their lines.
 * - It wasn't:  every word of a statement's first run of words was taken for one it could start with, so `System Detail
 *   Screen is a page` declared no one-of-a-kind ahead, and `draw the readiness of it`, above `to draw its readiness`,
 *   drew its `readiness` property instead.
 */
describe("a page's drawings, known ahead", () => {
  /** `name`, a page with a `readiness` property and a drawing of that name, drawn above it. */
  const page = (name: string) =>
    [
      'a "ready" is a thing:',
      '\tits "count" is a number',
      "\tto draw it: <text>the ready thing</text>",
      `${name} is a page`,
      '\tits "readiness" is a ready',
      '\tits "tab" is text',
      "\tto draw it",
      "\t\t<stack>",
      "\t\t\t{draw the readiness of it}",
      "\t\t\t{draw its tab}",
      "\t\t</stack>",
      "\tto draw its readiness",
      "\t\t<text>Readiness</text>",
      "\tto draw its tab",
      "\t\t<text>Tab</text>"
    ].join("\n")

  test.each(["Readiness Screen", "System Detail Screen", "Notification Screen"])(
    "%s:  its own drawings, not its properties",
    (name) => {
      const [file] = parseSpellProject([{ path: "/Screen.spell", contents: page(name) }]).files
      expect(file!.errors).toEqual([])
      expect(file!.compiled).toContain("this.drawReadiness()")
      expect(file!.compiled).toContain("this.drawTab()")
      expect(file!.compiled).not.toContain("core.drawThing(this.readiness)")
    }
  )

  test("only a statement's first word guards a name:  `send`, never `system` or `notification`", () => {
    const words = SP.SpellParser.statementWordsFor(SP.SpellParser.rootScope)
    expect(words.has("send")).toBe(true)
    expect(words.has("if")).toBe(true)
    expect(words.has("system")).toBe(false)
    expect(words.has("notification")).toBe(false)
  })
})
