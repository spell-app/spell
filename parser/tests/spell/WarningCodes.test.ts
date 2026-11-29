import { readFileSync } from "node:fs"

import { describe, expect, test } from "vite-plus/test"

import { SP } from "spell/parser/spell"
import { PARSER_MESSAGES } from "spell/parser/spell/languages/en/parserMessages"
import { parseSpellProject } from "spell/parser/spell/test"

/**
 * Each warning's code, and the page with its fix (epic `solid-2-final` P34, TLDR 82):  `SP.WarningCodes`.
 */

/** The kit's warnings guides, by language:  a section per code. */
const GUIDES = {
  en: new URL("../../../guides/warnings/warnings.html", import.meta.url),
  es: new URL("../../../guides/warnings/warnings.es.html", import.meta.url)
}

/** `key`'s message in `language`, each `{name}` filled with words of its own. */
function worded(language: SP.Language, key: SP.ParserMessageKey): string {
  const template = language.parserMessages[key] ?? PARSER_MESSAGES[key]
  const params = Object.fromEntries([...template.matchAll(/\{(\w+)\}/g)].map(([, name]) => [name, `some ${name}`]))
  return language.parserMessage(key, params)
}

describe("warning codes", () => {
  test("one code each, S001 on, in order:  never renumbered", () => {
    const codes = SP.WarningCodes.all.map(({ code }) => code)
    expect(codes).toEqual(codes.map((_, index) => `S${String(index + 1).padStart(3, "0")}`))
    for (const { key } of SP.WarningCodes.all) expect(PARSER_MESSAGES[key]).toBeTypeOf("string")
  })

  test("each warning, as worded in English or Spanish, is found by its words", async () => {
    await SP.Language.loadFor(["/Carta.es.spell"])
    for (const language of [SP.Language.for("en")!, SP.Language.for("es")!]) {
      for (const { code, key } of SP.WarningCodes.all) {
        expect([key, SP.WarningCodes.codeOf(worded(language, key), language)]).toEqual([key, code])
      }
    }
  })

  test("a message that's no warning has none", () => {
    expect(SP.WarningCodes.codeOf('Don\'t understand "x y"', SP.Language.for("en")!)).toBeUndefined()
  })

  test("a warning noted while parsing carries its code", () => {
    const { files } = parseSpellProject([
      { path: "/Calc.spell", contents: "a calculator is a thing:\n\t- it has an input\n" }
    ])
    expect(SP.SpellWarnings.in(files[0]!.match!).map(({ code }) => code)).toEqual(["S006"])
  })

  test("its page:  its section of the guide in the file's language", () => {
    expect(SP.WarningCodes.pageFor("S006")).toBe("http://localhost:4747/guides/warnings/warnings.html#s006")
    expect(SP.WarningCodes.pageFor("S006", "es")).toBe("http://localhost:4747/guides/warnings/warnings.es.html#s006")
  })

  test("each guide has a section for every code, and no other", () => {
    const codes = SP.WarningCodes.all.map(({ code }) => code.toLowerCase())
    for (const guide of Object.values(GUIDES)) {
      const ids = [...readFileSync(guide, "utf8").matchAll(/<ui-section\s+id="(s\d{3})"/g)].map(([, id]) => id)
      expect(ids).toEqual(codes)
    }
  })
})
