import { describe, test, expect, beforeAll } from "vite-plus/test"
import { mkdtempSync, readFileSync } from "fs"
import { tmpdir } from "os"
import { resolve } from "path"
import { pathToFileURL } from "url"
import { CompletionItemKind, DiagnosticSeverity, type CompletionList, type TextEdit } from "vscode-languageserver"

import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { LSP } from "spell/app/lsp"
import { SpellDiskWorkspace } from "spell/app/lsp/SpellDiskWorkspace"
import { copyFixtureProject } from "spell/app/spaces/test"

/** spell-app's checkout. */
const ROOT = resolve(import.meta.dirname, "../..")

/** The VS Code extension's grammar and its editing settings. */
const GRAMMAR = resolve(ROOT, "vscode/syntaxes/spell.tmLanguage.json")
const LANGUAGE_CONFIGURATION = resolve(ROOT, "vscode/language-configuration.json")

/** Every accent fix `language` makes, `numero` => `número`, whatever rule it's on. */
function fixesOf(language: SP.Language): Map<string, string> {
  const fixes = new Map<string, string>()
  const byRule = (LSP.SpellKeywords.of(language) as unknown as { fixesByRule: Map<unknown, Map<string, string>> })
    .fixesByRule
  for (const pairs of byRule.values()) for (const [word, accented] of pairs) fixes.set(word, accented)
  return fixes
}

describe("SpellKeywords", () => {
  describe("accent fixes", () => {
    test("Spanish:  a keyword with a written accent, typed without it", () => {
      const fixes = fixesOf(SP.Language.for("es"))
      expect(fixes.get("numero")).toBe("número")
      expect(fixes.get("posicion")).toBe("posición")
      expect(fixes.get("esta")).toBe("está")
      expect(fixes.get("mas")).toBe("más")
      expect(fixes.get("despues")).toBe("después")
    })

    test("a word a rule ALSO writes on its own is fixed only in the rules that pair it:  `si` is `if`, `sí o no` yes", () => {
      const keywords = LSP.SpellKeywords.of(SP.Language.for("es")) as unknown as {
        fixesByRule: Map<P.Rule, Map<string, string>>
      }
      const rules = [...keywords.fixesByRule.keys()]
      // `como sí o no` pairs them;  `si {condition}` writes `si` alone, so it's never one of these rules
      expect(rules.filter((rule) => keywords.fixesByRule.get(rule)!.has("si")).length).toBeLessThan(rules.length)
      // `esta mañana` writes `esta` alone, `(está|esta) vacía` pairs them
      expect(fixesOf(SP.Language.for("es")).get("esta")).toBe("está")
    })

    test("a word only a repeat's separator says is one of the keywords too", () => {
      const separator = new P.Keyword(["después", "despues"])
      const parser = { rules: { steps: new P.Repeat({ rule: new P.Keyword("paso"), delimiter: separator }) } }
      const keywords = new LSP.SpellKeywords({ parser } as unknown as SP.Language)
      expect(keywords.accentFixFor(separator, "despues")).toBe("después")
    })

    test("English has none", () => {
      expect(LSP.SpellKeywords.of(SP.english).hasAccentFixes).toBe(false)
    })
  })

  describe("the VS Code grammar", () => {
    test("its keywords are the packs' -- else run `yarn tsx --import spell/toolchain/tsx scripts/vscode-grammar.ts`", () => {
      const grammar = JSON.parse(readFileSync(GRAMMAR, "utf8"))
      expect(grammar.repository.keyword).toEqual(LSP.SpellKeywords.grammarKeywords([...SP.Language.all.values()]))
    })

    test("statements start with each language's words;  the little words are anywhere", () => {
      const [control, , , operator] = LSP.SpellKeywords.grammarKeywords([
        SP.english,
        SP.Language.for("es")
      ]).patterns.map(({ match }) => new RegExp(match, "u"))
      expect(control!.exec("\tsi la carta es roja")?.[1]).toBe("si")
      expect(control!.exec("de lo contrario")?.[1]).toBe("de lo contrario")
      expect(control!.exec("\tif x is 1")?.[1]).toBe("if")
      expect(operator!.exec("x is not 1")?.[1]).toBe("is not")
      expect(operator!.exec("su palo es o bien")?.[1]).toBe("es")
      // a word inside a dashed name isn't one
      expect(operator!.test("está-preparado")).toBe(false)
    })

    test("what a line says about itself after its words, P48's (epic `language` T105), English and Spanish", () => {
      const [, runs, words] = LSP.SpellKeywords.grammarKeywords([SP.english, SP.Language.for("es")]).patterns.map(
        ({ match }) => new RegExp(match, "gu")
      )
      const found = (pattern: RegExp, line: string) => [...line.matchAll(pattern)].map(([, phrase]) => phrase)
      expect(found(runs!, 'to "flip it" with title "Flip", icon "card", shortcut "meta+F", undoable')).toEqual([
        "with title"
      ])
      expect(found(words!, 'to "flip it" with title "Flip", icon "card", shortcut "meta+F", undoable')).toEqual([
        "icon",
        "shortcut",
        "undoable"
      ])
      expect(found(runs!, 'its "flips" is a number, starting at 0')).toEqual(["starting at"])
      expect(found(runs!, "its direction is one of up or down, with default down")).toEqual(["with default"])
      expect(found(words!, 'a "playing card" is a thing, aka "card"')).toEqual(["aka"])
      expect(found(runs!, 'para "voltearla" con título "Voltear", icono "carta"')).toEqual(["con título"])
      expect(found(words!, 'para "voltearla" con título "Voltear", icono "carta", atajo "meta+V", deshacible')).toEqual(
        ["icono", "atajo", "deshacible"]
      )
      expect(found(words!, 'una "carta de juego" es una cosa, alias "carta"')).toEqual(["alias"])
      expect(found(runs!, "su puntuación es un número, empezando en 0, por defecto 0")).toEqual([
        "empezando en",
        "por defecto"
      ])
      // one word only after a comma:  a name may say it
      expect(found(words!, "set its icon to the title")).toEqual([])
    })
  })

  describe("going back out a level", () => {
    test("every pack's `else` goes back out", () => {
      for (const language of SP.Language.all.values()) {
        const keywords = LSP.SpellKeywords.of(language)
        for (const phrase of [...keywords.leadingPhrasesOf("else"), ...keywords.leadingPhrasesOf("else_if")]) {
          expect(LSP.SpellKeywords.DECREASE_INDENT.test(`\t${phrase}:`), `${language.lang}:  ${phrase}`).toBe(true)
        }
      }
    })

    test("Spanish's `si no` only as `else`:  `si no hay cartas:` is an `if`", () => {
      const { DECREASE_INDENT } = LSP.SpellKeywords
      expect(DECREASE_INDENT.test("\tsi no si x")).toBe(true)
      expect(DECREASE_INDENT.test("\tsi no hay cartas:")).toBe(false)
      expect(DECREASE_INDENT.test("\telsewhere")).toBe(false)
    })

    test("a line ending in `and` / `or` goes on, in every pack's words;  VS Code's rule the same (P55, Q53)", () => {
      const { CONTINUES_LINE } = LSP.SpellKeywords
      for (const line of ["\tif it is empty and", "\tits value is 1 or ", "\tsi está vacía y", "\tsu valor es 1 o"]) {
        expect(CONTINUES_LINE.test(line), line).toBe(true)
      }
      expect(CONTINUES_LINE.test("\tset the band")).toBe(false)
      expect(CONTINUES_LINE.test("\tprint the score")).toBe(false)
      const rules = JSON.parse(readFileSync(LANGUAGE_CONFIGURATION, "utf8")).onEnterRules as { beforeText: unknown }[]
      expect(rules.map((rule) => rule.beforeText)).toContainEqual({
        pattern: CONTINUES_LINE.source,
        flags: CONTINUES_LINE.flags
      })
    })

    test("VS Code's back-out rule is the shared one", () => {
      const { pattern, flags } = JSON.parse(readFileSync(LANGUAGE_CONFIGURATION, "utf8")).indentationRules
        .decreaseIndentPattern
      expect({ pattern, flags }).toEqual({
        pattern: LSP.SpellKeywords.DECREASE_INDENT.source,
        flags: LSP.SpellKeywords.DECREASE_INDENT.flags
      })
    })
  })

  describe("Enter after a head goes in a level (epic `language` I160)", () => {
    const { OPENS_BODY } = LSP.SpellKeywords

    /** The rules whose lines are heads, a body under them:  handlers, actions, control lines. */
    const HEAD_RULES = [
      "if",
      "else",
      "else_if",
      "list_iteration",
      "list_range_iteration",
      "list_iteration_named_for_list",
      "repeat_n_times",
      "while_waiting",
      "if_that_fails",
      "if_there_are_none",
      "create_hook",
      "after_hook",
      "draw_it",
      "drag_handler",
      "meanwhile"
    ]

    test("after a handler's, an action's or a control line's head, in every pack's words", () => {
      for (const language of SP.Language.all.values()) {
        const keywords = LSP.SpellKeywords.of(language)
        for (const phrase of HEAD_RULES.flatMap((rule) => keywords.leadingPhrasesOf(rule))) {
          expect(OPENS_BODY.test(`\t${phrase} x`), `${language.lang}:  ${phrase}`).toBe(true)
        }
      }
      for (const head of [
        "\twhen creating solitaire",
        "\tto draw solitaire",
        '\tto "reset the stock"',
        "\t\tfor each card in the deck",
        "\t\tif the stock is empty",
        "\t\totherwise",
        "\ton click",
        '\tto "auto play" with shortcut "A", icon "play"',
        "\tal crear el solitario",
        "\t\tpara cada carta en el mazo",
        "\t\tde lo contrario"
      ]) {
        expect(OPENS_BODY.test(head), head).toBe(true)
      }
    })

    test("after a type's line at the top:  a type, an app", () => {
      for (const head of [`a "card" is a view`, "a card\t\t-- play it on click", `un "mazo" es una pila`]) {
        expect(OPENS_BODY.test(head), head).toBe(true)
      }
      expect(OPENS_BODY.test("solitaire is an app")).toBe(true)
      expect(OPENS_BODY.test("solitario es una aplicación")).toBe(true)
    })

    test("not after a step, a member, a group's line, or a type's word inside a body", () => {
      for (const line of [
        "\t\tadd each card in the deck to the stock",
        '\tits "rank" is a number',
        '\tgroup "Dealing"',
        "\t\ta card is face up",
        "\t\ttoggle the stock",
        "\t\tsiempre",
        "add (a card) to the stock",
        "\t\tset the score to 0"
      ]) {
        expect(OPENS_BODY.test(line), line).toBe(false)
      }
    })

    test("only at the line's end:  Enter in a head's middle leaves its end at the head's level", () => {
      expect(LSP.SpellTyping.enterRuleFor("\tto draw solitaire", "")?.indent).toBe("indent")
      expect(LSP.SpellTyping.enterRuleFor("\tto draw solitaire", "  ")?.indent).toBe("indent")
      expect(LSP.SpellTyping.enterRuleFor("\tto draw", " solitaire")).toBeUndefined()
    })
  })

  describe("Enter before a comment after code (epic `editor` I155)", () => {
    const { CODE_BEFORE, COMMENT_AFTER } = LSP.SpellKeywords

    test("puts the comment on its own line, a level in;  VS Code's rule the same", () => {
      expect(CODE_BEFORE.test(`a "discard pile" is a pile with layout "stacked"\t\t`)).toBe(true)
      expect(COMMENT_AFTER.test(`-- Where the stock's cards go`)).toBe(true)
      expect(COMMENT_AFTER.test(` // a note`)).toBe(true)
      const rules = JSON.parse(readFileSync(LANGUAGE_CONFIGURATION, "utf8")).onEnterRules as unknown[]
      expect(rules).toContainEqual({
        beforeText: CODE_BEFORE.source,
        afterText: COMMENT_AFTER.source,
        action: { indent: "indent" }
      })
    })

    test("not inside a comment, nor before code", () => {
      expect(CODE_BEFORE.test(`\t-- a note -- `)).toBe(false)
      expect(CODE_BEFORE.test(`// a note`)).toBe(false)
      expect(CODE_BEFORE.test(`\t`)).toBe(false)
      expect(COMMENT_AFTER.test(`it can never take a card`)).toBe(false)
    })
  })

  describe("Enter after an opening tag (epic `editor` I65)", () => {
    const { OPENS_TAG, CLOSES_TAG } = LSP.SpellKeywords

    test("goes in a level after a tag left open at the end of the line", () => {
      for (const line of [`\t<content>`, `<toolbar class="x">`, `<pile "stock">`, `<a><b>`, `<menú-contextual>`]) {
        expect(OPENS_TAG.test(line), line).toBe(true)
      }
    })

    test("not after a tag that closes itself, a tag HTML never closes, a closing tag, or a comparison", () => {
      for (const line of [`<action "x"/>`, `<br>`, `<text>Hi</text>`, `</x>`, `if x > y`, `<content> hi`]) {
        expect(OPENS_TAG.test(line), line).toBe(false)
      }
      expect(OPENS_TAG.test(`<brand>`)).toBe(true)
    })

    test("a closing tag after the caret goes on its own line", () => {
      expect(CLOSES_TAG.test(`</content>`)).toBe(true)
      expect(CLOSES_TAG.test(`</>`)).toBe(true)
      expect(CLOSES_TAG.test(`<x>`)).toBe(false)
    })

    test("VS Code's Enter rules are the shared table, every rule in its order (epic `codemirror` P1)", () => {
      const rules = JSON.parse(readFileSync(LANGUAGE_CONFIGURATION, "utf8")).onEnterRules as unknown[]
      // VS Code writes a regex with no flags as its bare pattern
      const asJson = (it: RegExp) => (it.flags ? { pattern: it.source, flags: it.flags } : it.source)
      expect(rules).toEqual(
        LSP.SpellTyping.ENTER_RULES.map(({ beforeText, afterText, indent }) => ({
          beforeText: asJson(beforeText),
          ...(afterText ? { afterText: asJson(afterText) } : {}),
          action: { indent }
        }))
      )
    })
  })
})

/**
 * The language service over a project written in Spanish:  a temp copy of the Solitario example
 * (its files `Carta.es.spell` ...), so edits never touch the repo.
 */
describe("SpellLanguageService, in Spanish", () => {
  const dir = mkdtempSync(resolve(tmpdir(), "spell-lsp-es-"))
  copyFixtureProject("@spell/examples/Solitario", resolve(dir, "Solitario"))
  const mazoPath = resolve(dir, "Solitario/Mazo.es.spell")
  const mazoUri = pathToFileURL(mazoPath).href
  const mazoText = readFileSync(mazoPath, "utf8")
  const workspace = new SpellDiskWorkspace()
  const service = new LSP.SpellLanguageService(workspace)
  let mazo: SP.SpellFile

  beforeAll(async () => {
    await workspace.update(mazoUri, mazoText)
    mazo = workspace.fileFor(mazoUri)!
  })

  test("the project reads as Spanish, cleanly", () => {
    expect(mazo.project.languages).toEqual([SP.Language.for("es")])
    for (const file of mazo.project.spellFiles) expect(errorsIn(file), file.path).toEqual([])
  })

  test("completion at a statement's start offers Spanish's words, not English's", () => {
    const line = mazoText.split("\n").findIndex((it) => it.startsWith('\tsu "nombre corto" es')) + 1
    const words = service
      .completion(mazo, { line, character: 2 })
      .items.filter((item) => item.kind === CompletionItemKind.Keyword)
      .map((item) => item.label)
    expect(words).toEqual(expect.arrayContaining(["si", "para", "devolver", "poner"]))
    expect(words).not.toContain("if")
    expect(words).not.toContain("return")
  })

  test("hover over a type names it, in the file's language (P13, P19)", () => {
    const line = mazoText.split("\n").findIndex((it) => it.startsWith('un "mazo" es una lista de cartas'))
    const hover = service.hover(mazo, { line, character: 5 })
    expect(JSON.stringify(hover?.contents)).toMatch(/plantilla \*\*Mazo\*\*/)
  })

  describe("accent fixes", () => {
    test("a keyword typed without its accent gets it back:  `el numero de` => `el número de`", async () => {
      const text = mazoText.replace(
        "el número de cartas en el mazo debería ser 52",
        "el numero de cartas en el mazo debería ser 52"
      )
      await withMazoText(text, () => {
        expect(fixedWords(service.accentEdits(mazo))).toEqual(["número"])
      })
    })

    test("as you type:  a new line fixes the line just ended", async () => {
      const typed = "\teco el numero de cartas en el mazo\n\t"
      await withMazoText(`${mazoText.trimEnd()}\n\npara contar un mazo\n${typed}`, () => {
        const lastLine = mazo.parseText.split("\n").length - 1
        const edits = service.onTypeFormatting(mazo, { line: lastLine, character: 1 }, "\n")
        expect(fixedWords(edits)).toEqual(["número"])
        expect(edits[0]!.range.start.line).toBe(lastLine - 1)
      })
    })

    test("as you type:  a space fixes the line so far, once it parses (I7)", async () => {
      const typed = "\teco el numero de cartas en el mazo "
      await withMazoText(`${mazoText.trimEnd()}\n\npara contar un mazo\n${typed}\n`, () => {
        const line = mazo.parseText.split("\n").indexOf(typed)
        const edits = service.onTypeFormatting(mazo, { line, character: typed.length }, " ")
        expect(fixedWords(edits)).toEqual(["número"])
      })
    })

    test("a line that doesn't parse yet is left alone:  `numero esta` is no statement (I7)", async () => {
      const typed = "\tnumero esta"
      await withMazoText(`${mazoText.trimEnd()}\n\npara contar un mazo\n${typed}\n\t`, () => {
        const line = mazo.parseText.split("\n").indexOf(typed)
        expect(service.onTypeFormatting(mazo, { line: line + 1, character: 1 }, "\n")).toEqual([])
      })
    })

    test("leaves alone `si` (`if`), what's already accented, and a name a person chose", async () => {
      expect(service.accentEdits(mazo)).toEqual([])
      await withMazoText(`${mazoText.trimEnd()}\n\npara contar un mazo\n\tponer numero a 5\n\teco numero\n`, () => {
        expect(errorsIn(mazo)).toEqual([])
        expect(service.accentEdits(mazo)).toEqual([])
      })
    })
  })

  describe("completion of a keyword with a written accent (I7)", () => {
    /** Completion at the end of `typed`, a line of a new method after Mazo.es.spell's own, with a line after it. */
    async function completionAfter(typed: string, check: (list: CompletionList) => void) {
      await withMazoText(`${mazoText.trimEnd()}\n\npara contar un mazo\n${typed}\n\teco 1\n`, () => {
        const line = mazo.parseText.split("\n").indexOf(typed)
        check(service.completion(mazo, { line, character: typed.length }))
      })
    }

    test("offered WITH its accent, found as typed without it:  `esta` finds `está`, beside the names, `espadas`", async () => {
      await completionAfter("\tsi la carta de arriba del mazo e", ({ items }) => {
        const labels = items.map((item) => item.label)
        expect(items.find((item) => item.label === "está")).toMatchObject({ filterText: "esta" })
        expect(labels).toContain("espadas")
        expect(labels).not.toContain("esta")
      })
    })

    test("`si` (`if`) is never offered as `sí` (yes)", async () => {
      await completionAfter("\ts", ({ items }) => {
        expect(items.map((item) => item.label)).toContain("si")
        expect(items.find((item) => item.filterText === "si")).toBeUndefined()
      })
    })

    test("before a word is typed, a list that left out what continues the statement is incomplete", async () => {
      await completionAfter("\tsi la carta de arriba del mazo ", ({ items, isIncomplete }) => {
        expect(items.map((item) => item.label)).not.toContain("está")
        expect(isIncomplete).toBe(true)
      })
    })
  })

  /** The errors in `file`. */
  function errorsIn(file: SP.SpellFile) {
    return service.diagnostics(file).filter(({ severity }) => severity === DiagnosticSeverity.Error)
  }

  /** Run `check` with Mazo.es.spell's open text set to `text`, then ALWAYS put the original back. */
  async function withMazoText(text: string, check: () => void) {
    try {
      await workspace.update(mazoUri, text)
      check()
    } finally {
      await workspace.update(mazoUri, mazoText)
    }
  }
})

/** The words `edits` write. */
function fixedWords(edits: TextEdit[]): string[] {
  return edits.map((edit) => edit.newText)
}
