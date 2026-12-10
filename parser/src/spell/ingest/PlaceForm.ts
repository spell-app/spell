/**
 * A place's Spell file moved into the form where each type carries its own address (epic `data` P67, Q147):
 * `spell place update <file> --form-only`.  It asks no server.
 * - The same moves as Spell's old form `type-address` (`SP.OldForms`, `SP.TypeLineMoves`):  the language server's
 *   "Fix it" and `spell upgrade` make them too.
 * - Then an action whose name is only its address's last word (`to bom an item is at ".../{id}/bom"`), which ingest
 *   wrote before, is marked `// CHECK ME` above it, with what it likely should be:  a read (its description says
 *   `GET`) a line of its type's, `its bom is loaded from "..."`;  a write named with a plural (`to items an order`),
 *   a verb of its own.  A write named like a verb (`to extend a reservation`) is left alone, unless its line sends
 *   another method than its description says (`to upload a file is at "..."`, a `POST`, for a `PATCH`):  marked with
 *   the line likely meant, `to upload a file, patch to "..."`, as `spell place update` would write it.
 *   - Marked, never changed:  the move keeps what the program does exactly as it was.
 * - Checked:  the file is compiled before and after, and each place it declares, and each type's `savedIn`, must come
 *   out the same, or it throws `IngestStopped` and nothing's written.
 * - Plain text in and out:  the command reads and writes the files (the cli's `placeIngest.ts`).
 */
import JSON5 from "json5"

import { SP } from "spell/parser/spell"
import { parseSpellProject } from "spell/parser/spell/test/parseSpellProject"
import { CHECK_ME, IngestStopped } from "./ingest.types"

export { CHECK_ME }

/** The Spell before the old forms were errors:  the file as it was, compiled as it was (`SP.OldForms.spellVersion`). */
const SPELL_BEFORE = "0.9.0"

/** An action's line:  `to bom an arena item is at "/items/{id}/bom"`, its name, the words saying its method, its address. */
const ACTION_LINE = /^(\s*)to (\S+) (?:an? )?(.+?)( is at|,? ?post to|,? ?put to|,? ?patch to|,? ?delete at) "([^"]*)"/

/** The words saying each web method in an action's line, besides a `POST`'s `is at`. */
const METHOD_WORDS: Readonly<Record<string, string>> = { PUT: "put to", PATCH: "patch to", DELETE: "delete at" }

/** The web method an action line's words say:  `is at` and `post to`, a `POST`. */
function methodSaid(words: string): string {
  return /put/.test(words) ? "PUT" : /patch/.test(words) ? "PATCH" : /delete/.test(words) ? "DELETE" : "POST"
}

/** What moving a file did. */
export type PlaceFormMove = {
  /** The file now. */
  text: string
  /** How many lines moved into a type's block. */
  moved: number
  /** The lines marked `// CHECK ME`, as they read now. */
  checkMe: string[]
  /** Each place and type's `savedIn` the file compiles to:  the same before and after. */
  places: string[]
}

export class PlaceForm {
  /**
   * `text`, the file at `path`, moved into the new form, checked to compile to the same places.
   * - `methods`:  each action's web method, by its name, as the place's description says (`GET` ...):  an action
   *   named for its address's last word is then marked as a read or a write.
   * - throws `IngestStopped`, naming what differs, when a place compiles differently, or the moved file has errors
   *   the old one didn't
   */
  static moved(text: string, path: string, methods: Record<string, string> = {}): PlaceFormMove {
    const before = PlaceForm.compiled(text, path, SPELL_BEFORE)
    const uses = SP.OldForms.uses({ match: before.match, parseText: text } as never).filter(
      (use) => use.form.id === "type-address"
    )
    const upgraded = SP.OldForms.upgraded(text, uses)
    const { text: marked, checkMe } = PlaceForm.marked(upgraded, methods)
    const after = PlaceForm.compiled(marked, path)
    // as each says it, wherever its line is now:  `3:12 ...` moves with the lines
    const said = (error: string) => error.replace(/^\d+:\d+\s+/, "")
    const newErrors = after.errors.filter((error) => !before.errors.map(said).includes(said(error)))
    if (newErrors.length) throw new IngestStopped(`moved, ${path} doesn't compile:\n${newErrors.join("\n")}`)
    const differ = before.places.filter((place, index) => place !== after.places[index])
    if (differ.length || before.places.length !== after.places.length) {
      const now = after.places.filter((place) => !before.places.includes(place))
      throw new IngestStopped(
        `moved, ${path} would do something else, so nothing was written.  Was:\n${differ.join("\n")}\n\nWould be:\n${now.join("\n")}`
      )
    }
    return { text: marked, moved: uses.length, checkMe, places: after.places }
  }

  /**
   * `text` with each action named for its address's last word marked `// CHECK ME` on the line above it,
   * saying what it likely should be.  Already marked:  left alone.
   */
  static marked(text: string, methods: Record<string, string>): { text: string; checkMe: string[] } {
    const lines = text.split("\n")
    const checkMe: string[] = []
    for (let at = 0; at < lines.length; at++) {
      const action = ACTION_LINE.exec(lines[at]!)
      if (!action) continue
      const [, indent, verb, type, words, address] = action as unknown as [
        string,
        string,
        string,
        string,
        string,
        string
      ]
      const last =
        address
          .replace(/[?#].*$|\/$/, "")
          .split("/")
          .filter(Boolean)
          .at(-1) ?? ""
      if (!last || !sameWord(last, verb)) continue
      if (lines[at - 1]?.trim().startsWith(CHECK_ME)) continue
      const method = (methods[verb] ?? methods[camelWord(verb)] ?? "").toUpperCase()
      // a write whose line sends another method than its description says:  `is at`, a `POST`, for a `PATCH`
      const said = methodSaid(words)
      const sendsOther = method !== "" && method !== "GET" && method !== said
      // a read is never an action;  a write named with a plural (`to items an order`) has no verb
      if (method !== "GET" && !/[^s]s$/i.test(verb) && !sendsOther) continue
      const saying = METHOD_WORDS[method] ? `, ${METHOD_WORDS[method]}` : " is at"
      const why =
        method === "GET"
          ? `a read, named for its address's last word:  likely its ${last.replace(/[-_]/g, " ")} ${/s$/.test(last) ? "are" : "is"} loaded from "${address}"`
          : /[^s]s$/i.test(verb)
            ? `named for its address's last word, not what it does:  give it a verb, to ... ${type}`
            : `its description says ${method}, but this line sends a ${said}:  likely ${lines[at]!.trim().replace(words, saying)}`
      const mark = `${indent}${CHECK_ME}:  ${why}`
      lines.splice(at, 0, mark)
      checkMe.push(`${mark.trim()}\n${lines[at + 1]!.trim()}`)
      at++
    }
    return { text: lines.join("\n"), checkMe }
  }

  /**
   * What compiled code `code` says of its places, each as plain data with its keys in order, whatever order its
   * lines said them in:  each `core.place()`'s description, then each type's `savedIn`.
   * - Plain data:  so a type's lines gathered by its place, in another order than the place's lines were, compare the same.
   */
  static placesIn(code: string): string[] {
    const places = [...code.matchAll(/core\.place\(new (\w+)\(\), /g)].map(
      (found) => `${found[1]} ${plainData(literalAt(code, found.index + found[0].length))}`
    )
    const savedIn = [...code.matchAll(/export class (\w+)[^\n]*\n\s+static savedIn = /g)].map(
      (found) => `${found[1]}.savedIn ${plainData(literalAt(code, found.index + found[0].length))}`
    )
    return [...places.sort(), ...savedIn.sort()]
  }

  /**
   * `text` compiled alone, as `path`, at Spell `version` (default this one):  its errors, its parse, and each
   * `core.place()` and type's `savedIn` it compiles to.
   */
  private static compiled(
    text: string,
    path: string,
    version = SP.OldForms.spellVersion
  ): { errors: string[]; places: string[]; match: unknown } {
    const was = SP.OldForms.spellVersion
    SP.OldForms.spellVersion = version
    try {
      const name = path.slice(path.lastIndexOf("/") + 1)
      const file = parseSpellProject([{ path: `/${name}`, contents: text }]).files[0]!
      return { errors: file.errors as string[], places: PlaceForm.placesIn(`${file.compiled}`), match: file.match }
    } finally {
      SP.OldForms.spellVersion = was
    }
  }
}

/** Are `word` (an address's) and `verb` (an action's name) the same word, whatever their case and dashes? */
function sameWord(word: string, verb: string): boolean {
  const squashed = (each: string) => each.toLowerCase().replace(/[^a-z0-9]/g, "")
  return squashed(word) === squashed(verb)
}

/** `bill-of-materials` as compiled code names it:  `billOfMaterials`. */
function camelWord(words: string): string {
  return words.replace(/[-_ ]+(\w)/g, (_all, letter: string) => letter.toUpperCase())
}

/** A compiled object literal of plain data, `{ at: "/posts" }`, as JSON with its keys in order. */
function plainData(literal: string): string {
  // a compiled place's description is plain data:  numbers, text, lists, records, keys bare as JSON5 has them
  const value = JSON5.parse(literal) as unknown
  return JSON.stringify(sortedKeys(value))
}

/** `value` with every record's keys in order. */
function sortedKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortedKeys)
  if (!value || typeof value !== "object") return value
  return Object.fromEntries(
    Object.entries(value)
      .sort(([one], [other]) => one.localeCompare(other))
      .map(([key, each]) => [key, sortedKeys(each)])
  )
}

/** The object literal starting at `start` in `code`, to its closing brace:  braces in its strings skipped. */
function literalAt(code: string, start: number): string {
  let depth = 0
  let quote: string | undefined
  for (let at = start; at < code.length; at++) {
    const char = code[at]!
    if (quote) {
      if (char === "\\") at++
      else if (char === quote) quote = undefined
    } else if (char === '"' || char === "'" || char === "`") quote = char
    else if (char === "{" || char === "[") depth++
    else if ((char === "}" || char === "]") && --depth === 0) return code.slice(start, at + 1)
  }
  return code.slice(start)
}
