import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SpellExpression } from "spell/parser/spell/rules/expressions"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { projectAddressOf } from "./CreatePlace"
import { fieldNamed } from "./PlaceDetail"

/**
 * `the_deployment` rule:  the name of the deployment this run picked for its places, as text (ingest I47).
 * - e.g. `if the deployment is "prod"`, Spanish's `si el despliegue es "prod"`
 * - `dev`, `prod`, `offline` ... as the project's file names them under `places`:  the one `SPELL_DEPLOYMENT` names,
 *   else production's when the file lists one;  `""` for none.  The same on every page of the run.
 * - Compiles to `core.deployment("<project>")`, its file's project's address handed in:  a page asks its page server
 *   for that project's (`DEPLOYMENT_ROUTE`), once, when something first reads it;  `spell run` knows it.
 * - `Priority.overridable`:  a program's own variable, argument or action of these words wins;  so does a loop's
 *   (`for deployment in ...`), and a property of the thing an action runs on (`its "deployment" is ...`).
 */
export class TheDeployment extends SpellExpression<never, DeploymentWordData> {
  @proto static datatype: P.Datatype | undefined = "text"
  @proto static priority = Priority.overridable

  /** Note the program's own property of these words. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    const words = `${match.inputText}`.trim().replace(/^(the|el)\s+/i, "")
    if (P.MethodScope.thingTypeOf(scope)?.hasProperty(words)) match.data.own = fieldNamed(words)
    return match
  }

  getAST(match: P.MatchFor<this>): P.ASTExpression {
    const { own } = match.data
    if (own) return new P.ASTPropertyExpression(match, { object: new P.ASTSelfLiteral(match), property: own })
    const project = projectAddressOf(match.scope)
    return new P.ASTCoreMethodInvocation(match, {
      methodName: "deployment",
      args: project ? [new P.ASTStringLiteral(match, { value: project, quote: '"', raw: JSON.stringify(project) })] : []
    })
  }
}

/** What `the_deployment` notes while parsing. */
type DeploymentWordData = {
  /** The property of the program's that goes by its words, as compiled code names it. */
  own?: string
}
