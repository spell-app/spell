import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { isViewType } from "spell/parser/spell/rules/classes/classes.shared"
import { Wording } from "spell/parser/spell/rules/expressions"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"

/**
 * `show_dates_as` rule:  how the program shows every date it draws or joins to text, from then on.
 * - e.g. `dates are shown as short dates` => `core.showDatesAs("short")`:  `{its time}` draws `11/7/26`
 *   - `long dates`, `abbreviated dates`, `dates and times`, `timestamps`, `plain dates` (`November 7, 2026`, as at first)
 *   - `numeric dates and times`:  `11/07/26 21:05:07`, the same for every reader, on a 24-hour clock
 *   - `short numeric dates and times`:  `11/07 21:05`, the same with no seconds ever, and no year this year
 *   - `datetimes` is `dates and times` in each:  `dates are shown as short numeric datetimes`
 *   - `dates are shown as the reader's`:  as the reader's own browser says a date, `7 nov 2026` in Spain
 * - A date said one way on purpose keeps it:  `its time as a long date`, `the short date of its time`.
 * - Under a VIEW's heading, beside its properties, it's that view's alone (epic `spell-main` P15, Q14, Q15):
 *   `static datesShown = "numeric date and time"` on its class.
 *   - Everything the view draws follows it, the views drawn inside it too, however deep, unless one says its own
 *     (`core.drawOwn()`);  its methods' `&` and `+` too (`core.dateShown()`).
 *   - Under the heading of a type that isn't a view:  an error, as only a view draws.
 *   - Inside a method, `to draw it` too, it's still the whole program's, from when it runs.
 */
export class ShowDatesAs extends SpellStatement<"style"> {
  @proto static alias = "statement"

  /** Refused under the heading of a type that isn't a view:  only a view says how its own dates look. */
  parse(scope: P.Scope, tokens: P.Token[]) {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    const type = P.SubjectScope.of(scope)?.subjectType
    if (!type) return match
    if (!isViewType(type)) {
      const message = SP.Language.of(scope).parserMessage("dates-not-a-view", { type: type.name })
      return SpellStatement.refuse(match, message)
    }
    Object.assign(match.data, { viewName: type.name } satisfies ShowDatesAsData)
    return match
  }

  getAST(match: P.MatchFor<this>) {
    const style = new P.ASTStringLiteral(match, {
      value: Wording.meaningOf(match.groups.style)!.replace(/_/g, " "),
      quote: '"'
    })
    const { viewName } = match.data as ShowDatesAsData
    if (viewName) {
      return new P.ASTStaticDefinition(match, {
        type: new P.ASTTypeExpression(match, { name: viewName }),
        name: "datesShown",
        value: style
      })
    }
    return new P.ASTCoreMethodInvocation(match, { methodName: "showDatesAs", args: [style] })
  }
}

/** What `show_dates_as` keeps on its match. */
type ShowDatesAsData = {
  /** The view whose heading it's under, e.g. `JobTitle`:  its line is that view's alone. */
  viewName?: string
}
