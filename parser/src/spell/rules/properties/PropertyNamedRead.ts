import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SpellExpression } from "spell/parser/spell/rules/expressions"
import { Priority } from "spell/parser/spell/rules/rules.types"

/**
 * `property_named_read` rule:  a property read by a name held in a variable, not written in the line
 * (epic `data-explorer` P3).
 * - e.g. `row's (prop) property`, `the row's (its name) property`;  Spanish `la propiedad (prop) de la fila`
 * - The brackets hold what names it:  text (`start time`, `startTime`, `start_time`), or a place's property
 *   (`collection's properties`' items), read by its name.  The word `property` after them says what's read, so it's
 *   never a property called `prop`, nor brackets that only group.
 * - On a thing:  the property its type declares by that name or its words;  one it doesn't declare reads nothing.
 *   A link follows as any read of it does.
 * - On a plain object (`is an object`):  the key as written, else one whose words are the same.
 * - Compiles to `core.propertyNamed(row, prop)`.
 */
export class PropertyNamedRead extends SpellExpression<"expression|possessive_mark?|name"> {
  @proto static priority = Priority.mostSpecific
  @proto static datatype: P.Datatype | undefined = undefined

  getAST(match: P.MatchFor<this>): P.ASTCoreMethodInvocation {
    return new P.ASTCoreMethodInvocation(match, {
      methodName: "propertyNamed",
      args: [P.asAST<P.ASTExpression>(match.groups.expression.AST), P.asAST<P.ASTExpression>(match.groups.name.AST)]
    })
  }
}
