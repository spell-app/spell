import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { plainValueAST, textIn } from "spell/parser/spell/rules/places"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"
import { namesSitePart, refuseUnlistedPart, refuseWrongSettings, settingsAST, settingsIn } from "./sites.shared"

/**
 * `show_site_part` rule:  go to one of the site's pages, or open one of its dialogs or sidebars (epic `mockup` P2).
 * - e.g. `go to the films page`, `go to the film page for this film`, `show the film page with this film`
 * - e.g. `show the settings dialog`, `show the person sidebar for this person`
 * - e.g. `close the review dialog`:  closes the dialog or sidebar if it's open (epic `mockup` P8);
 *   `close` names only a dialog or a sidebar, never a page
 * - It names the PAGE, never its address:
 *   the site says where each page is, so a page moves without this line changing.
 * - What comes after `for` / `with` fills the page's parameter:  the one whose property is of its type, else the first.
 *   For a dialog or sidebar, its view's property of that type.
 * - Then, after `with`, the page's SETTINGS, what it keeps in its address (epic `spell-main` P13):
 *   `go to the film page for this film with tab = "cast", order = "-year"`, joined by commas or `and`, as
 *   `a new film with ...` reads them (`object_literal_properties`).
 *   - Only `name = value` ones (`is`, `of` too):  `with this film` is still the main thing (`settingsIn()`).
 *   - The main thing may be left out, `go to the films page with order = "-year"`, or given as a setting.
 *   - Each must be one the page's address keeps, checked once the whole project has parsed (`refuseWrongSettings()`).
 * - A name no site of the program lists won't compile, once the whole project has parsed (`refuseUnlistedPart()`):
 *   so a page declared further down the file is fine.
 * - Not read at all for a name that's none of a site's parts:  a page the program declares, a dialog, a sidebar, or the
 *   not found or error page.  Anything else reading `show the ...` (a method of the program's own) is tried instead.
 * - A statement, and an expression for a handler:  `<ui-button onClick={go to the about page}>`.
 * - Compiles to `core.showSitePart("film page", film)`, its settings a record after it,
 *   `core.showSitePart("film page", film, { tab: "cast" })`, which the running site carries out (`SiteBase.show()`);
 *   `close the review dialog` to `core.closeSitePart("review dialog")` (`SiteBase.close()`).
 */
export class ShowSitePart extends SpellStatement<"part|thing?|settings?|close?"> {
  // an expression too, for a handler:  `<ui-button onClick={go to the about page}>`
  @proto static alias = ["statement", "expression"]
  @proto static priority = Priority.preferred

  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match || !namesSitePart(scope, textIn(match.groups.part))) return undefined
    const settings = settingsIn(match.groups.settings)
    if (!settings) return undefined
    refuseUnlistedPart(match, textIn(match.groups.part))
    refuseWrongSettings(match, textIn(match.groups.part), match.groups.thing, settings)
    return match
  }

  getAST(match: P.MatchFor<this>): P.ASTCoreMethodInvocation {
    const { part, thing, close } = match.groups
    const args: P.ASTExpression[] = [plainValueAST(match, textIn(part))]
    if (close) return new P.ASTCoreMethodInvocation(match, { methodName: "closeSitePart", args })
    const settings = settingsAST(match, textIn(part), settingsIn(match.groups.settings) ?? [])
    if (thing) args.push(P.asAST<P.ASTExpression>(thing.AST))
    else if (settings) args.push(new P.ASTNothingLiteral(match))
    if (settings) args.push(settings)
    return new P.ASTCoreMethodInvocation(match, { methodName: "showSitePart", args })
  }

  /**
   * The part `match` names, and the words naming it, if it's one of this rule's:
   * `films page` in `go to the films page`.  For an editor renaming a page (epic `mockup` P6, T13).
   */
  static partNamedBy(match: P.Match): { name: string; words: P.Match } | undefined {
    if (!match.is(ShowSitePart)) return undefined
    const { part } = match.groups
    return part ? { name: textIn(part), words: part } : undefined
  }
}
