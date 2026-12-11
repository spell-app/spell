/**
 * A place's rows as things:  ONE thing per type and id, however many reads bring it (epic `data` P2, J11).
 *
 * ```ts
 * const things = new PlaceThings({ cache: places.cache })
 * const result = places.read({ placeName: "cookbook", collection: "recipes", type: "Recipe" })
 * await result.load()
 * const recipes = things.thingsFrom(result)   // made the first time
 * await result.reload()
 * things.thingsFrom(result)                   // the SAME things, changed in place, so what draws them redraws
 * ```
 *
 * - A new id is made by the `Loader`'s entry reading, which stays synchronous:
 *   by the time a row gets here, it has already been waited for.
 * - A known id is changed in place, the way `StateMirror.read()` does it.
 *   - NEVER through `Loader.load()`:  it forgets the undo history, and hands a known thing back unchanged.
 *   - Only the fields the row has:  a read that selected some takes nothing from the others.
 * - All of it runs `whileReading()`:  what it changes joins no undo step and goes to no program running elsewhere,
 *   so a refresh or a heal never comes back as a write.
 * - A reference in a row, `{ "$ref": "Person#matt" }`, finds that thing, or its row in the cache.
 * - By file, `spell/parser/core/places`, NOT in the core's barrel or `model`:  a program with no places pays nothing.
 * - Its only part of `spell/places` at run time is `idOfRow()` and `BrowserCopy`:
 *   the rest of that folder is the caller's.
 *
 * Handed `places`, what's done to those things goes back to their place (epic `data` P3):
 *
 * ```ts
 * const things = new PlaceThings({ places })
 * const [recipe] = things.thingsFrom(result)
 * recipe.title = "Stew"                      // shown at once;  pending, kept on this device, sent soon
 * ```
 *
 * - Every write is heard where undo hears it (`onPlaceWrite()`, `core.ts`):  a thing with no place costs one lookup,
 *   a program with no places one check.
 * - An action's changes are a group, held until it ends, and dropped if it's cancelled:
 *   one person's action through `core.runAction()`, or one declared with `declareAction()`.
 * - Undo needs nothing here:  its put-back is a write like any other (`PendingChanges`).
 * - A place's answers, heals and put-backs come back through `Places.onRows()`, and change each thing in place.
 * - A refused write raises a notice, anywhere in the app:  Retry, or Show me.
 * - A write merged over what someone else saved raises one too, holding what was lost:  Use theirs, or Show me.
 * - `draftOf()`:  a copy of a thing that takes changes and sends nothing, until it's saved.
 * - A list's change is a write of that field, the whole list, on a place that can take no more;
 *   on one that takes `edits`, a room, it's only the items that changed, so two at once both stay (T17).
 * - A room is followed as its first read's things are made (`PlaceHeal.follow()`):  what others do shows here too.
 *   Someone deleting what you're editing raises a notice with Restore;  your long text replaced, one with Use mine.
 * - `saveNew()`:  a thing made here goes to a place, under its own id (`Thing.id`, made in the browser).
 * - Telling the program what changed (epic `data` P13), each thing once, soon after, with the fields:
 *   - `a-recipe-change`, to the thing, up its chain (`core.send()`):  `when a recipe changes:`, whoever changed it.
 *   - `someone-else-change` too, when it wasn't this page:  `- when someone else changes it:`.
 *   - Only what really differs:  a row read again, or an answer to my own write, is no change;
 *     nor is what a read asking for fields it first left out brings (`quietly`).
 *   - Nobody takes `someone-else-change`, and a draft of that thing is open:  a plain notice, as what's on the draft's form
 *     doesn't show it.  A form on the thing itself shows it by itself, so it needs none.
 *
 * For the editor's side bar (epic `data` P9, request r1 of epic `editor`):
 *
 * ```ts
 * places.originOf(recipe, "title")             // which place, can it be written, why not, is it a sample
 * const edit = things.startEdit(recipe, "title", { title: "Change Title" })
 * edit.set("Stew")                             // a plain set, shown at once, held:  once per keystroke if you like
 * edit.commit()                                // one undo step, and the change goes out (J4)
 * ```
 *
 * - `originOf()` is `Places`'s;  it asks here about a thing:  `describeValue()`.
 * - A sample (`spell/places/SamplePlace`) isn't known here, so a program doesn't carry it.
 *   This only makes sure nothing done for one reaches the real place:  `swapped()`.
 */
import {
  CanceledError,
  trackersOf,
  ITEMS_KEY,
  keysOf,
  nestedFieldOf,
  schemaOf,
  getProp,
  safelyCallAll,
  setProp,
  sourcesReadBy,
  TYPE_KEY,
  untrackReads,
  unsetReadsNothing,
  type Schema
} from "spell/util"
import { HeldMap } from "spell/util/HeldMap"
import { Tracker } from "spell/util/reactive"
import type { UndoRecord } from "spell/util/persist/persist.types"
import type { UndoStack } from "spell/util/persist/UndoStack"
import type {
  PendingChanges,
  PendingGroup,
  PlaceConflict,
  PlaceLostText,
  PlaceRowsChange,
  PlaceThingDeleted,
  PlaceWriteFailure
} from "spell/places/PendingChanges"
import type { PlaceCache } from "spell/places/PlaceCache"
import type { PlaceResult } from "spell/places/PlaceResult"
import type { PlaceThingMaker, Places, SavedValue, WorkedOutValue } from "spell/places/Places"
import { ourNameFor } from "spell/places/FieldNames"
import { DRAFT_STORE, idOfRow, placeNameOf, type PlaceRow } from "spell/places/places.types"
import { POSITIONS_KEY } from "spell/places/positions"
import { parseRef } from "spell/places/refs"
import { BrowserCopy } from "spell/places/SaveQueue"

import type { CoreMessageKey } from "./core.types"
import { core, onPlaceWrite, whileReading, type PlaceWriteListener } from "./core"
import { valueAsDeclared, valueAsWritten, Loader, REF_KEY, Saver, type LoaderOptions } from "./saving"
import { fieldsOf, hasSetter, isPlainObject, setField } from "./state"
import { arrivingAnswerHolding } from "./asItComes"
// Import directly to avoid circular import
import { List } from "./classes/List"
import { keepsKeyAsItCame, Thing } from "./classes/Thing"

/** A thing or a list:  what a row becomes. */
type SpellObject = Thing | List

/** A list made by following a field of addresses:  `rememberLinkedList()`. */
export type LinkedListHome = {
  /** Whose field it is. */
  owner: SpellObject
  /** Its name. */
  field: string
  /** `items` as the field holds them:  each followed thing as the field had it, a new one by its address. */
  entriesFor(items: readonly unknown[]): unknown[]
  /** Those are what the field holds now:  a read of it finds them. */
  wrote(entries: readonly unknown[]): void
}

/** Options for `PlaceThings`. */
export type PlaceThingsOptions = Pick<LoaderOptions, "classNamed"> & {
  /** The cache of rows, where a reference in a row finds what it names.  Left out:  `places`'s. */
  cache?: PlaceCache
  /** The places its things are kept in:  given, what's done to them goes back there.  Left out:  they only read. */
  places?: Places
  /**
   * What the notice's Show me does.
   * - Default:  sends the thing the event `show-me`, up its chain to the app (`core.send()`), whose handler goes there.
   */
  showMe?: (thing: SpellObject) => void
}

/** Where a thing made from a row is kept, for what's done to it to go back there. */
type ThingHome = {
  /** Which `PlaceThings` made it. */
  things: PlaceThings
  /** The place's name. */
  placeName: string
  /** Its collection. */
  collection: string
  /** Its class's name. */
  type: string
  /** Its id:  it changes when a place that makes its ids names it. */
  id: string
}

/** Each thing kept in a place, and where. */
const HOMES = new WeakMap<object, ThingHome>()

/** Each plain list held by a thing in a place or a draft, and which field of what. */
const LIST_FIELDS = new WeakMap<object, { owner: SpellObject; field: string }>()

/** How a thing changed, as an event says it. */
export type SavedChangeKind = "changed" | "added" | "removed"

/** Each draft's copy, and its draft. */
const DRAFT_COPIES = new WeakMap<object, PlaceDraft>()

/** The event Show me sends, unless `PlaceThingsOptions.showMe` says otherwise. */
const SHOW_ME_EVENT = "show-me"

/** The refusal notice that says why, by the refusal's `whyNot`;  any other, the plain one, `write-refused`. */
const REFUSAL_MESSAGES: Partial<Record<string, CoreMessageKey>> = {
  role: "write-refused-role",
  owner: "write-refused-owner",
  "taken down": "write-refused-taken-down",
  full: "write-refused-full",
  "not listed": "write-refused-not-listed",
  "used up": "write-refused-used-up"
}

/** The refusal notice that names the role it takes, by what it `needs` (epic `atmosphere` P23). */
const NEEDS_MESSAGES: Partial<Record<string, CoreMessageKey>> = {
  editor: "write-refused-editor",
  manager: "write-refused-manager"
}

/**
 * `thing`'s `field`, set to `value`, the text so far of an answer still arriving (`core.answerAsItComes()`):
 * it takes the whole answer once the last word is in, as the change saving it does (epic `solid-2-final` Q39).
 * - Not if something else was set there meanwhile, nor after a break:  what came is what was set.
 */
function holdUntilArrived(thing: SpellObject, field: string, value: unknown): void {
  const answer = arrivingAnswerHolding(value)
  if (!answer) return
  void answer.arrived.then((how) => {
    const fields = thing as unknown as Record<string, unknown>
    if (how === "complete" && fields[field] === value) fields[field] = answer.contents
  })
}

/** Every write, sent to whichever `PlaceThings` or draft the thing belongs to:  ONE for all of them. */
const PLACE_WRITES: PlaceWriteListener = {
  setting(target, property, was, value) {
    if (property === "id" || property.startsWith("$")) return
    if (value instanceof List) rememberListField(value, target as SpellObject, property)
    const draft = DRAFT_COPIES.get(target)
    if (draft) return draft.noteField(property, value)
    const home = HOMES.get(target)
    if (home) {
      home.things.noteWrite(home, property, was, value)
      return holdUntilArrived(target as SpellObject, property, value)
    }
    const holder = HELD_BY.get(target)
    if (holder) noteWriteToHeld(target as SpellObject, holder, property, value)
  },
  items(list, before, after) {
    const linked = LINKED_LISTS.get(list)
    if (linked) {
      const home = HOMES.get(linked.owner)
      if (!home) return
      const entries = linked.entriesFor(after)
      home.things.noteWrite(home, linked.field, linked.entriesFor(before), entries)
      return linked.wrote(entries)
    }
    const held = LIST_FIELDS.get(list)
    if (held) {
      noteHeldItems(after, held.owner, held.field)
      const draft = DRAFT_COPIES.get(held.owner)
      if (draft) return draft.noteField(held.field, after)
      const home = HOMES.get(held.owner)
      return home?.things.noteWrite(home, held.field, before, after)
    }
    const home = HOMES.get(list)
    if (!home) return
    // a saved list's own items, when they're saved nowhere else, are inside its row:  a change to one is a write of them
    noteHeldItems(after, list as SpellObject, ITEMS_KEY)
    home.things.noteWrite(home, ITEMS_KEY, before, after)
  }
}

/** The time that's stamped once. */
const CREATED_FIELD = "created"

/** Lists made by following a field of addresses:  a change to one writes the addresses back (`rememberLinkedList()`). */
const LINKED_LISTS = new WeakMap<object, LinkedListHome>()

/**
 * `list` is what following `owner`'s `field` of addresses made:  a change to it is a write of that field's addresses.
 * - What `core.linked()` does with a list of addresses it follows (epic `data` T74).
 */
export function rememberLinkedList(list: List, home: LinkedListHome): void {
  LINKED_LISTS.set(list, home)
}

/** Does `field` of `Class` hold things by their addresses? */
function isLinkField(Class: never, field: string): boolean {
  return !!schemaOf(Class as Function).info(field)?.link
}

/** A thing as a field holding addresses holds it:  a list of them, or a thing by its id, which is its address at its place. */
export function addressOfLinked(value: unknown): unknown {
  if (value instanceof List) return value.items.map(addressOfLinked)
  if (Array.isArray(value)) return value.map(addressOfLinked)
  if (!(value instanceof Thing) && !(value instanceof List)) return value
  return HOMES.get(value)?.id ?? value.id
}

/** Note that `list`, a plain one, is `owner`'s `field`, so a change to it is a write to that field. */
function rememberListField(list: List, owner: SpellObject, field: string): void {
  if (list.constructor !== List) return
  LIST_FIELDS.set(list, { owner, field })
  noteHeldItems(list.items, owner, field)
}

/**
 * Who holds each thing saved inside its owner's row, and in which of its fields:  `the recipe of an ingredient`.
 * - A saved list's own items are in its `ITEMS_KEY`.
 */
const HELD_BY = new WeakMap<object, { owner: SpellObject; field: string }>()

/**
 * A thing saved inside the row of what holds it, whole:
 * - as its class says, `an ingredient belongs to one recipe`
 * - or a thing of a type saved in no place, which has nowhere else to be:  a saved checklist's tasks
 *   (epic `language` T66:  written as a reference to nothing, its items came back empty after a reload)
 */
function isSavedWithOwner(thing: object | undefined): boolean {
  if (!(thing instanceof Thing || thing instanceof List)) return false
  const Class = thing.constructor as { savedWith?: unknown; savedIn?: unknown }
  return !!Class.savedWith || !Class.savedIn
}

/** Note that each of `items` saved inside its owner's row is now `owner`'s. */
function noteHeldItems(items: readonly unknown[], owner: SpellObject, field: string): void {
  for (const item of items) if (isSavedWithOwner(item as object)) HELD_BY.set(item as object, { owner, field })
}

/** Who holds `thing`, saved inside its owner's row:  `core.ownerOfSaved()`. */
export function heldBy(thing: object): SpellObject | undefined {
  return HELD_BY.get(thing)?.owner
}

/**
 * A field of `thing`, saved inside its owner's row, is about to be `value`:  the owner's list is what's written.
 * - About to:  `noteSetting()` says so before the value lands, so the row written says the new value itself.
 */
function noteWriteToHeld(
  thing: SpellObject,
  { owner, field }: { owner: SpellObject; field: string },
  property: string,
  value: unknown
): void {
  const home = HOMES.get(owner)
  if (!home) return
  const list = field === ITEMS_KEY ? (owner as List) : ((owner as unknown as Record<string, unknown>)[field] as List)
  home.things.noteHeldChange(home, field, list.items, thing, property, value)
}

/** Marks a thing written inside a row, for `PlaceThings.make()`:  a key with a dollar, so it's never a prop. */
const INSIDE_KEY = "$inside"

/** Things made from a plain object inside a row:  `PlaceThings.withThingsInside()`. */
const THINGS_INSIDE_ROWS = new WeakSet<SpellObject>()

/**
 * The name `schema` declares for `field`, by its words:  a place's `display_title` or `Display Title`, as `displayTitle`.
 * - A field its type says is `stored as` that name, by its own.
 * - None declared:  `field` itself.
 * - What a web server sends is named so already (`FieldNames`);  this finds the rest, a sheet's columns and what's inside a row.
 */
function nameDeclaredIn(
  schema: ReturnType<typeof schemaOf>,
  field: string,
  { isInside = false }: { isInside?: boolean } = {}
): string {
  // inside a row, as the place sent it:  what a line says it's called there first,
  // `its "number" is a number, stored as "id"` over the id every thing has (a row of a place is ours already)
  const stored = isInside ? storedAsNamesOf(schema).get(field) : undefined
  if (stored) return stored
  if (schema.info(field)) return field
  const storedAs = storedAsNamesOf(schema).get(field)
  if (storedAs) return storedAs
  const ours = ourNameFor(field)
  return schema.info(ours) ? ours : field
}

/**
 * `value`, a link with its name (PokéAPI's `{ "name": "pikachu", "url": "https://..." }`), as its address,
 * as a link field or text holds one;  a list of them, each;  anything else as it is.
 */
function addressesOf(value: unknown): unknown {
  if (Array.isArray(value)) return value.every(isNamedLink) ? value.map((each) => (each as { url: string }).url) : value
  return isNamedLink(value) ? (value as { url: string }).url : value
}

/**
 * `value`, lists side by side, as the list of things they make:
 * each item's fields the items at one place in each list (epic `data` P33).
 * - Open-Meteo's `"hourly": { "time": [...], "temperature_2m": [...] }`, read by `its "hours" is a list of hours`:
 *   each hour its `time` and its `temperature_2m`.
 * - Only an object whose every field is a list, all the same length:  anything else as it is.
 */
function rowsOfListsSideBySide(value: unknown): unknown {
  if (!isPlainObject(value)) return value
  const lists = Object.entries(value as Record<string, unknown>)
  if (!lists.length || !lists.every(([, list]) => Array.isArray(list))) return value
  const length = (lists[0]![1] as unknown[]).length
  if (!lists.every(([, list]) => (list as unknown[]).length === length)) return value
  return Array.from({ length }, (_, at) =>
    Object.fromEntries(lists.map(([field, list]) => [field, (list as unknown[])[at]]))
  )
}

/**
 * The fields a map by name's key can go in, in each thing it makes, the first its type declares:  `rowsOfMapByKey()`.
 * - `code`:  REST Countries' `"EUR"` (epic `data` P35)
 * - `key`:  a name that repeats from thing to thing, as a part's sockets' names do, which an `id` can't hold:  an id
 *   names one thing in the whole program
 */
const MAP_KEY_FIELDS = ["code", "key"] as const

/**
 * `value`, a map by name, as the list of things it makes, each its key and what it holds (epic `data` P35):
 * REST Countries' `"currencies": { "EUR": { "name": "Euro", "symbol": "€" } }`,
 * read by `its "currencies" is a list of currencies`, is a currency whose `code` is `EUR`.
 * - Only where a list of things with a `code` or a `key` is declared:  `schema` is the things'.
 *   - Its key goes in the one the type declares (`MAP_KEY_FIELDS`), `code` if it declares both.
 * - A plain value goes in the one other field the type declares:
 *   `"languages": { "fra": "French" }` is a language whose `code` is `fra`, and its `name` `French`.
 * - At any depth:  each thing it makes is read by the same steps, so a map by name inside one is a list too.
 * - Anything but a plain object as it is.
 */
function rowsOfMapByKey(value: unknown, schema: ReturnType<typeof schemaOf>): unknown {
  if (!isPlainObject(value)) return value
  const keyField = MAP_KEY_FIELDS.find((field) => schema.info(field))
  if (!keyField) return value
  const others = [...schema.declared.keys()].filter((field) => field !== keyField)
  return Object.entries(value as Record<string, unknown>).map(([key, held]) => {
    if (isPlainObject(held)) return { [keyField]: key, ...(held as object) }
    return others.length === 1 ? { [keyField]: key, [others[0]!]: held } : { [keyField]: key }
  })
}

/** Is this a link with its name, and nothing more:  `{ name, url }`? */
function isNamedLink(value: unknown): boolean {
  if (!isPlainObject(value)) return false
  const { url, ...rest } = value as Record<string, unknown>
  return typeof url === "string" && Object.keys(rest).every((key) => key === "name")
}

/** Each field `schema` says its place calls something else, by that name:  `avg_ht` => `averageHeight`. */
function storedAsNamesOf(schema: ReturnType<typeof schemaOf>): Map<string, string> {
  let names = STORED_AS_NAMES.get(schema)
  if (names) return names
  names = new Map()
  for (let each = schema as typeof schema | undefined; each; each = each.parent) {
    for (const [name, info] of each.declared)
      if (info.storedAs !== undefined && !names.has(info.storedAs)) names.set(info.storedAs, name)
  }
  STORED_AS_NAMES.set(schema, names)
  return names
}

/** What `storedAsNamesOf()` found, for each schema. */
const STORED_AS_NAMES = new WeakMap<object, Map<string, string>>()

/**
 * The key a place sent each field of a type held inside a row under, by our name:  `runBy` => `run_by`, for a thing
 * made from `{ "run_by": "ada" }` (`PlaceThings.withThingsInside()`).  What it's written back under:  `sourceKeyOf()`.
 * - By type, as a place's `FieldNames` is by collection:  a thing of that type made here writes the same keys.
 * - Only keys that aren't ours as they are.
 */
const SOURCE_KEYS = new WeakMap<Function, Map<string, string>>()

/** SIDE EFFECT:  a row sent `Class`'s field `ours` under `key` (`SOURCE_KEYS`). */
function noteSourceKey(Class: Function, ours: string, key: string): void {
  if (ours === key) return
  let keys = SOURCE_KEYS.get(Class)
  if (!keys) SOURCE_KEYS.set(Class, (keys = new Map()))
  keys.set(ours, key)
}

/**
 * The key a row holds `Class`'s field `ours` under, inside the row of what holds it:
 * - what its line says it's `stored as`, `its "remark" is text, stored as "note"` => `note`
 * - else the key a row sent it under (`SOURCE_KEYS`), `checked_at` for `checkedAt`
 * - else ours:  a field no row has sent yet, or a key an object type keeps as it came
 */
function sourceKeyOf(Class: Function, ours: string): string {
  return schemaOf(Class).info(ours)?.storedAs ?? SOURCE_KEYS.get(Class)?.get(ours) ?? ours
}

/**
 * A value as a row holds it:  a date as text, a list as an array, a thing as a reference to it.
 * - On `Saver`'s writing, which is the same but for a thing it would write whole.
 */
class RowWriter extends Saver {
  /**
   * `value` as a row holds it:  a thing inside the row is plain fields again, as the place holds them, each under the
   * place's key for it (`insideRowFor()`).
   */
  jsonFor(value: unknown): unknown {
    return this.write(value, (thing) => {
      if (THINGS_INSIDE_ROWS.has(thing)) return this.insideRowFor(thing)
      return isSavedWithOwner(thing)
        ? { [TYPE_KEY]: thing.constructor.name, id: thing.id, ...this.insideRowFor(thing) }
        : { [REF_KEY]: `${thing.constructor.name}#${thing.id}` }
    })
  }

  /**
   * Every field `thing` holds but its id, as a row holds a thing inside it:  each under the place's own key
   * (`sourceKeyOf()`), `run_by` for our `runBy`, so what's written back is what was read.
   * - A row's own fields aren't renamed here:  their place does it (`FieldNames`).
   */
  insideRowFor(thing: SpellObject): PlaceRow {
    const Class = thing.constructor as Function
    return Object.fromEntries(Object.entries(this.rowFor(thing)).map(([key, json]) => [sourceKeyOf(Class, key), json]))
  }

  /** Every field `thing` holds, but its id. */
  rowFor(thing: SpellObject): PlaceRow {
    return this.writeProps(thing, {}, (held) => this.jsonFor(held), "id")
  }
}

/****************
 * ### `PlaceThings`
 * Makes rows into things, one thing per type and id:  see the file's docs.
 * - One per program:  it's what remembers which things it made.
 * - A `Loader`, for its entry reading:  its `load()` is left to saved things.
 ****************/
export class PlaceThings extends Loader implements PlaceThingMaker {
  /** The places its things are kept in. */
  private readonly places: Places | undefined
  /** What Show me does. */
  private readonly showMe: (thing: SpellObject) => void
  /** Writes values as rows hold them. */
  private readonly writer = new RowWriter()
  /** The group open now for each place's changes, and which action it's for. */
  private readonly openGroups = new Map<PendingChanges, { action: unknown; group: PendingGroup & { number: number } }>()
  /** Its own writes are going out:  they mustn't come back through `Places.onRows()` mid-write. */
  private isWriting = false
  /** The group a draft's save is writing into. */
  private savingInGroup: number | undefined

  /**
   * Things made from rows.
   * - throws `TypeError` with neither `cache` nor `places`
   * - throws with no `classNamed`, and no running program to find classes in:  see `Loader`
   */
  constructor({ cache, places, classNamed, showMe }: PlaceThingsOptions) {
    const rows = cache ?? places?.cache
    if (!rows) throw new TypeError("new PlaceThings():  it needs `places`, or a `cache` of rows to find references in")
    super({ entryFor: (ref) => entryOfCachedRow(rows, ref), ...(classNamed && { classNamed }) })
    // a thing nothing reads any more is held weakly (`letGo()`):  whoever still holds it keeps the one
    this.loaded = new HeldMap()
    this.places = places
    places?.stampTimesBy(
      (type) => (this.classNamed(type) as { savedIn?: { times?: string[] } } | undefined)?.savedIn?.times ?? []
    )
    this.showMe = showMe ?? ((thing) => void (core as Partial<Pick<typeof core, "send">>).send?.(thing, SHOW_ME_EVENT))
    if (places) {
      onPlaceWrite(PLACE_WRITES)
      places.onRows((change) => this.rowsChanged(change))
      places.onWriteFailed((failure) => this.writeFailed(failure))
      places.onConflict((conflict) => this.merged(conflict))
      places.onLost((lost) => this.lostText(lost))
      places.onThingDeleted((deleted) => this.thingDeleted(deleted))
      places.onSwapped((placeName) => this.swapped(placeName))
      places.addThingMaker(this)
    }
  }

  /**
   * The thing for each row of `result`, in order:  each made, or changed in place -- see the file's docs.
   * - Follows `result`'s rows and nothing else, so a computation re-runs when they change.
   * - What differs from a thing known already is someone else's change, and told, unless it's `quietly`:
   *   a read asking for what it first left out.
   * - throws `TypeError` if `result` has no `type`, or nothing is known by its type's name
   */
  thingsFrom(
    result: PlaceResult,
    { quietly = false, reader }: { quietly?: boolean; reader?: object } = {}
  ): SpellObject[] {
    const { type, contents = [] } = result
    if (type === undefined) {
      throw new TypeError(
        "PlaceThings.thingsFrom():  this read has no `type`, so its rows can't be things;  give it one"
      )
    }
    const { placeName, collection } = result
    const { idOf, live } = result.place.describe()
    if (this.places && live === "push") this.followPlace(placeName, collection, type, reader)
    return untrackReads(() =>
      whileReading(() =>
        contents.map((row) => {
          const thing = this.thingFrom(type, row, idOf, { tellsChanges: !quietly })
          const id = idOfRow(row, idOf)
          if (this.places && id !== undefined) this.remember(thing, { things: this, placeName, collection, type, id })
          return thing
        })
      )
    )
  }

  ////////////////
  // ## What's done to a thing goes to its place
  ////////////////

  /**
   * Follow what a place that pushes says, once for each collection it's read from, while something reads it.
   * - `reader`:  what's reading it (the program's read of a list):  once every reader has let go (`letGoOf()`), it stops
   *   following, so a server watching for pages sees the last one leave (epic `data` I150).
   * - With no reader (what an action read, a link followed), it follows for as long as the page is open, as it always did.
   */
  private followPlace(placeName: string, collection: string, type: string, reader: object | undefined): void {
    const key = `${placeName}\n${collection}\n${type}`
    let followed = this.following.get(key)
    if (!followed) {
      const stops = [this.places!.heal.follow({ placeName, collection, type }), this.noticeWhileAway(placeName)]
      const stop = () => safelyCallAll(stops)
      followed = { stop, readers: new Set(), isForGood: false }
      this.following.set(key, followed)
    }
    if (reader) followed.readers.add(reader)
    else followed.isForGood = true
  }

  /**
   * While its place's stream is away, one notice says so, once a break (epic `data` Q130, T178):  what's shown may be
   * out of date, and catches up by itself.  Nothing is said when it's back.
   * - One per place, however many of its lists are followed.
   * - Returns what stops it.
   */
  private noticeWhileAway(placeName: string): () => void {
    const place = this.places!.placeFor(placeName)
    if (!place?.onAway) return () => {}
    let away = this.awayNotices.get(placeName)
    if (!away) {
      const state = { isAway: false, followers: 0, stops: [] as (() => void)[] }
      state.stops.push(
        place.onAway(() => {
          if (state.isAway) return
          state.isAway = true
          void core.notify(core.message("stream-away", { place: placeNameOf(placeName).replaceAll("_", " ") }), {
            class: "warning"
          })
        }),
        place.onBack?.(() => void (state.isAway = false)) ?? (() => {})
      )
      this.awayNotices.set(placeName, (away = state))
    }
    away.followers++
    return () => {
      if (--away.followers) return
      this.awayNotices.delete(placeName)
      safelyCallAll(away.stops)
    }
  }
  /** Each place's notice while away:  whether it's said, how many follow it, and what stops hearing it. */
  private readonly awayNotices = new Map<string, { isAway: boolean; followers: number; stops: (() => void)[] }>()

  /** `reader` reads none of what it read any more:  what nothing else reads stops being followed.  NEVER throws. */
  letGoOf(reader: object): void {
    for (const [key, followed] of this.following) {
      if (!followed.readers.delete(reader) || followed.readers.size || followed.isForGood) continue
      this.following.delete(key)
      safelyCallAll([followed.stop])
    }
  }

  /**
   * Nothing reads the thing of `type` and `id` now (epic `data` P59):  it's held weakly, as its row in the cache, so it
   * leaves memory unless something still holds it -- a page's variable, an element drawn -- which then keeps the same thing.
   * - Kept as it is:  one with changes waiting to go out, or a draft open.
   * - NEVER throws.
   */
  letGo(placeName: string, type: string, id: string): void {
    const ref = `${type}#${id}`
    const thing = (this.loaded as HeldMap<string, SpellObject>).isHeld(ref) ? this.loaded.get(ref) : undefined
    if (!thing || this.drafts.get(thing)?.isStillGood || this.places?.hasPendingFor(placeName, type, id)) return
    ;(this.loaded as HeldMap<string, SpellObject>).letGo(ref)
    this.places?.letGoRow(placeName, type, id)
  }

  /** What it's following, by place, collection and type:  what stops it, and who reads it. */
  private readonly following = new Map<string, { stop: () => void; readers: Set<object>; isForGood: boolean }>()

  /**
   * `thing`, made here, is now kept in a place:  sent there whole, under its own id (`Thing.id`, made in the browser).
   * - A place that makes its own ids renames it when it answers.
   * - throws `TypeError` with no `places`;  `PlaceError` if nothing goes by that name
   */
  saveNew(thing: SpellObject, { placeName, collection }: { placeName: string; collection: string }): void {
    const type = thing.constructor.name
    const { id } = thing
    const pending = this.placesOrDie("saveNew").pendingFor(placeName)
    this.remember(thing, { things: this, placeName, collection, type, id })
    this.loaded.set(`${type}#${id}`, thing)
    this.noteChanged(thing, { kind: "added" })
    const group = this.groupNumberFor(pending)
    const times = this.placesOrDie("saveNew").timesStampedOn(type, this.places!.placeForOrDie(placeName))
    const now = this.nextStampTime()
    const allTimes = (thing.constructor as { savedIn?: { times?: readonly string[] } }).savedIn?.times ?? []
    const names = storedAsNamesOf(schemaOf(thing.constructor))
    const propertyOf = (field: string) => names.get(field) ?? field
    // a thing saved again, by undo:  it keeps when it was first saved
    const createdBefore = allTimes.includes(CREATED_FIELD)
      ? whileReading(() => getProp(thing, propertyOf(CREATED_FIELD)))
      : undefined
    const stampOf = (field: string) =>
      (field === CREATED_FIELD && createdBefore instanceof Date ? createdBefore : now).toISOString()
    const stamps = Object.fromEntries(times.map((field) => [field, stampOf(field)]))
    const timeProperties = allTimes.map(propertyOf)
    const row = Object.fromEntries(
      Object.entries(this.rowAsWritten(thing)).filter(([field]) => !timeProperties.includes(field))
    )
    this.writing(() =>
      pending.insert({
        collection,
        type,
        id,
        fields: { ...row, ...stamps },
        ...(group !== undefined && { group })
      })
    )
    // shown even where the place can't keep them:  what's added here stays on top until it's read again
    this.showStamps(
      thing,
      allTimes.filter((field) => field !== CREATED_FIELD || !createdBefore),
      now
    )
  }

  /** Now, later than any stamp this page made before:  things saved in one moment still have an order. */
  private nextStampTime(): Date {
    this.lastStampMs = Math.max(Date.now(), this.lastStampMs + 1)
    return new Date(this.lastStampMs)
  }

  /** The last time it stamped, ms:  `nextStampTime()`. */
  private lastStampMs = 0

  /** SIDE EFFECT:  `thing`'s `fields`, Spell's two times, say `now`:  reading in, so it's no change anybody made. */
  private showStamps(thing: SpellObject, fields: readonly string[], now: Date): void {
    const names = storedAsNamesOf(schemaOf(thing.constructor))
    whileReading(() => {
      for (const field of fields) writeInto(thing, names.get(field) ?? field, now)
    })
  }

  /** Every field of `thing` as its place wants it:  `fieldAsWritten()`. */
  private rowAsWritten(thing: SpellObject): PlaceRow {
    const Class = thing.constructor as never
    return Object.fromEntries(
      Object.entries(this.writer.rowFor(thing)).map(([field, json]) => [
        field,
        isLinkField(Class, field) ? addressOfLinked(getProp(thing, field)) : valueAsWritten(Class, field, json)
      ])
    )
  }

  /**
   * `value`, held in `field` of `Class`, as its place wants it.
   * - A number it sent as text goes back as text (`valueAsWritten()`).
   * - A field that links to things:  their addresses, never a reference (`addressOfLinked()`).
   */
  private fieldAsWritten(Class: never, field: string, value: unknown): unknown {
    if (!Class) return this.writer.jsonFor(value)
    return valueAsWritten(Class, field, isLinkField(Class, field) ? addressOfLinked(value) : this.writer.jsonFor(value))
  }

  /**
   * `thing`, kept in a place, is gone from it.
   * - What it holds on to stays:  it's still a thing here.
   * - A thing in no place:  nothing happens.
   */
  remove(thing: SpellObject): void {
    const home = HOMES.get(thing)
    if (!home) return
    const pending = this.placesOrDie("remove").pendingFor(home.placeName)
    const group = this.groupNumberFor(pending)
    const { collection, type, id } = home
    pending.delete({ collection, type, id, ...(group !== undefined && { group }) })
    this.noteChanged(thing, { kind: "removed" })
  }

  /**
   * A draft of `thing`:  its `thing` takes changes, and they stay apart until `save()`.
   * - ONE per thing:  asked again before it's saved or cancelled, the same draft;  after, a new one (T135).
   * - What it's holding is kept on this device, and comes back on the next visit.
   * - throws `TypeError` for a thing kept in no place
   */
  draftOf(thing: SpellObject): PlaceDraft {
    const home = HOMES.get(thing)
    if (!home) throw new TypeError("PlaceThings.draftOf():  this thing isn't kept in a place;  it needs no draft")
    let draft = this.drafts.get(thing)
    if (draft && !draft.isStillGood) draft = undefined
    // untracked:  a drawing asking for it hears when it ends, not of each field it copies
    if (!draft) {
      draft = untrackReads(() => new PlaceDraft(thing, home, () => this.draftEnded(thing)))
      this.drafts.set(thing, draft)
    }
    this.anyDraftEnded.track()
    return draft
  }

  /** `thing`'s draft is saved or cancelled:  what reads it next gets a new one, and a drawing of it draws again. */
  private draftEnded(thing: SpellObject): void {
    this.drafts.delete(thing)
    this.anyDraftEnded.changed()
  }

  /** Read by whoever asks for a draft:  a draft kept in a property, `its draft`, is a new one once this one ends. */
  private readonly anyDraftEnded = new Tracker()

  /** Each thing's draft, while it has one. */
  private readonly drafts = new WeakMap<SpellObject, PlaceDraft>()

  /** A draft's save:  `write` is one group, so its changes go out together. */
  saveDraftFields(home: ThingHome, write: () => void): void {
    const group = this.placesOrDie("saveDraft").pendingFor(home.placeName).startGroup()
    this.savingInGroup = group.number
    try {
      write()
    } finally {
      this.savingInGroup = undefined
      group.end()
    }
  }

  /**
   * A thing saved inside `home`'s thing is about to change:  the list it's in is written, with that change in it.
   * - `was`:  nothing:  it's a new list, even when it's the same things.
   */
  noteHeldChange(
    home: ThingHome,
    field: string,
    items: readonly unknown[],
    thing: SpellObject,
    property: string,
    value: unknown
  ): void {
    const pending = this.placesOrDie("noteWrite").pendingFor(home.placeName)
    const group = this.groupNumberFor(pending)
    const { collection, type, id } = home
    const json = items.map((item) => {
      const row = this.writer.jsonFor(item) as PlaceRow
      return item === thing ? { ...row, [sourceKeyOf(thing.constructor, property)]: this.writer.jsonFor(value) } : row
    })
    const write = { collection, type, id, field, ...(group !== undefined && { group }) }
    this.writing(() => pending.setField({ ...write, value: json, was: undefined }))
    this.noteWrote(home, field)
  }

  /** Where `thing` is kept:  `undefined` for one in no place. */
  placeOf(thing: SpellObject): { placeName: string; collection: string; id: string } | undefined {
    const home = HOMES.get(thing)
    return home && { placeName: home.placeName, collection: home.collection, id: home.id }
  }

  /** The draft `copy` is the copy of:  `undefined` for anything else. */
  draftWithCopy(copy: SpellObject): PlaceDraft | undefined {
    return DRAFT_COPIES.get(copy)
  }

  /**
   * The thing for `row`, made or changed in place, and kept where the read says:  for a row told after a read.
   * - throws `TypeError` if nothing is known by the name `type`
   */
  thingForRow({ placeName, collection, type, row, idField }: PlaceRowOf): SpellObject {
    const thing = untrackReads(() => whileReading(() => this.thingFrom(type, row, idField)))
    const id = idOfRow(row, idField)
    if (id !== undefined) this.remember(thing, { things: this, placeName, collection, type, id })
    return thing
  }

  /**
   * Run `run`, what it changes in each place one group, held until it ends:  `in one go:`.
   * - It throws, and they're dropped, and put back.
   * - throws what `run` threw
   */
  async inOneGroup(run: () => unknown): Promise<void> {
    const outer = this.groupsTogether
    const groups = (this.groupsTogether = new Map<PendingChanges, PendingGroup & { number: number }>())
    try {
      await run()
    } catch (error) {
      for (const group of groups.values()) group.cancel()
      throw error
    } finally {
      this.groupsTogether = outer
    }
    for (const group of groups.values()) group.end()
  }

  /** The groups an `in one go:` holds its changes in, for each place, while one runs. */
  private groupsTogether: Map<PendingChanges, PendingGroup & { number: number }> | undefined

  /** A value as a row holds it:  what's kept of a draft. */
  rowValue(value: unknown): unknown {
    return this.writer.jsonFor(value)
  }

  /**
   * What a named operation sends of `value`:  a thing as its whole row, with its id, as a server can't look up our references.
   * - Anything else as a row holds it.
   */
  rowSent(value: unknown): unknown {
    if (!(value instanceof Thing)) return this.rowValue(value)
    return { id: value.id, ...this.writer.rowFor(value) }
  }

  /** `json`, as `Loader` reads it:  what's kept of a draft, brought back. */
  fieldValue(thing: SpellObject, key: string, json: unknown): unknown {
    return valueAsDeclared(thing.constructor as never, key, this.read(json))
  }

  ////////////////
  // ## The side bar:  where a value came from, and changing it
  ////////////////

  /**
   * What's known of `property` of `thing`, for `Places.originOf()`:  `undefined` if it's nothing of this one's.
   * - A getter with no setter and no stored value is worked out:  it's read, to see what it read.
   *   - Reading it changes nothing (`whileReading()`), and it may make what it needs, as any read does.
   *   - It sees what this one reading read:  so nothing, for a list with nothing in it.
   * - A list held by a thing in a place answers as that thing's field.
   * - NEVER throws:  a worked-out value that throws is logged.
   */
  describeValue(thing: object, property: string): SavedValue | WorkedOutValue | undefined {
    if (!(thing instanceof Thing || thing instanceof List)) return undefined
    const location = schemaOf(thing.constructor).locationOf(property)
    const declaredAt = location?.declaredAt
    const declared = declaredAt && { declaredAt }
    if (isWorkedOut(thing, property)) {
      try {
        const read = () => whileReading(() => (thing as unknown as Record<string, unknown>)[property])
        const workedOutFrom = sourcesReadBy(read)
        // what one run read, and what the compiler found:  a branch not taken, a list with nothing in it, a memo
        const readsFrom = new Set([...this.placesHolding(workedOutFrom), ...(location?.readsFrom ?? [])])
        return { workedOutFrom, readsFrom: [...readsFrom], ...declared }
      } catch (error) {
        console.error(`PlaceThings.describeValue():  reading \`${property}\` threw, so it has no origin`, error)
        return undefined
      }
    }
    const held = LIST_FIELDS.get(thing)
    const home = HOMES.get(held?.owner ?? thing)
    if (home?.things !== this) return undefined
    const { placeName, collection, type, id } = home
    const field = held && property === "items" ? held.field : property === "items" ? ITEMS_KEY : property
    return { placeName, collection, type, id, field, isIdentity: field === "id", ...declared }
  }

  /**
   * The name of the place of each thing whose trackers are among `sources`:
   * its own props', or those of the nested JSON its props hold (`nestedFieldOf()`).
   */
  private placesHolding(sources: ReadonlySet<unknown>): string[] {
    const names = new Set<string>()
    const nestedOwners = new Set<object>()
    for (const source of sources) {
      const field = nestedFieldOf(source)
      if (field) nestedOwners.add(field.target)
    }
    for (const thing of this.loaded.values()) {
      const placeName = HOMES.get(thing)?.placeName
      if (placeName === undefined) continue
      if (nestedOwners.has(thing) || trackersOf(thing).some((tracker) => sources.has(tracker))) names.add(placeName)
    }
    return [...names]
  }

  /**
   * One person's change to one property:  what a side bar's field does.
   * - `set()`:  a plain set, the program's own path, shown at once and held.  Call it for every keystroke.
   * - `commit()`, on Enter or leaving the field:  one undo step, and the change goes out (J4).
   * - `cancel()`:  put back, and nothing went.
   * - `history`:  where the step goes;  the running program's by default.
   *   A plain set outside an action joins no step by itself, so this records one wherever you say.
   * - Undoing it is the same write back:  unsent, the change is dropped;  sent, a reversing one goes out.
   * - throws `TypeError` for a value that's worked out:  it has nothing to set
   */
  startEdit(thing: SpellObject, property: string, { title, history }: PlaceEditOptions): PlaceEdit {
    if (isWorkedOut(thing, property)) {
      throw new TypeError(`PlaceThings.startEdit():  \`${property}\` is worked out;  change what it reads instead`)
    }
    return new PlaceEdit({ things: this, thing, property, title, history: history ?? core.RUNTIME?.history })
  }

  /** The group a change made inside an edit is held in. */
  editing(group: number, write: () => void): void {
    const outer = this.savingInGroup
    this.savingInGroup = group
    try {
      write()
    } finally {
      this.savingInGroup = outer
    }
  }

  /** The changes `thing` writes to, if it's kept in a place. */
  pendingOf(thing: SpellObject): PendingChanges | undefined {
    const home = HOMES.get(thing)
    return home && this.places?.pendingFor(home.placeName)
  }

  /** The place behind what `thing` is kept in, now. */
  placeBehind(thing: SpellObject): object | undefined {
    const home = HOMES.get(thing)
    return home && this.places?.placeFor(home.placeName)
  }

  /**
   * Another place went behind `placeName`, or left:  nothing done there may reach what's behind it now.
   * - The running program's undo steps go, as when saved state is loaded:  undoing one would write to the other place.
   *   (`PlaceEdit` guards steps in anyone else's history itself.)
   * - A field written while it was in, and that the next place's row won't name, goes back to nothing.
   */
  private swapped(placeName: string): void {
    core.RUNTIME?.history.clear()
    whileReading(() => {
      for (const [ref, fields] of this.writtenInstead) {
        const thing = this.loaded.get(ref)
        if (HOMES.get(thing as object)?.placeName !== placeName) continue
        for (const field of fields) writeInto(thing!, field, valueOf(thing!, field) instanceof List ? [] : undefined)
        this.writtenInstead.delete(ref)
      }
    })
  }

  /** The fields written while another place was in for the real one, by thing. */
  private readonly writtenInstead = new Map<string, Set<string>>()

  /** The list of places, the program's.  - throws `TypeError` with none */
  placesOrDie(method: string): Places {
    if (!this.places) throw new TypeError(`PlaceThings.${method}():  it was made with no \`places\`, so it only reads`)
    return this.places
  }

  /** Note where `thing` is kept, and its lists. */
  private remember(thing: SpellObject, home: ThingHome): void {
    HOMES.set(thing, home)
    if (thing instanceof List) noteHeldItems(thing.items, thing, ITEMS_KEY)
    // a list property is made the first time it's read, which may be after this:  it's made now, so a change to it is heard
    // - while reading, as this is no one asking for it:  a field that links to a thing would go and follow its address
    whileReading(() => {
      for (const key of keysOf(thing)) {
        const value = (thing as unknown as Record<string, unknown>)[key]
        if (value instanceof List) rememberListField(value, thing, key)
      }
      for (let schema = schemaOf(thing.constructor) as Schema | undefined; schema; schema = schema.parent) {
        for (const [key, info] of schema.declared) {
          if (!info.itemType) continue
          const value = (thing as unknown as Record<string, unknown>)[key]
          if (value instanceof List) rememberListField(value, thing, key)
        }
      }
    })
  }

  /**
   * `home`'s thing's `field` is being set from `was` to `value`:  a pending change -- see the file's docs.
   * - `PLACE_WRITES` calls it, for every write to a thing it made.
   */
  noteWrite(home: ThingHome, field: string, was: unknown, value: unknown): void {
    const { placeName, collection, type, id } = home
    const places = this.placesOrDie("noteWrite")
    this.noteKnownHeld(value)
    const known = this.loaded.get(`${type}#${id}`)
    if (known) this.drafts.get(known)?.realThingChanged()
    const pending = places.pendingFor(placeName)
    if (places.placeFor(placeName) !== places.declaredPlaceFor(placeName))
      this.noteWrittenInstead(`${type}#${id}`, field)
    const group = this.groupNumberFor(pending)
    // a number its place sent as text goes back as text, and nothing as its word for nothing:  `valueAsWritten()`
    const Class = this.classNamed(type) as never
    const asJson = this.fieldAsWritten(Class, field, value)
    const wasJson = this.fieldAsWritten(Class, field, was)
    const thing = { collection, type, id, field, ...(group !== undefined && { group }) }
    // the text so far of an answer still arriving:  its change waits for the whole answer (epic `solid-2-final` Q39)
    const arriving = arrivingAnswerHolding(value)
    this.writing(() => {
      if (Array.isArray(asJson) && Array.isArray(wasJson)) pending.changeList({ ...thing, items: asJson, was: wasJson })
      else pending.setField({ ...thing, value: asJson, was: wasJson, ...(arriving && { arriving }) })
    })
    this.noteWrote(home, field)
  }

  /** Each thing in `value`, a list's items, that's saved inside its owner is known by its id from now on. */
  private noteKnownHeld(value: unknown): void {
    if (!Array.isArray(value)) return
    for (const item of value) {
      if (isSavedWithOwner(item as object)) this.loaded.set(`${item.constructor.name}#${item.id}`, item as SpellObject)
    }
  }

  /** `field` of the thing `ref` was written while another place is in for its own. */
  private noteWrittenInstead(ref: string, field: string): void {
    let fields = this.writtenInstead.get(ref)
    if (!fields) this.writtenInstead.set(ref, (fields = new Set()))
    fields.add(field)
  }

  /** Run `write`:  what it tells `Places.onRows()` is this thing's own, so it comes back to nobody here. */
  private writing(write: () => void): void {
    const outer = this.isWriting
    this.isWriting = true
    try {
      write()
    } finally {
      this.isWriting = outer
    }
  }

  /**
   * The group a change made now joins:  the running action's, opened the first time it writes.  None:  no action runs.
   * - One a person started (`core.runAction()`) ends when it's finished, and is dropped if it's cancelled.
   * - javascript can't say whose write is whose, so what's written while an action waits joins it, as with undo.
   * - One declared (`declareAction()`) and only called ends with its undo step, on `UndoStack`'s transaction.
   */
  private groupNumberFor(pending: PendingChanges): number | undefined {
    if (this.savingInGroup !== undefined) return this.savingInGroup
    if (this.groupsTogether) {
      let group = this.groupsTogether.get(pending)
      if (!group) this.groupsTogether.set(pending, (group = pending.startGroup()))
      return group.number
    }
    const runtime = core.RUNTIME
    const running = runtime?.actions.current
    if (!running && !runtime?.history.isActing) return undefined
    const action = running?.signal ?? runtime!.history
    const open = this.openGroups.get(pending)
    if (open?.action === action) return open.group.number
    open?.group.end()
    const group = pending.startGroup()
    this.openGroups.set(pending, { action, group })
    const forget = () => {
      if (this.openGroups.get(pending)?.group === group) this.openGroups.delete(pending)
    }
    const end = () => {
      forget()
      group.end()
    }
    if (running) {
      running.signal.addEventListener("abort", () => (forget(), group.cancel()), { once: true })
      void running.finished.then(end)
    } else runtime!.history.afterAction(end)
    return group.number
  }

  /**
   * Rows changed under what's showing:  each thing we made from one is changed in place.
   * - Someone else's:  a thing we hadn't seen is made now, so whoever's listening hears of it, whichever reads it;  each is told.
   */
  private rowsChanged({
    placeName,
    collection,
    type,
    idField,
    rows,
    renamed = [],
    removed = [],
    isElsewhere = false
  }: PlaceRowsChange): void {
    if (this.isWriting || type === undefined) return
    whileReading(() => {
      for (const { from, to } of renamed) this.renameThing(type, from, to)
      for (const row of rows) {
        const id = idOfRow(row, idField)
        const known = id === undefined ? undefined : this.loaded.get(`${type}#${id}`)
        if (known) {
          const fields = this.changeInPlace(known, row)
          if (isElsewhere && fields.length) this.noteChanged(known, { fields, isElsewhere })
        } else if (isElsewhere && id !== undefined && this.classNamed(type)) {
          const thing = this.thingForRow({ placeName, collection, type, row, idField })
          this.noteChanged(thing, { kind: "added", isElsewhere })
        }
      }
    })
    if (!isElsewhere) return
    for (const id of removed) {
      const thing = this.loaded.get(`${type}#${id}`)
      if (thing) this.noteChanged(thing, { kind: "removed", isElsewhere })
    }
  }

  ////////////////
  // ## Telling the program what changed
  ////////////////

  /**
   * SIDE EFFECT:  the program hears of `thing`'s change soon after:  together with any more in this moment, so one person's
   * step is one event.  See the file's docs.
   */
  noteChanged(
    thing: SpellObject,
    {
      kind = "changed",
      fields = [],
      isElsewhere = false
    }: {
      kind?: SavedChangeKind
      fields?: readonly string[]
      isElsewhere?: boolean
    }
  ): void {
    const noted = this.changesToTell.get(thing)
    if (noted) {
      fields.forEach((field) => noted.fields.add(field))
      noted.isElsewhere ||= isElsewhere
      if (kind !== "changed") noted.kind = kind
      return
    }
    if (!this.changesToTell.size) queueMicrotask(() => this.tellChanges())
    this.changesToTell.set(thing, { kind, fields: new Set(fields), isElsewhere })
  }

  /** This page wrote `field` of the thing kept at `home`. */
  private noteWrote({ type, id }: ThingHome, field: string): void {
    const thing = this.loaded.get(`${type}#${id}`)
    if (thing) this.noteChanged(thing, { fields: [field] })
  }

  /** What's changed and not yet told. */
  private readonly changesToTell = new Map<
    SpellObject,
    { kind: SavedChangeKind; fields: Set<string>; isElsewhere: boolean }
  >()

  /** Tell the program:  see the file's docs.  NEVER throws:  a handler that fails is said by `core.send()`. */
  private tellChanges(): void {
    const changes = [...this.changesToTell]
    this.changesToTell.clear()
    const { send } = core as Partial<Pick<typeof core, "send">>
    if (!send) return
    for (const [thing, { kind, fields, isElsewhere }] of changes) {
      const params = { thing, kind, fields: [...fields] }
      for (const Class of savedClassesOf(thing)) {
        const named = { ...params, [lowerFirst(Class.name)]: thing }
        void send(thing, savedChangeEvent(Class.name), named).catch(ignoredCancel)
      }
      if (!isElsewhere) continue
      void send(thing, SOMEONE_ELSE_EVENT, params)
        .then(({ handled }) => {
          if (!handled && this.drafts.get(thing)?.isStillGood) this.changedUnderDraft(thing)
        })
        .catch(ignoredCancel)
    }
  }

  /** Someone else changed what a draft is a copy of, and the program says nothing of it:  the plain notice -- Show me. */
  private changedUnderDraft(thing: SpellObject): void {
    const home = HOMES.get(thing)
    const message = core.message("write-changed-under-draft", {
      thing: `${home?.type ?? thing.constructor.name} ${home?.id ?? thing.id}`
    })
    const actions = [{ text: core.message("write-show-me"), click: () => this.showMe(thing) }]
    void core.notify(message, { class: "warning", actions })
  }

  /** The thing of `type` with this id, if a read has already made it. */
  thingKnownAs(type: string, id: string): SpellObject | undefined {
    return this.loaded.get(`${type}#${id}`)
  }

  /** A place named the thing we knew as `from`:  it goes by `to` now. */
  private renameThing(type: string, from: string, to: string): void {
    const thing = this.loaded.get(`${type}#${from}`)
    if (!thing) return
    this.loaded.delete(`${type}#${from}`)
    this.loaded.set(`${type}#${to}`, thing)
    thing.id = to
    const home = HOMES.get(thing)
    if (home) home.id = to
  }

  /** A place refused a write:  the notice, anywhere in the app -- Retry, or Show me. */
  private writeFailed({ changes, error, retry }: PlaceWriteFailure): void {
    const [{ type, id } = {}] = changes
    const thing = this.loaded.get(`${type}#${id}`)
    const actions = [
      { text: core.message("write-retry"), click: retry },
      ...(thing ? [{ text: core.message("write-show-me"), click: () => this.showMe(thing) }] : [])
    ]
    // the notice says why, when it's known:
    // their role can't write (a viewer, or no member;  epic `atmosphere` P4), naming the role it takes (P23);
    // it's someone else's (P23);  or Spell took it down (P6)
    const { whyNot = "", needs = "" } = error.cause ?? {}
    const key = (whyNot === "role" && NEEDS_MESSAGES[needs]) || REFUSAL_MESSAGES[whyNot] || "write-refused"
    const message = core.message(key, { thing: `${type ?? ""} ${id ?? ""}`.trim() })
    void core.notify(message, { class: "error", actions })
  }

  /** A merge kept this person's value over someone else's:  the notice, holding what was lost -- Use theirs, or Show me. */
  private merged({ type, id, field, theirs, useTheirs }: PlaceConflict): void {
    const thing = this.loaded.get(`${type}#${id}`)
    const actions = [
      { text: core.message("write-use-theirs"), click: useTheirs },
      ...(thing ? [{ text: core.message("write-show-me"), click: () => this.showMe(thing) }] : [])
    ]
    const lost = typeof theirs === "string" ? theirs : JSON.stringify(theirs)
    const message = core.message("write-merged", { thing: `${type ?? ""} ${id}`.trim(), field, theirs: lost })
    void core.notify(message, { class: "warning", actions })
  }

  /** Someone else's change replaced my long text:  the notice, holding it -- Use mine, or Show me. */
  private lostText({ type, id, field, mine, theirs: _theirs, useMine }: PlaceLostText): void {
    const thing = this.loaded.get(`${type}#${id}`)
    const actions = [
      { text: core.message("write-use-mine"), click: useMine },
      ...(thing ? [{ text: core.message("write-show-me"), click: () => this.showMe(thing) }] : [])
    ]
    const message = core.message("write-lost", {
      thing: `${type ?? ""} ${id}`.trim(),
      field,
      mine: `${mine as string}`
    })
    void core.notify(message, { class: "warning", actions })
  }

  /** Someone else deleted what I was editing:  the notice -- Restore. */
  private thingDeleted({ type, id, restore }: PlaceThingDeleted): void {
    const actions = [{ text: core.message("write-restore"), click: restore }]
    const message = core.message("write-deleted", { thing: `${type ?? ""} ${id}`.trim() })
    void core.notify(message, { class: "warning", actions })
  }

  /**
   * The thing for `row` of `type`:  made, or changed in place.
   * - A row with no id shares no identity:  a new thing each time, belonging to its list alone.
   * - throws `TypeError` if nothing is known by the name `type`
   */
  thingFrom(
    type: string,
    row: PlaceRow,
    idField: string | undefined,
    { tellsChanges = false }: { tellsChanges?: boolean } = {}
  ): SpellObject {
    if (!this.classNamed(type)) {
      throw new TypeError(`PlaceThings.thingFrom():  no class is named "${type}";  check the read's \`type\``)
    }
    const id = idOfRow(row, idField)
    // Never `refText()`:  a place's own ids may hold what a saved reference can't, e.g. an email address's `@`
    const ref = `${type}#${id ?? `row ${++this.rowsWithNoId}`}`
    const known = this.loaded.get(ref)
    if (known) {
      const fields = this.changeInPlace(known, row)
      if (tellsChanges && fields.length) this.noteChanged(known, { fields, isElsewhere: true })
      return known
    }
    const { [POSITIONS_KEY]: _positions, ...fields } = row
    const entry = { ...this.withThingsInside(type, fields), [TYPE_KEY]: type, ...(id !== undefined && { id }) }
    const made = this.make(entry, ref) as SpellObject
    if (id === undefined) this.loaded.delete(ref)
    return made
  }

  /** How many rows with no id it's seen:  a name for each, while it's made. */
  private rowsWithNoId = 0

  /**
   * `fields`, of a thing of `type`, each plain object in a field declared as a type no place holds marked to be made as that thing.
   * - What `its "thumbnail" is a thumbnail` reads, for `"thumbnail": { "source": "..." }`:  so `the source of its thumbnail` is a thing's field,
   *   and the words need no path.
   * - Each field goes by the name the type declares, by its words, `display_title` or `Display Title` as `displayTitle`:
   *   a sheet's columns, and what's inside a row, which nothing else maps.
   * - A type a place holds is a link, `core.linked()`'s.  A type nobody can find stays a plain object, read the same way.
   */
  private withThingsInside(type: string, fields: Record<string, unknown>, isInside = false): Record<string, unknown> {
    const Class = this.classNamed(type)
    if (!Class) return fields
    const schema = schemaOf(Class)
    const entries = Object.entries(fields).map(([field, sent]) => {
      const name = nameDeclaredIn(schema, field, { isInside })
      if (isInside) noteSourceKey(Class, name, field)
      const info = schema.info(name)
      const held = info?.itemType ?? info?.type
      const listed = this.listedAs(info, sent)
      const value = this.isHeldInside(held) ? listed : addressesOf(listed)
      return [name, typeof held === "string" ? this.markedInside(held, value) : value]
    })
    return Object.fromEntries(entries)
  }

  /**
   * `sent`, read as the list `info` declares, when it is one:
   * - lists side by side, as the things they make (`rowsOfListsSideBySide()`)
   * - a map by name, as its things, each with its key in its `code` or `key` (`rowsOfMapByKey()`)
   * - anything else as it is
   */
  private listedAs(info: { itemType?: unknown } | undefined, sent: unknown): unknown {
    if (info?.itemType === undefined) return sent
    const listed = rowsOfListsSideBySide(sent)
    if (listed !== sent) return listed
    const Class = typeof info.itemType === "string" ? this.classNamed(info.itemType) : undefined
    return Class ? rowsOfMapByKey(sent, schemaOf(Class)) : sent
  }

  /** Is `type` a type held inside a row, one no place holds:  its plain objects are made as things of it. */
  private isHeldInside(type: unknown): boolean {
    const Class = typeof type === "string" ? (this.classNamed(type) as { savedIn?: unknown } | undefined) : undefined
    return !!Class && !Class.savedIn
  }

  /** `value`, each plain object in it to be made as a thing of `type`, if `type` is one no place holds. */
  private markedInside(type: string, value: unknown): unknown {
    const Class = this.classNamed(type) as (Function & { savedIn?: unknown }) | undefined
    if (!Class || Class.savedIn) return value
    if (Array.isArray(value)) return value.map((item) => this.markedInside(type, item))
    if (!isPlainObject(value) || TYPE_KEY in value || REF_KEY in value) return value
    return { ...this.withThingsInside(type, value, true), [TYPE_KEY]: type, [INSIDE_KEY]: true }
  }

  /**
   * A thing made from a row:  a number or date the row didn't hold reads as nothing, not 0 (`unsetReadsNothing()`),
   * as a height a server didn't send isn't a height of 0.
   * - One made inside a row is known as one, so it's written back as plain fields.
   */
  protected make(json: Record<string, unknown>, ref?: string): unknown {
    const made = super.make(json, ref)
    unsetReadsNothing(made as object)
    if (json[INSIDE_KEY]) THINGS_INSIDE_ROWS.add(made as SpellObject)
    return made
  }

  /**
   * Set `made`'s `key` to a row's `json`:  read back as an entry's are, when its type names `key`.
   * - A field its type doesn't name is plain data, as the row holds it:  a `"$ref"` in it is never followed,
   *   e.g. a JSON Schema's `{ "$ref": "#/definitions/Settings" }` (`isDeclared()`).
   */
  protected setRead(made: SpellObject, key: string, json: unknown): void {
    if (isDeclared(made, key) || keepsKeyAsItCame(made, key)) super.setRead(made, key, json)
    else setProp(made, key, structuredClone(json))
  }

  /**
   * `json`, with each thing saved inside its owner that's already known here changed in place, and said by reference:
   * so a row read again leaves the things it holds the same things.
   */
  private withKnownHeld(json: unknown): unknown {
    if (!Array.isArray(json)) return json
    return json.map((item) => {
      const { [TYPE_KEY]: type, id } = (item ?? {}) as { [TYPE_KEY]?: string; id?: string }
      const ref = `${type}#${id}`
      const known = type && this.loaded.get(ref)
      if (!known) return item as unknown
      this.changeInPlace(known, item as PlaceRow)
      return { [REF_KEY]: ref }
    })
  }

  /**
   * Set each field `row` has on `thing`, read back as an entry's are;  what's the same changes nothing.
   * - Returns the fields that really changed.
   */
  private changeInPlace(thing: SpellObject, row: PlaceRow): string[] {
    const fields = thing as unknown as Record<string, unknown>
    const changed: string[] = []
    const schema = schemaOf(thing.constructor as never)
    for (const [field, json] of Object.entries(row)) {
      if (field === "id" || field.startsWith("$")) continue
      const key = nameDeclaredIn(schema, field)
      const current = fields[key]
      if (!this.holdsTheSame(current, json)) changed.push(key)
      // what's inside and says the same stays the same thing:  what shows it has nothing to do
      if (current && THINGS_INSIDE_ROWS.has(current as SpellObject) && this.holdsTheSame(current, json)) continue
      const declared = schema.info(key)
      const held = declared?.itemType ?? declared?.type
      const listed = this.listedAs(declared, json)
      const sent = this.isHeldInside(held) ? listed : addressesOf(listed)
      const inside = typeof held === "string" ? this.markedInside(held, sent) : sent
      // a field its type doesn't name is plain data, as the row holds it:  see `setRead()`
      const read = isDeclared(thing, key) ? this.read(this.withKnownHeld(inside)) : structuredClone(json)
      const value = valueAsDeclared(thing.constructor as never, key, read)
      if (current instanceof List && Array.isArray(value)) {
        if (!isSameItems(current.items, value)) current.items = value
      } else if (!isSameDate(current, value)) {
        setField(thing, key, value, true)
      }
    }
    const items = row[ITEMS_KEY]
    if (thing instanceof List && Array.isArray(items)) {
      const value = this.read(items) as unknown[]
      if (!isSameItems(thing.items, value)) {
        changed.push(ITEMS_KEY)
        thing.items = value
      }
    }
    return changed
  }

  /** Does `current`, a field's value, say the same as `json`, what a row holds for it? */
  private holdsTheSame(current: unknown, json: unknown): boolean {
    if (current === json || (current == null && json == null)) return true
    if (current && THINGS_INSIDE_ROWS.has(current as SpellObject) && isPlainObject(json)) {
      const schema = schemaOf(current.constructor as never)
      return Object.entries(json).every(([field, value]) =>
        this.holdsTheSame((current as Record<string, unknown>)[nameDeclaredIn(schema, field)], value)
      )
    }
    return JSON.stringify(this.writer.jsonFor(current)) === JSON.stringify(json)
  }
}

/****************
 * ### `PlaceEdit`
 * One person's change to one property, from a side bar:  see `PlaceThings.startEdit()`.
 * - Its changes are a group, so nothing leaves and nothing's kept on the device until `commit()`.
 * - The undo step is recorded at `commit()`:  until then there's nothing to undo but `cancel()`.
 * - A thing in no place works the same, with nothing to send.
 * - An open edit keeps the place it started on:  another place going behind the name ends what it can take.
 *   - Its held changes stay that place's, and nothing set after reaches the one there now.
 * - A step undone after another place went behind the name does nothing:
 *   so a change made to a sample can't be undone into the real place.
 ****************/
export class PlaceEdit {
  /** What the property held before:  what `cancel()` and undo put back. */
  private readonly was: unknown
  /** The place behind the thing as this began:  what its changes are for. */
  private readonly startedOn: object | undefined
  /** What the property held after the last `set()`. */
  private lastSet: unknown
  /** Holds what's written until it's committed:  none, for a thing in no place. */
  private readonly group: (PendingGroup & { number: number }) | undefined
  /** Has it been set yet? */
  private isChanged = false
  /** Committed or cancelled:  it does nothing more. */
  private isOver = false

  constructor(private readonly props: PlaceEditProps) {
    const { things, thing, property } = props
    this.was = heldValue(valueOf(thing, property))
    this.startedOn = things.placeBehind(thing)
    this.group = things.pendingOf(thing)?.startGroup()
  }

  /** Has another place gone behind the name since this began? */
  private get hasMoved(): boolean {
    return this.props.things.placeBehind(this.props.thing) !== this.startedOn
  }

  /** The property is now `value`:  shown at once, held until `commit()`.  Another place is behind it by now:  nothing happens. */
  set(value: unknown): void {
    if (this.isOver || this.hasMoved) return
    this.isChanged = true
    this.write(value)
    this.lastSet = heldValue(valueOf(this.props.thing, this.props.property))
  }

  /** It's done:  one undo step, and the change goes out.  Nothing was set:  no step, and nothing goes. */
  commit(): void {
    if (this.isOver) return
    this.isOver = true
    this.group?.end()
    if (!this.isChanged) return
    const { history, title, thing, property, things } = this.props
    const after = this.lastSet
    if (isSameHeld(after, this.was)) return
    const putIf = (value: unknown) => {
      if (things.placeBehind(thing) === this.startedOn) writeInto(thing, property, value, "write")
    }
    const record: UndoRecord = { undo: () => putIf(this.was), redo: () => putIf(after) }
    history?.record(record, { title })
  }

  /** Never mind:  it's put back, and nothing went.  No step. */
  cancel(): void {
    if (this.isOver) return
    this.isOver = true
    this.group?.cancel()
    if (this.isChanged && !this.hasMoved) whileReading(() => writeInto(this.props.thing, this.props.property, this.was))
  }

  /** Write `value`, in this edit's group. */
  private write(value: unknown): void {
    const { things, thing, property } = this.props
    const write = () => writeInto(thing, property, value, "write")
    if (this.group) things.editing(this.group.number, write)
    else write()
  }
}

/** What `PlaceThings.startEdit()` is told. */
export type PlaceEditOptions = {
  /** What the step is called in the Edit menu, in the person's language:  `Change Title`. */
  title: string
  /** Where the step goes, e.g. the editor's own history.  Left out:  the running program's. */
  history?: UndoStack
}

/** What `PlaceThings.thingForRow()` is told. */
type PlaceRowOf = {
  /** The place's name. */
  placeName: string
  /** Its collection. */
  collection: string
  /** Its class's name. */
  type: string
  /** The row. */
  row: PlaceRow
  /** The field holding its id. */
  idField: string
}

/** Constructor props of a `PlaceEdit`. */
type PlaceEditProps = Omit<PlaceEditOptions, "history"> & {
  /** Who made it. */
  things: PlaceThings
  /** The thing. */
  thing: SpellObject
  /** The property. */
  property: string
  /** Where the step goes:  none, with no history and no program running. */
  history: UndoStack | undefined
}

/** The event `- when someone else changes it:` is the handler of. */
const SOMEONE_ELSE_EVENT = "someone-else-change"

/**
 * The event `when a recipe changes:` listens for, by a type's class name:  `a-recipe-change`.
 * - The compiler's `Changes` rule writes the same:  NOT `recipe-change`, a property called `recipe`'s.
 */
function savedChangeEvent(className: string): string {
  return `a-${className.replace(/(\p{Ll}|\d)(\p{Lu})/gu, "$1-$2").toLowerCase()}-change`
}

/** What a class's thing goes by in its `when a recipe changes:` handler:  `recipe`, `recipeNote`. */
function lowerFirst(name: string): string {
  return name.charAt(0).toLowerCase() + name.slice(1)
}

/** `thing`'s class, and each above it still saved in a place:  `when a recipe changes:` hears a soup too. */
function savedClassesOf(thing: SpellObject): Function[] {
  const classes: Function[] = [thing.constructor]
  for (
    let Class = Object.getPrototypeOf(thing.constructor) as Function & { savedIn?: unknown };
    Class?.savedIn;
    Class = Object.getPrototypeOf(Class) as Function & { savedIn?: unknown }
  ) {
    classes.push(Class)
  }
  return classes
}

/** A handler stopped by canceling its action:  nothing more to say. */
function ignoredCancel(error: unknown): void {
  if (!(error instanceof CanceledError)) console.error("PlaceThings:  couldn't tell the program what changed", error)
}

/** What `value` holds now, that a later change won't change:  a list's items, not the list. */
function heldValue(value: unknown): unknown {
  return value instanceof List ? [...value.items] : value
}

/** Are these two the same, or the same list of the same things? */
function isSameHeld(one: unknown, other: unknown): boolean {
  if (Array.isArray(one) && Array.isArray(other)) return isSameItems(one, other)
  return one === other || isSameDate(one, other)
}

/** Is `property` worked out:  read with a getter, with no setter, and declared as nothing to store? */
function isWorkedOut(thing: object, property: string): boolean {
  const info = schemaOf(thing.constructor).info(property)
  if (info) return false
  for (
    let proto = Object.getPrototypeOf(thing) as object | null;
    proto;
    proto = Object.getPrototypeOf(proto) as object
  ) {
    const descriptor = Object.getOwnPropertyDescriptor(proto, property)
    if (descriptor) return !!descriptor.get && !descriptor.set
  }
  return false
}

/****************
 * ### `PlaceDraft`
 * A thing's changes, held apart until they're saved, for an Edit screen with a Cancel button (epic `data`, Q9).
 * - `thing` is a copy:  draw a form on it.  What's written to it goes nowhere, and the real thing doesn't change.
 * - `save()`:  each field changed is written to the real thing, one group, so they go out together.
 *   - It's ONE undo step (I100):  a form's Save button runs no undoable action, so the step is opened here.
 * - `cancel()`:  the copy is forgotten, and there's nothing to take back.
 * - What it holds is kept on this device, so a draft form comes back on the next visit.
 * - NOT `PendingChanges`:  what's pending shows at once on the real thing, which is what a draft must not do.
 * - Nothing changed in it yet, and the real thing changes:  it's out of date, so it ends (`realThingChanged()`).
 *   - With changes in it, it stays:  what someone typed is theirs, and only the fields they changed are saved.
 ****************/
export class PlaceDraft {
  /** The copy to change. */
  readonly thing: SpellObject
  /** Each field changed so far, as a row holds it. */
  private readonly changed: PlaceRow = {}
  /** The place behind its name when it began:  it's for that place, and no other. */
  private readonly placeAtStart: object | undefined
  /** What's kept on this device. */
  private readonly copy: BrowserCopy
  /** Saved, cancelled or out of date:  it's no longer the thing's draft. */
  private isOver = false

  constructor(
    private readonly original: SpellObject,
    private readonly home: ThingHome,
    private readonly onEnd: () => void
  ) {
    const { placeName, type, id, things } = home
    const places = things.placesOrDie("draftOf")
    const key = places.keyOnDevice(DRAFT_STORE, `${placeName}/${type}#${id}`)
    const { storage } = places
    this.placeAtStart = places.placeFor(placeName)
    const isOwnPlace = this.placeAtStart === places.declaredPlaceFor(placeName)
    this.copy = new BrowserCopy({ ...(isOwnPlace && key !== undefined && { key }), ...(storage && { storage }) })
    this.thing = core.newScratch(original.constructor as new () => unknown) as SpellObject
    DRAFT_COPIES.set(this.thing, this)
    whileReading(() => {
      this.copyFrom(original)
      for (const [field, json] of Object.entries(this.copy.kept<PlaceRow>() ?? {})) {
        this.changed[field] = json
        writeInto(this.thing, field, things.fieldValue(this.thing, field, json))
      }
    })
  }

  /** Has anything been changed? */
  get hasChanges(): boolean {
    return Object.keys(this.changed).length > 0
  }

  /** `field` of the copy is being set to `value`:  kept on this device.  `PLACE_WRITES` calls it. */
  noteField(field: string, value: unknown): void {
    this.changed[field] = this.home.things.rowValue(value)
    this.copy.keep(this.changed)
  }

  /** Is the place it began with still behind its name?  A draft of a sample's thing is no draft of the real place's. */
  get isStillGood(): boolean {
    return this.home.things.placesOrDie("draftOf").placeFor(this.home.placeName) === this.placeAtStart
  }

  /**
   * Write each field changed to the real thing:  one group, shown at once.  Nothing changed:  nothing is sent.
   * - One undo step, `Edit`;  nothing changed:  no step.  Inside an undoable action, it joins that action's step;
   *   inside one that can't be undone, it's still a step of its own (`separateStep()`, epic `language` I88).
   * - throws `TypeError`, and forgets it, if another place went behind its name since it began (`isStillGood`)
   */
  save(): void {
    const { things } = this.home
    if (!this.isStillGood) {
      this.finish()
      throw new TypeError(
        "PlaceDraft.save():  another place went behind this draft's name since it began;  nothing saved"
      )
    }
    const write = () =>
      things.saveDraftFields(this.home, () => {
        for (const field of Object.keys(this.changed))
          writeInto(this.original, field, valueOf(this.thing, field), "write")
      })
    const history = core.RUNTIME?.history
    // a step of its own, even inside an action that can't be undone:  that leaves out only what it changes itself
    if (history) history.separateStep(core.message("saved-changed"), write)
    else write()
    this.finish()
  }

  /** Forget the changes:  nothing had left. */
  cancel(): void {
    this.finish()
  }

  /**
   * The real thing is being changed:  a draft with nothing changed in it is out of date,
   * so what reads it next gets a new one.
   * - e.g. Undo after a Save:  the form on the page had already made a new draft, holding what was saved.
   * - `PlaceThings.noteWrite()` calls it, for every write:  what someone else changes is read in, and doesn't reach it.
   */
  realThingChanged(): void {
    if (!this.hasChanges) this.finish()
  }

  /** Done with this draft:  only once, so an old one can't take a newer one's place with it. */
  private finish(): void {
    if (this.isOver) return
    this.isOver = true
    this.copy.drop()
    this.onEnd()
  }

  /** Every field of `from` into the copy:  each plain list its own, so changing one leaves `from`'s alone. */
  private copyFrom(from: SpellObject): void {
    const fields = new Set([...keysOf(from), ...Object.keys(fieldsOf(from))])
    for (const field of fields) {
      const value = valueOf(from, field)
      if (value instanceof List && value.constructor === List) {
        const held = valueOf(this.thing, field)
        const list = held instanceof List ? held : (core.newScratch(List) as List)
        list.items = [...value.items]
        if (list !== held) setField(this.thing, field, list, true)
        rememberListField(list, this.thing, field)
      } else writeInto(this.thing, field, value)
    }
    if (from instanceof List && this.thing instanceof List) {
      this.thing.items = [...from.items]
      LIST_FIELDS.set(this.thing, { owner: this.thing, field: ITEMS_KEY })
    }
  }
}

/** `thing`'s `field`:  its items, for `ITEMS_KEY`. */
function valueOf(thing: SpellObject, field: string): unknown {
  if (field === ITEMS_KEY) return (thing as List).items
  return (thing as unknown as Record<string, unknown>)[field]
}

/**
 * Set `thing`'s `field` to `value`:  a list's items are set, not the list.
 * - `"write"`:  it's a real write, so it's heard:  through the thing's own `setProp()`, as `state.ts`'s `setField()` isn't.
 */
function writeInto(thing: SpellObject, field: string, value: unknown, kind?: "write"): void {
  const current = valueOf(thing, field)
  const items = value instanceof List ? value.items : value
  if (field === ITEMS_KEY || (current instanceof List && Array.isArray(items))) {
    const list = (field === ITEMS_KEY ? thing : current) as List
    if (list !== value) list.items = [...(items as unknown[])]
  } else if (kind === "write") {
    const fields = thing as unknown as Record<string, unknown>
    if (hasSetter(Object.getPrototypeOf(thing) as object, field)) fields[field] = value
    else (thing as unknown as { setProp(field: string, value: unknown): void }).setProp(field, value)
  } else setField(thing, field, value, true)
}

/** Does `thing`'s type name `key`:  a declared field, or one with its own setter? */
function isDeclared(thing: SpellObject, key: string): boolean {
  if (schemaOf(thing.constructor as never).info(key)) return true
  return hasSetter(Object.getPrototypeOf(thing) as object, key)
}

/** The entry for `ref`, from the row the cache holds for it:  what a reference in a row finds. */
function entryOfCachedRow(cache: PlaceCache, ref: string): Record<string, unknown> | undefined {
  const { type, id } = parseRef(ref)
  const row = cache.rowFor(type, id)
  return row && { ...row, [TYPE_KEY]: type, id }
}

/** Do these two lists hold the same things, in the same order? */
function isSameItems(one: readonly unknown[], other: readonly unknown[]): boolean {
  return one.length === other.length && one.every((item, index) => item === other[index])
}

/** Are these two the same moment?  A row read again makes a new `Date` every time. */
function isSameDate(one: unknown, other: unknown): boolean {
  return one instanceof Date && other instanceof Date && one.getTime() === other.getTime()
}
