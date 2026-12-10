/**
 * Types for `spell place ingest`:  looking at one data source for real, and writing what it found (epic `data` P18).
 * - See `PlaceIngest`, which runs the steps.
 * - No values but the error:  every step's other half is handed in, so the editor can run the same steps.
 */
import type { KeyGoes } from "spell/places/keyGoes"
import type { ClaudeRunner } from "spell/parser/spell/translate/translate.types"

/** Thrown when it can't go on, and only a person can say what to do:  its message says what's wrong, and how to go on. */
export class IngestStopped extends Error {}

/** What a line a person should read is marked:  a line ingest wasn't sure of, or changed (epic `data` P67). */
export const CHECK_ME = "// CHECK ME"
IngestStopped.prototype.name = "IngestStopped"

////////////////
// ## What's handed in
////////////////

/** What it needs to ask someone. */
export type IngestQuestion = {
  /** What it's asking for:  a kind of place, or a file to put the Spell in. */
  asks: "kind" | "file"
  /** The question, in words for people. */
  text: string
  /** The answers there are, if it's one of a few. */
  choices?: readonly string[]
}

/**
 * Ask someone:  the answer, or `undefined` when there's no one to ask, or they gave none.
 * - The command asks at the terminal;  the editor will ask its own way.
 */
export type AskSomeone = (question: IngestQuestion) => Promise<string | undefined>

/** Its files:  a command's disk, or whatever the editor keeps a project in. */
export type IngestFiles = {
  /** A file's text;  `undefined` when there's none. */
  read(path: string): Promise<string | undefined>
  /** Write a Spell file. */
  write(path: string, text: string): Promise<void>
  /** The description there, as it's kept on disk;  `undefined` when there's none. */
  readDescription(path: string): Promise<PlaceDescriptionOnDisk | undefined>
  /** Write a description, keeping any comments a person put in it. */
  writeDescription(path: string, description: PlaceDescriptionOnDisk): Promise<void>
  /**
   * Name the description at `path` in the project's file of the Spell file `file`, `development.apis`, if it isn't there.
   * - Left out, or no project's file:  nothing's named.
   */
  listInProject?(file: string, path: string): Promise<void>
  /** The text of every other Spell file beside this one:  what else may use what it declares. */
  otherSpellBeside(path: string): Promise<string[]>
  /**
   * The description of every other place beside this one (`<Name>.api.json5`), as `descriptionFromDisk()` reads it:
   * which lists are another place's.  Left out:  none.
   */
  otherDescriptionsBeside?(path: string): Promise<PlaceDescription[]>
  /**
   * Each deployment of the place named `place`, listed in the project's file of the Spell file `file` (epic `data` P49, Q49):
   * `"places": { "netbox": { "dev": { "at": "...", "key": "NETBOX_DEV_KEY" }, "production": { ..., "readOnly": true } } }`.
   * - The project's settings:  its file's over its group file's defaults (`withGroupDefaults()`).
   * - Left out, or none listed:  `undefined`.
   */
  deploymentsOf?(file: string, place: string): Promise<Record<string, Deployment> | undefined>
  /**
   * Write a file away from the project, on this machine only (epic `data` P49):  a private place's rows.
   * - `~` is the home folder;  missing folders are made.  Left out:  nothing is written, and it says so.
   */
  writeAway?(path: string, text: string): Promise<void>
  /** The names of what's in the folder on this disk at `path`:  left out, or no such folder, `undefined`.  A data folder's own files say what it holds. */
  namesInFolder?(path: string): Promise<string[] | undefined>
}

/** What a read through the Spell needs:  see `ReadThrough`. */
export type ReadThroughAsk = {
  /** The Spell:  a place and its types, with no key line. */
  spell: string
  /** The class each type compiles to, by its words. */
  types: Readonly<Record<string, string>>
  /** A type found by name, with no list, by its words:  a name to read one by. */
  byName?: Readonly<Record<string, string>>
  /**
   * A type that answers only a search, by its words:  the field to search, by Spell's name for it, and the text.
   * - `{ book: { field: "title", text: "dune" } }`
   */
  bySearch?: Readonly<Record<string, { field: string; text: string }>>
  /**
   * A type asked for by a query, by its words:  what to ask, each field by Spell's name for it (epic `data` P33).
   * - `{ forecast: { latitude: 52.52, longitude: 13.41 } }`
   */
  byQuery?: Readonly<Record<string, Readonly<Record<string, unknown>>>>
  /** Every request the program makes goes through this:  it can't write, and it stops at a size. */
  fetch: typeof globalThis.fetch
  /** A place server's run token, for a room or a folder behind one:  as a page it served has its own. */
  serverToken?: string
}

/** What one type's read found. */
export type ReadOfType = {
  /** How many rows came back. */
  rows: number
  /** Why it couldn't be read. */
  problem?: string
  /**
   * Nothing here can read it through the Spell:  a program reaches it through a server side, which holds its key (epic `data` T71).
   * - `rows` are the look's own.
   */
  readByTheLook?: boolean
}

/**
 * Compile `spell` and really read each type through it:  what each type found, and whatever the program complained of.
 * - Handed in because it runs `core`, which only a runner may load.
 * - NEVER throws for a read that fails:  it says so in that type's `problem`.
 */
export type ReadThrough = (
  ask: ReadThroughAsk
) => Promise<{ byType: Record<string, ReadOfType>; complaints: readonly string[] }>

/** Everything it's handed. */
export type IngestSettings = {
  /** Reaches the source.  A command's also reads a local file, by its `file:` address. */
  fetch: typeof globalThis.fetch
  /** Asks someone.  See `AskSomeone`. */
  ask: AskSomeone
  /** Its files. */
  files: IngestFiles
  /** Reads through the Spell. */
  readThrough: ReadThrough
  /** Asks the agent.  Left out:  only what can be worked out with no agent. */
  claude?: ClaudeRunner
  /** What the description says asked:  `Claude API`, `claude -p`. */
  claudeVia?: string
  /** A key's value by its name:  `undefined` when it isn't there.  Never written anywhere. */
  keyNamed?: (name: string) => string | undefined
  /** The session kept for a place after signing in to it:  `undefined` if it never did (epic `mockup` P12). */
  sessionNamed?: (place: string) => ReaderSession | undefined
  /** What time it is:  a test's clock. */
  now?: () => Date
  /** Waits:  a test's. */
  sleep?: (msec: number) => Promise<void>
  /** Opens a room:  left out, the platform's websocket. */
  Socket?: new (url: string, protocols?: string | string[]) => WebSocket
  /** Says how it's going, a line at a time. */
  say?: (line: string) => void
}

/** What `PlaceIngest.add()` is asked. */
export type IngestAsk = {
  /** The source's address. */
  address: string
  /** Its kind, in `core.place()`'s words:  left out, it's worked out from the address. */
  kind?: string
  /** The Spell file:  left out, it asks. */
  into?: string
  /** What the program calls the place:  left out, the agent's word, or the address's. */
  name?: string
  /** The NAME of the key it needs. */
  keySecret?: string
  /**
   * Where a token is made from that key, which is then what's sent (epic `data` P49):
   * `https://auth.acme.test/api-keys/{key id}/token`, the key holding `<key id>:<secret>`.
   */
  tokenFrom?: string
  /** It's read only, whatever its description offers:  `it is read only`, kept by every later update. */
  readOnly?: boolean
  /** How many rows a program asks for at a time:  `it gives up to 20 at a time`, kept by every later update. */
  rows?: number
  /** How often a program asks what changed, in seconds:  `check it every 30 seconds`, kept by every later update. */
  checkEvery?: number
  /**
   * Its real rows stay on this machine (epic `data` P49, J249):  no real value goes in its description, and the rows
   * it reads go in this folder, `spell place read-page`'s samples files.  `""`:  `~/.spell/places/<name>`.
   */
  dataIsPrivateIn?: string
  /** Where that key goes on a request:  left out, `Authorization: Bearer`. */
  keyGoes?: KeyGoes
  /** The name of the place whose kept session it reads as:  `spell place sign-in`'s (epic `mockup` P12). */
  signedIn?: string
  /** An address to read its docs at, over those it finds by itself. */
  docs?: string
  /**
   * Its OpenAPI description, an address or a file's `file:` address (epic `data` P49):  read whole as the source,
   * every list, write and action route from its schemas, none read until `spell place verify` tries them.
   */
  spec?: string
  /**
   * Its collections' paths under the address, for a source that doesn't list them.
   * - `name=path` names one:  `wiki pages=/page/summary/{name}`.
   * - A path with a name in braces is a collection found by name, with no list:  read by `samples`.
   */
  collections?: readonly string[]
  /**
   * Names to read a collection found by name by:  `Luke Skywalker`, `Tatooine`.
   * - `name=sample` is one collection's own:  `authors=OL79034A`.
   */
  samples?: readonly string[]
  /**
   * Fields holding a picture's id on another server, each `field=address`, the braces where the id goes
   * (epic `data` P29):  `cover_i=https://covers.openlibrary.org/b/id/{id}-M.jpg`.
   * - Each is tried on a row's value before it's written.
   */
  pictures?: readonly string[]
  /**
   * It may try a write of each kind (`--try-writes`;  epic `data` P30):
   * for a server that keeps nothing, as JSONPlaceholder keeps nothing, or one you don't mind writing to.
   * - `true`:  on its first list that can take them;  a list of names:  on each of those collections (epic `data` I108)
   * - Left out, it never writes.
   */
  triesWrites?: WritesAsked
}

/**
 * Where writes may be tried (`--try-writes [lists]`):  `true`, on the first list that can take them;
 * else on each collection named, by what Spell calls it.
 */
export type WritesAsked = true | readonly string[]

/**
 * One deployment of a place:  dev, staging, production (epic `data` P49, Q49, Q53), as the project's file lists it.
 * - The program's Spell names none:  it's picked when running (`SPELL_DEPLOYMENT`, `--deployment`).
 */
export type Deployment = {
  /** Its address, a path prefix and all:  `https://staging.acme.test/service/v1`. */
  at: string
  /** The NAME of its key, when it isn't the place's own. */
  key?: string
  /** Where its token is made, when it isn't the place's own. */
  tokenFrom?: string
  /** It takes no writes:  `--try-writes` and `spell place verify` refuse to write there. */
  readOnly?: boolean
  /** The folder of its saved answers, under the project's folder unless it starts `/` or `~`:  see `SavedAnswers`. */
  fixtures?: string
  /** It reads only from its saved answers:  every path, or these and what's under them. */
  offline?: boolean | string[]
}

/** What `PlaceIngest.verify()` is asked. */
export type VerifyAsk = {
  /** The deployment to try it on, by its name in the project's file:  left out, the first listed, else its own address. */
  deployment?: string
  /** It may try a write of each kind, as `IngestAsk.triesWrites`:  never on a read only deployment. */
  triesWrites?: WritesAsked
  /**
   * Save what it reads as the place's saved answers, scrubbed (`spell place verify --fixtures`):  into this folder,
   * or `true` for its deployment's `fixtures`.  Under the project's folder unless it starts `/` or `~`.
   */
  savesAnswers?: string | true
}

/** What one run did. */
export type IngestResult = {
  /** The Spell file. */
  file: string
  /** The description. */
  descriptionPath: string
  /** The description, as written. */
  description: PlaceDescription
  /** Did anything change:  `false` for a place the file already has. */
  wrote: boolean
  /** The Spell added or as it now stands. */
  spell: string
  /** What's different from the last look, in words for people. */
  changes: string[]
  /** What it couldn't change for them, in words for people:  a person has to. */
  couldntChange: string[]
  /** What compiling it said. */
  warnings: string[]
  /** A look again's:  what it took away, renamed and retyped, each in words for people (`spell place update --dry-run`). */
  wouldChange?: UpdateChanges
}

/** What a look again changes that a program reading the place may trip on, each in words for people. */
export type UpdateChanges = {
  /** Lists and fields gone, and the Spell's lines it takes out. */
  removed: string[]
  /** Types and fields going by other words. */
  renamed: string[]
  /** Fields holding something else, and the Spell's lines it changes. */
  retyped: string[]
  /** The Spell's lines and types it adds. */
  added: string[]
  /** Lists its server's description no longer names, kept as `spell place verify` read them. */
  kept: string[]
}

////////////////
// ## What it looked at
////////////////

/** How a source pages through a list, as far as it could see. */
export type PagingSeen = "none" | "next field" | "link header"

/**
 * A query parameter that searches a collection, found by trying it:  `?search=sky` answered fewer rows, each holding "sky".
 * - Only ever a read, as every look is.
 */
export type SearchSeen = {
  /** The parameter:  `search`. */
  param: string
  /** The field it searched, by the source's name:  `name`.  Empty when it searches all of each thing. */
  field: string
  /** It searches all of each thing, not one field:  its answers are ids, so nothing says where it matched (epic `data` P34). */
  searchesEverything?: boolean
  /** Its own address, under the place's, when it isn't its list's:  the Met Museum's `/v1.1/search`. */
  at?: string
}

/**
 * What ONE list takes besides paging, said one step in under its `live at` line (epic `data` P56's way):
 * from its OpenAPI description's questions, or seen when it was asked.
 * - Each field by the source's name:  `job_id`.
 * - Written as `it filters by job-id and session-id`, `it sorts with "order_by"` and `jobs can be sorted by:` with a
 *   `- "created at" as "created_at"` under it, `it searches names with "search"`:  lines a list already reads.
 */
export type ListTakes = {
  /** The fields it filters by, each asked one value:  `?job_id=...`. */
  filters?: string[]
  /** The filters its description gives that a try found it ignores:  left off, and kept off by every look again. */
  ignored?: string[]
  /** The fields it sorts by, a field's name as the sort, `-` before it the other way round:  `?_sort=title`. */
  sorts?: string[]
  /** What it calls its sort, when that isn't `sort`:  `order_by`. */
  sortedWith?: string
  /**
   * The orders its sort question names, each a value it takes:  `order_by=created_at`.
   * - `field`:  the field it's in order of, when the value names one;  left out, nothing says which (a `recency`),
   *   and no line is written for it.
   * - `descending`:  newest first;  left out, not known yet, so no line is written till a verify tries it.
   *   Found oldest first, no line either:  a named sort runs newest first only.
   */
  orders?: Array<{ as: string; field?: string; descending?: boolean }>
  /** Its search question, and the field a try found it searches:  no field, all of each thing, as far as it knows. */
  search?: { param: string; field?: string }
}

/** One collection, as it came back. */
export type CollectionLook = {
  /** Its name there:  the last part of its path, or a GraphQL field's. */
  name: string
  /** Its address under the place's, or a GraphQL field's name. */
  at: string
  /** Every row it read. */
  rows: Array<Record<string, unknown>>
  /** Where its rows are in an answer:  left out, the answer is the list. */
  rowsAt?: string
  /** Which field says where the next page is. */
  nextAt?: string
  /** How it searches, when trying it narrowed the rows:  see `SearchSeen`. */
  searchedBy?: SearchSeen
  /** How it pages. */
  paging: PagingSeen
  /** How many pages it read. */
  pagesRead: number
  /** How many rows it says it has in all. */
  rowsItSays?: number
  /** It has more than it read. */
  hasMore: boolean
  /**
   * The only fields its list gives of each row, besides the row's address:  PokéAPI's `name`.
   * - Its `rows` are then a few rows read whole from their addresses, each with what the list gave.
   */
  listsGive?: string[]
  /** The field holding each row's address, for a list that gives only a little of each:  its id, whatever the whole holds. */
  idAt?: string
  /**
   * Its next link asks for a `limit`, so it can be asked for more at a time.
   * - `false`:  it pages without one
   * - Left out:  one page
   */
  takesLimit?: boolean
  /** Found by name, with no list:  the names its rows were read by. */
  samples?: string[]
  /** The address it was asked at, when it answered from another (its `at`):  swapi's `/people`, answering from `/people/`. */
  movedFrom?: string
  /** Interesting headers of its first answer, as `PlaceLook.headers`. */
  headers?: Record<string, string>
  /** It answers only a search, with no list of them all:  Open Library's books, at `/search.json?q=...`. */
  searchedOnly?: boolean
  /** The word it was searched for, when `--collections` asked with one:  `dune`. */
  searchedFor?: string
  /**
   * What it's asked for by, each a query parameter it can't answer without, with what it was asked (epic `data` P33):
   * Open-Meteo's forecast, `{ latitude: "52.52", longitude: "13.41" }`.
   * - Its `at` is then without them.
   */
  askedBy?: Record<string, string>
  /**
   * Where ONE of its things is read by its id:  its description's own `GET` route, under the place's address, its brace
   * naming the field it's read by, `/types/{type_id}` (verify reads it there).
   * - Left out, from a description:  it offers none, and verify reads none.
   */
  oneAt?: string
  /**
   * The questions its description says it takes that another list's things answer, each with that list's address:
   * `{ owner_id: "/owners" }` (verify asks with that list's first thing, kept nowhere).
   */
  asksFrom?: Record<string, string>
  /** It answered with one thing, not a list:  that's its one row. */
  answersOne?: boolean
  /** It's ONE thing at its own address, not a list:  a server's status, `the server status lives at "/api/status"`. */
  isOne?: boolean
  /** Its list holds only ids, as it's read:  each read whole by id, a few of them (epic `data` P34). */
  ids?: Array<string | number>
  /** Its answer was too big to read whole:  a list of ids, read as far as it was. */
  isCut?: boolean
  /**
   * Its fields, from its OpenAPI description's schema (epic `data` P49):  read from the spec, not guessed from rows.
   * - Its `rows` may then be none:  a look at a spec reads none.
   */
  fields?: Record<string, FieldDescription>
  /** Where its things' schema is in the description:  `#/components/schemas/Tenant`. */
  schemaAt?: string
  /** What its description says can be done to it besides reading:  writes and action routes, by name. */
  operations?: Record<string, OperationDescription>
  /** The tag its description files it under:  `tenancy`. */
  tag?: string
  /**
   * How it pages by position, as its OpenAPI description says (epic `data` P56):  a list that pages unlike the place
   * says so one step in under its `live at` line.
   */
  pagesWith?: PagesWith
  /** What it takes besides paging, said under its own line:  see `ListTakes`. */
  takes?: ListTakes
}

/** Everything a look at a place found. */
export type PlaceLook = {
  /** The place's address, which may be above what was asked for. */
  address: string
  /** Its collections. */
  collections: CollectionLook[]
  /** Interesting headers of its first answer:  limits, versions, who may read it.  Never a cookie. */
  headers: Record<string, string>
  /** Its docs, as text, cut short. */
  docs?: string
  /** Where they were. */
  docsAt?: string
  /** The version it says it is, and where it said so. */
  version?: PlaceVersion
  /** The writes it offers, by name, for a place that lists them:  never tried. */
  writesOffered?: readonly string[]
  /** The lists it keeps under each thing of a collection:  a post's comments (`listsFoundUnder()`). */
  listsUnder?: readonly ListUnderSeen[]
  /** What it was seen to do when it was asked, of its first list:  see `ServerTakes`. */
  serverTakes?: ServerTakes
  /** What the program could call it, worked out from what it says of itself:  an account's handle. */
  nameSuggested?: string
  /** What the look had to say. */
  notes: string[]
  /** Where its OpenAPI description was, when the look was read from it whole (epic `data` P49). */
  specAt?: string
}

/**
 * What a web server was seen to do when it was asked (epic `data` T162):  each tried once, on its first list, with reads only.
 * - Tried, not read from docs:  a server that ignores the question answers as if it hadn't been asked.
 */
export type ServerTakes = {
  /** The fields that narrowed what it answered to the rows holding that value:  `it filters by cuisine`. */
  filters?: string[]
  /** The fields it answered in order by:  `it sorts by title`. */
  sorts?: string[]
  /** What it calls a sort, when it isn't `sort`:  `with "_sort"`. */
  sortedWith?: string
  /** The question naming the fields it should give:  `fields`. */
  fieldsNamedIn?: string
  /**
   * What it calls how many and where from, for a list it says nothing of paging:  `limit` and `offset`.
   * - Or what its OpenAPI description's lists take (epic `data` I140).
   */
  pagesWith?: PagesWith
}

/**
 * How a list pages by a row's position, as its OpenAPI description says (epic `data` I140):
 * `its next page is asked for with "limit" and "offset"`.
 */
export type PagesWith = {
  /** What it calls how many:  `limit`. */
  limit: string
  /** What it calls where from:  `offset`. */
  offset: string
  /** The most it gives at a time, when its OpenAPI description says (its limit's `maximum`):  `it gives up to 500 at a time`. */
  most?: number
}

/** A list a web server keeps under each thing of a collection, as a look found it (epic `data` P30). */
export type ListUnderSeen = {
  /** The collection whose things it's under, by its name there:  `posts`. */
  owner: string
  /** The collection the list is of, by its name there:  `comments`. */
  list: string
  /** Where it is, the thing's id in braces:  `/posts/{id}/comments`. */
  at: string
  /**
   * It's ONE thing under each, not a list:
   * a system's snapshot, `/instances/{id}/snapshot`.
   */
  isOne?: boolean
}

/** A source's own word for its version, and where it said so. */
export type PlaceVersion = {
  /** Its version. */
  says: string
  /** Where it said so:  `its address`, `the api-version header`, `its docs`. */
  where: string
}

////////////////
// ## The description
////////////////

/** What a field holds, as far as the samples show. */
export type FieldKind =
  | "text"
  | "number"
  | "yes or no"
  | "date"
  | "link"
  | "list of links"
  | "list of text"
  | "list of numbers"
  | "inside"
  | "object"
  | "nothing"

/** One field of a collection. */
export type FieldDescription = {
  /** What Spell calls it. */
  words: string
  /** What it holds. */
  type: FieldKind
  /** A real value. */
  example?: unknown
  /** What it means, from the agent's reading. */
  means?: string
  /** It's a number, written as text:  `"172"`. */
  writtenAsText?: boolean
  /** What it writes for no number:  `"unknown"`. */
  noNumberWords?: string[]
  /** It writes a comma between a number's whole part and its fraction, as its values show:  `"1,5"`, `"1.200,5"`. */
  decimalComma?: boolean
  /** The collection it links to, by address. */
  linksTo?: string
  /**
   * The collection whose things' ids it holds, as a read found them:  Open Library's book's `author_key`, some row of
   * which is an author it read by that name (epic `data` P29).
   * - It stays a property of its own, and a link loaded by it is written beside it (epic `data-explorer` P7):
   *   `its "author key" is a list of text`, `its "authors" is a list of authors, loaded by author key`.
   * - The importer's one way to write an id link:  never `the author whose id is its ...` (epic `data` P54's `loads`).
   */
  idOf?: string
  /**
   * Each link it holds comes with its name, PokéAPI's `{ "name": "hp", "url": "https://..." }` (epic `data` I47).
   * - Linking to no collection asked for, it's held whole as the place's name type, `a poke api name`, never read:
   *   so `the name of the stat of stat` is `hp`, not its address.
   */
  isNamedLink?: boolean
  /** Why the Spell leaves it out. */
  leftOut?: string
  /** The line naming it needs its words in quotes:  they hold one the plain form stops at, like `in`. */
  wordsInQuotes?: boolean
  /** A field holding one object each:  the fields inside it, a type of their own in the Spell, never a path with dots. */
  inside?: Record<string, FieldDescription>
  /** Its `inside` is each item of a list:  PokéAPI's `types`, `[{ "slot": 1, "type": ... }]`. */
  isListInside?: boolean
  /** It holds what holds it, the same fields:  PokéAPI's chain's `evolves_to`, a list of chains. */
  isItsOwner?: boolean
  /**
   * Its schema doesn't fix its shape:  an object with any fields, an API's `meta` (`additionalProperties: true`).
   * - Its type is `object`, written `its "meta" is an object`:  held whole, every key and what's inside, whatever its
   *   rows hold;  never a thing of the keys rows show, which would drop the ones it doesn't name.
   */
  isFreeForm?: boolean
  /**
   * Its schema names some of its fields, `inside`, and lets it hold others too (`additionalProperties: true`):
   * its type is an object type, `an "asset meta" is an object`, which keeps every key it's given, its known ones typed.
   */
  keepsEveryKey?: boolean
  /**
   * The unit its answer says it's in (epic `data` P33):  Open-Meteo's `"hourly_units": { "temperature_2m": "°C" }`.
   * - One of Spell's units (`°C`, `mm`, `km/h`), it's written as that measure:
   *   `its "temperature" is a temperature in °C`.
   */
  unit?: string
  /** It names the units of another field's fields, by the source's name:  Open-Meteo's `hourly_units`, of `hourly`. */
  unitsOf?: string
  /**
   * Its `inside` came as lists side by side, each item one place in all of them (epic `data` P33):
   * Open-Meteo's `"hourly": { "time": [...], "temperature_2m": [...] }`.
   * - The core reads them so:  `rowsOfListsSideBySide()`.
   */
  isSideBySide?: boolean
  /**
   * Its `inside` came as a map by a code, each key a thing's `code` (epic `data` P35):
   * REST Countries' `"currencies": { "EUR": { "name": "Euro" } }`, `"languages": { "fra": "French" }` (its `name`).
   * - The core reads it so, where a list of things with a `code` is declared:  `rowsOfMapByKey()`.
   */
  isByCode?: boolean
  /**
   * It holds a picture's id, and this is where its pictures are, the braces where the id goes (epic `data` P29):
   * `https://covers.openlibrary.org/b/id/{id}-M.jpg`.
   * - Tried on a value, which answered a picture.
   */
  pictureAt?: string
  /** Every thing has one, its schema says:  `required text`.  Never a field the server writes itself. */
  isRequired?: boolean
  /**
   * A yes or no, or a list of choices, its schema says can be `null` (`nullable`, `type: [..., "null"]`,
   * `anyOf: [{ type: "boolean" }, { type: "null" }]`, an `enum` holding `null`):  `its "passed" is yes, no or nothing`,
   * `its "outcome" as one of passed, failed or nothing`, so a `null` reads as nothing, not no nor its first choice.
   */
  canBeNothing?: boolean
  /** The server writes it, and takes no write of it:  its schema's `readOnly`. */
  isReadOnly?: boolean
  /** Its only legal values, by its schema:  `one of active, planned or retired`. */
  choices?: string[]
  /** Its least length, in letters. */
  minLetters?: number
  /** Its most length, in letters. */
  maxLetters?: number
  /** A number's least. */
  minimum?: number
  /** A number's most. */
  maximum?: number
  /** Its schema's format, when it says more than its kind:  `date-time`, `uuid`, `uri`. */
  format?: string
  /**
   * Where its schema is in the place's OpenAPI description:  `#/components/schemas/Tenant/properties/name`.
   * - NOT `$ref`, which is Spell's own reference key in saved data.
   */
  schemaAt?: string
  /**
   * Where the schema of what its `inside` holds is, when that's a schema of its own (epic `data` I106):
   * NetBox's module bay's `module_bay_types`, each a `#/components/schemas/BriefModuleBayType`.
   * - Names the type inside, `module bay type summary`:  never the owner's name and the field's.
   */
  insideSchemaAt?: string
  /**
   * What a person called the type its `inside` holds, in the place's Spell:  `asset meta` for an asset's `meta`.
   * - Its name before any the writer would choose, so a later write keeps it.
   * - Kept only when it's free:  not a collection's type, nor one of Spell's own.
   */
  insideType?: string
}

/**
 * Whether something of a place was tried against a running server, and how it went (epic `data` P49, J254):
 * kept only in the description, never in the Spell.
 */
export type PlaceState = {
  /**
   * - `unverified`:  from the description only, never tried
   * - `untyped`:  no schema said its fields:  a read fills them
   * - `verified`:  tried, and it answered as described
   * - `failed`:  tried, and it didn't
   * - `disabled`:  its thing's line turns it off, so it's never tried
   */
  is: "unverified" | "untyped" | "verified" | "failed" | "disabled"
  /** When it was tried, in ISO. */
  at?: string
  /** The deployment it was tried on:  `dev`. */
  deployment?: string
  /** The status it answered with. */
  status?: number
  /** Why it failed, in words for people:  a write's, the server's own (epic `data` I137). */
  reason?: string
  /** A write that was taken:  was what was added there when it was read again?  Left out:  nothing said where. */
  keeps?: boolean
  /** How many rows a read found. */
  rows?: number
  /** Nothing here can read it through the Spell:  its rows are the look's own (see `ReadOfType`). */
  readByTheLook?: boolean
}

/** A write or an action route its description offers, on one collection (epic `data` P49). */
export type OperationDescription = {
  /** Its method:  `POST`, `PATCH`, `DELETE`. */
  method: string
  /** Its address under the place's, the thing's id in braces:  `/api/core/background-tasks/{id}/enqueue/`. */
  at: string
  /** What it takes, each brace and body field, its kind from the schema:  `{ id: "number" }`. */
  params?: Record<string, FieldKind>
  /** Where its body's schema is in the description. */
  bodyAt?: string
  /** Whether it was tried, and how it went. */
  state?: PlaceState
}

/** One collection of a place. */
export type CollectionDescription = {
  /** Its type's words:  `film`. */
  type: string
  /** Its address under the place's. */
  at: string
  /** What it holds, from the agent's reading. */
  about?: string
  /** How many rows were read, and whether there are more. */
  rowsSeen: number
  /** How many it says it has. */
  rowsItSays?: number
  /** Which field says which row is which.  Left out:  rows share no identity. */
  idField?: string
  /** The id is a whole address. */
  idIsAnAddress?: boolean
  /** How it pages. */
  paging: PagingSeen
  /** Where its rows are in an answer. */
  rowsAt?: string
  /** Which field says where the next page is. */
  nextAt?: string
  /** The only fields its list gives of each row, besides its address:  the rest is read from there. */
  listsGive?: string[]
  /**
   * It can be asked for more at a time:  its next link asks for a `limit`.
   * - `false`:  it pages without one
   * - Left out:  one page
   */
  takesLimit?: boolean
  /** Found by name, with no list (its `at` says where the name goes, `{name}`):  the names it was read by. */
  samples?: string[]
  /** How it searches, when trying it narrowed the rows:  `it searches names with "search"`. */
  searchedBy?: SearchSeen
  /** It answers only a search, with no list of them all:  `books are searched at "/search.json"`. */
  searchedOnly?: boolean
  /** The word it was searched for, which a read through the Spell searches for again:  `dune`. */
  searchedFor?: string
  /**
   * The fields it's asked for by, by the source's names, with what it was asked (epic `data` P33):
   * `{ latitude: "52.52", longitude: "13.41" }`, which a read through the Spell asks again.
   * - `forecasts are asked for by their latitude and longitude`
   */
  askedBy?: Record<string, string>
  /**
   * Where ONE of its things is read by its id:  its description's own `GET` route, under the place's address, its brace
   * naming the field it's read by, `/types/{type_id}` (verify reads it there).
   * - Left out, from a description:  it offers none, and verify reads none.
   */
  oneAt?: string
  /**
   * The questions its description says it takes that another list's things answer, each with that list's address:
   * `{ owner_id: "/owners" }` (verify asks with that list's first thing, kept nowhere).
   */
  asksFrom?: Record<string, string>
  /**
   * The lists it keeps under each of its things, by the collection each is of,
   * at an address with the thing's id in braces (epic `data` P30):  `{ comments: "/posts/{id}/comments" }`.
   */
  listsUnder?: Record<string, string>
  /**
   * Each of its things is ONE thing under a thing of another collection, read from there:
   * a system's snapshot, with no list of its own.
   * - Where:  the owner's `listsUnder`;  its own `at` is that address too, `snapshots are found at "..."`.
   */
  isOneUnder?: boolean
  /**
   * It's ONE thing at its own address, not a list:  a server's status, `the server status lives at "/api/status"`.
   * - Its description says its answer is one object;  or, saying nothing of it, a read found one (`spell place verify`).
   */
  isOne?: boolean
  /** Why the Spell leaves it out. */
  leftOut?: string
  /**
   * Its server's own description doesn't name it, but `spell place verify` read it for real, so `spell place update`
   * keeps it, its type and its lines:  when it was read, and on which deployment, in words for people.
   * - Written by `spell place update`;  a later update that finds it in the description again takes it away.
   */
  notInItsDescription?: string
  /**
   * The most bytes verify and a look read of its one answer, when that's more than every other list's 2 MB:
   * a list answered whole, too big for that, `maxSize: 8000000`.
   * - Written by a person, in the description:  only verify and a look are held to a size;  a read through the Spell
   *   takes its answer whole.  Every look again keeps it.
   */
  maxSize?: number
  /**
   * How often a program reads it again, in seconds, when that isn't the place's (`about.checkEvery`):
   * `check it every 30 seconds`, one step in under its line.
   * - Written by a person, in the description:  every look again keeps it, as its other settings.
   */
  checkEvery?: number
  /**
   * For how long what it read is used as it is, in seconds:  `it is fresh for 10 minutes`, one step in under its line.
   * - Written by a person, in the description:  every look again keeps it.
   */
  freshFor?: number
  /**
   * What it reads never changes, so it's read once a page:  `it never changes`, one step in under its line.
   * - Written by a person, in the description:  every look again keeps it.
   */
  neverChanges?: boolean
  /**
   * Whether it was tried, and how it went (epic `data` P49):  a read through the Spell, or `spell place verify`.
   * - It was `readThrough`, which an older description still says:  read as this (`descriptionFromDisk()`).
   */
  state?: PlaceState
  /** Where its things' schema is in the place's OpenAPI description. */
  schemaAt?: string
  /** The tag its description files it under:  a large place's types go in a file per tag. */
  tag?: string
  /** What else can be done to it, by name:  `add`, `change`, `delete`, and each action route's verb, `enqueue`. */
  operations?: Record<string, OperationDescription>
  /**
   * How it pages by position, as its OpenAPI description says (epic `data` P56):
   * where it isn't the place's way, its own line says it, under its `live at` line.
   */
  pagesWith?: PagesWith
  /** What it takes besides paging, said one step in under its `live at` line:  see `ListTakes`. */
  takes?: ListTakes
  /** Each field, by the source's name for it. */
  fields: Record<string, FieldDescription>
}

/** A place's description:  `<Name>.api.json5`, beside its Spell file, `<Name>.api.spell`. */
export type PlaceDescription = {
  /** What and where it is, and when it was looked at. */
  about: {
    /** What the program calls it. */
    name: string
    /** Its kind, in `core.place()`'s words. */
    kind: string
    /** Its address. */
    address: string
    /** When it was looked at, in ISO. */
    lookedAt: string
    /** A short hash of the collections, fields and their types it saw:  what says the shape changed. */
    fingerprint: string
    /** The source's own word for its version.  Many name none:  then only the date and the fingerprint say. */
    version?: PlaceVersion
    /** The NAME of the key it needs, never the key. */
    keySecret?: string
    /** Where a token is made from that key:  `it is authenticated with a token from "..."` (epic `data` P49). */
    tokenFrom?: string
    /** It was asked to be read only (`--read-only`):  `it is read only`, whatever its description offers. */
    readOnly?: boolean
    /** The rows a program asks for at a time it was given (`--rows`):  `it gives up to 20 at a time`. */
    rows?: number
    /** How often it was asked to be checked, in seconds (`--check-every`):  `check it every 30 seconds`. */
    checkEvery?: number
    /** Its real rows stay on this machine, in this folder:  `its data is private, located in "..."` (epic `data` P49). */
    privateDataIn?: string
    /** Where that key goes on a request:  left out, `Authorization: Bearer`. */
    keyGoes?: KeyGoes
    /** The name of the session it's read as, never the session. */
    signedIn?: string
    /** It answered without the key too, so it takes it only when it's set:  GitHub's, 60 requests an hour without. */
    keyIfSet?: boolean
    /** Who read the samples:  `Claude API`, `claude -p`, or nobody. */
    readBy: string
    /** Where its docs were. */
    docsAt?: string
    /** Where its OpenAPI description was, when the place was read from it whole (epic `data` P49). */
    specAt?: string
    /** The collections it was asked to look at, `--collections` as given:  looking again looks at only these. */
    collectionsAsked?: string[]
    /** The fields it was told hold a picture's id, `--pictures` as given:  looking again tries them again. */
    picturesAsked?: string[]
  }
  /** What it can do, in plain words. */
  canDo: {
    /** Read:  always, as it's been read. */
    read: string
    /**
     * Write:  what it seems to offer, never tried;  or, tried with `--try-writes`, what each answered.
     * - The tried words are worked out from each write's `state` (`writeWordsFor()`):  never a record of their own.
     */
    write: string
    /** Telling what changed. */
    live: string
    /** How it limits who asks. */
    limits: string
    /** Whether a page in a browser can reach it. */
    browsers: string
  }
  /** Each collection, by what Spell calls it:  `films`. */
  collections: Record<string, CollectionDescription>
  /**
   * What a person should know, as this look found it:  each look says them all again (epic `data` I54).
   * - A read through the Spell (`No row read filled ...`), the look itself, the pictures tried, a line left out.
   */
  notes: string[]
  /**
   * What the agent said someone using it should know:
   * kept from look to look, as a look with the same shape doesn't ask it again.
   * - Left out:  a description from before (epic `data` I54), whose notes are sorted once, on its next look.
   */
  agentNotes?: string[]
  /** What Spell has no words for yet. */
  spellCantSay: string[]
  /**
   * The lines Spell couldn't read, by their key (`SpellLine.key`), with why:  any other line the ingest writes, left
   * out by itself, so one line never stops a whole place.  Said again each time it compiles.
   */
  linesLeftOut?: Record<string, string>
  /** How often to ask it what changed, in seconds. */
  checkEverySeconds?: number
  /** The most requests a second its docs ask for:  `it takes up to 80 requests a second`, the Met Museum's (epic `data` P34). */
  mostPerSecond?: number
  /** What it was seen to do when it was asked:  its lines say what it filters, sorts, pages and gives. */
  serverTakes?: ServerTakes
  /** The Spell, a line at a time, as it was last written:  a person's copy may differ. */
  spell: string[]
}

/**
 * A description as it's written:  what every collection agrees on, once, in `allCollections`;
 * each collection only what differs.  `descriptionOnDisk()` and `descriptionFromDisk()` turn one into the other.
 */
export type PlaceDescriptionOnDisk = Omit<PlaceDescription, "collections"> & {
  /** Each collection's settings, when every one has the same:  its id's field, how it pages, where its rows are ... */
  allCollections?: Partial<CollectionDescription>
  /** Each collection, by what Spell calls it, without what `allCollections` says. */
  collections: Record<string, Partial<CollectionDescription>>
}

/**
 * A signed-in session, as the reader needs it (epic `mockup` P12):  no node here, so it's handed in.
 * - The cookies go on each request, and its secrets are taken out of whatever comes back.
 */
export type ReaderSession = {
  /** The place's name. */
  place: string
  /** Every cookie with an end has passed it. */
  hasEnded: boolean
  /** Every value that must never be written down. */
  secrets: readonly string[]
  /** The `Cookie` header for a request to `url`:  none for anywhere else. */
  cookieFor(url: string): string | undefined
  /** Was a request to `from` sent to `to` to sign in? */
  sentToSignIn(from: string, to: string): boolean
}
