import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { loopItemsInDrawing, readableInDrawing } from "spell/parser/spell/rules/places/places.shared"
import { SpellJSXContent } from "./SpellJSXContent"

/**
 * `jsxExpression` rule:  match a `{...}` JSX expression container (a `jsxChild`, e.g. `<div>{1 + 2}</div>`).
 * - e.g. `{1}`
 * - Trims and collapses newlines in the raw contents before parsing as an `expression`.
 * - Falls back to `parse_error` if the expression doesn't consume the entire contents.
 * - NOTE: rule name is `jsxExpression`, kept distinct from class name `SpellJSXExpression` (pre-existing convention).
 */
export class SpellJSXExpression extends SpellJSXContent {
  static ruleName = "jsxExpression"
  @proto static alias = "jsxChild"
  @proto static tokenType = P.JSXExpressionToken

  /** Parse `contents` as an `expression`; falls back to `parse_error` if it doesn't consume it all. */
  parse(scope: P.Scope, tokens: P.Token[]) {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    // trim and remove newlines from expression (???)
    // `JSXExpression.contents` is typed `string | Token`:  see the note in `SpellJSXAttribute.parse()`.
    const jsxToken = match.matched[0] as P.JSXExpressionToken
    const input = (jsxToken.contents as string).trim().replace(/\n/g, " ")
    // only match expression if we used all of the input
    const expression = scope.parse(input, "expression")
    if (expression && expression.inputText.length === input.length) {
      match.data.expression = expression
      match.data.loopItems = loopItemsInDrawing(scope)
    } else {
      match.data.error = scope.parse(input, "parse_error")
    }
    this.placeInFile(match.data.expression ?? match.data.error, jsxToken)
    return match
  }
  /** A read of a place, in a drawing, is a value it can read:  `{every review}` (`readableInDrawing()`). */
  getAST(match: P.MatchFor<this>) {
    const { expression, error } = match.data
    const value = SpellJSXExpression.valueAST(match)
    return new P.ASTJSXExpression(match, {
      expression: value && SpellJSXExpression.shownAST(match, expression, value),
      error: error?.AST as P.ASTParseError | undefined
    })
  }

  /**
   * What `match`, a `{...}`, reads, as a value:  not yet as a page shows it (`shownAST()`).
   * - What an `<if ...>`'s condition is:  it's tested, never shown.
   */
  static valueAST(match: P.MatchFor<SpellJSXExpression>): P.ASTExpression | undefined {
    const { expression, loopItems } = match.data
    return expression && readableInDrawing(expression, expression.AST as P.ASTExpression, loopItems)
  }

  /**
   * `value`, as a page shows it:
   * - a date says itself in words, `core.dateShown()`:  a `Date` is nothing a page can hold
   * - a measure in the reader's units, `{its height}` => `5 ft 8 in` (epic `language` P24)
   * - each side of an inline if, `{its time if it is done otherwise ""}`, as it would be alone (epic `data` I96):
   *   the whole has no one datatype, so the date went through raw, and a table reading it broke
   * - a property read by a name held in a variable, `{the row's (prop) property}`, whose kind only the run knows,
   *   or a property of a thing's type, `{its job}`:  `core.propertyShown()` (epic `data-explorer` I15, I17) --
   *   a date in words, a record by its name, and a link loaded by an id its id, drawn as a link, reading no job
   * - Also a table cell's `value={...}` (`SpellJSX`):  what it shows is drawn as `{...}` is.
   */
  static shownAST(match: P.AnyMatch, expression: P.Match | undefined, value: P.ASTExpression): P.ASTExpression {
    const shown = SpellJSXExpression.propertyShownAST(match, expression, value)
    if (shown) return shown
    if (value instanceof P.ASTTernaryExpression) {
      const { condition, trueValue, falseValue } = value
      return new P.ASTTernaryExpression(value.match, {
        condition,
        trueValue: SpellJSXExpression.shownAST(match, trueValue.match as P.Match, trueValue),
        falseValue: SpellJSXExpression.shownAST(match, falseValue.match as P.Match, falseValue)
      })
    }
    if (expression?.datatype === "date") {
      return new P.ASTCoreMethodInvocation(match, { methodName: "dateShown", args: [value] })
    }
    return SP.shownMeasureAST(expression, value)
  }

  /**
   * `value` as `core.propertyShown(owner, name)`, when it's a property read a drawing shows that way (`shownAST()`):
   * `core.propertyNamed(row, prop)`, or a read of a property whose type is a record's (a thing, not a view);  else `undefined`.
   */
  private static propertyShownAST(
    match: P.AnyMatch,
    expression: P.Match | undefined,
    written: P.ASTExpression
  ): P.ASTExpression | undefined {
    let value = written
    while (value instanceof P.ASTParenthesizedExpression) value = value.expression
    const shown = (args: P.ASTExpression[]) =>
      new P.ASTCoreMethodInvocation(match, { methodName: "propertyShown", args })
    if (value instanceof P.ASTCoreMethodInvocation && value.methodName === PROPERTY_NAMED)
      return shown(value.args.args ?? [])
    const datatype = expression?.datatype
    if (!(value instanceof P.ASTPropertyExpression) || typeof datatype !== "string") return undefined
    // a record's type:  a thing, not a view, which draws itself
    const type = P.itemTypeOf(datatype) ? undefined : expression!.scope.getType(datatype)
    if (!type?.isA(THING) || type.isA(VIEW)) return undefined
    return shown([value.object, new P.ASTStringLiteral(match, { value: value.property.value, quote: '"' })])
  }
}

/** The core method a property read by a name held in a variable compiles to (`PropertyNamedRead`). */
const PROPERTY_NAMED = "propertyNamed"

/** The built-in types a record's type is built on, and one that draws itself. */
const THING = "thing"
const VIEW = "view"
