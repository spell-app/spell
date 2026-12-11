import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import type { EditorCommandName } from "spell/parser/spell/EditorWords"
import { Wording } from "spell/parser/spell/rules/expressions"
import { Priority } from "spell/parser/spell/rules/rules.types"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"

/**
 * `drive_editor` rule:  ask the Spell editor to do something, so a button, a help page or a tour can drive it
 * (epic `language` P71).
 * - e.g. `switch the editor to edit mode`, `show the editor inspector`, `inspect the stock`, `open "Card.spell"`;
 *   Spanish `cambia el editor al modo de edición`, `muestra el inspector del editor`
 * - Every word is in the language's ONE list of them, `SP.EDITOR_COMMANDS`, which says what each does.
 * - "editor" is in every phrase that was "the editor's", "the" optional:  `switch editor to edit mode`,
 *   never bare `switch to edit mode` (Owen, 2026-12-10).
 * - Each registration is `specialize()`d with its command, the groups it hands on (`args`, in order), and any words
 *   its syntax fixed (`fixed`:  `turn on the editor soft wrap` hands `true`).
 *   - A word rule's group hands its meaning (`edit`), a list of things each thing, any other its value.
 * - Compiles to `core.driveEditor("switchTo", "edit")`:  the editor does it, if the page has one (`editorDriving.ts`);
 *   an app's own Spell only for the words that show things, just after a click or a key press.
 * - An app's own reading of the same words wins, as before these words came (`Priority.overridable`):
 *   its action `to start inspecting`, a thing called `inspecting` to `start`, a site's part called "editor home".
 */
export class DriveEditor extends SpellStatement<"mode?|panel?|look?|kind?|way?|things?|thing?|type?|file?|line?|from?|to?|words?|text?|name?"> {
  @proto static alias = "statement"
  @proto static priority = Priority.overridable
  /** What `specialize()` takes:  see the class. */
  declare static readonly SpecializeWith: {
    command: EditorCommandName
    args?: readonly string[]
    fixed?: readonly (string | boolean)[]
  }
  @proto static command = ""
  @proto static args: readonly string[] = []
  @proto static fixed: readonly (string | boolean)[] = []

  getAST(match: P.MatchFor<this>) {
    const args: P.ASTExpression[] = [DriveEditor.quoted(match, this.command)]
    for (const value of this.fixed) {
      args.push(typeof value === "boolean" ? new P.ASTBooleanLiteral(match, value) : DriveEditor.quoted(match, value))
    }
    const groups = match.groups as Record<string, P.Match | undefined>
    for (const name of this.args) {
      const group = groups[name]
      if (group) args.push(...DriveEditor.argsOf(group))
    }
    return new P.ASTCoreMethodInvocation(match, { methodName: "driveEditor", args })
  }

  /** What `group` hands the editor:  a word rule's meaning, each of a list's things, else its value. */
  static argsOf(group: P.Match): P.ASTExpression[] {
    const meaning = Wording.meaningOf(group)
    if (meaning !== undefined) return [DriveEditor.quoted(group, meaning)]
    if (group.rule instanceof P.Repeat) {
      return group.items.map((item) =>
        P.asAST<P.ASTExpression>(((item.groups.thing as P.Match | undefined) ?? item).AST)
      )
    }
    return [P.asAST<P.ASTExpression>(group.AST)]
  }

  /** `value` as a quoted text, `"edit"`. */
  static quoted(match: P.AnyMatch, value: string): P.ASTStringLiteral {
    return new P.ASTStringLiteral(match, { value, quote: '"' })
  }
}

/** Declared, so a `specialize()`d instance reads its own. */
export interface DriveEditor {
  command: EditorCommandName
  args: readonly string[]
  fixed: readonly (string | boolean)[]
}
