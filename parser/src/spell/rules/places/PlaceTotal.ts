import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { Priority } from "spell/parser/spell/rules/rules.types"
// Import directly to avoid circular import
import { ItsProperty } from "spell/parser/spell/rules/properties/ItsProperty"

/** What a list reads as with nothing known of what it holds:  `[1, 2]`. */
const LIST = "list"

/**
 * `place_total` rule:  how many a place holds in all of what a list read from it asked, read off that same read's
 * answer:  no second request (ingest I58).
 * - e.g. `the total calibrations found`, Spanish's `el total de calibraciones encontradas`:  `the total` and a list's
 *   name, a property of the thing it's in (`its "calibrations found" is the first 50 calibrations where ...`).
 * - "50 of 1,234":  the list shows its first 50, and this says 1,234, the place's own count of every one its question
 *   matches (`ListAnswer.total`, which a web server gives with its page).
 * - Only a list:  `the total of its prices`, the sum, stays what it was (`TotalOf`);  a name that isn't a list of the
 *   thing's isn't this.
 * - `Priority.specific`, as `the total of ...` is:  Spanish's `el total de ...` is the sum's words too.
 * - Compiles to `core.placeTotalOf(this.calibrationsFound)`.
 */
export class PlaceTotal extends ItsProperty {
  @proto static priority = Priority.specific

  /** A list of the thing's own, by its name, or nothing. */
  parse(scope: P.Scope, tokens: P.Token[]) {
    const match = super.parse(scope, tokens)
    if (!match) return undefined
    const datatype = match.data.member instanceof P.ScopeVariable ? match.data.member.datatype : undefined
    if (!datatype || (datatype !== LIST && !scope.getItemType(datatype))) return undefined
    return match
  }

  /** A number:  how many there are in all. */
  getDatatype(): P.Datatype | undefined {
    return "number"
  }

  getAST(match: P.MatchFor<this>) {
    return new P.ASTCoreMethodInvocation(match, { methodName: "placeTotalOf", args: [super.getAST(match)] })
  }
}
