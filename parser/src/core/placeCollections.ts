/**
 * A place's collections, as a page lists them (epic `data-explorer` P2):  `every collection in family cookbook`.
 * - Each collection is what a place offers at an address, `recipes live at "/dishes"`:  its name, the type its rows
 *   are, that type's declared properties, and the sorts it has names of its own for.
 * - Each property says its kind, the collection it links to, and what the place does with it ITSELF:  filters by it,
 *   searches it, sorts by it.  Asked of the place as a read asks it (`Place.takes()`, else `describe()`), so a page
 *   and a read never disagree.
 * - Made from what's there already:  the place's lines (`PlaceDetails`), the classes saved in it (`savedIn`), and
 *   their declared properties (`declaredPropertiesOf()`, the table's columns' walk).
 * - Plain frozen values:  a page reads them, nothing writes them.
 */
import { schemaOf } from "spell/util"
import { placeNameOf, type FieldAbility, type ListQuery, type Place as PlaceBehind } from "spell/places/places.types"

import { core, declaredClassNamed } from "./core"
import type { PlaceDetails } from "./placeKinds"
import { declaredPropertiesOf } from "./ui"

/** One collection of a place:  `every collection in family cookbook`'s items. */
export type PlaceCollection = {
  /** Its name, in words, as its `live at` line names it:  `recipes`, `wiki pages`. */
  readonly name: string
  /** Its place's name, in words:  `family cookbook`.  What a preference kept per collection is kept under, with its own. */
  readonly place: string
  /** The name of the type its rows are, in words:  `recipe`. */
  readonly type: string
  /** Its type's declared properties, in the order declared. */
  readonly properties: readonly PlaceProperty[]
  /** The sorts it has names of its own for, in words:  `created at`, `completion` (`... can be sorted by:`). */
  readonly namedSorts: readonly string[]
}

/** One property of a collection's type:  `collection's properties`' items. */
export type PlaceProperty = {
  /** Its words:  `start time`. */
  readonly name: string
  /** What it holds:  `text`, `number`, `date`, `yes or no`, `choice`, or `link`. */
  readonly kind: PropertyKind
  /** A choice's values:  `candidate`, `verified`, `retired`.  Empty for any other kind. */
  readonly choices: readonly unknown[]
  /** A link's:  the collection of this place it links to.  Nothing for any other kind, or a link to another place. */
  readonly link: PlaceCollection | undefined
  /** Its place filters by it itself:  `it filters by cuisine`. */
  readonly filterable: boolean
  /** Its place searches it itself:  `it searches titles with "q"`. */
  readonly searchable: boolean
  /** Its place sorts by it itself:  `it sorts by title`, or a sort it names that's in order of it. */
  readonly sortable: boolean
}

/** What a property holds, in words:  see `PlaceProperty.kind`. */
export type PropertyKind = "text" | "number" | "date" | "yes or no" | "choice" | "link"

/** What `collectionsOfPlace()` needs of a collection's place:  made as a first read makes it. */
export type CollectionPlace = {
  /** What the place calls the collection. */
  collection: string
  /** The place. */
  behind: PlaceBehind
  /** `spell/places`' `canDoAll()`, loaded with it. */
  canDoAll: (ability: FieldAbility, fields: readonly string[]) => boolean
}

/** Each collection's type, by the collection:  what `things in its collection` reads (`core.typeOfCollection()`). */
export const COLLECTION_CLASSES = new WeakMap<PlaceCollection, Function>()

/** Each place's collections, by its name and the classes saved in it:  the same list each time. */
const KNOWN = new Map<string, { classes: readonly Function[]; collections: readonly PlaceCollection[] }>()

/**
 * The collections of the place known as `name`, its id (`@acme/cookbook#family_cookbook`), whose lines say `details`, from `classes`, every class the program has
 * (`core.collectionsIn()`).
 * - In the order its lines name them, then any other a type is saved in.
 * - A collection two types are saved in is the first's.
 * - `placeOf`:  each collection's place, made as a first read makes it, given a class saved in it.
 */
export function collectionsOfPlace(
  name: string,
  details: PlaceDetails,
  classes: readonly Function[],
  placeOf: (Class: Function) => CollectionPlace
): readonly PlaceCollection[] {
  const savedHere = [...new Set(classes)].filter((Class) => savedInOf(Class)?.place === name)
  const known = KNOWN.get(name)
  if (known && sameItems(known.classes, savedHere)) return known.collections
  const byCollection = new Map<string, Function>()
  for (const collection of Object.keys(details.collections ?? {})) {
    const Class = savedHere.find((each) => savedInOf(each)!.collection === collection)
    if (Class) byCollection.set(collection, Class)
  }
  for (const Class of savedHere) {
    const { collection } = savedInOf(Class)!
    if (!byCollection.has(collection)) byCollection.set(collection, Class)
  }
  // each property's link is found once every collection is made:  a link may be to one listed later
  const links: { property: Record<string, unknown>; Class: Function }[] = []
  const collectionOf = new Map<Function, PlaceCollection>()
  const collections = [...byCollection].map(([collection, Class]) => {
    const made = collectionFor(name, collection, Class, details, placeOf(Class), links)
    collectionOf.set(Class, made)
    return made
  })
  for (const { property, Class } of links) property.link = collectionOf.get(Class)
  for (const collection of collections) {
    for (const property of collection.properties) Object.freeze(property)
    Object.freeze(collection)
  }
  Object.freeze(collections)
  KNOWN.set(name, { classes: savedHere, collections })
  return collections
}

/** One collection, its properties not frozen yet:  their links are filled in after (`links`). */
function collectionFor(
  placeName: string,
  collection: string,
  Class: Function,
  details: PlaceDetails,
  place: CollectionPlace,
  links: { property: Record<string, unknown>; Class: Function }[]
): PlaceCollection {
  const own = details.collections?.[collection]
  const sortOrders = own?.sortOrders ?? details.sortOrders ?? []
  const properties: PlaceProperty[] = []
  for (const { key, words, type, values } of declaredPropertiesOf(Class)) {
    const linked = type !== undefined && isLinkType(type) ? declaredClassNamed(type) : undefined
    const kind = kindOf(type, values, !!linked)
    if (!kind) continue
    const property = {
      name: words,
      kind,
      choices: kind === "choice" ? Object.freeze([...values!]) : Object.freeze([]),
      link: undefined,
      filterable: takes(place, { filter: { [key]: SAMPLE } }, "filter", key),
      searchable: takes(place, { search: { [key]: SAMPLE } }, "search", key),
      sortable: sortOrders.some((order) => order.field === key) || takes(place, { sort: [{ field: key }] }, "sort", key)
    }
    if (linked && savedInOf(linked)) links.push({ property, Class: linked })
    properties.push(property)
  }
  const made: PlaceCollection = {
    name: wordsOf(collection),
    // its name alone, as people say it:  never its project (`@acme/cookbook#family_cookbook`)
    place: wordsOf(placeNameOf(placeName)),
    type: wordsOf(Class.name),
    properties: Object.freeze(properties),
    namedSorts: Object.freeze(sortOrders.map((order) => wordsOf(order.name)))
  }
  COLLECTION_CLASSES.set(made, Class)
  return made
}

////////////////
// ## A preference per collection
////////////////

/**
 * A preference per collection's class:  `"visible properties" is a preference per collection` compiles to one, its
 * name in `preference`, its values its declared props (epic `data-explorer` I5).
 */
export type PreferenceClass = (new (props?: Record<string, unknown>) => object) & { readonly preference: string }

/** What a preference's thing says of its property, read off the property itself:  `PlaceProperty`'s own words. */
const PROPERTY_FACTS = ["name", "kind", "choices", "link", "filterable", "searchable", "sortable"] as const

/**
 * Each preference's things, by the run, its class, then their ids:  the same thing for a property each time.
 * - A run's own:  a new run reads its values afresh (`core.resetRuntime()`, `core.remember()`).
 */
const PREFERRED = new WeakMap<object, WeakMap<Function, Map<string, object>>>()

/**
 * The things `Class`, a preference per collection, keeps for `collection`'s properties:  one for each, in their order.
 * - Each one's id says its preference, place, collection and property:
 *   `visible properties/family cookbook/recipes/title`, so its values are kept under it (`<id>.visible`), and a column
 *   hidden in one collection changes no other, in this place or another.
 * - Each reads as its property does (`its name`, `its kind` ...), and holds `property` and `collection`.
 * - The same thing for a property each time:  a value set on one is the one every page reads.
 */
export function preferredPropertiesOf(Class: PreferenceClass, collection: PlaceCollection): readonly object[] {
  const run = (core.RUNTIME ?? PREFERRED) as object
  let byClass = PREFERRED.get(run)
  if (!byClass) PREFERRED.set(run, (byClass = new WeakMap()))
  let made = byClass.get(Class)
  if (!made) byClass.set(Class, (made = new Map()))
  return collection.properties.map((property) => {
    const id = [Class.preference, collection.place, collection.name, property.name].join("/")
    let thing = made.get(id)
    if (!thing) {
      thing = new Class({ id })
      made.set(id, thing)
      const facts: PropertyDescriptorMap = {
        property: { value: property },
        collection: { value: collection }
      }
      for (const fact of PROPERTY_FACTS) facts[fact] = { get: () => property[fact] }
      Object.defineProperties(thing, facts)
    }
    return thing
  })
}

/**
 * The class of the preference per collection among `classes` whose things hold `word`, a yes or no:  `visible`.
 * - `undefined` when none does.
 */
export function preferenceHolding(word: string, classes: readonly Function[]): PreferenceClass | undefined {
  return classes.find(
    (Class) => typeof (Class as Partial<PreferenceClass>).preference === "string" && schemaOf(Class).info(word)
  ) as PreferenceClass | undefined
}

/**
 * The one preference per collection among `classes`:  `every property in the collection`'s (epic `data-explorer` P10).
 * - `undefined` when there's none, or more than one.
 */
export function onlyPreference(classes: readonly Function[]): PreferenceClass | undefined {
  const preferences = classes.filter((Class) => typeof (Class as Partial<PreferenceClass>).preference === "string")
  return preferences.length === 1 ? (preferences[0] as PreferenceClass) : undefined
}

/** A value to ask a place about a filter or a search with:  what it would do with any text. */
const SAMPLE = "x"

/**
 * Does `place` do `part` of `query`, about `key`, itself:  its list's own say (`Place.takes()`), else what it
 * describes, as a read asks it (`ProgramPlaces.sortsItself()`).
 */
function takes(place: CollectionPlace, query: ListQuery, part: "filter" | "search" | "sort", key: string): boolean {
  const { behind, collection, canDoAll } = place
  if (behind.takes) return !!behind.takes(collection, query)[part]
  const ability = behind.describe()[part] ?? "none"
  return canDoAll(ability, [key])
}

/** A property's kind, from its declared type and values:  `undefined` for one a page can't show (a thing kept inside). */
function kindOf(
  type: string | undefined,
  values: readonly unknown[] | undefined,
  isLink: boolean
): PropertyKind | undefined {
  if (values?.length) return "choice"
  if (isLink) return "link"
  if (type === "number" || type === "integer") return "number"
  if (type === "date") return "date"
  if (type === "choice") return "yes or no"
  if (!type || type === "text" || type === "letter") return "text"
  return undefined
}

/** Is `type` a class's name, not a built-in value's:  `Job`, not `text`? */
function isLinkType(type: string): boolean {
  return /^\p{Lu}/u.test(type)
}

/** Where `Class` says it's saved:  `undefined` when it doesn't. */
function savedInOf(Class: Function): { place: string; collection: string } | undefined {
  return (Class as { savedIn?: { place: string; collection: string } }).savedIn
}

/** A name as words, lower case:  `wiki_pages`, `wikiPages`, `WikiPage` => `wiki pages`, `wiki page`. */
function wordsOf(name: string): string {
  return name
    .replace(/(\p{Ll}|\p{N})(\p{Lu})/gu, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase()
}

/** Do `a` and `b` hold the same items? */
function sameItems(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((item) => b.includes(item))
}
