import {
  CLOUD_KIND,
  SPACE_FOLDER_CHECKS_AT_MOST_EVERY,
  isPlaceServerAddress,
  placeIdFor
} from "spell/places/places.types"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { Wording } from "spell/parser/spell/rules/expressions"

// Import directly to avoid circular import
import { DrawIt } from "spell/parser/spell/rules/classes/DrawIt"
import {
  PlaceDetail,
  fieldNamed,
  textIn,
  type ListAsks,
  type ListPace,
  type PagingDetails,
  type PlaceDetailValue
} from "./PlaceDetail"

/** How many bytes each of a size's units is:  as a disk says, a megabyte is a million. */
const SIZE_UNIT_BYTES: Readonly<Record<string, number>> = { kb: 1e3, mb: 1e6, gb: 1e9 }

/**
 * A size's bytes, `{size:number} {unit:size_unit}`:  `20 MB` is 20,000,000.
 * - `keep a copy on each device, up to 20 MB`, and a json document's `, up to 1 MB` (epic `system-page` T62).
 */
export function bytesOfSize(size: P.Match, unit: P.Match | undefined): number {
  return Number(size.raw) * (SIZE_UNIT_BYTES[Wording.meaningOf(unit) ?? "mb"] ?? 1)
}

/**
 * A collection's whole name, an NSID:  `com.example.recipe`.
 * - Three parts at the least, and only letters and digits in its last.
 * - A published type's schema name too (`published_as`, epic `atmosphere` P10).
 */
export const COLLECTION_NAME = /^[a-z][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)+\.[a-z][a-z0-9]*$/i

/**
 * What the compiler can say about each kind of place, with no place in hand (epic `data` P11).
 * - The same words as `core.place()`'s kinds, and as `PlaceCapabilities.kind` (J55).
 * - A hint for what to refuse or warn about, at a program's line:  a place still answers for itself when it runs.
 *   - `isReadOnly`:  a write won't compile, unless its address is a place server, which takes writes (`isReadOnlyPlace()`).
 *   - `isAtomic`:  `in one go:` is really that.
 *   - `saysWhatChanged`:  it tells us;  a kind that doesn't warns unless its line says how often to ask.
 *   - `hasOtherPeople`:  `false`, only you ever change what's in it:  `when someone else changes it` warns.
 *   - `knowsWhoIsHere`:  `everyone here` can list more than you.
 *   - `takesOperations`:  `to publish a recipe is at "..."` can reach it, by its address.
 *   - `hasNoReferee`:  each person has their own, and can change only that:  what the line warns of.
 *   - `checkedEveryByDefault`:  how often it's asked what changed, in seconds, when its line doesn't say;
 *     so it never warns that it can't announce (the cloud, epic `atmosphere` P8).
 * - `airtable` has no version check and no people, and takes changes in batches of 10:  so it has none of these, and its line says more (`warnOfAirtable()`).
 * - A kind a library adds isn't here:  nothing's known of it, so nothing's said.
 */
export const PLACE_KIND_ABILITIES: Readonly<
  Record<
    string,
    {
      isReadOnly?: boolean
      isAtomic?: boolean
      saysWhatChanged?: boolean
      hasOtherPeople?: boolean
      knowsWhoIsHere?: boolean
      takesOperations?: boolean
      hasNoReferee?: boolean
      checkedEveryByDefault?: number
    }
  >
> = {
  "web server": { takesOperations: true },
  "graphql server": {},
  "data folder": {},
  [CLOUD_KIND]: { checkedEveryByDefault: SPACE_FOLDER_CHECKS_AT_MOST_EVERY },
  file: { hasOtherPeople: false },
  room: { isAtomic: true, saysWhatChanged: true, knowsWhoIsHere: true },
  sheet: { isReadOnly: true },
  "excel file": { isReadOnly: true },
  "google sheet": { isReadOnly: true, isAtomic: true },
  airtable: {},
  // a group's private space, every member writing to it:  none of an account's warnings hold (epic `atmosphere` P11)
  "atmosphere space": { saysWhatChanged: true },
  "atmosphere account": { isAtomic: true, saysWhatChanged: true, knowsWhoIsHere: true, hasNoReferee: true },
  "personal atmosphere account": { isAtomic: true, saysWhatChanged: true, knowsWhoIsHere: true, hasNoReferee: true },
  "database on this device": { isAtomic: true, saysWhatChanged: true, hasOtherPeople: false },
  "in memory database": { isAtomic: true, saysWhatChanged: true, hasOtherPeople: false },
  // a model, asked a question, its reply coming word by word (epic `solid-2-final` P35, Q43):  nothing in it changes
  "anthropic model": { isReadOnly: true },
  "openai model": { isReadOnly: true },
  "model server": { isReadOnly: true }
}

/** What a kind's word, as `place_kind` names its meaning (`web_server`), is in `core.place()`'s words. */
export function placeKindWords(meaning: string): string {
  return meaning.replace(/_/g, " ")
}

/** Where the type `type` (a match that found one while parsing) is saved:  `undefined` for one kept in memory. */
export function savedPlaceOfMatch(type: P.Match | undefined): P.SavedPlace | undefined {
  const { scopeType } = (type?.data ?? {}) as { scopeType?: unknown }
  return scopeType instanceof P.TypeScope ? scopeType.savedPlace() : undefined
}

/**
 * The type match of `list`, when it's every thing of a type (`every recipe`, `the recipes`, `the saved recipes`):
 * `undefined` otherwise.
 */
export function savedTypeMatchOf(list: P.Match): P.Match | undefined {
  const { type } = list.groups as { type?: P.Match }
  return type &&
    !Array.isArray(type) &&
    /^(?:every_thing|each_thing|the_things|the_saved_things)$/.test(list.rule.name ?? "")
    ? type
    : undefined
}

/** The type a list's datatype holds, as `list of recipes` names it, in `scope`:  a lookup, for WHILE PARSING. */
export function itemTypeOf(scope: P.Scope, list: P.Match): P.TypeScope | undefined {
  const item = scope.getItemType(list.datatype)
  return typeof item === "string" ? scope.getType(item) : undefined
}

/** The type the last loop in each block goes round:  what a rider under it agrees with. */
const LOOP_ITEMS = new WeakMap<P.Scope, P.TypeScope>()

/** SIDE EFFECT:  the loop just read in `scope` goes round things of `type`. */
export function noteLoopItem(scope: P.Scope, type: P.TypeScope): void {
  LOOP_ITEMS.set(scope, type)
}

/** The type the last loop read in `scope` goes round. */
export function loopItemOf(scope: P.Scope): P.TypeScope | undefined {
  return LOOP_ITEMS.get(scope)
}

/** What a place's kind can do, as far as the compiler can tell:  nothing's known of a library's. */
export function abilitiesOf(saved: P.SavedPlace | undefined) {
  const kind = saved?.placeType.placeKind
  return kind ? PLACE_KIND_ABILITIES[kind] : undefined
}

/**
 * Is what's saved in `saved` read only:  a line under its place says so, or a kind that is, at a plain address?
 * - e.g. `- it is read only` (epic `data` I35)
 * - A sheet at a place server isn't:  `family cookbook is a sheet at "/api/places/recipes"` (epic `data` P14).
 *   No new word:  the address says it, as a data folder's and a file's do.
 * - Nor is the program's own CSV file, `a sheet at "tasks.csv"`:  the page server writes it (epic `language` T65).
 */
export function isReadOnlyPlace(saved: P.SavedPlace | undefined): boolean {
  if (placeLinesOf(saved)?.readOnly) return true
  return !!saved && isPlaceTypeReadOnly(saved.placeType)
}

/**
 * The name of the place `expression` (a match that found a type while parsing, or a type's name) is, when it's a file a person picks
 * (`a json file you pick`, epic `editor` P41):  `family_cookbook`.  `undefined` for anything else.
 * - A lookup of the scope:  call it WHILE PARSING.
 */
export function pickedPlaceNameOf(scope: P.Scope, expression: P.Match | undefined): string | undefined {
  // a place's type, by its name (`{place:known_type}`), from any file of the project;  else what an expression is
  const { scopeType } = (expression?.data ?? {}) as { scopeType?: unknown }
  const type =
    scopeType instanceof P.TypeScope
      ? scopeType
      : expression?.datatype
        ? scope.getType(`${expression.datatype}`)
        : undefined
  if (!type?.placeName) return undefined
  return (type.declaredBy?.data as { picked?: boolean } | undefined)?.picked ? placeIdOf(type) : undefined
}

/**
 * The id the running program knows place `type` by:  its project and its name, `@test/store-b#store`
 * (epic `language` J310);  its name alone for a place in a project with no address.
 * - What every line naming the place compiles to:  `core.place()`, a saved type's `savedIn`, `core.callPlace()`.
 */
export function placeIdOf(type: P.TypeScope): string {
  return placeIdFor(type.placeProject, type.placeName ?? "")
}

/** `isReadOnlyPlace()` of the place `type` is:  a place another project declared says so itself. */
export function isPlaceTypeReadOnly(type: P.TypeScope): boolean {
  if (!PLACE_KIND_ABILITIES[type.placeKind ?? ""]?.isReadOnly) return false
  const { declaredBy, importedPlaceDetails } = type
  if (!declaredBy) return !!importedPlaceDetails?.readOnly
  if ((declaredBy.data as { folderAt?: string }).folderAt) return false
  // a file a person picks is written back (epic `editor` P41)
  if ((declaredBy.data as { picked?: boolean }).picked) return false
  const address = declaredBy.groups.address as P.Match | undefined
  return !address || !isPlaceServerAddress(textIn(address))
}

/**
 * What the lines under the place `saved` names say, for the compiler to ask:
 * from the lines themselves, or for a place another project declared, from its declarations (epic `data` I19).
 * - `undefined` when there's nothing to read:  a place that has no lines the compiler can see.
 */
function placeLinesOf(saved: P.SavedPlace | undefined): P.ImportedPlaceDetails | undefined {
  const { declaredBy, importedPlaceDetails } = saved?.placeType ?? {}
  if (!declaredBy) return importedPlaceDetails
  const rule = declaredBy.rule.constructor as unknown as { detailsOf?(match: P.Match): P.ImportedPlaceDetails }
  return rule.detailsOf?.(declaredBy)
}

/** Does a line under the place `saved` names say how often to ask it what changed? */
export function isCheckedOften(saved: P.SavedPlace): boolean {
  return placeLinesOf(saved)?.checkedEvery !== undefined
}

/**
 * The fields what's saved in `saved` is searched by, for text they hold, and the query parameter:
 * `it searches names with "search"`.
 * - Its collection's own search first:  `users are searched with "q" at "/search/users"` (epic `data` P41).
 * - `undefined` when no line under its place says so.
 */
export function searchesOf(saved: P.SavedPlace | undefined): { param: string; fields: string[] } | undefined {
  const details = placeLinesOf(saved)
  return details?.collections?.[saved!.collection]?.searches ?? details?.searches
}

/**
 * The fields what's saved in `saved` is filtered by at its place:  `it filters by job-id`.
 * - Its list's own line first, one step in under its `live at` line;  else its place's.
 * - `undefined` when no line under its place says so.
 */
export function filtersOf(saved: P.SavedPlace | undefined): "every field" | string[] | undefined {
  const details = placeLinesOf(saved)
  return details?.collections?.[saved!.collection]?.filters ?? details?.filters
}

/**
 * The sorts what's saved in `saved` has names of its own for, at its place:  `measurements can be sorted by:` (`NamedSorts`).
 * - Its list's own;  empty when no line says any.
 */
export function namedSortsOf(saved: P.SavedPlace | undefined): { name: string; as: string; field: string }[] {
  const details = placeLinesOf(saved)
  return details?.collections?.[saved!.collection]?.sortOrders ?? details?.sortOrders ?? []
}

/**
 * Does the place what's saved in `saved` is in sort a list of it by `field` (as compiled code names it, or a named
 * sort's name), that way round, itself?
 * - A named sort (`NamedSorts`) newest first;  the other way round, by its field.
 * - A field its list sorts by, its own lines' else its place's (`it sorts by`, `can be sorted by any field`):  either
 *   way round, unless its direction lines name only one (`SortsByAnyField`).
 */
export function sortsOnItsServer(saved: P.SavedPlace | undefined, field: string, descending: boolean): boolean {
  const details = placeLinesOf(saved)
  const own = details?.collections?.[saved!.collection]
  const orders = own?.sortOrders ?? details?.sortOrders ?? []
  const named = orders.find(({ name }) => name === field)
  if (named && descending) return true
  // its field, newest first, is the named sort itself
  if (!named && descending && orders.some((order) => order.field === field)) return true
  const byField = named?.field ?? field
  const sorts = own?.sorts ?? details?.sorts
  if (!sorts || (sorts !== "every field" && !sorts.includes(byField))) return false
  const directions = own?.sortDirections ?? details?.sortDirections
  return !directions || (descending ? directions.descending : directions.ascending) !== undefined
}

/**
 * Is what's saved in `saved` found only by name, with no list of them all?
 * - e.g. `wiki pages are found at "/page/summary/{name}"` (epic `data` P27)
 */
export function isFoundByName(saved: P.SavedPlace | undefined): boolean {
  const at = placeLinesOf(saved)?.collections?.[saved!.collection]?.at
  return !!at && /\{[^{}/]*\}/.test(at)
}

/**
 * Is what's saved in `saved` given only to a search, with no list of them all?
 * - e.g. `books are searched at "/search.json"` (epic `data` P29)
 */
export function isSearchedOnly(saved: P.SavedPlace | undefined): boolean {
  return !!placeLinesOf(saved)?.collections?.[saved!.collection]?.searchedOnly
}

/**
 * The fields what's saved in `saved` is asked for by, each a query parameter:
 * `forecasts are asked for by their latitude and longitude` (epic `data` P33).
 * - Empty when no line says so.
 */
export function askedByOf(saved: P.SavedPlace | undefined): string[] {
  return placeLinesOf(saved)?.collections?.[saved!.collection]?.askedBy ?? []
}

/**
 * Is `field` one of the `words` a server says it searches (`SearchesWith`)?
 * - As written, or that plus `s` or `es`:  `names` is `name`, `nombres` is `nombre`, `ciudades` is `ciudad`.
 * - The runtime matches the same way:  `RestPlace`'s `searchedWord()`.
 */
export function isSearchedField(words: readonly string[], field: string): boolean {
  return words.some((word) => word === field || word === `${field}s` || word === `${field}es`)
}

/**
 * The kind of each place in the project `scope` is in:  `undefined` for one a library added, which nothing's known of.
 * - Empty:  it has no place.
 * - Asked when the project's parsed:  the lines that say so may be anywhere.
 */
export function placeKindsIn(scope: P.Scope): (string | undefined)[] {
  return [...typesIn(scope)].filter((type) => type.placeName !== undefined).map((type) => type.placeKind)
}

/** Every type `scope` can see. */
function typesIn(scope: P.Scope): Set<P.TypeScope> {
  const types = new Set<P.TypeScope>()
  for (let each: P.Scope | undefined = scope; each; each = each.parentScope) {
    for (const type of each.types?.get() ?? []) types.add(type)
  }
  return types
}

/**
 * SIDE EFFECT:  `match`, which writes to a thing of `type`, won't compile while that's saved in a read-only place.
 * - Asked when the project's parsed:  the lines that say so may be below this one, or in another file.
 * - `what`:  how the message names the write, as written.
 */
export function refuseWriteIfReadOnly(match: P.Match, type: P.TypeScope | undefined): void {
  if (!type || SP.isBuiltInTypeScope(type)) return
  const message = () => {
    const saved = type.savedPlace()
    return SP.Language.of(match.scope).parserMessage("place-read-only", {
      place: `${saved?.place ?? ""}`.replace(/_/g, " "),
      kind: SP.Language.of(match.scope).placeKindWord(`${saved?.placeType.placeKind ?? ""}`)
    })
  }
  SP.SpellWarnings.refuseIf(match, message, () => isReadOnlyPlace(type.savedPlace()))
}

/** What the program already has by a name, as `ownListOf()` finds it. */
export type OwnList = {
  /** The variable or argument it is;  none:  a property or method of what the action runs on. */
  variable?: P.ScopeVariable
  /** Its name, as words. */
  words: string
  /** What it holds, if that's known:  `list of recipes`. */
  datatype?: P.Datatype
  /** It's an action, so a call reads it, and nothing here. */
  isAction?: boolean
}

/**
 * The variable, argument, property or method called `words`, at `scope`:  what a program's own wins over a type's plural with.
 * - A lookup:  call it WHILE PARSING.
 */
export function ownListOf(scope: P.Scope, words: string): OwnList | undefined {
  const variable = scope.variables?.get(words) as P.ScopeVariable | undefined
  if (variable) return { variable, words, datatype: variable.datatype }
  const member = P.MethodScope.thingTypeOf(scope)?.getMember(words)
  if (!member) return undefined
  if (member instanceof P.ScopeVariable) return { words, datatype: member.datatype }
  return { words, isAction: true }
}

/** Reads what `ownListOf()` found. */
export function ownListAST(match: P.Match, { variable, words }: OwnList): P.ASTExpression {
  if (variable) return new P.ASTVariableExpression(match, { name: variable.name, variable })
  return new P.ASTPropertyExpression(match, { object: new P.ASTSelfLiteral(match), property: fieldNamed(words) })
}

/**
 * `read`, an expression that waits for a place, as a drawing can read it:  a drawing never waits, so it's a waited value,
 * which draws "…", or holds the whole thing, until its answer.
 * - `read` itself, anywhere but a drawing, or when it doesn't wait.
 * - `loopItems`:  what `loopItemsInDrawing()` said WHILE PARSING, as that's a lookup of the scope.
 * - Keyed by its words:  ONE value per thing, and per thing it asks.
 *   - And per item of each loop it names:  `rows={every review where its film is film}`, inside `<for film in films>`,
 *     is another read for each film, with the same words (`core.waitedValueKeyFor()`).
 */
export function readableInDrawing(
  match: P.Match,
  read: P.ASTExpression,
  loopItems: string[] | undefined
): P.ASTExpression {
  if (!loopItems) return read
  const value = new P.ASTMethodDefinition(match, { inline: true, body: read })
  if (!value.waitsItself) return read
  const name = new P.ASTStringLiteral(match, { value: JSON.stringify(`${match.inputText}`.trim()) })
  return new P.ASTCoreMethodInvocation(match, {
    methodName: "waitedValue",
    args: [waitedValueOwner(match, read, loopItems), name, value]
  })
}

/** What a waited value in a drawing belongs to:  the thing drawing, and each loop's item `read` names. */
function waitedValueOwner(match: P.Match, read: P.ASTExpression, loopItems: string[]): P.ASTExpression {
  const named = new Map<string, P.ASTVariableExpression>()
  P.forEachNode([read], (each) => {
    if (each instanceof P.ASTVariableExpression && loopItems.includes(each.name)) named.set(each.name, each)
  })
  const self = new P.ASTSelfLiteral(match)
  if (!named.size) return self
  return new P.ASTCoreMethodInvocation(match, { methodName: "waitedValueKeyFor", args: [self, ...named.values()] })
}

/** Is `scope` in a drawing's lines, a line of markup's value too? */
export function isInDrawing(scope: P.Scope): boolean {
  return !!loopItemsInDrawing(scope)
}

/**
 * The names of the items of the loops around `scope`, inside a drawing:  `[]` if there are none;  `undefined` outside a drawing.
 * - A lookup of the scope:  call it WHILE PARSING.
 */
export function loopItemsInDrawing(scope: P.Scope): string[] | undefined {
  const items: string[] = []
  for (let each: P.Scope | undefined = scope; each; each = each.parentScope) {
    if (each instanceof P.MethodScope && DrawIt.isLoop(each)) items.push(...each.args().map(({ name }) => name))
    if (DrawIt.drawingIn(each)) return items
  }
  return undefined
}

/** The name a collection goes by, from a type's name as written in its language:  `recipe` => `recipes`. */
export function collectionNameFor(typeWords: string): string {
  return P.pluralize(typeWords.trim().toLowerCase()).replace(/[\s-]+/g, "_")
}

////////////////
// ## Writes to a read
////////////////

/** The rules that read every thing of a type, a `where` or not:  what a property worked out from a place is made of. */
const SAVED_READS = /^(?:every_thing|every_thing_where|the_things|the_saved_things)$/

/**
 * SIDE EFFECT:  warns when `list`, which `match` adds to (`write` `add`) or removes from,
 * is a property worked out from a place (epic `data` I61):
 * `add its new todo to its todos`, with `its "todos" is every todo where its user is 1`.
 * - It changes only the copy the read made:  the place never hears of it, and the next read puts it back.
 *   The warning names the list that saves, `the saved todos`.
 * - Not for a list of saved things itself (`the todos`, `every todo`):  that's a save.
 * - Its property's value is asked when the warnings are gathered:  it may be declared below this line.
 */
export function warnIfWritesARead(match: P.Match, list: P.Match, write: "add" | "remove"): void {
  if (savedTypeMatchOf(list)) return
  const { member, scopeVar } = list.data as { member?: unknown; scopeVar?: unknown }
  const held = member ?? scopeVar
  if (!(held instanceof P.ScopeVariable)) return
  const read = () => (held.declaredBy ? savedReadIn(held.declaredBy) : undefined)
  const message = () => {
    const type = read()!
    const key = write === "add" ? "adds-to-a-read" : "removes-from-a-read"
    const theSavedThings = phraseForThings(match.scope, "the-saved-things", type)
    return SP.Language.of(match.scope).parserMessage(key, { theSavedThings })
  }
  SP.SpellWarnings.noteIf(match, message, () => !!read())
}

/**
 * The saved type the first read in `declaration` (a property's line, and what's under it) reads:  `undefined` for none.
 * - Its own words only:  a getter it calls, which reads a place, isn't followed.
 */
function savedReadIn(declaration: P.Match): P.TypeScope | undefined {
  const seen = new Set<P.Match>()
  let found: P.TypeScope | undefined
  const walk = (each: P.Match): void => {
    if (found || seen.has(each)) return
    seen.add(each)
    const type = SAVED_READS.test(each.rule?.name ?? "") ? (each.groups as { type?: P.Match }).type : undefined
    if (type && !Array.isArray(type) && savedPlaceOfMatch(type)) {
      found = (type.data as { scopeType?: P.TypeScope }).scopeType
      return
    }
    for (const item of each.matched) if (item instanceof P.Match) walk(item)
    for (const value of Object.values(each.data ?? {})) {
      for (const item of [value].flat()) if (item instanceof P.Match) walk(item)
    }
  }
  walk(declaration)
  return found
}

/** Where a phrase's plural goes, while its other words are agreed:  see `phraseForThings()`. */
const THINGS_MARK = "\u0000"

/**
 * Every thing of `type` as `key`'s phrase says it, in `scope`'s language:
 * `the saved todos`, Spanish's `las recetas guardadas`.
 * - Each word of the phrase but the plural agrees with the type:  Spanish's `los ... guardados` for a `receta`.
 */
export function phraseForThings(scope: P.Scope, key: "the-saved-things" | "the-things", type: P.TypeScope): string {
  const language = SP.Language.of(scope)
  const words = type.name.toLowerCase().replace(/_/g, " ")
  const things = P.Inflector.using(language.inflector, () => P.pluralize(words))
  return language
    .parserMessage(key, { things: THINGS_MARK })
    .split(" ")
    .map((word) => (word === THINGS_MARK ? things : (language.agreedForm(word, type, true) ?? word)))
    .join(" ")
}

////////////////
// ## A list's own lines
////////////////

/** What a place's lines say of paging, which a collection's own may say for it alone:  see `CollectionAt`. */
const PAGING_DETAILS: ReadonlySet<string> = new Set<keyof PagingDetails>([
  "pagesByOffset",
  "pagesByNumber",
  "pagesByLastId",
  "nextPageIn",
  "nextPageInLink",
  "nextPageSentAs",
  "pageSize",
  "pageSizeAskedWith"
])

/** What a place's lines say of what it's asked, which a collection's own may say for it alone:  see `CollectionAt`. */
const ASK_DETAILS: ReadonlySet<string> = new Set<keyof ListAsks>([
  "filters",
  "filteredWith",
  "sorts",
  "sortedWith",
  "sortOrders",
  "sortDirections",
  "searches"
])

/**
 * What a place's lines say of how often it's read again, which a list's own may say for it alone:  see `CollectionAt`,
 * `OneThingAt`, `ListsUnder` (`ListPace`).
 */
const PACE_DETAILS: ReadonlySet<string> = new Set<keyof ListPace>([
  "checkedEvery",
  "checkedAt",
  "freshFor",
  "neverChanges",
  "readWait"
])

/** A place's `announces`, which one step in under a list's line is that list's:  see `CollectionAt`. */
const ANNOUNCES = "announces"

/**
 * Does `detail`, a line one step in under a list's line (or in its type's block), say only how it pages, what it's
 * asked, where it tells of its changes, or how often it's read again:  so it's that list's?
 */
export function isListsOwnDetail(detail: PlaceDetailValue): boolean {
  const keys = Object.keys(detail)
  return (
    keys.length > 0 &&
    (keys.every((key) => PAGING_DETAILS.has(key)) ||
      keys.every((key) => ASK_DETAILS.has(key)) ||
      keys.every((key) => key === ANNOUNCES) ||
      isPaceDetail(detail))
  )
}

/** Does `detail` say only how often a list is read again (`ListPace`)? */
export function isPaceDetail(detail: PlaceDetailValue): boolean {
  const keys = Object.keys(detail)
  return keys.length > 0 && keys.every((key) => PACE_DETAILS.has(key))
}

/**
 * What the lines one step in under a list's line say of how often it's read again:  `undefined` for none.
 * - For a line that says only that of its list, a thing's or a list under each thing (`OneThingAt`, `ListsUnder`).
 */
export function paceUnder(body: P.Match | undefined): ListPace | undefined {
  const pace: ListPace = {}
  const seen = new Set<P.Match>()
  const visit = (each: P.Match) => {
    if (seen.has(each)) return
    seen.add(each)
    if (each.rule instanceof PlaceDetail) {
      const detail = each.rule.detailOf(each as never)
      if (isPaceDetail(detail)) Object.assign(pace, detail)
      return
    }
    for (const item of each.matched) if (item instanceof P.Match) visit(item)
  }
  if (body) visit(body)
  return Object.keys(pace).length ? pace : undefined
}

/**
 * What the paging lines, the lines saying what it's asked, where it tells of its changes, and how often it's read
 * again, under a collection's line say:  each `undefined` for none.
 */
export function listLinesUnder(
  body: P.Match | undefined,
  stopAt: (match: P.Match) => boolean = () => false
): {
  paging: PagingDetails | undefined
  asks: ListAsks
  announces: PlaceDetailValue["announces"]
  pace: ListPace
} {
  const paging: PagingDetails = {}
  const asks: ListAsks = {}
  const pace: ListPace = {}
  let announces: PlaceDetailValue["announces"]
  const seen = new Set<P.Match>()
  const visit = (each: P.Match) => {
    if (seen.has(each)) return
    seen.add(each)
    if (each.rule instanceof PlaceDetail) {
      const detail = each.rule.detailOf(each as never)
      if (!isListsOwnDetail(detail)) return
      if (detail.announces) return void (announces = detail.announces)
      if (isPaceDetail(detail)) return void Object.assign(pace, detail)
      const { sortOrders, ...rest } = detail as ListAsks & PagingDetails
      if (Object.keys(rest).every((key) => PAGING_DETAILS.has(key))) Object.assign(paging, rest)
      else Object.assign(asks, rest)
      if (sortOrders) asks.sortOrders = [...(asks.sortOrders ?? []), ...sortOrders]
      return
    }
    if (stopAt(each)) return
    for (const item of each.matched) if (item instanceof P.Match) visit(item)
  }
  if (body) visit(body)
  return { paging: Object.keys(paging).length ? paging : undefined, asks, announces, pace }
}

/**
 * What a list says for itself in the lines of `body`, under its `live at` line or in its type's block:
 * its paging, what it's asked, how often it's read again, where it tells of its changes;  as its collection holds them.
 * - `stopAt`:  a line whose own lines are another list's, not looked inside.
 */
export function listsOwnEntryUnder(
  body: P.Match | undefined,
  stopAt?: (match: P.Match) => boolean
): NonNullable<PlaceDetailValue["collections"]>[string] {
  const { paging, asks, announces, pace } = listLinesUnder(body, stopAt)
  return { ...(paging && { paging }), ...asks, ...pace, ...(announces && { announces: announces.at }) }
}

/**
 * The places `scope`'s file declares, as far as it's parsed:  each a type with a place's name, declared by a line of
 * this file.
 */
export function placesInFileOf(scope: P.Scope): P.TypeScope[] {
  const file = fileScopeOf(scope)
  const isOurs = (type: P.TypeScope) =>
    !!type.placeName && !!type.declaredBy && fileScopeOf(type.declaredBy.scope) === file
  return (scope.types?.scan(isOurs) ?? []).filter(isOurs)
}

/** The file `scope` is in. */
function fileScopeOf(scope: P.Scope | undefined): P.Scope | undefined {
  for (let each = scope; each; each = each.parentScope) if (each instanceof P.FileScope) return each
  return undefined
}
