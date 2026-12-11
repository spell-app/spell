/**
 * `yarn tsx --import spell/toolchain/tsx scripts/vscode-grammar.ts [--check]`:  writes the keyword lists of the VS Code extension's grammar
 * from spell's language packs, every language in one (epic `spanish` P10).
 * - The grammar is [spell.tmLanguage.json](../vscode/syntaxes/spell.tmLanguage.json):
 *   its coarse colouring, until the language server's arrives.
 * - Rewrites only its `keyword` entry -- see `LSP.SpellKeywords.grammarKeywords()`;  the rest is written by hand.
 * - `--check`:  writes nothing;  exits 1 if the grammar is out of date.
 *   The lsp tests check it too (`SpellKeywords.test.ts`).
 * - Writes the entry where it is, the rest of the file as it was laid out (the kit's `writeOrCheck()`).
 * - A new language pack, or a keyword changed in one:  run it, then rebuild the extension (`spell app vscode`).
 * - The parser folder's `yarn spell:gen:syntax`, run after any rule change, runs it too (epic `language` T31).
 */
import { readFileSync } from "node:fs"
import path from "node:path"

import { writeOrCheck } from "spell/element-tools/generatedFiles"
import { SP } from "spell/parser/spell"
import { LSP } from "spell/app/lsp"

// every language pack, past English:  a node program reads them all (epic `solid-2-final` P11)
import "spell/parser/spell/languages/all"

/** The grammar this keeps current. */
const GRAMMAR = path.resolve(import.meta.dirname, "../vscode/syntaxes/spell.tmLanguage.json")

/** Where its keyword entry starts. */
const KEYWORD_ENTRY = '"keyword": {'

const keyword = LSP.SpellKeywords.grammarKeywords([...SP.Language.all.values()])
const isCheck = process.argv.includes("--check")
const [stale] = writeOrCheck([[GRAMMAR, withKeyword(readFileSync(GRAMMAR, "utf8"), keyword)]], {
  command: "tsx --import spell/toolchain/tsx scripts/vscode-grammar.ts",
  isCheck
})
console.info(
  stale === undefined ? "The grammar's keywords are up to date." : `${isCheck ? "Out of date" : "Wrote"}:  ${stale}`
)

/**
 * The grammar's `text` with its `keyword` entry, the last in its `repository`, replaced by `keyword`.
 * - throws if there's no `keyword` entry to replace
 */
function withKeyword(text: string, keyword: LSP.TextMateKeywords): string {
  const start = text.indexOf(KEYWORD_ENTRY)
  if (start === -1) throw new TypeError(`vscode-grammar:  no ${KEYWORD_ENTRY} entry in ${GRAMMAR}`)
  // the entry runs to the `}` closing the repository, on a line of its own
  const end = text.indexOf("\n  }\n", start)
  const entry = JSON.stringify(keyword, null, 2).replaceAll("\n", "\n    ")
  return `${text.slice(0, start)}"keyword": ${entry}${text.slice(end)}`
}
