/**
 * What compiled spell calls for a type that's saved in a place (epic `data` P11):  the words reach `places.ts` here.
 *
 * ```js
 * export const familyCookbook = core.place(new FamilyCookbook(), { name: "@owen/cookbook#family_cookbook", kind: "web server", at: "..." })
 * Recipe.savedIn = { place: "@owen/cookbook#family_cookbook", collection: "recipes" }
 * get matches() { return core.waitedValue(this, "matches", () => core.waitedSteps(this, function* () { return core.filter(yield core.savedThings(Recipe), ...) })) }
 * ```
 *
 * - Each run of a program has ONE `ProgramPlaces`, made when it first names a place:  no place named, nothing here runs.
 * - A place is known by its ID, its project and its name (epic `language` J310):  two libraries' `store`s both work.
 *   What people see names it alone (`placeNameOf()`).
 * - `spell/places` is loaded the first time a program names one, by a dynamic `import()`:
 *   that folder knows nothing of `core`, so the chunk is one for every runtime copy on a page, and a program with no
 *   place never loads it.  `places.ts`, which does know `core`, is in the runtime itself.
 * - What drives the things is the read's own `changes` tracker:  a memo reading `core.savedThings()` follows it, so a new
 *   answer, a write or a heal runs the memo again.  `PlaceThings.thingsFrom()` runs inside that, never by itself (J).
 * - It NEVER reads ahead:  a page reads only what it draws, as it draws it.  Lists asked for in the same moment still go
 *   in one request where the place can take several (`PlaceBatch`).
 *   - Only a collection whose place says so is read as the program starts:  `tags are read on startup`,
 *     `readOnStartup` on the place's line (`readOnStartup()`).  None is by default.
 * - What the compiler gathered (epic `data` P12), and what it couldn't see:
 *   - `select`, on a type's `savedIn`:  the fields anything reads, for a place that can leave the rest out.
 *   - A field it left out and something read anyway (`PropInfo.whenUnset`):  the place is asked once more, for all of them.
 *     Whoever read it follows the field, so it appears.  A list field, made empty as its thing is kept, is never unset:
 *     its getter asks.
 * - `leave()`:  each computation reading one holds it until it's disposed (`onCleanup()`):  a draw leaving lets it go,
 *   and the last one letting go aborts its request.  A read from an action holds it only until its answer.
 * - A field holding another thing's address (epic `data` I33, `core.linked()`):  `the name of its homeworld`.
 *   - One quiet read per address, shared by whoever follows it, and none when a read has already brought that thing.
 *   - Whoever's drawing it holds the read:  the last to leave aborts it, as with any other.
 * - Who's here (epic `data` P13):  `core.currentPerson()` and `core.peopleHere()`, from the program's first place that has people:
 *   plain data, one object per page, so `the name of the person is their name` means what it says.
 *   With no such place there's only you, and the compiler says so (`PLACE_KIND_ABILITIES`).
 * - The FIRST place where each person is someone (`Place.signIn`, epic `data` P16) is made as the program starts:
 *   who's signed in there is who's at this page;  any other is made, and signed back in, on its first use
 *   (epic `solid-2-final` P13);  once the program first reads or writes it, `showSignIn()` shows who,
 *   and offers to sign in and out (epic `language` T67).
 * - What the last visit left waiting to be written, for a place this one never uses, goes at idle:  that place is made
 *   then (`sendWaiting()`, epic `solid-2-final` P13).
 * - Loads Solid, as `waiting.ts` does:  NEVER imported by `core/model`.
 * - Part of `core`:  imported by `spell/parser/core`'s barrel for its side effect.
 */
import { createComponent, insert, type JSX } from "@solidjs/web"
import {
  Errored,
  For,
  Loading,
  createDeferred,
  createEffect,
  createMemo,
  createStore,
  getOwner,
  onCleanup,
  runWithOwner,
  untrack
} from "solid-js"

import { msUntil, pollWhileVisible } from "spell/util/polling"
import { rateLimitLeft, rateLimitResetAt, retryAfter } from "spell/util/retrying"
import { snakeCase } from "spell/util"
import { beforeNextPaint, whenIdle } from "spell/util/timing"

import { Tracker, getProp, isOnlyShowing, schemaOf, untrackReads } from "spell/util/reactive"
import { MOST_AT_ONCE, drawnInWindow, rowAt, type MorePages } from "spell/element/drawnWindow"
import type * as PlacesFolder from "spell/places"
import type { Places } from "spell/places/Places"
import type { PlaceResult } from "spell/places/PlaceResult"
import { personOnThisPage } from "spell/places/people"
import {
  ANY_FIELD,
  type ListAnswer,
  type ListQuery,
  type PersonHere,
  type Place as PlaceBehind,
  type PlaceRow,
  type SortField,
  placeNameOf
} from "spell/places/places.types"
import type { PlaceRowsChange } from "spell/places/PendingChanges"
import type { PlaceSaved } from "spell/places/Places"

// its live values guarded:  a write one makes to what it read never runs it again
import { h } from "spell/parser/core/liveValues"
import {
  SORT_WAYS,
  compareSortKeys,
  declaredFieldNamed,
  isPageSearch,
  noteSearchedOnPage,
  isPageSort,
  type PageSearch,
  type PageSort
} from "./collection-other"
import { core, declaredClasses, declaredClassNamed, isWhileReading, whileReading } from "./core"
import { defineCoreModule } from "./core.types"
import { SPELL_WINDOW, nameTableColumns } from "./ui"
import type { Drawing } from "./drawing"
import type { SkeletonSpec } from "spell/element/vocabulary.types"
import { listenForDroppedFiles } from "./pickedFiles"
import { knowCollection, limitOperations, placeBehind, type ListPace, type PlaceDetails } from "./placeKinds"
import {
  COLLECTION_CLASSES,
  collectionsOfPlace,
  preferenceHolding,
  onlyPreference,
  preferredPropertiesOf,
  type PlaceCollection,
  type PreferenceClass
} from "./placeCollections"
import { PlaceThings, addressOfLinked, heldBy, rememberLinkedList } from "./places"
import type { PlaceDeployment } from "./runtime"
import { readNumbersAs } from "./saving"
import { showSignIn, signInMenu } from "./signInBar"
import { failsAsMissing, holdNotice } from "./undoing"
import { failureWords, lookSaid } from "./looks"
import {
  elementWaitingLoader,
  failedHere,
  forgetWaitedValue,
  standInFor,
  waitingLoader,
  waitingTableRows,
  waitingMethods
} from "./waiting"
// Import directly to avoid circular import
import { List } from "./classes/List"
import { Place } from "./classes/Place"
import type { Thing } from "./classes/Thing"

/** A class that says where it's saved, as compiled spell writes it. */
type SavedClass = (new () => Thing) & {
  /** Which place, and under what name there. */
  savedIn?: SavedIn
  /** It's saved inside its owner's row:  `an ingredient belongs to one recipe`. */
  savedWith?: { Owner: SavedClass; field: string }
}

/** What `- it is saved in the family cookbook` compiles to. */
export type SavedIn = {
  /** The place's name, as its line writes it. */
  place: string
  /** The collection its things are in. */
  collection: string
  /** The fields anything reads, as the compiler found them:  a place that can leave the rest out does.  Left out:  every field. */
  select?: readonly string[]
  /** Which of Spell's two times it keeps, as rows name them:  stamped as it's saved.  Left out:  neither (epic `data` T57). */
  times?: readonly string[]
  /** What its place lets be done to its things:  `enabled operations are add, change`.  Left out:  every one (epic `data` P49). */
  operations?: readonly string[]
}

/** What a rider says to draw:  see `core.drawRead()`. */
export type ReadRiders = {
  /** `while waiting:`:  what shows until the first answer. */
  waiting?: () => Drawing
  /**
   * `while waiting say "Loading Jobs..."`, a `<for loading="...">`'s:  the look's words, or the look itself
   * (`"skeleton"`, `"spinner"`, `"none"`), as the loader here draws it (`waitingLoader()`).
   */
  waitingSay?: () => unknown
  /** `if there are none:`:  what shows when there's an answer, and nothing in it. */
  none?: () => Drawing
  /** `if that fails:`:  what shows when it can't be read;  `the error` in it, the failure's words. */
  failed?: (error: string) => Drawing
  /** `if that fails say "..."`:  the message that shows, Try again kept. */
  failedSay?: () => unknown
  /** `show them in:`:  the element the items go in, the loader and messages staying outside it. */
  items?: () => unknown
  /** `show it all in:`:  the element everything goes in, a titled section. */
  whole?: () => unknown
  /** `show them in pages`, `show them all`:  how a long list draws;  none:  more as you scroll. */
  paging?: () => "pages" | "all"
  /** `show them 12 at a time`:  how many a page holds, or each lot of more as you scroll;  none:  `MOST_AT_ONCE`. */
  pageSize?: () => number
}

/** A row's id, always asked for:  it's what makes it one row. */
const ID_FIELD = "id"

/** The kinds whose mapping says where a collection is, while it keeps its own name for the engine. */
const KEEP_THEIR_OWN_NAME = new Set([
  "web server",
  "graphql server",
  "atmosphere account",
  "personal atmosphere account",
  "airtable"
])

/** A field's name as its words alone, for matching however it's spelled:  `hair_color`, `hairColor` => `haircolor`. */
function wordsOfName(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "")
}

/** One thing's list of what its links name:  see `ProgramPlaces.linkedList()`. */
type LinkedList = {
  /** The addresses it was made for, one a line. */
  addresses: string
  /** What each address was found to be:  nothing, where the place holds nothing. */
  found: readonly unknown[]
  /** The list itself. */
  list: List
}

/**
 * What compiled code names a sort a list has a name for, from a page sort's words:  `completion`;  `created at` =>
 * `createdAt` (spell's `fieldNamed()`).
 */
function nameOfSort(words: string): string {
  const [first = "", ...rest] = words
    .trim()
    .toLowerCase()
    .split(/[\s_-]+/)
  return first + rest.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join("")
}

/** What a link's read asks for:  the one row at this address. */
function linkQuery(address: string): ListQuery {
  return { ids: [address] }
}

/** What a field holding a link says it's a link to, or `undefined`:  an address, or a server's `{ name, url }`. */
function addressIn(value: unknown): string | undefined {
  if (typeof value === "string") return value || undefined
  if (!value || Object.getPrototypeOf(value) !== Object.prototype) return undefined
  const { url } = value as { url?: unknown }
  return typeof url === "string" ? url : undefined
}

/**
 * The ids an id property holds, as a link loaded by it follows them (epic `data-explorer` P7):
 * a number as its text, as a place keeps ids;  a list of them as they are, each read by `addressIn()`.
 */
function idsIn(value: unknown): unknown {
  if (typeof value === "number") return `${value}`
  if (value instanceof List) return value.items.some((item) => typeof item === "number") ? listOfIds(value) : value
  return value
}

/** `list`, its numbers as text:  a list of ids, kept by the list so it's the same while its items are. */
function listOfIds(list: List): List {
  const kept = ID_LISTS.get(list)
  const items = list.items.map((item) => (typeof item === "number" ? `${item}` : item))
  if (kept && kept.items.length === items.length && kept.items.every((item, at) => item === items[at])) return kept
  const ids = core.newScratch(List) as List
  untrackReads(() => whileReading(() => void (ids.items = items)))
  ID_LISTS.set(list, ids)
  return ids
}

/** Each list of numeric ids, as text:  see `listOfIds()`. */
const ID_LISTS = new WeakMap<List, List>()

/** What a link loaded by an id is while it's only shown:  the thing its id names if it's known, else nothing. */
function knownLinked(program: ProgramPlaces, Class: SavedClass, held: unknown): unknown {
  if (held instanceof List) return undefined
  const address = addressIn(oneLinkIn(held))
  return address === undefined ? undefined : (program.linkKnown(Class, address) ?? undefined)
}

/** The one link `value` holds, for a field that links to one thing:  the first, if a place gave it as a list. */
function oneLinkIn(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value
}

/** A read given up on because nobody's waiting for it any more. */
function isAbandoned(error: unknown): boolean {
  return (error as Error | undefined)?.name === "AbortError"
}

/** A project data folder's kind:  its lists are whoever's signed in's, so its copy on this device is too. */
const DATA_FOLDER_KIND = "data folder"

/** Each read's list, for what draws it to ask for its next page. */
const MORE_PAGES = new WeakMap<object, SavedRead>()

/**
 * A list made from a read's rows, by the read it came from:  the first few that pass a `where` (`firstPassing()`),
 * a read sorted here.  So `the total calibrations found` finds the place's count of them (`core.placeTotalOf()`).
 */
const MADE_FROM_READ = new WeakMap<object, SavedRead>()

/** The kinds of place that know who's here, among those spell knows by itself. */
const KINDS_WITH_PEOPLE = new Set(["room", "atmosphere account", "personal atmosphere account"])

/** The kinds of place where each person is someone, so they sign in:  the program's first is made as it starts, to know who's at the page. */
const KINDS_WITH_SIGN_IN = new Set(["atmosphere account", "personal atmosphere account", "the cloud"])

/** The longest wait, in seconds, for an idle moment to send what the last visit left waiting:  `sendWaiting()`. */
const WAITING_WRITES_WAIT = 5

/** What a function written `async` says it is. */
const ASYNC_FUNCTION = "AsyncFunction"

/** Each run's places:  a new run has its own. */
const PROGRAMS = new WeakMap<object, ProgramPlaces>()

/**
 * `details`, on the deployment picked for this run, when there is one (epic `data` P49):  its address, its key, and
 * read only when it says.
 */
function deployedTo(details: PlaceDetails, deployment: PlaceDeployment | undefined): PlaceDetails {
  if (!deployment) return details
  return {
    ...details,
    at: deployment.at,
    ...(deployment.key !== undefined && { keyNamed: deployment.key }),
    ...(deployment.tokenFrom !== undefined && { tokenFrom: deployment.tokenFrom }),
    ...(deployment.readOnly && { readOnly: true })
  }
}

/** Is `after` the same place's line as `before`, run again?  Its class, kind and address:  `ProgramPlaces.declare()`. */
function isSameLine(before: { thing: Place; details: PlaceDetails }, after: { thing: Place; details: PlaceDetails }) {
  return (
    before.thing.constructor.name === after.thing.constructor.name &&
    before.details.kind === after.details.kind &&
    before.details.at === after.details.at
  )
}

/** Is this run under a test (Vitest)?  The core runs in pages too, where there's no `process`. */
function underATest(): boolean {
  const { process } = globalThis as { process?: { env?: Record<string, string | undefined> } }
  return !!process?.env?.VITEST
}

/** Where this run finds a place's key, when it runs on a server side:  `SpellRuntime.keyFrom`. */
function keyFinder(): { keyFrom?: (name: string) => string | undefined } {
  const keyFrom = core.RUNTIME?.keyFrom
  return keyFrom ? { keyFrom } : {}
}

/**
 * What draws the list a read of a place answered asks for its next page with:  `undefined` for any other list.
 * - For tests, and what draws a read by hand.
 */
export function morePagesOf(list: object): MorePages | undefined {
  return MORE_PAGES.get(list)
}

/** The running program's `Places`, once something has named a place:  for tests and measuring. */
export function placesOfProgram(): Places | undefined {
  return programPlaces().placesNow
}

/** The places of the program running now:  exported for tests, `paceOf()`. */
export function programPlaces(): ProgramPlaces {
  const runtime = core.RUNTIME as object
  let program = PROGRAMS.get(runtime)
  if (!program) PROGRAMS.set(runtime, (program = new ProgramPlaces()))
  return program
}

/****************
 * ### `ProgramPlaces`
 * One run's places, its `PlaceThings`, and its reads.
 * - A place is made when it's first used, not when it's declared:  a sheet's numbers come from the class read from it.
 * - Every read of one type and query is ONE `SavedRead`.
 ****************/
class ProgramPlaces {
  /** What each place's lines say, by its name. */
  private readonly declared = new Map<string, { thing: Place; details: PlaceDetails }>()
  /** The folder, once it's loaded. */
  private folder: typeof PlacesFolder | undefined
  /** The list of places, once the folder's loaded. */
  private places: Places | undefined
  /** Makes rows into things. */
  private things: PlaceThings | undefined
  /** Every read going, by what it reads. */
  private readonly reads = new Map<string, SavedRead>()
  /** Loads the folder:  once. */
  private loading: Promise<void> | undefined

  /**
   * The place called `details.name` is declared, as `thing`.
   * - Declared again from ANOTHER place's line (another project's `store`):  the last one wins, so it says so
   *   (epic `language` P69, bug 3);  under a test, it throws.
   *   - The compiler refuses the two first (`SP.SpellDeclarations.importScope()`):  this is the safety net.
   *   - The same line run again (a program run once more) changes nothing it can see:  no warning.
   */
  declare(thing: Place, details: PlaceDetails): void {
    const before = this.declared.get(details.name)
    if (before && !isSameLine(before, { thing, details })) {
      const message =
        `core.place():  "${details.name}" is declared twice, by two places' lines:  ` +
        `everything saved in "${details.name}" now goes to the second (${details.at ?? details.kind ?? "?"})`
      if (underATest()) throw new TypeError(message)
      console.warn(message)
    }
    this.declared.set(details.name, { thing, details })
    // a place declared after the folder loaded (a page's chunk):  what it kept under its old name moves now
    if (this.places) this.places.moveKept(placeNameOf(details.name), details.name)
    this.load().catch((ignored) => console.error("core.place():  couldn't load the places folder", ignored))
  }

  /** The folder and the list of places are here. */
  load(): Promise<void> {
    return (this.loading ??= this.loadFolder())
  }

  /** Load the folder, and make what stands on it. */
  private async loadFolder(): Promise<void> {
    const folder = await import("spell/places")
    this.folder = folder
    const keepPendingAs = (core.RUNTIME as { remembered?: { store: { name: string } } }).remembered?.store.name
    this.programName = keepPendingAs ?? globalThis.location?.pathname ?? ""
    this.places = new folder.Places({ ...(keepPendingAs !== undefined && { keepPendingAs }) })
    // what this device kept under each place's name alone, before its name carried its project (epic `language` J310):
    // moved once, before anything reads it, so changes left unsent still go
    for (const name of this.declared.keys()) this.places.moveKept(placeNameOf(name), name)
    this.things = new PlaceThings({ places: this.places, classNamed: (name) => this.classNamed(name) })
    this.places.onRows((change) => this.rowsChanged(change))
    this.places.onSaved((saved) => this.savedHere(saved))
    // how long each place's reads are held once nothing uses them:  its line's, else the device's (epic `data` P59)
    this.places.holdReadsFor((name) => {
      const holdFor = this.declared.get(name)?.details.holdFor
      return holdFor === undefined ? undefined : holdFor * 1000
    })
    this.holds = new folder.HoldTimers((read) => this.dropRead(read))
    this.limits = folder.deviceLimits()
    let restoredSignIn = false
    for (const [name, { details }] of this.declared) {
      // a file a person picks shows its line as the program starts:  "Open a file", "Reopen" (epic `editor` P41)
      if (details.picked && typeof document !== "undefined") {
        this.pickedFile(name)
        // an uploader naming it hands it what's dropped:  `<uploader for="cookbook file" />` (Q75's B)
        this.stopDrops ??= listenForDroppedFiles((words) => this.pickedFile(snakeCase(words.trim())))
      }
      // only the FIRST place where each person is someone says who's here:  the others sign in as they're first used
      if (!KINDS_WITH_SIGN_IN.has(details.kind ?? "") || restoredSignIn) continue
      restoredSignIn = true
      const behind = this.places.placeFor(name) ?? this.placeNeedingNoClass(details)
      if (!this.places.placeFor(name)) this.places.add(name, behind)
      this.followSignIn(behind)
    }
    // what the last visit left waiting for a place this one never uses goes too, once the page has settled
    whenIdle(() => this.sendWaiting(), { timeout: WAITING_WRITES_WAIT })
    this.readOnStartup()
  }

  /**
   * Make each place with writes left waiting on this device from the last visit, which this visit hasn't made yet:
   * so what's waiting is sent, though nothing reads or writes it (epic `solid-2-final` P13, TLDR 18).
   * - Made as a first use makes it, by a type saved in it (`makePlace()`), but with no sign-in bar:
   *   nothing's shown for a place the program hasn't used.
   * - A place with nothing waiting is still made only on its first use.
   * - NEVER throws:  a place that can't be made says so on the console, and keeps what's waiting for next time.
   */
  private sendWaiting(): void {
    for (const name of this.places!.waitingPlaceNames()) {
      const declared = this.declared.get(name)
      if (!declared) continue
      try {
        const Class = [...this.classes.values(), ...(declaredClasses() as SavedClass[])].find(
          (each) => each.savedIn?.place === name
        )
        const behind = Class
          ? this.makePlace(Class).behind
          : declared.details.kind
            ? this.placeNeedingNoClass(declared.details)
            : (declared.thing.makePlace(declared.details, this.folder) as PlaceBehind)
        if (!this.places!.placeFor(name)) this.places!.add(name, behind)
        this.followSignIn(behind)
      } catch (ignored) {
        console.error(`core.place():  couldn't make "${name}" to send what's waiting for it`, ignored)
      }
    }
  }

  /**
   * SIDE EFFECT:  each collection a place's line says is read on startup (`tags are read on startup`) is read
   * now, as the program starts, and kept for as long as it runs.  Nothing else is:  a page reads what it draws.
   * - Its first page:  the rest as it's drawn, as a draw's own read would.
   * - Its class by name:  every class is declared by now, as the program's module has run.
   */
  private readOnStartup(): void {
    for (const { details } of this.declared.values()) {
      for (const name of details.readOnStartup ?? []) {
        const Class = this.classNamed(name) as SavedClass | undefined
        if (!Class) {
          console.error(`core.place():  "${details.name}" reads ${name} on startup, and no class goes by that name`)
          continue
        }
        this.readOf(Class, {}).keepFromStartup()
      }
    }
  }

  /**
   * The file a person picks that's the place called `name`, made if this is its first use (epic `editor` P41).
   * - Call after `load()`.
   * - `undefined` for any other place, or none.
   */
  pickedFile(nameOrId: string): PlacesFolder.PickedFilePlace | undefined {
    const name = this.idFor(nameOrId)
    const declared = this.declared.get(name)
    if (!declared?.details.picked) return undefined
    let behind = this.places!.placeFor(name)
    if (!behind) {
      behind = this.placeNeedingNoClass(declared.details)
      this.places!.add(name, behind)
    }
    return behind instanceof this.folder!.PickedFilePlace ? behind : undefined
  }

  /**
   * The place called `nameOrId`, made if this is its first use, and its id:  what a question is asked of
   * (`core.answerAsItComes()`, epic `solid-2-final` P35, Q39).
   * - Call after `load()`.
   * - Its sign-in shows, as any first use's does.
   * - `undefined` when the program declares no such place.
   */
  placeAsked(nameOrId: string): { name: string; behind: PlaceBehind } | undefined {
    const name = this.idFor(nameOrId)
    const declared = this.declared.get(name)
    let behind = this.places!.placeFor(name)
    if (!behind && declared) {
      const { thing, details } = declared
      behind = details.kind ? this.placeNeedingNoClass(details) : (thing.makePlace(details, this.folder) as PlaceBehind)
      this.places!.add(name, behind)
    }
    if (!behind) return undefined
    this.startSignIn(name, behind)
    return { name, behind }
  }

  /**
   * The id of the place called `name` (epic `language` J310):  `@test/store-b#store` for `store`.
   * - A person's words name a place alone, `<uploader for="cookbook file">`:  the first one declared by that name.
   * - An id already, or no such place:  `name`, as it is.
   */
  private idFor(name: string): string {
    if (this.declared.has(name)) return name
    return [...this.declared.keys()].find((id) => placeNameOf(id) === name) ?? name
  }

  /** Stops handing files dropped on an uploader to the place it names:  set once a picked file is declared. */
  private stopDrops: (() => void) | undefined

  /** The places whose sign-in's followed:  whoever signs in there is who's at this page. */
  private readonly signingIn = new Set<PlaceBehind>()
  /** The places whose sign-in's bar shows. */
  private readonly signInShown = new Set<PlaceBehind>()

  /**
   * SIDE EFFECT:  `behind`'s sign-in shows, once something reads or writes it, and whoever signs in is who's at this page.
   * - Its bar shows only now, as the place is first used:  a program that picks among places shows none for one it
   *   hasn't picked (epic `language` T67:  Task List's atmosphere account said "You aren't signed in" as it started,
   *   kept in this browser).
   */
  private startSignIn(name: string, behind: PlaceBehind): void {
    this.followSignIn(behind)
    if (!behind.signIn || this.signInShown.has(behind)) return
    this.signInShown.add(behind)
    showSignIn(name, behind)
  }

  /**
   * SIDE EFFECT:  whoever signs in at `behind` is who's at this page, from now on:  as the program starts, so `them`
   * reads the person before anything reads the place.
   * - A sign-in that knows by itself who's signed in (a Spell account's, epic `atmosphere` P3)
   *   says so each time that changes.
   *   - e.g. a project data folder's:  until someone signs in, its bar says it takes them to be this machine's person.
   * - Signed out of a Spell account:  who's at this page goes back to the guest a page has with no sign-in.
   */
  private followSignIn(behind: PlaceBehind): void {
    if (this.signingIn.has(behind)) return
    if (!behind.signIn) return
    this.signingIn.add(behind)
    const { signIn } = behind
    const adopt = () => {
      const person = signIn.person ?? behind.currentPerson?.()
      if (person) return this.adoptPerson(person)
      // signed out of a Spell account:  back to who's at this page with none (epic `atmosphere` P3)
      if (signIn.account === "Spell account") {
        this.adoptPerson({
          ...personOnThisPage((number) => core.message("guest-person", { number })),
          page: this.person.page
        })
      }
    }
    behind.onPeopleHere?.(adopt)
    signIn.onChange(adopt)
    adopt()
  }

  /** The place says this is who's at this page:  the same object, so what read it reads again. */
  private adoptPerson({ id, name, page }: PersonHere): void {
    if (id === this.personNow.id && name === this.personNow.name && page === this.person.page) return
    const wasSomeoneElse = id !== this.personNow.id
    // what was kept on this device for them stays theirs:  signing out forgets it
    if (wasSomeoneElse) for (const copy of this.copies.values()) void copy.forgetPerson(this.personNow.id)
    this.personNow = { id, name }
    this.person.page = page
    this.personChanged.changed()
    if (!wasSomeoneElse) return
    // what each link found was the last person's, found or not (epic `data` I157):  each asks again, for them
    this.linksFound.clear()
    this.thingsReadSincePersonChanged = new WeakSet()
    this.linksChanged.changed()
    // `recipes where its cook is them` means someone else's now
    void this.refresh()
  }

  /** The class called `name`:  the program's own, by what's been read or saved, else what the program knows. */
  private classNamed(name: string): ReturnType<typeof core.things.classNamed> {
    return (this.classes.get(name) as never) ?? core.things.classNamed(name) ?? (declaredClassNamed(name) as never)
  }

  /** Every class read or saved, by its name. */
  private readonly classes = new Map<string, SavedClass>()

  /**
   * Note `Class`, and the class saved inside it.
   * - As the program makes it (`core.classToMake()`):  a library's type another project adds lines to is that
   *   project's, so a read the library names, a link declared there, makes things with those lines too.
   */
  noteClass(Class: SavedClass): void {
    this.classes.set(Class.name, core.classToMake(Class))
  }

  /**
   * The place `Class` is saved in, made if this is its first use.
   * - Call after `load()`.
   * - throws `TypeError` if the program declares no such place
   */
  placeFor(Class: SavedClass): { name: string; collection: string; behind: PlaceBehind } {
    const made = this.makePlace(Class)
    this.startSignIn(made.name, made.behind)
    return made
  }

  /**
   * The place `Class` is saved in, made if this is its first use, as `placeFor()`, but showing no sign-in bar.
   * - throws `TypeError` if the program declares no such place
   */
  private makePlace(Class: SavedClass): { name: string; collection: string; behind: PlaceBehind } {
    this.noteClass(Class)
    const savedIn = savedInOf(Class)
    const declared = this.declared.get(savedIn.place)
    if (!declared) {
      throw new TypeError(
        `core.savedThings():  ${Class.name} is saved in "${savedIn.place}", and nothing goes by that name`
      )
    }
    const { place: name } = savedIn
    const details = deployedTo(declared.details, core.RUNTIME?.deployments?.[name])
    // what a line under it calls the collection there:  a web server's and a graphql server's is an address, read by their own mapping
    const mapped = details.collections?.[savedIn.collection]?.at
    const collection =
      mapped && !KEEP_THEIR_OWN_NAME.has(details.kind ?? "") ? mapped.replace(/^\//, "") : savedIn.collection
    const deviceCopy = this.deviceCopyFor(details)
    const making = {
      details,
      folder: this.folder!,
      collection,
      Class,
      person: this.person,
      program: this.programName,
      ...keyFinder(),
      ...(deviceCopy && { deviceCopy })
    }
    // how its numbers read:  the mark the place's line says, else the program's language's for one the text can't settle
    readNumbersAs(Class, {
      ...(details.numbersLike !== undefined && { mark: this.folder!.decimalMarkIn([details.numbersLike]) }),
      ...(details.unclearNumbers !== undefined && { unclear: details.unclearNumbers })
    })
    let behind = this.places!.placeFor(name)
    if (!behind) {
      const { thing } = declared
      behind = details.kind ? placeBehind(making) : (thing.makePlace(details, this.folder) as PlaceBehind)
      limitOperations(behind, making)
      this.places!.add(name, behind)
    } else if (details.kind) knowCollection(behind, making)
    return { name, collection, behind }
  }

  /** What the program is called, for what it keeps on this device:  its project's id, else the page's path. */
  private programName = ""
  /** Each place's copy kept on this device, by its name:  only a place whose line says so. */
  private readonly copies = new Map<string, PlacesFolder.DeviceCopy>()

  /**
   * The copy kept on this device of what the place `details` names reads, made the first time:
   * `undefined` without `- keep a copy on each device`, and with no page (`spell run`).
   * - Fresh until its next check time:  `check it once a day at 5am`, `check it every 5 minutes`;
   *   with neither, stale at once.
   * - A place with a key keeps each person's apart.
   * - SIDE EFFECT:  a copy read again behind it that changed reads that place's reads again, from the copy now fresh.
   */
  private deviceCopyFor(details: PlaceDetails): PlacesFolder.DeviceCopy | undefined {
    const { name, keptOnDevice, checkedEvery, checkedAt, keyNamed } = details
    if (!keptOnDevice || typeof document === "undefined") return undefined
    let copy = this.copies.get(name)
    if (copy) return copy
    copy = new this.folder!.DeviceCopy({
      scope: `${this.programName}:${name}`,
      // kept under its name alone before its name carried its project (epic `language` J310)
      movedFrom: `${this.programName}:${placeNameOf(name)}`,
      ...(typeof keptOnDevice === "number" && { maxSize: keptOnDevice }),
      freshFor: () => (checkedAt ? msUntil(checkedAt) : (checkedEvery ?? 0) * 1000),
      // a key's, or a data folder's (whose lists are whoever's signed in's):  each person's apart
      ...((keyNamed !== undefined || details.kind === DATA_FOLDER_KIND) && { person: () => this.personNow.id })
    })
    copy.onChanged(() => void this.refresh(undefined, name))
    this.copies.set(name, copy)
    return copy
  }

  /** Who's at this page's name and id, which change when they sign in. */
  private personNow = personOnThisPage((number) => core.message("guest-person", { number }))
  /** What reads `person` follows. */
  private readonly personChanged = new Tracker()

  /** Who's at this page:  the same object as long as the program runs, so what read their name reads it again when they sign in. */
  readonly person: PersonHere = this.followedPerson()

  /** See `person`. */
  private followedPerson(): PersonHere {
    const followed = (read: () => string) => ({
      enumerable: true,
      get: () => {
        this.personChanged.track()
        return read()
      }
    })
    const name = followed(() => this.personNow.name)
    const words = Object.fromEntries(WORDS_FOR_NAME.map((word) => [word, name]))
    const person = { page: "" } as PersonHere
    return Object.defineProperties(person, { id: followed(() => this.personNow.id), name, ...words })
  }

  /** Everyone here, this page included:  ONE list, for as long as the program runs. */
  get peopleHere(): List {
    if (!this.peopleList) {
      this.peopleList = core.newScratch(List) as List
      this.showPeople([this.person])
      this.load()
        .then(() => this.followPeople())
        .catch((ignored) => console.error("core.peopleHere():  couldn't load the places folder", ignored))
    }
    return this.peopleList
  }

  /** See `peopleHere`. */
  private peopleList: List | undefined
  /** Each person here, by page:  so one that's still here stays the same object. */
  private readonly knownPeople = new Map<string, PersonHere>()

  /** Follow who's here in the first place that says, made if it's yet to be read. */
  private followPeople(): void {
    for (const [name, { thing, details }] of this.declared) {
      const makes = KINDS_WITH_PEOPLE.has(details.kind ?? "") || !details.kind
      const made = this.places!.placeFor(name)
      if (!made && !makes) continue
      const behind =
        made ??
        (details.kind ? this.placeNeedingNoClass(details) : (thing.makePlace(details, this.folder) as PlaceBehind))
      if (!made) this.places!.add(name, behind)
      if (!behind.onPeopleHere || !behind.currentPerson) continue
      const { page } = behind.currentPerson()
      this.person.page = page
      this.knownPeople.set(page, this.person)
      behind.onPeopleHere((people) => this.showPeople(people))
      this.showPeople(behind.peopleHere?.() ?? [this.person])
      return
    }
  }

  /** The place `details` says, with no class read from it yet:  a room or an atmosphere account needs none. */
  private placeNeedingNoClass(details: PlaceDetails): PlaceBehind {
    return placeBehind({
      details,
      folder: this.folder!,
      collection: "",
      Class: Object,
      person: this.person,
      program: this.programName,
      ...keyFinder()
    })
  }

  /** The list says `people` now, as a read does:  nobody's write. */
  private showPeople(people: readonly PersonHere[]): void {
    const items = people.map((person) => {
      const kept = this.knownPeople.get(person.page)
      // one that's still here stays the same object, until what it says changes:  a handle found, say
      const known =
        person.page === this.person.page ? this.person : kept?.name === person.name ? kept : inProgramWords(person)
      if (person.page) this.knownPeople.set(person.page, known)
      return known
    })
    untrackReads(() => {
      whileReading(() => {
        this.peopleList!.items = items
      })
    })
  }

  /**
   * The read of `Class` for `query`:  one per type and query.
   * - `sortedHere`:  sorted here, by its things' fields, over the rows it's read so far:  its place isn't asked for the
   *   sort, so its pages come as they're drawn (`core.savedThingsSortedBy()`, as drawn).  Another read from one without.
   */
  readOf(Class: SavedClass, query: ListQuery, sortedHere: readonly SortField[] = []): SavedRead {
    const here = sortedHere.length ? `\nsorted here ${JSON.stringify(sortedHere)}` : ""
    const key = `${Class.name}\n${JSON.stringify(query)}${here}`
    let read = this.reads.get(key)
    if (!read) this.reads.set(key, (read = new SavedRead(this, Class, query, key, sortedHere)))
    return read
  }

  /**
   * What each link was found to be, by type and address:  `null` when the place holds nothing there.
   * - The person signed in's:  someone else signing in forgets it all (`adoptPerson()`).
   */
  private readonly linksFound = new Map<string, Thing | null>()
  /** What a link follows:  changed when what links found was forgotten, or a link's read said something new. */
  private readonly linksChanged = new Tracker()
  /**
   * The things a read brought since someone else signed in:  only these answer a link with no read of its own.
   * - `undefined`:  nobody else has, so every thing a read made does.
   */
  private thingsReadSincePersonChanged: WeakSet<object> | undefined
  /** Each thing's list of what its links name, so it stays one list while they're the same. */
  private readonly linkedLists = new WeakMap<object, Map<string, LinkedList>>()

  /** The thing at `address`, if it's known already:  `null` if the place holds nothing there, `undefined` if nobody knows yet. */
  linkKnown(Class: SavedClass, address: string): Thing | null | undefined {
    this.linksChanged.track()
    const found = this.linksFound.get(`${Class.name}\n${address}`)
    if (found !== undefined) return found
    const known = this.things?.thingKnownAs(Class.name, address) as Thing | undefined
    // one the last person's reads brought isn't theirs to see:  it's asked for again
    const since = this.thingsReadSincePersonChanged
    return known && (!since || since.has(known)) ? known : undefined
  }

  /**
   * A link's own read answered:  `thing`, or nothing there.
   * - SIDE EFFECT:  an answer that changed (asked again, after someone else signed in) draws its links again.
   */
  linkAnswered(Class: SavedClass, address: string, thing: Thing | undefined): void {
    const key = `${Class.name}\n${address}`
    const before = this.linksFound.get(key)
    this.linksFound.set(key, thing ?? null)
    if (before !== undefined && before !== (thing ?? null)) this.linksChanged.changed()
  }

  /** The id `thing` is kept under in its place:  `undefined` for one in no place. */
  idOf(thing: object): string | undefined {
    return this.things?.placeOf(thing as Thing)?.id
  }

  /** The computation running now is drawing what's at `address`:  the read stays until it's disposed. */
  holdLink(Class: SavedClass, address: string): void {
    this.readOf(Class, linkQuery(address)).hold()
  }

  /**
   * The thing at `address`:  `undefined` if the place holds nothing there.
   * - A read of all of them going already:  its answer, and no request of its own.
   * - Its read given up on while it waited, as everyone holding it left:
   *   - something holds it again by then, e.g. the same page drawn again:  it asks again, for them
   *   - nothing does:  rejects with an `AbortError`, as nothing's learned from that
   * - `byId`:  a row another read brought isn't enough, `readById()`:  `the user whose id is ...`
   * - throws what the read threw
   */
  async follow(Class: SavedClass, address: string, { byId = false } = {}): Promise<Thing | undefined> {
    await this.load()
    this.noteClass(Class)
    const whole = this.reads.get(`${Class.name}\n${JSON.stringify({})}`)
    const asked = () => (byId ? this.readById(Class, address, whole) : this.linkKnown(Class, address))
    if (asked() === undefined && whole?.isGoing) await whole.firstPage().catch(() => undefined)
    while (asked() === undefined) {
      const read = this.readOf(Class, linkQuery(address))
      try {
        const [thing] = (await read.answerNotGivenUp()).items as Thing[]
        this.linkAnswered(Class, address, thing)
      } catch (error) {
        // a drawing that came back holds it, and is waiting on this very answer:  give it up now, and it waits forever
        if (!isAbandoned(error) || !read.isHeld) throw error
      }
    }
    return asked() ?? undefined
  }

  /**
   * The thing with id `address`, if a read of it alone found it, or a read of every one of its type:
   * `null` if the place holds nothing there, `undefined` if neither has said.
   * - NOT a row another read brought, a search's:  that may hold only some of its fields (epic `data` I90),
   *   so `the user whose id is ...` reads it whole, and a failure says so rather than showing the row.
   */
  private readById(Class: SavedClass, address: string, whole: SavedRead | undefined): Thing | null | undefined {
    this.linksChanged.track()
    const found = this.linksFound.get(`${Class.name}\n${address}`)
    if (found !== undefined) return found
    const known = this.things?.thingKnownAs(Class.name, address) as Thing | undefined
    return known && whole?.holdsThing(known) ? known : undefined
  }

  /**
   * One list for `owner`'s `field`, the same one while `addresses` and what they found are:
   *   each of `found` that's there, in order.
   * - What they found changes when someone else signs in (epic `data` I157):  a new list, of what they may see.
   * - `found` is `addresses`' things, each in its place, nothing where the place holds nothing.
   * - A change to it writes the addresses back (`rememberLinkedList()`).
   */
  linkedList(owner: object, field: string, addresses: readonly string[], found: readonly unknown[]): List {
    let lists = this.linkedLists.get(owner)
    if (!lists) this.linkedLists.set(owner, (lists = new Map()))
    const said = addresses.join("\n")
    const kept = lists.get(field)
    if (kept?.addresses === said && kept.found.every((thing, at) => thing === found[at])) return kept.list
    const list = core.newScratch(List) as List
    untrackReads(() => {
      whileReading(() => {
        list.items = found.filter(Boolean)
      })
    })
    const madeNow = { addresses: said, found, list }
    lists.set(field, madeNow)
    this.heedLinkedList(madeNow, owner, field, found)
    return list
  }

  /** SIDE EFFECT:  a change to `kept.list`, `owner`'s `field` followed, writes the addresses back. */
  private heedLinkedList(kept: LinkedList, owner: object, field: string, found: readonly unknown[]): void {
    const stored = getProp(owner, field) as unknown
    const entries = stored instanceof List ? stored.items.filter((item) => addressIn(item) !== undefined) : []
    const entryOf = new Map<unknown, unknown>()
    found.forEach((thing, at) => {
      if (thing) entryOf.set(thing, entries[at])
    })
    rememberLinkedList(kept.list, {
      owner: owner as Thing,
      field,
      entriesFor: (items) => items.map((item) => entryOf.get(item) ?? addressOfLinked(item)),
      wrote: (now) => {
        kept.addresses = now.flatMap((entry) => addressIn(entry) ?? []).join("\n")
        if (stored instanceof List) whileReading(() => void (stored.items = [...now]))
      }
    })
  }

  /** Make what `start()` needs of a read:  a result, read by nobody yet. */
  newResult(Class: SavedClass, query: ListQuery): PlaceResult {
    const { name, collection, behind } = this.placeFor(Class)
    const select = this.selectionFor(Class, behind)
    const { listsGive } = this.detailsOf(Class)
    if (listsGive) this.heedListsGiveOnly(Class, listsGive)
    return this.places!.read({
      placeName: name,
      collection,
      type: Class.name,
      query: this.withTimesAsRowsCallThem(Class, behind, select ? { ...query, select } : query)
    })
  }

  /**
   * `query`, as `behind` can take it where it names Spell's two times (epic `data` T57):
   * - a sort by `its creado` asks for the row's `created`:  a saved time's field has the same name in every language
   * - a place that can't hold one has no such field, and may refuse it:  neither asked for nor sorted by there
   *   (the things are put in order here, those with none last)
   */
  private withTimesAsRowsCallThem(Class: SavedClass, behind: PlaceBehind, query: ListQuery): ListQuery {
    const { times = [] } = savedInOf(Class)
    if (!times.length) return query
    const schema = schemaOf(Class)
    const { timesHeld } = behind.describe()
    const fieldIn = (name: string) => schema.info(name)?.storedAs ?? name
    const isTime = (name: string) => times.includes(fieldIn(name))
    const isHeld = (name: string) => timesHeld === "every field" || !!timesHeld?.includes(fieldIn(name))
    const { sort, select, ...rest } = query
    return {
      ...rest,
      ...(select && { select: select.filter((name) => !isTime(name) || isHeld(name)) }),
      ...(sort && {
        sort: sort
          .filter(({ field }) => !isTime(field) || isHeld(field))
          .map((each) => (isTime(each.field) ? { ...each, field: fieldIn(each.field) } : each))
      })
    }
  }

  /**
   * The fields to ask `behind` for, of `Class`:  only when it can leave the rest out ITSELF, and nothing's been missed.
   * - Its id too, so what it's asked whether it can do is the selection it gets:  a place that can't leave fields out
   *   (a web server's `"none"`) can't select only an id either, so it's read whole, once.  Asked of the compiled list
   *   alone, an empty `select` passed, the place sent every field anyway, the engine hid them, and the first field read
   *   asked the whole list again.
   */
  private selectionFor(Class: SavedClass, behind: PlaceBehind): readonly string[] | undefined {
    const { select } = savedInOf(Class)
    // an object type keeps every key, so it's always read whole:  a json document reads none of its fields by name
    if (!select || this.askedWhole.has(Class) || (Class as { keepsEveryKey?: boolean }).keepsEveryKey) return undefined
    const { select: canSelect, idOf = ID_FIELD } = behind.describe()
    // its id too:  it's what makes it one thing
    const selection = select.includes(idOf) ? select : [...select, idOf]
    if (!this.folder!.canDoAll(canSelect, selection)) return undefined
    this.heedFieldsLeftOut(Class, select, behind)
    return selection
  }

  /**
   * How a read of `Class` sorted by `sort`, a sort a page holds, is sorted (`core.savedThingsSortedBy()`):
   * - `asked`:  what its place is asked for:  a sort its list has a name for by that name (`completion`), else the
   *   field `sort.by` names (`created at` => `createdAt`);  `undefined` when it names neither
   * - `field`:  the field it's in order of, for sorting here:  a named sort's own (`endTime`), else that field
   * - `takes`:  the place sorts it itself, that way round
   * - Call after `load()`.
   */
  sortOf(Class: SavedClass, sort: PageSort): { asked?: SortField; field?: string; takes: boolean } {
    const { collection, behind } = this.placeFor(Class)
    const name = nameOfSort(sort.by)
    const named = behind.sortFieldsOf?.(collection, [{ field: name }])[0]?.field
    const isNamed = named !== undefined && named !== name
    const field = isNamed ? named : declaredFieldNamed(Class, sort.by)
    const askedField = isNamed ? name : field
    if (askedField === undefined) return { takes: false }
    const asked: SortField = { field: askedField, ...(sort.descending && { descending: true }) }
    return { asked, field, takes: this.takesSort(behind, collection, asked) }
  }

  /**
   * The way round a new sort by `by` starts, for a read of `Class` (`core.nextSort()`):  the only way its place sorts
   * it, `true` newest first;  `undefined` when it sorts it both ways round, or neither.
   * - A sort its list has a name for runs newest first only.
   */
  firstWayOf(Class: SavedClass, by: string): boolean | undefined {
    if (!this.places) return undefined
    const ways = [false, true].filter((descending) => {
      const { takes } = this.sortOf(Class, { by, descending })
      return takes
    })
    return ways.length === 1 ? ways[0] : undefined
  }

  /**
   * Does `Class`'s place sort a read of it by all of `sort` itself, so its pages come in that order
   * (`SavedRead.firstPage()`)?
   * - Call after `load()`.
   */
  sortsItself(Class: SavedClass, sort: readonly SortField[]): boolean {
    const { collection, behind } = this.placeFor(Class)
    if (behind.takes) return !!behind.takes(collection, { sort: [...sort] }).sort
    return this.folder!.canDoAll(
      behind.describe().sort,
      sort.map(({ field }) => field)
    )
  }

  /**
   * Every collection of the place called `name`, as a page lists them:  `every collection in family cookbook`
   * (`core.collectionsIn()`, `collectionsOfPlace()`).
   * - Each one's place is made, as a first read makes it, with no sign-in bar and nothing asked of it.
   * - throws `TypeError` if the program declares no such place
   */
  async collectionsOf(name: string): Promise<readonly PlaceCollection[]> {
    await this.load()
    const id = this.idFor(name)
    const declared = this.declared.get(id)
    if (!declared) throw new TypeError(`core.collectionsIn():  nothing goes by the name "${name}"`)
    const classes = [...this.classes.values(), ...(declaredClasses() as SavedClass[])]
    return collectionsOfPlace(id, declared.details, classes, (Class) => {
      const { collection, behind } = this.makePlace(Class as SavedClass)
      return { collection, behind, canDoAll: this.folder!.canDoAll }
    })
  }

  /**
   * How a read of `Class` matching `search`, a search a page holds, is matched (`core.savedThingsMatching()`):
   * - `asked`:  what its place is asked:  each text on a field it searches as a search, else on one it filters by as a
   *   filter, by the field's name (`created at` => `createdAt`)
   * - `rest`:  what's matched here, over what was read:  every other text, by its words as written
   * - Call after `load()`.
   */
  searchOf(Class: SavedClass, search: PageSearch): { asked: Pick<ListQuery, "filter" | "search">; rest: PageSearch } {
    const { collection, behind } = this.placeFor(Class)
    const takes = (query: ListQuery, part: "filter" | "search", field: string) =>
      behind.takes
        ? !!behind.takes(collection, query)[part]
        : this.folder!.canDoAll(behind.describe()[part] ?? "none", [field])
    const filter: Record<string, unknown> = {}
    const searched: Record<string, string> = {}
    const rest: Record<string, string> = {}
    for (const [words, text] of Object.entries(search.texts)) {
      const field = declaredFieldNamed(Class, words)
      if (field !== undefined && takes({ search: { [field]: text } }, "search", field)) searched[field] = text
      else if (field !== undefined && takes({ filter: { [field]: text } }, "filter", field)) filter[field] = text
      else rest[words] = text
    }
    return {
      asked: {
        ...(Object.keys(filter).length && { filter }),
        ...(Object.keys(searched).length && { search: searched })
      },
      rest: core.search(rest)
    }
  }

  /** Does `behind` sort `collection` by `asked` itself:  its list's own say (`Place.takes()`), else what it describes. */
  private takesSort(behind: PlaceBehind, collection: string, asked: SortField): boolean {
    if (behind.takes) return !!behind.takes(collection, { sort: [asked] }).sort
    return this.folder!.canDoAll(behind.describe().sort, [asked.field])
  }

  /** The classes something read a left-out field of:  read whole from now on. */
  private readonly askedWhole = new Set<SavedClass>()
  /** The classes whose left-out fields are being listened for. */
  private readonly heeded = new Set<SavedClass>()

  /**
   * SIDE EFFECT:  a read of a field `select` leaves out, on a thing from a place, asks the place again:  see the header.
   * - Costs only a read that finds nothing set.
   * - Not what's being read in, or what only shows it (`whileOnlyShowing()`).
   */
  private heedFieldsLeftOut(Class: SavedClass, select: readonly string[], behind: PlaceBehind): void {
    if (this.heeded.has(Class)) return
    this.heeded.add(Class)
    const schema = schemaOf(Class)
    // a saved time this place can't hold:  asking again can't bring it, and it would ask for a field it hasn't got
    const { timesHeld } = behind.describe()
    const { times = [] } = savedInOf(Class)
    const noneToBring = (name: string) => {
      const field = schema.info(name)?.storedAs ?? name
      return times.includes(field) && timesHeld !== "every field" && !timesHeld?.includes(field)
    }
    const selected = new Set([...select, ID_FIELD, ...[...schema.declared.keys()].filter(noneToBring)])
    const seen = new Set<string>()
    for (let each: typeof schema | undefined = schema; each; each = each.parent) {
      for (const [name, info] of each.declared) {
        if (seen.has(name)) continue
        seen.add(name)
        if (selected.has(name) || info.inPlaces === false) continue
        const whenUnset = (target: object) => {
          if (isOnlyShowing() || isWhileReading()) return
          if (this.things?.placeOf(target as Thing)) this.askWhole(Class)
        }
        schema.declared.set(name, { ...info, whenUnset })
        // a list is made empty as its thing is kept (`PlaceThings`), so it's never unset:  its getter asks
        if (info.itemType !== undefined) this.onGet(Class, name, whenUnset)
      }
    }
  }

  /** The classes whose fields a list leaves out are being listened for. */
  private readonly heededLists = new Set<SavedClass>()
  /** Each thing whose whole has been asked for, by type and id:  once each. */
  private readonly wholesAsked = new Set<string>()

  /** Each thing whose whole has been asked for:  the quick check, before its key's. */
  private readonly wholeThingsAsked = new WeakSet<object>()

  /**
   * SIDE EFFECT:  a read of a field `Class`'s place's lists don't give (`listsGive`), on a thing from that place,
   * reads that thing whole from its own address, once:  PokéAPI's lists give each pokemon's name, its page the rest.
   * - The field fills in as the answer comes, as any field a place changes does.
   * - Each such field's getter is wrapped:
   *   a list is made empty as its thing is (an early prop), so being unset says nothing.
   * - Not what's being read in, or what only shows it (`whileOnlyShowing()`).
   */
  private heedListsGiveOnly(Class: SavedClass, listsGive: readonly string[]): void {
    if (this.heededLists.has(Class)) return
    this.heededLists.add(Class)
    const given = new Set([...listsGive.map(wordsOfName), wordsOfName(ID_FIELD)])
    const schema = schemaOf(Class)
    const seen = new Set<string>()
    for (let each: typeof schema | undefined = schema; each; each = each.parent) {
      for (const [name, info] of each.declared) {
        if (seen.has(name)) continue
        seen.add(name)
        // a field it holds, with a type:  not a value worked out from others (`readsFrom`)
        const isHeld = info.type !== undefined || info.itemType !== undefined
        if (!isHeld || given.has(wordsOfName(name))) continue
        this.readWholeOnGet(Class, name)
      }
    }
  }

  /** SIDE EFFECT:  `Class`'s getter for `name` reads its thing whole first, once:  see `heedListsGiveOnly()`. */
  private readWholeOnGet(Class: SavedClass, name: string): void {
    this.onGet(Class, name, (thing) => {
      if (this.wholeThingsAsked.has(thing) || isOnlyShowing() || isWhileReading()) return
      if (this.things?.placeOf(thing)) this.readWhole(Class, thing)
    })
  }

  /** SIDE EFFECT:  `Class`'s getter for `name` calls `first` with its thing, before it reads it. */
  private onGet(Class: SavedClass, name: string, first: (thing: Thing) => void): void {
    let owner: object | null = Class.prototype as object
    while (owner && !Object.getOwnPropertyDescriptor(owner, name)?.get) owner = Object.getPrototypeOf(owner) as object
    const descriptor = owner && Object.getOwnPropertyDescriptor(owner, name)
    if (!descriptor?.get) return
    const get = descriptor.get
    Object.defineProperty(Class.prototype, name, {
      ...descriptor,
      get(this: Thing) {
        first(this)
        return get.call(this) as unknown
      }
    })
  }

  /** Read `thing` whole from its own address, once:  see `heedListsGiveOnly()`.  NEVER throws. */
  private readWhole(Class: SavedClass, thing: Thing): void {
    const id = (thing as unknown as { id?: unknown }).id
    if (id === undefined || id === null || id === "") return
    this.wholeThingsAsked.add(thing)
    const key = `${Class.name}\n${id as string}`
    if (this.wholesAsked.has(key)) return
    this.wholesAsked.add(key)
    void this.readOf(Class, linkQuery(`${id as string}`))
      .answer()
      .catch((error: unknown) => {
        // asked again by the next read of it
        this.wholesAsked.delete(key)
        this.wholeThingsAsked.delete(thing)
        if (!isAbandoned(error)) console.error(`core:  couldn't read ${key.replace("\n", " ")} whole`, error)
      })
  }

  /** Something read a field `Class`'s reads left out:  every one of them asks again, once, for the whole thing. */
  private askWhole(Class: SavedClass): void {
    if (this.askedWhole.has(Class)) return
    this.askedWhole.add(Class)
    for (const read of this.reads.values()) if (read.Class === Class) void read.askWhole()
  }

  /** Each thing `result` holds, made or changed in place:  `quietly` and `reader`, see `PlaceThings.thingsFrom()`. */
  thingsOf(result: PlaceResult, options?: { quietly?: boolean; reader?: object }): Thing[] {
    const things = this.things!.thingsFrom(result, options) as Thing[]
    for (const thing of things) this.thingsReadSincePersonChanged?.add(thing)
    return things
  }

  /**
   * SIDE EFFECT:  `Class`'s numbers read as the place said it writes them, for a number its text can't settle:
   * a Google Sheet's own locale (epic `data` T83).  A line saying how it writes them wins.
   */
  noteUnclearNumbers(Class: SavedClass, { unclearNumbers }: PlaceResult): void {
    if (unclearNumbers && this.detailsOf(Class).numbersLike === undefined)
      readNumbersAs(Class, { unclear: unclearNumbers })
  }

  /** `reader` reads none of what it read any more:  a place that pushes stops being followed for it (`PlaceThings.letGoOf()`). */
  letGoOf(reader: object): void {
    this.things?.letGoOf(reader)
  }

  ////// How long it's held (epic `data` P59)

  /** Lets go of each read nothing has used for its place's hold:  made with the folder. */
  private holds: PlacesFolder.HoldTimers<SavedRead> | undefined
  /** What this device holds:  `deviceLimits()`, worked out once, with the folder. */
  private limits: PlacesFolder.DeviceLimits | undefined

  /** How many rows' things one read that only draws keeps:  this device's (`deviceLimits()`). */
  mostRowsKept(): number {
    return this.limits?.mostRowsKept ?? Infinity
  }

  /**
   * How long, in ms, a read of `Class` by `query` that comes back uses its answer as it is:  `it is fresh for 30 seconds`,
   * its list's own or its place's (`paceOf()`);  none, 0;  `it never changes`, for ever.
   */
  freshFor(Class: SavedClass, query: ListQuery): number {
    const { freshFor, neverChanges } = this.paceOf(Class, query)
    return neverChanges ? Infinity : (freshFor ?? 0) * 1000
  }

  /** Nothing uses `read` now:  it's let go once its place's hold passes, unless it's used again (`useAgain()`). */
  holdUnused(read: SavedRead): void {
    const placeName = read.Class.savedIn?.place
    if (!this.holds || !this.places || placeName === undefined) return
    this.holds.hold(placeName, read, this.places.holdFor(placeName))
  }

  /** `read` is used again, before its hold passed:  it stays. */
  useAgain(read: SavedRead): void {
    const placeName = read.Class.savedIn?.place
    if (placeName !== undefined) this.holds?.use(placeName, read)
  }

  /**
   * `read`'s hold passed with nothing using it:  it's forgotten, and so is each thing only it held, unless something
   * else still holds that (`PlaceThings.letGo()`).  The next read of it asks the place again.
   * - Never a read something holds again, or one read on startup, which the program holds while it runs.
   */
  private dropRead(read: SavedRead): void {
    if (!read.isUnused || this.reads.get(read.key) !== read) return
    this.reads.delete(read.key)
    for (const id of read.heldIds()) this.letGoIfUnread(read, id)
  }

  /**
   * `read` no longer holds the thing of row `id`:  let go of it, unless another read holds it.
   * - What links found it found is forgotten too:  the next link to it asks again, or finds it held.
   */
  letGoIfUnread(read: SavedRead, id: string): void {
    const { Class } = read
    for (const other of this.reads.values()) {
      if (other !== read && other.Class.name === Class.name && other.holdsId(id)) return
    }
    const placeName = Class.savedIn?.place
    if (placeName === undefined) return
    const linked = `${Class.name}\n${id}`
    if (this.linksFound.has(linked)) this.linksFound.delete(linked)
    this.things?.letGo(placeName, Class.name, id)
  }

  /** Someone else added or removed `thing`, as a read found out by asking again. */
  noteChangedElsewhere(thing: Thing, kind: "added" | "removed"): void {
    this.things!.noteChanged(thing, { kind, isElsewhere: true })
  }

  /** The thing for `row` of `Class`, kept in its place:  for a row told after the read. */
  thingForRow(Class: SavedClass, row: PlaceRow, idField: string): Thing {
    const { name, collection } = this.placeFor(Class)
    return this.things!.thingForRow({ placeName: name, collection, type: Class.name, row, idField }) as Thing
  }

  /**
   * Where the list the place keeps under `owner`, in its field `field`, is:  `/posts/1/comments`, its id in the braces.
   * - Each brace names one of `owner`'s own fields, `{current_receipt_id}`;  `{id}` is its id.
   *   - A first brace naming no field it has is its id too, as every line said before:  `"/posts/{postId}/comments"`.
   * - An address that starts with a brace takes its value as it is:  a path of its own, Open Library's `/works/OL45804W`.
   *   Elsewhere each value is made safe for an address.
   * - `undefined` for a field no line says lives under it (`- a post's comments live at "..."`),
   *   a thing read from no place, or a brace whose field holds no value:  nothing is read, never a broken address.
   */
  addressUnder(owner: Thing, field: string): string | undefined {
    const Owner = owner.constructor as SavedClass
    const id = Owner.savedIn && this.things?.placeOf(owner)?.id
    if (id === undefined) return undefined
    const path = this.detailsOf(Owner).listsUnder?.[Owner.savedIn!.collection]?.[field]
    if (path === undefined) return undefined
    const schema = schemaOf(Owner)
    let missing = false
    let first = true
    const filled = path.replace(/\{([^{}/]*)\}/g, (_brace, name: string, at: number) => {
      const isFirst = first
      first = false
      const isId = name === "id" || (isFirst && schema.info(name) === undefined)
      const value = isId ? id : valueInAddress(getProp(owner, name))
      if (value === undefined) missing = true
      return value === undefined ? "" : at === 0 ? value : encodeURIComponent(value)
    })
    return missing ? undefined : filled
  }

  /** What the lines of the place `Class` is saved in say. */
  detailsOf(Class: SavedClass): PlaceDetails {
    return this.declared.get(savedInOf(Class).place)!.details
  }

  /** Each list under a thing whose own line says how often it's read again, by its type and address:  `notePaceUnder()`. */
  private readonly pacesUnder = new Map<string, ListPace>()

  /**
   * SIDE EFFECT:  the list `owner` keeps in `field`, at `under`, is read again as its own line says (`listsUnderPace`):
   * `- it never changes` under `- a revision's file lives at "..."`.
   * - By its address:  every read of it there is one read (`readOf()`), so a line with its own pace sets it for it.
   */
  notePaceUnder(owner: Thing, field: string, Class: SavedClass, under: string): void {
    const Owner = owner.constructor as SavedClass
    const pace = this.detailsOf(Owner).listsUnderPace?.[Owner.savedIn!.collection]?.[field]
    if (pace) this.pacesUnder.set(`${Class.name}\n${under}`, pace)
  }

  /**
   * How often a read of `Class` by `query` is read again, and for how long what it read is used as it is:  its list's
   * own lines first, one step in under its line (`ListPace`), then its place's.
   * - A list under a thing:  its own line's (`notePaceUnder()`);  any other, its collection's.
   * - `check it every` and `check it once a day at 5am` go together:  a list's own says both.
   * - `it never changes`:  never checked, always fresh.
   */
  paceOf(Class: SavedClass, query: ListQuery): ListPace {
    const details = this.detailsOf(Class)
    const own =
      query.under === undefined
        ? details.collections?.[savedInOf(Class).collection]
        : this.pacesUnder.get(`${Class.name}\n${query.under}`)
    if (own?.neverChanges ?? details.neverChanges) return { neverChanges: true }
    const checks = own?.checkedEvery === undefined ? details : own
    const { checkedEvery, checkedAt } = checks
    const freshFor = own?.freshFor ?? details.freshFor
    return {
      ...(checkedEvery !== undefined && { checkedEvery }),
      ...(checkedAt && { checkedAt }),
      ...(freshFor !== undefined && { freshFor })
    }
  }

  /** The things, once they're loaded. */
  async thingMaker(): Promise<PlaceThings> {
    await this.load()
    return this.things!
  }

  /** The things, if they're loaded. */
  get thingMakerNow(): PlaceThings | undefined {
    return this.things
  }

  /** The list of places. */
  get placesNow(): Places | undefined {
    return this.places
  }

  /** The folder. */
  get folderNow(): typeof PlacesFolder | undefined {
    return this.folder
  }

  /**
   * Rows changed under what's showing:  every read of that type looks again, ONCE a frame (epic `data` P59).
   * - What's told in the meantime waits, merged:  500 changes in a second are one redraw, not 500.
   *   Each thing's own fields change at once (`PlaceThings`):  only which things a list holds waits.
   * - Past `MOST_CHANGES_WAITING` different things, they're dropped, and every read of those types asks again instead.
   * - Before the next paint, in a page;  with none (node), just after.  A hidden page paints nothing:  it waits until shown.
   */
  private rowsChanged(change: PlaceRowsChange): void {
    const { type, idField, rows, removed = [] } = change
    for (const id of [...rows.map((row) => row[idField]), ...removed]) {
      if (id !== undefined) this.thingsChanging.add(`${type}\n${id as string}`)
    }
    this.changesWaiting.push(change)
    if (this.thingsChanging.size > this.folder!.MOST_CHANGES_WAITING) {
      const types = new Set(this.changesWaiting.map((each) => each.type))
      this.changesWaiting = []
      this.thingsChanging.clear()
      for (const read of this.reads.values()) if (types.has(read.Class.name)) void read.refresh()
      return
    }
    if (this.changesWaiting.length > 1) return
    const apply = () => this.applyChanges()
    if (typeof document !== "undefined" && typeof requestAnimationFrame === "function") beforeNextPaint(apply)
    else queueMicrotask(apply)
  }
  /** What's been told since the last frame, in order. */
  private changesWaiting: PlaceRowsChange[] = []
  /** The things they change, by type and id. */
  private readonly thingsChanging = new Set<string>()

  /** What's been told since the last frame, merged by type, reaches every read.  NEVER throws. */
  private applyChanges(): void {
    const changes = this.changesWaiting
    this.changesWaiting = []
    this.thingsChanging.clear()
    for (const merged of mergedChanges(changes)) {
      for (const read of this.reads.values()) {
        try {
          read.rowsChanged(merged)
        } catch (ignored) {
          console.error(`core:  couldn't show what changed in ${merged.type ?? "a place"}`, ignored)
        }
      }
    }
  }

  /** A save of this page's was confirmed:  each read of that place it works out itself, on screen, asks again once (Q5). */
  private savedHere({ placeName }: PlaceSaved): void {
    for (const read of this.reads.values()) read.afterSave(placeName)
  }

  /** `thing` left its place:  every read of its type lets it go. */
  thingRemoved(thing: Thing): void {
    for (const read of this.reads.values()) read.thingRemoved(thing)
  }

  /** `thing` is back in its place, or new there:  every read of its type that takes it shows it. */
  thingAdded(thing: Thing): void {
    for (const read of this.reads.values()) read.thingAdded(thing)
  }

  /**
   * Ask again:  every read, or every read of `Class`, or of the place `placeName`.
   * - `isStillArriving`:  what shows them says so while they're asked (`core.isStillArriving()`):  a person asked,
   *   never a background check.
   * - Resolves when they've answered;  NEVER throws.
   */
  async refresh(Class?: SavedClass, placeName?: string, { isStillArriving = false } = {}): Promise<void> {
    const reads = [...this.reads.values()].filter(
      (read) => (!Class || read.Class === Class) && (!placeName || read.Class.savedIn?.place === placeName)
    )
    await Promise.all(reads.map((read) => read.refresh({ isStillArriving })))
  }

  /**
   * Ask the server again, whatever was kept on this device:  `reload the films`, `try again`.
   * - Every read, or every read of `Class`.  Resolves when they've answered;  NEVER throws.
   * - What shows them is still arriving meanwhile (`core.isStillArriving()`):  a person asked for it.
   */
  async reload(Class?: SavedClass): Promise<void> {
    const placeName = Class?.savedIn?.place
    for (const [name, copy] of this.copies) if (!placeName || name === placeName) copy.readFromServerNext()
    await this.refresh(Class, undefined, { isStillArriving: true })
  }
}

/**
 * `changes`, told one after another, as one change per type and id field:  each row's last fields, and what was removed,
 * each in the order it came.
 * - A row told after its removal is back;  a removal after a row is gone.
 * - A row with no id is kept as it is.
 */
function mergedChanges(changes: readonly PlaceRowsChange[]): PlaceRowsChange[] {
  const byType = new Map<string, { change: PlaceRowsChange; rows: Map<string, PlaceRow | null>; loose: PlaceRow[] }>()
  for (const change of changes) {
    const key = `${change.type}\n${change.idField}`
    let merged = byType.get(key)
    if (!merged) byType.set(key, (merged = { change, rows: new Map(), loose: [] }))
    for (const row of change.rows) {
      const id = row[change.idField]
      if (id === undefined) merged.loose.push(row)
      else {
        const known = merged.rows.get(String(id as string))
        merged.rows.delete(String(id as string))
        merged.rows.set(String(id as string), { ...known, ...row })
      }
    }
    for (const id of change.removed ?? []) {
      merged.rows.delete(String(id))
      merged.rows.set(String(id), null)
    }
  }
  return [...byType.values()].map(({ change, rows, loose }) => ({
    ...change,
    rows: [...[...rows.values()].filter((row): row is PlaceRow => row !== null), ...loose],
    removed: [...rows].flatMap(([id, row]) => (row === null ? [id] : []))
  }))
}

/**
 * `person`, read by each language's word for its name:  Spanish's `el nombre de la persona` compiles to `persona.nombre`.
 * - A person is plain data with no type a compiler knows, so nothing turns the word back into `name`:  a new language adds its word
 *   (its pack's `builtInMembers.name`) to `WORDS_FOR_NAME`.
 */
function inProgramWords<Person extends PersonHere>(person: Person): Person {
  return { ...person, ...Object.fromEntries(WORDS_FOR_NAME.map((word) => [word, person.name])) }
}

/** Each language's word for a person's name, other than English's. */
const WORDS_FOR_NAME = ["nombre"]

/**
 * `details`, each collection by the name a type's `savedIn` knows it by:  a compiled object's keys are camelCase,
 * so `life forms live at "/forms"` arrives as `lifeForms`, and a type looks for `life_forms` (epic `data` P18).
 */
function withCollectionNames(details: PlaceDetails): PlaceDetails {
  const { collections, listsUnder, listsUnderPace } = details
  return {
    ...details,
    ...(collections && { collections: byCollectionNames(collections) }),
    ...(listsUnder && { listsUnder: byCollectionNames(listsUnder) }),
    ...(listsUnderPace && { listsUnderPace: byCollectionNames(listsUnderPace) })
  }
}

/** `byName`, each key a collection's name as a place calls it:  `wikiPages` => `wiki_pages`. */
function byCollectionNames<Value>(byName: Record<string, Value>): Record<string, Value> {
  const named = Object.entries(byName).map(
    ([name, value]) => [name.replace(/\p{Lu}/gu, (letter) => `_${letter.toLowerCase()}`), value] as const
  )
  return Object.fromEntries(named)
}

/** Where `Class` says it's saved:  its own line, or a parent's. */
function savedInOf(Class: SavedClass): SavedIn {
  const { savedIn } = Class
  if (!savedIn) {
    throw new TypeError(
      `core.savedThings():  ${Class.name} doesn't say where it's saved;  add "- it is saved in ..." to it`
    )
  }
  return savedIn
}

/**
 * `how`, for a read whose list is sorted or matched here, after it's read:  never `"as drawn"`, which reads only its
 * first page until it's near the view -- what's done here would be done to that page alone (epic `data-explorer` I18).
 */
function wholeUnless(how: "looks through" | "as drawn" | undefined): "looks through" | undefined {
  return how === "as drawn" ? undefined : how
}

/**
 * `Class`'s things for `query`, read as drawn, sorted here by `sortedHere` over the rows read so far:  a sort a page holds
 * that its place can't do (`core.savedThingsSortedBy()`).  Its first page, then the next as the end comes near the view;
 * held by what's reading it, as `core.savedThings()` holds its read.  - throws what the read threw
 */
function readAsDrawn(Class: SavedClass, query: ListQuery, sortedHere: readonly SortField[]): Promise<List> {
  const read = programPlaces().readOf(Class, withoutEmptySearch(query), sortedHere)
  read.changes.track()
  const answering = afterTypingPause(read, () => read.firstPage())
  read.hold(answering)
  return answering
}

/**
 * `Class`'s first `wanted` things for `query` that pass `where`, in the order its place sorts only the other way round,
 * `backwards`:  read that way from the end of its list, and turned round (`core.savedThingsSortedBy()`).  So
 * `the first 50 measurements sorted by the order`, oldest first, is the oldest 50 there are, not the newest 50 turned round.
 * - Its first page that way round is asked first, `wanted` long:  its `total`, and how many a page of it holds (a
 *   place giving at most 20 holds 20).  Holding them all already, that page is all it reads:  one request.
 * - Else its pages from the end, each that long:  the last at `total` less that, then the one before it ... until
 *   `wanted` pass, or it's at the first.  The first 50 of 23,056, 50 at a time:  two requests, the second at 23,006.
 * - The count changed while it read (a thing added, or gone):  the pages from the new end, once more.
 * - A list that doesn't count its things, or whose pages are asked for only in turn (a cursor's):  that first page
 *   turned round, as a sort done here would sort it.
 * - Each page is a read of its own, held by `owner` and followed as any read is;  the list is made from the first, so
 *   `the total` of it is the place's count of them all (`MADE_FROM_READ`).
 * - throws what a read threw;  `PlaceError` once its pages from the end are over the place's ceiling, as a `where`
 *   few pass would read every page
 */
async function readFromEnd(
  Class: SavedClass,
  query: ListQuery,
  backwards: SortField,
  wanted: number,
  where: ReadUntil<unknown>["where"] | undefined,
  owner: ReturnType<typeof getOwner>
): Promise<List> {
  const pageOf = async (page: { size: number; at?: string }) => {
    const asked = { ...query, sort: [backwards], page }
    const list = await runWithOwner(owner, () => savedMethods.savedThings(Class as never, asked))
    return { list: list as unknown as List, read: MORE_PAGES.get(list)! }
  }
  const found: Thing[] = []
  const take = async (list: List) => {
    const things = [...(list.items as Thing[])].reverse()
    for (const thing of things) {
      if (found.length >= wanted) return
      if (!where || (await where(thing, found.length, list))) found.push(thing)
    }
  }
  const first = await pageOf({ size: wanted })
  const size = first.read.firstRows.length
  let total = first.read.total
  const fromEnd = total !== undefined && !first.read.totalIsEstimate && first.read.startsAtAnyRow && size > 0
  if (!fromEnd || total! <= size) await take(first.list)
  else {
    // a `where` few pass reads back no further than a whole read would:  the place's ceiling
    const program = programPlaces()
    const { name: placeName, collection, behind: place } = program.placeFor(Class)
    const ceiling = new program.folderNow!.ReadCeiling({ placeName, collection, place }, "every page")
    for (let tries = 0; tries < 2; tries++) {
      found.length = 0
      let end = total!
      let counted: number | undefined
      while (found.length < wanted && end > 0) {
        const at = Math.max(0, end - size)
        const { list, read } = await pageOf(at ? { size: end - at, at: String(at) } : { size: end })
        ceiling.count(read.firstRows)
        counted ??= read.total
        await take(list)
        end = at
      }
      if (counted === undefined || counted === total) break
      total = counted
    }
  }
  const list = core.newScratch(List) as List
  whileReading(() => {
    list.items = found
  })
  MADE_FROM_READ.set(list, first.read)
  return list
}

/** `sort` the other way round. */
function flipped(sort: PageSort): PageSort {
  return { ...sort, descending: !sort.descending }
}

/** How long a search drawn as it's typed waits for the typing to stop before it asks its place:  a quarter second. */
export const TYPING_PAUSE_MS = 250

/** When someone last typed in a text field on this page (`hearTyping()`), as `performance.now()`;  never, -Infinity. */
let lastTypedAt = -Infinity
/** The page `hearTyping()` listens to. */
let heardIn: Document | undefined

/**
 * Hears typing in every text field on the page, once:  a text input, a textarea or rich text, through shadow roots
 * (an `input` event is composed).  A checkbox, a slider or a picker changing isn't typing.  Nothing off a page.
 */
function hearTyping(): void {
  if (typeof document === "undefined" || heardIn === document) return
  heardIn = document
  const notText =
    /^(button|checkbox|radio|range|reset|submit|color|file|image|hidden|date|datetime-local|month|time|week)$/
  document.addEventListener(
    "input",
    (event) => {
      const field = event.composedPath?.()[0] ?? event.target
      const isText =
        field instanceof HTMLTextAreaElement ||
        (field instanceof HTMLInputElement && !notText.test(field.type)) ||
        (field instanceof HTMLElement && field.isContentEditable)
      if (isText) lastTypedAt = performance.now()
    },
    { capture: true }
  )
}
/** Has someone typed in a text field in the last `TYPING_PAUSE_MS`:  are they typing now? */
function isTypingNow(): boolean {
  hearTyping()
  return performance.now() - lastTypedAt < TYPING_PAUSE_MS
}

/**
 * `reading()`, for `read`:  at once, unless it's a read no one has asked yet, drawn as someone types what it's asked
 * for:  a search, `its name includes the search`, or a filter on what they type, `its search is the search`;  then only
 * once they've stopped for `TYPING_PAUSE_MS`.
 * - Typed on meanwhile, what drew it runs again with the new text, and this one never asks:  "sweep" typed is one
 *   search, not five.  What was shown stays until the new answer lands (`core.waitedValue()`).
 * - Only in a drawing:  an action's read, and one asked before, answer as they always did.
 * - throws what `reading()` throws;  an `AbortError` for one typed past
 */
function afterTypingPause<T>(read: SavedRead, reading: () => Promise<T>): Promise<T> {
  if (!read.waitsForTyping()) return reading()
  let typedPast = false
  onCleanup(() => {
    typedPast = true
  })
  return new Promise((resolve) => setTimeout(resolve, TYPING_PAUSE_MS)).then(() => {
    if (typedPast)
      throw new DOMException(`${read.Class.name}'s search or filter changed before it was asked`, "AbortError")
    return reading()
  })
}

/** What `core.savedThings()` reads until:  the first `first` things that pass `where`. */
export type ReadUntil<T> = {
  /** How many it wants. */
  first: number
  /** The test each must pass:  a `where`'s, which may wait (a promise of its answer). */
  where: (thing: T, position: number, list: List) => unknown
}

/** One page of a `SavedRead`'s:  its things, its rows (for the ceiling), where it was read from and where the next is. */
type ReadPage = {
  /** Its rows, as things. */
  things: Thing[]
  /** What it was read with:  the page before's `nextPage`;  `undefined` for the first. */
  at: string | undefined
  /** Its rows. */
  rows: readonly unknown[]
  /** Where the next page is.  Left out:  this is the last. */
  nextPage?: string
}

/**
 * `query`, without a search for no text:  every row holds no text (`ListQuery.search`).
 * - Not a search of all of each thing (`ANY_FIELD`), which finds nothing then (`PlaceQuery.answer()`).
 */
function withoutEmptySearch(query: ListQuery): ListQuery {
  const { search } = query
  if (!search) return query
  const kept = Object.entries(search).filter(([field, text]) => field === ANY_FIELD || `${text ?? ""}`.trim() !== "")
  if (kept.length === Object.keys(search).length) return query
  const { search: _search, ...rest } = query
  return kept.length ? { ...rest, search: Object.fromEntries(kept) } : rest
}

/****************
 * ### `SavedRead`
 * One type and query read from its place, for however many computations read it.
 * - Its rows are their IDS, in order (`ids`), ONE plain string each (epic `data` J314):
 *   - what draws it follows them as a Solid store of those strings (`idsShown()`), so a row keeps its element, its focus
 *     and what's typed in it, and no thing is ever wrapped in a store's proxy (`===` holds)
 *   - each id's thing is looked up as it's drawn (`drawRow()`), from the things it holds (`thingOf`), made from the
 *     place's rows through `PlaceThings`, ONE thing per id
 *   - its pages come from ONE `pagesOf()`, the steps that feed the ids;  a drawing leaving stops them
 * - Its things are ONE scratch list, the same object for its whole life:  so what draws it keeps what it drew.
 *   - A read that only draws (`"as drawn"`) leaves the list empty until something reads its items (`wantList()`):
 *     then every row is kept, and the list holds them all.
 * - A long list that only draws keeps at most `mostRowsKept` rows' things, as pages (epic `data` P59):  a page nothing draws,
 *   far from what is, is let go (`keepWithinLimit()`), its ids kept, and read again as it's drawn (`readAgain()`).
 * - `changes` is the tracker a computation follows.
 * - Goes through `PlaceResult`, so `PlaceReads` shares its requests, and `PlaceQuery` does what the place can't.
 * - Nothing holding it, it's let go after its place's hold (`ProgramPlaces.holdUnused()`):  the things only it held go too.
 ****************/
class SavedRead {
  /** What its computations follow. */
  readonly changes = new Tracker()
  /** Its things. */
  readonly list = core.newScratch(List) as List
  /** The read itself. */
  private result: PlaceResult | undefined
  /** Under way, or done:  what a reader waits for. */
  private answered: Promise<void> | undefined
  /** Where its next page is:  only ever left for later by what only needs to draw it. */
  private nextPage: string | undefined
  /** How many pages it's read. */
  private pagesRead = 0
  /** Reads a page when something's drawn near the end of what it has, rather than every page first. */
  private readsPagesWhenDrawn = false
  /** The page it's reading now. */
  private readingPage: Promise<void> | undefined
  /** Its pages after the first, one each time it asks for the next:  `withOtherPages()`. */
  private walk: AsyncGenerator<ReadPage, void> | undefined
  /** What's holding it. */
  private holders = 0
  /** Stops asking what changed. */
  private stopPolling: (() => void) | undefined
  /** Nothing's holding it:  no request runs, and the next reader asks again.  It still hears rows, so its list stays true. */
  private isIdle = false
  /**
   * How many times it's left:  a read begun before the last time was given up on, whatever holds it now.
   * - NOT `isIdle`, which the next reader clears:  a read given up on, then asked again, isn't the first one's answer.
   */
  private timesLeft = 0
  /** What it's asking brings nobody's change:  it's asking again for what it left out, or after this page's own save. */
  private isQuiet = false
  /** When it last had an answer:  `it is fresh for 30 seconds` uses that answer as it is, with no request. */
  private answeredAt: number | undefined

  ////// Its rows, as ids (J314)
  /** Its rows' ids, in order:  the truth, read and written synchronously. */
  private ids: string[] = []
  /** The same ids for what draws it:  a Solid store of plain strings, staged as Solid's writes are. */
  private readonly shown: { ids: readonly string[] }
  /** Writes `shown`. */
  private readonly setShown: (write: (draft: { ids: readonly string[] }) => void) => void
  /** Each row's thing it holds, by id:  a page let go holds none. */
  private readonly thingOf = new Map<string, Thing>()
  /** Its pages, in order, each with its rows' ids, and where it was read from. */
  private heldPages: HeldPage[] = []
  /** Each id's page. */
  private readonly pageOfId = new Map<string, HeldPage>()
  /** How many drawings show each id now. */
  private readonly drawnNow = new Map<string, number>()
  /** Each id drawn while its page was let go:  told as it's read again. */
  private readonly missing = new Map<string, Tracker>()
  /** Something read its list's items, not only drew it:  it keeps every row, and the list holds them. */
  private isListWanted = false
  /** It's writing its own list, which reads the list's items:  that isn't wanting them. */
  private isWritingList = false
  /** Stops the pages it's reading again:  aborted as it leaves. */
  private readingAgain = new AbortController()

  constructor(
    private readonly program: ProgramPlaces,
    readonly Class: SavedClass,
    private readonly query: ListQuery,
    /** Its key among the program's reads:  `ProgramPlaces.readOf()`. */
    readonly key: string,
    /** Sorted here, over the rows it's read, not by its place:  `ProgramPlaces.readOf()`'s `sortedHere`. */
    private readonly sortedHere: readonly SortField[] = []
  ) {
    MORE_PAGES.set(this.list, this)
    const [shown, setShown] = createStore<{ ids: readonly string[] }>({ ids: [] })
    this.shown = shown
    this.setShown = setShown as never
    this.watchListItems()
    // so a table of it has its columns before it has a row
    this.isWritingList = true
    try {
      nameTableColumns(this.list, Class)
    } finally {
      this.isWritingList = false
    }
  }

  /**
   * This read, in another order, by the field a table's column is named for:  asked of the place, which sorts every
   * page, not only those drawn (epic `data` T80).
   * - `undefined` when no field of its type goes by that name:  a worked-out column has nothing to ask for.
   * - Resolves once it has its first page.
   * - throws what the read threw
   */
  sortedAtPlace(column: string | undefined, descending: boolean): Promise<List> | undefined {
    const field = column === undefined ? undefined : this.fieldNamed(column)
    if (field === undefined) return undefined
    const read = this.program.readOf(this.Class, { ...this.query, sort: [{ field, descending }] })
    const answering = read.firstPage()
    read.hold(answering)
    return answering
  }

  /** The declared field a column is named for, however its words are spelled:  `Release Date` => `releaseDate`. */
  private fieldNamed(column: string): string | undefined {
    const words = wordsOfName(column)
    for (let schema = schemaOf(this.Class) as ReturnType<typeof schemaOf> | undefined; schema; schema = schema.parent) {
      for (const name of schema.declared.keys()) if (wordsOfName(name) === words) return name
    }
    return undefined
  }

  /** Is there another page it hasn't read? */
  get hasMorePages(): boolean {
    return this.nextPage !== undefined
  }

  /** Read the next page, for what's drawing it:  its things join the list.  NEVER rejects:  the next time it's near the view asks again. */
  readNextPage(): Promise<void> {
    return (this.readingPage ??= this.readPage()
      .catch((ignored) => console.error(`core.drawRead():  couldn't read the next page of ${this.Class.name}`, ignored))
      .finally(() => {
        this.readingPage = undefined
      }))
  }

  /**
   * The next page's things join the list, each once:  a thing already in it (announced, then on that page) stays where it is
   * (epic `data` I152).  - throws what the read threw
   */
  private async readPage(): Promise<void> {
    const known = new Set(this.ids)
    const things = await this.pagesAfter(this.pagesRead + 1)
    const added = things.filter((thing) => !known.has(this.keyOf(thing)))
    // a sort done here puts the whole list in order again;  else the page's rows go at its end, as they came
    if (!this.comesInOrderNow()) {
      this.fill(this.inOrder([...this.keptThingsInOrder(), ...added]), { keepsPages: true })
      return
    }
    this.ids.push(...added.map((thing) => this.keyOf(thing)))
    if (this.isListWanted || !this.readsPagesWhenDrawn) this.writeList(this.keptThingsInOrder())
    this.writeShown()
    this.changes.changed()
    this.keepWithinLimit()
  }

  /** Does what it holds stay in order as pages are added:  no sort, or one its place did?  Never one done here. */
  private comesInOrderNow(): boolean {
    return !this.sortedHere.length && (!this.query.sort?.length || !!this.result?.handled?.sort)
  }

  /**
   * Should it wait for typing to stop before it's asked (`afterTypingPause()`)?  One never asked before, read by a
   * drawing, that's a search, or is asked for as someone types (`isTypingNow()`):  a filter by what's typed is drawn
   * again at every key as a search is, so it waits as one does.
   */
  waitsForTyping(): boolean {
    if (this.answered || this.result || !getOwner()) return false
    return !!this.query.search || isTypingNow()
  }

  /** Is a read of it under way, or has it its answer, with someone holding it? */
  get isGoing(): boolean {
    return !this.isIdle && !!this.answered
  }

  /** Is anything holding it now:  a computation drawing it, or an action waiting for it? */
  get isHeld(): boolean {
    return this.holders > 0
  }

  /** Has it left, with nothing holding it:  what its place's hold lets go of. */
  get isUnused(): boolean {
    return this.isIdle && this.holders <= 0
  }

  /**
   * Its list, once it has an answer that wasn't given up on.
   * - Rejects with an `AbortError` when it left while this waited:  nothing's learned from that.
   * - throws what the read threw
   */
  async answerNotGivenUp(): Promise<List> {
    const timesLeft = this.timesLeft
    try {
      const list = await this.answer()
      if (this.timesLeft === timesLeft) return list
    } catch (error) {
      if (this.timesLeft === timesLeft) throw error
    }
    throw new DOMException(`Nobody was waiting for ${this.Class.name} any more`, "AbortError")
  }

  /** Hold it until the computation running now is disposed;  with none running, until `answering`, its answer unless it says. */
  hold(answering?: Promise<unknown>): void {
    if (!getOwner()) {
      this.holders++
      const letGo = () => this.letGo()
      void (answering ?? this.answer()).then(letGo, letGo)
      return
    }
    this.holders++
    this.drawnBy++
    onCleanup(() => {
      this.drawnBy--
      this.letGo()
    })
  }

  /**
   * What reads it, for following its place (`PlaceThings.thingsFrom()`'s `reader`):  itself while a computation holds it,
   * so it stops following once none does (epic `data` I150);  else nothing, as an action's things go on hearing changes.
   */
  private get reader(): object | undefined {
    return this.drawnBy > 0 ? this : undefined
  }
  /** How many computations hold it:  `hold()` inside one. */
  private drawnBy = 0

  /**
   * Read it now, as the program starts, and hold it for as long as it runs:  a collection read on startup
   * (`PlaceDetails.readOnStartup`).  NEVER throws:  a draw that reads it says what went wrong.
   */
  keepFromStartup(): void {
    this.holders++
    this.firstPage().catch((ignored) =>
      console.error(`core.place():  couldn't read ${this.Class.name} on startup`, ignored)
    )
  }

  /** It was asked with some fields left out, and something read another:  ask again for the whole thing.  NEVER throws. */
  async askWhole(): Promise<void> {
    const old = this.result
    this.stopPolling?.()
    this.result = undefined
    this.answered = undefined
    this.isQuiet = true
    try {
      await this.answer()
    } catch (ignored) {
      // what's showing stays, and the next read says what's wrong
    } finally {
      this.isQuiet = false
      old?.leave()
    }
  }

  /** One less is holding it:  with none, soon, it leaves, so a computation running again keeps it. */
  private letGo(): void {
    this.holders--
    queueMicrotask(() => {
      if (this.holders <= 0) this.leave()
    })
  }

  /**
   * Nothing shows it any more:  it stops reading.  The last reader of a request aborts it.
   * - Its place's hold starts:  coming back before it passes finds it as it was;  after, it's let go.
   */
  private leave(): void {
    if (this.isIdle) return
    this.isIdle = true
    this.timesLeft++
    this.stopPolling?.()
    this.stopPages()
    this.readingAgain.abort()
    this.readingAgain = new AbortController()
    this.program.letGoOf(this)
    this.result?.leave()
    this.answered = undefined
    this.program.holdUnused(this)
  }

  /**
   * Something reads it again, after it left, before its hold passed:  its hold ends.
   * - Within its place's `it is fresh for ...`, what it had is the answer, with no request, and it's checked again as its
   *   line says;  else its place is asked again, as a first read is, what it had showing meanwhile.
   * - A read whose last answer failed starts again, as a first one does.
   */
  private comeBack(): void {
    if (!this.isIdle) return
    this.isIdle = false
    this.program.useAgain(this)
    if (!this.result || this.result.contents === undefined || this.answeredAt === undefined) return
    if (Date.now() - this.answeredAt >= this.program.freshFor(this.Class, this.query)) return
    this.answered = Promise.resolve()
    this.startPolling()
  }

  /** Its list, once it has an answer:  every page of it.  - throws what the read threw */
  async answer(): Promise<List> {
    this.comeBack()
    this.wantList()
    await (this.answered ??= this.start())
    if (this.nextPage !== undefined) await this.readTheRest()
    return this.list
  }

  /**
   * How many the whole query matches, as the place counted it, once it's answered:  `undefined` when it didn't say,
   * or left part of the query to the engine.
   * - It may be an estimate:  `totalIsEstimate`, and `lastPage` says where to count exactly.
   */
  get total(): number | undefined {
    return this.result?.total
  }

  /** `total` is an estimate, from a count of pages:  `ListAnswer.totalIsEstimate`. */
  get totalIsEstimate(): boolean {
    return !!this.result?.totalIsEstimate
  }

  /** Where the last page is, beside an estimate:  `ListAnswer.lastPage`. */
  get lastPage(): ListAnswer["lastPage"] {
    return this.result?.lastPage
  }

  /** Its rows can be asked for from any row on, once it's answered:  `ListAnswer.startsAtAnyRow`. */
  get startsAtAnyRow(): boolean {
    return !!this.result?.startsAtAnyRow
  }

  /** Its first page's rows, once it's answered:  as many as the place gives at a time, asked for that many. */
  get firstRows(): readonly PlaceRow[] {
    return this.result?.contents ?? []
  }

  /**
   * Its list, once it has its first page:  what only needs to draw it.
   * - The rest is read as it's drawn (`readNextPage()`), unless it has to be in order, here, first.
   * - throws what the read threw
   */
  async firstPage(): Promise<List> {
    this.comeBack()
    // a sort its place does itself comes a page at a time, in order:  only one it can't do reads every page first
    if (!this.answered && this.query.sort?.length) await this.program.load()
    if (!this.answered && this.comesInOrder()) this.readsPagesWhenDrawn = true
    await (this.answered ??= this.start())
    return this.list
  }

  /** Do its pages come in the order it asks for:  no sort, or one its place does itself?  - Call after `load()`. */
  private comesInOrder(): boolean {
    const { sort } = this.query
    return !sort?.length || this.program.sortsItself(this.Class, sort)
  }

  /**
   * The first `until.first` of its things that pass `until.where`, as a list of their own, once it has them:
   * it reads page by page, checking each, and stops as soon as it has that many, or has no more pages.
   * - In order first:  a sort it has to do here reads every page anyway (`firstPage()`).
   * - It keeps every row it reads:  its list is wanted.
   * - throws what the read threw
   */
  async firstPassing({ first, where }: ReadUntil<unknown>): Promise<List> {
    this.wantList()
    await this.firstPage()
    // a `where` that waits (`its job's name is ...`) answers a promise:  each answer waited for, in turn, as
    // `core.filterInTurn()` does, and no more asked once there are enough
    const passing = async (): Promise<Thing[]> => {
      const things = this.keptThingsInOrder()
      const found: Thing[] = []
      for (let at = 0; at < things.length && found.length < first; at++) {
        if (await where(things[at], at, this.list)) found.push(things[at]!)
      }
      return found
    }
    let found = await passing()
    while (found.length < first && this.nextPage !== undefined && this.walk) {
      await (this.readingPage ??= this.readPage().finally(() => {
        this.readingPage = undefined
      }))
      found = await passing()
    }
    const list = core.newScratch(List) as List
    whileReading(() => {
      list.items = found
    })
    MADE_FROM_READ.set(list, this)
    return list
  }

  /** Every page it hasn't read yet. */
  private async readTheRest(): Promise<void> {
    this.readsPagesWhenDrawn = false
    await this.readingPage
    // stopped (it left):  the next reader reads again from the first page
    while (this.nextPage !== undefined && this.walk) await this.readPage()
  }

  /**
   * Read it for the first time.
   * - It checks again as its line says (`startPolling()`) whether this read is answered or fails:  a place that
   *   failed (a server not up yet) is asked again, and what's drawn shows it once it answers (`refresh()`).
   * - throws what the read threw
   */
  private async start(): Promise<void> {
    const timesLeft = this.timesLeft
    await this.program.load()
    const { query, Class } = this
    const result = (this.result ??= this.program.newResult(Class, query))
    try {
      await (result.contents ? result.reload() : result.load())
      // given up on while it waited:  what came is a read cut short, even if a newer reader holds it now
      if (this.timesLeft !== timesLeft) return
      this.fill(this.inOrder(await this.withOtherPages(result, this.readsPagesWhenDrawn ? 1 : Infinity)))
      this.answeredAt = Date.now()
    } finally {
      if (this.timesLeft === timesLeft) this.startPolling()
    }
  }

  /**
   * `result`'s rows, and its later pages' up to `pages`:  `every recipe` means every one of them, unless the query says how many,
   * or what's reading it only draws it, and asks for the next when it's needed.
   * - Its later pages come from ONE `pagesOf()` (`spell/places`), made again with each first page:  so the place's
   *   pages are read in turn, the next only when it's asked for, and stopping it stops the page in flight (`leave()`).
   * - Every page counts against the place's ceiling, the first too (epic `data` I11).
   * - SIDE EFFECT:  its pages start again from this one (`heldPages`).
   */
  private async withOtherPages(result: PlaceResult, pages: number): Promise<Thing[]> {
    this.program.noteUnclearNumbers(this.Class, result)
    this.stopPages()
    const folder = this.program.folderNow!
    const { placeName, collection, place } = result
    const ceiling = new folder.ReadCeiling({ placeName, collection, place }, "every page")
    ceiling.count(result.contents ?? [])
    const things = this.program.thingsOf(result, { quietly: this.isQuiet, reader: this.reader })
    this.heldPages = []
    this.pageOfId.clear()
    this.notePage(this.query.page?.at, things)
    this.nextPage = this.query.page?.size === undefined ? result.nextPage : undefined
    this.pagesRead = 1
    if (this.nextPage !== undefined) {
      this.walk = folder.pagesOf((at, signal) => this.pageAt(at, signal), { after: this.nextPage, ceiling })
    }
    things.push(...(await this.pagesAfter(pages)))
    return things
  }

  /** The page of its read at `at` (the first, `undefined`), as things.  - throws what the read threw, or `signal`'s reason */
  private async pageAt(at: string | undefined, signal: AbortSignal): Promise<ReadPage> {
    const more = this.program.newResult(this.Class, at === undefined ? this.query : { ...this.query, page: { at } })
    const leave = () => more.leave()
    signal.addEventListener("abort", leave, { once: true })
    try {
      await more.load()
      signal.throwIfAborted()
      const { nextPage, contents: rows = [] } = more
      return {
        things: this.program.thingsOf(more, { quietly: this.isQuiet, reader: this.reader }),
        rows,
        at,
        ...(nextPage !== undefined && { nextPage })
      }
    } finally {
      signal.removeEventListener("abort", leave)
      more.leave()
    }
  }

  /** The things on the pages after what it's read, up to `pages` in all:  each the next of its `pagesOf()`. */
  private async pagesAfter(pages: number): Promise<Thing[]> {
    const things: Thing[] = []
    const reading = this.walk
    while (reading && this.nextPage !== undefined && this.pagesRead < pages) {
      let step: IteratorResult<ReadPage, void>
      try {
        step = await reading.next()
      } catch (error) {
        // stopped while it read (it left, or a newer first page started another walk):  nothing went wrong
        if (reading !== this.walk) break
        throw error
      }
      // a newer first page started another walk while this one waited:  what it read belongs to that one
      if (reading !== this.walk) break
      const { done, value } = step
      if (done) {
        this.nextPage = undefined
        break
      }
      this.notePage(value.at, value.things)
      things.push(...value.things)
      this.nextPage = value.nextPage
      this.pagesRead++
    }
    return things
  }

  /** Stop reading its pages:  the one in flight is aborted, and no more are asked.  NEVER throws. */
  private stopPages(): void {
    const { walk } = this
    this.walk = undefined
    walk?.return().catch(() => {})
  }

  /**
   * Ask the place what changed, as often as its line says:  every so many seconds, or once a day at a time.
   * - Its list's own line first, then its place's (`paceOf()`):  `it never changes` is never asked again.
   * - Never more often than the place takes (`checkedAtMostEvery`, epic `atmosphere` P1):  its line says so too.
   * - Never for a place that pushes (a room, a folder watched on the page's live socket), once it's answered:  it's
   *   followed instead (I149).  A first read that failed is still asked again, as nothing tells of it coming back.
   */
  private startPolling(): void {
    const { checkedEvery, checkedAt } = this.program.paceOf(this.Class, this.query)
    // under node, asking again would keep the program running;  what's followed by a link shows what its list says
    if (!checkedEvery || typeof document === "undefined" || this.query.ids) return
    const { checkedAtMostEvery = 0, live } = this.program.placeFor(this.Class).behind.describe()
    // a place that pushes says what changed itself, once it's answered:  asking again buys nothing (epic `data` I149, P60)
    if (live === "push" && this.answeredAt !== undefined) return
    this.stopPolling?.()
    this.stopPolling = pollWhileVisible(Math.max(checkedEvery, checkedAtMostEvery), () => this.refresh(), {
      ...(checkedAt && { at: checkedAt })
    })
  }

  ////// Its rows, as ids

  /** The id it knows `thing` by:  its place's, else one of its own for a row with none. */
  private keyOf(thing: Thing): string {
    const id = this.program.idOf(thing)
    if (id !== undefined) return id
    let key = UNNAMED_ROWS.get(thing)
    if (key === undefined) UNNAMED_ROWS.set(thing, (key = `~${++unnamedRows}`))
    return key
  }

  /** Its ids, for what draws it:  read from its Solid store, so a drawing follows them. */
  idsShown(): readonly string[] {
    return this.shown.ids
  }

  /** Does it hold the thing of row `id` now? */
  holdsId(id: string): boolean {
    return this.thingOf.has(id)
  }

  /** Is `thing` one of the rows it holds now? */
  holdsThing(thing: Thing): boolean {
    return this.thingOf.get(this.keyOf(thing)) === thing
  }

  /** Each row's id it holds a thing for now:  what's let go with it. */
  heldIds(): string[] {
    return [...this.thingOf.keys()]
  }

  /** The things it holds, in order:  those of a page let go are left out. */
  private keptThingsInOrder(): Thing[] {
    return this.ids.flatMap((id) => this.thingOf.get(id) ?? [])
  }

  /** `things` came on one page, read from `at`:  its rows join its pages. */
  private notePage(at: string | undefined, things: readonly Thing[]): void {
    const page: HeldPage = { at, ids: [], isKept: true }
    for (const thing of things) {
      const id = this.keyOf(thing)
      // already on a page:  announced, then on this one too (epic `data` I152)
      if (this.pageOfId.has(id)) continue
      page.ids.push(id)
      this.pageOfId.set(id, page)
      this.thingOf.set(id, thing)
    }
    this.heldPages.push(page)
  }

  /**
   * The list is now `things`, and whoever follows it looks again.
   * - `keepsPages`:  they're the pages it holds, with the next one's added;  else its pages are those `withOtherPages()`
   *   just noted, or, for what's told after a read, the last of them takes what's new.
   */
  private fill(things: Thing[], { keepsPages = false }: { keepsPages?: boolean } = {}): void {
    const ids = things.map((thing) => this.keyOf(thing))
    const isNow = new Set(ids)
    for (const thing of things) {
      const id = this.keyOf(thing)
      this.thingOf.set(id, thing)
      if (this.pageOfId.has(id)) continue
      // told after the read:  it joins the last page, which is kept
      const last = this.heldPages.at(-1) ?? (this.heldPages[0] = { at: this.query.page?.at, ids: [], isKept: true })
      last.ids.push(id)
      this.pageOfId.set(id, last)
    }
    // what left, and still held by a page let go:  its id goes too
    for (const id of this.ids) {
      if (isNow.has(id) || keepsPages) continue
      this.dropId(id)
    }
    // ids kept for pages let go stay, where they were
    this.ids = keepsPages ? this.withLetGoIds(ids) : ids
    this.writeList(things)
    this.writeShown()
    this.changes.changed()
    this.keepWithinLimit()
    // a link's own read:  what it found, which what follows the link reads
    const { ids: asked, ...rest } = this.query
    if (asked?.length === 1 && !Object.keys(rest).length) this.program.linkAnswered(this.Class, asked[0]!, things[0])
  }

  /** `ids`, with the ids of each page let go put back where their page is. */
  private withLetGoIds(ids: readonly string[]): string[] {
    if (this.heldPages.every((page) => page.isKept)) return [...ids]
    const now = new Set(ids)
    return this.heldPages.flatMap((page) => (page.isKept ? page.ids.filter((id) => now.has(id)) : page.ids))
  }

  /** `id` is no longer its row:  forgotten, and its thing let go if nothing else holds it. */
  private dropId(id: string): void {
    const page = this.pageOfId.get(id)
    if (page) page.ids.splice(page.ids.indexOf(id), 1)
    this.pageOfId.delete(id)
    this.thingOf.delete(id)
  }

  /** Its list holds `things`, if something wants its items, or it's read whole;  else it waits until it's wanted. */
  private writeList(things: Thing[]): void {
    if (!this.isListWanted && this.readsPagesWhenDrawn) return
    this.isWritingList = true
    try {
      untrackReads(() => {
        whileReading(() => {
          this.list.items = things
        })
      })
    } finally {
      this.isWritingList = false
    }
  }

  /**
   * Its ids reach what draws it:  at once, or, inside a computation (where Solid refuses a write), just after.
   * - Always what it holds now, so a later write never loses to an earlier one.
   * - Written into the store's list in place, each id only where it differs:  a list read again (every 30 seconds, as
   *   a page refreshes) re-runs only what reads a place that moved, not every reader of the list (Solid's
   *   IMMUTABLE_UPDATE_IN_STORE:  a fresh array for 20 ids of which 20 were the same).
   */
  private writeShown(): void {
    const write = () =>
      this.setShown((draft) => {
        const ids = draft.ids as string[]
        const now = this.ids
        now.forEach((id, at) => {
          if (ids[at] !== id) ids[at] = id
        })
        if (ids.length > now.length) ids.splice(now.length)
      })
    if (getOwner()) queueMicrotask(write)
    else write()
  }

  /** SIDE EFFECT:  its list's `items` wants them (`wantList()`) as they're read, but for its own writes. */
  private watchListItems(): void {
    let owner: object | null = this.list
    let descriptor: PropertyDescriptor | undefined
    while (owner && !(descriptor = Object.getOwnPropertyDescriptor(owner, "items"))?.get) {
      owner = Object.getPrototypeOf(owner) as object | null
    }
    if (!descriptor?.get) return
    const { get, set } = descriptor
    const list = this.list
    Object.defineProperty(list, "items", {
      configurable: true,
      enumerable: descriptor.enumerable ?? false,
      get: () => {
        if (!this.isWritingList) this.wantList()
        return get.call(list) as unknown
      },
      set: (items: unknown) => {
        set?.call(list, items)
      }
    })
  }

  /**
   * Something reads its list's items, not only draws them:  from now on it keeps every row, and its list holds them.
   * - A page let go is read again;  until it's back, the list holds what's kept.
   */
  private wantList(): void {
    if (this.isListWanted) return
    this.isListWanted = true
    this.writeList(this.keptThingsInOrder())
    for (const page of this.heldPages) if (!page.isKept) void this.readAgain(page)
  }

  /** `id` is drawn once more (`+1`), or once less (`-1`). */
  private noteDrawn(id: string, by: 1 | -1): void {
    const count = (this.drawnNow.get(id) ?? 0) + by
    if (count > 0) this.drawnNow.set(id, count)
    else this.drawnNow.delete(id)
  }

  /**
   * What draws the row `id`:  `draw` with its thing, at once when it's held, else once its page is read again.
   * - Call inside the row's drawing:  it counts as drawn until that's disposed, so its page is never let go meanwhile.
   */
  drawRow(id: string, draw: (thing: Thing) => JSX.Element): JSX.Element {
    this.noteDrawn(id, 1)
    onCleanup(() => this.noteDrawn(id, -1))
    const held = this.thingOf.get(id)
    if (held) return draw(held)
    const thing = createMemo(() => this.thingNow(id))
    return (() => {
      const now = thing()
      return now ? untrack(() => draw(now)) : waitingLoader()
    }) as unknown as JSX.Element
  }

  /** The thing of row `id`, followed:  `undefined` while its page is read again, which this asks for. */
  private thingNow(id: string): Thing | undefined {
    let told = this.missing.get(id)
    if (!told) this.missing.set(id, (told = new Tracker()))
    told.track()
    const thing = this.thingOf.get(id)
    if (thing) return thing
    const page = this.pageOfId.get(id)
    // asked just after:  a drawing is no place to start a read
    if (page) queueMicrotask(() => void this.readAgain(page))
    return undefined
  }

  /**
   * At most `mostRowsKept` rows' things for a read that only draws:  past that, the pages nothing draws, farthest from
   * what's drawn first, are let go, their ids kept.  NEVER throws.
   */
  private keepWithinLimit(): void {
    // sorted here, its rows aren't in their pages' order:  a page let go couldn't come back where it was
    if (this.isListWanted || !this.readsPagesWhenDrawn || this.sortedHere.length) return
    const most = this.program.mostRowsKept()
    let kept = this.heldPages.reduce((count, page) => count + (page.isKept ? page.ids.length : 0), 0)
    if (kept <= most) return
    const isDrawn = (page: HeldPage) => page.ids.some((id) => this.drawnNow.has(id))
    const drawn = this.heldPages.flatMap((page, at) => (isDrawn(page) ? [at] : []))
    const near = drawn.length ? drawn : [this.heldPages.length - 1]
    const distance = (at: number) => Math.min(...near.map((each) => Math.abs(each - at)))
    const farthestFirst = this.heldPages
      .map((page, at) => ({ page, at }))
      .filter(({ page }) => page.isKept && !isDrawn(page))
      .sort((one, other) => distance(other.at) - distance(one.at))
    for (const { page } of farthestFirst) {
      if (kept <= most) break
      kept -= page.ids.length
      this.letPageGo(page)
    }
  }

  /** `page` is let go:  its ids stay, its things go, each let go by the program unless another read holds it. */
  private letPageGo(page: HeldPage): void {
    page.isKept = false
    for (const id of page.ids) {
      this.thingOf.delete(id)
      this.program.letGoIfUnread(this, id)
    }
  }

  /**
   * Read `page` again, as one of its rows is drawn:  its things are held again, and whatever was waiting draws.
   * - A row its place no longer has on that page goes from the list.
   * - NEVER rejects:  a failure is said, and the next draw asks again.
   */
  private async readAgain(page: HeldPage): Promise<void> {
    if (page.isKept || page.reading) return
    const { signal } = this.readingAgain
    page.reading = true
    try {
      const { things } = await this.pageAt(page.at, signal)
      if (signal.aborted || page.isKept) return
      const came = new Map(things.map((thing) => [this.keyOf(thing), thing]))
      const gone = page.ids.filter((id) => !came.has(id))
      for (const id of page.ids) {
        const thing = came.get(id)
        if (thing) this.thingOf.set(id, thing)
      }
      page.isKept = true
      for (const id of gone) this.dropId(id)
      if (gone.length) this.ids = this.ids.filter((id) => this.pageOfId.has(id))
      if (this.isListWanted) this.writeList(this.keptThingsInOrder())
      if (gone.length) this.writeShown()
      for (const id of page.ids) this.missing.get(id)?.changed()
      this.changes.changed()
      this.keepWithinLimit()
    } catch (error) {
      if (!signal.aborted) console.error(`core.drawRead():  couldn't read a page of ${this.Class.name} again`, error)
    } finally {
      page.reading = false
    }
  }

  ////// What changed

  /**
   * A save to `placeName`, from this page, was confirmed:  a list its place works out itself (a filter, a search or a sort it
   * did, `isWorkedOut()`) asks again once, as only the place can say where the save moves it (epic `data` P51, Q5).
   * - Only while something shows it:  one nobody holds reads again when it's next held, as any does (`start()`).
   * - Saves in the same moment ask once.
   * - What it brings is this page's own doing, never someone else's change.
   */
  afterSave(placeName: string): void {
    if (this.isIdle || !this.isHeld || this.isRefreshingAfterSave || !this.result) return
    const folder = this.program.folderNow
    if (!folder?.isWorkedOut(this.result.handled) || this.program.placeFor(this.Class).name !== placeName) return
    this.isRefreshingAfterSave = true
    setTimeout(() => {
      this.isRefreshingAfterSave = false
      void this.refresh({ isOwnSave: true })
    }, 0)
  }
  /** A save's asking again is on its way:  `afterSave()`. */
  private isRefreshingAfterSave = false

  /**
   * Ask again.
   * - What failed tries again;  what's showing stays until the answer.
   * - `isOwnSave`:  asked because of this page's own save, so what came or went is nobody else's doing.
   * - `isStillArriving`:  a person asked (`reload the books`), so what shows it is still arriving until the answer
   *   (`core.isStillArriving()`):  it tells its readers at once, and each one's next read waits for this answer, its old
   *   one showing meanwhile.  A background check (a poll, a save's) is quiet.
   * - NEVER throws.
   */
  async refresh({
    isOwnSave = false,
    isStillArriving = false
  }: { isOwnSave?: boolean; isStillArriving?: boolean } = {}): Promise<void> {
    const { result } = this
    if (!result) {
      // the first read failed:  a new one
      this.answered = undefined
      this.changes.changed()
      return
    }
    if (isOwnSave) this.isQuiet = true
    try {
      const answered = (this.answered = result.reload().then(() => undefined))
      if (isStillArriving) this.changes.changed()
      await answered
      const before = new Set(this.keptThingsInOrder())
      const pages = this.readsPagesWhenDrawn ? this.pagesRead : Infinity
      const things = this.inOrder(await this.withOtherPages(result, pages))
      if (!isOwnSave) this.noteJoinedAndLeft(before, things)
      this.fill(things)
      this.answeredAt = Date.now()
    } catch (ignored) {
      // what's showing stays, on a read that had an answer;  with none, the next read says what's wrong
      if (!this.ids.length) this.changes.changed()
      else this.answered = Promise.resolve()
    } finally {
      if (isOwnSave) this.isQuiet = false
    }
  }

  /**
   * Asking again found these came or went, so someone else added or removed them.
   * - Only a read of all of them:  a filtered one's things come and go as their fields do.
   */
  private noteJoinedAndLeft(before: ReadonlySet<Thing>, things: readonly Thing[]): void {
    const { filter, page } = this.query
    if (filter || page) return
    const after = new Set(things)
    for (const thing of things) if (!before.has(thing)) this.program.noteChangedElsewhere(thing, "added")
    for (const thing of before) if (!after.has(thing)) this.program.noteChangedElsewhere(thing, "removed")
  }

  /**
   * - throws `PlaceError` "over the ceiling" when what a `where` has to look through here is more than the place says it should be:
   *   filtering a 2 GB file in the browser looks exactly like asking a server.
   */
  checkCeiling(): void {
    const { name, behind } = this.program.placeFor(this.Class)
    const folder = this.program.folderNow!
    const { rows } = { ...folder.DEFAULT_CEILING, ...behind.describe().ceiling }
    if (this.ids.length <= rows) return
    throw new folder.PlaceError(
      `"${placeNameOf(name).replace(/_/g, " ")}" has more than ${rows} of these to look through here;  say what you want in a way it can answer`,
      {
        cause: { kind: "over the ceiling" }
      }
    )
  }

  /**
   * Does `fields` belong in this read?  Its filter, its search and its ids say:  a filter it can't see goes on the list after it.
   * - A field a row doesn't name can't say no:  a thing known already stays, until a row says it no longer fits.
   * - A list under one thing (`ListQuery.under`, a post's comments) takes only what it was answered with:
   *   nothing says which thing a new one is under, so it joins none of them (epic `data` P30).
   * - A list of chosen ids takes only those;  a search, only a row holding its text, as the place's own search finds it
   *   (`rowsHolding()`), so someone else's change lands only where it belongs (epic `data` I151).
   */
  private takes(fields: PlaceRow, { id, isKnown = false }: { id?: unknown; isKnown?: boolean } = {}): boolean {
    const { under, ids, search, filter = {} } = this.query
    if (under !== undefined && !isKnown) return false
    if (ids && !ids.includes(String(id as string | number))) return false
    const folder = this.program.folderNow
    if (search && !isKnown && folder && !folder.rowsHolding([fields], search).length) return false
    // as the place's own filter does:  a sheet's "true" is yes, its empty cell no (`holdsFilterValue()`)
    const holds = folder?.holdsFilterValue ?? ((held: unknown, value: unknown) => held === value)
    return Object.entries(filter).every(
      ([field, value]) => holds(fields[field], value) || (isKnown && !(field in fields))
    )
  }

  /**
   * Rows changed under it:  new ones join, removed ones go, one that no longer fits its filter goes, and whoever follows
   * looks again.
   * - A row of a page let go, not held now, is left as it is:  its page is read again when it's drawn.
   */
  rowsChanged({ type, rows, removed = [], idField }: PlaceRowsChange): void {
    if (type !== this.Class.name) return
    const gone = new Set(removed.map(String))
    const kept = this.keptThingsInOrder().filter((thing) => !gone.has(this.keyOf(thing)))
    const known = new Set(kept)
    const left = new Set<Thing>()
    for (const row of rows) {
      if (row[idField] === undefined) continue
      const id = String(row[idField] as string | number)
      const isKnown = this.pageOfId.has(id)
      if (!this.takes(row, { id: row[idField], isKnown })) {
        const thing = this.thingOf.get(id)
        if (thing) left.add(thing)
        continue
      }
      if (isKnown && !this.thingOf.has(id)) continue
      const thing = this.program.thingForRow(this.Class, row, idField)
      if (!known.has(thing)) kept.push(thing)
    }
    for (const id of gone) if (!this.thingOf.has(id) && this.pageOfId.has(id)) this.dropId(id)
    for (const thing of left) this.dropId(this.keyOf(thing))
    this.fill(this.inOrder(kept.filter((thing) => !left.has(thing))), { keepsPages: true })
  }

  /** `thing` left its place. */
  thingRemoved(thing: Thing): void {
    const id = this.keyOf(thing)
    if (this.thingOf.get(id) !== thing) return
    this.dropId(id)
    this.fill(this.keptThingsInOrder(), { keepsPages: true })
  }

  /** `thing` is new in its place, or back:  it joins if it's of this type, and its filter takes it. */
  thingAdded(thing: Thing): void {
    if (!(thing instanceof this.Class) || this.thingOf.get(this.keyOf(thing)) === thing) return
    const fields = thing as unknown as PlaceRow
    if (!this.takes(fields, { id: thing.id })) return
    this.fill(this.inOrder([...this.keptThingsInOrder(), thing]), { keepsPages: true })
  }

  /** `things`, in the order the query asks for, or the one it sorts here (`sortedHere`). */
  private inOrder(things: Thing[]): Thing[] {
    const { page } = this.query
    const sort = this.sortedHere.length ? this.sortedHere : this.result?.handled?.sort ? [] : (this.query.sort ?? [])
    if (!sort.length) return things.slice(0, page?.size)
    const fieldOf = (thing: Thing, field: string) => (thing as unknown as PlaceRow)[field]
    return [...things]
      .sort((one, other) => {
        for (const { field, descending } of sort) {
          const order = compareSortKeys(fieldOf(one, field), fieldOf(other, field))
          if (order) return descending ? -order : order
        }
        return 0
      })
      .slice(0, page?.size)
  }
}

/** One page of a `SavedRead`'s rows:  where it was read from, and its rows' ids. */
type HeldPage = {
  /** What it was read with:  the page before's `nextPage`;  `undefined` for the first. */
  at: string | undefined
  /** Its rows' ids, in order. */
  ids: string[]
  /** Its rows' things are held;  no:  it was let go, and is read again when one is drawn. */
  isKept: boolean
  /** It's being read again now. */
  reading?: boolean
}

/** The id each row with none of its own goes by in a read, `~1`:  the place gave it no id. */
const UNNAMED_ROWS = new WeakMap<Thing, string>()
/** How many rows with no id have been named so far. */
let unnamedRows = 0

/** `core`'s methods for what's saved in a place. */
export const savedMethods = defineCoreModule({
  /** A mark of the program running, for a room:  `RunAppOptions.programVersion`.  `undefined`:  nobody's asked to reload. */
  _programVersion: undefined as string | undefined,

  /**
   * `thing` is a place of the running program, and `details` what its lines say:  what `x is a web server at "..."` compiles to.
   * - Nothing reaches the place until something's read or written.
   * - Returns `thing`.
   */
  place<T extends Place>(thing: T, details: PlaceDetails): T {
    programPlaces().declare(thing, withCollectionNames(details))
    return thing
  },

  /**
   * Every collection the place called `place` offers:  what `every collection in family cookbook` compiles to
   * (`core.collectionsIn("family_cookbook")`), in any file of the program.
   * - Each says its name, its type, its properties and its named sorts;  each property its kind, its link, and what the
   *   place does with it itself:  `PlaceCollection`, `PlaceProperty`.
   * - Waits, as a read does, though nothing is asked of the place:  its lines, and what it says it does, are enough.
   * - The same list each time.
   * - throws `TypeError` if the program declares no such place
   */
  async collectionsIn(place: string): Promise<readonly PlaceCollection[]> {
    return programPlaces().collectionsOf(place)
  },

  /**
   * `collection`'s properties whose yes or no `key` is yes:  what `every visible property in the collection` compiles
   * to, `core.propertiesWhere(this.collection, "visible", VisibleProperty)` (epic `data-explorer` I5).
   * - `Class`:  the preference per collection holding `key`, `"visible properties" is a preference per collection`;
   *   its things, one per property, are what's answered (`preferredPropertiesOf()`), each read as its property is.
   *   Left out:  the program's class holding it, found now;  else `key` is the property's own, `sortable`.
   * - Read again as a value it reads changes:  `set prop's visible to no` takes that one out.
   * - Nothing for no collection.
   */
  propertiesWhere(collection: PlaceCollection | undefined, key: string, Class?: PreferenceClass): readonly object[] {
    if (!collection) return []
    const holding = Class ?? preferenceHolding(key, declaredClasses())
    const properties: readonly object[] = holding ? preferredPropertiesOf(holding, collection) : collection.properties
    return properties.filter((property) => (property as Record<string, unknown>)[key] === true)
  },

  /**
   * Every one of `collection`'s properties, the hidden ones too, each with its kept values:  what
   * `every property in the collection` compiles to, `core.propertiesIn(this.collection, VisibleProperty)`
   * (epic `data-explorer` P10, Q5).
   * - `Class`:  the preference per collection whose things are answered, one per property, as `propertiesWhere()`'s;
   *   left out, the program's one preference per collection, found now;  else its plain properties.
   * - Nothing for no collection.
   */
  propertiesIn(collection: PlaceCollection | undefined, Class?: PreferenceClass): readonly object[] {
    if (!collection) return []
    const holding = Class ?? onlyPreference(declaredClasses())
    return holding ? preferredPropertiesOf(holding, collection) : collection.properties
  },

  /**
   * The type of `collection`'s things, one of `core.collectionsIn()`'s:  what a read of a collection picked at run time
   * reads, `the first 50 things in its collection` (`core.savedThings(core.collectionType(this.collection), ...)`).
   * - throws `TypeError` for anything else, nothing included:  a read of no collection has nothing to read
   */
  collectionType(collection: PlaceCollection | undefined): new () => Thing {
    const Class = collection && COLLECTION_CLASSES.get(collection)
    if (!Class) throw new TypeError("core.collectionType():  that's no collection of a place's")
    return Class as new () => Thing
  },

  /**
   * Every thing of `Class`, as a list, from the place it's saved in:  what `every recipe` compiles to, for a saved type.
   * - Waits for the answer, as any read does:  a getter over it is a value that waits.
   * - The same list each time:  it follows the place.
   * - `query`:  what's handed to the place, which does what it says it can;  the engine the rest, up to its ceiling.
   * - `how`:  `"looks through"`, when a `where` goes through all of it here:  so it stops at the place's ceiling.
   *   `"as drawn"`, when all that's done with it is draw it:  so its later pages wait until they're near the view.
   * - `until`:  only the first that pass its `where`, read page by page until there are that many, or no more pages:
   *   `the first 8 jobs where it is long`, a `where` checked here (`EveryThing.savedAST()`).  A list of those alone.
   * - A search for no text is no search:  `its name includes the search` with the box empty is every one.
   *   Not a search of all of each thing (`ANY_FIELD`), which finds nothing then (`PlaceQuery`).
   * - throws what the read threw:  a `PlaceError`, for a read a place refused or couldn't answer
   */
  async savedThings<Class extends new () => unknown>(
    Class: Class,
    query: ListQuery = {},
    how?: "looks through" | "as drawn",
    until?: ReadUntil<InstanceType<Class>>
  ): Promise<List<InstanceType<Class>>> {
    const program = programPlaces()
    const read = program.readOf(Class as unknown as SavedClass, withoutEmptySearch(query))
    read.changes.track()
    const answering = afterTypingPause(read, () =>
      until ? read.firstPassing(until as ReadUntil<unknown>) : how === "as drawn" ? read.firstPage() : read.answer()
    )
    read.hold(answering)
    const list = await answering
    if (how === "looks through") read.checkCeiling()
    return list as unknown as List<InstanceType<Class>>
  },

  /**
   * The things of `Class`, read from their place, in order of `sort`, a sort a page holds:  what
   * `the first 50 measurements sorted by the order` compiles to (`core.savedThingsSortedBy(this.order, Measurement, ...)`).
   * - A sort its place does, that way round, goes to it:  a sort its list has a name for by that name (`?order_by=recency`),
   *   else by the field `sort.by` names.
   * - One it does only the other way round, for the first so many (`the first 50`, `until`):  that way round, read from
   *   the end of its list and turned round (`readFromEnd()`), so oldest first is the oldest 50 there are.
   * - One it can't do is done here, over what was read:  the first 50 of a read of the first 50 are sorted, no more
   *   are read.  A named sort is sorted by its own field (`by end time`).
   *   - Drawn a page at a time (`"as drawn"`):  its pages as they come near the view, the rows read so far sorted here
   *     (`readAsDrawn()`;  epic `data-explorer` I29).  Read for anything else:  every page, then sorted.
   * - Whatever's reading it holds its read, after the wait for the places too:  a drawing's value keeps its pages coming.
   * - Followed as any read is;  a new sort is a new read, asked again (the getter's waited value follows `sort`).
   * - SIDE EFFECT:  `sort` remembers how a new one starts for these things (`SORT_WAYS`):  the way the place can.
   * - `query`, `how`, `until`:  `core.savedThings()`'s.
   * - throws what the read threw
   */
  async savedThingsSortedBy<Class extends new () => unknown>(
    sort: PageSort | undefined,
    Class: Class,
    query: ListQuery = {},
    how?: "looks through" | "as drawn",
    until?: ReadUntil<InstanceType<Class>>
  ): Promise<List<InstanceType<Class>>> {
    if (!isPageSort(sort)) return savedMethods.savedThings(Class, query, how, until)
    // what's reading it, a drawing's value:  it holds the read, after the wait too, so its later pages can be read
    const owner = getOwner()
    const program = programPlaces()
    await program.load()
    const saved = Class as unknown as SavedClass
    if (!SORT_WAYS.has(sort)) SORT_WAYS.set(sort, (by) => program.firstWayOf(saved, by))
    const { asked, field, takes } = program.sortOf(saved, sort)
    // only the first so many, and its place sorts them only the other way round:  read from the end, turned round
    const wanted = until?.first ?? query.page?.size
    const backwards = wanted === undefined || takes ? undefined : program.sortOf(saved, flipped(sort))
    if (backwards?.asked && backwards.takes) {
      const where = until?.where as ReadUntil<unknown>["where"] | undefined
      const read = readFromEnd(saved, query, backwards.asked, wanted!, where, owner)
      return read as Promise<List<InstanceType<Class>>>
    }
    return runWithOwner(owner, async () => {
      if (asked && takes) return savedMethods.savedThings(Class, { ...query, sort: [asked] }, how, until)
      // drawn:  its pages as they're drawn, the rows read so far sorted here
      if (how === "as drawn" && !until && field !== undefined) {
        const sortedHere = [{ field, ...(sort.descending && { descending: true }) }]
        return readAsDrawn(saved, query, sortedHere) as Promise<List<InstanceType<Class>>>
      }
      // read for anything else:  every page of it, sorted here
      const list = await savedMethods.savedThings(Class, query, wholeUnless(how), until)
      const sorted = core.sortedByValue(list, sort, field)
      const read = MORE_PAGES.get(list) ?? MADE_FROM_READ.get(list)
      if (read && sorted && typeof sorted === "object") MADE_FROM_READ.set(sorted, read)
      return sorted
    })
  },

  /**
   * The things of `Class`, read from their place, matching `search`, a search a page holds, and in order of `sort`, a
   * sort it holds, if any:  what `the first 50 things in its collection, sorted by the order, matching its searches`
   * compiles to (`core.savedThingsMatching(this.searches, this.order, core.collectionType(...), ...)`;
   * epic `data-explorer` P3).
   * - Each box's text on a property its place searches goes to it as a search (`?q=sky`), on one it filters by as a
   *   filter (`?cuisine=thai`):  as a read asks it (`Place.takes()`, else `describe()`).
   * - The rest is matched here, over what was read, capitals aside (`core.matchingValue()`):  the first 50 of a read
   *   of the first 50, no more read.  A property its type doesn't declare matches nothing.
   *   - Noted, so a table showing the search marks those boxes (`noteSearchedOnPage()`, `core.searchShown()`).
   * - Followed as any read is;  a new search is a new read, asked again.
   * - `sort`:  as `core.savedThingsSortedBy()` does it;  `query`, `how`, `until`:  `core.savedThings()`'s.
   * - throws what the read threw
   */
  async savedThingsMatching<Class extends new () => unknown>(
    search: PageSearch | undefined,
    sort: PageSort | undefined,
    Class: Class,
    query: ListQuery = {},
    how?: "looks through" | "as drawn",
    until?: ReadUntil<InstanceType<Class>>
  ): Promise<List<InstanceType<Class>>> {
    if (!isPageSearch(search) || !Object.keys(search.texts).length) {
      return savedMethods.savedThingsSortedBy(sort, Class, query, how, until)
    }
    // what's reading it, a drawing's value:  it holds the read, after the wait too (`savedThingsSortedBy()`)
    const owner = getOwner()
    const program = programPlaces()
    await program.load()
    const { asked, rest } = program.searchOf(Class as unknown as SavedClass, search)
    noteSearchedOnPage(search, Object.keys(rest.texts))
    const handed: ListQuery = {
      ...query,
      ...(asked.filter && { filter: { ...query.filter, ...asked.filter } }),
      ...(asked.search && { search: { ...query.search, ...asked.search } })
    }
    // matched here:  every page of it, never only the first one drawn
    const matchedHere = Object.keys(rest.texts).length > 0
    const list = await runWithOwner(owner, () =>
      savedMethods.savedThingsSortedBy(sort, Class, handed, matchedHere ? wholeUnless(how) : how, until)
    )
    return core.matchingValue(list, rest)
  },

  /**
   * How many things of `Class` match `query`:  what `the number of jobs where its status is "open"` compiles to, when
   * all of its `where` goes to the place (`NumberOfThingsWhere`).
   * - One row asked for, and the place's own count of them all read off its answer (`ListAnswer.total`).
   * - A place that counts only roughly, by its pages:  its last page read, and its rows added to those before it
   *   (`ListAnswer.lastPage`).
   * - `roughly`, `the number of jobs, roughly`:  its estimate taken at its word, pages × page size, shown as it is.
   * - A paged list that doesn't count them, or whose last page can't be asked for straight, or comes back empty:  NOT
   *   every page read.  One page at its own size is, and counted when it's the whole list;  else `undefined`, no
   *   value, so a tile shows its "—".  Say `, roughly` for its estimate, where it has one.
   * - A list that doesn't page (a list kept whole), or whose pages are one request (a CSV file read as it arrives):
   *   every one read, and counted here, as before.
   * - Followed as any read is:  it's asked again as often as the place's line says.
   * - throws what the read threw
   */
  async savedCount<Class extends new () => unknown>(
    Class: Class,
    query: ListQuery = {},
    { roughly = false }: { roughly?: boolean } = {}
  ): Promise<number | undefined> {
    const program = programPlaces()
    const read = program.readOf(Class as unknown as SavedClass, { ...withoutEmptySearch(query), page: { size: 1 } })
    read.changes.track()
    const answering = read.firstPage()
    read.hold(answering)
    await answering
    const { total, totalIsEstimate, lastPage } = read
    if (total !== undefined && (!totalIsEstimate || roughly)) return total
    if (lastPage) {
      const { at, size, rowsBefore } = lastPage
      const last = program.readOf(Class as unknown as SavedClass, { ...withoutEmptySearch(query), page: { at, size } })
      last.changes.track()
      const reading = last.firstPage()
      last.hold(reading)
      const rows = core.itemCountOf(await reading)
      if (rows > 0) return rowsBefore + rows
    }
    // a list that doesn't page is one read whole anyway, as is a file read a page at a time as it arrives
    const { page: pageKind, pagesInOneRequest } = program.placeFor(Class as unknown as SavedClass).behind.describe()
    if (pageKind === "none" || pagesInOneRequest) {
      return core.itemCountOf(await savedMethods.savedThings(Class, query))
    }
    // paged, and not counted:  one page at its own size, counted only if it's all of them
    const first = program.readOf(Class as unknown as SavedClass, withoutEmptySearch(query))
    first.changes.track()
    const page = first.firstPage()
    first.hold(page)
    const rows = await page
    return first.hasMorePages ? undefined : core.itemCountOf(rows)
  },

  /**
   * How many the place holds in all of what `list`'s read asked:  what `the total calibrations found` compiles to
   * (`PlaceTotal`, ingest I58).  "50 of 1,234":  `list` the first 50, this 1,234.
   * - Read off the answer that gave `list` (`ListAnswer.total`, `SavedRead.total`):  NO request of its own.
   * - A place that doesn't count them:  `list`'s own count once its read has every page (nothing more to read), else
   *   `undefined`, no value, so a tile shows its "—".  Its estimate (`totalIsEstimate`) is shown as it is.
   * - The first few that pass a `where` checked here, not by the place (`the first 50 calibrations where ...`), or a
   *   read sorted here:  the place's count of what it was asked, the `where` aside;  with none, the list's own count
   *   once its read has every page.
   * - A list no place read (worked out, or filtered afterwards):  its own count.
   * - Followed as its read is:  a new answer, a new total.
   */
  placeTotalOf(list: unknown): number | undefined {
    const read = list && typeof list === "object" ? (MORE_PAGES.get(list) ?? MADE_FROM_READ.get(list)) : undefined
    if (!read) return core.itemCountOf(list as never)
    read.changes.track()
    const { total } = read
    if (total !== undefined) return total
    return read.hasMorePages ? undefined : core.itemCountOf(list as never)
  },

  /** The thing at `place` in `Class`'s place's order, counting from 1, `-1` the last:  what `the first recipe` compiles to, for a saved type. */
  async savedThingAt<Class extends new () => unknown>(
    Class: Class,
    place: number
  ): Promise<InstanceType<Class> | undefined> {
    const { items } = await savedMethods.savedThings(Class)
    return items[place < 0 ? items.length + place : place - 1] as InstanceType<Class> | undefined
  },

  /**
   * The thing of `Class` with this id, from the place it's saved in:  what `the wiki page whose id is its name` compiles to.
   * - One read per id, shared, and none for a thing already read by its id, or in a read of every one of its type.
   *   - A row a search brought is read again by its id:  it may hold only some of its fields (epic `data` I90).
   * - Waits for the answer, as any read does.
   * - `undefined` if the place holds nothing by that id, or no id's given:  nothing was asked.
   * - throws what the read threw
   */
  async savedThingWithId<Class extends new () => unknown>(
    Class: Class,
    id: unknown
  ): Promise<InstanceType<Class> | undefined> {
    if (id === undefined || id === null || id === "") return undefined
    const program = programPlaces()
    const saved = Class as unknown as SavedClass
    program.holdLink(saved, `${id as string}`)
    return (await program.follow(saved, `${id as string}`, { byId: true })) as InstanceType<Class> | undefined
  },

  /**
   * The things of `Class` with these ids, from the place they're saved in, in their order:  what
   * `the authors whose ids are its author keys` compiles to (epic `data` P54, Owen's words).
   * - Asked in the same moment, so a place that takes many ids at once is asked ONCE (`PlaceBatch.getMany()`, P57):
   *   `/authors?ids=OL1A,OL2A`;  any other, once per id, each shared as `savedThingWithId()`'s is.
   * - `ids`:  a list of them, or a plain array;  an empty one, or none, is an empty list, and nothing's asked.
   * - One the place holds nothing by is left out.
   * - throws what the read threw
   */
  async savedThingsWithIds<Class extends new () => unknown>(
    Class: Class,
    ids: unknown
  ): Promise<List<InstanceType<Class>>> {
    const given = ids instanceof List ? ids.items : Array.isArray(ids) ? ids : []
    const said = given.filter((id) => id !== undefined && id !== null && id !== "").map((id) => `${id as string}`)
    const program = programPlaces()
    const saved = Class as unknown as SavedClass
    for (const id of said) program.holdLink(saved, id)
    const found = await Promise.all(said.map((id) => program.follow(saved, id, { byId: true })))
    const list = core.newScratch(List) as List<InstanceType<Class>>
    const things = found.filter(Boolean) as Array<InstanceType<Class>>
    untrackReads(() => whileReading(() => void (list.items = things)))
    return list
  },

  /**
   * The id `thing` is kept under in the place it's saved in:  what a site's address names it by (epic `mockup` P2).
   * - `undefined` for a thing in no place.
   */
  savedIdOf(thing: unknown): string | undefined {
    return thing && typeof thing === "object" ? programPlaces().idOf(thing) : undefined
  },

  /**
   * `thing`'s field `name`, of a type saved in a place:  the thing or things its address names (epic `data` I33).
   * - What `its "homeworld" is a planet` compiles to, on a type on a web server, whose rows hold `"homeworld": "https://..."`.
   * - A list of addresses is a list of things, the same list while the addresses are the same.  One the place doesn't hold is left out.
   * - A list the place keeps under the thing, at an address of its own,
   *   `- a post's comments live at "/posts/{id}/comments"`:
   *   read from there, the first time something reads it (epic `data` P30).
   *   - A field of ONE thing there, `- a system's snapshot lives at "..."`:
   *     that list's one row.
   * - An address or `{ name, url }`.  A thing is the thing, so a field set to one reads at once.
   * - Waits as a value does:  in a drawing, the nearest "…" or `while waiting:`.  Once it's known, it answers at once.
   * - Each read of it holds what it follows, so a drawing leaving stops its requests.
   * - throws what the read threw, which an `if that fails:` catches
   * - `loadedBy`:  a link loaded by an id (epic `data-explorer` P7), `its "job" is a job, loaded by job id`:
   *   it holds nothing itself, and follows the id that property holds, a text or a number, or a list of them.
   *   - Read the same way:  the first read of a job asks its place for it, by `{ ids }` (one `getMany()` for the ids
   *     asked together), and every later read of that job, from any row, takes that answer.
   *   - What's only being shown or read in gets the job if it's known already, else nothing:  never its id.
   */
  linked(thing: unknown, name: string, Class: Function, loadedBy?: string): unknown {
    const owner = thing as Thing
    const program = programPlaces()
    const saved = Class as SavedClass
    const field = loadedBy ?? name
    const read = () => {
      const value = (owner as unknown as { getProp(field: string): unknown }).getProp(field)
      return loadedBy === undefined ? value : idsIn(value)
    }
    const held = read()
    // what's only being shown or read in isn't asking for it:  an element mirroring its thing, a row changing it
    if (isOnlyShowing() || isWhileReading()) return loadedBy === undefined ? held : knownLinked(program, saved, held)
    const addresses = (): string[] | undefined => {
      const now = read()
      if (!(now instanceof List)) return undefined
      return now.items.flatMap((item) => addressIn(item) ?? [])
    }
    // a list the place keeps under this thing, at an address of its own:  a post's comments;
    // or ONE thing there, the list's one row:  a system's snapshot
    const under = loadedBy === undefined ? program.addressUnder(owner, name) : undefined
    if (under !== undefined) {
      program.notePaceUnder(owner, name, saved, under)
      const info = schemaOf(owner.constructor as SavedClass).info(name)
      // an object type's, a json document's:  every key as the place sent it (`ListQuery.asSent`);
      // a json document's, as far as its `, up to 1 MB` (`ListQuery.mostBytes`)
      const { keepsEveryKey, mostBytes } = saved as { keepsEveryKey?: boolean; mostBytes?: number }
      const asSent = keepsEveryKey === true
      const query = { under, ...(asSent && { asSent }), ...(mostBytes !== undefined && { mostBytes }) }
      if (info && info.itemType === undefined)
        return core.waitedValue(
          owner,
          name,
          async () => (await savedMethods.savedThings(saved, { ...query, oneThing: true })).items[0]
        )
      return core.waitedValue(owner, name, () => savedMethods.savedThings(saved, query))
    }
    if (held instanceof List) {
      const said = addresses()!
      if (!said.length) return held
      const known = said.map((address) => program.linkKnown(saved, address))
      if (known.every((one) => one !== undefined)) {
        return untrackReads(() => program.linkedList(owner, field, said, known))
      }
      for (const address of said) program.holdLink(saved, address)
      return core.waitedValue(owner, name, async () => {
        const now = addresses() ?? []
        try {
          const things = await Promise.all(now.map((address) => program.follow(saved, address)))
          return program.linkedList(owner, field, now, things)
        } catch (error) {
          if (isAbandoned(error)) forgetWaitedValue(owner, name)
          throw error
        }
      })
    }
    // a link column a place gives as a list, though this thing links to one:  an Airtable's `["rec123"]` (epic `data` T63)
    const address = addressIn(oneLinkIn(held))
    if (address === undefined) return Array.isArray(held) ? undefined : held
    const known = program.linkKnown(saved, address)
    if (known !== undefined) return known ?? undefined
    program.holdLink(saved, address)
    return core.waitedValue(owner, name, async () => {
      const now = addressIn(oneLinkIn(read()))
      try {
        return now === undefined ? undefined : await program.follow(saved, now)
      } catch (error) {
        if (isAbandoned(error)) forgetWaitedValue(owner, name)
        throw error
      }
    })
  },

  /**
   * Set the id a link loaded by an id follows:  what setting `its job` compiles to, for
   * `its "job" is a job, loaded by job id` (epic `data-explorer` P7).
   * - A thing:  the id it's kept under in its place;  a text or a number:  that id;  nothing:  nothing.
   * - A list of them:  a list of their ids.
   */
  setLinkedId(thing: unknown, loadedBy: string, value: unknown): void {
    const program = programPlaces()
    const idOf = (one: unknown) =>
      one && typeof one === "object" ? (program.idOf(one) ?? (one as { id?: unknown }).id) : one
    const ids = value instanceof List ? value.items.map(idOf) : Array.isArray(value) ? value.map(idOf) : idOf(value)
    ;(thing as { setProp(field: string, value: unknown): void }).setProp(loadedBy, ids)
  },

  /** A rider with no read above it to go on:  nothing to do, and it says nothing. */
  readRider(_kind: string, _draw: () => unknown): void {},

  /**
   * `thing`, made here, is now kept where its class says:  what `add (a new recipe ...) to the recipes` compiles to.
   * - Shown at once, in every read that takes it;  sent as a write goes, with the action that made it, if one's running.
   * - Undo takes it out again.
   * - Its class's place isn't ready yet, on a program's first moment:  it waits for that, in order.
   */
  saveThing(thing: unknown): Promise<void> {
    const Class = (thing as Thing).constructor as SavedClass
    const program = programPlaces()
    const run = () => {
      const { name, collection } = program.placeFor(Class)
      const things = program.thingMakerNow!
      things.saveNew(thing as Thing, { placeName: name, collection })
      program.thingAdded(thing as Thing)
      noteUndo(
        "saved-added",
        () => removeFromPlace(program, thing as Thing),
        () => putBack(program, thing as Thing, name, collection)
      )
    }
    if (program.thingMakerNow) {
      run()
      return Promise.resolve()
    }
    return program.load().then(run)
  },

  /**
   * `thing` is gone from its place, and so is what belongs to it, which is kept inside it:
   * what `remove it from the recipes` compiles to, for a saved type (epic `data`, Q10).
   * - Undo brings it back, and what belongs to it:  it's the same row.
   * - Not kept in a place:  nothing.
   */
  removeSaved(thing: unknown): void {
    const program = programPlaces()
    const things = program.thingMakerNow
    if (!things) return
    const home = things.placeOf(thing as Thing)
    if (!home) return
    removeFromPlace(program, thing as Thing)
    noteUndo(
      "saved-removed",
      () => putBack(program, thing as Thing, home.placeName, home.collection),
      () => removeFromPlace(program, thing as Thing)
    )
  },

  /**
   * A copy of `thing` to change, sending nothing until `core.saveDraft()`:  what `a draft of the recipe` compiles to.
   * - What's asked again before it's saved is the same copy.
   * - Nothing is nothing:  a view's `its draft`, before it has its thing (epic `data` T135).
   * - throws `TypeError` for a thing kept in no place, or read from none yet
   */
  draftOf<T>(thing: T): T {
    if (thing == null) return thing
    const things = programPlaces().thingMakerNow
    if (!things)
      throw new TypeError("core.draftOf():  nothing's been read from a place yet, so this thing isn't kept in one")
    return things.draftOf(thing as unknown as Thing).thing as unknown as T
  },

  /** Send what's changed in `copy`, a draft:  one group, shown at once, one undo step.  What `save the draft` compiles to.  - throws for anything else */
  saveDraft(copy: unknown): void {
    draftOfCopy(copy, "saveDraft").save()
  },

  /** Forget what's changed in `copy`, a draft:  nothing had left.  What `discard the draft` compiles to.  - throws for anything else */
  discardDraft(copy: unknown): void {
    draftOfCopy(copy, "discardDraft").cancel()
  },

  /**
   * Run `run`, its changes to each place one group:  what `in one go:` compiles to.
   * - Held until it ends, then sent together;  it throws, and they're dropped, and put back.
   * - As true as the place can make it:  a place that isn't `atomic` sends them one by one (the compiler says so).
   * - One undo step, too (epic `data` I46):
   *   `remove favourites in every favourite where ...` removing five is one Undo.
   *   Inside an undoable action, it joins the action's step.
   * - throws what `run` threw
   */
  async inOneGo(run: () => unknown): Promise<void> {
    const program = programPlaces()
    const things = await program.thingMaker()
    const history = core.RUNTIME?.history
    await (history ? history.transaction("", () => things.inOneGroup(run)) : things.inOneGroup(run))
  },

  /** The person using the program:  what `them` compiles to.  With no sign-in, the name its server knows them by, else a guest. */
  currentPerson(): PersonHere {
    return programPlaces().person
  },

  /**
   * The person menu, for a program's own toolbar:  what `the sign in menu` compiles to.
   * - Who's signed in and the way in and out, where the bar above the app would show them.
   * - With no page, as under `spell run`:  nothing.
   */
  signInMenu(): HTMLElement | undefined {
    return signInMenu()
  },

  /**
   * Is `value` the person using the program:  what `its cook is them` compiles to.
   * - By their `id`:  what's saved of a person comes back a new object each time it's read.
   * - Or a text, their name or their id:  `its "cook" is text`, with `cook = their name`.
   */
  isCurrentPerson(value: unknown): boolean {
    const { person } = programPlaces()
    if (typeof value === "string") return value === person.name || value === person.id
    return (value as { id?: unknown } | undefined | null)?.id === person.id
  },

  /**
   * Everyone here, this page included:  what `everyone here` compiles to.
   * - The same list each time, its items changing as people come and go:  what draws it follows them.
   * - Asking starts following the program's first place that has people, connecting to it.  With none:  only you.
   */
  peopleHere(): List<PersonHere> {
    return programPlaces().peopleHere as List<PersonHere>
  },

  /**
   * Ask the place again:  every read of `Class`, or of them all.  What `reload the recipes` and `try again` compile to.
   * - Past any copy kept on this device:  the server, whatever the copy says.
   * - NEVER throws
   */
  reloadSaved(Class?: Function): Promise<void> {
    return programPlaces().reload(Class as SavedClass | undefined)
  },

  /**
   * Who holds `thing`, kept inside its owner's row:  what `the recipe of an ingredient` compiles to, for a saved owner.
   * - `undefined` for one that's in no owner's list yet.
   */
  ownerOfSaved<T = unknown>(thing: unknown): T | undefined {
    return heldBy(thing as Thing) as T | undefined
  },

  /**
   * Things of `Item` are saved inside `Owner`'s row, in its list `field`:  what `an ingredient belongs to one recipe` compiles to, for a saved owner.
   * - So removing a recipe removes its ingredients, and undo brings them back, on every kind of place.
   */
  savedWithOwner(Item: Function, Owner: Function, field: string): void {
    ;(Item as SavedClass).savedWith = { Owner: Owner as SavedClass, field }
  },

  /**
   * The program's places, and the things made from their rows:  for the editor's side bar (epic `editor` P26).
   * - `undefined` until the program names a place and its folder has loaded, and while no program runs.
   * - The core's own helper (`_`):  compiled code never calls it.
   */
  /**
   * The program's places, and the id of the place called `placeName`, made if this is its first use:
   * what a question asked of it waits for (`core.answerAsItComes()`, epic `solid-2-final` P35, Q39).
   * - The core's own helper (`_`):  compiled code never calls it.
   * - throws `TypeError` when the program declares no such place
   */
  async _placeToAsk(placeName: string): Promise<{ places: Places; placeName: string }> {
    const program = programPlaces()
    await program.load()
    const asked = program.placeAsked(placeName)
    if (!asked) throw new TypeError(`core.answerAsItComes():  the program declares no place called "${placeName}"`)
    return { places: program.placesNow!, placeName: asked.name }
  },

  _placesNow(): { places: Places; things: PlaceThings } | undefined {
    // nothing running:  no program, so no places
    if (!core.RUNTIME) return undefined
    const program = programPlaces()
    const { placesNow: places, thingMakerNow: things } = program
    return places && things ? { places, things } : undefined
  },

  /**
   * What makes a sample's records from what a type declares, by the type's name:  for `useSample()`'s `rowsFromType`.
   * - Loads `placeSamples.ts` the first time:  a program that never swaps in a sample never loads it.
   * - throws `TypeError` before the program has named a place
   */
  async _sampleRowsMaker(): Promise<(type: string) => PlaceRow[] | undefined> {
    const things = programPlaces().thingMakerNow
    if (!things) throw new TypeError("core._sampleRowsMaker():  the program names no place yet")
    const { rowsMadeFrom } = await import("./placeSamples")
    return (type) => rowsMadeFrom(things.classNamed(type) as Function | undefined)
  },

  /**
   * Run the operation `name` of the place named `placeName`:  what `to publish a recipe is at "..."` compiles to.
   * - `input`:  what's sent, the recipe, as its row:  left out, nothing is.
   * - `params`:  the action's other blanks by name, `{ queue: "night" }`, and a `(with ...)` clause's, each its own
   *   object (epic `data` Q78):  sent beside the row, and filling the address's braces first, `/jobs/{id}/move/{queue}`.
   * - Waits for the place's answer, and answers with it.
   * - A refusal's notice waits for the action's failure steps:  shown only if none of them caught it (`runActing()`).
   * - throws `PlaceError` if the place says no;  `TypeError` if it takes no named operations
   */
  async callPlace(
    placeName: string,
    name: string,
    input?: unknown,
    ...params: Record<string, unknown>[]
  ): Promise<unknown> {
    const program = programPlaces()
    await program.load()
    const behind = program.placesNow!.placeFor(placeName)
    if (!behind?.call) {
      throw new TypeError(`core.callPlace():  "${placeName}" takes no named operations, so "${name}" can't reach it`)
    }
    const things = program.thingMakerNow!
    const row = input === undefined ? undefined : things.rowSent(input)
    // an action's inputs given none (`refresh`, its `props` empty) send nothing more:  only what was given
    const given = params.filter((each) => Object.keys(each).length)
    const sent = given.length ? Object.assign({ ...(row as object | undefined) }, ...given) : row
    const { savedIn } = (input as { constructor?: SavedClass } | undefined)?.constructor ?? {}
    return program.placesNow!.pendingFor(placeName).callShownAtOnce(name, sent, {}, savedIn?.collection, holdNotice)
  },

  /**
   * The file picker, for the place called `placeName`, a file a person picks:  what `pick a file for family cookbook`
   * compiles to (epic `editor` P41).
   * - The file picked becomes the place's file, remembered for next time, replacing the one before.
   * - Cancelled, or any other place:  nothing.
   */
  async pickFileFor(placeName: string): Promise<void> {
    const program = programPlaces()
    await program.load()
    await program.pickedFile(placeName)?.pick()
  },

  /**
   * Save the place called `placeName`, a file a person picks, back to its file:  what `save family cookbook` compiles
   * to (epic `editor` P41).
   * - Asks the browser first, at once, from the click or key that ran it;  where it can't write files, a download.
   * - Any other place:  nothing.
   */
  async savePickedFile(placeName: string): Promise<void> {
    const program = programPlaces()
    await program.load()
    await program.pickedFile(placeName)?.save()
  },

  /**
   * One thing of a saved type, by its id, read first if it isn't held:  what `complete job 7151` calls it on
   * (epic `data` Q77, Q91).
   * - Held already:  that one, as it is.
   * - The place has none:  a stand-in, on which every action runs only its failure steps, with the place's
   *   "not found" (`failsAsMissing()`):  so `if completing a job fails` hears of it, and nothing crashes.
   * - throws what the place throws, reading it
   */
  async savedThingOrMissing<Class extends new () => unknown>(Class: Class, id: unknown): Promise<InstanceType<Class>> {
    const found = await savedMethods.savedThingWithId(Class, id)
    if (found) return found
    const standIn = Object.create(Class.prototype) as InstanceType<Class> & object
    const { PlaceError } = programPlaces().folderNow!
    const typeName = Class.name
    const error = new PlaceError(`There's no ${typeName} ${String(id)}`, { cause: { kind: "not found" } })
    failsAsMissing(standIn, error)
    return standIn
  },

  /**
   * An element whose attributes read what waits, `<activity-grid runs={its recent jobs} />`, in its own place:
   * the rest of the drawing shows at once.
   * - Waiting:  a spinner where it goes (`waitingLoader()`), as a list shows;  or the look around it says
   *   (`core.drawLooking()`):  a skeleton shaped as `tag` draws (a picture's an image, else lines), or nothing.
   * - Failed:  a message there, and Try again, as a list's;  the page around it stays.
   * - `ownsState`:  its tag has a loading state of its own and its `loading="..."` is Spell's:  with a spinner, it
   *   stands in for itself, empty, in that state (`elementWaitingLoader()`).
   * - `skeleton`:  its tag's own (its vocabulary's), as the compiler found it, for a skeleton look.
   * - What the writers write for one:  `core.drawWaiting(() => h("my-site-activity-grid", ...), "my-site-activity-grid")`.
   */
  drawWaiting(element: () => Drawing, tag?: string, ownsState?: boolean, skeleton?: SkeletonSpec): Drawing {
    return savedMethods.drawRead(element, null, { waiting: () => elementWaitingLoader(tag, ownsState, skeleton) })
  },

  /**
   * What a read of a list draws:  each item by `drawEach`, kept by identity, with what its riders say around it.
   * - `read`:  the list, which may not have an answer yet.
   * - Waiting, with no rider:  the "…" every value that waits shows.
   * - Nothing in it, with no rider:  nothing.
   *   - A list's table with a head (`<for ... as="table">`) keeps its head, with its search boxes, and what
   *     `if there are none:` says goes under it (epic `data-explorer` I16).
   * - Failed, with no rider:  a message, and Try again:  never a blank page.
   * - So a drawing needs no `<Loading>` of its own.
   */
  drawRead<Item>(
    read: () => { readonly items?: readonly Item[] } | Drawing | undefined,
    drawEach: ((item: Item, position: number) => Drawing) | null,
    riders: ReadRiders = {}
  ): Drawing {
    // a read written straight in the drawing is a function that waits:  what it read shows until a new answer lands
    const current = read.constructor.name === ASYNC_FUNCTION ? (createDeferred(read as never) as typeof read) : read
    ////// A table's header asking its place for another order:  shown until the read itself changes
    let sorted: { base: unknown; list: object } | undefined
    const sortChanged = new Tracker()
    const listShown = () => {
      sortChanged.track()
      const base = current()
      const now = sorted
      return now && now.base === base ? now.list : base
    }
    // a read of a place draws its rows' ids, each row's thing looked up as it's drawn (epic `data` J314)
    const items = () => {
      const list = listShown() as { items?: readonly Item[] } | readonly Item[] | undefined
      const read = list && !Array.isArray(list) ? MORE_PAGES.get(list) : undefined
      if (read) return read.idsShown() as unknown as readonly Item[]
      return (
        Array.isArray(list) ? list : ((list as { items?: readonly Item[] } | undefined)?.items ?? [])
      ) as readonly Item[]
    }
    const drawn = () => {
      if (!drawEach) return current() as Drawing
      // made once, so a change to the list keeps what's drawn:  typing in a recipe keeps its input
      const more = () => MORE_PAGES.get(listShown() as object)
      const paging = riders.paging?.()
      const atOnce = riders.pageSize?.() ?? MOST_AT_ONCE
      const around = elementOf(riders.items?.())
      const { head, row } = around ? tablePartsOf(around) : {}
      // its position read only when `drawEach` takes one (`rowAt()`)
      const drawThe = (item: Item, position: () => number) =>
        rowAt(position, drawEach.length > 1, (at) => {
          const drawing = drawEach(item, at + 1)
          return (row ? rowOf(row, drawing) : drawing) as JSX.Element
        })
      // an id of a read's row:  drawn with its thing, once it has it;  by the read it came from, decided as it's drawn
      const drawItem = (item: Item, position: () => number) => {
        const read = untrack(more)
        return read && typeof item === "string"
          ? read.drawRow(item, (thing) => drawThe(thing as Item, position))
          : drawThe(item, position)
      }
      const paged = paging === "pages" ? drawnInPages({ items, drawItem, more, atOnce }) : undefined
      const list = paged
        ? paged.list
        : paging === "all"
          ? (createComponent(
              For as never,
              {
                get each() {
                  return items()
                },
                children: drawItem
              } as never
            ) as JSX.Element)
          : drawnInWindow({
              items,
              drawItem,
              // the same read draws the same list, so coming back finds it as it was
              key: () => {
                const list = listShown()
                return list instanceof List ? list : undefined
              },
              more,
              atOnce,
              // a table's end, while there's more:  a waiting row, as its rows look while they're read
              moreBelow: row && !riders.waiting ? () => waitingRowBelow(row, around!, riders, items) : undefined,
              ...SPELL_WINDOW
            })
      if (row) {
        row.remove()
        keepHeaderRow(row, around!, items)
        around!.addEventListener(TABLE_SORTING, (event) => {
          // a table showing a sort a page holds (`sort="the order"`):  the page's sort is set (`listenForTableSorts()`),
          // and the read sorted by it asks again
          if (isPageSort((around as { sort?: unknown }).sort)) return
          const { key, direction } = (event as CustomEvent<TableSorting>).detail
          const base = current() as object
          MORE_PAGES.get(base)
            ?.sortedAtPlace(key, direction === "descending")
            ?.then((list) => {
              sorted = { base, list }
              sortChanged.changed()
            })
            .catch((error: unknown) => void core.notify(core.message("read-failed", { why: whyOf(error) })))
        })
      }
      const inside = around ? drawnIn(around, list) : list
      // the pager comes AFTER what's around the items:  never one more card, or a row of the table
      const shown = paged ? ([inside, paged.pager] as unknown as JSX.Element) : inside
      const isEmpty = createMemo(() => !items().length)
      // a table with a head keeps it while it's empty, what it says under it (epic `data-explorer` I16):  its
      // search boxes stay, so a search that matches nothing can be changed back
      const whenEmpty = () => {
        const none = riders.none?.() ?? null
        return head && row ? ([shown, none] as unknown as JSX.Element) : none
      }
      return (() => (isEmpty() ? whenEmpty() : shown)) as unknown as Drawing
    }
    const loader =
      riders.waiting ??
      (riders.waitingSay ? () => saidLoader(riders.waitingSay!()) : undefined) ??
      (drawEach ? () => waitingLoader() : undefined)
    // a list's table:  its head at once, waiting rows under it
    const whileLoading = loader && drawEach && riders.items ? () => waitingTable(riders) ?? loader() : loader
    const failedOrDrawn = () =>
      createComponent(Errored, {
        // Solid hands the error as an accessor:  read as it was, it said "function () { [native code] }"
        fallback: (error: () => unknown) =>
          riders.failed
            ? riders.failed(failureWords(error(), whyOf(error())))
            : listFailed(error(), riders.failedSay ? `${riders.failedSay()}` : undefined),
        get children() {
          return drawn()
        }
      }) as Drawing
    // its `<Loading>` outside its `<Errored>`:  a page's `<Reveal>` sees it (`drawInBoundary()`), an error boundary
    // between them hides it
    const whole = (
      whileLoading
        ? createComponent(Loading, {
            get fallback() {
              return whileLoading()
            },
            get children() {
              return failedOrDrawn()
            }
          })
        : standInFor(failedOrDrawn)
    ) as Drawing
    const section = elementOf(riders.whole?.())
    return section ? (drawnIn(section, whole as JSX.Element) as Drawing) : whole
  }
})
Object.assign(core, savedMethods)

/**
 * What `while waiting say "..."` shows:  the look it names (`lookSaid()`) around just this list, or the loader here
 * saying its words (a skeleton announcing them).
 */
function saidLoader(said: unknown): Drawing {
  // nothing said:  the loader here, as it looks
  if (said === undefined || said === null || said === "") return waitingLoader("lines")
  const look = lookSaid(said)
  if (look.text) return waitingLoader("lines", look.text)
  return waitingMethods.drawLooking(look.look, () => waitingLoader("lines"))
}

/** The draft `copy` is a copy for.  - throws `TypeError` for anything else */
function draftOfCopy(copy: unknown, method: string) {
  const things = programPlaces().thingMakerNow
  const draft = things?.draftWithCopy(copy as Thing)
  if (!draft) throw new TypeError(`core.${method}():  that isn't a draft;  make one with "a draft of ..."`)
  return draft
}

/** `thing` leaves its place, and every read. */
function removeFromPlace(program: ProgramPlaces, thing: Thing): void {
  program.thingMakerNow!.remove(thing)
  program.thingRemoved(thing)
}

/** `thing` is back in its place, and every read that takes it. */
function putBack(program: ProgramPlaces, thing: Thing, placeName: string, collection: string): void {
  program.thingMakerNow!.saveNew(thing, { placeName, collection })
  program.thingAdded(thing)
}

/** A step for the program's undo history:  one that's running takes it into its own. */
function noteUndo(title: "saved-added" | "saved-removed", undo: () => void, redo: () => void): void {
  core.RUNTIME?.history.record({ undo, redo }, { title: core.message(title) })
}

/**
 * What a drawing of one element made:  `h()` hands back a function that makes it, called here.
 * - Only for markup a rider names, `<ui-cards>`:  never a value that changes, which a function would follow.
 */
function made(drawing: unknown): unknown {
  let value = drawing
  while (typeof value === "function") value = (value as () => unknown)()
  return value
}

/** The element a rider's markup made, or `undefined`. */
function elementOf(drawing: unknown): Element | undefined {
  const value = made(drawing)
  return value instanceof Element ? value : undefined
}

/**
 * `drawing`, inside `element`:  what's around a list's items, or its section.
 * - After what's in it already, which stays:  a table's head stays while its list is empty (epic `data-explorer` I16).
 *   With no place to go (`undefined`), Solid emptied the whole element when the drawing turned to nothing.
 */
function drawnIn(element: Element, drawing: JSX.Element): JSX.Element {
  insert(element, () => drawing, null)
  return element as unknown as JSX.Element
}

/**
 * The head and item row of `table`, a list's table as its rider draws it (`<for ... as="table">`):
 * - `head`:  its header row, drawn from its cells as they're written (`PageTwin`), marked `data-header-row`;
 *   `header` set on it, so it's the table's header row
 * - `row`:  the row each item's cells are drawn in, a copy each (`rowOf()`)
 */
function tablePartsOf(table: Element): { head?: Element; row?: Element } {
  const children = [...table.children]
  const head = children.find((child) => child.hasAttribute(HEADER_ROW))
  head?.setAttribute("header", "")
  return { head, row: children.find((child) => child !== head) }
}

/**
 * What a list's table shows while it waits:  the table, its head, and waiting rows under it (`waitingTableRows()`).
 * - As many as a page holds (`page-size`), at most `MOST_WAITING_ROWS`;  `WHOLE_WAITING_ROWS` for a list drawn whole.
 * - `loading={no}`:  the head, nothing under it.  Its own `<loading>`:  in one row across the table.
 * - `undefined`:  the items go in no table with a head of its own;  the loader shows as for any list.
 */
function waitingTable(riders: ReadRiders): Drawing | undefined {
  const table = elementOf(riders.items?.())
  if (!table) return undefined
  const { head, row } = tablePartsOf(table)
  if (!head || !row) return undefined
  row.remove()
  const spans = spansOf(head)
  if (riders.waiting) {
    const own = riders.waiting()
    if (own === null || own === undefined || (Array.isArray(own) && !own.length)) return table as unknown as Drawing
    const cell = elementOf(h("ui-cell", { [COLUMNS]: `${spans.reduce((sum, span) => sum + span, 0)}` }))!
    const across = row.cloneNode(false) as Element
    across.append(drawnIn(cell, own as JSX.Element) as unknown as Element)
    table.append(across)
    return table as unknown as Drawing
  }
  const count =
    riders.paging?.() === "all" ? WHOLE_WAITING_ROWS : Math.min(riders.pageSize?.() ?? MOST_AT_ONCE, MOST_WAITING_ROWS)
  table.append(...waitingTableRows(row, spans, count, riders.waitingSay?.()))
  return table as unknown as Drawing
}

/**
 * How many columns each of a table's heads covers.
 * - Its heads as drawn:  an inner loop's are made as the page runs, and may not be there yet (one column, then).
 */
function spansOf(head: Element | undefined): number[] {
  const heads = [...(head?.children ?? [])].map((cell) =>
    Math.max(1, Math.floor(Number(cell.getAttribute(COLUMNS))) || 1)
  )
  return heads.length ? heads : [1]
}

/**
 * The waiting row at the end of a list's table while it has more to draw or read (`drawnInWindow()`'s `moreBelow`):
 * one of the rows `waitingTable()` draws, so scrolling to the end shows the next page coming, in the table's own look
 * and as tall as its rows (`data-waiting-row`).
 * - Its cells follow the table's heads, made again as its rows change:  an inner loop's heads are made as the page
 *   runs, after this row is.
 * - `undefined` where the look here draws no waiting rows (`loading={no}`):  the list's own empty end.
 */
function waitingRowBelow(
  row: Element,
  table: Element,
  riders: ReadRiders,
  items: () => readonly unknown[]
): HTMLElement | undefined {
  const drawing = getOwner()
  const made = () =>
    waitingTableRows(row, spansOf(tablePartsOf(table).head), 1, riders.waitingSay?.())[0] as HTMLElement | undefined
  const below = made()
  if (!below) return undefined
  createEffect(
    () => items().length,
    () => {
      const now = runWithOwner(drawing, made)
      if (now && now.children.length !== below.children.length) below.replaceChildren(...now.children)
    }
  )
  return below
}

/** The most skeleton rows a list's table shows while it waits. */
const MOST_WAITING_ROWS = 10

/** The skeleton rows a list's table drawn whole shows while it waits. */
const WHOLE_WAITING_ROWS = 5

/**
 * One item of a table:  its cells, in a copy of the row in `table`;  or the row it draws itself, `<row link={...}>`
 * around its cells (`ownRowsOf()`), its attributes worked out for that item;  or its several rows, in a row of rows.
 */
function rowOf(row: Element, cells: Drawing): JSX.Element {
  const drawing = made(cells)
  const own = ownRowsOf(row, drawing)
  if (own) return (own.length === 1 ? own[0] : own) as unknown as JSX.Element
  const drawn = row.cloneNode(false) as Element
  insert(drawn, drawing as JSX.Element)
  return drawn as unknown as JSX.Element
}

/**
 * The rows an item of a table draws itself, if it does:  `drawing`, made, is a row like `row` (the same tag), its
 * cells inside it.  `undefined`:  it's the cells alone.
 * - An item of several rows (`PageTwin`, `<row link={...}>` then `<row>` after `<row>`):  `drawing` is a list, the
 *   item's own row first, marked `data-item-rows`, with the first row's attributes and nothing in it;  its rows after
 *   it, an `<if>` around any but the first.  They go in it, in order, each as it's drawn:  ONE row of rows, the item.
 */
function ownRowsOf(row: Element, drawing: unknown): Element[] | undefined {
  if (drawing instanceof Element) return drawing.localName === row.localName ? [drawing] : undefined
  const parts = Array.isArray(drawing) ? (drawing.flat(Infinity) as unknown[]) : []
  const item = parts.length > 1 ? elementOf(parts[0]) : undefined
  if (item?.localName !== row.localName || !item.hasAttribute(ITEM_ROWS)) return undefined
  insert(item, parts.slice(1) as JSX.Element)
  return [item]
}

/**
 * A table of items keeps a header row, made from what the cells of its first row are named.
 * - `<cell "Name" align="right">` is `<ui-cell data-column="Name" align="right">`:
 *   its heading is `Name`, lined up as its column is.
 * - Made AFTER the rows are on the page, each time the list changes, and only when it's missing (I88):
 *   a row's cells are `h()`s, which make their elements when the row is inserted,
 *   and that waits while anything on the page does.
 *   So looking for them as the row was made found none on a read that waited:  no header, or one only once more rows came.
 * - Its elements are made under the table's drawing (`runWithOwner()`), though an effect's callback has no owner:
 *   so they're let go with it, as the rows are (epic `solid-2-final` I34;  made with none, a page let go kept them).
 */
function keepHeaderRow(row: Element, table: Element, items: () => readonly unknown[]): void {
  const drawing = getOwner()
  createEffect(
    () => items().length,
    () => {
      if (table.querySelector(`:scope > [${HEADER_ROW}]`)) return
      const item = [...table.children].find((child) => child.localName === row.localName)
      // an item of several rows:  its first row names the columns
      const first = item?.hasAttribute(ITEM_ROWS) ? item.firstElementChild : item
      const named = first ? [...first.children].filter((cell) => cell.hasAttribute(COLUMN_NAME)) : []
      if (!named.length) return
      runWithOwner(drawing, () => table.prepend(headerRowOf(row, named)))
    }
  )
}

/**
 * A header row like `row`, a heading cell for each of `named`, the cells of a first row that name their column.
 * - Each carries what its cell says of its column, in whatever language it's drawn in:  the sort its head asks for
 *   (`<cell "Name" sort="name">`), how many columns it covers, how it's aligned -- every attribute but its name and id.
 */
function headerRowOf(row: Element, named: Element[]): Element {
  const header = row.cloneNode(false) as Element
  header.setAttribute("header", "")
  header.setAttribute(HEADER_ROW, "")
  for (const cell of named) {
    const title = document.createElement(cell.localName)
    title.textContent = cell.getAttribute(COLUMN_NAME)
    for (const { name, value } of [...cell.attributes]) {
      if (name !== COLUMN_NAME && name !== "id") title.setAttribute(name, value)
    }
    title.setAttribute(COLUMN_KEY, cell.getAttribute(COLUMN_NAME)!)
    header.append(title)
  }
  return header
}

/**
 * A list drawn a page at a time, with Previous and Next:  `paging="pages"`.
 * - A page holds `atOnce`:  `MOST_AT_ONCE`, unless the program says (`show them 12 at a time`);  the person can pick
 *   another from the footer's page size (`PAGE_SIZES`, with the program's own among them).
 * - Next at the end of what's read asks a place for its next page.
 * - Its footer, on every page, as a console's table's:  "Showing 1-10 of 42" ("of 42+" while a place has more) at its
 *   start;  at its end the page size, then Previous, "Page 1 of 5" and Next, each button dimmed where it can't go.
 * - Hands back the page's items and the pager apart:  the caller draws the pager AFTER what's around the items
 *   (`<ui-cards>`, `<ui-table>`), so it's never one of them.
 */
function drawnInPages<Item>({
  items,
  drawItem,
  more,
  atOnce
}: {
  items: () => readonly Item[]
  drawItem: (item: Item, position: () => number) => JSX.Element
  more: () => MorePages | undefined
  atOnce: number
}): { list: JSX.Element; pager: JSX.Element } {
  const pageChanged = new Tracker()
  let page = 0
  let size = atOnce
  const pageNow = () => {
    pageChanged.track()
    return page
  }
  const sizeNow = () => {
    pageChanged.track()
    return size
  }
  const goTo = (to: number) => {
    page = to
    pageChanged.changed()
  }
  // a new page size starts again at the first page
  const sizeTo = (to: number) => {
    size = to
    goTo(0)
  }
  const lastDrawn = () => (pageNow() + 1) * sizeNow()
  const hasNext = () => items().length > lastDrawn() || !!more()?.hasMorePages
  const next = async () => {
    if (items().length <= lastDrawn()) await more()?.readNextPage()
    if (items().length > lastDrawn()) goTo(page + 1)
  }
  const list = createComponent(
    For as never,
    {
      get each() {
        return items().slice(pageNow() * sizeNow(), lastDrawn())
      },
      children: (item: Item, position: () => number) => drawItem(item, () => pageNow() * sizeNow() + position())
    } as never
  ) as JSX.Element
  ////// The footer:  "Showing 1-10 of 42" at its start;  the page size, Previous, "Page 1 of 5" and Next at its end
  const isMore = () => !!more()?.hasMorePages
  const showing = () => {
    const count = items().length
    const said = { first: Math.min(pageNow() * sizeNow() + 1, count), last: Math.min(lastDrawn(), count), count }
    return core.message(isMore() ? "page-showing-more" : "page-showing", said)
  }
  const pageNumber = () => {
    const at = pageNow() + 1
    if (isMore()) return core.message("page-number", { page: at })
    return core.message("page-number-of", { page: at, pages: Math.max(1, Math.ceil(items().length / sizeNow())) })
  }
  const sizes = [...new Set([...PAGE_SIZES, atOnce])].sort((a, b) => a - b)
  const sizePicker = h(
    "ui-select",
    {
      size: "small",
      padding: "compact",
      value: () => String(sizeNow()),
      "aria-label": core.message("page-size"),
      "onUi-changed": (event: Event) => sizeTo(Number((event as CustomEvent<{ value: string }>).detail.value))
    },
    ...sizes.map((each) => h("ui-item", { value: String(each) }, String(each)))
  )
  const buttons = h(
    "ui-stack",
    { direction: "horizontal", align: "center", spacing: "xs" },
    sizePicker,
    h(
      "ui-button",
      { size: "small", appearance: "basic", disabled: () => !pageNow(), onClick: () => goTo(page - 1) },
      core.message("page-previous")
    ),
    h("ui-text", { size: "small", color: "grey" }, pageNumber),
    h(
      "ui-button",
      { size: "small", appearance: "basic", disabled: () => !hasNext(), onClick: () => void next() },
      core.message("page-next")
    )
  )
  const pager = h(
    "ui-stack",
    { direction: "horizontal", justify: "between", align: "center", spacing: "sm", wrap: "", [PAGER]: "" },
    h("ui-text", { size: "small", color: "grey" }, showing),
    buttons
  )
  return { list, pager: pager as unknown as JSX.Element }
}

/** The page sizes a paged list's footer offers, beside the program's own:  a console's table's. */
const PAGE_SIZES = [10, 25, 50, 100]

/** The mark on a paged list's footer:  a theme or a page styles it by this (`[data-pager]`). */
const PAGER = "data-pager"

/** What a cell's column is called, on the cell:  `<cell "Name">`. */
const COLUMN_NAME = "data-column"

/** What a table's header cell says it sorts by, in Spell UI's `ui-sorting`:  its column's name. */
const COLUMN_KEY = "data-key"

/** The event a table sends as a header asks to sort:  Spell UI's. */
const TABLE_SORTING = "ui-sorting"

/** What `ui-sorting` says, as far as a read cares:  a copy of Spell UI's `TableSortDetail`, as core never imports `ui`. */
type TableSorting = {
  /** The header's key:  here, its column's name. */
  key?: string
  /** Which way. */
  direction: "ascending" | "descending"
}

/** The mark on the header row a table of items makes. */
const HEADER_ROW = "data-header-row"

/** The mark on an item of several rows, a row of rows (`PageTwin`):  its rows go in it (`ownRowsOf()`). */
const ITEM_ROWS = "data-item-rows"

/** A cell's columns:  how many it covers (Spell UI's `<ui-cell columns>`). */
const COLUMNS = "columns"

/**
 * What shows when a read failed, and nothing drew its own:  a message, and Try again.
 * - `said`:  the program's own words for it, `failed="..."`;  else the core's, with why.
 * - A read that was only too soon -- a rate limit, a server busy (`waitAfter()`) -- is no mistake of the reader's
 *   (epic `data` I92):  a quiet warning, saying when to try again where the server says;  any other, red.
 */
function failedDrawing(error: unknown, said?: string): Drawing {
  const wait = waitAfter(error)
  const message = said ?? (wait === undefined ? core.message("read-failed", { why: whyOf(error) }) : tooSoon(wait))
  // told when, it tries again then, itself:  waiting out a rate limit (epic `data` T110);
  // under node, a timer would keep the program running
  if (wait && getOwner() && typeof document !== "undefined") {
    const timer = setTimeout(() => void savedMethods.reloadSaved(), wait)
    onCleanup(() => clearTimeout(timer))
  }
  const button = h(
    "ui-button",
    {
      onClick: () => void savedMethods.reloadSaved(),
      ...(wait !== undefined && { size: "small", appearance: "basic" })
    },
    core.message("write-retry")
  )
  const look = wait === undefined ? { color: "red" } : { state: "warning", size: "small" }
  return h("ui-message", look, message, button) as unknown as Drawing
}

/**
 * What a read that failed shows, with no `if that fails:`:  its element's `<failed>` or own error state, where the
 * look around it says (`failedHere()`);  else a message, and Try again.
 */
function listFailed(error: unknown, said: string | undefined): Drawing {
  const here = failedHere(error, said ?? whyOf(error))
  return here === undefined ? failedDrawing(error, said) : here
}

/** What a failure says of itself. */
function whyOf(error: unknown): string {
  return typeof error === "string" ? error : `${(error as Error)?.message ?? error}`
}

/** "Try again in a minute", for a read that was too soon:  `wait`, in ms, `0` when the server didn't say. */
function tooSoon(wait: number): string {
  const seconds = Math.ceil(wait / 1000)
  if (!seconds) return core.message("read-too-soon")
  if (seconds < 60) return core.message("read-too-soon-seconds", { seconds: `${seconds}` })
  if (seconds < 120) return core.message("read-too-soon-minute")
  return core.message("read-too-soon-minutes", { minutes: `${Math.ceil(seconds / 60)}` })
}

/** The answers that mean "too soon:  ask again later":  a rate limit, a server busy or slow to answer. */
const TOO_SOON_STATUSES = new Set([408, 425, 429, 503])

/**
 * How long until a read that failed may be asked again, if it failed only for being too soon:
 * - a 429 (and a 408, 425, 503), or a 403 whose rate limit says no requests are left, GitHub's way
 * - its wait in ms:  the answer's `retry-after`, else when its rate limit resets;  `0` when it says neither
 * - a read that wasn't sent, as a limit hasn't passed yet (`TooSoonError`):  its wait, by its `retryAt`
 * - `undefined` for any other failure, or one with no answer at all
 * - Reads the answer the error holds (`spell/util`'s `ApiError`), by its shape:  places are a chunk of their own.
 */
export function waitAfter(error: unknown, now = Date.now()): number | undefined {
  const { retryAt } = (error ?? {}) as { retryAt?: unknown }
  if (typeof retryAt === "number") return Math.max(0, retryAt - now)
  const response = responseOf(error)
  if (!response) return undefined
  const { status, headers } = response
  if (!TOO_SOON_STATUSES.has(status) && !(status === 403 && rateLimitLeft(headers) === 0)) return undefined
  const resetAt = rateLimitResetAt(headers, now)
  return retryAfter(response) ?? (resetAt === undefined ? 0 : Math.max(0, resetAt - now))
}

/** The server's answer a failure holds, if it holds one:  its own `response`, or its cause's. */
function responseOf(error: unknown): Response | undefined {
  const holders = [error, (error as { cause?: unknown } | undefined)?.cause]
  for (const holder of holders) {
    const response = (holder as { response?: unknown } | undefined)?.response
    if (response && typeof (response as Response).status === "number" && (response as Response).headers)
      return response as Response
  }
  return undefined
}

/**
 * A field's value as it goes in an address's braces:  a text, number or yes / no as it reads.
 * - `undefined` for no value, or an empty text:  that address is never asked for.
 */
function valueInAddress(value: unknown): string | undefined {
  if (typeof value === "string") return value === "" ? undefined : value
  if (typeof value === "number" || typeof value === "bigint" || typeof value === "boolean") return `${value}`
  return undefined
}
