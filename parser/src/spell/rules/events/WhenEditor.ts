import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import type { EditorEventName } from "spell/parser/spell/EditorWords"
import { Wording } from "spell/parser/spell/rules/expressions"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { On } from "./On"

/**
 * `when_editor` rule:  steps to run when the Spell editor does something, so a tour or an app can wait for it
 * (epic `language` P71).
 * - e.g. `when entering edit mode`, `when inspecting the stock`, `when showing the editor inspector`,
 *   `after compiling the app`, `when inspecting starts`;  Spanish `al entrar en el modo de edición`
 * - The words are the command's, as "-ing", after `when` or `after`:  both run once the editor has done it.
 *   - `toggle` sends the event for what it did:  `when showing ...` or `when hiding ...`.
 * - Every event is in the language's ONE list of them, `SP.EDITOR_EVENTS`.
 * - Each registration is `specialize()`d with its event, and the group saying what it's about (`about`, if any):
 *   a word rule's meaning (`edit`), a file's name, or a thing, asked each time (`when inspecting the stock`).
 * - Compiles to `core.whenEditor("entering", () => ..., "edit")`:  only inside the editor;  stopped with the program.
 * - At a file's top, not in a type's outline.
 * - An app's own action of the same words wins (`after compiling the app` beside its own `to compile the app`):
 *   its after hook, as before these words came.
 */
export class WhenEditor extends On {
  @proto static priority = Priority.mostSpecific
  /** What `specialize()` takes:  see the class. */
  declare static readonly SpecializeWith: { event: EditorEventName; about?: string }
  @proto static event = ""
  @proto static about = ""

  /** Not in an outline;  not an app's own after hook of the same words. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    if (P.SubjectScope.of(scope)) return undefined
    const match = super.parse(scope, tokens)
    if (!match || WhenEditor.isAppHook(scope, tokens)) return undefined
    return match
  }

  /** Its scope's name:  the event's. */
  ownEventName(_match: P.MatchFor<On>): string {
    return `editor-${this.event}`
  }

  /** `core.whenEditor("entering", () => ..., "edit")`. */
  getAST(match: P.MatchFor<this>) {
    const on = super.getAST(match) as P.ASTCoreMethodInvocation
    const steps = on.args.args?.[1] ?? new P.ASTMethodDefinition(match, { inline: true })
    const args: P.ASTExpression[] = [new P.ASTStringLiteral(match, { value: this.event, quote: '"' }), steps]
    const about = this.about ? (match.groups as Record<string, P.Match | undefined>)[this.about] : undefined
    if (about) args.push(WhenEditor.aboutOf(about))
    return new P.ASTCoreMethodInvocation(match, { methodName: "whenEditor", args })
  }

  /** What the line is about:  a word rule's meaning, a thing (asked each time), or a text's value. */
  private static aboutOf(about: P.Match): P.ASTExpression {
    const meaning = Wording.meaningOf(about)
    if (meaning !== undefined) return new P.ASTStringLiteral(about, { value: meaning, quote: '"' })
    const value = P.asAST<P.ASTExpression>(about.AST)
    if (value instanceof P.ASTStringLiteral) return value
    return new P.ASTMethodDefinition(about, { inline: true, body: value })
  }

  /** Do `tokens` read as an after hook of the app's own action (`after_hook`), not refused? */
  private static isAppHook(scope: P.Scope, tokens: P.Token[]): boolean {
    const hook = scope.parser?.rules.after_hook
    const match = hook?.parse(scope, tokens)
    return !!match && match.rule.name !== "parse_error"
  }
}

/** Declared, so a `specialize()`d instance reads its own. */
export interface WhenEditor {
  event: EditorEventName
  about: string
}
