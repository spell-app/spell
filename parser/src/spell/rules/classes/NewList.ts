import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
// Through the folder:  read only when called, once the folder has loaded
import { DashedList, type DashedReading } from "spell/parser/spell/rules/lists"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"

/**
 * `new_list` rule:  `a new list of <type>` -- constructs a `List`, optionally tagged with `instanceType`.
 * - Compiles to `new List(...)`, e.g. `a new list of Todos` => `new List({ instanceType: "Todo" })`.
 * - Ending its line in `:`, its starting items follow, one to a line (`items`, `SP.DashedList`):
 *   `a new list of numbers:` then `- 25`, `- 50` => `new List({ instanceType: "number", items: [25, 50] })`.
 *   Read as items of its type, kept in `data.dashedReading`.
 */
export class NewList extends SpellStatement<"instanceType?|items?", { dashedReading?: DashedReading }> {
  @proto static alias = "expression"

  /** Its dashed items read as items of its type. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    const { instanceType, items } = match?.groups ?? {}
    if (match && items) {
      const itemType = instanceType ? SP.typeName(`${instanceType.value}`) : undefined
      match.data.dashedReading = DashedList.read(items, itemType)
    }
    return match
  }

  /** A `list`, or a `list of` what it says, e.g. `list of todos`. */
  getDatatype(match: P.MatchFor<this>): P.Datatype | undefined {
    const { instanceType } = match.groups
    return instanceType ? P.listOf(SP.typeName(`${instanceType.value}`)) : "list"
  }

  getAST(match: P.MatchFor<this>): P.ASTNewInstanceExpression {
    const { instanceType, items } = match.groups
    const reading = match.data.dashedReading
    const properties: P.ASTObjectLiteralProperty[] = []
    if (instanceType)
      properties.push(
        new P.ASTObjectLiteralProperty(instanceType, {
          property: "instanceType",
          value: new P.ASTTypeNameLiteral(instanceType, { value: String(instanceType.value), quote: '"' })
        })
      )
    if (items && reading)
      properties.push(
        new P.ASTObjectLiteralProperty(items, {
          property: "items",
          value: new P.ASTListExpression(items, { items: DashedList.itemsAST(items, reading) })
        })
      )
    return new P.ASTNewInstanceExpression(match, {
      type: new P.ASTTypeExpression(match, { name: "List" }),
      props: properties.length ? new P.ASTObjectLiteral(instanceType ?? items!, { properties }) : undefined
    })
  }
}
