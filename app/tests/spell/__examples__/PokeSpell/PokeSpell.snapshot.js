// PARSE ERROR /PokeSpell.spell:72:5 "its showing" is a question and "its search is """ isn't, so "and" can't join them:  join two questions, or two values of one kind
import { core, Thing, List, App, Place, h } from "@spell/core"

core.heading("PokéAPI:  every pokemon, and all about it")
///////////////////////////////////////////////
// ## PokéAPI:  every pokemon, and all about it
///////////////////////////////////////////////
// A server other people run, and what it holds.  No game yet:  its lists give only names, each one's page the rest.
// `poke api` is what this wrote, from looking at the server:
//   spell place ingest https://pokeapi.co/api/v2 --into PokeSpell.api.spell --name "poke api" --no-ai
//     --collections pokemon,pokemon-species,type,ability,move,evolution-chain,generation
// `spell place update PokeSpell.api.spell` looks again, and changes only this file and PokeSpell.api.json5.
// A height is in tenths of a metre, a weight in tenths of a kilogram, as PokéAPI keeps them.
//
// Pokémon belongs to Nintendo, Game Freak and Creatures.

export class Pokemon extends Thing {
  // - its "number" is a number, stored as "id"
  static { this.declareProp("number", { type: "number", storedAs: "id", declaredAt: { path: "/PokeSpell.api.spell", start: 1250, end: 1290 } }) }
  get number() { return this.getProp("number") }
  set number(value) { this.setProp("number", value) }

  // - its "name" is text
  static { this.declareProp("name", { type: "text", declaredAt: { path: "/PokeSpell.api.spell", start: 1292, end: 1310 } }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "base experience" is a number
  static { this.declareProp("baseExperience", { type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 1312, end: 1345 } }) }
  get baseExperience() { return this.getProp("baseExperience") }
  set baseExperience(value) { this.setProp("baseExperience", value) }

  // - its "height" is a number
  static { this.declareProp("height", { type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 1347, end: 1371 } }) }
  get height() { return this.getProp("height") }
  set height(value) { this.setProp("height", value) }

  // - its "default" is yes or no, stored as "is_default"
  static { this.declareProp("default", { type: "choice", storedAs: "is_default", declaredAt: { path: "/PokeSpell.api.spell", start: 1373, end: 1423 } }) }
  get default() { return this.getProp("default") }
  set default(value) { this.setProp("default", value) }

  // - its "order" is a number
  static { this.declareProp("order", { type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 1425, end: 1448 } }) }
  get order() { return this.getProp("order") }
  set order(value) { this.setProp("order", value) }

  // - its "weight" is a number
  static { this.declareProp("weight", { type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 1450, end: 1474 } }) }
  get weight() { return this.getProp("weight") }
  set weight(value) { this.setProp("weight", value) }

  // - its "abilities" is a list of pokemon abilities
  static { this.declareProp("abilities", { itemType: "PokemonAbility", init: () => new List({ instanceType: "PokemonAbility" }), declaredAt: { path: "/PokeSpell.api.spell", start: 1476, end: 1522 } }) }
  get abilities() { return this.getProp("abilities") }
  set abilities(value) { this.setProp("abilities", value) }

  // - its "past abilities" is a list of past abilities
  static { this.declareProp("pastAbilities", { itemType: "PastAbility", init: () => new List({ instanceType: "PastAbility" }), declaredAt: { path: "/PokeSpell.api.spell", start: 1524, end: 1572 } }) }
  get pastAbilities() { return this.getProp("pastAbilities") }
  set pastAbilities(value) { this.setProp("pastAbilities", value) }

  // - its "forms" is a list of poke api names
  static { this.declareProp("forms", { itemType: "PokeApiName", init: () => new List({ instanceType: "PokeApiName" }), declaredAt: { path: "/PokeSpell.api.spell", start: 1574, end: 1613 } }) }
  get forms() { return this.getProp("forms") }
  set forms(value) { this.setProp("forms", value) }

  // - its "game indices" is a list of game indices
  static { this.declareProp("gameIndices", { itemType: "GameIndex", init: () => new List({ instanceType: "GameIndex" }), declaredAt: { path: "/PokeSpell.api.spell", start: 1615, end: 1659 } }) }
  get gameIndices() { return this.getProp("gameIndices") }
  set gameIndices(value) { this.setProp("gameIndices", value) }

  // - its "held items" is a list of text
  static { this.declareProp("heldItems", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/PokeSpell.api.spell", start: 1661, end: 1695 } }) }
  get heldItems() { return this.getProp("heldItems") }
  set heldItems(value) { this.setProp("heldItems", value) }

  /** an address */
  // - its "location area encounters" is text
  //   -- an address
  static { this.declareProp("locationAreaEncounters", { type: "text", declaredAt: { path: "/PokeSpell.api.spell", start: 1697, end: 1751 } }) }
  get locationAreaEncounters() { return this.getProp("locationAreaEncounters") }
  set locationAreaEncounters(value) { this.setProp("locationAreaEncounters", value) }

  // - its "moves" is a list of pokemon moves
  static { this.declareProp("moves", { itemType: "PokemonMove", init: () => new List({ instanceType: "PokemonMove" }), declaredAt: { path: "/PokeSpell.api.spell", start: 1753, end: 1791 } }) }
  get moves() { return this.getProp("moves") }
  set moves(value) { this.setProp("moves", value) }

  // - its "species" is a pokemon species
  static { this.declareProp("species", { type: "PokemonSpecies", link: true, declaredAt: { path: "/PokeSpell.api.spell", start: 1793, end: 1827 } }) }
  get species() { return core.linked(this, "species", PokemonSpecies) }
  set species(value) { this.setProp("species", value) }

  // - its "sprites" is a sprite
  static { this.declareProp("sprites", { type: "Sprite", declaredAt: { path: "/PokeSpell.api.spell", start: 1829, end: 1854 } }) }
  get sprites() { return this.getProp("sprites") }
  set sprites(value) { this.setProp("sprites", value) }

  // - its "cries" is a cry
  static { this.declareProp("cries", { type: "Cry", declaredAt: { path: "/PokeSpell.api.spell", start: 1856, end: 1876 } }) }
  get cries() { return this.getProp("cries") }
  set cries(value) { this.setProp("cries", value) }

  // - its "stats" is a list of stats
  static { this.declareProp("stats", { itemType: "Stat", init: () => new List({ instanceType: "Stat" }), declaredAt: { path: "/PokeSpell.api.spell", start: 1878, end: 1908 } }) }
  get stats() { return this.getProp("stats") }
  set stats(value) { this.setProp("stats", value) }

  // - its "past stats" is a list of past stats
  static { this.declareProp("pastStats", { itemType: "PastStat", init: () => new List({ instanceType: "PastStat" }), declaredAt: { path: "/PokeSpell.api.spell", start: 1910, end: 1950 } }) }
  get pastStats() { return this.getProp("pastStats") }
  set pastStats(value) { this.setProp("pastStats", value) }

  // - its "types" is a list of pokemon types
  static { this.declareProp("types", { itemType: "PokemonType", init: () => new List({ instanceType: "PokemonType" }), declaredAt: { path: "/PokeSpell.api.spell", start: 1952, end: 1990 } }) }
  get types() { return this.getProp("types") }
  set types(value) { this.setProp("types", value) }

  // - its "past types" is a list of text
  static { this.declareProp("pastTypes", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/PokeSpell.api.spell", start: 1992, end: 2026 } }) }
  get pastTypes() { return this.getProp("pastTypes") }
  set pastTypes(value) { this.setProp("pastTypes", value) }

  /** Its big picture, the official artwork */
  static { this.declareProp("picture", { declaredAt: { path: "/Pokemon.spell", start: 190, end: 328 }, readsFrom: ["@spell/examples/PokeSpell#poke_api"] }) }
  get picture() {
    return this.sprites?.other?.officialArtwork?.frontDefault
  }

  /** What it says:  its cry, a sound file */
  static { this.declareProp("sound", { declaredAt: { path: "/Pokemon.spell", start: 330, end: 419 }, readsFrom: ["@spell/examples/PokeSpell#poke_api"] }) }
  get sound() {
    return this.cries?.latest
  }

  /** Its number as the games write it, four figures:  #0001 */
  static { this.declareProp("numberTag", { declaredAt: { path: "/Pokemon.spell", start: 421, end: 675 }, readsFrom: ["@spell/examples/PokeSpell#poke_api"] }) }
  get numberTag() {
    if (this.number < 10) return `#000${this.number}`
    if (this.number < 100) return `#00${this.number}`
    if (this.number < 1000) return `#0${this.number}`
    return `#${this.number}`
  }

  /** Its family, from the first:  its species' evolution chain */
  static { this.declareProp("evolutions", { declaredAt: { path: "/Pokemon.spell", start: 677, end: 816 }, readsFrom: ["@spell/examples/PokeSpell#poke_api"] }) }
  get evolutions() {
    return this.species?.evolutionChain?.chain
  }

  /** Is it one of your favourites? */
  static { this.declareProp("loved", { declaredAt: { path: "/Pokemon.spell", start: 818, end: 950 }, readsFrom: ["@spell/examples/PokeSpell#my_favourites"] }) }
  get loved() { return core.waitedValue(this, "loved", async () => {
    const address = this.id
    return core.itemCountOf(await core.savedThings(Favourite, { filter: { address: address } })) > 0
  }, () => [this.id]) }

  /** Its own page:  the page before it is kept, for Back */
  open() {
    return core.steps(this, function* open() {
      if ((yield core.answerOf(pokedex, "showing")) === this) return
      if ((yield core.answerOf(pokedex, "showing"))) {
        core.stop((yield core.answerOf(pokedex, "showing"))?.sound)
        // the last one's cry ends with its page
        core.append(yield core.answerOf(pokedex, "trail"), yield core.answerOf(pokedex, "showing"))
      }
      pokedex.search = ""
      pokedex.showing = this
      core.loadSound(this.sound)
      // so Hear it plays it at once
      core.scrollToTop()
    })
  }

  /** Its cry, from the start:  played by the click itself, so every browser lets it */
  hear() {
    core.play(this.sound)
  }

  /** Its heart:  keep it as a favourite, or let it go */
  love() {
    return core.steps(this, function* love() {
      const address = this.id
      if (core.itemCountOf(yield core.savedThings(Favourite, { filter: { address: address } })) > 0) yield core.inOneGo(() => core.steps(this, function* () { return core.map(core.filter(yield core.savedThings(Favourite, { filter: { address: address } }), (favourite) => favourite.address === address), (favourite) => core.removeSaved(favourite)) }))
      else core.saveThing(new Favourite({ name: this.name, address: address }))
    })
  }

  /** Its card:  a click anywhere on it opens its page */
  draw() {
    return h("ui-card", {
      appearance: "link raised",
      onClick: core.pressed(this, () => core.steps(this, function* () { yield this.open() })),
      style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
    },
      h("ui-image", { appearance: "circular", background: "yellow", src: () => this.picture, alt: "", "aspect-ratio": "1" }),
      h("ui-content",
        h("ui-header", { size: "large", font: "title-caps" }, () => this.name),
        h("ui-meta", "Number ", () => this.number)
      )
    )
  }

  drawPage() {
    return [
      h("ui-stack", { direction: "horizontal", wrap: true, align: "center" },
        h("ui-image", {
          appearance: "circular",
          background: "yellow",
          size: "large",
          src: () => this.picture,
          alt: () => this.name,
          "aspect-ratio": "1"
        }),
        h("ui-stack", { fluid: true, align: "start" },
          h("ui-header", { size: "poster", color: "red", font: "title-caps heavy" }, () => this.name),
          h("ui-text", { size: "huge" }, "Number ", () => this.number),
          h("ui-stack", { direction: "horizontal", wrap: true },
            h("slot", { name: "kinds" }, () => this.drawKinds())
          ),
          h("ui-text", { size: "large" },
            h("ui-dimension", { value: () => this.height * 10, dimension: "length", unit: "cm" }),
            " tall, and ",
            h("ui-dimension", { value: () => this.weight / 10, dimension: "weight", unit: "kg" }),
            " heavy"
          ),
          h("ui-stack", { direction: "horizontal", align: "center" },
            h("slot", { name: "heart" }, () => this.drawHeart()),
            h("ui-button", {
              color: "blue",
              appearance: "circular",
              size: "massive",
              icon: "volume up",
              onClick: core.pressed(this, () => this.hear()),
              title: "Hear it",
              "aria-label": "Hear it",
              style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
            })
          )
        )
      ),
      h("ui-header", { size: "large" }, "How strong is it?"),
      h("slot", { name: "strengths" }, () => this.drawStrengths()),
      h("ui-header", { class: "section", size: "large", part: "page" }, "Evolutions"),
      h("slot", { name: "family" }, () => this.drawFamily())
    ]
  }

  drawFamily() { return core.drawWaiting(() => {
    // Its evolutions in a row, from the first:  each one's own part, as each reads PokéAPI
    return core.drawThing(this.evolutions)
  }) }

  drawEvolution() {
    // Its place in its family:  a round picture, its name, number and kinds;  a click opens its page
    return h("ui-card", {
      appearance: "link",
      width: "10em",
      onClick: core.pressed(this, () => core.steps(this, function* () { yield this.open() })),
      style: "cursor:var(--ui-control-cursor,pointer);user-select:none",
      part: "evolution"
    },
      h("ui-image", {
        appearance: "circular",
        background: "yellow",
        "aspect-ratio": "1",
        size: "small",
        align: "center",
        src: () => this.picture,
        alt: ""
      }),
      h("ui-content", { align: "center" },
        h("ui-header", () => this.name),
        h("ui-meta", () => this.numberTag),
        h("slot", { name: "pills" }, () => this.drawPills())
      )
    )
  }

  drawPills() {
    // Its kinds, small:  a group of labels sizes them all
    return core.drawRead(() => this.types, (type) => core.drawThing(type), { items: () => h("ui-labels", { size: "small", part: "pills" }) })
  }

  drawHeart() { return core.drawWaiting(() => {
    // Full and red when it's a favourite;  press it to change
    if (this.loved) {
      return h("ui-button", {
        color: "red",
        appearance: "circular",
        size: "massive",
        icon: "heart",
        onClick: core.pressed(this, () => core.steps(this, function* () { yield this.love() })),
        title: "One of my favourites",
        "aria-label": "One of my favourites",
        style: "cursor:var(--ui-control-cursor,pointer);user-select:none",
        part: "heart"
      })
    } else {
      return h("ui-button", {
        appearance: "circular",
        size: "massive",
        icon: "heart outline",
        onClick: core.pressed(this, () => core.steps(this, function* () { yield this.love() })),
        title: "Keep it as a favourite",
        "aria-label": "Keep it as a favourite",
        style: "cursor:var(--ui-control-cursor,pointer);user-select:none",
        part: "heart"
      })
    }
  }) }

  drawKinds() {
    // Its kinds, big:  a group of labels sizes them all
    return core.drawRead(() => this.types, (type) => core.drawThing(type), { items: () => h("ui-labels", { size: "huge", part: "kinds" }) })
  }

  drawStrengths() {
    // A bar for each of its six numbers:  255 is as strong as any Pokémon gets
    return core.drawEach(this.stats, (stat) => h("ui-progress", {
      "max-width": "36em",
      value: () => stat.baseStat,
      total: "255",
      color: "green",
      size: "large",
      label: () => `${stat.word}:  {value}`,
      part: "strengths"
    }))
  }

  static savedIn = {
    place: "@spell/examples/PokeSpell#poke_api",
    collection: "pokemon",
    times: ["created", "modified"], select: ["number", "name", "height", "weight", "species", "sprites", "cries", "stats", "types"] }

  // - it lives in poke api
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 1228, end: 1248 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in poke api
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 1228, end: 1248 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}
core.describeAction(Pokemon, "open", { title: "Open It", undoneAs: "Open It" })
core.describeAction(Pokemon, "hear", { title: "Hear It", undoneAs: "Hear It" })
core.describeAction(Pokemon, "love", { title: "Love It", undoneAs: "Love It" })

export class PokemonSpecies extends Thing {
  // - its "number" is a number, stored as "id"
  static { this.declareProp("number", { type: "number", storedAs: "id", declaredAt: { path: "/PokeSpell.api.spell", start: 2082, end: 2122 } }) }
  get number() { return this.getProp("number") }
  set number(value) { this.setProp("number", value) }

  // - its "name" is text
  static { this.declareProp("name", { type: "text", declaredAt: { path: "/PokeSpell.api.spell", start: 2124, end: 2142 } }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "order" is a number
  static { this.declareProp("order", { type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 2144, end: 2167 } }) }
  get order() { return this.getProp("order") }
  set order(value) { this.setProp("order", value) }

  // - its "gender rate" is a number
  static { this.declareProp("genderRate", { type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 2169, end: 2198 } }) }
  get genderRate() { return this.getProp("genderRate") }
  set genderRate(value) { this.setProp("genderRate", value) }

  // - its "capture rate" is a number
  static { this.declareProp("captureRate", { type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 2200, end: 2230 } }) }
  get captureRate() { return this.getProp("captureRate") }
  set captureRate(value) { this.setProp("captureRate", value) }

  // - its "base happiness" is a number
  static { this.declareProp("baseHappiness", { type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 2232, end: 2264 } }) }
  get baseHappiness() { return this.getProp("baseHappiness") }
  set baseHappiness(value) { this.setProp("baseHappiness", value) }

  // - its "baby" is yes or no, stored as "is_baby"
  static { this.declareProp("baby", { type: "choice", storedAs: "is_baby", declaredAt: { path: "/PokeSpell.api.spell", start: 2266, end: 2310 } }) }
  get baby() { return this.getProp("baby") }
  set baby(value) { this.setProp("baby", value) }

  // - its "legendary" is yes or no, stored as "is_legendary"
  static { this.declareProp("legendary", { type: "choice", storedAs: "is_legendary", declaredAt: { path: "/PokeSpell.api.spell", start: 2312, end: 2366 } }) }
  get legendary() { return this.getProp("legendary") }
  set legendary(value) { this.setProp("legendary", value) }

  // - its "mythical" is yes or no, stored as "is_mythical"
  static { this.declareProp("mythical", { type: "choice", storedAs: "is_mythical", declaredAt: { path: "/PokeSpell.api.spell", start: 2368, end: 2420 } }) }
  get mythical() { return this.getProp("mythical") }
  set mythical(value) { this.setProp("mythical", value) }

  // - its "hatch counter" is a number
  static { this.declareProp("hatchCounter", { type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 2422, end: 2453 } }) }
  get hatchCounter() { return this.getProp("hatchCounter") }
  set hatchCounter(value) { this.setProp("hatchCounter", value) }

  // - its "gender differences" is yes or no, stored as "has_gender_differences"
  static { this.declareProp("genderDifferences", { type: "choice", storedAs: "has_gender_differences", declaredAt: { path: "/PokeSpell.api.spell", start: 2455, end: 2528 } }) }
  get genderDifferences() { return this.getProp("genderDifferences") }
  set genderDifferences(value) { this.setProp("genderDifferences", value) }

  // - its "forms switchable" is yes or no
  static { this.declareProp("formsSwitchable", { type: "choice", declaredAt: { path: "/PokeSpell.api.spell", start: 2530, end: 2565 } }) }
  get formsSwitchable() { return this.getProp("formsSwitchable") }
  set formsSwitchable(value) { this.setProp("formsSwitchable", value) }

  // - its "growth rate" is a poke api name
  static { this.declareProp("growthRate", { type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 2567, end: 2603 } }) }
  get growthRate() { return this.getProp("growthRate") }
  set growthRate(value) { this.setProp("growthRate", value) }

  // - its "pokedex numbers" is a list of pokedex numbers
  static { this.declareProp("pokedexNumbers", { itemType: "PokedexNumber", init: () => new List({ instanceType: "PokedexNumber" }), declaredAt: { path: "/PokeSpell.api.spell", start: 2605, end: 2655 } }) }
  get pokedexNumbers() { return this.getProp("pokedexNumbers") }
  set pokedexNumbers(value) { this.setProp("pokedexNumbers", value) }

  // - its "egg groups" is a list of poke api names
  static { this.declareProp("eggGroups", { itemType: "PokeApiName", init: () => new List({ instanceType: "PokeApiName" }), declaredAt: { path: "/PokeSpell.api.spell", start: 2657, end: 2701 } }) }
  get eggGroups() { return this.getProp("eggGroups") }
  set eggGroups(value) { this.setProp("eggGroups", value) }

  // - its "color" is a poke api name
  static { this.declareProp("color", { type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 2703, end: 2733 } }) }
  get color() { return this.getProp("color") }
  set color(value) { this.setProp("color", value) }

  // - its "shape" is a poke api name
  static { this.declareProp("shape", { type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 2735, end: 2765 } }) }
  get shape() { return this.getProp("shape") }
  set shape(value) { this.setProp("shape", value) }

  // - its "evolves from species" is a pokemon species
  static { this.declareProp("evolvesFromSpecies", { type: "PokemonSpecies", link: true, declaredAt: { path: "/PokeSpell.api.spell", start: 2767, end: 2814 } }) }
  get evolvesFromSpecies() { return core.linked(this, "evolvesFromSpecies", PokemonSpecies) }
  set evolvesFromSpecies(value) { this.setProp("evolvesFromSpecies", value) }

  // - its "evolution chain" is an evolution chain
  static { this.declareProp("evolutionChain", { type: "EvolutionChain", link: true, declaredAt: { path: "/PokeSpell.api.spell", start: 2816, end: 2859 } }) }
  get evolutionChain() { return core.linked(this, "evolutionChain", EvolutionChain) }
  set evolutionChain(value) { this.setProp("evolutionChain", value) }

  // - its "habitat" is a poke api name
  static { this.declareProp("habitat", { type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 2861, end: 2893 } }) }
  get habitat() { return this.getProp("habitat") }
  set habitat(value) { this.setProp("habitat", value) }

  // - its "generation" is a generation
  static { this.declareProp("generation", { type: "Generation", link: true, declaredAt: { path: "/PokeSpell.api.spell", start: 2895, end: 2927 } }) }
  get generation() { return core.linked(this, "generation", Generation) }
  set generation(value) { this.setProp("generation", value) }

  // - its "names" is a list of names
  static { this.declareProp("names", { itemType: "Name", init: () => new List({ instanceType: "Name" }), declaredAt: { path: "/PokeSpell.api.spell", start: 2929, end: 2959 } }) }
  get names() { return this.getProp("names") }
  set names(value) { this.setProp("names", value) }

  // - its "pal park encounters" is a list of pal park encounters
  static { this.declareProp("palParkEncounters", { itemType: "PalParkEncounter", init: () => new List({ instanceType: "PalParkEncounter" }), declaredAt: { path: "/PokeSpell.api.spell", start: 2961, end: 3019 } }) }
  get palParkEncounters() { return this.getProp("palParkEncounters") }
  set palParkEncounters(value) { this.setProp("palParkEncounters", value) }

  // - its "form descriptions" is a list of text
  static { this.declareProp("formDescriptions", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3021, end: 3062 } }) }
  get formDescriptions() { return this.getProp("formDescriptions") }
  set formDescriptions(value) { this.setProp("formDescriptions", value) }

  // - its "flavor text entries" is a list of flavor text entries
  static { this.declareProp("flavorTextEntries", { itemType: "FlavorTextEntry", init: () => new List({ instanceType: "FlavorTextEntry" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3064, end: 3122 } }) }
  get flavorTextEntries() { return this.getProp("flavorTextEntries") }
  set flavorTextEntries(value) { this.setProp("flavorTextEntries", value) }

  // - its "genera" is a list of genera
  static { this.declareProp("genera", { itemType: "Genus", init: () => new List({ instanceType: "Genus" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3124, end: 3156 } }) }
  get genera() { return this.getProp("genera") }
  set genera(value) { this.setProp("genera", value) }

  // - its "varieties" is a list of varieties
  static { this.declareProp("varieties", { itemType: "Variety", init: () => new List({ instanceType: "Variety" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3158, end: 3196 } }) }
  get varieties() { return this.getProp("varieties") }
  set varieties(value) { this.setProp("varieties", value) }

  /** The Pokémon it is, as the games show it first */
  static { this.declareProp("pokemon", { declaredAt: { path: "/Pokemon.spell", start: 7422, end: 7545 }, readsFrom: ["@spell/examples/PokeSpell#poke_api", "@spell/examples/PokeSpell#my_favourites"] }) }
  get pokemon() { return core.waitedValue(this, "pokemon", async () => {
    return await core.answerOf(core.getItemAt(this.varieties, 0), "pokemon")
  }, () => [this.varieties]) }

  static drawsWaiting = true
  draw() {
    return this.pokemon.drawEvolution()
  }

  static savedIn = {
    place: "@spell/examples/PokeSpell#poke_api",
    collection: "pokemon_species",
    times: ["created", "modified"], select: ["number", "name", "evolutionChain", "varieties"] }

  // - it lives in poke api
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 2060, end: 2080 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in poke api
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 2060, end: 2080 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class Type extends Thing {
  // - its "number" is a number, stored as "id"
  static { this.declareProp("number", { type: "number", storedAs: "id", declaredAt: { path: "/PokeSpell.api.spell", start: 3241, end: 3281 } }) }
  get number() { return this.getProp("number") }
  set number(value) { this.setProp("number", value) }

  // - its "name" is text
  static { this.declareProp("name", { type: "text", declaredAt: { path: "/PokeSpell.api.spell", start: 3283, end: 3301 } }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "damage relations" is a damage relation
  static { this.declareProp("damageRelations", { type: "DamageRelation", declaredAt: { path: "/PokeSpell.api.spell", start: 3303, end: 3346 } }) }
  get damageRelations() { return this.getProp("damageRelations") }
  set damageRelations(value) { this.setProp("damageRelations", value) }

  // - its "past damage relations" is a list of text
  static { this.declareProp("pastDamageRelations", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3348, end: 3393 } }) }
  get pastDamageRelations() { return this.getProp("pastDamageRelations") }
  set pastDamageRelations(value) { this.setProp("pastDamageRelations", value) }

  // - its "game indices" is a list of game indices
  static { this.declareProp("gameIndices", { itemType: "GameIndex", init: () => new List({ instanceType: "GameIndex" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3395, end: 3439 } }) }
  get gameIndices() { return this.getProp("gameIndices") }
  set gameIndices(value) { this.setProp("gameIndices", value) }

  // - its "generation" is a generation
  static { this.declareProp("generation", { type: "Generation", link: true, declaredAt: { path: "/PokeSpell.api.spell", start: 3441, end: 3473 } }) }
  get generation() { return core.linked(this, "generation", Generation) }
  set generation(value) { this.setProp("generation", value) }

  // - its "move damage class" is a poke api name
  static { this.declareProp("moveDamageClass", { type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 3475, end: 3517 } }) }
  get moveDamageClass() { return this.getProp("moveDamageClass") }
  set moveDamageClass(value) { this.setProp("moveDamageClass", value) }

  // - its "names" is a list of names
  static { this.declareProp("names", { itemType: "Name", init: () => new List({ instanceType: "Name" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3519, end: 3549 } }) }
  get names() { return this.getProp("names") }
  set names(value) { this.setProp("names", value) }

  // - its "pokemon" is a list of type pokemon
  static { this.declareProp("pokemon", { itemType: "TypePokemon", init: () => new List({ instanceType: "TypePokemon" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3551, end: 3590 } }) }
  get pokemon() { return this.getProp("pokemon") }
  set pokemon(value) { this.setProp("pokemon", value) }

  // - its "moves" is a list of moves
  static { this.declareProp("moves", { itemType: "Move", init: () => new List({ instanceType: "Move" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3592, end: 3622 } }) }
  get moves() { return core.linked(this, "moves", Move) }
  set moves(value) { this.setProp("moves", value) }

  /** Two kinds no Pokémon is:  only in the games' code */
  static { this.declareProp("isReal", { declaredAt: { path: "/Pokemon.spell", start: 5124, end: 5285 }, readsFrom: ["@spell/examples/PokeSpell#poke_api"] }) }
  get isReal() {
    return this.name !== "unknown" && this.name !== "shadow" && this.name !== "stellar"
  }

  /** Each kind's colour, as the games paint it */
  static { this.declareProp("colour", { declaredAt: { path: "/Pokemon.spell", start: 5288, end: 5981 }, readsFrom: ["@spell/examples/PokeSpell#poke_api"] }) }
  get colour() {
    if (this.name === "fire") return "red"
    if (this.name === "water" || this.name === "ice") return "blue"
    if (this.name === "grass" || this.name === "bug") return "green"
    if (this.name === "electric") return "yellow"
    if (this.name === "psychic" || this.name === "fairy") return "pink"
    if (this.name === "poison" || this.name === "ghost") return "purple"
    if (this.name === "dragon") return "violet"
    if (this.name === "ground" || this.name === "rock" || this.name === "fighting") return "brown"
    if (this.name === "flying") return "teal"
    if (this.name === "dark") return "black"
    if (this.name === "steel") return "grey"
    return "orange"
  }

  /** See every Pokémon of this kind */
  pick() {
    return core.steps(this, function* pick() {
      pokedex.pickedKind = this
      pokedex.showing = undefined
    })
  }

  /** A big button:  press it to see every Pokémon of this kind */
  draw() {
    return h("ui-button", {
      class: "kind",
      color: () => this.colour,
      size: "large",
      font: "title-caps",
      onClick: core.pressed(this, () => core.steps(this, function* () { yield this.pick() })),
      style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
    }, () => this.name)
  }

  static savedIn = {
    place: "@spell/examples/PokeSpell#poke_api",
    collection: "types",
    times: ["created", "modified"], select: ["number", "name", "pokemon"] }

  // - it lives in poke api
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 3219, end: 3239 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in poke api
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 3219, end: 3239 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}
core.describeAction(Type, "pick", { title: "Pick It", undoneAs: "Pick It" })

export class Ability extends Thing {
  // - its "number" is a number, stored as "id"
  static { this.declareProp("number", { type: "number", storedAs: "id", declaredAt: { path: "/PokeSpell.api.spell", start: 3671, end: 3711 } }) }
  get number() { return this.getProp("number") }
  set number(value) { this.setProp("number", value) }

  // - its "name" is text
  static { this.declareProp("name", { type: "text", declaredAt: { path: "/PokeSpell.api.spell", start: 3713, end: 3731 } }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "main series" is yes or no, stored as "is_main_series"
  static { this.declareProp("mainSeries", { type: "choice", storedAs: "is_main_series", declaredAt: { path: "/PokeSpell.api.spell", start: 3733, end: 3791 } }) }
  get mainSeries() { return this.getProp("mainSeries") }
  set mainSeries(value) { this.setProp("mainSeries", value) }

  // - its "generation" is a generation
  static { this.declareProp("generation", { type: "Generation", link: true, declaredAt: { path: "/PokeSpell.api.spell", start: 3793, end: 3825 } }) }
  get generation() { return core.linked(this, "generation", Generation) }
  set generation(value) { this.setProp("generation", value) }

  // - its "names" is a list of names
  static { this.declareProp("names", { itemType: "Name", init: () => new List({ instanceType: "Name" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3827, end: 3857 } }) }
  get names() { return this.getProp("names") }
  set names(value) { this.setProp("names", value) }

  // - its "effect entries" is a list of effect entries
  static { this.declareProp("effectEntries", { itemType: "EffectEntry", init: () => new List({ instanceType: "EffectEntry" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3859, end: 3907 } }) }
  get effectEntries() { return this.getProp("effectEntries") }
  set effectEntries(value) { this.setProp("effectEntries", value) }

  // - its "effect changes" is a list of effect changes
  static { this.declareProp("effectChanges", { itemType: "EffectChange", init: () => new List({ instanceType: "EffectChange" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3909, end: 3957 } }) }
  get effectChanges() { return this.getProp("effectChanges") }
  set effectChanges(value) { this.setProp("effectChanges", value) }

  // - its "flavor text entries" is a list of flavor text entries
  static { this.declareProp("flavorTextEntries", { itemType: "FlavorTextEntry", init: () => new List({ instanceType: "FlavorTextEntry" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3959, end: 4017 } }) }
  get flavorTextEntries() { return this.getProp("flavorTextEntries") }
  set flavorTextEntries(value) { this.setProp("flavorTextEntries", value) }

  // - its "pokemon" is a list of ability pokemon
  static { this.declareProp("pokemon", { itemType: "AbilityPokemon", init: () => new List({ instanceType: "AbilityPokemon" }), declaredAt: { path: "/PokeSpell.api.spell", start: 4019, end: 4061 } }) }
  get pokemon() { return this.getProp("pokemon") }
  set pokemon(value) { this.setProp("pokemon", value) }

  static savedIn = {
    place: "@spell/examples/PokeSpell#poke_api",
    collection: "abilities",
    times: ["created", "modified"], select: ["number", "name", "pokemon"] }

  // - it lives in poke api
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 3649, end: 3669 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in poke api
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 3649, end: 3669 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class Move extends Thing {
  // - its "number" is a number, stored as "id"
  static { this.declareProp("number", { type: "number", storedAs: "id", declaredAt: { path: "/PokeSpell.api.spell", start: 4106, end: 4146 } }) }
  get number() { return this.getProp("number") }
  set number(value) { this.setProp("number", value) }

  // - its "name" is text
  static { this.declareProp("name", { type: "text", declaredAt: { path: "/PokeSpell.api.spell", start: 4148, end: 4166 } }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "accuracy" is a number
  static { this.declareProp("accuracy", { type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 4168, end: 4194 } }) }
  get accuracy() { return this.getProp("accuracy") }
  set accuracy(value) { this.setProp("accuracy", value) }

  // - its "pp" is a number
  static { this.declareProp("pp", { type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 4196, end: 4216 } }) }
  get pp() { return this.getProp("pp") }
  set pp(value) { this.setProp("pp", value) }

  // - its "priority" is a number
  static { this.declareProp("priority", { type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 4218, end: 4244 } }) }
  get priority() { return this.getProp("priority") }
  set priority(value) { this.setProp("priority", value) }

  // - its "power" is a number
  static { this.declareProp("power", { type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 4246, end: 4269 } }) }
  get power() { return this.getProp("power") }
  set power(value) { this.setProp("power", value) }

  // - its "contest combos" is a contest combo
  static { this.declareProp("contestCombos", { type: "ContestCombo", declaredAt: { path: "/PokeSpell.api.spell", start: 4271, end: 4310 } }) }
  get contestCombos() { return this.getProp("contestCombos") }
  set contestCombos(value) { this.setProp("contestCombos", value) }

  // - its "contest type" is a poke api name
  static { this.declareProp("contestType", { type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 4312, end: 4349 } }) }
  get contestType() { return this.getProp("contestType") }
  set contestType(value) { this.setProp("contestType", value) }

  // - its "contest effect" is a poke api name
  static { this.declareProp("contestEffect", { type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 4351, end: 4390 } }) }
  get contestEffect() { return this.getProp("contestEffect") }
  set contestEffect(value) { this.setProp("contestEffect", value) }

  // - its "damage class" is a poke api name
  static { this.declareProp("damageClass", { type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 4392, end: 4429 } }) }
  get damageClass() { return this.getProp("damageClass") }
  set damageClass(value) { this.setProp("damageClass", value) }

  // - its "effect entries" is a list of effect entries
  static { this.declareProp("effectEntries", { itemType: "EffectEntry", init: () => new List({ instanceType: "EffectEntry" }), declaredAt: { path: "/PokeSpell.api.spell", start: 4431, end: 4479 } }) }
  get effectEntries() { return this.getProp("effectEntries") }
  set effectEntries(value) { this.setProp("effectEntries", value) }

  // - its "effect changes" is a list of text
  static { this.declareProp("effectChanges", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/PokeSpell.api.spell", start: 4481, end: 4519 } }) }
  get effectChanges() { return this.getProp("effectChanges") }
  set effectChanges(value) { this.setProp("effectChanges", value) }

  // - its "generation" is a generation
  static { this.declareProp("generation", { type: "Generation", link: true, declaredAt: { path: "/PokeSpell.api.spell", start: 4521, end: 4553 } }) }
  get generation() { return core.linked(this, "generation", Generation) }
  set generation(value) { this.setProp("generation", value) }

  // - its "meta" is a meta
  static { this.declareProp("meta", { type: "Meta", declaredAt: { path: "/PokeSpell.api.spell", start: 4555, end: 4575 } }) }
  get meta() { return this.getProp("meta") }
  set meta(value) { this.setProp("meta", value) }

  // - its "names" is a list of names
  static { this.declareProp("names", { itemType: "Name", init: () => new List({ instanceType: "Name" }), declaredAt: { path: "/PokeSpell.api.spell", start: 4577, end: 4607 } }) }
  get names() { return this.getProp("names") }
  set names(value) { this.setProp("names", value) }

  // - its "past values" is a list of past values
  static { this.declareProp("pastValues", { itemType: "PastValue", init: () => new List({ instanceType: "PastValue" }), declaredAt: { path: "/PokeSpell.api.spell", start: 4609, end: 4651 } }) }
  get pastValues() { return this.getProp("pastValues") }
  set pastValues(value) { this.setProp("pastValues", value) }

  // - its "stat changes" is a list of text
  static { this.declareProp("statChanges", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/PokeSpell.api.spell", start: 4653, end: 4689 } }) }
  get statChanges() { return this.getProp("statChanges") }
  set statChanges(value) { this.setProp("statChanges", value) }

  // - its "super contest effect" is a poke api name
  static { this.declareProp("superContestEffect", { type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 4691, end: 4736 } }) }
  get superContestEffect() { return this.getProp("superContestEffect") }
  set superContestEffect(value) { this.setProp("superContestEffect", value) }

  // - its "target" is a poke api name
  static { this.declareProp("target", { type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 4738, end: 4769 } }) }
  get target() { return this.getProp("target") }
  set target(value) { this.setProp("target", value) }

  // - its "kind" is a type, stored as "type"
  static { this.declareProp("kind", { type: "Type", storedAs: "type", link: true, declaredAt: { path: "/PokeSpell.api.spell", start: 4771, end: 4809 } }) }
  get kind() { return core.linked(this, "kind", Type) }
  set kind(value) { this.setProp("kind", value) }

  // - its "machines" is a list of text
  static { this.declareProp("machines", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/PokeSpell.api.spell", start: 4811, end: 4843 } }) }
  get machines() { return this.getProp("machines") }
  set machines(value) { this.setProp("machines", value) }

  // - its "flavor text entries" is a list of flavor text entries
  static { this.declareProp("flavorTextEntries", { itemType: "FlavorTextEntry", init: () => new List({ instanceType: "FlavorTextEntry" }), declaredAt: { path: "/PokeSpell.api.spell", start: 4845, end: 4903 } }) }
  get flavorTextEntries() { return this.getProp("flavorTextEntries") }
  set flavorTextEntries(value) { this.setProp("flavorTextEntries", value) }

  // - its "learned by pokemon" is a list of pokemon
  static { this.declareProp("learnedByPokemon", { itemType: "Pokemon", init: () => new List({ instanceType: "Pokemon" }), declaredAt: { path: "/PokeSpell.api.spell", start: 4905, end: 4950 } }) }
  get learnedByPokemon() { return core.linked(this, "learnedByPokemon", Pokemon) }
  set learnedByPokemon(value) { this.setProp("learnedByPokemon", value) }

  static savedIn = {
    place: "@spell/examples/PokeSpell#poke_api",
    collection: "moves",
    times: ["created", "modified"], select: ["number", "name", "kind"] }

  // - it lives in poke api
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 4084, end: 4104 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in poke api
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 4084, end: 4104 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class EvolutionChain extends Thing {
  // - its "number" is a number, stored as "id"
  static { this.declareProp("number", { type: "number", storedAs: "id", declaredAt: { path: "/PokeSpell.api.spell", start: 5007, end: 5047 } }) }
  get number() { return this.getProp("number") }
  set number(value) { this.setProp("number", value) }

  // - its "chain" is a chain
  static { this.declareProp("chain", { type: "Chain", declaredAt: { path: "/PokeSpell.api.spell", start: 5049, end: 5071 } }) }
  get chain() { return this.getProp("chain") }
  set chain(value) { this.setProp("chain", value) }

  static savedIn = {
    place: "@spell/examples/PokeSpell#poke_api",
    collection: "evolution_chains",
    times: ["created", "modified"], select: ["number", "chain"] }

  // - it lives in poke api
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 4985, end: 5005 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in poke api
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 4985, end: 5005 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class Generation extends Thing {
  // - its "number" is a number, stored as "id"
  static { this.declareProp("number", { type: "number", storedAs: "id", declaredAt: { path: "/PokeSpell.api.spell", start: 5122, end: 5162 } }) }
  get number() { return this.getProp("number") }
  set number(value) { this.setProp("number", value) }

  // - its "name" is text
  static { this.declareProp("name", { type: "text", declaredAt: { path: "/PokeSpell.api.spell", start: 5164, end: 5182 } }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "abilities" is a list of text
  static { this.declareProp("abilities", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/PokeSpell.api.spell", start: 5184, end: 5217 } }) }
  get abilities() { return this.getProp("abilities") }
  set abilities(value) { this.setProp("abilities", value) }

  // - its "main region" is a poke api name
  static { this.declareProp("mainRegion", { type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 5219, end: 5255 } }) }
  get mainRegion() { return this.getProp("mainRegion") }
  set mainRegion(value) { this.setProp("mainRegion", value) }

  // - its "moves" is a list of moves
  static { this.declareProp("moves", { itemType: "Move", init: () => new List({ instanceType: "Move" }), declaredAt: { path: "/PokeSpell.api.spell", start: 5257, end: 5287 } }) }
  get moves() { return core.linked(this, "moves", Move) }
  set moves(value) { this.setProp("moves", value) }

  // - its "names" is a list of names
  static { this.declareProp("names", { itemType: "Name", init: () => new List({ instanceType: "Name" }), declaredAt: { path: "/PokeSpell.api.spell", start: 5289, end: 5319 } }) }
  get names() { return this.getProp("names") }
  set names(value) { this.setProp("names", value) }

  // - its "pokemon species" is a list of pokemon species
  static { this.declareProp("pokemonSpecies", { itemType: "PokemonSpecies", init: () => new List({ instanceType: "PokemonSpecies" }), declaredAt: { path: "/PokeSpell.api.spell", start: 5321, end: 5371 } }) }
  get pokemonSpecies() { return core.linked(this, "pokemonSpecies", PokemonSpecies) }
  set pokemonSpecies(value) { this.setProp("pokemonSpecies", value) }

  // - its "types" is a list of types
  static { this.declareProp("types", { itemType: "Type", init: () => new List({ instanceType: "Type" }), declaredAt: { path: "/PokeSpell.api.spell", start: 5373, end: 5403 } }) }
  get types() { return core.linked(this, "types", Type) }
  set types(value) { this.setProp("types", value) }

  // - its "version groups" is a list of poke api names
  static { this.declareProp("versionGroups", { itemType: "PokeApiName", init: () => new List({ instanceType: "PokeApiName" }), declaredAt: { path: "/PokeSpell.api.spell", start: 5405, end: 5453 } }) }
  get versionGroups() { return this.getProp("versionGroups") }
  set versionGroups(value) { this.setProp("versionGroups", value) }

  static savedIn = {
    place: "@spell/examples/PokeSpell#poke_api",
    collection: "generations",
    times: ["created", "modified"], select: ["number", "name", "types"] }

  // - it lives in poke api
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 5100, end: 5120 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in poke api
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 5100, end: 5120 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class PokemonAbility extends Thing {
  // - its "hidden" is yes or no, stored as "is_hidden"
  static { this.declareProp("hidden", { type: "choice", storedAs: "is_hidden" }) }
  get hidden() { return this.getProp("hidden") }
  set hidden(value) { this.setProp("hidden", value) }

  // - its "slot" is a number
  static { this.declareProp("slot", { type: "number" }) }
  get slot() { return this.getProp("slot") }
  set slot(value) { this.setProp("slot", value) }

  // - its "ability" is an ability
  static { this.declareProp("ability", { type: "Ability", link: true }) }
  get ability() { return core.linked(this, "ability", Ability) }
  set ability(value) { this.setProp("ability", value) }
}

export class PastAbility extends Thing {
  // - its "generation" is a generation
  static { this.declareProp("generation", { type: "Generation", link: true }) }
  get generation() { return core.linked(this, "generation", Generation) }
  set generation(value) { this.setProp("generation", value) }

  // - its "abilities" is a list of past ability abilities
  static { this.declareProp("abilities", { itemType: "PastAbilityAbility", init: () => new List({ instanceType: "PastAbilityAbility" }) }) }
  get abilities() { return this.getProp("abilities") }
  set abilities(value) { this.setProp("abilities", value) }
}

export class PastAbilityAbility extends Thing {
  // - its "hidden" is yes or no, stored as "is_hidden"
  static { this.declareProp("hidden", { type: "choice", storedAs: "is_hidden" }) }
  get hidden() { return this.getProp("hidden") }
  set hidden(value) { this.setProp("hidden", value) }

  // - its "slot" is a number
  static { this.declareProp("slot", { type: "number" }) }
  get slot() { return this.getProp("slot") }
  set slot(value) { this.setProp("slot", value) }
}

export class GameIndex extends Thing {
  // - its "game index" is a number
  static { this.declareProp("gameIndex", { type: "number" }) }
  get gameIndex() { return this.getProp("gameIndex") }
  set gameIndex(value) { this.setProp("gameIndex", value) }

  // - its "version" is a poke api name
  static { this.declareProp("version", { type: "PokeApiName" }) }
  get version() { return this.getProp("version") }
  set version(value) { this.setProp("version", value) }
}

export class PokemonMove extends Thing {
  // - its "move" is a move
  static { this.declareProp("move", { type: "Move", link: true }) }
  get move() { return core.linked(this, "move", Move) }
  set move(value) { this.setProp("move", value) }

  // - its "version group details" is a list of version group details
  static { this.declareProp("versionGroupDetails", { itemType: "VersionGroupDetail", init: () => new List({ instanceType: "VersionGroupDetail" }) }) }
  get versionGroupDetails() { return this.getProp("versionGroupDetails") }
  set versionGroupDetails(value) { this.setProp("versionGroupDetails", value) }
}

export class VersionGroupDetail extends Thing {
  // - its "level learned at" is a number
  static { this.declareProp("levelLearnedAt", { type: "number" }) }
  get levelLearnedAt() { return this.getProp("levelLearnedAt") }
  set levelLearnedAt(value) { this.setProp("levelLearnedAt", value) }

  // - its "version group" is a poke api name
  static { this.declareProp("versionGroup", { type: "PokeApiName" }) }
  get versionGroup() { return this.getProp("versionGroup") }
  set versionGroup(value) { this.setProp("versionGroup", value) }

  // - its "move learn method" is a poke api name
  static { this.declareProp("moveLearnMethod", { type: "PokeApiName" }) }
  get moveLearnMethod() { return this.getProp("moveLearnMethod") }
  set moveLearnMethod(value) { this.setProp("moveLearnMethod", value) }

  // - its "order" is a number
  static { this.declareProp("order", { type: "number" }) }
  get order() { return this.getProp("order") }
  set order(value) { this.setProp("order", value) }
}

export class Sprite extends Thing {
  // - its "other" is an other
  static { this.declareProp("other", { type: "Other" }) }
  get other() { return this.getProp("other") }
  set other(value) { this.setProp("other", value) }

  /** an address */
  // - its "back shiny" is text
  //   -- an address
  static { this.declareProp("backShiny", { type: "text" }) }
  get backShiny() { return this.getProp("backShiny") }
  set backShiny(value) { this.setProp("backShiny", value) }

  /** an address */
  // - its "front shiny" is text
  //   -- an address
  static { this.declareProp("frontShiny", { type: "text" }) }
  get frontShiny() { return this.getProp("frontShiny") }
  set frontShiny(value) { this.setProp("frontShiny", value) }

  /** an address */
  // - its "back default" is text
  //   -- an address
  static { this.declareProp("backDefault", { type: "text" }) }
  get backDefault() { return this.getProp("backDefault") }
  set backDefault(value) { this.setProp("backDefault", value) }

  /** an address */
  // - its "front default" is text
  //   -- an address
  static { this.declareProp("frontDefault", { type: "text" }) }
  get frontDefault() { return this.getProp("frontDefault") }
  set frontDefault(value) { this.setProp("frontDefault", value) }
}

export class Other extends Thing {
  // - its "home" is a home
  static { this.declareProp("home", { type: "Home" }) }
  get home() { return this.getProp("home") }
  set home(value) { this.setProp("home", value) }

  // - its "showdown" is a showdown
  static { this.declareProp("showdown", { type: "Showdown" }) }
  get showdown() { return this.getProp("showdown") }
  set showdown(value) { this.setProp("showdown", value) }

  // - its "dream world" is a dream world
  static { this.declareProp("dreamWorld", { type: "DreamWorld" }) }
  get dreamWorld() { return this.getProp("dreamWorld") }
  set dreamWorld(value) { this.setProp("dreamWorld", value) }

  // - its "official artwork" is an official artwork
  static { this.declareProp("officialArtwork", { type: "OfficialArtwork" }) }
  get officialArtwork() { return this.getProp("officialArtwork") }
  set officialArtwork(value) { this.setProp("officialArtwork", value) }
}

export class Home extends Thing {
  /** an address */
  // - its "front shiny" is text
  //   -- an address
  static { this.declareProp("frontShiny", { type: "text" }) }
  get frontShiny() { return this.getProp("frontShiny") }
  set frontShiny(value) { this.setProp("frontShiny", value) }

  /** an address */
  // - its "front default" is text
  //   -- an address
  static { this.declareProp("frontDefault", { type: "text" }) }
  get frontDefault() { return this.getProp("frontDefault") }
  set frontDefault(value) { this.setProp("frontDefault", value) }
}

export class Showdown extends Thing {
  /** an address */
  // - its "back shiny" is text
  //   -- an address
  static { this.declareProp("backShiny", { type: "text" }) }
  get backShiny() { return this.getProp("backShiny") }
  set backShiny(value) { this.setProp("backShiny", value) }

  /** an address */
  // - its "front shiny" is text
  //   -- an address
  static { this.declareProp("frontShiny", { type: "text" }) }
  get frontShiny() { return this.getProp("frontShiny") }
  set frontShiny(value) { this.setProp("frontShiny", value) }

  /** an address */
  // - its "back default" is text
  //   -- an address
  static { this.declareProp("backDefault", { type: "text" }) }
  get backDefault() { return this.getProp("backDefault") }
  set backDefault(value) { this.setProp("backDefault", value) }

  /** an address */
  // - its "front default" is text
  //   -- an address
  static { this.declareProp("frontDefault", { type: "text" }) }
  get frontDefault() { return this.getProp("frontDefault") }
  set frontDefault(value) { this.setProp("frontDefault", value) }
}

export class DreamWorld extends Thing {
  /** an address */
  // - its "front default" is text
  //   -- an address
  static { this.declareProp("frontDefault", { type: "text" }) }
  get frontDefault() { return this.getProp("frontDefault") }
  set frontDefault(value) { this.setProp("frontDefault", value) }
}

export class OfficialArtwork extends Thing {
  /** an address */
  // - its "front shiny" is text
  //   -- an address
  static { this.declareProp("frontShiny", { type: "text" }) }
  get frontShiny() { return this.getProp("frontShiny") }
  set frontShiny(value) { this.setProp("frontShiny", value) }

  /** an address */
  // - its "front default" is text
  //   -- an address
  static { this.declareProp("frontDefault", { type: "text" }) }
  get frontDefault() { return this.getProp("frontDefault") }
  set frontDefault(value) { this.setProp("frontDefault", value) }
}

export class Cry extends Thing {
  /** an address */
  // - its "latest" is text
  //   -- an address
  static { this.declareProp("latest", { type: "text" }) }
  get latest() { return this.getProp("latest") }
  set latest(value) { this.setProp("latest", value) }

  /** an address */
  // - its "legacy" is text
  //   -- an address
  static { this.declareProp("legacy", { type: "text" }) }
  get legacy() { return this.getProp("legacy") }
  set legacy(value) { this.setProp("legacy", value) }
}

export class Stat extends Thing {
  // - its "base stat" is a number
  static { this.declareProp("baseStat", { type: "number" }) }
  get baseStat() { return this.getProp("baseStat") }
  set baseStat(value) { this.setProp("baseStat", value) }

  // - its "effort" is a number
  static { this.declareProp("effort", { type: "number" }) }
  get effort() { return this.getProp("effort") }
  set effort(value) { this.setProp("effort", value) }

  // - its "stat" is a poke api name
  static { this.declareProp("stat", { type: "PokeApiName" }) }
  get stat() { return this.getProp("stat") }
  set stat(value) { this.setProp("stat", value) }

  /** What it means, in plain words, by the name PokéAPI gives it */
  get word() {
    const name = this.stat?.name
    if (name === "hp") return "Health"
    if (name === "attack") return "Attack"
    if (name === "defense") return "Defence"
    if (name === "special-attack") return "Special attack"
    if (name === "special-defense") return "Special defence"
    return "Speed"
  }
}

export class PastStat extends Thing {
  // - its "generation" is a generation
  static { this.declareProp("generation", { type: "Generation", link: true }) }
  get generation() { return core.linked(this, "generation", Generation) }
  set generation(value) { this.setProp("generation", value) }

  // - its "stats" is a list of stats
  static { this.declareProp("stats", { itemType: "Stat", init: () => new List({ instanceType: "Stat" }) }) }
  get stats() { return this.getProp("stats") }
  set stats(value) { this.setProp("stats", value) }
}

export class PokemonType extends Thing {
  // - its "slot" is a number
  static { this.declareProp("slot", { type: "number" }) }
  get slot() { return this.getProp("slot") }
  set slot(value) { this.setProp("slot", value) }

  // - its "kind" is a type, stored as "type"
  static { this.declareProp("kind", { type: "Type", storedAs: "type", link: true }) }
  get kind() { return core.linked(this, "kind", Type) }
  set kind(value) { this.setProp("kind", value) }

  /** One of a Pokémon's kinds:  a label of its colour */
  static drawsWaiting = true
  draw() {
    return h("ui-label", { class: "kind", color: () => this.kind?.colour, size: "huge", font: "title-caps" },
      () => core.whileWaiting(() => this.kind?.name)
    )
  }
}

export class PokedexNumber extends Thing {
  // - its "entry number" is a number
  static { this.declareProp("entryNumber", { type: "number" }) }
  get entryNumber() { return this.getProp("entryNumber") }
  set entryNumber(value) { this.setProp("entryNumber", value) }

  // - its "pokedex" is a poke api name
  static { this.declareProp("pokedex", { type: "PokeApiName" }) }
  get pokedex() { return this.getProp("pokedex") }
  set pokedex(value) { this.setProp("pokedex", value) }
}

export class Name extends Thing {
  // - its "name" is text
  static { this.declareProp("name", { type: "text" }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "language" is a poke api name
  static { this.declareProp("language", { type: "PokeApiName" }) }
  get language() { return this.getProp("language") }
  set language(value) { this.setProp("language", value) }
}

export class PalParkEncounter extends Thing {
  // - its "base score" is a number
  static { this.declareProp("baseScore", { type: "number" }) }
  get baseScore() { return this.getProp("baseScore") }
  set baseScore(value) { this.setProp("baseScore", value) }

  // - its "rate" is a number
  static { this.declareProp("rate", { type: "number" }) }
  get rate() { return this.getProp("rate") }
  set rate(value) { this.setProp("rate", value) }

  // - its "area" is a poke api name
  static { this.declareProp("area", { type: "PokeApiName" }) }
  get area() { return this.getProp("area") }
  set area(value) { this.setProp("area", value) }
}

export class FlavorTextEntry extends Thing {
  // - its "flavor text" is text
  static { this.declareProp("flavorText", { type: "text" }) }
  get flavorText() { return this.getProp("flavorText") }
  set flavorText(value) { this.setProp("flavorText", value) }

  // - its "language" is a poke api name
  static { this.declareProp("language", { type: "PokeApiName" }) }
  get language() { return this.getProp("language") }
  set language(value) { this.setProp("language", value) }

  // - its "version" is a poke api name
  static { this.declareProp("version", { type: "PokeApiName" }) }
  get version() { return this.getProp("version") }
  set version(value) { this.setProp("version", value) }
}

export class Genus extends Thing {
  // - its "genus" is text
  static { this.declareProp("genus", { type: "text" }) }
  get genus() { return this.getProp("genus") }
  set genus(value) { this.setProp("genus", value) }

  // - its "language" is a poke api name
  static { this.declareProp("language", { type: "PokeApiName" }) }
  get language() { return this.getProp("language") }
  set language(value) { this.setProp("language", value) }
}

export class Variety extends Thing {
  // - its "default" is yes or no, stored as "is_default"
  static { this.declareProp("default", { type: "choice", storedAs: "is_default" }) }
  get default() { return this.getProp("default") }
  set default(value) { this.setProp("default", value) }

  // - its "pokemon" is a pokemon
  static { this.declareProp("pokemon", { type: "Pokemon", link: true }) }
  get pokemon() { return core.linked(this, "pokemon", Pokemon) }
  set pokemon(value) { this.setProp("pokemon", value) }
}

export class DamageRelation extends Thing {
  // - its "no damage to" is a list of types
  static { this.declareProp("noDamageTo", { itemType: "Type", init: () => new List({ instanceType: "Type" }) }) }
  get noDamageTo() { return core.linked(this, "noDamageTo", Type) }
  set noDamageTo(value) { this.setProp("noDamageTo", value) }

  // - its "half damage to" is a list of types
  static { this.declareProp("halfDamageTo", { itemType: "Type", init: () => new List({ instanceType: "Type" }) }) }
  get halfDamageTo() { return core.linked(this, "halfDamageTo", Type) }
  set halfDamageTo(value) { this.setProp("halfDamageTo", value) }

  // - its "double damage to" is a list of types
  static { this.declareProp("doubleDamageTo", { itemType: "Type", init: () => new List({ instanceType: "Type" }) }) }
  get doubleDamageTo() { return core.linked(this, "doubleDamageTo", Type) }
  set doubleDamageTo(value) { this.setProp("doubleDamageTo", value) }

  // - its "no damage from" is a list of types
  static { this.declareProp("noDamageFrom", { itemType: "Type", init: () => new List({ instanceType: "Type" }) }) }
  get noDamageFrom() { return core.linked(this, "noDamageFrom", Type) }
  set noDamageFrom(value) { this.setProp("noDamageFrom", value) }

  // - its "half damage from" is a list of types
  static { this.declareProp("halfDamageFrom", { itemType: "Type", init: () => new List({ instanceType: "Type" }) }) }
  get halfDamageFrom() { return core.linked(this, "halfDamageFrom", Type) }
  set halfDamageFrom(value) { this.setProp("halfDamageFrom", value) }

  // - its "double damage from" is a list of types
  static { this.declareProp("doubleDamageFrom", { itemType: "Type", init: () => new List({ instanceType: "Type" }) }) }
  get doubleDamageFrom() { return core.linked(this, "doubleDamageFrom", Type) }
  set doubleDamageFrom(value) { this.setProp("doubleDamageFrom", value) }
}

export class TypePokemon extends Thing {
  // - its "slot" is a number
  static { this.declareProp("slot", { type: "number" }) }
  get slot() { return this.getProp("slot") }
  set slot(value) { this.setProp("slot", value) }

  // - its "pokemon" is a pokemon
  static { this.declareProp("pokemon", { type: "Pokemon", link: true }) }
  get pokemon() { return core.linked(this, "pokemon", Pokemon) }
  set pokemon(value) { this.setProp("pokemon", value) }

  /** One Pokémon of a kind */
  static drawsWaiting = true
  draw() {
    return core.drawThing(this.pokemon)
  }
}

export class EffectEntry extends Thing {
  // - its "effect" is text
  static { this.declareProp("effect", { type: "text" }) }
  get effect() { return this.getProp("effect") }
  set effect(value) { this.setProp("effect", value) }

  // - its "short effect" is text
  static { this.declareProp("shortEffect", { type: "text" }) }
  get shortEffect() { return this.getProp("shortEffect") }
  set shortEffect(value) { this.setProp("shortEffect", value) }

  // - its "language" is a poke api name
  static { this.declareProp("language", { type: "PokeApiName" }) }
  get language() { return this.getProp("language") }
  set language(value) { this.setProp("language", value) }
}

export class EffectChange extends Thing {
  // - its "version group" is a poke api name
  static { this.declareProp("versionGroup", { type: "PokeApiName" }) }
  get versionGroup() { return this.getProp("versionGroup") }
  set versionGroup(value) { this.setProp("versionGroup", value) }

  // - its "effect entries" is a list of effect entries
  static { this.declareProp("effectEntries", { itemType: "EffectEntry", init: () => new List({ instanceType: "EffectEntry" }) }) }
  get effectEntries() { return this.getProp("effectEntries") }
  set effectEntries(value) { this.setProp("effectEntries", value) }
}

export class AbilityPokemon extends Thing {
  // - its "hidden" is yes or no, stored as "is_hidden"
  static { this.declareProp("hidden", { type: "choice", storedAs: "is_hidden" }) }
  get hidden() { return this.getProp("hidden") }
  set hidden(value) { this.setProp("hidden", value) }

  // - its "slot" is a number
  static { this.declareProp("slot", { type: "number" }) }
  get slot() { return this.getProp("slot") }
  set slot(value) { this.setProp("slot", value) }

  // - its "pokemon" is a pokemon
  static { this.declareProp("pokemon", { type: "Pokemon", link: true }) }
  get pokemon() { return core.linked(this, "pokemon", Pokemon) }
  set pokemon(value) { this.setProp("pokemon", value) }
}

export class ContestCombo extends Thing {
  // - its "normal" is a normal
  static { this.declareProp("normal", { type: "Normal" }) }
  get normal() { return this.getProp("normal") }
  set normal(value) { this.setProp("normal", value) }

  // - its "super" is a super
  static { this.declareProp("super", { type: "Super" }) }
  get super() { return this.getProp("super") }
  set super(value) { this.setProp("super", value) }
}

export class Normal extends Thing {
  // - its "use before" is a list of moves
  static { this.declareProp("useBefore", { itemType: "Move", init: () => new List({ instanceType: "Move" }) }) }
  get useBefore() { return core.linked(this, "useBefore", Move) }
  set useBefore(value) { this.setProp("useBefore", value) }

  // - its "use after" is a list of moves
  static { this.declareProp("useAfter", { itemType: "Move", init: () => new List({ instanceType: "Move" }) }) }
  get useAfter() { return core.linked(this, "useAfter", Move) }
  set useAfter(value) { this.setProp("useAfter", value) }
}

export class Super extends Thing {}

export class Meta extends Thing {
  // - its "ailment" is a poke api name
  static { this.declareProp("ailment", { type: "PokeApiName" }) }
  get ailment() { return this.getProp("ailment") }
  set ailment(value) { this.setProp("ailment", value) }

  // - its "category" is a poke api name
  static { this.declareProp("category", { type: "PokeApiName" }) }
  get category() { return this.getProp("category") }
  set category(value) { this.setProp("category", value) }

  // - its "drain" is a number
  static { this.declareProp("drain", { type: "number" }) }
  get drain() { return this.getProp("drain") }
  set drain(value) { this.setProp("drain", value) }

  // - its "healing" is a number
  static { this.declareProp("healing", { type: "number" }) }
  get healing() { return this.getProp("healing") }
  set healing(value) { this.setProp("healing", value) }

  // - its "crit rate" is a number
  static { this.declareProp("critRate", { type: "number" }) }
  get critRate() { return this.getProp("critRate") }
  set critRate(value) { this.setProp("critRate", value) }

  // - its "ailment chance" is a number
  static { this.declareProp("ailmentChance", { type: "number" }) }
  get ailmentChance() { return this.getProp("ailmentChance") }
  set ailmentChance(value) { this.setProp("ailmentChance", value) }

  // - its "flinch chance" is a number
  static { this.declareProp("flinchChance", { type: "number" }) }
  get flinchChance() { return this.getProp("flinchChance") }
  set flinchChance(value) { this.setProp("flinchChance", value) }

  // - its "stat chance" is a number
  static { this.declareProp("statChance", { type: "number" }) }
  get statChance() { return this.getProp("statChance") }
  set statChance(value) { this.setProp("statChance", value) }
}

export class PastValue extends Thing {
  // - its "effect entries" is a list of text
  static { this.declareProp("effectEntries", { itemType: "text", init: () => new List({ instanceType: "text" }) }) }
  get effectEntries() { return this.getProp("effectEntries") }
  set effectEntries(value) { this.setProp("effectEntries", value) }

  // - its "kind" is a type, stored as "type"
  static { this.declareProp("kind", { type: "Type", storedAs: "type", link: true }) }
  get kind() { return core.linked(this, "kind", Type) }
  set kind(value) { this.setProp("kind", value) }

  // - its "version group" is a poke api name
  static { this.declareProp("versionGroup", { type: "PokeApiName" }) }
  get versionGroup() { return this.getProp("versionGroup") }
  set versionGroup(value) { this.setProp("versionGroup", value) }
}

export class Chain extends Thing {
  // - its "baby" is yes or no, stored as "is_baby"
  static { this.declareProp("baby", { type: "choice", storedAs: "is_baby" }) }
  get baby() { return this.getProp("baby") }
  set baby(value) { this.setProp("baby", value) }

  // - its "species" is a pokemon species
  static { this.declareProp("species", { type: "PokemonSpecies", link: true }) }
  get species() { return core.linked(this, "species", PokemonSpecies) }
  set species(value) { this.setProp("species", value) }

  // - its "evolution details" is a list of text
  static { this.declareProp("evolutionDetails", { itemType: "text", init: () => new List({ instanceType: "text" }) }) }
  get evolutionDetails() { return this.getProp("evolutionDetails") }
  set evolutionDetails(value) { this.setProp("evolutionDetails", value) }

  // - its "evolves to" is a list of chains
  static { this.declareProp("evolvesTo", { itemType: "Chain", init: () => new List({ instanceType: "Chain" }) }) }
  get evolvesTo() { return this.getProp("evolvesTo") }
  set evolvesTo(value) { this.setProp("evolvesTo", value) }

  draw() {
    return h("ui-stack", { direction: "horizontal", align: "center", spacing: "sm", stackable: "34em" },
      () => core.whileWaiting(() => core.drawThing(this.species)),
      () => core.drawIf(() => !core.isEmpty(this.evolvesTo), () => [
        h("ui-icon", { name: "chevron right", size: "large", rotated: "when stacked" }),
        h("ui-stack", { direction: "horizontal", wrap: true, align: "center", justify: "center", spacing: "sm" },
          h("slot", { name: "branches" }, () => this.drawBranches())
        )
      ])
    )
  }

  drawBranches() {
    // What it becomes:  one, or several side by side, wrapping when they don't fit
    return core.drawEach(this.evolvesTo, (chain) => core.drawThing(chain))
  }
}

export class PokeApiName extends Thing {
  // - its "name" is text
  static { this.declareProp("name", { type: "text" }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  /** never read:  its collection wasn't asked for */
  // - its "address" is text, stored as "url"
  //   -- never read: its collection wasn't asked for
  static { this.declareProp("address", { type: "text", storedAs: "url" }) }
  get address() { return this.getProp("address") }
  set address(value) { this.setProp("address", value) }
}

export class PokeApi extends Place {}
export const pokeApi = core.place(new PokeApi(), {
  name: "@spell/examples/PokeSpell#poke_api",
  kind: "web server",
  at: "https://pokeapi.co/api/v2",
  idColumn: "url",
  rowsIn: "results",
  nextPageIn: "next",
  pageSize: 2000,
  listsGive: ["name"],
  checkedEvery: 86400,
  keptOnDevice: true,
  namesLike: "base_experience",
  collections: {
    pokemon: { at: "/pokemon" },
    pokemonSpecies: { at: "/pokemon-species" },
    types: { at: "/type" },
    abilities: { at: "/ability" },
    moves: { at: "/move" },
    evolutionChains: { at: "/evolution-chain" },
    generations: { at: "/generation" }
  }
})

// -----------
core.heading("Your favourites:  kept on this device")
///////////////////////////////////////////
// ## Your favourites:  kept on this device
///////////////////////////////////////////

export class Favourite extends Thing {
  // - its "name" is text
  static { this.declareProp("name", { type: "text", declaredAt: { path: "/Favourites.api.spell", start: 307, end: 325 } }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  /** the pokemon's own, at PokéAPI */
  // - its "address" is text
  //   -- the pokemon's own, at PokéAPI
  static { this.declareProp("address", { type: "text", declaredAt: { path: "/Favourites.api.spell", start: 327, end: 383 } }) }
  get address() { return this.getProp("address") }
  set address(value) { this.setProp("address", value) }

  static { this.declareProp("pokemon", { declaredAt: { path: "/Pokemon.spell", start: 7675, end: 7727 }, readsFrom: ["@spell/examples/PokeSpell#poke_api", "@spell/examples/PokeSpell#my_favourites"] }) }
  get pokemon() { return core.waitedValue(this, "pokemon", async () => {
    return await core.savedThingWithId(Pokemon, this.address)
  }, () => [this.address]) }

  static drawsWaiting = true
  draw() {
    return core.drawThing(this.pokemon)
  }

  static savedIn = {
    place: "@spell/examples/PokeSpell#my_favourites",
    collection: "favourites",
    times: ["created", "modified"]
  }

  // - it lives in my favourites
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/Favourites.api.spell", start: 280, end: 305 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in my favourites
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/Favourites.api.spell", start: 280, end: 305 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

/**
 * The Pokémon you love, kept in this browser, beside PokéAPI's own:  one program shows both.
 * Change the next line to keep them somewhere else, and nothing else changes.
 */
export class MyFavourite extends Place {}
export const myFavourites = core.place(new MyFavourite(), { name: "@spell/examples/PokeSpell#my_favourites", kind: "database on this device" })

// -----------
core.heading("A Pokémon:  its card, its own page, and its family")
////////////////////////////////////////////////////////
// ## A Pokémon:  its card, its own page, and its family
////////////////////////////////////////////////////////
// Each adds to its type in PokeSpell.api.spell, with `<extend>`:  so looking at PokéAPI again never touches a line of this.

core.heading("One of a Pokémon's six numbers")
//# One of a Pokémon's six numbers

core.heading("A kind of Pokémon:  fire, water, grass ...")
//# A kind of Pokémon:  fire, water, grass ...

core.heading("A family:  how a Pokémon evolves")
//////////////////////////////////////
// ## A family:  how a Pokémon evolves
//////////////////////////////////////
// PokéAPI keeps a family as a chain:  its first species, and the chains each one becomes, each with the chains it becomes.
// So a chain draws its species, then an arrow and the chains it becomes, side by side:
// Bulbasaur > Ivysaur > Venusaur is one row, and Eevee's eight evolutions sit together after its arrow.

core.heading("A favourite:  kept on this device, it draws the Pokémon it's of")
//# A favourite:  kept on this device, it draws the Pokémon it's of

// -----------
core.heading("Who's that Pokémon?")
/////////////////////////
// ## Who's that Pokémon?
/////////////////////////
// A Pokémon hides in its shadow:  pick its name from four, and it steps into the light.
// Only the first 151, from the very first games:  their names are the ones most kids know.

export class Guess extends Thing {
  // - its "hiding" is a pokemon
  static { this.declareProp("hiding", { type: "Pokemon", link: true }) }
  get hiding() { return core.linked(this, "hiding", Pokemon) }
  set hiding(value) { this.setProp("hiding", value) }

  // "choices" is a new list of pokemon
  static { this.declareProp("choices", { itemType: "Pokemon", init: () => new List({ instanceType: "Pokemon" }) }) }
  get choices() { return core.linked(this, "choices", Pokemon) }
  set choices(value) { this.setProp("choices", value) }

  // - its "guessed" is a pokemon
  static { this.declareProp("guessed", { type: "Pokemon", link: true }) }
  get guessed() { return core.linked(this, "guessed", Pokemon) }
  set guessed(value) { this.setProp("guessed", value) }

  get foundOut() {
    return this.guessed !== undefined
  }

  get right() {
    return this.guessed === this.hiding
  }

  /** In the shadow, until you've guessed */
  get look() {
    if (this.foundOut) return "shadow found"
    return "shadow"
  }

  /** Four from the first 151, and one of them hides */
  playAgain() {
    return core.steps(this, function* playAgain() {
      const firstOnes = core.rangeStartingAt((yield core.savedThings(Pokemon)), 0, 151)
      this.choices = core.randomItemsOf(firstOnes, 4)
      this.hiding = core.randomItemOf(yield core.answerOf(this, "choices"))
      this.guessed = undefined
    })
  }

  static drawsWaiting = true
  draw() {
    if (this.hiding) {
      return [
        h("ui-segment", { class: () => this.look, align: "center" },
          () => core.drawWaiting(() => h("ui-image", { class: "art", align: "center", src: () => this.hiding?.picture, alt: "A Pokémon, hiding" }), "ui-image")
        ),
        h("slot", { name: "answer" }, () => this.drawAnswer())
      ]
    } else {
      return h("ui-segment", { class: "shadow", align: "center" },
        h("ui-header", { size: "huge" }, "Who's that Pokémon?"),
        h("ui-button", {
          color: "yellow",
          size: "massive",
          appearance: "pill raised",
          onClick: core.pressed(this, () => core.steps(this, function* () { yield this.playAgain() })),
          style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
        }, "Let's play!")
      )
    }
  }

  drawAnswer() { return core.drawWaiting(() => {
    if (this.foundOut) {
      return [
        this.right ? h("ui-header", { class: "said", size: "huge", align: "center", font: "title-caps", part: "answer" },
          "Yes!  It's ",
          () => core.whileWaiting(() => this.hiding?.name),
          "!"
        ) : h("ui-header", { class: "said", size: "huge", align: "center", font: "title-caps", part: "answer" },
          "It's ",
          () => core.whileWaiting(() => this.hiding?.name),
          "!"
        ),
        h("ui-stack", { direction: "horizontal", justify: "center", part: "answer" },
          h("ui-button", {
            color: "yellow",
            size: "massive",
            appearance: "pill raised",
            onClick: core.pressed(this, () => core.steps(this, function* () { yield this.playAgain() })),
            style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
          }, "Play again")
        )
      ]
    } else {
      return h("ui-stack", { direction: "horizontal", wrap: true, justify: "center", part: "answer" },
        h("slot", { name: "choice_buttons" }, () => this.drawChoiceButtons())
      )
    }
  }) }

  drawChoiceButtons() {
    return core.drawRead(() => this.choices, (choice) => h("ui-button", {
      color: "yellow",
      size: "huge",
      appearance: "pill raised",
      font: "title-caps",
      onClick: core.pressed(this, () => core.steps(this, function* () { this.guessed = choice })),
      style: "cursor:var(--ui-control-cursor,pointer);user-select:none",
      part: "choice_buttons"
    }, () => choice.name))
  }
}
core.describeAction(Guess, "playAgain", { title: "Play Again", undoneAs: "Play Again" })
// -----------
core.heading("PokéSpell")
///////////////
// ## PokéSpell
///////////////
// A Pokédex for kids:  look through every Pokémon, find one by name, keep your favourites, and guess who's hiding.
// Every Pokémon is in PokeSpell.api.spell, as `spell place ingest` wrote it;  your favourites are in Favourites.api.spell.
// How a Pokémon looks is in Pokemon.spell, and the guessing game in WhosThat.spell.

// Every button is a round-ended pill, unless it says otherwise
core.useDefaults("/PokeSpell.spell", {
  "ui-button": { appearance: "pill" }
})

export class Pokedex extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  // - its "tab" is text
  static { this.declareProp("tab", { type: "text" }) }
  get tab() { return this.getProp("tab") }
  set tab(value) { this.setProp("tab", value) }

  // - its "search" is text
  static { this.declareProp("search", { type: "text" }) }
  get search() { return this.getProp("search") }
  set search(value) { this.setProp("search", value) }

  // - its "showing" is a pokemon
  static { this.declareProp("showing", { type: "Pokemon", link: true }) }
  get showing() { return core.linked(this, "showing", Pokemon) }
  set showing(value) { this.setProp("showing", value) }

  // "trail" is a new list of pokemon
  static { this.declareProp("trail", { itemType: "Pokemon", init: () => new List({ instanceType: "Pokemon" }) }) }
  get trail() { return core.linked(this, "trail", Pokemon) }
  set trail(value) { this.setProp("trail", value) }

  // - its "picked kind" is a type
  static { this.declareProp("pickedKind", { type: "Type", link: true }) }
  get pickedKind() { return core.linked(this, "pickedKind", Type) }
  set pickedKind(value) { this.setProp("pickedKind", value) }

  // "game" is a new guess
  static { this.declareProp("game", { init: () => new Guess({ id: "game" }), early: true }) }
  get game() { return this.getProp("game") }
  set game(value) { this.setProp("game", value) }

  create() {
    this.tab = "everyone"
    this.search = ""
  }

  goToWhere(where) {
    return core.steps(this, function* goToWhere() {
      this.tab = where
      this.search = ""
      this.showing = undefined
      core.clear(yield core.answerOf(this, "trail"))
      core.scrollToTop()
    })
  }

  goBack() {
    return core.steps(this, function* goBack() {
      if (core.isEmpty(yield core.answerOf(this, "trail"))) {
        this.showing = undefined
        return
      }
      this.showing = core.getItemAt((yield core.answerOf(this, "trail")), -1)
      core.removeItemAt((yield core.answerOf(this, "trail")), -1)
      core.scrollToTop()
    })
  }

  /** Any Pokémon at all */
  surpriseMe() {
    return core.steps(this, function* surpriseMe() {
      yield core.randomItemOf(yield core.savedThings(Pokemon))?.open()
    })
  }

  static { this.declareProp("kindsToPick", { declaredAt: { path: "/PokeSpell.spell", start: 1115, end: 1180 }, readsFrom: ["@spell/examples/PokeSpell#poke_api"] }) }
  get kindsToPick() { return core.waitedValue(this, "kindsToPick", async () => {
    return core.filter(await core.savedThings(Type, {}, "looks through"), (type) => type.isReal)
  }) }

  /** Pokémon names are all small letters:  so the search is too */
  static { this.declareProp("found", { declaredAt: { path: "/PokeSpell.spell", start: 1183, end: 1381 }, readsFrom: ["@spell/examples/PokeSpell#poke_api"] }) }
  get found() { return core.waitedValue(this, "found", async () => {
    const lookingFor = this.search.toLocaleLowerCase()
    return core.filter(await core.savedThings(Pokemon, {}, "looks through"), (pokemon) => core.includes(pokemon.name, lookingFor))
  }, () => [this.search]) }

  draw() {
    return [
      h("ui-stack", { direction: "horizontal", wrap: true, align: "center", justify: "between" },
        h("ui-button", {
          appearance: "tertiary",
          color: "red",
          padding: "none",
          size: "poster",
          font: "heavy",
          shadow: "yellow",
          onClick: core.pressed(this, () => core.steps(this, function* () { yield this.goToWhere("everyone") })),
          style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
        }, "PokéSpell"),
        h("ui-form", { "prop:value": this, fluid: true, "min-width": "16em", "max-width": "26em" },
          h("ui-field", { label: "Find a Pokémon" },
            h("ui-input", { name: "search", icon: "search", size: "large", placeholder: "Pikachu" })
          )
        ),
        h("ui-button", {
          color: "yellow",
          size: "huge",
          appearance: "pill raised",
          icon: "wand magic sparkles",
          onClick: core.pressed(this, () => core.steps(this, function* () { yield this.surpriseMe() })),
          style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
        }, "Surprise me!")
      ),
      h("ui-toolbar", { appearance: "secondary pointing", size: "huge", "aria-label": "Look through" },
        h("ui-item", {
          selected: () => this.tab === "everyone",
          onClick: core.pressed(this, () => core.steps(this, function* () { yield this.goToWhere("everyone") })),
          style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
        }, "Everyone"),
        h("ui-item", {
          selected: () => this.tab === "kinds",
          onClick: core.pressed(this, () => core.steps(this, function* () { yield this.goToWhere("kinds") })),
          style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
        }, "Kinds"),
        h("ui-item", {
          selected: () => this.tab === "favourites",
          onClick: core.pressed(this, () => core.steps(this, function* () { yield this.goToWhere("favourites") })),
          style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
        }, "Favourites"),
        h("ui-item", {
          selected: () => this.tab === "guess",
          onClick: core.pressed(this, () => core.steps(this, function* () { yield this.goToWhere("guess") })),
          style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
        }, "Who's that Pokémon?")
      ),
      h("slot", { name: "shelf" }, () => this.drawShelf()),
      h("ui-text", { paragraph: true, size: "small" },
        "Every Pokémon, its pictures and its sounds, from ",
        h("ui-link", { link: "https://pokeapi.co/" }, "PokéAPI"),
        ". Pokémon belongs to Nintendo, Game Freak and Creatures."
      )
    ]
  }

  drawShelf() { return core.drawWaiting(() => {
    // What shows under the tabs:  only the tab that's open reads anything
    if (this.showing && this.search === "") {
      return [
        h("ui-button", {
          appearance: "basic",
          icon: "arrow left",
          size: "large",
          onClick: core.pressed(this, () => core.steps(this, function* () { yield this.goBack() })),
          style: "cursor:var(--ui-control-cursor,pointer);user-select:none",
          part: "shelf"
        }, "Back"),
        this.showing?.drawPage()
      ]
    } else if (this.search !== "") {
      return core.drawRead(() => this.found, (pokemon) => core.drawThing(pokemon), {
        waiting: () => h("ui-loader", { visible: true, inline: true, text: true, part: "shelf" }, "Looking…"),
        none: () => h("ui-text", { part: "shelf" }, "Nobody's called that.  Try another name!"),
        paging: () => "pages",
        items: () => h("ui-cards", { columns: "4", doubling: true, part: "shelf" })
      })
    } else if (this.tab === "kinds") return h("slot", { name: "kinds" }, () => this.drawKinds())
    else if (this.tab === "favourites") return core.drawRead(async () => await core.savedThings(Favourite, {}, "as drawn"), (favourite) => core.drawThing(favourite), { none: () => h("ui-text", { part: "shelf" }, "No favourites yet.  Press a Pokémon's heart to keep it here!"), items: () => h("ui-cards", { columns: "4", doubling: true, part: "shelf" }) })
    else if (this.tab === "guess") return core.drawThing(this.game)
    else {
      return core.drawRead(async () => await core.savedThings(Pokemon, {}, "as drawn"), (pokemon) => core.drawThing(pokemon), {
        waiting: () => h("ui-loader", { visible: true, inline: true, text: true, part: "shelf" }, "Waking up the Pokémon…"),
        paging: () => "pages",
        items: () => h("ui-cards", { columns: "4", doubling: true, part: "shelf" })
      })
    }
  }) }

  drawKinds() { return core.drawWaiting(() => {
    // A button for every kind, and the Pokémon of the one you pick
    return [
      h("ui-stack", { direction: "horizontal", wrap: true, justify: "center", part: "kinds" },
        h("slot", { name: "kind_buttons" }, () => this.drawKindButtons())
      ),
      this.pickedKind ? [
        h("ui-header", { class: "kind-heading", size: "large", font: "title-caps", part: "kinds" },
          () => core.whileWaiting(() => this.pickedKind?.name),
          " Pokémon"
        ),
        core.drawRead(() => this.pickedKind?.pokemon, (item) => core.drawThing(item), {
          waiting: () => h("ui-loader", { visible: true, inline: true, text: true, part: "kinds" }, "Finding them…"),
          paging: () => "pages",
          items: () => h("ui-cards", { columns: "4", doubling: true, part: "kinds" })
        })
      ] : h("ui-header", { size: "small", align: "center", part: "kinds" },
        "Pick a kind, and see who's that kind."
      )
    ]
  }) }

  drawKindButtons() {
    return core.drawRead(() => this.kindsToPick, (type) => core.drawThing(type))
  }
}
export const pokedex = new Pokedex()
core.describeAction(Pokedex, "goToWhere", { title: "Go to Where", undoneAs: "Go to Where" })
core.describeAction(Pokedex, "goBack", { title: "Go Back", undoneAs: "Go Back" })
core.describeAction(Pokedex, "surpriseMe", { title: "Surprise Me", undoneAs: "Surprise Me" })

core.heading("Start it")
//////////////
// ## Start it
//////////////
// This file is the project's last:  every kind of thing the pokedex holds, a guess and the rest, is made by then.

if (!core.isCarryingOver) pokedex.start()
// -----------
core.installStyles(undefined, `/* File styles.css:  PokéSpell's theme, and Who's that Pokémon's shadow.¬   - The theme:  a bright sky (a night sky in dark mode), round friendly letters, white cards with round corners.¬     Spell UI's own tokens, so every card, header and button follows.¬   - Every other look is an attribute, in the .spell files:¬     - the logo and a Pokémon's name:  \`size="poster"\`, \`font="heavy"\`, the logo's \`shadow="yellow"\`¬     - each picture's sunny circle:  \`background="yellow"\`¬     - how wide the search, a strength bar and a card in a family are:  \`width\`, \`min-width\`, \`max-width\`¬     - a family's row that runs down a phone, its arrows turning:  \`stackable="34em"\`, \`rotated="when stacked"\`¬     - each kind's colour, a button's own \`color\`;  every button a pill, the app's \`<ui-defaults>\` */¬¬poke-spell-app {¬  --sky: linear-gradient(180deg, #8fd8ff 0%, #d9f4ff 45%, #fff6c9 100%);¬  --ink: #1d2b4f;¬  --ui-text-color: var(--ink);¬  --ui-header-color: var(--ink);¬  --ui-font-family: var(--ui-font-family-rounded);¬  --ui-font-family-heading: var(--ui-font-family-rounded);¬  /* A card stays white in the dark, so its words stay dark */¬  --ui-card-background: #fff;¬  --ui-card-header-color: #1d2b4f;¬  --ui-card-border-color: transparent;¬  --ui-card-margin-block: 0;¬  --ui-card-radius: 1.5em;¬  --ui-card-link-raise: 0.4em;¬  --ui-segment-radius: 1.5em;¬¬  color-scheme: light;¬  container-type: inline-size;¬  display: block;¬  min-height: 100vh;¬  padding: 1em clamp(1em, 4vw, 3em) 2em;¬  background: var(--sky);¬  color: var(--ink);¬}¬¬@media (prefers-color-scheme: dark) {¬  poke-spell-app {¬    --sky: radial-gradient(ellipse at 50% 0%, #2c3f8f 0%, #141c45 55%, #0b1030 100%);¬    --ink: #f2f5ff;¬¬    color-scheme: dark;¬  }¬}¬¬/****************¬ * Who's that Pokémon?  Black as a shadow, until you've guessed.¬ ****************/¬¬.shadow::part(segment) {¬  background: radial-gradient(circle, #fff 0%, #ffe066 45%, #ff9f1c 100%);¬}¬¬/* No hairline round it (the theme's, for photos with white edges):  a black shape on the sunburst */¬.shadow .art::part(image) {¬  width: min(18em, 70vw);¬  outline: none;¬  filter: brightness(0);¬  transition: filter 0.6s ease;¬}¬¬.shadow.found .art::part(image) {¬  filter: none;¬}¬`)
