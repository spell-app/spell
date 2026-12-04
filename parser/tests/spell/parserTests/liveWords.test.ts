/**
 * The words for keeping up and for other people (epic `data` P13):  each compiled, and run against a place in memory.
 * - The whole thing, on a real room in two real pages, is the app folder's:  its `tests/spell/liveRoom.test.ts`.
 */
import { describe, expect, it } from "vite-plus/test"

import { parseSpellProject } from "spell/parser/spell/test"

/** What a program's file compiles to, its parse errors and its warnings. */
function compiled(...lines: string[]) {
  return compiledAs("/Test.spell", lines)
}

/** Spanish's. */
function compiledEs(...lines: string[]) {
  return compiledAs("/Test.es.spell", lines)
}

/** `lines`, as a file at `path`. */
function compiledAs(path: string, lines: string[]) {
  const { compiled: js, errors, warnings } = parseSpellProject([{ path, contents: `${lines.join("\n")}\n` }]).files[0]!
  return { js, errors, warnings }
}

const SAVED = `family cookbook is an in memory database
a recipe is a thing:
	- it is saved in the family cookbook
	- its "title" is text`

describe("the words compile", () => {
  it("`when a recipe changes:` is an event the core sends, not one nobody does", () => {
    const { js, errors } = compiled(
      SAVED,
      "when a recipe changes:",
      "\tprint the title of the recipe",
      "\tprint its title"
    )
    expect(errors).toEqual([])
    expect(js).toContain('on("a-recipe-change"')
    expect(js).toContain("const { recipe } = event")
    expect(js).toMatch(/console\.log\(recipe\.title\)[\s\S]*console\.log\(recipe\.title\)/)
  })

  it("in an outline it's that type's handler", () => {
    const { js, errors } = compiled(
      SAVED,
      "box is an app:",
      "\t- when a recipe changes:",
      "\t\tprint the title of the recipe"
    )
    expect(errors).toEqual([])
    expect(js).toContain("onARecipeChange(event)")
  })

  it("a type in no place won't compile, saying so:  it would never run", () => {
    const { errors } = compiled("a card is a thing", "when a card changes:", "\tprint 1")
    expect(errors.join()).toMatch(/isn't saved in a place/)
    expect(compiled("a card is a thing:", "\t- when someone else changes it:", "\t\tprint 1").errors.join()).toMatch(
      /isn't saved in a place/
    )
  })

  it("a line above the type that says it's saved still counts", () => {
    const { errors } = compiled("when a recipe changes:", "\tprint 1", SAVED)
    expect(errors).toEqual([])
  })

  it("`when someone else changes it:` is its handler, and at a file's top it needs a type", () => {
    const { js, errors, warnings } = compiled(
      'family cookbook is a room at "/api/rooms/x"',
      "a recipe is a thing:",
      "\t- it is saved in the family cookbook",
      '\t- its "title" is text',
      "\t- when someone else changes it:",
      "\t\tprint its title"
    )
    expect(errors).toEqual([])
    expect(warnings).toEqual([])
    expect(js).toContain("onSomeoneElseChange(event)")
    expect(compiled("when someone else changes it:", "\tprint 1").errors.join()).toMatch(/goes under a saved type/)
  })

  it("the table says what can't happen:  a file has no other people;  a plain web server says nothing", () => {
    const under = (place: string) =>
      compiled(
        place,
        "a recipe is a thing:",
        "\t- it is saved in the book",
        "\t- when someone else changes it:",
        "\t\tprint 1"
      )
    expect(under('book is a json file at "/api/places/x"').warnings.join()).toMatch(/Nobody else can change/)
    expect(under("book is a database on this device").warnings.join()).toMatch(/Nobody else can change/)
    expect(under('book is a web server at "https://x.test"').warnings.join()).toMatch(/this would never run:  add/)
    expect(
      under('book is a web server at "https://x.test":\n\t- check it every 30 seconds').warnings.join()
    ).not.toMatch(/never run/)
  })

  it("`everyone here` warns with no place that knows, and not with a room", () => {
    expect(compiled(SAVED, "print everyone here").warnings.join()).toMatch(/only ever you/)
    expect(compiled('book is a room at "/x"', "print everyone here").warnings.join()).not.toMatch(/only ever you/)
    expect(compiled(SAVED, "print them").js).toContain("core.currentPerson()")
  })

  it("`them` and `their name` are who's at this page", () => {
    const { js, errors } = compiled(
      SAVED,
      "print them",
      "print their name",
      "print their id",
      "print the name of the person"
    )
    expect(errors).toEqual([])
    expect(js).toContain("core.console.log(core.currentPerson())")
    expect(js).toContain("core.console.log(core.currentPerson().name)")
    expect(js).toContain("core.console.log(core.currentPerson().id)")
  })

  it("`its cook is them` asks by who they are:  what's saved of a person comes back a new object", () => {
    const { js, errors } = compiled(
      SAVED,
      "print every recipe where its cook is them",
      "print every recipe where its cook isn't them",
      "add (a new recipe with cook = them) to the recipes"
    )
    expect(errors).toEqual([])
    expect(js).toContain("core.isCurrentPerson(recipe.cook)")
    expect(js).toContain("!core.isCurrentPerson(recipe.cook)")
    expect(js).toContain("new Recipe({ cook: core.currentPerson() })")
  })

  it("Spanish says `esa persona`, as `su` already means its", () => {
    const { js, errors } = compiledEs(
      'recetario es una sala en "/x"',
      "una receta es una cosa:",
      "\t- se guarda en el recetario",
      '\t- su "título" es texto',
      "imprimir cada receta donde su título es esa persona",
      "imprimir cada receta donde su título no es esa persona"
    )
    expect(errors).toEqual([])
    expect(js).toContain("core.isCurrentPerson(receta.título)")
    expect(js).toContain("!core.isCurrentPerson(receta.título)")
  })

  it("`their` only reads what a person has", () => {
    expect(compiled("print their recipes").errors.join()).toMatch(/print their recipes/)
  })

  it("a program's own words win", () => {
    const variable = compiled("set them to 3", "print them").js
    expect(variable).not.toContain("core.currentPerson()")

    const own = compiled(
      "a card is a thing:",
      '\t- its "them" is text',
      '\t- its "their name" is text',
      "\t- to go:",
      "\t\tprint them",
      "\t\tprint their name"
    ).js
    expect(own).not.toContain("core.currentPerson()")
    expect(own).toContain("core.console.log(this.them)")
    expect(own).toContain("core.console.log(this.theirName)")

    const actions = compiled(
      "to show them:",
      "\tprint 1",
      "show them",
      "to draw their hand:",
      "\tprint 2",
      "draw their hand"
    ).js
    expect(actions).toContain("showThem()")
    expect(actions).toContain("drawTheirHand()")

    const argument = compiled("to greet (them as text):", "\tprint them").js
    expect(argument).not.toContain("core.currentPerson()")
  })

  it("Spanish:  `lo` or `la`, with its type's gender", () => {
    const es = (word: string) =>
      compiledEs(
        'recetario es una sala en "/x"',
        "una receta es una cosa:",
        "\t- se guarda en el recetario",
        '\t- su "título" es texto',
        `\t- cuando otra persona ${word} cambia:`,
        "\t\timprimir su título",
        "cuando cambia una receta:",
        "\timprimir 1",
        "imprimir esa persona",
        "imprimir el nombre de esa persona",
        "imprimir las personas presentes"
      )
    expect(es("la").errors).toEqual([])
    expect(es("la").warnings).toEqual([])
    expect(es("la").js).toContain("onSomeoneElseChange(event)")
    expect(es("la").js).toContain('on("a-receta-change"')
    expect(es("la").js).toContain("core.currentPerson()")
    expect(es("la").js).toContain("core.peopleHere()")
    expect(es("la").js).toContain("core.currentPerson().name")
    expect(es("lo").warnings.join()).toMatch(/"la"/)
  })
})

describe("an action at a place's address (Q17's C)", () => {
  const PLACE = [
    'family cookbook is a web server at "https://example.com":',
    "\t- check it every 5 seconds",
    '\t- to refresh is at "/recipes/refresh"'
  ]
  const RECIPE = [
    "a recipe is a thing:",
    "\t- it is saved in the family cookbook",
    '\t- its "title" is text',
    '\t- to publish a recipe is at "/recipes/publish"'
  ]

  it("a known type's name is what's sent;  with none, nothing is", () => {
    const { js, errors, warnings } = compiled(...PLACE, ...RECIPE, "to go:", "\tpublish (a new recipe)", "\trefresh")
    expect(errors).toEqual([])
    expect(warnings).toEqual([])
    expect(js).toContain('operations: { refresh: "/recipes/refresh", publish: "/recipes/publish" }')
    // each takes its inputs by name, `with ...` (epic `data` I113):  none given, it sends nothing more
    expect(js).toMatch(/return yield core\.callPlace\(\s*"family_cookbook",\s*"publish",\s*this,\s*props\s*\)/)
    expect(js).toContain("export function refresh(props = {}) {")
    expect(js).toMatch(/core\.callPlace\(\s*"family_cookbook",\s*"refresh",\s*undefined,\s*props\s*\)/)
    expect(js).toContain("yield (new Recipe()).publish()")
    expect(js).toContain("return yield refresh()")
  })

  it("is known above its line too", () => {
    const { errors } = compiled("to go:", "\trefresh", ...PLACE)
    expect(errors).toEqual([])
  })

  it("Spanish", () => {
    const { js, errors, warnings } = compiledEs(
      'recetario familiar es un servidor web en "https://example.com":',
      "\t- se revisa cada 5 segundos",
      '\t- para recargar está en "/recetas/recargar"',
      "una receta es una cosa:",
      "\t- se guarda en el recetario familiar",
      '\t- su "título" es texto',
      '\t- para publicar una receta está en "/recetas/publicar"',
      "para ir:",
      "\tpublicar (una nueva receta)",
      "\trecargar"
    )
    expect(errors).toEqual([])
    expect(warnings).toEqual([])
    expect(js).toMatch(/return yield core\.callPlace\(\s*"recetario_familiar",\s*"publicar",\s*this,\s*props\s*\)/)
    expect(js).toMatch(/core\.callPlace\(\s*"recetario_familiar",\s*"recargar",\s*undefined,\s*props\s*\)/)
  })

  it("only there:  anywhere else it warns, and does nothing", () => {
    const { js, errors, warnings } = compiled("a recipe is a thing", '\tto publish a recipe is at "/x"')
    expect(errors).toEqual([])
    expect(warnings.join()).toMatch(/under "it is loaded from ..."/)
    expect(js).not.toContain("callPlace")
    expect(compiledEs("una receta es una cosa", '\tpara publicar una receta está en "/x"').warnings.join()).toMatch(
      /debajo de "se carga desde ..."/
    )
  })

  it("a kind of place that can't take one says so", () => {
    expect(compiled('book is a data folder at "/x":', '\t- to refresh is at "/y"').warnings.join()).toMatch(
      /takes no action/
    )
  })

  it("doesn't change an action, and its body still reads", () => {
    const { js, errors } = compiled(
      "a card is a thing",
      "to deal a card:",
      "\tprint 1",
      "to find who is here:",
      "\tprint 2"
    )
    expect(errors).toEqual([])
    expect(js).not.toContain("callPlace")
    expect(js).toContain("deal()")
    expect(js).toContain("findWhoIsHere()")
  })

  it("what a place sends is read whole, whatever the program reads of it", () => {
    const { js } = compiled(...PLACE, ...RECIPE, "print every recipe")
    expect(js).toMatch(
      /static savedIn = \{\s*place: "family_cookbook",\s*collection: "recipes",\s*times: \["created", "modified"\]\s*\}/
    )
  })

  it("the two-line form is gone", () => {
    const { errors } = compiled(...PLACE, "\t- to send a recipe:", '\t\t- it is at "/x"', ...RECIPE)
    expect(errors.join()).toMatch(/Don't understand/)
  })
})

describe("a type made from itself (T50)", () => {
  it("won't compile, and doesn't hang:  each walk up a type's parents ended only at one with none", () => {
    const hung = "app is an app:\n\t- to go:\n\t\tif it is empty:\n\t\t\tprint 1\nstart the app"
    const { errors } = compiled(hung)
    expect(errors.join()).toMatch(/made from itself/)
    expect(compiledEs("aplicación es una aplicación:", "\t- para ir:", "\t\timprimir 1").errors.join()).toMatch(
      /de sí mismo/
    )
  })

  it("two types made from each other don't hang either", () => {
    const { errors } = compiled(
      "a tick is a tock:",
      "\t- to go:",
      "\t\tif it is empty:",
      "\t\t\tprint 1",
      "a tock is a tick"
    )
    expect(errors).toEqual([])
  })
})

describe("drawing the items of something with none", () => {
  const RECIPE = [
    "a recipe is a thing:",
    '\t- its "title" is text',
    "\t- to draw its fields:",
    "\t\t<ui-text>x</ui-text>",
    "a box is a thing:",
    '\t- its "new recipe" is a new recipe',
    "\t- to draw it:"
  ]

  it("a thing that isn't a list, with no drawing of that name, won't compile, saying so", () => {
    const { errors } = compiled(...RECIPE, "\t\tdraw the parts of its new recipe")
    expect(errors.join()).toMatch(/isn't a list/)
  })

  it("a drawing of its own of that name is drawn, though the name reads as many (epic `data` I94)", () => {
    const { js, errors } = compiled(...RECIPE, "\t\tdraw the fields of its new recipe")
    expect(errors).toEqual([])
    expect(js).toContain("this.newRecipe.drawFields()")
  })

  it("a list still draws its items", () => {
    const { js, errors } = compiled(
      "a card is a thing",
      'a "pile" is a list of cards',
      "a box is a thing:",
      '\t- its "pile" is a new pile',
      "\t- to draw it:",
      "\t\tdraw the cards of its pile"
    )
    expect(errors).toEqual([])
    expect(js).toContain("core.drawItems(this.pile)")
  })
})
