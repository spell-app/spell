import { core, Thing, List, App, Place, prop, thing, drawn } from "@spell/core"
import { E, SpellElement } from "@spell/elements"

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
  // - its "id" is a number
  @prop({ type: "number", storedAs: "id", declaredAt: { path: "/PokeSpell.api.spell", start: 1030, end: 1050 } })
  accessor idField!: number

  // - its "name" is text
  @prop({ type: "text", declaredAt: { path: "/PokeSpell.api.spell", start: 1052, end: 1070 } })
  accessor name!: string

  // - its "base experience" is a number
  @prop({ type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 1072, end: 1105 } })
  accessor baseExperience!: number

  // - its "height" is a number
  @prop({ type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 1107, end: 1131 } })
  accessor height!: number

  // - its "default" is yes or no, stored as "is_default"
  @prop({ type: "choice", storedAs: "is_default", declaredAt: { path: "/PokeSpell.api.spell", start: 1133, end: 1183 } })
  accessor default!: boolean

  // - its "order" is a number
  @prop({ type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 1185, end: 1208 } })
  accessor order!: number

  // - its "weight" is a number
  @prop({ type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 1210, end: 1234 } })
  accessor weight!: number

  // - its "abilities" is a list of pokemon abilities
  @prop({ itemType: "PokemonAbility", init: () => new List<PokemonAbility>({ instanceType: "PokemonAbility" }), declaredAt: { path: "/PokeSpell.api.spell", start: 1236, end: 1282 } })
  accessor abilities!: List<PokemonAbility>

  // - its "past abilities" is a list of past abilities
  @prop({ itemType: "PastAbility", init: () => new List<PastAbility>({ instanceType: "PastAbility" }), declaredAt: { path: "/PokeSpell.api.spell", start: 1284, end: 1332 } })
  accessor pastAbilities!: List<PastAbility>

  // - its "forms" is a list of poke api names
  @prop({ itemType: "PokeApiName", init: () => new List<PokeApiName>({ instanceType: "PokeApiName" }), declaredAt: { path: "/PokeSpell.api.spell", start: 1334, end: 1373 } })
  accessor forms!: List<PokeApiName>

  // - its "game indices" is a list of game indices
  @prop({ itemType: "GameIndex", init: () => new List<GameIndex>({ instanceType: "GameIndex" }), declaredAt: { path: "/PokeSpell.api.spell", start: 1375, end: 1419 } })
  accessor gameIndices!: List<GameIndex>

  // - its "held items" is a list of text
  @prop({ itemType: "text", init: () => new List<string>({ instanceType: "text" }), declaredAt: { path: "/PokeSpell.api.spell", start: 1421, end: 1455 } })
  accessor heldItems!: List<string>

  /** an address */
  // - its "location area encounters" is text
  //   -- an address
  @prop({ type: "text", declaredAt: { path: "/PokeSpell.api.spell", start: 1457, end: 1511 } })
  accessor locationAreaEncounters!: string

  // - its "moves" is a list of pokemon moves
  @prop({ itemType: "PokemonMove", init: () => new List<PokemonMove>({ instanceType: "PokemonMove" }), declaredAt: { path: "/PokeSpell.api.spell", start: 1513, end: 1551 } })
  accessor moves!: List<PokemonMove>

  // - its "species" is a pokemon species
  static { this.declareProp("species", { type: "PokemonSpecies", link: true, declaredAt: { path: "/PokeSpell.api.spell", start: 1553, end: 1587 } }) }
  get species(): PokemonSpecies { return core.linked(this, "species", PokemonSpecies) as PokemonSpecies }
  set species(value: PokemonSpecies) { this.setProp("species", value) }

  // - its "sprites" is a sprite
  @prop({ type: "Sprite", declaredAt: { path: "/PokeSpell.api.spell", start: 1589, end: 1614 } })
  accessor sprites!: Sprite

  // - its "cries" is a cry
  @prop({ type: "Cry", declaredAt: { path: "/PokeSpell.api.spell", start: 1616, end: 1636 } })
  accessor cries!: Cry

  // - its "stats" is a list of stats
  @prop({ itemType: "Stat", init: () => new List<Stat>({ instanceType: "Stat" }), declaredAt: { path: "/PokeSpell.api.spell", start: 1638, end: 1668 } })
  accessor stats!: List<Stat>

  // - its "past stats" is a list of past stats
  @prop({ itemType: "PastStat", init: () => new List<PastStat>({ instanceType: "PastStat" }), declaredAt: { path: "/PokeSpell.api.spell", start: 1670, end: 1710 } })
  accessor pastStats!: List<PastStat>

  // - its "types" is a list of pokemon types
  @prop({ itemType: "PokemonType", init: () => new List<PokemonType>({ instanceType: "PokemonType" }), declaredAt: { path: "/PokeSpell.api.spell", start: 1712, end: 1750 } })
  accessor types!: List<PokemonType>

  // - its "past types" is a list of text
  @prop({ itemType: "text", init: () => new List<string>({ instanceType: "text" }), declaredAt: { path: "/PokeSpell.api.spell", start: 1752, end: 1786 } })
  accessor pastTypes!: List<string>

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
  static { this.declareProp("numberTag", { declaredAt: { path: "/Pokemon.spell", start: 421, end: 647 }, readsFrom: ["@spell/examples/PokeSpell#poke_api"] }) }
  get numberTag() {
    if (this.idField < 10) return `#000${this.idField}`
    if (this.idField < 100) return `#00${this.idField}`
    if (this.idField < 1000) return `#0${this.idField}`
    return `#${this.idField}`
  }

  /** Its family, from the first:  its species' evolution chain */
  static { this.declareProp("evolutions", { declaredAt: { path: "/Pokemon.spell", start: 649, end: 788 }, readsFrom: ["@spell/examples/PokeSpell#poke_api"] }) }
  get evolutions() {
    return this.species?.evolutionChain?.chain
  }

  /** Is it one of your favourites? */
  static { this.declareProp("loved", { declaredAt: { path: "/Pokemon.spell", start: 790, end: 928 }, readsFrom: ["@spell/examples/PokeSpell#my_favourites"] }) }
  get loved() { return core.waitedValue(this, "loved", () => core.waitedSteps(this, function* () {
    const address = this.id
    return core.itemCountOf((yield* core.waitFor(core.savedThings(Favourite, { filter: { address: address } })))) > 0
  }), () => [this.id]) }

  /** Its own page:  the page before it is kept, for Back */
  open(): PromiseLike<void> {
    return core.steps(this, function* open() {
      if ((yield* core.waitFor(core.answerOf(pokedex, "showing"))) === this) return
      if ((yield* core.waitFor(core.answerOf(pokedex, "showing")))) {
        core.stop((yield* core.waitFor(core.answerOf(pokedex, "showing")))?.sound!)
        // the last one's cry ends with its page
        core.append((yield* core.waitFor(core.answerOf(pokedex, "trail"))), (yield* core.waitFor(core.answerOf(pokedex, "showing")))!)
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
  love(): PromiseLike<void> {
    return core.steps(this, function* love() {
      const address = this.id
      if (core.itemCountOf((yield* core.waitFor(core.savedThings(Favourite, { filter: { address: address } })))) > 0) yield* core.waitFor(core.inOneGo(() => core.steps(this, function* () { return core.map(core.filter((yield* core.waitFor(core.savedThings(Favourite, { filter: { address: address } }))), (favourite: Favourite) => favourite.address === address), (favourite: Favourite) => core.removeSaved(favourite)) })))
      else core.saveThing(new Favourite({ name: this.name, address: address }))
    })
  }

  /** Its card:  a click anywhere on it opens its page */
  @drawn draw() {
    return (
      <ui-card appearance="link raised" onClick={core.pressed(this, () => core.steps(this, function* () { yield* core.waitFor(this.open()) }))} style="cursor:var(--ui-control-cursor,pointer);user-select:none">
        <ui-image appearance="circular" background="yellow" src={this.picture} alt="" aspect-ratio="1" />
        <ui-content>
          <ui-header size="large" font="title-caps">{this.name}</ui-header>
          <ui-meta>Number {this.idField}</ui-meta>
        </ui-content>
      </ui-card>
    )
  }

  drawPage() {
    return [
      <ui-stack direction="horizontal" wrap={true} align="center">
        <ui-image appearance="circular" background="yellow" size="large" src={this.picture} alt={this.name} aspect-ratio="1" />
        <ui-stack fluid={true} align="start">
          <ui-header size="poster" color="red" font="title-caps heavy">{this.name}</ui-header>
          <ui-text size="huge">Number {this.idField}</ui-text>
          <ui-stack direction="horizontal" wrap={true}>
            <slot name="kinds">{this.drawKinds()}</slot>
          </ui-stack>
          <ui-text size="large">
            <ui-dimension value={this.height * 10} dimension="length" unit="cm" />
            {" tall, and "}
            <ui-dimension value={this.weight / 10} dimension="weight" unit="kg" />
            {" heavy"}
          </ui-text>
          <ui-stack direction="horizontal" align="center">
            <slot name="heart">{this.drawHeart()}</slot>
            <ui-button color="blue" appearance="circular" size="massive" icon="volume up" onClick={core.pressed(this, () => this.hear())} title="Hear it" aria-label="Hear it" style="cursor:var(--ui-control-cursor,pointer);user-select:none" />
          </ui-stack>
        </ui-stack>
      </ui-stack>,
      <ui-header size="large">How strong is it?</ui-header>,
      <slot name="strengths">{this.drawStrengths()}</slot>,
      <ui-header class="section" size="large" part="page">Evolutions</ui-header>,
      <slot name="family">{this.drawFamily()}</slot>
    ]
  }

  drawFamily() { return core.drawWaiting(() => {
    // Its evolutions in a row, from the first:  each one's own part, as each reads PokéAPI
    return core.drawThing(this.evolutions)
  }) }

  drawEvolution() {
    // Its place in its family:  a round picture, its name, number and kinds;  a click opens its page
    return (
      <ui-card appearance="link" width="10em" onClick={core.pressed(this, () => core.steps(this, function* () { yield* core.waitFor(this.open()) }))} style="cursor:var(--ui-control-cursor,pointer);user-select:none" part="evolution">
        <ui-image appearance="circular" background="yellow" aspect-ratio="1" size="small" align="center" src={this.picture} alt="" />
        <ui-content align="center">
          <ui-header>{this.name}</ui-header>
          <ui-meta>{this.numberTag}</ui-meta>
          <slot name="pills">{this.drawPills()}</slot>
        </ui-content>
      </ui-card>
    )
  }

  drawPills() {
    // Its kinds, small:  a group of labels sizes them all
    return core.drawRead(() => this.types, (type: PokemonType) => core.drawThing(type), { items: () => <ui-labels size="small" part="pills" /> })
  }

  drawHeart() { return core.drawWaiting(() => {
    // Full and red when it's a favourite;  press it to change
    if (this.loved) return <ui-button color="red" appearance="circular" size="massive" icon="heart" onClick={core.pressed(this, () => core.steps(this, function* () { yield* core.waitFor(this.love()) }))} title="One of my favourites" aria-label="One of my favourites" style="cursor:var(--ui-control-cursor,pointer);user-select:none" part="heart" />
    else return <ui-button appearance="circular" size="massive" icon="heart outline" onClick={core.pressed(this, () => core.steps(this, function* () { yield* core.waitFor(this.love()) }))} title="Keep it as a favourite" aria-label="Keep it as a favourite" style="cursor:var(--ui-control-cursor,pointer);user-select:none" part="heart" />
  }) }

  drawKinds() {
    // Its kinds, big:  a group of labels sizes them all
    return core.drawRead(() => this.types, (type: PokemonType) => core.drawThing(type), { items: () => <ui-labels size="huge" part="kinds" /> })
  }

  drawStrengths() {
    // A bar for each of its six numbers:  255 is as strong as any Pokémon gets
    return core.drawEach(this.stats, (stat: Stat) => <ui-progress max-width="36em" value={stat.baseStat} total="255" color="green" size="large" label={`${stat.word}:  {value}`} part="strengths" />)
  }

  static savedIn = {
    place: "@spell/examples/PokeSpell#poke_api",
    collection: "pokemon",
    times: ["created", "modified"], select: ["idField", "name", "height", "weight", "species", "sprites", "cries", "stats", "types"] }

  // - it is loaded from "/pokemon"
  @prop({ type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 1000, end: 1028 } })
  accessor created!: any /* spell: type unknown */

  // - it is loaded from "/pokemon"
  @prop({ type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 1000, end: 1028 } })
  accessor modified!: any /* spell: type unknown */
}
core.describeAction(Pokemon, "open", { title: "Open It", undoneAs: "Open It" })
core.describeAction(Pokemon, "hear", { title: "Hear It", undoneAs: "Hear It" })
core.describeAction(Pokemon, "love", { title: "Love It", undoneAs: "Love It" })

export class PokemonSpecies extends Thing {
  // - its "id" is a number
  @prop({ type: "number", storedAs: "id", declaredAt: { path: "/PokeSpell.api.spell", start: 1858, end: 1878 } })
  accessor idField!: number

  // - its "name" is text
  @prop({ type: "text", declaredAt: { path: "/PokeSpell.api.spell", start: 1880, end: 1898 } })
  accessor name!: string

  // - its "order" is a number
  @prop({ type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 1900, end: 1923 } })
  accessor order!: number

  // - its "gender rate" is a number
  @prop({ type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 1925, end: 1954 } })
  accessor genderRate!: number

  // - its "capture rate" is a number
  @prop({ type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 1956, end: 1986 } })
  accessor captureRate!: number

  // - its "base happiness" is a number
  @prop({ type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 1988, end: 2020 } })
  accessor baseHappiness!: number

  // - its "baby" is yes or no, stored as "is_baby"
  @prop({ type: "choice", storedAs: "is_baby", declaredAt: { path: "/PokeSpell.api.spell", start: 2022, end: 2066 } })
  accessor baby!: boolean

  // - its "legendary" is yes or no, stored as "is_legendary"
  @prop({ type: "choice", storedAs: "is_legendary", declaredAt: { path: "/PokeSpell.api.spell", start: 2068, end: 2122 } })
  accessor legendary!: boolean

  // - its "mythical" is yes or no, stored as "is_mythical"
  @prop({ type: "choice", storedAs: "is_mythical", declaredAt: { path: "/PokeSpell.api.spell", start: 2124, end: 2176 } })
  accessor mythical!: boolean

  // - its "hatch counter" is a number
  @prop({ type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 2178, end: 2209 } })
  accessor hatchCounter!: number

  // - its "gender differences" is yes or no, stored as "has_gender_differences"
  @prop({ type: "choice", storedAs: "has_gender_differences", declaredAt: { path: "/PokeSpell.api.spell", start: 2211, end: 2284 } })
  accessor genderDifferences!: boolean

  // - its "forms switchable" is yes or no
  @prop({ type: "choice", declaredAt: { path: "/PokeSpell.api.spell", start: 2286, end: 2321 } })
  accessor formsSwitchable!: boolean

  // - its "growth rate" is a poke api name
  @prop({ type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 2323, end: 2359 } })
  accessor growthRate!: PokeApiName

  // - its "pokedex numbers" is a list of pokedex numbers
  @prop({ itemType: "PokedexNumber", init: () => new List<PokedexNumber>({ instanceType: "PokedexNumber" }), declaredAt: { path: "/PokeSpell.api.spell", start: 2361, end: 2411 } })
  accessor pokedexNumbers!: List<PokedexNumber>

  // - its "egg groups" is a list of poke api names
  @prop({ itemType: "PokeApiName", init: () => new List<PokeApiName>({ instanceType: "PokeApiName" }), declaredAt: { path: "/PokeSpell.api.spell", start: 2413, end: 2457 } })
  accessor eggGroups!: List<PokeApiName>

  // - its "color" is a poke api name
  @prop({ type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 2459, end: 2489 } })
  accessor color!: PokeApiName

  // - its "shape" is a poke api name
  @prop({ type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 2491, end: 2521 } })
  accessor shape!: PokeApiName

  // - its "evolves from species" is a pokemon species
  static { this.declareProp("evolvesFromSpecies", { type: "PokemonSpecies", link: true, declaredAt: { path: "/PokeSpell.api.spell", start: 2523, end: 2570 } }) }
  get evolvesFromSpecies(): PokemonSpecies { return core.linked(this, "evolvesFromSpecies", PokemonSpecies) as PokemonSpecies }
  set evolvesFromSpecies(value: PokemonSpecies) { this.setProp("evolvesFromSpecies", value) }

  // - its "evolution chain" is an evolution chain
  static { this.declareProp("evolutionChain", { type: "EvolutionChain", link: true, declaredAt: { path: "/PokeSpell.api.spell", start: 2572, end: 2615 } }) }
  get evolutionChain(): EvolutionChain { return core.linked(this, "evolutionChain", EvolutionChain) as EvolutionChain }
  set evolutionChain(value: EvolutionChain) { this.setProp("evolutionChain", value) }

  // - its "habitat" is a poke api name
  @prop({ type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 2617, end: 2649 } })
  accessor habitat!: PokeApiName

  // - its "generation" is a generation
  static { this.declareProp("generation", { type: "Generation", link: true, declaredAt: { path: "/PokeSpell.api.spell", start: 2651, end: 2683 } }) }
  get generation(): Generation { return core.linked(this, "generation", Generation) as Generation }
  set generation(value: Generation) { this.setProp("generation", value) }

  // - its "names" is a list of names
  @prop({ itemType: "Name", init: () => new List<Name>({ instanceType: "Name" }), declaredAt: { path: "/PokeSpell.api.spell", start: 2685, end: 2715 } })
  accessor names!: List<Name>

  // - its "pal park encounters" is a list of pal park encounters
  @prop({ itemType: "PalParkEncounter", init: () => new List<PalParkEncounter>({ instanceType: "PalParkEncounter" }), declaredAt: { path: "/PokeSpell.api.spell", start: 2717, end: 2775 } })
  accessor palParkEncounters!: List<PalParkEncounter>

  // - its "form descriptions" is a list of text
  @prop({ itemType: "text", init: () => new List<string>({ instanceType: "text" }), declaredAt: { path: "/PokeSpell.api.spell", start: 2777, end: 2818 } })
  accessor formDescriptions!: List<string>

  // - its "flavor text entries" is a list of flavor text entries
  @prop({ itemType: "FlavorTextEntry", init: () => new List<FlavorTextEntry>({ instanceType: "FlavorTextEntry" }), declaredAt: { path: "/PokeSpell.api.spell", start: 2820, end: 2878 } })
  accessor flavorTextEntries!: List<FlavorTextEntry>

  // - its "genera" is a list of genera
  @prop({ itemType: "Genus", init: () => new List<Genus>({ instanceType: "Genus" }), declaredAt: { path: "/PokeSpell.api.spell", start: 2880, end: 2912 } })
  accessor genera!: List<Genus>

  // - its "varieties" is a list of varieties
  @prop({ itemType: "Variety", init: () => new List<Variety>({ instanceType: "Variety" }), declaredAt: { path: "/PokeSpell.api.spell", start: 2914, end: 2952 } })
  accessor varieties!: List<Variety>

  /** The Pokémon it is, as the games show it first */
  static { this.declareProp("pokemon", { declaredAt: { path: "/Pokemon.spell", start: 7442, end: 7565 }, readsFrom: ["@spell/examples/PokeSpell#poke_api", "@spell/examples/PokeSpell#my_favourites"] }) }
  get pokemon() { return core.waitedValue(this, "pokemon", () => core.waitedSteps(this, function* () {
    return yield* core.waitFor(core.answerOf(core.getItemAt(this.varieties, 0), "pokemon"))
  }), () => [this.varieties]) }

  static drawsWaiting = true
  @drawn draw() {
    return this.pokemon.drawEvolution()
  }

  static savedIn = {
    place: "@spell/examples/PokeSpell#poke_api",
    collection: "pokemon_species",
    times: ["created", "modified"], select: ["idField", "name", "evolutionChain", "varieties"] }

  // - it is loaded from "/pokemon-species"
  @prop({ type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 1820, end: 1856 } })
  accessor created!: any /* spell: type unknown */

  // - it is loaded from "/pokemon-species"
  @prop({ type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 1820, end: 1856 } })
  accessor modified!: any /* spell: type unknown */
}

export class Type extends Thing {
  // - its "id" is a number
  @prop({ type: "number", storedAs: "id", declaredAt: { path: "/PokeSpell.api.spell", start: 3002, end: 3022 } })
  accessor idField!: number

  // - its "name" is text
  @prop({ type: "text", declaredAt: { path: "/PokeSpell.api.spell", start: 3024, end: 3042 } })
  accessor name!: string

  // - its "damage relations" is a damage relation
  @prop({ type: "DamageRelation", declaredAt: { path: "/PokeSpell.api.spell", start: 3044, end: 3087 } })
  accessor damageRelations!: DamageRelation

  // - its "past damage relations" is a list of text
  @prop({ itemType: "text", init: () => new List<string>({ instanceType: "text" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3089, end: 3134 } })
  accessor pastDamageRelations!: List<string>

  // - its "game indices" is a list of game indices
  @prop({ itemType: "GameIndex", init: () => new List<GameIndex>({ instanceType: "GameIndex" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3136, end: 3180 } })
  accessor gameIndices!: List<GameIndex>

  // - its "generation" is a generation
  static { this.declareProp("generation", { type: "Generation", link: true, declaredAt: { path: "/PokeSpell.api.spell", start: 3182, end: 3214 } }) }
  get generation(): Generation { return core.linked(this, "generation", Generation) as Generation }
  set generation(value: Generation) { this.setProp("generation", value) }

  // - its "move damage class" is a poke api name
  @prop({ type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 3216, end: 3258 } })
  accessor moveDamageClass!: PokeApiName

  // - its "names" is a list of names
  @prop({ itemType: "Name", init: () => new List<Name>({ instanceType: "Name" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3260, end: 3290 } })
  accessor names!: List<Name>

  // - its "pokemon" is a list of type pokemon
  @prop({ itemType: "TypePokemon", init: () => new List<TypePokemon>({ instanceType: "TypePokemon" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3292, end: 3331 } })
  accessor pokemon!: List<TypePokemon>

  // - its "moves" is a list of moves
  static { this.declareProp("moves", { itemType: "Move", init: () => new List<Move>({ instanceType: "Move" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3333, end: 3363 } }) }
  get moves(): List<Move> { return core.linked(this, "moves", Move) as List<Move> }
  set moves(value: List<Move>) { this.setProp("moves", value) }

  /** Two kinds no Pokémon is:  only in the games' code */
  static { this.declareProp("isReal", { declaredAt: { path: "/Pokemon.spell", start: 5100, end: 5261 }, readsFrom: ["@spell/examples/PokeSpell#poke_api"] }) }
  get isReal() {
    return this.name !== "unknown" && this.name !== "shadow" && this.name !== "stellar"
  }

  /** Each kind's colour, as the games paint it */
  static { this.declareProp("colour", { declaredAt: { path: "/Pokemon.spell", start: 5264, end: 5957 }, readsFrom: ["@spell/examples/PokeSpell#poke_api"] }) }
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
  pick(): PromiseLike<void> {
    return core.steps(this, function* pick() {
      pokedex.pickedKind = this
      pokedex.showing = undefined
    })
  }

  /** A big button:  press it to see every Pokémon of this kind */
  @drawn draw() {
    return (
      <ui-button class="kind" color={this.colour} size="large" font="title-caps" onClick={core.pressed(this, () => core.steps(this, function* () { yield* core.waitFor(this.pick()) }))} style="cursor:var(--ui-control-cursor,pointer);user-select:none">
        {this.name}
      </ui-button>
    )
  }

  static savedIn = {
    place: "@spell/examples/PokeSpell#poke_api",
    collection: "types",
    times: ["created", "modified"], select: ["idField", "name", "pokemon"] }

  // - it is loaded from "/type"
  @prop({ type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 2975, end: 3000 } })
  accessor created!: any /* spell: type unknown */

  // - it is loaded from "/type"
  @prop({ type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 2975, end: 3000 } })
  accessor modified!: any /* spell: type unknown */
}
core.describeAction(Type, "pick", { title: "Pick It", undoneAs: "Pick It" })

export class Ability extends Thing {
  // - its "id" is a number
  @prop({ type: "number", storedAs: "id", declaredAt: { path: "/PokeSpell.api.spell", start: 3420, end: 3440 } })
  accessor idField!: number

  // - its "name" is text
  @prop({ type: "text", declaredAt: { path: "/PokeSpell.api.spell", start: 3442, end: 3460 } })
  accessor name!: string

  // - its "main series" is yes or no, stored as "is_main_series"
  @prop({ type: "choice", storedAs: "is_main_series", declaredAt: { path: "/PokeSpell.api.spell", start: 3462, end: 3520 } })
  accessor mainSeries!: boolean

  // - its "generation" is a generation
  static { this.declareProp("generation", { type: "Generation", link: true, declaredAt: { path: "/PokeSpell.api.spell", start: 3522, end: 3554 } }) }
  get generation(): Generation { return core.linked(this, "generation", Generation) as Generation }
  set generation(value: Generation) { this.setProp("generation", value) }

  // - its "names" is a list of names
  @prop({ itemType: "Name", init: () => new List<Name>({ instanceType: "Name" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3556, end: 3586 } })
  accessor names!: List<Name>

  // - its "effect entries" is a list of effect entries
  @prop({ itemType: "EffectEntry", init: () => new List<EffectEntry>({ instanceType: "EffectEntry" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3588, end: 3636 } })
  accessor effectEntries!: List<EffectEntry>

  // - its "effect changes" is a list of effect changes
  @prop({ itemType: "EffectChange", init: () => new List<EffectChange>({ instanceType: "EffectChange" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3638, end: 3686 } })
  accessor effectChanges!: List<EffectChange>

  // - its "flavor text entries" is a list of flavor text entries
  @prop({ itemType: "FlavorTextEntry", init: () => new List<FlavorTextEntry>({ instanceType: "FlavorTextEntry" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3688, end: 3746 } })
  accessor flavorTextEntries!: List<FlavorTextEntry>

  // - its "pokemon" is a list of ability pokemon
  @prop({ itemType: "AbilityPokemon", init: () => new List<AbilityPokemon>({ instanceType: "AbilityPokemon" }), declaredAt: { path: "/PokeSpell.api.spell", start: 3748, end: 3790 } })
  accessor pokemon!: List<AbilityPokemon>

  static savedIn = {
    place: "@spell/examples/PokeSpell#poke_api",
    collection: "abilities",
    times: ["created", "modified"], select: ["idField", "name", "pokemon"] }

  // - it is loaded from "/ability"
  @prop({ type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 3390, end: 3418 } })
  accessor created!: any /* spell: type unknown */

  // - it is loaded from "/ability"
  @prop({ type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 3390, end: 3418 } })
  accessor modified!: any /* spell: type unknown */
}

export class Move extends Thing {
  // - its "id" is a number
  @prop({ type: "number", storedAs: "id", declaredAt: { path: "/PokeSpell.api.spell", start: 3840, end: 3860 } })
  accessor idField!: number

  // - its "name" is text
  @prop({ type: "text", declaredAt: { path: "/PokeSpell.api.spell", start: 3862, end: 3880 } })
  accessor name!: string

  // - its "accuracy" is a number
  @prop({ type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 3882, end: 3908 } })
  accessor accuracy!: number

  // - its "pp" is a number
  @prop({ type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 3910, end: 3930 } })
  accessor pp!: number

  // - its "priority" is a number
  @prop({ type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 3932, end: 3958 } })
  accessor priority!: number

  // - its "power" is a number
  @prop({ type: "number", declaredAt: { path: "/PokeSpell.api.spell", start: 3960, end: 3983 } })
  accessor power!: number

  // - its "contest combos" is a contest combo
  @prop({ type: "ContestCombo", declaredAt: { path: "/PokeSpell.api.spell", start: 3985, end: 4024 } })
  accessor contestCombos!: ContestCombo

  // - its "contest type" is a poke api name
  @prop({ type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 4026, end: 4063 } })
  accessor contestType!: PokeApiName

  // - its "contest effect" is a poke api name
  @prop({ type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 4065, end: 4104 } })
  accessor contestEffect!: PokeApiName

  // - its "damage class" is a poke api name
  @prop({ type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 4106, end: 4143 } })
  accessor damageClass!: PokeApiName

  // - its "effect entries" is a list of effect entries
  @prop({ itemType: "EffectEntry", init: () => new List<EffectEntry>({ instanceType: "EffectEntry" }), declaredAt: { path: "/PokeSpell.api.spell", start: 4145, end: 4193 } })
  accessor effectEntries!: List<EffectEntry>

  // - its "effect changes" is a list of text
  @prop({ itemType: "text", init: () => new List<string>({ instanceType: "text" }), declaredAt: { path: "/PokeSpell.api.spell", start: 4195, end: 4233 } })
  accessor effectChanges!: List<string>

  // - its "generation" is a generation
  static { this.declareProp("generation", { type: "Generation", link: true, declaredAt: { path: "/PokeSpell.api.spell", start: 4235, end: 4267 } }) }
  get generation(): Generation { return core.linked(this, "generation", Generation) as Generation }
  set generation(value: Generation) { this.setProp("generation", value) }

  // - its "meta" is a meta
  @prop({ type: "Meta", declaredAt: { path: "/PokeSpell.api.spell", start: 4269, end: 4289 } })
  accessor meta!: Meta

  // - its "names" is a list of names
  @prop({ itemType: "Name", init: () => new List<Name>({ instanceType: "Name" }), declaredAt: { path: "/PokeSpell.api.spell", start: 4291, end: 4321 } })
  accessor names!: List<Name>

  // - its "past values" is a list of past values
  @prop({ itemType: "PastValue", init: () => new List<PastValue>({ instanceType: "PastValue" }), declaredAt: { path: "/PokeSpell.api.spell", start: 4323, end: 4365 } })
  accessor pastValues!: List<PastValue>

  // - its "stat changes" is a list of text
  @prop({ itemType: "text", init: () => new List<string>({ instanceType: "text" }), declaredAt: { path: "/PokeSpell.api.spell", start: 4367, end: 4403 } })
  accessor statChanges!: List<string>

  // - its "super contest effect" is a poke api name
  @prop({ type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 4405, end: 4450 } })
  accessor superContestEffect!: PokeApiName

  // - its "target" is a poke api name
  @prop({ type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 4452, end: 4483 } })
  accessor target!: PokeApiName

  // - its "type" is a type
  static { this.declareProp("type", { type: "Type", link: true, declaredAt: { path: "/PokeSpell.api.spell", start: 4485, end: 4505 } }) }
  get type(): Type { return core.linked(this, "type", Type) as Type }
  set type(value: Type) { this.setProp("type", value) }

  // - its "machines" is a list of text
  @prop({ itemType: "text", init: () => new List<string>({ instanceType: "text" }), declaredAt: { path: "/PokeSpell.api.spell", start: 4507, end: 4539 } })
  accessor machines!: List<string>

  // - its "flavor text entries" is a list of flavor text entries
  @prop({ itemType: "FlavorTextEntry", init: () => new List<FlavorTextEntry>({ instanceType: "FlavorTextEntry" }), declaredAt: { path: "/PokeSpell.api.spell", start: 4541, end: 4599 } })
  accessor flavorTextEntries!: List<FlavorTextEntry>

  // - its "learned by pokemon" is a list of pokemon
  static { this.declareProp("learnedByPokemon", { itemType: "Pokemon", init: () => new List<Pokemon>({ instanceType: "Pokemon" }), declaredAt: { path: "/PokeSpell.api.spell", start: 4601, end: 4646 } }) }
  get learnedByPokemon(): List<Pokemon> { return core.linked(this, "learnedByPokemon", Pokemon) as List<Pokemon> }
  set learnedByPokemon(value: List<Pokemon>) { this.setProp("learnedByPokemon", value) }

  static savedIn = {
    place: "@spell/examples/PokeSpell#poke_api",
    collection: "moves",
    times: ["created", "modified"], select: ["idField", "name", "type"] }

  // - it is loaded from "/move"
  @prop({ type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 3813, end: 3838 } })
  accessor created!: any /* spell: type unknown */

  // - it is loaded from "/move"
  @prop({ type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 3813, end: 3838 } })
  accessor modified!: any /* spell: type unknown */
}

export class EvolutionChain extends Thing {
  // - its "id" is a number
  @prop({ type: "number", storedAs: "id", declaredAt: { path: "/PokeSpell.api.spell", start: 4719, end: 4739 } })
  accessor idField!: number

  // - its "chain" is a chain
  @prop({ type: "Chain", declaredAt: { path: "/PokeSpell.api.spell", start: 4741, end: 4763 } })
  accessor chain!: Chain

  static savedIn = {
    place: "@spell/examples/PokeSpell#poke_api",
    collection: "evolution_chains",
    times: ["created", "modified"], select: ["idField", "chain"] }

  // - it is loaded from "/evolution-chain"
  @prop({ type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 4681, end: 4717 } })
  accessor created!: any /* spell: type unknown */

  // - it is loaded from "/evolution-chain"
  @prop({ type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 4681, end: 4717 } })
  accessor modified!: any /* spell: type unknown */
}

export class Generation extends Thing {
  // - its "id" is a number
  @prop({ type: "number", storedAs: "id", declaredAt: { path: "/PokeSpell.api.spell", start: 4825, end: 4845 } })
  accessor idField!: number

  // - its "name" is text
  @prop({ type: "text", declaredAt: { path: "/PokeSpell.api.spell", start: 4847, end: 4865 } })
  accessor name!: string

  // - its "abilities" is a list of text
  @prop({ itemType: "text", init: () => new List<string>({ instanceType: "text" }), declaredAt: { path: "/PokeSpell.api.spell", start: 4867, end: 4900 } })
  accessor abilities!: List<string>

  // - its "main region" is a poke api name
  @prop({ type: "PokeApiName", declaredAt: { path: "/PokeSpell.api.spell", start: 4902, end: 4938 } })
  accessor mainRegion!: PokeApiName

  // - its "moves" is a list of moves
  static { this.declareProp("moves", { itemType: "Move", init: () => new List<Move>({ instanceType: "Move" }), declaredAt: { path: "/PokeSpell.api.spell", start: 4940, end: 4970 } }) }
  get moves(): List<Move> { return core.linked(this, "moves", Move) as List<Move> }
  set moves(value: List<Move>) { this.setProp("moves", value) }

  // - its "names" is a list of names
  @prop({ itemType: "Name", init: () => new List<Name>({ instanceType: "Name" }), declaredAt: { path: "/PokeSpell.api.spell", start: 4972, end: 5002 } })
  accessor names!: List<Name>

  // - its "pokemon species" is a list of pokemon species
  static { this.declareProp("pokemonSpecies", { itemType: "PokemonSpecies", init: () => new List<PokemonSpecies>({ instanceType: "PokemonSpecies" }), declaredAt: { path: "/PokeSpell.api.spell", start: 5004, end: 5054 } }) }
  get pokemonSpecies(): List<PokemonSpecies> { return core.linked(this, "pokemonSpecies", PokemonSpecies) as List<PokemonSpecies> }
  set pokemonSpecies(value: List<PokemonSpecies>) { this.setProp("pokemonSpecies", value) }

  // - its "types" is a list of types
  static { this.declareProp("types", { itemType: "Type", init: () => new List<Type>({ instanceType: "Type" }), declaredAt: { path: "/PokeSpell.api.spell", start: 5056, end: 5086 } }) }
  get types(): List<Type> { return core.linked(this, "types", Type) as List<Type> }
  set types(value: List<Type>) { this.setProp("types", value) }

  // - its "version groups" is a list of poke api names
  @prop({ itemType: "PokeApiName", init: () => new List<PokeApiName>({ instanceType: "PokeApiName" }), declaredAt: { path: "/PokeSpell.api.spell", start: 5088, end: 5136 } })
  accessor versionGroups!: List<PokeApiName>

  static savedIn = {
    place: "@spell/examples/PokeSpell#poke_api",
    collection: "generations",
    times: ["created", "modified"], select: ["idField", "name", "types"] }

  // - it is loaded from "/generation"
  @prop({ type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 4792, end: 4823 } })
  accessor created!: any /* spell: type unknown */

  // - it is loaded from "/generation"
  @prop({ type: "date", declaredAt: { path: "/PokeSpell.api.spell", start: 4792, end: 4823 } })
  accessor modified!: any /* spell: type unknown */
}

export class PokemonAbility extends Thing {
  // - its "hidden" is yes or no, stored as "is_hidden"
  @prop({ type: "choice", storedAs: "is_hidden" })
  accessor hidden!: boolean

  // - its "slot" is a number
  @prop({ type: "number" })
  accessor slot!: number

  // - its "ability" is an ability
  static { this.declareProp("ability", { type: "Ability", link: true }) }
  get ability(): Ability { return core.linked(this, "ability", Ability) as Ability }
  set ability(value: Ability) { this.setProp("ability", value) }
}

export class PastAbility extends Thing {
  // - its "generation" is a generation
  static { this.declareProp("generation", { type: "Generation", link: true }) }
  get generation(): Generation { return core.linked(this, "generation", Generation) as Generation }
  set generation(value: Generation) { this.setProp("generation", value) }

  // - its "abilities" is a list of past ability abilities
  @prop({ itemType: "PastAbilityAbility", init: () => new List<PastAbilityAbility>({ instanceType: "PastAbilityAbility" }) })
  accessor abilities!: List<PastAbilityAbility>
}

export class PastAbilityAbility extends Thing {
  // - its "hidden" is yes or no, stored as "is_hidden"
  @prop({ type: "choice", storedAs: "is_hidden" })
  accessor hidden!: boolean

  // - its "slot" is a number
  @prop({ type: "number" })
  accessor slot!: number
}

export class GameIndex extends Thing {
  // - its "game index" is a number
  @prop({ type: "number" })
  accessor gameIndex!: number

  // - its "version" is a poke api name
  @prop({ type: "PokeApiName" })
  accessor version!: PokeApiName
}

export class PokemonMove extends Thing {
  // - its "move" is a move
  static { this.declareProp("move", { type: "Move", link: true }) }
  get move(): Move { return core.linked(this, "move", Move) as Move }
  set move(value: Move) { this.setProp("move", value) }

  // - its "version group details" is a list of version group details
  @prop({ itemType: "VersionGroupDetail", init: () => new List<VersionGroupDetail>({ instanceType: "VersionGroupDetail" }) })
  accessor versionGroupDetails!: List<VersionGroupDetail>
}

export class VersionGroupDetail extends Thing {
  // - its "level learned at" is a number
  @prop({ type: "number" })
  accessor levelLearnedAt!: number

  // - its "version group" is a poke api name
  @prop({ type: "PokeApiName" })
  accessor versionGroup!: PokeApiName

  // - its "move learn method" is a poke api name
  @prop({ type: "PokeApiName" })
  accessor moveLearnMethod!: PokeApiName

  // - its "order" is a number
  @prop({ type: "number" })
  accessor order!: number
}

export class Sprite extends Thing {
  // - its "other" is an other
  @prop({ type: "Other" })
  accessor other!: Other

  /** an address */
  // - its "back shiny" is text
  //   -- an address
  @prop({ type: "text" })
  accessor backShiny!: string

  /** an address */
  // - its "front shiny" is text
  //   -- an address
  @prop({ type: "text" })
  accessor frontShiny!: string

  /** an address */
  // - its "back default" is text
  //   -- an address
  @prop({ type: "text" })
  accessor backDefault!: string

  /** an address */
  // - its "front default" is text
  //   -- an address
  @prop({ type: "text" })
  accessor frontDefault!: string
}

export class Other extends Thing {
  // - its "home" is a home
  @prop({ type: "Home" })
  accessor home!: Home

  // - its "showdown" is a showdown
  @prop({ type: "Showdown" })
  accessor showdown!: Showdown

  // - its "dream world" is a dream world
  @prop({ type: "DreamWorld" })
  accessor dreamWorld!: DreamWorld

  // - its "official artwork" is an official artwork
  @prop({ type: "OfficialArtwork" })
  accessor officialArtwork!: OfficialArtwork
}

export class Home extends Thing {
  /** an address */
  // - its "front shiny" is text
  //   -- an address
  @prop({ type: "text" })
  accessor frontShiny!: string

  /** an address */
  // - its "front default" is text
  //   -- an address
  @prop({ type: "text" })
  accessor frontDefault!: string
}

export class Showdown extends Thing {
  /** an address */
  // - its "back shiny" is text
  //   -- an address
  @prop({ type: "text" })
  accessor backShiny!: string

  /** an address */
  // - its "front shiny" is text
  //   -- an address
  @prop({ type: "text" })
  accessor frontShiny!: string

  /** an address */
  // - its "back default" is text
  //   -- an address
  @prop({ type: "text" })
  accessor backDefault!: string

  /** an address */
  // - its "front default" is text
  //   -- an address
  @prop({ type: "text" })
  accessor frontDefault!: string
}

export class DreamWorld extends Thing {
  /** an address */
  // - its "front default" is text
  //   -- an address
  @prop({ type: "text" })
  accessor frontDefault!: string
}

export class OfficialArtwork extends Thing {
  /** an address */
  // - its "front shiny" is text
  //   -- an address
  @prop({ type: "text" })
  accessor frontShiny!: string

  /** an address */
  // - its "front default" is text
  //   -- an address
  @prop({ type: "text" })
  accessor frontDefault!: string
}

export class Cry extends Thing {
  /** an address */
  // - its "latest" is text
  //   -- an address
  @prop({ type: "text" })
  accessor latest!: string

  /** an address */
  // - its "legacy" is text
  //   -- an address
  @prop({ type: "text" })
  accessor legacy!: string
}

export class Stat extends Thing {
  // - its "base stat" is a number
  @prop({ type: "number" })
  accessor baseStat!: number

  // - its "effort" is a number
  @prop({ type: "number" })
  accessor effort!: number

  // - its "stat" is a poke api name
  @prop({ type: "PokeApiName" })
  accessor stat!: PokeApiName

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
  get generation(): Generation { return core.linked(this, "generation", Generation) as Generation }
  set generation(value: Generation) { this.setProp("generation", value) }

  // - its "stats" is a list of stats
  @prop({ itemType: "Stat", init: () => new List<Stat>({ instanceType: "Stat" }) })
  accessor stats!: List<Stat>
}

export class PokemonType extends Thing {
  // - its "slot" is a number
  @prop({ type: "number" })
  accessor slot!: number

  // - its "type" is a type
  static { this.declareProp("type", { type: "Type", link: true }) }
  get type(): Type { return core.linked(this, "type", Type) as Type }
  set type(value: Type) { this.setProp("type", value) }

  /** One of a Pokémon's kinds:  a label of its colour */
  static drawsWaiting = true
  @drawn draw() {
    return (
      <ui-label class="kind" color={this.type?.colour} size="huge" font="title-caps">
        {core.whileWaiting(() => this.type?.name)}
      </ui-label>
    )
  }
}

export class PokedexNumber extends Thing {
  // - its "entry number" is a number
  @prop({ type: "number" })
  accessor entryNumber!: number

  // - its "pokedex" is a poke api name
  @prop({ type: "PokeApiName" })
  accessor pokedex!: PokeApiName
}

export class Name extends Thing {
  // - its "name" is text
  @prop({ type: "text" })
  accessor name!: string

  // - its "language" is a poke api name
  @prop({ type: "PokeApiName" })
  accessor language!: PokeApiName
}

export class PalParkEncounter extends Thing {
  // - its "base score" is a number
  @prop({ type: "number" })
  accessor baseScore!: number

  // - its "rate" is a number
  @prop({ type: "number" })
  accessor rate!: number

  // - its "area" is a poke api name
  @prop({ type: "PokeApiName" })
  accessor area!: PokeApiName
}

export class FlavorTextEntry extends Thing {
  // - its "flavor text" is text
  @prop({ type: "text" })
  accessor flavorText!: string

  // - its "language" is a poke api name
  @prop({ type: "PokeApiName" })
  accessor language!: PokeApiName

  // - its "version" is a poke api name
  @prop({ type: "PokeApiName" })
  accessor version!: PokeApiName
}

export class Genus extends Thing {
  // - its "genus" is text
  @prop({ type: "text" })
  accessor genus!: string

  // - its "language" is a poke api name
  @prop({ type: "PokeApiName" })
  accessor language!: PokeApiName
}

export class Variety extends Thing {
  // - its "default" is yes or no, stored as "is_default"
  @prop({ type: "choice", storedAs: "is_default" })
  accessor default!: boolean

  // - its "pokemon" is a pokemon
  static { this.declareProp("pokemon", { type: "Pokemon", link: true }) }
  get pokemon(): Pokemon { return core.linked(this, "pokemon", Pokemon) as Pokemon }
  set pokemon(value: Pokemon) { this.setProp("pokemon", value) }
}

export class DamageRelation extends Thing {
  // - its "no damage to" is a list of types
  static { this.declareProp("noDamageTo", { itemType: "Type", init: () => new List<Type>({ instanceType: "Type" }) }) }
  get noDamageTo(): List<Type> { return core.linked(this, "noDamageTo", Type) as List<Type> }
  set noDamageTo(value: List<Type>) { this.setProp("noDamageTo", value) }

  // - its "half damage to" is a list of types
  static { this.declareProp("halfDamageTo", { itemType: "Type", init: () => new List<Type>({ instanceType: "Type" }) }) }
  get halfDamageTo(): List<Type> { return core.linked(this, "halfDamageTo", Type) as List<Type> }
  set halfDamageTo(value: List<Type>) { this.setProp("halfDamageTo", value) }

  // - its "double damage to" is a list of types
  static { this.declareProp("doubleDamageTo", { itemType: "Type", init: () => new List<Type>({ instanceType: "Type" }) }) }
  get doubleDamageTo(): List<Type> { return core.linked(this, "doubleDamageTo", Type) as List<Type> }
  set doubleDamageTo(value: List<Type>) { this.setProp("doubleDamageTo", value) }

  // - its "no damage from" is a list of types
  static { this.declareProp("noDamageFrom", { itemType: "Type", init: () => new List<Type>({ instanceType: "Type" }) }) }
  get noDamageFrom(): List<Type> { return core.linked(this, "noDamageFrom", Type) as List<Type> }
  set noDamageFrom(value: List<Type>) { this.setProp("noDamageFrom", value) }

  // - its "half damage from" is a list of types
  static { this.declareProp("halfDamageFrom", { itemType: "Type", init: () => new List<Type>({ instanceType: "Type" }) }) }
  get halfDamageFrom(): List<Type> { return core.linked(this, "halfDamageFrom", Type) as List<Type> }
  set halfDamageFrom(value: List<Type>) { this.setProp("halfDamageFrom", value) }

  // - its "double damage from" is a list of types
  static { this.declareProp("doubleDamageFrom", { itemType: "Type", init: () => new List<Type>({ instanceType: "Type" }) }) }
  get doubleDamageFrom(): List<Type> { return core.linked(this, "doubleDamageFrom", Type) as List<Type> }
  set doubleDamageFrom(value: List<Type>) { this.setProp("doubleDamageFrom", value) }
}

export class TypePokemon extends Thing {
  // - its "slot" is a number
  @prop({ type: "number" })
  accessor slot!: number

  // - its "pokemon" is a pokemon
  static { this.declareProp("pokemon", { type: "Pokemon", link: true }) }
  get pokemon(): Pokemon { return core.linked(this, "pokemon", Pokemon) as Pokemon }
  set pokemon(value: Pokemon) { this.setProp("pokemon", value) }

  /** One Pokémon of a kind */
  static drawsWaiting = true
  @drawn draw() {
    return core.drawThing(this.pokemon!)
  }
}

export class EffectEntry extends Thing {
  // - its "effect" is text
  @prop({ type: "text" })
  accessor effect!: string

  // - its "short effect" is text
  @prop({ type: "text" })
  accessor shortEffect!: string

  // - its "language" is a poke api name
  @prop({ type: "PokeApiName" })
  accessor language!: PokeApiName
}

export class EffectChange extends Thing {
  // - its "version group" is a poke api name
  @prop({ type: "PokeApiName" })
  accessor versionGroup!: PokeApiName

  // - its "effect entries" is a list of effect entries
  @prop({ itemType: "EffectEntry", init: () => new List<EffectEntry>({ instanceType: "EffectEntry" }) })
  accessor effectEntries!: List<EffectEntry>
}

export class AbilityPokemon extends Thing {
  // - its "hidden" is yes or no, stored as "is_hidden"
  @prop({ type: "choice", storedAs: "is_hidden" })
  accessor hidden!: boolean

  // - its "slot" is a number
  @prop({ type: "number" })
  accessor slot!: number

  // - its "pokemon" is a pokemon
  static { this.declareProp("pokemon", { type: "Pokemon", link: true }) }
  get pokemon(): Pokemon { return core.linked(this, "pokemon", Pokemon) as Pokemon }
  set pokemon(value: Pokemon) { this.setProp("pokemon", value) }
}

export class ContestCombo extends Thing {
  // - its "normal" is a normal
  @prop({ type: "Normal" })
  accessor normal!: Normal

  // - its "super" is a super
  @prop({ type: "Super" })
  accessor super!: Super
}

export class Normal extends Thing {
  // - its "use before" is a list of moves
  static { this.declareProp("useBefore", { itemType: "Move", init: () => new List<Move>({ instanceType: "Move" }) }) }
  get useBefore(): List<Move> { return core.linked(this, "useBefore", Move) as List<Move> }
  set useBefore(value: List<Move>) { this.setProp("useBefore", value) }

  // - its "use after" is a list of moves
  static { this.declareProp("useAfter", { itemType: "Move", init: () => new List<Move>({ instanceType: "Move" }) }) }
  get useAfter(): List<Move> { return core.linked(this, "useAfter", Move) as List<Move> }
  set useAfter(value: List<Move>) { this.setProp("useAfter", value) }
}

export class Super extends Thing {}

export class Meta extends Thing {
  // - its "ailment" is a poke api name
  @prop({ type: "PokeApiName" })
  accessor ailment!: PokeApiName

  // - its "category" is a poke api name
  @prop({ type: "PokeApiName" })
  accessor category!: PokeApiName

  // - its "drain" is a number
  @prop({ type: "number" })
  accessor drain!: number

  // - its "healing" is a number
  @prop({ type: "number" })
  accessor healing!: number

  // - its "crit rate" is a number
  @prop({ type: "number" })
  accessor critRate!: number

  // - its "ailment chance" is a number
  @prop({ type: "number" })
  accessor ailmentChance!: number

  // - its "flinch chance" is a number
  @prop({ type: "number" })
  accessor flinchChance!: number

  // - its "stat chance" is a number
  @prop({ type: "number" })
  accessor statChance!: number
}

export class PastValue extends Thing {
  // - its "effect entries" is a list of text
  @prop({ itemType: "text", init: () => new List<string>({ instanceType: "text" }) })
  accessor effectEntries!: List<string>

  // - its "type" is a type
  static { this.declareProp("type", { type: "Type", link: true }) }
  get type(): Type { return core.linked(this, "type", Type) as Type }
  set type(value: Type) { this.setProp("type", value) }

  // - its "version group" is a poke api name
  @prop({ type: "PokeApiName" })
  accessor versionGroup!: PokeApiName
}

export class Chain extends Thing {
  // - its "baby" is yes or no, stored as "is_baby"
  @prop({ type: "choice", storedAs: "is_baby" })
  accessor baby!: boolean

  // - its "species" is a pokemon species
  static { this.declareProp("species", { type: "PokemonSpecies", link: true }) }
  get species(): PokemonSpecies { return core.linked(this, "species", PokemonSpecies) as PokemonSpecies }
  set species(value: PokemonSpecies) { this.setProp("species", value) }

  // - its "evolution details" is a list of text
  @prop({ itemType: "text", init: () => new List<string>({ instanceType: "text" }) })
  accessor evolutionDetails!: List<string>

  // - its "evolves to" is a list of chains
  @prop({ itemType: "Chain", init: () => new List<Chain>({ instanceType: "Chain" }) })
  accessor evolvesTo!: List<Chain>

  @drawn draw() {
    return (
      <ui-stack direction="horizontal" align="center" spacing="sm" stackable="34em">
        {core.whileWaiting(() => core.drawThing(this.species!))}
        {core.drawIf(() => !core.isEmpty(this.evolvesTo), () => <>
          <ui-icon name="chevron right" size="large" rotated="when stacked" />
          <ui-stack direction="horizontal" wrap={true} align="center" justify="center" spacing="sm">
            <slot name="branches">{this.drawBranches()}</slot>
          </ui-stack>
        </>)}
      </ui-stack>
    )
  }

  drawBranches() {
    // What it becomes:  one, or several side by side, wrapping when they don't fit
    return core.drawEach(this.evolvesTo, (chain: Chain) => core.drawThing(chain))
  }
}

export class PokeApiName extends Thing {
  // - its "name" is text
  @prop({ type: "text" })
  accessor name!: string

  /** never read:  its collection wasn't asked for */
  // - its "address" is text, stored as "url"
  //   -- never read: its collection wasn't asked for
  @prop({ type: "text", storedAs: "url" })
  accessor address!: string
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
  @prop({ type: "text", declaredAt: { path: "/Favourites.api.spell", start: 307, end: 325 } })
  accessor name!: string

  /** the pokemon's own, at PokéAPI */
  // - its "address" is text
  //   -- the pokemon's own, at PokéAPI
  @prop({ type: "text", declaredAt: { path: "/Favourites.api.spell", start: 327, end: 383 } })
  accessor address!: string

  static { this.declareProp("pokemon", { declaredAt: { path: "/Pokemon.spell", start: 7695, end: 7747 }, readsFrom: ["@spell/examples/PokeSpell#poke_api", "@spell/examples/PokeSpell#my_favourites"] }) }
  get pokemon() { return core.waitedValue(this, "pokemon", () => core.waitedSteps(this, function* () {
    return yield* core.waitFor(core.savedThingWithId(Pokemon, this.address))
  }), () => [this.address]) }

  static drawsWaiting = true
  @drawn draw() {
    return core.drawThing(this.pokemon!)
  }

  static savedIn = {
    place: "@spell/examples/PokeSpell#my_favourites",
    collection: "favourites",
    times: ["created", "modified"]
  }

  // - it lives in my favourites
  @prop({ type: "date", declaredAt: { path: "/Favourites.api.spell", start: 280, end: 305 } })
  accessor created!: any /* spell: type unknown */

  // - it lives in my favourites
  @prop({ type: "date", declaredAt: { path: "/Favourites.api.spell", start: 280, end: 305 } })
  accessor modified!: any /* spell: type unknown */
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
  get hiding(): Pokemon { return core.linked(this, "hiding", Pokemon) as Pokemon }
  set hiding(value: Pokemon) { this.setProp("hiding", value) }

  // "choices" is a new list of pokemon
  static { this.declareProp("choices", { itemType: "Pokemon", init: () => new List<Pokemon>({ instanceType: "Pokemon" }) }) }
  get choices(): List<Pokemon> { return core.linked(this, "choices", Pokemon) as List<Pokemon> }
  set choices(value: List<Pokemon>) { this.setProp("choices", value) }

  // - its "guessed" is a pokemon
  static { this.declareProp("guessed", { type: "Pokemon", link: true }) }
  get guessed(): Pokemon { return core.linked(this, "guessed", Pokemon) as Pokemon }
  set guessed(value: Pokemon) { this.setProp("guessed", value) }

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
  playAgain(): PromiseLike<void> {
    return core.steps(this, function* playAgain() {
      const firstOnes = core.rangeStartingAt((yield* core.waitFor(core.savedThings(Pokemon))), 0, 151)
      this.choices = core.randomItemsOf(firstOnes, 4)
      this.hiding = core.randomItemOf((yield* core.waitFor(core.answerOf(this, "choices"))))!
      this.guessed = undefined
    })
  }

  static drawsWaiting = true
  @drawn draw() {
    if (this.hiding) {
      return [
        <ui-segment class={this.look} align="center">
          {core.drawWaiting(() => <ui-image class="art" align="center" src={this.hiding?.picture} alt="A Pokémon, hiding" />, "ui-image")}
        </ui-segment>,
        <slot name="answer">{this.drawAnswer()}</slot>
      ]
    } else {
      return (
        <ui-segment class="shadow" align="center">
          <ui-header size="huge">Who's that Pokémon?</ui-header>
          <ui-button color="yellow" size="massive" appearance="pill raised" onClick={core.pressed(this, () => core.steps(this, function* () { yield* core.waitFor(this.playAgain()) }))} style="cursor:var(--ui-control-cursor,pointer);user-select:none">
            Let's play!
          </ui-button>
        </ui-segment>
      )
    }
  }

  drawAnswer() { return core.drawWaiting(() => {
    if (this.foundOut) {
      return [
        this.right ? <ui-header class="said" size="huge" align="center" font="title-caps" part="answer">
          {"Yes!  It's "}
          {core.whileWaiting(() => this.hiding?.name)}
          !
        </ui-header> : <ui-header class="said" size="huge" align="center" font="title-caps" part="answer">
          {"It's "}
          {core.whileWaiting(() => this.hiding?.name)}
          !
        </ui-header>,
        <ui-stack direction="horizontal" justify="center" part="answer">
          <ui-button color="yellow" size="massive" appearance="pill raised" onClick={core.pressed(this, () => core.steps(this, function* () { yield* core.waitFor(this.playAgain()) }))} style="cursor:var(--ui-control-cursor,pointer);user-select:none">
            Play again
          </ui-button>
        </ui-stack>
      ]
    } else {
      return (
        <ui-stack direction="horizontal" wrap={true} justify="center" part="answer">
          <slot name="choice_buttons">{this.drawChoiceButtons()}</slot>
        </ui-stack>
      )
    }
  }) }

  drawChoiceButtons() {
    return core.drawRead(() => this.choices, (choice: Pokemon) => <ui-button color="yellow" size="huge" appearance="pill raised" font="title-caps" onClick={core.pressed(this, () => core.steps(this, function* () { this.guessed = choice }))} style="cursor:var(--ui-control-cursor,pointer);user-select:none" part="choice_buttons">
      {choice.name}
    </ui-button>)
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

@thing
export class Pokedex extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  // - its "tab" is text
  @prop({ type: "text" })
  accessor tab!: string

  // - its "search" is text
  @prop({ type: "text" })
  accessor search!: string

  // - its "showing" is a pokemon
  static { this.declareProp("showing", { type: "Pokemon", link: true }) }
  get showing(): Pokemon { return core.linked(this, "showing", Pokemon) as Pokemon }
  set showing(value: Pokemon) { this.setProp("showing", value) }

  // "trail" is a new list of pokemon
  static { this.declareProp("trail", { itemType: "Pokemon", init: () => new List<Pokemon>({ instanceType: "Pokemon" }) }) }
  get trail(): List<Pokemon> { return core.linked(this, "trail", Pokemon) as List<Pokemon> }
  set trail(value: List<Pokemon>) { this.setProp("trail", value) }

  // - its "picked kind" is a type
  static { this.declareProp("pickedKind", { type: "Type", link: true }) }
  get pickedKind(): Type { return core.linked(this, "pickedKind", Type) as Type }
  set pickedKind(value: Type) { this.setProp("pickedKind", value) }

  // "game" is a new guess
  @prop({ init: () => new Guess({ id: "game" }), early: true })
  accessor game!: Guess

  create() {
    this.tab = "everyone"
    this.search = ""
  }

  goToWhere(where: string): PromiseLike<void> {
    return core.steps(this, function* goToWhere() {
      this.tab = where
      this.search = ""
      this.showing = undefined
      core.clear((yield* core.waitFor(core.answerOf(this, "trail"))))
      core.scrollToTop()
    })
  }

  goBack(): PromiseLike<void> {
    return core.steps(this, function* goBack() {
      if (core.isEmpty((yield* core.waitFor(core.answerOf(this, "trail"))))) {
        this.showing = undefined
        return
      }
      this.showing = core.getItemAt((yield* core.waitFor(core.answerOf(this, "trail"))), -1)!
      core.removeItemAt((yield* core.waitFor(core.answerOf(this, "trail"))), -1)
      core.scrollToTop()
    })
  }

  /** Any Pokémon at all */
  surpriseMe(): PromiseLike<void> {
    return core.steps(this, function* surpriseMe() {
      yield* core.waitFor(core.randomItemOf((yield* core.waitFor(core.savedThings(Pokemon))))?.open())
    })
  }

  static { this.declareProp("kindsToPick", { declaredAt: { path: "/PokeSpell.spell", start: 1115, end: 1180 }, readsFrom: ["@spell/examples/PokeSpell#poke_api"] }) }
  get kindsToPick() { return core.waitedValue(this, "kindsToPick", () => core.waitedSteps(this, function* () {
    return core.filter((yield* core.waitFor(core.savedThings(Type, {}, "looks through"))), (type: Type) => type.isReal)
  })) }

  /** Pokémon names are all small letters:  so the search is too */
  static { this.declareProp("found", { declaredAt: { path: "/PokeSpell.spell", start: 1183, end: 1381 }, readsFrom: ["@spell/examples/PokeSpell#poke_api"] }) }
  get found() { return core.waitedValue(this, "found", () => core.waitedSteps(this, function* () {
    const lookingFor = this.search.toLocaleLowerCase()
    return core.filter((yield* core.waitFor(core.savedThings(Pokemon, {}, "looks through"))), (pokemon: Pokemon) => core.includes(pokemon.name, lookingFor))
  }), () => [this.search]) }

  @drawn draw() {
    return [
      <ui-stack direction="horizontal" wrap={true} align="center" justify="between">
        <ui-button appearance="tertiary" color="red" padding="none" size="poster" font="heavy" shadow="yellow" onClick={core.pressed(this, () => core.steps(this, function* () { yield* core.waitFor(this.goToWhere("everyone")) }))} style="cursor:var(--ui-control-cursor,pointer);user-select:none">
          PokéSpell
        </ui-button>
        <ui-form prop:value={this} fluid={true} min-width="16em" max-width="26em">
          <ui-field label="Find a Pokémon">
            <ui-input name="search" icon="search" size="large" placeholder="Pikachu" />
          </ui-field>
        </ui-form>
        <ui-button color="yellow" size="huge" appearance="pill raised" icon="wand magic sparkles" onClick={core.pressed(this, () => core.steps(this, function* () { yield* core.waitFor(this.surpriseMe()) }))} style="cursor:var(--ui-control-cursor,pointer);user-select:none">
          Surprise me!
        </ui-button>
      </ui-stack>,
      <ui-toolbar appearance="secondary pointing" size="huge" aria-label="Look through">
        <ui-item selected={this.tab === "everyone"} onClick={core.pressed(this, () => core.steps(this, function* () { yield* core.waitFor(this.goToWhere("everyone")) }))} style="cursor:var(--ui-control-cursor,pointer);user-select:none">
          Everyone
        </ui-item>
        <ui-item selected={this.tab === "kinds"} onClick={core.pressed(this, () => core.steps(this, function* () { yield* core.waitFor(this.goToWhere("kinds")) }))} style="cursor:var(--ui-control-cursor,pointer);user-select:none">
          Kinds
        </ui-item>
        <ui-item selected={this.tab === "favourites"} onClick={core.pressed(this, () => core.steps(this, function* () { yield* core.waitFor(this.goToWhere("favourites")) }))} style="cursor:var(--ui-control-cursor,pointer);user-select:none">
          Favourites
        </ui-item>
        <ui-item selected={this.tab === "guess"} onClick={core.pressed(this, () => core.steps(this, function* () { yield* core.waitFor(this.goToWhere("guess")) }))} style="cursor:var(--ui-control-cursor,pointer);user-select:none">
          Who's that Pokémon?
        </ui-item>
      </ui-toolbar>,
      <slot name="shelf">{this.drawShelf()}</slot>,
      <ui-text paragraph={true} size="small">
        {"Every Pokémon, its pictures and its sounds, from "}
        <ui-link link="https://pokeapi.co/">PokéAPI</ui-link>
        . Pokémon belongs to Nintendo, Game Freak and Creatures.
      </ui-text>
    ]
  }

  drawShelf() { return core.drawWaiting(() => {
    // What shows under the tabs:  only the tab that's open reads anything
    if (this.showing && this.search === "") {
      return [
        <ui-button appearance="basic" icon="arrow left" size="large" onClick={core.pressed(this, () => core.steps(this, function* () { yield* core.waitFor(this.goBack()) }))} style="cursor:var(--ui-control-cursor,pointer);user-select:none" part="shelf">
          Back
        </ui-button>,
        this.showing?.drawPage()
      ]
    } else if (this.search !== "") {
      return core.drawRead(() => this.found, (pokemon: Pokemon) => core.drawThing(pokemon), {
        waiting: () => <ui-loader visible={true} inline={true} text={true} part="shelf">{"Looking…"}</ui-loader>,
        none: () => <ui-text part="shelf">{"Nobody's called that.  Try another name!"}</ui-text>,
        paging: () => "pages",
        items: () => <ui-cards columns="4" doubling={true} part="shelf" />
      })
    } else if (this.tab === "kinds") return <slot name="kinds">{this.drawKinds()}</slot>
    else if (this.tab === "favourites") return core.drawRead(async () => await core.savedThings(Favourite, {}, "as drawn"), (favourite: Favourite) => core.drawThing(favourite), { none: () => <ui-text part="shelf">{"No favourites yet.  Press a Pokémon's heart to keep it here!"}</ui-text>, items: () => <ui-cards columns="4" doubling={true} part="shelf" /> })
    else if (this.tab === "guess") return core.drawThing(this.game)
    else {
      return core.drawRead(async () => await core.savedThings(Pokemon, {}, "as drawn"), (pokemon: Pokemon) => core.drawThing(pokemon), {
        waiting: () => <ui-loader visible={true} inline={true} text={true} part="shelf">{"Waking up the Pokémon…"}</ui-loader>,
        paging: () => "pages",
        items: () => <ui-cards columns="4" doubling={true} part="shelf" />
      })
    }
  }) }

  drawKinds() { return core.drawWaiting(() => {
    // A button for every kind, and the Pokémon of the one you pick
    return [
      <ui-stack direction="horizontal" wrap={true} justify="center" part="kinds">
        <slot name="kind_buttons">{this.drawKindButtons()}</slot>
      </ui-stack>,
      this.pickedKind ? [
        <ui-header class="kind-heading" size="large" font="title-caps" part="kinds">
          {core.whileWaiting(() => this.pickedKind?.name)}
          {" Pokémon"}
        </ui-header>,
        core.drawRead(() => this.pickedKind?.pokemon, (item: TypePokemon) => core.drawThing(item), {
          waiting: () => <ui-loader visible={true} inline={true} text={true} part="kinds">{"Finding them…"}</ui-loader>,
          paging: () => "pages",
          items: () => <ui-cards columns="4" doubling={true} part="kinds" />
        })
      ] : <ui-header size="small" align="center" part="kinds">Pick a kind, and see who's that kind.</ui-header>
    ]
  }) }

  drawKindButtons() {
    return core.drawRead(() => this.kindsToPick, (type: Type) => core.drawThing(type))
  }
}

/**
 * `<test-project-app>`:  a pokedex, drawn in its own element, e.g. by `draw the pokedex`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its pokedex's properties;  its methods call its pokedex's.
 * - What every view's element does, e.g. drawing its pokedex, is `SpellElement`'s.
 */
export class PokedexElement extends SpellElement<Pokedex> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-app", "pokedex", [
    { name: "tab", kind: "string", description: "Its tab." },
    { name: "search", kind: "string", description: "Its search." },
    { name: "showing", kind: "string", description: "Its showing." },
    { name: "trail", kind: "json", description: "Its trail." },
    { name: "picked-kind", kind: "string", description: "Its pickedKind." },
    { name: "game", kind: "json", description: "Its game." }
  ])

  create() {
    return this.currentThing?.create()
  }

  goToWhere(where: string) {
    return this.currentThing?.goToWhere(where)
  }

  goBack() {
    return this.currentThing?.goBack()
  }

  surpriseMe() {
    return this.currentThing?.surpriseMe()
  }

  drawShelf() {
    return this.currentThing?.drawShelf()
  }

  drawKinds() {
    return this.currentThing?.drawKinds()
  }

  drawKindButtons() {
    return this.currentThing?.drawKindButtons()
  }
}
core.useElement(Pokedex, PokedexElement)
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
core.installStyles("@spell/examples/PokeSpell/styles.css", `/* File styles.css:  PokéSpell's theme, and Who's that Pokémon's shadow.¬   - The theme:  a bright sky (a night sky in dark mode), round friendly letters, white cards with round corners.¬     Spell UI's own tokens, so every card, header and button follows.¬   - Every other look is an attribute, in the .spell files:¬     - the logo and a Pokémon's name:  \`size="poster"\`, \`font="heavy"\`, the logo's \`shadow="yellow"\`¬     - each picture's sunny circle:  \`background="yellow"\`¬     - how wide the search, a strength bar and a card in a family are:  \`width\`, \`min-width\`, \`max-width\`¬     - a family's row that runs down a phone, its arrows turning:  \`stackable="34em"\`, \`rotated="when stacked"\`¬     - each kind's colour, a button's own \`color\`;  every button a pill, the app's \`<ui-defaults>\` */¬¬poke-spell-app {¬  --sky: linear-gradient(180deg, #8fd8ff 0%, #d9f4ff 45%, #fff6c9 100%);¬  --ink: #1d2b4f;¬  --ui-text-color: var(--ink);¬  --ui-header-color: var(--ink);¬  --ui-font-family: var(--ui-font-family-rounded);¬  --ui-font-family-heading: var(--ui-font-family-rounded);¬  /* A card stays white in the dark, so its words stay dark */¬  --ui-card-background: #fff;¬  --ui-card-header-color: #1d2b4f;¬  --ui-card-border-color: transparent;¬  --ui-card-margin-block: 0;¬  --ui-card-radius: 1.5em;¬  --ui-card-link-raise: 0.4em;¬  --ui-segment-radius: 1.5em;¬¬  color-scheme: light;¬  container-type: inline-size;¬  display: block;¬  min-height: 100vh;¬  padding: 1em clamp(1em, 4vw, 3em) 2em;¬  background: var(--sky);¬  color: var(--ink);¬}¬¬@media (prefers-color-scheme: dark) {¬  poke-spell-app {¬    --sky: radial-gradient(ellipse at 50% 0%, #2c3f8f 0%, #141c45 55%, #0b1030 100%);¬    --ink: #f2f5ff;¬¬    color-scheme: dark;¬  }¬}¬¬/****************¬ * Who's that Pokémon?  Black as a shadow, until you've guessed.¬ ****************/¬¬.shadow::part(segment) {¬  background: radial-gradient(circle, #fff 0%, #ffe066 45%, #ff9f1c 100%);¬}¬¬/* No hairline round it (the theme's, for photos with white edges):  a black shape on the sunburst */¬.shadow .art::part(image) {¬  width: min(18em, 70vw);¬  outline: none;¬  filter: brightness(0);¬  transition: filter 0.6s ease;¬}¬¬.shadow.found .art::part(image) {¬  filter: none;¬}¬`)

// each view type's tag, for the JSX
declare module "@solidjs/web/types/jsx.js" {
  namespace JSX {
    interface IntrinsicElements {
      /** `PokedexElement` */
      "test-project-app": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
    }
  }
}
