/**
 * A project's own type named as one of spell's later built-ins, `a "property" is a thing` (epic `data-explorer` I19):
 * the project's own type, in that project, as before spell built `collection` and `property` in;
 * spell's collection words still reach the built-ins.
 */
import { describe, expect, test } from "vite-plus/test"

import { parseSpellProject } from "spell/parser/spell/test"

/** A project of these files:  each one's errors and compiled code, by its path. */
function compiled(files: Record<string, readonly string[]>) {
  const project = parseSpellProject(
    Object.entries(files).map(([path, lines]) => ({ path, contents: `${lines.join("\n")}\n` }))
  )
  return Object.fromEntries(project.files.map((file) => [file.path, file]))
}

/** A place, and the project's own `property` and `collection`. */
const TYPES = [
  `family cookbook is a web server at "https://api.example.com/v1"`,
  `\trecipes live at "/dishes"`,
  `a "recipe" is a thing`,
  `\tit is saved in family cookbook`,
  `\tits "title" is text`,
  `a "property" is a thing`,
  `\tits "device id" is text`,
  `\tits "value" is a number`,
  `a "collection" is a thing`,
  `\tits "label" is text`,
  `\tits "props" is a list of properties`,
  `a "sensor" is a thing`,
  `\tits "reading" is a property`
]

/** Lines using the project's own types, and spell's collection words, in another file. */
const USES = [
  `"visible properties" is a preference per collection, stored on this device`,
  `\tfor each property in the collection`,
  `\t\tits "visible" is yes or no, with default yes`,
  `a "recipe table" is a view`,
  `\tits "collections" is every collection in family cookbook`,
  `\tits "shown" is the first item in its collections`,
  `\tto draw it`,
  `\t\t<for coll in its collections>`,
  `\t\t\t<for prop in coll's properties>`,
  `\t\t\t\t<text>{its name} {its kind}</text>`,
  `\t\t\t</for>`,
  `\t\t</for>`,
  `\t\t<for prop in every visible property in the shown>`,
  `\t\t\t<text>{its name}</text>`,
  `\t\t</for>`,
  `set gauge to a new property with device id "g1", value 3`,
  `set shelf to a new collection with label "shelf"`,
  `add gauge to shelf's props`,
  `set n to gauge's value + 1`
]

describe("a project's own type named as a built-in (epic `data-explorer` I19)", () => {
  test("declared with properties:  the project's own class, no error", () => {
    const { "/Types.spell": types } = compiled({ "/Types.spell": TYPES })
    expect(types!.errors).toEqual([])
    expect(types!.compiled).toContain(`export class Property extends Thing`)
    expect(types!.compiled).toContain(`static { this.declareProp("deviceId", { type: "text" }) }`)
    expect(types!.compiled).toContain(`export class Collection extends Thing`)
    expect(types!.compiled).toContain(`this.declareProp("props", { itemType: "Property"`)
    expect(types!.compiled).toContain(`this.declareProp("reading", { type: "Property" })`)
  })

  test("its words, in another file:  the project's;  spell's collection words:  the built-ins", () => {
    const files = compiled({ "/Types.spell": TYPES, "/Uses.spell": USES })
    const uses = files["/Uses.spell"]!
    expect(uses.errors).toEqual([])
    expect(uses.compiled).toContain(`new Property({ deviceId: "g1", value: 3 })`)
    expect(uses.compiled).toContain(`new Collection({ label: "shelf" })`)
    expect(uses.compiled).toContain(`gauge.value + 1`)
    expect(uses.compiled).toContain(`await core.collectionsIn("family_cookbook")`)
    expect(uses.compiled).toContain(`coll.properties`)
    expect(uses.compiled).toContain(`prop.kind`)
    expect(uses.compiled).toContain(`core.propertiesWhere(this.shown, "visible", VisibleProperty)`)
    expect(uses.compiled).toContain(`export class VisibleProperty extends Thing`)
  })

  test("used in a file read BEFORE the one declaring it:  still the project's", () => {
    const files = compiled({ "/Uses.spell": USES, "/Types.spell": TYPES })
    expect(files["/Uses.spell"]!.errors).toEqual([])
    expect(files["/Uses.spell"]!.compiled).toContain(`new Property({ deviceId: "g1", value: 3 })`)
    expect(files["/Types.spell"]!.errors).toEqual([])
  })

  test("a project with none of its own:  the words are the built-ins, as ever", () => {
    const { "/Page.spell": page } = compiled({
      "/Page.spell": [
        `family cookbook is a web server at "https://api.example.com/v1"`,
        `\trecipes live at "/dishes"`,
        `a "cookbook page" is a view`,
        `\tits "collection" is a collection`,
        `\tits "rows" is the first 5 things in its collection`,
        `\tto draw it`,
        `\t\t<for prop in its collection's properties>`,
        `\t\t\t<text>{its name}</text>`,
        `\t\t</for>`
      ]
    })
    expect(page!.errors).toEqual([])
    expect(page!.compiled).toContain(`core.collectionType(this.collection)`)
    expect(page!.compiled).toContain(`this.collection.properties`)
    expect(page!.compiled).not.toContain(`Property`)
  })

  test('in Spanish:  `una "propiedad" es una cosa`, the project\'s own', () => {
    const { "/A.es.spell": file } = compiled({
      "/A.es.spell": [
        `una "propiedad" es una cosa`,
        `\tsu "valor" es un número`,
        `poner p a una nueva propiedad con valor 3`
      ]
    })
    expect(file!.errors).toEqual([])
    expect(file!.compiled).toContain(`export class Propiedad extends Thing`)
    expect(file!.compiled).toContain(`new Propiedad({ valor: 3 })`)
  })
})
