import { proto } from "spell/util"
import { P } from "spell/parser/parser"

/**
 * `css` rule:  parse CSS from a `TextToken` WITHOUT quotes.
 * - Compiles to `core.installStyles(file, css)`, `file` the `.css` file's full path, e.g. `@group/project/styles.css`:
 *   each file installs its own sheet, so two `.css` files in one program both apply.
 * - Newlines in `css` are escaped to `¬` so the value survives being embedded in a backtick template literal.
 * - Only ever asked for by name (`SpellCSSFile`), never an `expression`:
 *   as one, any text whose fill-in didn't parse quietly became a stylesheet (epic `language`, I1).
 * - Class named `CSSStyles`, not `CSS`, which would hide the DOM's `CSS`.
 */
export class CSSStyles extends P.TokenType<never, CSSMatchData> {
  static ruleName = "css"
  @proto static tokenType = P.TextToken

  getAST(match: P.MatchFor<this>) {
    const { value } = match
    const { file } = match.data
    // munge returns to `¬`, and what would end the template, a backtick in a comment, or fill it in
    const safeValue = value.replace(/\n/g, "¬").replace(/`/g, "\\`").replace(/\$\{/g, "\\${")
    return new P.ASTCoreMethodInvocation(match, {
      methodName: "installStyles",
      args: [
        file ? new P.ASTQuotedExpression(match, file) : new P.ASTNothingLiteral(match),
        new P.ASTBackTickExpression(match, safeValue)
      ]
    })
  }
}

/** What `css` rule expects on its matches. */
type CSSMatchData = {
  /**
   * Full path of the `.css` file the CSS came from, e.g. `@group/project/styles.css`:  the name
   * `core.installStyles()` keeps its sheet under.
   * - Set by `SpellCSSFile.parse()` once it has matched.
   * - Without it (CSS parsed by hand, as in a test) the call names no file, and `installStyles()` uses its default name.
   */
  file?: string
}
