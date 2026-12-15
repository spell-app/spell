import { describe, test, expect, onTestFinished, vi } from "vite-plus/test"

import { CalendarSettings } from "spell/util/measures/CalendarSettings"
import { P } from "spell/parser/parser"
import { App, Chart, core, ViewableList, List, Page, Thing, View } from "spell/parser/core"
import { SP } from "spell/parser/spell"

/**
 * `SP.BUILT_IN_TYPE_TABLE` -- spell's built-in types' members, as data.
 * - Pins each member's `readAs` template to something REAL:
 *   a `core` helper, or a javascript property or method of a sample value of its type.
 *   - Reads it off that value, to check it's what the member says.
 * - Pins each `rules` name to a live rule, and each type to the root scope's.
 */
describe("built-in type table", () => {
  test("each type is in the root scope, with the super-type `P.BUILT_IN_TYPES` gives it", () => {
    for (const entry of SP.BUILT_IN_TYPE_TABLE) {
      // a built-in template written in spell:  its type comes from its compiled declarations, NOT `P.BUILT_IN_TYPES`
      const isTemplate = SP.isBuiltInTemplate(entry.name)
      expect(Object.hasOwn(P.BUILT_IN_TYPES, entry.name), entry.name).toBe(!isTemplate)
      if (!isTemplate) expect(entry.superType, entry.name).toBe(P.BUILT_IN_TYPES[entry.name])
      const type = SP.SpellParser.rootScope.types.get(entry.name, "LOCAL_ONLY")
      expect(type, entry.name).toBeDefined()
      expect(type!.superType, entry.name).toBe(entry.superType && P.classCase(entry.superType))
      expect(SP.isBuiltInTypeScope(type)).toBe(true)
    }
  })

  test("each member's `readAs` template reads a REAL `core` helper or javascript member -- of its datatype", () => {
    // a date said as in the US, in 2026:  its short date has no year this year
    CalendarSettings.use({ region: "US" })
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date(2026, 10, 17, 12))
    onTestFinished(() => {
      vi.useRealTimers()
      CalendarSettings.use({})
    })
    const read: string[] = []
    for (const entry of SP.BUILT_IN_TYPE_TABLE) {
      for (const member of entry.members.filter((it) => it.readAs)) {
        const where = `${entry.name}'s ${member.words}:  ${member.readAs}`
        const template = SP.parseReadAsTemplate(member.readAs!)
        expect(template, where).toBeDefined()
        const sample = SAMPLES[entry.name]
        expect(sample, `${where} -- no sample ${entry.name}`).toBeDefined()
        const value = readMember(template!, sample)
        expect(isA(value, member.datatype), `${where} => ${String(value)}`).toBe(true)
        read.push(`${entry.name} ${member.words} => ${JSON.stringify(value)}`)
      }
    }
    expect(read).toMatchInlineSnapshot(`
      [
        "thing type => "Thing"",
        "thing spell type => "Thing"",
        "list type => "List"",
        "list spell type => "List"",
        "list length => 3",
        "list size => 3",
        "viewable list selection => []",
        "text length => 3",
        "text characters => ["A","d","a"]",
        "text letters => ["A","d","a"]",
        "date year => 2026",
        "date years => 2026",
        "date short year => 26",
        "date month => "October"",
        "date short month => "Oct"",
        "date month number => 10",
        "date day => 4",
        "date days => 4",
        "date hour => 14",
        "date hours => 14",
        "date minute => 0",
        "date minutes => 0",
        "date second => 0",
        "date seconds => 0",
        "date week => 40",
        "date weekday => "Sunday"",
        "date day of the week => "Sunday"",
        "date short weekday => "Sun"",
        "date short day of the week => "Sun"",
        "date weekday number => 1",
        "date day of the week number => 1",
        "date AM or PM => "PM"",
        "date AMPM => "PM"",
        "date meridiem => "PM"",
        "date meridian => "PM"",
        "date short date => "10/4"",
        "date long date => "Sunday, October 4, 2026"",
        "date abbreviated date => "Sun, Oct 4, 2026"",
        "date short time => "2:00 PM"",
        "date long time => "2:00:00 PM"",
        "date timestamp => "2026-10-04T18:00:00.000Z"",
        "collection name => "recipes"",
        "collection type => "recipe"",
        "collection properties => []",
        "collection named sorts => ["newest"]",
        "property name => "cook"",
        "property kind => "link"",
        "property choices => []",
        "property link => {"name":"cooks","type":"cook","properties":[],"namedSorts":[]}",
        "property filterable => true",
        "property searchable => false",
        "property sortable => false",
      ]
    `)
  })

  test("each `rules` name is a live rule", () => {
    const names = SP.BUILT_IN_TYPE_TABLE.flatMap((entry) => [
      ...(entry.rules ?? []),
      ...entry.members.flatMap((member) => member.rules ?? [])
    ])
    expect(names.filter((name) => !SP.spellParser.rules[name])).toEqual([])
  })

  test("a member with `readAs` is in its type's scope, as a property `getMember()` finds;  one with only `rules` isn't", () => {
    const list = SP.SpellParser.rootScope.types.get("list")!
    expect(list.getMember("length")).toMatchObject({ name: "length", datatype: "number" })
    expect(list.getMember("shuffle (a list)")).toBeUndefined()
    // a sub-type finds it too, e.g. `a deck is a list of cards`
    expect(SP.SpellParser.rootScope.types.get("text")!.itemType).toBe("letter")
  })

  test("a `stored` member is in its type's scope, and a REAL property of its runtime class, which keeps a set value", () => {
    const stored = SP.BUILT_IN_TYPE_TABLE.flatMap((entry) =>
      entry.members.filter((member) => member.stored).map((member) => ({ entry, member }))
    )
    expect(stored.map(({ entry, member }) => `${entry.name}'s ${member.words}`)).toEqual([
      "thing's id",
      "thing's spell id",
      "list's id",
      "list's spell id",
      "list's name",
      "app's icon",
      "app's icon color",
      "app's page title",
      "app's page summary",
      "app's page picture",
      "view's thumbnail",
      "page's lock",
      "page's page title",
      "page's page summary",
      "page's page picture",
      "chart's data",
      "chart's title",
      "chart's subtitle",
      "chart's note",
      "chart's source"
    ])
    const runtime: Record<string, () => Record<string, unknown>> = {
      thing: () => new Thing() as unknown as Record<string, unknown>,
      list: () => new List({}) as unknown as Record<string, unknown>,
      app: () => new App() as unknown as Record<string, unknown>,
      view: () => new View() as unknown as Record<string, unknown>,
      page: () => new Page() as unknown as Record<string, unknown>,
      chart: () => new Chart() as unknown as Record<string, unknown>
    }
    for (const { entry, member } of stored) {
      const where = `${entry.name}'s ${member.words}`
      const name = SP.builtInMemberName(member.words)
      // compiled by another's name:  `spell id` is `id`, and the member it finds is `id` (epic `data` P54)
      const output = member.output ?? name
      const type = SP.SpellParser.rootScope.types.get(entry.name)!
      expect(type.getMember(name), where).toMatchObject({ name })
      const found = member.output ? { name: output, on: entry.name } : { member, name, on: entry.name }
      expect(SP.builtInStoredMember(type, member.words), where).toMatchObject(found)
      const value = runtime[entry.name]!()
      value[output] = "kept"
      expect(value[output], where).toBe("kept")
    }
  })

  test("`builtInStoredMember()`:  what a type has built in, through the built-in type it comes from", () => {
    const root = SP.SpellParser.rootScope
    const project = new P.ProjectScope({ name: "test", path: "/test", parser: root.parser!, parentScope: root })
    const [pile, card, stub] = project.types!.add(
      { name: "pile", superType: "list" },
      { name: "card", superType: "thing" },
      { name: "club" }
    )
    expect(SP.builtInStoredMember(pile, "name")).toMatchObject({ name: "name", on: "list" })
    expect(SP.builtInStoredMember(pile, "id")).toMatchObject({ name: "id", on: "list" })
    // a thing has no `name`:  any type may declare one
    expect(SP.builtInStoredMember(card, "name")).toBeUndefined()
    expect(SP.builtInStoredMember(card, "id")).toMatchObject({ name: "id", on: "thing" })
    // its super-types unknown:  only what no type may declare
    expect(SP.builtInStoredMember(stub, "id")).toMatchObject({ name: "id" })
    expect(SP.builtInStoredMember(stub, "name")).toBeUndefined()
  })

  test("a `stored` member in another language's words compiles to its own name:  Spanish's `nombre` is `name`", () => {
    const list = SP.Language.for("es").rootScope.types.get("list", "LOCAL_ONLY")!
    expect(list.getMember("nombre")).toMatchObject({ name: "nombre", output: "name", datatype: "text" })
    expect(list.getMember("id")).toMatchObject({ name: "id" })
    expect(list.getMember("id")).not.toHaveProperty("output")
  })

  test("a template that's none of the forms is refused", () => {
    expect(SP.parseReadAsTemplate("{it}.length")).toEqual({ form: "property", name: "length" })
    expect(SP.parseReadAsTemplate("{it}.getFullYear()")).toEqual({ form: "method", name: "getFullYear" })
    expect(SP.parseReadAsTemplate("core.itemCountOf({it})")).toEqual({ form: "core", name: "itemCountOf" })
    expect(SP.parseReadAsTemplate("core.getItemAt({it}, 1)")).toBeUndefined()
    expect(SP.parseReadAsTemplate("it.length")).toBeUndefined()
  })
})

/** `SP.typeName()`:  spell's words for its types, handed to the parser's language-free `P.typeName()`. */
describe("typeName()", () => {
  test("spell's own ways to write a built-in type", () => {
    expect(SP.typeName("string")).toBe("text")
    expect(SP.typeName("Yes or No")).toBe("choice")
    expect(SP.typeName("fractions")).toBe("number")
    expect(SP.typeName("array of Card")).toBe("list of cards")
    expect(SP.typeName("lists of numbers")).toBe("list of numbers")
  })

  test("the parser alone knows only each datatype's own name", () => {
    expect(P.typeName("Text")).toBe("text")
    expect(P.typeName("list of cards")).toBe("list of cards")
    expect(P.typeName("string")).toBe("String")
    expect(P.typeName("array of Card")).toBe("Array of Card")
  })

  test("anything else is a user's type, PascalCase and singular", () => {
    expect(SP.typeName("cards")).toBe("Card")
    expect(SP.typeName("playing_cards")).toBe("PlayingCard")
  })
})

/** A value of each built-in type the table has members for, to read them off. */
const SAMPLES: Record<string, unknown> = {
  text: "Ada",
  list: Object.assign(new List({}), { items: ["a", "b", "c"] }),
  "viewable list": new ViewableList({}),
  date: new Date(2026, 9, 4, 14),
  thing: new Thing(),
  app: {},
  // a place's collection and one of its properties, as `core.collectionsIn()` makes them
  collection: { name: "recipes", type: "recipe", properties: [], namedSorts: ["newest"] },
  // a link, so its `link` is a collection
  property: {
    name: "cook",
    kind: "link",
    choices: [],
    link: { name: "cooks", type: "cook", properties: [], namedSorts: [] },
    filterable: true,
    searchable: false,
    sortable: false
  }
}

/**
 * Read the member `template` names off `sample`, as compiled code would.
 * - Throws if there's no such helper, property or method.
 */
function readMember({ form, name }: SP.ReadAsTemplate, sample: unknown): unknown {
  if (form === "core") {
    const helper = (core as unknown as Record<string, unknown>)[name]
    if (typeof helper !== "function") throw new Error(`no core.${name}()`)
    return (helper as (it: unknown) => unknown).call(core, sample)
  }
  const object = Object(sample) as Record<string, unknown>
  if (!(name in object)) throw new Error(`no '${name}' on ${String(sample)}`)
  const value = object[name]
  if (form === "property") return value
  if (typeof value !== "function") throw new Error(`'${name}' of ${String(sample)} isn't a method`)
  return (value as () => unknown).call(sample)
}

/**
 * Is `value` a `datatype`, as the runtime says?
 * - A `list of ...` is any list.
 * - Unknown datatype:  anything is.
 */
function isA(value: unknown, datatype: P.Datatype | undefined): boolean {
  if (!datatype) return true
  if (P.itemTypeOf(datatype)) return core.isArrayLike(value)
  return core.isOfType(value, datatype)
}

describe("SP.docsCountingFrom()", () => {
  test("a project counting from 0:  the list's docs say so", () => {
    const list = SP.builtInTypeEntry("list")!
    expect(SP.docsCountingFrom(list.detail!, 0)).toBe("counts from 0")
    expect(SP.docsCountingFrom(list.docstring!, 0)).toContain("Counts from 0:  `card 0 of the deck` is the first.")
  })
  test("counting from 1:  as they are", () => {
    const list = SP.builtInTypeEntry("list")!
    expect(SP.docsCountingFrom(list.docstring!, 1)).toBe(list.docstring)
  })
})
