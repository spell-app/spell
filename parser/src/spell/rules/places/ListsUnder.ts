import { collectionNameFor } from "./places.shared"
import { PlaceDetail, textIn, type MovedLine, type PlaceDetailValue } from "./PlaceDetail"
import { listUnderDetail } from "./ListLoadedFrom"
import type { P } from "spell/parser/parser"

/**
 * `lists_under` rule:  a web server keeps a list under each thing of a type, at an address of its own (epic `data` P30).
 * - e.g. `- a post's comments live at "/posts/{id}/comments"`:  JSONPlaceholder's comments on each post
 * - The type's property names the list, `its "comments" is a list of comments`:  reading it reads that address,
 *   the thing's id in its braces, the first time something reads it.
 * - Or ONE thing under each, `- a system's snapshot lives at "/instances/{id}/snapshot"`:
 *   its property is that one thing, `its "snapshot" is a snapshot`, read from there the same way.
 * - Each brace names one of the thing's own fields, in words or as compiled code names it:
 *   `- an order's receipt lives at "/orders/{id}/receipts/{current receipt id}"`.  `{id}` is its id.
 *   - A first brace naming no field of the thing is its id, as every line said before:  `"/posts/{postId}/comments"`.
 *   - A thing whose field holds no value has nothing there:  nothing is read.
 * - How often it's read again, one step in under it, is its own (`ListPace`), kept apart in `listsUnderPace`:
 *   `- a revision's file lives at "..."` with `- it never changes` under it.
 */
export class ListsUnder extends PlaceDetail<"owner|property|path"> {
  /**
   * In its owner's block now (epic `data` P67, Q145):  its property line takes the address,
   * `its "comments" is a list of comments, loaded from "..."`;  with none, `its comments are loaded from "..."`.
   */
  protected movedToType(match: P.MatchFor<this>): MovedLine | undefined {
    const { owner, property, path } = match.groups
    const type = PlaceDetail.typedListOf(match, `${owner.raw}`)
    if (!type) return undefined
    const words = `${property.raw ?? ""}`.trim()
    const isOne = /\blives\b/.test(match.inputText.split("\n")[0]!)
    const suffix = PlaceDetail.typeLine(match, "propertyLoadedFrom", { path: textIn(path) })
    const declared = PlaceDetail.propertyLineOf(match, type, textIn(property))
    const ownType = PlaceDetail.ownTypeOf(match, type)
    if (declared) {
      const line = `${declared}, ${suffix}`
      return { type, line, how: "list", property: `"${textIn(property)}"`, suffix, propertyLine: declared, ownType }
    }
    const line = PlaceDetail.typeLine(match, isOne ? "oneLoadedFrom" : "listLoadedFrom", {
      property: words,
      path: textIn(path)
    })
    return { type, line, property: `"${textIn(property)}"`, suffix, ownType }
  }

  detailOf(match: P.MatchFor<this>): PlaceDetailValue {
    const { owner, property, path } = match.groups
    return listUnderDetail(collectionNameFor(`${owner.raw}`), textIn(property), textIn(path), this.getBody(match))
  }
}
