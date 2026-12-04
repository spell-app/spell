import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { PlaceDetail, textIn, type PlaceDetailValue } from "./PlaceDetail"
import { TypeLoadedFrom } from "./TypeLoadedFrom"

/**
 * `many_loaded_from` rule:  where a type's list of them all is, when one is read somewhere else (epic `data` P67, Q157).
 * - e.g. `many are loaded from "/users"`, beside `it is loaded from "/users/{login}"`:  GitHub's people, listed at
 *   one address and each read at another
 * - Only with a braced `it is loaded from` beside it:  without one, it's refused, quoting the plain
 *   `it is loaded from "/users"` to write instead.
 * - Compiles to its list's `at`, the braced line's address its `oneAt`:  `{ at: "/users", oneAt: "/users/{id}" }`.
 */
export class ManyLoadedFrom extends PlaceDetail<"path"> {
  @proto static onlyInAType = true

  /** Refused, once the block has parsed, when no braced `it is loaded from` is beside it. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    const block = P.SubjectScope.of(scope)?.declaredBy
    const line = `it is loaded from "${textIn(match.groups.path)}"`
    const message = SP.Language.of(scope).parserMessage("many-loaded-from-alone", { line })
    // at its address, as the line itself has its type's own refusal (`PlaceDetail.parse()`)
    SP.SpellWarnings.refuseIf(match, message, () => !block || !hasBracedAddress(block), match.groups.path)
    return match
  }

  /** Its list's address, which its place gathers with the braced line beside it (`CreatePlace.detailsOf()`). */
  detailOf(match: P.MatchFor<this>): PlaceDetailValue {
    const list = PlaceDetail.listOf(match)
    return list ? { collections: { [list.collection]: { manyAt: textIn(match.groups.path) } } } : {}
  }
}

/** Does `block`, a type's, say where one of it is read by its id:  a braced `it is loaded from`? */
function hasBracedAddress(block: P.Match): boolean {
  const seen = new Set<P.Match>()
  const visit = (each: P.Match): boolean => {
    if (seen.has(each)) return false
    seen.add(each)
    if (each.rule instanceof TypeLoadedFrom) return TypeLoadedFrom.isOneAtATime(each)
    return each.matched.some((item) => item instanceof P.Match && visit(item))
  }
  return visit(block)
}
