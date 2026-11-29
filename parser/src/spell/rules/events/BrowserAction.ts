import { proto } from "spell/util"
import { P } from "spell/parser/parser"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"

/**
 * `browser_action` rule:  ask the browser to do something for the program (epic `solid-2-final` P35, Q41):
 * - `go full screen`, `exit full screen`:  `core.screen.goFullScreen()`
 * - `copy its link to the clipboard`:  `core.copyToClipboard(this.link)`
 * - `share the recipe's link titled "Soup"`:  the device's own Share menu, `core.share(recipe.link, "Soup")`
 * - `send a system notification "Timer done"`:  `core.sendSystemNotification("Timer done")`, seen even when the
 *   program's tab is hidden;  NOT `notify`, which shows a notice inside the program
 * - The browser lets a page do the first three only as the person clicks or presses a key:  an action they started.
 * - None waits, and none throws:  a browser that says no is said on the console (the core's `browser.ts`).
 * - Each is its own registration, `specialize()`d with its core method (`method`), on `core.screen` when `of` says.
 */
export class BrowserAction extends SpellStatement<"value?|title?"> {
  @proto static alias = "statement"
  /** What `specialize()` takes:  the core's method, and what it's on. */
  declare static readonly SpecializeWith: { method: string; of?: string }
  @proto static method = "copyToClipboard"
  @proto static of = ""

  getAST(match: P.MatchFor<this>) {
    const { value, title } = match.groups
    const args = [value, title].filter((group) => !!group).map((group) => P.asAST<P.ASTExpression>(group!.AST))
    if (!this.of) return new P.ASTCoreMethodInvocation(match, { methodName: this.method, args })
    const owner = new P.ASTPropertyExpression(match, { object: new P.ASTCoreExpression(match), property: this.of })
    return new P.ASTScopedMethodInvocation(match, { thing: owner, methodName: this.method, args })
  }
}

/** Declared, so a `specialize()`d instance reads its own. */
export interface BrowserAction {
  method: string
  of: string
}
