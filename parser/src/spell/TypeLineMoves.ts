/**
 * A typed list's line written in its place's block, the old way, and how to move it into its type's own block
 * (epic `data` P67, r11;  Q144):  `posts live at "/posts"` under the server becomes `it is loaded from "/posts"` in
 * `a "post" is a thing`.
 *
 *   ```text
 *   jsonplaceholder is a web server at "..."        jsonplaceholder is a web server at "..."
 *   	posts live at "/posts"                  =>    a "post" is a thing
 *   a "post" is a thing                              	it is loaded from "/posts"
 *   	its "title" is text                           	its "title" is text
 *   ```
 *
 * - The lines one step in under it (its own settings, an action's inputs) move with it:  a list's settings to the
 *   type's own level, the rest one step in under its new line.
 * - The `//` notes just above it move with it, so a `// By hand ...` stays with its line.
 * - Its address goes first in the type's block;  every other line after the block's last.
 * - A list under each thing, whose property line the type has (`its "comments" is a list of comments`):  that line
 *   takes the address, `its "comments" is a list of comments, loaded from "..."` (Q145's one-line form).
 * - The type's block not in this file:  no edits, and the message still says where it goes.
 * - Plain text in, plain edits out:  what `SP.OldForms` hands the language server's fix, `spell upgrade` and
 *   `spell place update --form-only`.  Static and instance-free on purpose.
 */

import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"

/** An edit of a file's text:  `start` to `end` replaced by `newText`, offsets from 0. */
export type TypeLineEdit = { start: number; end: number; newText: string }

/** Where an old line goes, as the rule that read it worked out:  `SP.OldForms`' `data.move`. */
export type TypeLineMove = {
  /** The type's words, as its block's first line says them:  `post`, `jsonplaceholder user`. */
  typeWords: string
  /** The line to write in its block:  `it is loaded from "/posts"`. */
  line: string
  /** Its address, the type's first line:  else after the block's last. */
  isAddress?: boolean
  /** Do the lines under it move to the type's own level (a list's settings), not one step in under the new line? */
  nestedToTypeLevel?: boolean
  /**
   * A list under each thing:  the property holding it, as its line names it, `"comments"`;
   * its line in the block takes the address instead, when the block has it.
   */
  property?: string
  /** What that line takes after a comma, to say its address:  `loaded from "/posts/{id}/comments"`. */
  suffix?: string
  /**
   * A list under each thing whose things are a type of their own, saved in the same place (Q159):  the line that
   * type's block takes, `it is loaded from "{path}"`, and the brace naming the owner's id, `{netlist's id}`
   * (Spanish's `{identificador de netlist}`, Q160), which takes its path's first brace:
   * `"/netlists/{netlist's id}/revisions"`;  the type is the one the owner's property line names.
   * - Taken only when its block is in the file, says it lives in the place, and has no address of its own there:
   *   else the owner's property line takes the address, as above.
   */
  ownType?: {
    line: string
    ownerId: string
    /** The file's language (`en`, `es`):  how the property line's type words go singular. */
    lang: string
  }
}

/** A line's indent and the rest. */
const INDENT = /^[ \t]*/

export class TypeLineMoves {
  /**
   * The edits moving the old line at `start` (its first character) in `text` into its type's block, as `move` says.
   * - None when the type's block isn't in `text`.
   */
  static moved(text: string, start: number, move: TypeLineMove): TypeLineEdit[] {
    const lines = linesOf(text)
    const index = lines.findIndex((line) => line.start <= start && start <= line.end)
    if (index < 0) return []
    const old = lines[index]!
    const oldIndent = indentOf(old.text)
    // the lines one step in under it
    let last = index
    while (last + 1 < lines.length && isUnder(lines[last + 1]!.text, oldIndent)) last++
    // the notes just above it, at its indent
    let first = index
    while (first > 0 && isNote(lines[first - 1]!.text, oldIndent)) first--
    const header = findHeader(lines, move.typeWords)
    if (header < 0 || (header >= first && header <= last)) return []
    // a block written with bullets, `- it lives in ...`, takes its new lines with one too
    const blockIndent = blockIndentOf(lines, header)
    // a block written with bullets, `- it lives in ...`, takes its new lines with one too
    const bullet = isBulleted(lines, header) ? "- " : ""
    const step = blockIndent.slice(indentOf(lines[header]!.text).length) || "\t"
    const notes = lines.slice(first, index).map((line) => blockIndent + line.text.trimStart())
    // each line under it, as it sits under its line:  one step in, and any further
    const relatives = lines
      .slice(index + 1, last + 1)
      .map((line) => line.text.slice(oldIndent.length).replace(/^[ \t]/, ""))
    const bulleted = (each: string) => (each.startsWith("- ") || each.startsWith("//") ? each : bullet + each)
    const nested = relatives.map((each) =>
      move.nestedToTypeLevel ? blockIndent + bulleted(each) : blockIndent + step + each
    )
    const removal: TypeLineEdit = { start: lines[first]!.start, end: lines[last]!.next, newText: "" }
    // a list under each thing, whose property line is in the block:  that line takes the address
    const propertyLine = move.property ? findPropertyLine(lines, header, move.property) : -1
    // a list under each thing whose things are a type of their own:  that type's block takes the address (Q159)
    const own = propertyLine >= 0 && move.ownType ? ownTypeOf(lines, propertyLine, move.ownType.lang) : undefined
    if (own && own.header !== header && hasNoAddress(lines, own.header, own.plural)) {
      const ownIndent = blockIndentOf(lines, own.header)
      const path = move.suffix?.match(/"([^"]*)"\s*$/)?.[1] ?? ""
      const braced = path.replace(/\{[^{}/]*\}/, () => move.ownType!.ownerId)
      const line = move.ownType!.line.replace("{path}", braced)
      const written = [...notes.map((note) => ownIndent + note.trimStart()), ownIndent + line]
      return [removal, ...addressEdits(lines, own.header, [...written, ...relatives.map((each) => ownIndent + each)])]
    }
    if (propertyLine >= 0) {
      const line = lines[propertyLine]!
      const indent = indentOf(line.text)
      const said = `${line.text.replace(/\s+$/, "")}, ${move.suffix ?? ""}`
      const newText = [
        ...notes.map((note) => indent + note.trimStart()),
        said,
        ...relatives.map((each) => indent + step + each)
      ]
      return [removal, { start: line.start, end: line.end, newText: newText.join("\n") }]
    }
    const written = [...notes, blockIndent + bullet + move.line, ...nested]
    if (move.isAddress) return [removal, ...addressEdits(lines, header, written)]
    const end = blockEndOf(lines, header)
    const at = lines[end]!.end
    return [removal, { start: at, end: at, newText: `\n${written.join("\n")}` }]
  }
}

/** A line of a text:  its words, and where it starts, ends and the next one starts. */
type TextLine = { text: string; start: number; end: number; next: number }

/** `text`'s lines. */
function linesOf(text: string): TextLine[] {
  const lines: TextLine[] = []
  let start = 0
  for (const each of text.split("\n")) {
    const end = start + each.length
    lines.push({ text: each, start, end, next: Math.min(end + 1, text.length) })
    start = end + 1
  }
  return lines
}

/** `line`'s indent. */
function indentOf(line: string): string {
  return INDENT.exec(line)![0]
}

/** Is `line` one step or more in under a line at `indent`, or blank inside it? */
function isUnder(line: string, indent: string): boolean {
  return line.trim() !== "" && indentOf(line).length > indent.length
}

/** Is `line` a `//` note at `indent`? */
function isNote(line: string, indent: string): boolean {
  return indentOf(line) === indent && line.trimStart().startsWith("//")
}

/**
 * The line starting the block of the type `typeWords` names:  `a "post" is a thing`, `an issue is a thing`,
 * Spanish's `un "usuario" es una cosa`.  `-1` when there's none.
 */
function findHeader(lines: TextLine[], typeWords: string): number {
  const words = typeWords
    .trim()
    .split(/[\s_-]+/)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("[\\s_-]+")
  const header = new RegExp(`^(?:a|an|un|una)\\s+"?${words}"?\\s+(?:is|es)\\s+(?:a|an|un|una)\\b`, "iu")
  return lines.findIndex((line) => header.test(line.text))
}

/** The indent of the lines in the block starting at `header`:  its first indented line's, else one tab in. */
function blockIndentOf(lines: TextLine[], header: number): string {
  const headerIndent = indentOf(lines[header]!.text)
  for (let index = header + 1; index < lines.length; index++) {
    const { text } = lines[index]!
    if (text.trim() === "") continue
    return isUnder(text, headerIndent) ? indentOf(text) : `${headerIndent}\t`
  }
  return `${headerIndent}\t`
}

/** The last line of the block starting at `header`. */
function blockEndOf(lines: TextLine[], header: number): number {
  const headerIndent = indentOf(lines[header]!.text)
  let end = header
  for (let index = header + 1; index < lines.length; index++) {
    const { text } = lines[index]!
    if (text.trim() === "") continue
    if (!isUnder(text, headerIndent)) break
    end = index
  }
  return end
}

/** The line in the block at `header` declaring its property `property` (`"comments"`):  `-1` for none. */
function findPropertyLine(lines: TextLine[], header: number, property: string): number {
  const end = blockEndOf(lines, header)
  const quoted = property.replace(/^"|"$/g, "")
  const declared = new RegExp(
    `^\\s*(?:its|sus?)\\s+"?${quoted.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"?\\s+(?:is|are|es|son)\\b`,
    "iu"
  )
  for (let index = header + 1; index <= end; index++) if (declared.test(lines[index]!.text)) return index
  return -1
}

/** A type's line saying which place it lives in, `it lives in work`, Spanish's `vive en ...`. */
const LIVES_IN = /^\s*(?:- )?(?:it\s+)?(?:lives|is saved) in\b|^\s*(?:- )?(?:vive|se guarda) en\b/iu

/** The line in the block at `header` saying which place it lives in:  `-1` for none. */
function findLivesIn(lines: TextLine[], header: number): number {
  const end = blockEndOf(lines, header)
  for (let index = header + 1; index <= end; index++) if (LIVES_IN.test(lines[index]!.text)) return index
  return -1
}

/**
 * The edits writing `written`, a type's address and its settings, first in the block at `header`:  after its
 * description (its first `--` lines);  its `it lives in ...` goes, as it says nothing more now (Q154).
 */
function addressEdits(lines: TextLine[], header: number, written: string[]): TypeLineEdit[] {
  let after = header
  while (after + 1 < lines.length && lines[after + 1]!.text.trimStart().startsWith("--")) after++
  const at = lines[after]!.next
  const livesIn = findLivesIn(lines, header)
  const gone = livesIn < 0 ? [] : [{ start: lines[livesIn]!.start, end: lines[livesIn]!.next, newText: "" }]
  return [{ start: at, end: at, newText: `${written.join("\n")}\n` }, ...gone]
}

/**
 * Does the type whose block is at `header` live in a place (its `it lives in ...`), with no address of its own:
 * none in its block, and no `<plural> live at` / `are found at` line anywhere?
 */
function hasNoAddress(lines: TextLine[], header: number, plural: string): boolean {
  if (findLivesIn(lines, header) < 0) return false
  const end = blockEndOf(lines, header)
  for (let index = header + 1; index <= end; index++)
    if (/\bloaded from\b|\bse carga desde\b/i.test(lines[index]!.text)) return false
  const words = plural.trim().split(/\s+/).join("\\s+")
  const listed = new RegExp(`^\\s*${words}\\s+(?:live at|are found at|están en|se encuentran en)\\b`, "iu")
  return !lines.some((line) => listed.test(line.text))
}

/**
 * The type the property line at `at` holds a list of, `its "revisions" is a list of netlist revisions`, Spanish's
 * `sus "revisiones" es una lista de revisiones de netlist`:  its block's first line, and its words plural.
 * `undefined` for a list of plain values, or a type whose block isn't here.
 * - `lang`:  the file's language, whose inflector makes its words singular (English's last word, Spanish's first).
 */
function ownTypeOf(lines: TextLine[], at: number, lang: string): { header: number; plural: string } | undefined {
  const plural = /\b(?:is an? list of|es una lista de) ([^,"]+?)\s*(?:,|$)/iu.exec(lines[at]!.text)?.[1]
  if (!plural) return undefined
  const singular = P.Inflector.using(SP.Language.for(lang).inflector, () => P.singularize(plural.trim()))
  const header = findHeader(lines, singular)
  return header < 0 ? undefined : { header, plural }
}

/** Are the lines of the block at `header` written with bullets, `- its "title" is text`? */
function isBulleted(lines: TextLine[], header: number): boolean {
  const first = lines.slice(header + 1).find((line) => line.text.trim() !== "")
  return !!first && isUnder(first.text, indentOf(lines[header]!.text)) && first.text.trimStart().startsWith("- ")
}
