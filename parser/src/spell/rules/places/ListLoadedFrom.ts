import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { fieldNamed, PlaceDetail, textIn, type PlaceDetailValue } from "./PlaceDetail"
import { isPaceDetail, paceUnder } from "./places.shared"

/**
 * `list_loaded_from` rule:  where a list under each thing of a type is read, in the type's own block (epic `data` P67).
 * - e.g. `its comments are loaded from "/posts/{id}/comments"`, in a post's block:  JSONPlaceholder's comments on
 *   each post;  `its snapshot is loaded from "/instances/{id}/snapshot"`, ONE thing under each
 * - The same as the server's `a post's comments live at "..."` said before (`ListsUnder`), and the one-line
 *   `its "comments" is a list of comments, loaded from "..."` says too (Q145).
 * - Its own refresh and wait one step in under it (`ListPace`):  `it never changes`, `wait up to 1 minute for a reply`.
 *   A paging or asks line there is refused, naming the place's block (Q158):  only refresh and wait are its own.
 */
export class ListLoadedFrom extends PlaceDetail<"owner|property|path|body?"> {
  @proto static onlyInAType = true

  /** Refuses a paging or asks line under it, once its lines have parsed:  see the class. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    const notOwn = () =>
      linesUnder(this.getBody(match)).find(
        (each) => !isPaceDetail((each.rule as PlaceDetail<string>).detailOf(each as never))
      )
    const language = SP.Language.of(scope)
    const message = () => language.parserMessage("list-under-only-pace", { line: notOwn()?.inputText.trim() ?? "" })
    // at its address, as the line itself has its type's own refusal (`PlaceDetail.parse()`)
    SP.SpellWarnings.refuseIf(match, message, () => !!notOwn(), match.groups.path)
    return match
  }

  /** The list under each of the type's things, at its address, and its own pace:  as `ListsUnder` says it. */
  detailOf(match: P.MatchFor<this>): PlaceDetailValue {
    const list = PlaceDetail.listOf(match)
    if (!list) return {}
    return listUnderDetail(
      list.collection,
      textIn(match.groups.property),
      textIn(match.groups.path),
      this.getBody(match)
    )
  }
}

/**
 * A list under each thing of `collection`, held by its property `property` (in words), at `path`, with its own pace
 * from the lines in `body`:  `listsUnder` and `listsUnderPace`, as the place takes them.
 * - Each brace names one of the thing's own fields, as compiled code names it;  `{id}` is its id.
 */
export function listUnderDetail(
  collection: string,
  property: string,
  path: string,
  body: P.Match | undefined
): PlaceDetailValue {
  const at = path.replace(/\{([^{}/]*)\}/g, (_brace, name: string) => `{${fieldNamed(name)}}`)
  const field = fieldNamed(property)
  const pace = paceUnder(body)
  return {
    listsUnder: { [collection]: { [field]: at } },
    ...(pace && { listsUnderPace: { [collection]: { [field]: pace } } })
  }
}

/** The place lines in `body`. */
function linesUnder(body: P.Match | undefined): P.Match[] {
  const lines: P.Match[] = []
  const seen = new Set<P.Match>()
  const visit = (each: P.Match) => {
    if (seen.has(each)) return
    seen.add(each)
    if (each.rule instanceof PlaceDetail) return void lines.push(each)
    for (const item of each.matched) if (item instanceof P.Match) visit(item)
  }
  if (body) visit(body)
  return lines
}
