/**
 * A type whose data has a `type` or an `id` of its own keeps it, as written (epic `data` P54):
 * a NetBox cable's `"type": "cat6"`, a PokéAPI pokemon's `"id": 25`.
 * - Owen:  "the collection thing wins for `type` or `id`, and we can say `spell type` or `spell id` if we need to distinguish".
 * - `its type` and `its id` then read the field;  `its spell type` and `its spell id` always read Spell's own.
 * - A type that declares neither reads Spell's with the plain words, as before.
 */
import { describe, expect, test } from "vite-plus/test"

import { parseSpellProject, runSpell } from "spell/parser/spell/test"

/** A cable, its data's own `type` with choices and `id`;  a plain note, with neither. */
const LINES = [
  `a "cable" is a thing`,
  `\tits "type" is one of cat3, cat6, usb`,
  `\tits "id" is a number`,
  `\tits "label" is text`,
  `a "note" is a thing`,
  `\tits "label" is text`,
  `cable = a new cable with type = "cat6", id = 25, label = "uplink"`,
  `note = a new note`,
  `its_type = the type of the cable`,
  `its_spell_type = the spell type of the cable`,
  `its_id = the id of the cable`,
  `notes_type = the type of the note`,
  `set the spell id of the note to "n1"`,
  `notes_id = the id of the note`
]

describe("a field named type or id", () => {
  test("its own field, read and set as written;  Spell's own by `spell type` and `spell id`", () => {
    const run = runSpell(LINES)
    const { cable, its_type, its_spell_type, its_id, notes_type, notes_id } = run(
      "cable, its_type, its_spell_type, its_id, notes_type, notes_id"
    )
    expect({ its_type, its_spell_type, its_id }).toEqual({ its_type: "cat6", its_spell_type: "Cable", its_id: 25 })
    // its own id beside Spell's:  Spell's is still made up, and saved by
    expect((cable as { id: string }).id).toMatch(/^cable-/)
    expect({ notes_type, notes_id }).toEqual({ notes_type: "Note", notes_id: "n1" })
  })

  test("a choice of values reads (epic `data` I134), and the field is the place's by the name it was written with", () => {
    const { files } = parseSpellProject([{ path: "/Test.spell", contents: LINES.slice(0, 4).join("\n") }])
    const [{ compiled, errors }] = files
    expect(errors).toEqual([])
    expect(compiled).toContain(`this.declareProp("type", { oneOf: Cable.Types })`)
    expect(compiled).toContain(`this.declareProp("idField", { type: "number", storedAs: "id" })`)
  })
})
