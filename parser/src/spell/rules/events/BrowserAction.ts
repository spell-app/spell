import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { Priority } from "spell/parser/spell/rules/rules.types"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"

/**
 * `browser_action` rule:  ask the browser to do something for the program (epic `solid-2-final` P35, Q41):
 * - `go full screen`, `exit full screen`:  `core.screen.goFullScreen()`
 * - `copy its link to the clipboard`:  `core.copyToClipboard(this.link)`
 * - `save the report as a file named "parts.csv"`:  a download the page made, `core.saveAsFile(report, "parts.csv")`,
 *   its name in `title`
 * - `share the recipe's link titled "Soup"`:  the device's own Share menu, `core.share(recipe.link, "Soup")`
 * - `send a system notification "Timer done"`:  `core.sendSystemNotification("Timer done")`, seen even when the
 *   program's tab is hidden;  NOT `notify`, which shows a notice inside the program
 * - The camera and microphone (Q42):
 *   - `use the front camera`, `use the back camera`:  `core.camera.use("front")`, its way said by `arg`
 *   - `use the camera "FaceTime HD"`:  `core.camera.useNamed("FaceTime HD")`
 *   - `show the camera`:  its live picture in a window over the program, `core.camera.show()`
 *   - `set the microphone to "AirPods"`:  `core.microphone.useNamed("AirPods")`
 *   - `stop recording`:  `core.microphone.stopRecording()`
 * - The browser lets a page do the first three only as the person clicks or presses a key:  an action they started.
 * - None waits, and none throws:  a browser that says no is said on the console (the core's `browser.ts`).
 * - Each is its own registration, `specialize()`d with its core method (`method`), on `core.screen` (or `camera`,
 *   `microphone`) when `of` says, handed `arg` first when it says one.
 * - A program's own wins:
 *   - its action of the same words, for those that start with a word programs use for their own (`use`):
 *     `priority`, `Priority.overridable`
 *   - its own variable named `yieldsTo` (`set the microphone to ...` beside a program's own `microphone`):
 *     the line is the program's own, not this
 */
export class BrowserAction extends SpellStatement<"value?|title?"> {
  @proto static alias = "statement"
  /** What `specialize()` takes:  the core's method, and what it's on. */
  declare static readonly SpecializeWith: {
    method: string
    of?: string
    arg?: string
    priority?: number
    yieldsTo?: string
  }
  @proto static method = "copyToClipboard"
  @proto static of = ""
  @proto static arg = ""
  @proto static yieldsTo = ""
  @proto static priority = Priority.normal

  /** Not a line about the program's own variable named `yieldsTo`:  see the class. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    if (this.yieldsTo && scope.variables?.get(this.yieldsTo)) return undefined
    return super.parse(scope, tokens)
  }

  getAST(match: P.MatchFor<this>) {
    const { value, title } = match.groups
    const args = [value, title].filter((group) => !!group).map((group) => P.asAST<P.ASTExpression>(group!.AST))
    if (this.arg) args.unshift(new P.ASTQuotedExpression(match, this.arg))
    if (!this.of) return new P.ASTCoreMethodInvocation(match, { methodName: this.method, args })
    const owner = new P.ASTPropertyExpression(match, { object: new P.ASTCoreExpression(match), property: this.of })
    return new P.ASTScopedMethodInvocation(match, { thing: owner, methodName: this.method, args })
  }
}

/** Declared, so a `specialize()`d instance reads its own. */
export interface BrowserAction {
  method: string
  of: string
  arg: string
  yieldsTo: string
}
