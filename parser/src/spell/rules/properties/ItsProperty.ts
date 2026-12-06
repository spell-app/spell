import { NONE } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { MemberReadExpression } from "./MemberReadExpression"
import { itsObject, type ItsMatchData } from "./properties.shared"
import { isItemScope } from "spell/parser/spell/rules/lists/lists.shared"

/**
 * `its_property` rule:  `its {property}` -- possessive shorthand.
 * - A LOOSE read:  ONE word nothing need declare, as `property_expression`.
 * - Tracks `it`:  `get it` / `put its foo in the bar`.
 * - Synonym for `this` if `it` is not (yet) defined in scope.
 * - In a loop, `its` is the item's (in a `where` or a sort key too, but never refused there):  one its item lacks, but the action's thing has, is an error saying so, and that
 *   `the X` reads the thing's (epic `data-explorer` P10, Q3) -- see `MemberReadExpression.refuseIfItemLacks()`.
 */
export class ItsProperty extends MemberReadExpression<"property", ItsMatchData> {
  /** Note `it`, its type, and the member of it we read, while we can look them up. */
  parse(scope: P.Scope, tokens: P.Token[]) {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    const itVar = (match.data.itVar = scope.variables?.get("it") ?? NONE)
    if (itVar !== NONE) {
      const ownerType = (match.data.ownerType = scope.getType(itVar.datatype))
      match.data.member = ownerType?.getMember(`${match.groups.property.value}`)
      if (!match.data.member) MemberReadExpression.warnIfUndeclared(match, ownerType, match.groups.property)
      if (!match.data.member && ItsProperty.isALoopsItem(scope)) {
        MemberReadExpression.refuseIfItemLacks(match, itVar, ownerType, match.groups.property)
      }
      SP.PlaceFieldMarks.warnIfGone(match, match.groups.property)
    }
    return match
  }
  /**
   * Is `it`, where `scope` reads it, a loop's item:  not a `where`'s or a sort key's, where `its` is each item's own,
   * whatever it holds (`sorted by its order`).
   */
  private static isALoopsItem(scope: P.Scope): boolean {
    for (let each: P.Scope | undefined = scope; each; each = each.parentScope) {
      if (each.variables?.get("it", "LOCAL_ONLY")) return !isItemScope(each)
    }
    return false
  }

  getAST(match: P.MatchFor<this>): P.ASTExpression {
    const property = P.asAST<P.ASTPropertyLiteral>(match.groups.property.AST)
    return new P.ASTPropertyExpression(match, { object: itsObject(match), property })
  }
}
