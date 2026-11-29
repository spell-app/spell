import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { SpellStatement } from "spell/parser/spell/rules/Statement"
import { OperationAt } from "./OperationAt"

/**
 * `operation_input` rule:  one input a server's action takes, on a line under the action (epic `data` I113, Owen's pick).
 *
 * ```spell
 * netbox is a web server at "https://demo.netbox.dev"
 * 	to move a job is at "/api/jobs/{id}/move/{queue}"
 * 		its "queue" is text
 *
 * move the job with queue = "night"
 * ```
 *
 * - The call gives it by name, `with queue = "night"`:  it fills `{queue}` in the address, else it's sent beside the row.
 * - Only under an action at a place (`operation_at`):  anywhere else, `its "queue" is text` is a property's line.
 * - `Priority.aboveDeclaration`:  under an action it's the action's input, never a property of the action's type.
 * - Compiles to nothing of its own:  the action takes what it's given (`OperationAt.processSignature()`).
 */
export class OperationInput extends SpellStatement<"input|specifier"> {
  @proto static alias = "statement"
  @proto static priority = Priority.aboveDeclaration

  /** Ours only under a server's action line:  `undefined` anywhere else, so a property's line reads it. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    if (!OperationInput.isUnderOperation(scope)) return undefined
    return super.parse(scope, tokens)
  }

  /** Is `scope` the body of a server's action, `to move a job is at "..."`? */
  static isUnderOperation(scope: P.Scope): boolean {
    for (let each: P.Scope | undefined = scope; each; each = each.parentScope) {
      if (each instanceof P.MethodScope) return each.declaredBy?.rule instanceof OperationAt
    }
    return false
  }

  /** Nothing of its own:  the call sends what it's given. */
  getAST(match: P.MatchFor<this>): P.ASTStatementGroup {
    return new P.ASTStatementGroup(match, { statements: [] })
  }
}
