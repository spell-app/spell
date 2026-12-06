import { proto, snakeCase } from "spell/util"
import {
  DATA_FOLDER,
  PERSONAL_FOLDERS,
  SPACE_FOLDER_CHECKS_AT_MOST_EVERY,
  SPACE_FOLDERS_PREFIX,
  SPACE_ROOMS_PREFIX,
  MODEL_KINDS,
  airtableBaseIn,
  authenticatedPlaceAddress,
  isPlaceServerAddress,
  placeIdFor
} from "spell/places/places.types"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { Wording } from "spell/parser/spell/rules/expressions"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { SpellStatement } from "spell/parser/spell/rules/Statement"
// Import directly to avoid circular import
import { TypeDeclaration } from "spell/parser/spell/rules/classes/TypeDeclaration"
import { CollectionAt } from "./CollectionAt"
import { ListsUnder } from "./ListsUnder"
import { OneThingAt } from "./OneThingAt"
import { DefinePropertyHas } from "spell/parser/spell/rules/classes/DefinePropertyHas"
import { OperationAt, type OperationValue } from "./OperationAt"
import { PlaceDetail, textIn, type PlaceDetailValue } from "./PlaceDetail"
import {
  COLLECTION_NAME,
  PLACE_KIND_ABILITIES,
  isPaceDetail,
  isPlaceTypeReadOnly,
  listsOwnEntryUnder,
  placeKindWords
} from "./places.shared"
import { listUnderDetail } from "./ListLoadedFrom"
import { TypeLoadedFrom } from "./TypeLoadedFrom"

/** The kinds a person can pick a file of:  `a json file you pick`, `a csv file ...`, `an excel file ...`. */
export const PICKED_FILE_KINDS = new Set(["file", "sheet", "excel file"])

/** The kinds of place a page reads through its page server when they're authenticated:  see `servedAtFor()`. */
const READ_THROUGH_PAGE_SERVER = new Set(["web server", "graphql server", ...Object.keys(MODEL_KINDS)])

/** A key in an address, which anyone reading a browser program can read:  `?key=...`, `user:secret@`. */
const KEY_IN_ADDRESS = /[?&](?:api[_-]?key|key|token|secret|access[_-]?token)=|\/\/[^/@\s]+:[^/@\s]+@/i

/**
 * What each word has been found to read as, by language:  reading a word rule's word tokenizes it, and this test runs on
 * every line of a program.
 */
const WORDS_READ = new Map<string, boolean>()

/** An account's name, as the protocol has it:  a DID. */
const ACCOUNT_DID = /^did:(?:plc|web):[A-Za-z0-9._:%-]+$/

/** An AT Protocol Space's address:  `at://<its owner's DID>/space/...`. */
const ATMOSPHERE_SPACE = /^at:\/\/did:(?:plc|web):[^/\s]+\/space\/\S+$/

/** The start of a collection's name:  a domain, backwards, of two parts or more. */
const CORNER_NAME = /^[a-z][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)+$/i

/** A data folder's name alone, `"recipes"`:  no slash, dot or colon, so it's no web address. */
const FOLDER_NAME = /^[\p{L}\p{N}][\p{L}\p{N} _-]*$/u

/** A CSV file's name alone, `"tasks.csv"`:  the program's own, in its project data folder (epic `language` T65). */
const CSV_FILE_NAME = /^[\p{L}\p{N}][\p{L}\p{N} _-]*\.csv$/iu

/** A JSON file's name alone, `"recipes.json"`:  the program's own, in its project data folder (epic `mockup` P21). */
const JSON_FILE_NAME = /^[\p{L}\p{N}][\p{L}\p{N} _-]*\.json$/iu

/**
 * `create_place` rule:  a program's data lives here (epic `data` P11, Q2).
 * - e.g. `family cookbook is a web server at "https://api.example.com/v1"`:  the ONE line a different back-end changes.
 * - e.g. `family cookbook is a database on this device`, `family cookbook is an in memory database`:  a kind with no address.
 * - e.g. `family cookbook is a personal atmosphere account`:  each person brings their own, so an address is optional:
 *   given, it's the corner of each account the program's records go in (`at "com.example.cookbook"`).
 * - `at` and `from` mean the same:  never read only.
 * - e.g. `family cookbook is a supabase project at "..."`:  a kind a library adds, a type made from `place`.
 * - The lines under it say the rest (`PlaceDetail`), and name its operations.
 * - Declares a type and its one instance, the variable `family_cookbook`, as `solitaire is an app` does.
 * - e.g. `family cookbook is an atmosphere account at "did:plc:abc123"`:  one account's records, anyone's to read (epic `data` P16).
 * - e.g. `family cookbook is an atmosphere space at "at://did:plc:abc123/space/family"`:  a group's own private space,
 *   every member writing to it (epic `data` Q32).
 *   - Only the words for now:  it compiles, and reading one says Spell can't reach those yet, until epic `atmosphere` takes
 *     Spaces out of trial.
 * - e.g. `family cookbook is an airtable at "appXXXXXXXXXXXXXX"`:  a base, through a server side that holds its key (epic `data` P19).
 * - A PROJECT DATA FOLDER, a data folder in spaces, served by the page server (epic `atmosphere` P1, `folderAddressFor()`):
 *   - `family cookbook is a data folder at "owen@spell/recipes"`:  a full address, that folder in that space
 *   - `... at "recipes"`:  a name alone, the program's own folder, shared by everyone who runs it (`<project>/__data/recipes`)
 *   - `... at personal "recipes"`:  one for each person, in their own space (`owen@spell/__data/recipes`)
 *   - Any other address is a folder on a web server, as before (`"recipes/"`, `"https://..."`).
 * - A SPACE'S LIVE ROOM, a room at a Spell address (epic `atmosphere` P36, `roomAddressFor()`):
 *   `team chat is a room at "events_team@rs/messages"` is the page server's room of that space's `messages`,
 *   written as each page's person, so the space's own checks hold.
 *   - Any other room's address is a referee's, as before (`"wss://..."`, `"/api/rooms/recipes"`).
 * - A PROGRAM'S OWN CSV FILE, in its project data folder (epic `language` T65, `csvAddressFor()`):
 *   `task sheet is a sheet at "tasks.csv"`, a file's name alone, is `<project>/__data/tasks.csv`, written through the page
 *   server, so it takes writes as a sheet at a place server does.
 *   - Any other sheet's address is a file at that address, read only (`"./tasks.csv"`, `"https://..."`).
 * - A PROGRAM'S OWN JSON FILE, the same way (epic `mockup` P21, `jsonAddressFor()`):
 *   `recipe file is a json file at "recipes.json"` is `<project>/__data/recipes.json`, plain JSON the page server
 *   writes whole, `{ "recipes": [...] }`.
 *   - `check it every` below what its server takes (`SPACE_FOLDER_CHECKS_AT_MOST_EVERY`) is raised to it,
 *     and the line says so.
 * - What it can't do is said here, at this line:
 *   - a key in its address won't compile
 *   - a place that can't announce what changed warns, unless it says how often to ask
 *   - An atmosphere account warns of what no referee can promise, and that everything in it is public (`warnOfNoReferee()`).
 *   - An Airtable warns of the last save winning, of fields it works out, of its limits, of a missing id column or key (`warnOfAirtable()`).
 * - A FILE A PERSON PICKS, on their own computer, with no address (epic `editor` P41, Q67's B and C, the same place):
 *   `family cookbook is a json file you pick`, `... a json file on this device`;  a csv file and an excel file too.
 *   - Compiles to `picked: true`:  core's `PickedFilePlace` (`spell/places`), which keeps a copy on this device and
 *     saves back to the file where the browser can.
 *   - `on this device` here is never the browser's own database (`database on this device`):  a kind must come first.
 * - Compiles to its class, then `core.place()`, handed everything the lines say.
 */
export class CreatePlace extends TypeDeclaration<
  "type|aka?|kind?|superType?|personal?|address?|picked?|each_tab?|with_nested_statements?|body?",
  {
    placeKind?: string
    /** A file on this computer a person picks or drops, with no address (`picked_file`, epic `editor` P41). */
    picked?: boolean
    /** A project data folder's address on the page server, as `folderAddressFor()` worked it out. */
    folderAt?: string
    /** The address of the project it.s in, `@acme/jobs`, looked up while parsing:  for `servedAtFor()`. */
    projectAt?: string
    /** Its type, as its line declared it:  the types saved in it are found through it (`P.TypeScope.savedHere`). */
    placeType?: P.TypeScope
  }
> {
  @proto static priority = Priority.declaration + 1
  @proto static declares: P.DeclaresSpec = { kind: "type", name: "type" }

  /**
   * Quick test:  no article first, and `is` with something after it that could say where.
   * - So an editor doesn't offer `is a ...` after just any words, e.g. `set y`.
   */
  test(scope: P.Scope, tokens: P.Token[], start = 0) {
    const { lang } = SP.Language.of(scope)
    const reads = (ruleName: string, token: P.Token | undefined) => {
      if (!(token instanceof P.WordToken)) return false
      const key = `${lang}\n${ruleName}\n${token.value}`
      let answer = WORDS_READ.get(key)
      if (answer === undefined) WORDS_READ.set(key, (answer = Wording.reads(scope, ruleName, `${token.value}`)))
      return answer
    }
    if (reads("indefinite_article", tokens[start])) return false
    const is = tokens.findIndex((token, index) => index > start && reads("is_or_is_not", token))
    if (is < 0 || !tokens[is + 1]) return false
    return super.test(scope, tokens, start)
  }

  /** A kind spell knows, or a type made from `place`;  anything else isn't ours. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    return match && this.placeChecked(match)
  }

  /**
   * `match`, a line that reads as a place, checked as a place:
   * - its kind and folder noted
   * - refused for what it can't be, and warned of what it can't do
   * - `undefined`:  it isn't one of ours after all
   */
  protected placeChecked(match: P.MatchFor<this>): P.Match | undefined {
    const { scope } = match
    const { superType, address, personal } = match.groups
    if (superType) {
      const { scopeType } = superType.data as { scopeType?: unknown }
      if (!(scopeType instanceof P.TypeScope) || !scopeType.isA("Place")) return undefined
    }
    const language = SP.Language.of(scope)
    // `call native ...` calls the project's code, so `native` can't name a place
    if (/^native$/i.test(`${match.groups.type.raw ?? match.groups.type.value}`.trim())) {
      return SpellStatement.refuse(match, language.parserMessage("place-named-native"))
    }
    // Owen, 2026-11-09 (epic `language` P40):  "Let's not have `file` mean `json-file`, make it explicit"
    if (match.groups.kind && Wording.meaningOf(match.groups.kind) === "plain_file") {
      return SpellStatement.refuse(match, language.parserMessage("say-json-file"))
    }
    if (address && KEY_IN_ADDRESS.test(textIn(address))) {
      return SpellStatement.refuse(match, language.parserMessage("key-written"))
    }
    const placeKind = this.placeKindOf(match)
    if (placeKind) match.data.placeKind = placeKind
    if (match.groups.picked) {
      // only a file can be picked:  any other kind isn't ours
      if (!PICKED_FILE_KINDS.has(placeKind ?? "")) return undefined
      match.data.picked = true
    }
    // `personal` goes only with a data folder:  another reading of the words may take it (`atmosphere personal`)
    if (personal && match.data.placeKind !== "data folder") return undefined
    if (personal && !FOLDER_NAME.test(textIn(address))) {
      return SpellStatement.refuse(
        match,
        language.parserMessage("personal-folder-a-name", { address: textIn(address) })
      )
    }
    const folderAt = this.folderAddressOf(match)
    if (folderAt) match.data.folderAt = folderAt
    const projectAt = projectAddressOf(match.scope)
    if (projectAt) match.data.projectAt = projectAt
    const refused = this.refuseTakenNames(match)
    if (refused !== match) return refused
    const notAnAddress = this.refuseAtmosphereAddress(match) ?? this.refuseAirtableAddress(match)
    if (notAnAddress) return notAnAddress
    this.warnIfItCantSay(match)
    this.warnIfKeyGoesNowhere(match)
    this.warnIfCheckedTooOften(match)
    this.warnOfNoReferee(match)
    this.warnOfAirtable(match)
    return match
  }

  /** Its kind's word, as `core.place()` knows it:  what its line says, `web server`;  a type made from `place`, none. */
  protected placeKindOf(match: P.MatchFor<this>): string | undefined {
    const { kind } = match.groups
    return kind ? placeKindWords(Wording.meaningOf(kind) ?? "") : undefined
  }

  /**
   * Where a data folder keeps its things, as the page server serves them:  `folderAddressFor()`;  a room at a space,
   * `roomAddressFor()`;
   * a sheet that's the program's own CSV file, `csvAddressFor()`;  a json file that's its own JSON file,
   * `jsonAddressFor()`;  any other kind, none.
   */
  protected folderAddressOf(match: P.MatchFor<this>): string | undefined {
    const { placeKind, picked } = match.data
    if (picked) return undefined
    if (placeKind === "data folder") return CreatePlace.folderAddressFor(match)
    if (placeKind === "room") return CreatePlace.roomAddressFor(match)
    if (placeKind === "file") return CreatePlace.jsonAddressFor(match)
    return placeKind === "sheet" ? CreatePlace.csvAddressFor(match) : undefined
  }

  /** An atmosphere account's address has to be what the protocol can read:  a DID, or the start of a collection's name. */
  private refuseAtmosphereAddress(match: P.MatchFor<this>): P.Match | undefined {
    const { placeKind } = match.data
    const address = textIn(match.groups.address)
    const language = SP.Language.of(match.scope)
    if (placeKind === "atmosphere account" && !ACCOUNT_DID.test(address)) {
      return SpellStatement.refuse(match, language.parserMessage("atmosphere-not-an-account", { address }))
    }
    if (placeKind === "atmosphere space" && !ATMOSPHERE_SPACE.test(address)) {
      return SpellStatement.refuse(match, language.parserMessage("atmosphere-not-a-space", { address }))
    }
    if (placeKind === "personal atmosphere account" && match.groups.address && !CORNER_NAME.test(address)) {
      return SpellStatement.refuse(match, language.parserMessage("atmosphere-not-a-corner", { address }))
    }
    return undefined
  }

  /** An Airtable's address has to name a base:  `appXXXXXXXXXXXXXX`, Airtable's address for one, or a place server that holds one. */
  private refuseAirtableAddress(match: P.MatchFor<this>): P.Match | undefined {
    if (match.data.placeKind !== "airtable") return undefined
    const address = textIn(match.groups.address)
    if (isPlaceServerAddress(address) || airtableBaseIn(address)) return undefined
    return SpellStatement.refuse(match, SP.Language.of(match.scope).parserMessage("airtable-not-a-base", { address }))
  }

  /**
   * SIDE EFFECT:  says, at this line, what an Airtable can't promise (epic `data` P19, T11, I5):
   * - two people on one field:  the last save wins, with no notice, and an edit in Airtable's own window is the same
   * - it works some fields out, and can't be asked which from here:  a write to one is refused when it runs
   * - each page of a read is a request, and plans cap them
   * - with no id column, Airtable makes the id, so a new row sent again can double;  with no key named, it can't be reached
   */
  private warnOfAirtable(match: P.MatchFor<this>): void {
    if (match.data.placeKind !== "airtable") return
    const language = SP.Language.of(match.scope)
    SP.SpellWarnings.note(match, language.parserMessage("airtable-last-save-wins"))
    SP.SpellWarnings.note(match, language.parserMessage("airtable-worked-out-fields"))
    SP.SpellWarnings.note(match, language.parserMessage("airtable-calls-count"))
    const details = () => CreatePlace.detailsOf(match)
    SP.SpellWarnings.noteIf(
      match,
      language.parserMessage("airtable-no-id-column"),
      () => details().idColumn === undefined
    )
    const isItsOwnServer = isPlaceServerAddress(textIn(match.groups.address))
    const needsKey = language.parserMessage("airtable-needs-key")
    SP.SpellWarnings.noteIf(match, needsKey, () => !isItsOwnServer && details().keyNamed === undefined)
  }

  /**
   * SIDE EFFECT:  says, at this line, what a place with no referee can't promise (Q13, T9, T10):
   * - everything in it is public, for good
   * - each person can change only their own, and `everyone here` isn't who's looking
   * - it hands out pages and nothing else, so `where` and `sorted by` happen in the browser, and it holds no decimal numbers
   * - an account named under it, or a collection's name, has to be one the protocol can read:  won't compile
   */
  private warnOfNoReferee(match: P.MatchFor<this>): void {
    const { placeKind } = match.data
    if (!placeKind || !PLACE_KIND_ABILITIES[placeKind]?.hasNoReferee) return
    const language = SP.Language.of(match.scope)
    const words = { kind: language.placeKindWord(placeKind) }
    SP.SpellWarnings.note(match, language.parserMessage("atmosphere-public", words))
    SP.SpellWarnings.note(match, language.parserMessage("atmosphere-your-own", words))
    SP.SpellWarnings.note(match, language.parserMessage("atmosphere-reads-here", words))
    SP.SpellWarnings.refuseIf(
      match,
      () => atmosphereLineProblem(match) ?? "",
      () => atmosphereLineProblem(match) !== undefined
    )
  }

  /** SIDE EFFECT:  a line says where a key goes, and no line names one:  it'd go nowhere, so it says. */
  private warnIfKeyGoesNowhere(match: P.MatchFor<this>): void {
    const details = () => CreatePlace.detailsOf(match)
    const message = SP.Language.of(match.scope).parserMessage("key-goes-with-no-key")
    SP.SpellWarnings.noteIf(match, message, () => details().keyGoes !== undefined && details().keyNamed === undefined)
  }

  /**
   * SIDE EFFECT:  a plain web server can't announce what changed:  say so, unless a line under it says how often to ask,
   * or where it tells of its changes (`AnnouncesChanges`).
   */
  private warnIfItCantSay(match: P.MatchFor<this>): void {
    const { placeKind, picked } = match.data
    // a file a person picks says what changed:  it watches the file (epic `editor` P41)
    if (picked) return
    const abilities = placeKind ? PLACE_KIND_ABILITIES[placeKind] : undefined
    if (!placeKind || abilities?.saysWhatChanged || abilities?.isReadOnly) return
    if (abilities?.checkedEveryByDefault !== undefined) return
    const language = SP.Language.of(match.scope)
    const message = language.parserMessage("place-cant-announce", { kind: language.placeKindWord(placeKind) })
    SP.SpellWarnings.noteIf(match, message, () => {
      const { checkedEvery, announces, collections = {} } = CreatePlace.detailsOf(match)
      const isAnnounced = announces !== undefined || Object.values(collections).some((each) => each.announces)
      return checkedEvery === undefined && !isAnnounced
    })
  }

  /**
   * SIDE EFFECT:  a project data folder whose line checks it more often than its server takes
   * warns that it's checked only that often.
   * - The running page raises it the same way (`PlaceCapabilities.checkedAtMostEvery`).
   */
  private warnIfCheckedTooOften(match: P.MatchFor<this>): void {
    if (!match.data.folderAt || match.data.placeKind !== "data folder") return
    const seconds = SPACE_FOLDER_CHECKS_AT_MOST_EVERY
    const message = SP.Language.of(match.scope).parserMessage("checked-at-most-every", { seconds: `${seconds}` })
    SP.SpellWarnings.noteIf(match, message, () => (CreatePlace.detailsOf(match).checkedEvery ?? seconds) < seconds)
  }

  /**
   * Where a data folder's line keeps its things, as the page server serves them:  `undefined` for a web folder.
   * - A full address, `owen@spell/recipes`:  that folder (`SP.SpellLocation.isAddress()`).
   * - `personal "recipes"`:  the asker's own, `personal/recipes`, which the server reads as theirs.
   * - `"recipes"` alone:  the program's own, in its project's `__data/`;  a project with no address (a test's) has none.
   * - A lookup of the scope:  call it WHILE PARSING.
   */
  static folderAddressFor(match: P.MatchFor<CreatePlace>): string | undefined {
    const at = textIn(match.groups.address)
    const { encodeAddress, encodePart } = SP.SpellUrls
    if (match.groups.personal) return `${SPACE_FOLDERS_PREFIX}/${PERSONAL_FOLDERS}/${encodePart(at)}`
    if (SP.SpellLocation.isAddress(at)) return `${SPACE_FOLDERS_PREFIX}/${encodeAddress(at)}`
    if (!FOLDER_NAME.test(at)) return undefined
    const project = projectAddressOf(match.scope)
    return project && `${SPACE_FOLDERS_PREFIX}/${encodeAddress(project)}/${DATA_FOLDER}/${encodePart(at)}`
  }

  /**
   * Where a room's line is shared live, when it names a space's collection by its Spell address:
   * `"events_team@rs/messages"` => `/api/rooms/spaces/events_team@rs/messages`, the page server's room of it.
   * - `undefined` for any other address:  a referee's own (`"wss://..."`), as written.
   */
  static roomAddressFor(match: P.MatchFor<CreatePlace>): string | undefined {
    const at = textIn(match.groups.address)
    if (!SP.SpellLocation.isAddress(at) || !at.includes("/")) return undefined
    return `${SPACE_ROOMS_PREFIX}/${SP.SpellUrls.encodeAddress(at)}`
  }

  /**
   * Where a sheet's line keeps its rows, when it's the program's own CSV file, `"tasks.csv"`:
   * `<project>/__data/tasks.csv`, as the page server serves it.
   * - `undefined` for any other address, and for a project with no address (a test's).
   * - A lookup of the scope:  call it WHILE PARSING.
   */
  static csvAddressFor(match: P.MatchFor<CreatePlace>): string | undefined {
    return CreatePlace.ownFileAddressFor(match, CSV_FILE_NAME)
  }

  /**
   * Where a json file's line keeps its things, when it's the program's own JSON file, `"recipes.json"`:
   * `<project>/__data/recipes.json`, as the page server serves it (epic `mockup` P21).
   * - `undefined` for any other address, and for a project with no address (a test's).
   * - A lookup of the scope:  call it WHILE PARSING.
   */
  static jsonAddressFor(match: P.MatchFor<CreatePlace>): string | undefined {
    return CreatePlace.ownFileAddressFor(match, JSON_FILE_NAME)
  }

  /** The program's own file in its project data folder, when the line's address is a file's name alone `named` so. */
  private static ownFileAddressFor(match: P.MatchFor<CreatePlace>, named: RegExp): string | undefined {
    const at = textIn(match.groups.address)
    if (!named.test(at)) return undefined
    const project = projectAddressOf(match.scope)
    const { encodeAddress, encodePart } = SP.SpellUrls
    return project && `${SPACE_FOLDERS_PREFIX}/${encodeAddress(project)}/${DATA_FOLDER}/${encodePart(at)}`
  }

  /** SIDE EFFECT:  declares our type, its one instance, and what kind of place it is. */
  mutateScope(match: P.MatchFor<this>) {
    const { superType } = match.groups
    this.declareType(match, superType ? `${superType.value}` : "place")
    const words = `${match.groups.type.value}`
    const type = match.scope.getType(words)
    const { placeKind, folderAt } = match.data
    const placeName = CreatePlace.placeNameOf(match)
    // the project it's in:  with its name, the place's id as the program runs (epic `language` J310)
    const placeProject = (match.data.projectAt ??= projectAddressOf(match.scope))
    const place = {
      placeName,
      ...(placeKind && { placeKind }),
      ...(folderAt && { placeAt: folderAt }),
      ...(placeProject && { placeProject })
    }
    type?.declarePlace(place, match)
    // the types whose own blocks say more of their lists here are found through it (`detailsOf()`, epic `data` P67)
    if (type) match.data.placeType = type
    match.scope.variables?.add({
      name: placeName,
      datatype: type?.name ?? words,
      kind: "only",
      declaredBy: match
    })
  }

  /** The place's name, as its line says it, and its variable's:  `family_cookbook`. */
  static placeNameOf(match: P.Match): string {
    return snakeCase(`${(match.groups.type as P.Match).raw}`.trim())
  }

  /**
   * The place's id, as `core.place()` knows it:  its project and its name, `@acme/cookbook#family_cookbook`
   * (epic `language` J310);  its name alone in a project with no address.
   * - So two projects' places of one name both work in one program.
   */
  static placeIdOf(match: P.MatchFor<CreatePlace>): string {
    return placeIdFor(match.data.projectAt, CreatePlace.placeNameOf(match))
  }

  /**
   * What place `type`'s lines say that the compiler asks about, for a project importing it (epic `data` I19):
   * `undefined` when they say none of it.
   * - Only that:  a key's name and the like stay with the project that says them.
   */
  static importedDetailsOf(type: P.TypeScope): P.ImportedPlaceDetails | undefined {
    const { declaredBy } = type
    if (!declaredBy) return undefined
    const { checkedEvery, searches, collections, filters, sorts, sortOrders, sortDirections } =
      CreatePlace.detailsOf(declaredBy)
    const collectionsKept = Object.fromEntries(
      Object.entries(collections ?? {})
        .map(([name, each]) => {
          const { at, searches: own, searchedOnly, askedBy, filters: filtersOwn, sortOrders } = each
          const kept: P.ImportedPlaceCollection = definedProps({
            at,
            searches: own,
            searchedOnly,
            askedBy,
            filters: filtersOwn,
            sortOrders,
            sorts: each.sorts,
            sortDirections: each.sortDirections
          })
          return [name, kept] as const
        })
        .filter(([, kept]) => Object.keys(kept).length)
    )
    const details: P.ImportedPlaceDetails = definedProps({
      checkedEvery,
      searches,
      filters,
      sorts,
      sortOrders,
      sortDirections,
      readOnly: isPlaceTypeReadOnly(type) || undefined,
      collections: Object.keys(collectionsKept).length ? collectionsKept : undefined
    })
    return Object.keys(details).length ? details : undefined
  }

  /**
   * What Spell's page server needs to read place `type` for a page, adding its secret:
   * `undefined` for a place a page doesn't read through it (`servedAtFor()`).
   * - Written into the project's declarations, which the page server reads (`SP.DeclaredPlace.served`).
   */
  static servedDetailsOf(type: P.TypeScope): SP.ServedPlace | undefined {
    const { declaredBy } = type
    if (!declaredBy?.is(CreatePlace)) return undefined
    const match = declaredBy as P.MatchFor<CreatePlace>
    const details = CreatePlace.detailsOf(match)
    const servedAt = CreatePlace.servedAtFor(match, details)
    if (!servedAt) return undefined
    const { keyNamed, keyGoes, tokenFrom, renewsAt, operations, readWait, savedFirst } = details
    const writes = [
      ...new Set(Object.values(operations ?? {}).map((each) => (typeof each === "string" ? each : each.at)))
    ]
    const asks = savedAsksOf(details)
    // a model:  its address and where its secret goes are its kind's (epic `solid-2-final` P35, Q43), and its question
    // is a `POST` a read-only place would refuse
    const model = MODEL_KINDS[match.data.placeKind ?? ""]
    const readWaits = readWaitsOf(details)
    return definedProps({
      servedAt,
      at: match.groups.address ? textIn(match.groups.address) : (model?.at ?? ""),
      kind: match.data.placeKind!,
      keyNamed: keyNamed!,
      keyGoes: keyGoes ?? model?.keyGoes,
      tokenFrom,
      renewsAt,
      readOnly: (!model && isPlaceTypeReadOnly(type)) || undefined,
      writes: writes.length ? writes : undefined,
      asks,
      readWait,
      readWaits,
      savedFirst
    })
  }

  /** Everything the lines under `match` say, merged. */
  static detailsOf(match: P.Match): PlaceDetailValue & { operations?: Record<string, OperationValue> } {
    const details: PlaceDetailValue & { operations?: Record<string, OperationValue> } = {}
    const seen = new Set<P.Match>()
    // a paging line one step in under a collection's line is that collection's alone (`CollectionAt`, epic `data` P56),
    // and so is a line saying what it's asked:  `it filters by job id`;
    // and how often a list is read again, under any list's line:  `check it every 30 seconds` (`ListPace`)
    const visit = (each: P.Match, under?: "collection" | "list") => {
      if (seen.has(each)) return
      seen.add(each)
      if (each.rule instanceof PlaceDetail) {
        const detail = each.rule.detailOf(each as never)
        const isListsOwn =
          under === "collection" ? CollectionAt.isListsOwn(detail) : under === "list" && CollectionAt.isPace(detail)
        if (!isListsOwn) mergeDetail(details, detail)
      }
      const isUnder =
        under ??
        (each.rule instanceof CollectionAt
          ? "collection"
          : each.rule instanceof OneThingAt || each.rule instanceof ListsUnder
            ? "list"
            : undefined)
      if (each.rule instanceof OperationAt) {
        const operation = OperationAt.operationOf(each)
        if (operation) (details.operations ??= {})[operation.name] = operation.value
      }
      for (const item of each.matched) if (item instanceof P.Match) visit(item, isUnder)
      for (const value of Object.values(each.data)) {
        for (const item of [value].flat()) if (item instanceof P.Match) visit(item, isUnder)
      }
    }
    const body = (match.rule as CreatePlace).getBody(match as never)
    if (body) visit(body)
    const { placeType } = match.data as { placeType?: P.TypeScope }
    for (const type of placeType?.savedHere ?? []) {
      const { saved } = type
      if (!saved?.block || saved.placeType !== placeType) continue
      mergeDetail(details, typeBlockDetails(saved.block, saved.collection))
    }
    givenOnlyToItsSearch(details)
    return details
  }

  /**
   * What `core.place()` is handed:  its name, kind and address, then everything its lines say;
   * and, for an authenticated place, where a page reads it through its page server (`servedAt`).
   */
  protected descriptionOf(match: P.MatchFor<this>): Record<string, unknown> {
    const { address } = match.groups
    const { placeKind, folderAt, picked } = match.data
    const details = CreatePlace.detailsOf(match)
    const servedAt = CreatePlace.servedAtFor(match, details)
    return {
      name: CreatePlace.placeIdOf(match),
      ...(placeKind && { kind: placeKind }),
      ...(picked && { picked }),
      ...((address || folderAt) && { at: folderAt ?? textIn(address) }),
      ...checkedByDefault(placeKind),
      ...holdByDefault(match.scope),
      ...details,
      ...(servedAt && { servedAt }),
      ...unclearNumbersOf(match.scope)
    }
  }

  /**
   * Where a page reads this place through Spell's page server, which adds its secret:
   * `/api/places/projects/@acme/jobs/jobs`.
   * - Only a web or graphql server authenticated with a secret it can't go without, in a project with an address.
   */
  static servedAtFor(match: P.MatchFor<CreatePlace>, { keyNamed, keyIfSet }: PlaceDetailValue): string | undefined {
    if (keyNamed === undefined || keyIfSet || !READ_THROUGH_PAGE_SERVER.has(match.data.placeKind ?? ""))
      return undefined
    const project = match.data.projectAt
    return project && authenticatedPlaceAddress(SP.SpellUrls.encodeAddress(project), CreatePlace.placeNameOf(match))
  }

  /** Its class, then `core.place()`, as one instance:  `export const familyCookbook = core.place(new FamilyCookbook(), {...})`. */
  getAST(match: P.MatchFor<this>): P.ASTStatementGroup {
    const { type, superType } = match.groups
    const typeAST = P.matchAST<P.ASTTypeExpression>(type)
    const description = this.descriptionOf(match)
    const thing = new P.ASTNewInstanceExpression(match, { type: typeAST })
    const made = new P.ASTAssignmentStatement(match, {
      thing: new P.ASTVariableExpression(match, { name: CreatePlace.placeNameOf(match) }),
      value: new P.ASTCoreMethodInvocation(match, {
        methodName: "place",
        args: [thing, plainValueAST(match, description)]
      }),
      isNewVariable: true
    })
    const superTypeAST = superType
      ? P.matchAST<P.ASTTypeExpression>(superType)
      : new P.ASTTypeExpression(match, { name: "Place" })
    return new P.ASTStatementGroup(match, {
      statements: [new P.ASTClassDeclaration(match, { type: typeAST, superType: superTypeAST }), made]
    })
  }
}

/** What's wrong with the lines under an atmosphere account:  an account, or a collection's name, the protocol can't read. */
function atmosphereLineProblem(match: P.MatchFor<CreatePlace>): string | undefined {
  const { accounts = [], collections = {} } = CreatePlace.detailsOf(match)
  const language = SP.Language.of(match.scope)
  const account = accounts.find((did) => !ACCOUNT_DID.test(did))
  if (account) return language.parserMessage("atmosphere-not-an-account", { address: account })
  const named = Object.values(collections).find(({ at }) => at?.includes(".") && !COLLECTION_NAME.test(at))?.at
  return named ? language.parserMessage("atmosphere-not-a-collection", { address: named }) : undefined
}

/** The address of the project `scope` is in, `@spell/examples/RecipeBox`:  `undefined` for one with none, as a test's. */
export function projectAddressOf(scope: P.Scope): string | undefined {
  for (let each: P.Scope | undefined = scope; each; each = each.parentScope) {
    if (each instanceof P.ProjectScope)
      return each.path && SP.SpellLocation.isAddress(each.path) ? each.path : undefined
  }
  return undefined
}

/**
 * How long a place holds what it read once nothing uses it, when its project file says (`holdReadsFor`, epic `data` P59).
 * - What its line says wins (`HeldFor`).
 */
function holdByDefault(scope: P.Scope): { holdFor?: number } {
  const holdFor = SP.SpellProject.holdReadsForIn(scope)
  return holdFor === undefined ? {} : { holdFor }
}

/**
 * How often a place is asked what changed, for a kind with a default of its own (the cloud).
 * - What its line says wins.
 */
function checkedByDefault(placeKind: string | undefined): { checkedEvery?: number } {
  const seconds = placeKind ? PLACE_KIND_ABILITIES[placeKind]?.checkedEveryByDefault : undefined
  return seconds === undefined ? {} : { checkedEvery: seconds }
}

/** A number its text can't settle, "1,200", read the way the program's language writes one (epic `data` P23). */
export function unclearNumbersOf(scope: P.Scope): { unclearNumbers?: string } {
  return SP.Language.of(scope).decimalMark === "," ? { unclearNumbers: "," } : {}
}

/**
 * What a type's own block says of its list in its place (epic `data` P67):  its address (`it is loaded from`), its id,
 * where its rows are (`its rows are in "incidents"`, I86), the lists under each of its things, its actions, and its settings, read by the same lines a `live at` line's are
 * (`listsOwnEntryUnder()`), the type's own for its list.
 * - Read under another type's things (`{netlist's id}`, Q159):  its refresh and wait are that list's
 *   (`listsUnderPace`).
 * - `many are loaded from` beside a braced address (Q157):  the list there, one read at the braced address (`oneAt`).
 */
function typeBlockDetails(
  block: P.Match,
  collection: string
): PlaceDetailValue & { operations?: Record<string, OperationValue> } {
  const details: PlaceDetailValue & { operations?: Record<string, OperationValue> } = {}
  const body = (block.rule as SpellStatement).getBody(block as never)
  if (!body) return details
  let under: { collection: string; field: string } | undefined
  const seen = new Set<P.Match>()
  const visit = (each: P.Match) => {
    if (seen.has(each)) return
    seen.add(each)
    if (each.rule instanceof TypeLoadedFrom) {
      under = TypeLoadedFrom.underOf(each)
      return mergeDetail(details, TypeLoadedFrom.detailOf(each))
    }
    if (each.rule instanceof OperationAt) {
      const operation = OperationAt.operationOf(each)
      if (operation) (details.operations ??= {})[operation.name] = operation.value
      return
    }
    if (each.rule instanceof PlaceDetail) {
      const detail = each.rule.detailOf(each as never)
      if (detail.idColumn !== undefined)
        mergeDetail(details, { collections: { [collection]: { fields: { id: detail.idColumn } } } })
      // where its rows are:  its list's alone, winning over the place's line (epic `data` I86)
      else if (detail.rowsIn !== undefined)
        mergeDetail(details, { collections: { [collection]: { rowsIn: detail.rowsIn } } })
      else if (!CollectionAt.isListsOwn(detail)) mergeDetail(details, detail)
      return
    }
    const loadedFrom = DefinePropertyHas.loadedFromOf(each)
    if (loadedFrom)
      return mergeDetail(details, listUnderDetail(collection, loadedFrom.property, loadedFrom.path, loadedFrom.body))
    for (const item of each.matched) if (item instanceof P.Match) visit(item)
  }
  visit(body)
  const own = listsOwnEntryUnder(body, (each) => !!DefinePropertyHas.loadedFromOf(each))
  if (under) {
    const pace = Object.fromEntries(Object.entries(own).filter(([key]) => isPaceDetail({ [key]: true } as never)))
    if (Object.keys(pace).length)
      mergeDetail(details, { listsUnderPace: { [under.collection]: { [under.field]: pace } } })
  } else if (Object.keys(own).length) mergeDetail(details, { collections: { [collection]: own } })
  const held = details.collections?.[collection]
  if (held?.manyAt !== undefined) {
    if (held.at !== undefined) held.oneAt = held.at
    held.at = held.manyAt
    delete held.manyAt
  }
  return details
}

/** `from` merged into `into`:  a collection's mapping field by field. */
function mergeDetail(
  into: PlaceDetailValue,
  { collections, accounts, readOnStartup, sortOrders, ...rest }: PlaceDetailValue
): void {
  if (rest.listsUnder) rest.listsUnder = listsUnderMerged(into.listsUnder, rest.listsUnder)
  // the place's own actions and each type's, together (epic `data` P67)
  const { operations } = rest as { operations?: Record<string, unknown> }
  if (operations)
    (rest as { operations?: object }).operations = { ...(into as { operations?: object }).operations, ...operations }
  if (rest.listsUnderPace) rest.listsUnderPace = listsUnderMerged(into.listsUnderPace, rest.listsUnderPace)
  if (rest.projection) {
    const where = { ...into.projection?.where, ...rest.projection.where }
    rest.projection = { ...into.projection, ...rest.projection, ...(Object.keys(where).length && { where }) }
  }
  if (rest.sheet) {
    // two `at most ... for each ...` lines keep both (P31)
    const most = [into.sheet?.mostEach, rest.sheet.mostEach].flat().filter((each) => each !== undefined)
    rest.sheet = { ...into.sheet, ...rest.sheet, ...(most.length > 1 && { mostEach: most }) }
  }
  Object.assign(into, rest)
  if (accounts) (into.accounts ??= []).push(...accounts)
  // a line each:  every one named
  if (readOnStartup) (into.readOnStartup ??= []).push(...readOnStartup)
  // a line each:  every order named
  if (sortOrders) (into.sortOrders ??= []).push(...sortOrders)
  for (const [
    name,
    {
      at,
      fields,
      searchedOnly,
      pictures,
      askedBy,
      searches,
      operations,
      paging,
      isOne,
      announces,
      filters,
      filteredWith,
      sorts,
      sortedWith,
      sortOrders: orders,
      sortDirections,
      rowsIn,
      ...pace
    }
  ] of Object.entries(collections ?? {})) {
    const held = ((into.collections ??= {})[name] ??= {})
    if (searches) held.searches = searches
    if (filters) held.filters = filters
    if (filteredWith) held.filteredWith = filteredWith
    if (sorts) held.sorts = sorts
    if (sortedWith !== undefined) held.sortedWith = sortedWith
    if (orders) held.sortOrders = [...(held.sortOrders ?? []), ...orders]
    if (sortDirections) held.sortDirections = sortDirections
    if (at !== undefined) held.at = at
    if (fields) held.fields = { ...held.fields, ...fields }
    if (searchedOnly) held.searchedOnly = true
    if (pictures) held.pictures = { ...held.pictures, ...pictures }
    if (askedBy) held.askedBy = askedBy
    if (operations) held.operations = operations
    if (paging) held.paging = { ...held.paging, ...paging }
    if (isOne) held.isOne = true
    if (announces !== undefined) held.announces = announces
    if (rowsIn !== undefined) held.rowsIn = rowsIn
    // how often it's read again, its own:  `ListPace`
    Object.assign(held, pace)
  }
}

/**
 * What a place's lines call its search and sort questions, every list's and each one's own, and the orders they name:
 * what its saved answers are searched and sorted by (`SP.ServedPlace.asks`).  `undefined` when they say none.
 */
function savedAsksOf({ searches, sortedWith, sortOrders, collections = {} }: PlaceDetailValue): SP.ServedPlace["asks"] {
  const lists = Object.values(collections)
  const search = [searches, ...lists.map((each) => each.searches)].flatMap((each) => (each ? [each.param] : []))
  const sort = [sortedWith, ...lists.map((each) => each.sortedWith)].flatMap((each) => (each ? [each] : []))
  const orders = [sortOrders, ...lists.map((each) => each.sortOrders)].flatMap((each) => each ?? [])
  const asks = {
    ...(search.length && { search: [...new Set(search)] }),
    ...(sort.length && { sort: [...new Set(["sort", ...sort])] }),
    ...(orders.length && { orders })
  }
  return Object.keys(asks).length ? asks : undefined
}

/**
 * How long a read of each address waits, in seconds, when the line under that address says it (`ReadWait`, `ListPace`):
 * a list's, ONE thing's, or a list under each thing's (`listsUnderPace`).  `undefined` when none says it.
 * - By the address, as the page server is asked it (`SP.ServedPlace.readWaits`).
 */
function readWaitsOf({
  collections = {},
  listsUnder = {},
  listsUnderPace = {}
}: PlaceDetailValue): SP.ServedPlace["readWaits"] {
  const waits: Record<string, number> = {}
  for (const { at, readWait } of Object.values(collections)) {
    if (at !== undefined && readWait !== undefined) waits[at] = readWait
  }
  for (const [collection, lists] of Object.entries(listsUnderPace)) {
    for (const [field, { readWait }] of Object.entries(lists)) {
      const at = listsUnder[collection]?.[field]
      if (at !== undefined && readWait !== undefined) waits[at] = readWait
    }
  }
  return Object.keys(waits).length ? waits : undefined
}

/**
 * SIDE EFFECT:  a collection searched at its own address, with no other line saying where it is,
 * is given only to its search, there:  GitHub's `repositories are searched with "q" at "/search/repositories"`.
 */
function givenOnlyToItsSearch({ collections = {} }: PlaceDetailValue): void {
  for (const held of Object.values(collections)) {
    if (held.at !== undefined || held.searches?.at === undefined) continue
    held.at = held.searches.at
    held.searchedOnly = true
  }
}

/**
 * The lists under each collection's things that two lines say, together:  a post's comments, and a user's todos;
 * or how often each is read again (`listsUnderPace`).
 */
function listsUnderMerged<Value>(
  said: Record<string, Record<string, Value>> | undefined,
  more: Record<string, Record<string, Value>>
): Record<string, Record<string, Value>> {
  const merged = { ...said }
  for (const [collection, lists] of Object.entries(more)) merged[collection] = { ...merged[collection], ...lists }
  return merged
}

/** `value`, plain data, as an expression. */
export function plainValueAST(match: P.Match, value: unknown): P.ASTExpression {
  if (typeof value === "number") return new P.ASTNumericLiteral(match, { value })
  if (typeof value === "boolean") return new P.ASTBooleanLiteral(match, value)
  if (typeof value === "string") return new P.ASTStringLiteral(match, { value: JSON.stringify(value) })
  if (Array.isArray(value)) {
    return new P.ASTListExpression(match, { items: value.map((each) => plainValueAST(match, each)) })
  }
  const properties = Object.entries(value as object).map(
    ([property, each]) =>
      new P.ASTObjectLiteralProperty(match, {
        property: property as never,
        value: plainValueAST(match, each)
      })
  )
  return new P.ASTObjectLiteral(match, { properties })
}

/** `record` without its `undefined` props. */
function definedProps<T extends object>(record: T): T {
  return Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined)) as T
}
