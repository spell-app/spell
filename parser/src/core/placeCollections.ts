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
import type { FieldAbility, ListQuery, Place as PlaceBehind } from "spell/places/places.types"

import { declaredClassNamed } from "./core"
import type { PlaceDetails } from "./placeKinds"
import { declaredPropertiesOf } from "./ui"

/** One collection of a place:  `every collection in family cookbook`'s items. */
export type PlaceCollection = {
  /** Its name, in words, as its `live at` line names it:  `recipes`, `wiki pages`. */
  readonly name: string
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
 * The collections of the place called `name`, whose lines say `details`, from `classes`, every class the program has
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
    const made = collectionFor(collection, Class, details, placeOf(Class), links)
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
    type: wordsOf(Class.name),
    properties: Object.freeze(properties),
    namedSorts: Object.freeze(sortOrders.map((order) => wordsOf(order.name)))
  }
  COLLECTION_CLASSES.set(made, Class)
  return made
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
