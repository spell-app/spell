import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { CollectionAt } from "./CollectionAt"
import { fieldPathOf, fileOf, headerOf, PlaceDetail, typeWordsOf, type PlaceDetailValue } from "./PlaceDetail"

/**
 * `rows_in` rule:  where a web server's list keeps its rows, when it doesn't answer with the list itself.
 * - e.g. `- its rows are in "results"`;  Spanish's `- sus filas están en "results"`.
 * - Further in, in words:  `- its rows are in the "items" of its "data"`.
 * - Under the place:  for every collection of it.  In a type's block, under its `it is loaded from` line:  for that
 *   type's list alone, winning over the place's (epic `data` I86).
 * - Its old words still read:  `its rows are its "results"`.
 * - Under a list's `live at` line it's refused, pointing at the type's block (`CollectionAt`):  it used to speak
 *   for the whole place there.
 */
export class RowsIn extends PlaceDetail<"type|field|inner?|outer?"> {
  /** Itself;  under a list's `live at` line, refused, saying where it goes now (`refuseUnderList()`). */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens)
    const place = (scope as { declaredBy?: P.Match }).declaredBy
    if (match?.rule === this && place) RowsIn.refuseUnderList(match, place)
    return match
  }

  /**
   * SIDE EFFECT:  `match`, a rows line in `place`'s block, refused once the file has parsed if it's one step in under
   * a list's `live at` line (epic `data` I86):  it goes in the list's type's block now.  Its type's block in this file:
   * the line to write there, and that `spell lint --fix` moves it, as the fix moving the `live at` line takes the
   * lines under it along.
   */
  private static refuseUnderList(match: P.Match, place: P.Match): void {
    const language = SP.Language.of(match.scope)
    const listOf = () => listHolding(place, match)
    const message = () => {
      const list = listOf()
      if (!list) return ""
      const words = `${(list.groups as { collection?: P.Match }).collection?.raw ?? ""}`.trim()
      const type = PlaceDetail.typedListOf(list, words.replace(/s$/, ""))
      const typeWords = type ? typeWordsOf(type) : words.replace(/s$/, "")
      if (!type?.declaredBy || fileOf(type.declaredBy.scope) !== fileOf(match.scope))
        return language.parserMessage("rows-under-list-elsewhere", { list: words, type: typeWords })
      const header = headerOf(type) ?? `${language.withArticle("indefinite", `"${typeWords}"`, type)} ...`
      const line = match.inputText.trim().replace(/^-\s*/, "")
      return language.parserMessage("rows-under-list", { list: words, type: typeWords, header, line })
    }
    SP.SpellWarnings.refuseIf(match, message, () => !!listOf())
  }

  detailOf(match: P.MatchFor<this>): PlaceDetailValue {
    return { rowsIn: fieldPathOf(match.groups) }
  }
}

/** The `live at` line in `place`'s block whose lines hold `line`:  `undefined` when it's the place's own line. */
function listHolding(place: P.Match, line: P.Match): P.Match | undefined {
  const first = line.tokens[0]
  const seen = new Set<P.Match>()
  const holds = (each: P.Match): boolean => {
    if (seen.has(each)) return false
    seen.add(each)
    if (each.rule instanceof RowsIn) return each.tokens[0] === first
    return each.matched.some((item) => item instanceof P.Match && holds(item))
  }
  const visit = (each: P.Match): P.Match | undefined => {
    if (each.rule instanceof CollectionAt) {
      const body = (each.rule as CollectionAt).getBody(each as never)
      return body && holds(body) ? each : undefined
    }
    for (const item of each.matched) {
      const found = item instanceof P.Match ? visit(item) : undefined
      if (found) return found
    }
    return undefined
  }
  return visit(place)
}
