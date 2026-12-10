import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { Wording } from "spell/parser/spell/rules/expressions"
import { plainValueAST, textIn } from "spell/parser/spell/rules/places"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"
import { siteOf } from "./sites.shared"

/**
 * `page_titles` rule:  what a site's pages' browser tabs say, and what goes between its pieces (epic `system-page` J95).
 * - e.g. `its page titles show breadcrumbs with separator " • "`, in a site's body:  a film's page's tab says
 *   `A New Hope • Films • Galaxy Guide`, the way its breadcrumbs go read backwards, the site's title last
 * - e.g. `its page titles show the page name`:  the page, then the site, `A New Hope · Galaxy Guide`;  the default
 * - `with separator "..."`:  what goes between;  `" · "` when left out
 * - Only in a site's body.
 * - Compiles to `static pageTitles = { show: "breadcrumbs", separator: " • " }` (`SiteBase.tabTitleOf()`).
 */
export class PageTitles extends SpellStatement<"type|show|separator?"> {
  @proto static priority = Priority.declaration
  @proto static alias = "statement"

  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    if (!siteOf(scope)) return undefined
    return super.parse(scope, tokens)
  }

  getAST(match: P.MatchFor<this>): P.ASTStaticDefinition {
    const show = Wording.meaningOf(match.groups.show) === "breadcrumbs" ? "breadcrumbs" : "page name"
    const separator = match.groups.separator ? textIn(match.groups.separator) : undefined
    return new P.ASTStaticDefinition(match, {
      type: P.matchAST<P.ASTTypeExpression>(match.groups.type),
      name: "pageTitles",
      value: plainValueAST(match, { show, ...(separator !== undefined && { separator }) })
    })
  }
}
