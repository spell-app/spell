import { proto, snakeCase, upperFirst } from "spell/util"
import { P } from "spell/parser/parser"
import { SP, type TypeLineMove } from "spell/parser/spell"
import type { TypeLineWords } from "spell/parser/spell/languages/Language"
import { Priority } from "spell/parser/spell/rules/rules.types"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"
import { collectionNameFor, isListsOwnDetail, placesInFileOf } from "./places.shared"

/** What a detail adds to what a place's lines say:  `core.place()`'s second argument, merged. */
export type PlaceDetailValue = {
  collections?: Record<
    string,
    {
      at?: string
      fields?: Record<string, string>
      searchedOnly?: boolean
      pictures?: Record<string, string>
      askedBy?: string[]
      /** How this one is searched, at its own address:  see `CollectionSearchedWith`. */
      searches?: { param: string; fields: string[]; at?: string }
      /** What its place lets be done to all of them:  see `EnabledOperations` (epic `data` P49). */
      operations?: string[]
      /** How it pages, when it isn't the place's way:  see `CollectionAt` (epic `data` P56). */
      paging?: PagingDetails
      /** It's ONE thing at its address, not a list:  see `OneThingAt`. */
      isOne?: boolean
      /** Where this list alone tells of its changes, each message one new thing of it:  see `AnnouncesChanges` (epic `data` P63). */
      announces?: string
      /**
       * Where ONE of them is read, by its id, when that isn't the list's address plus its id (epic `data` P67, Q157):
       * `"/users/{id}"`, from a type's braced `it is loaded from` beside `many are loaded from "/users"`.
       */
      oneAt?: string
      /** A type's `many are loaded from` (`ManyLoadedFrom`), before its place makes it the list's `at`. */
      manyAt?: string
      /** Where this list's rows are, said in its type's block:  see `RowsIn` (epic `data` I86). */
      rowsIn?: string
    } & ListAsks &
      ListPace
  >
  keyNamed?: string
  /** Where its key's token is made, from the secret `keyNamed`:  see `TokenFrom` (epic `data` P49). */
  tokenFrom?: string
  /** Where its token is renewed, the token sent to get the next:  see `TokenRenewedAt`. */
  renewsAt?: string
  /** Its real rows stay on this machine, in this folder:  see `DataIsPrivate` (epic `data` P49).  `""`:  the usual one. */
  privateDataIn?: string
  keyIfSet?: boolean
  /** Where its key goes on a request:  see `KeyGoesInHeader`, `KeyGoesInAddress`. */
  keyGoes?: { header: string } | { inAddress: string }
  checkedEvery?: number
  /** How long it holds what it read once nothing uses it, in seconds:  see `HeldFor` (epic `data` P59). */
  holdFor?: number
  /** How long what it read is used as it is, in seconds:  see `FreshFor` (epic `data` P59). */
  freshFor?: number
  /** What it read is never read again while the page is open:  see `NeverChanges`. */
  neverChanges?: boolean
  /** How long a read waits for it to start answering, in seconds:  see `ReadWait`. */
  readWait?: number
  /** It reads its saved answers first:  see `SavedFirst`. */
  savedFirst?: boolean
  checkedAt?: { hour: number; minute: number; utc?: boolean }
  versionsIn?: string
  idColumn?: string
  accounts?: string[]
  rowsIn?: string
  nextPageIn?: string
  nextPageInLink?: boolean
  /** What a web server calls how many and where from:  see `NextPageByOffset`. */
  pagesByOffset?: { limit?: string; offset: string }
  /** What a web server calls how many and which page:  see `NextPageByNumber`. */
  pagesByNumber?: { limit?: string; page: string; first?: number }
  /** What a web server calls how many and the last row's id:  see `NextPageByLastId`. */
  pagesByLastId?: { limit?: string; param: string; moreIn?: string }
  /** What it calls the cursor it's sent back:  see `NextPageIn`. */
  nextPageSentAs?: string
  namesLike?: string
  numbersLike?: string
  listsGive?: string[]
  pageSize?: number
  /** What it calls how many it gives, when that isn't `limit`:  see `PageSizeIs`. */
  pageSizeAskedWith?: string
  /** Which fields it filters by itself:  see `FiltersBy`. */
  filters?: "every field" | string[]
  /** What it calls a filter's field and value, asked as two questions:  see `FiltersByAnyField`. */
  filteredWith?: { field: string; value: string }
  /** Which fields it sorts by itself:  see `SortsBy`. */
  sorts?: "every field" | string[]
  /** What it calls a sort, when that isn't `sort`. */
  sortedWith?: string
  /** The sorts it has names of its own for:  see `NamedSorts`. */
  sortOrders?: SortOrderName[]
  /** How it's asked which way round a sort by any field goes:  see `SortsByAnyField`. */
  sortDirections?: SortDirections
  /** What it calls the fields it's asked for:  see `GivesFieldsNamedIn`. */
  fieldsNamedIn?: string
  /** What its list calls the question it takes many ids in:  see `GivesManyAtOnce`. */
  manyAtOnceBy?: string
  /** The classes whose collections are read as the program starts, by name:  see `ReadOnStartup`. */
  readOnStartup?: string[]
  /** It takes no writes:  see `IsReadOnly`. */
  readOnly?: boolean
  /** Where it tells of its changes as they happen, each message a change naming its list:  see `AnnouncesChanges` (epic `data` P63). */
  announces?: { at: string }
  searches?: { param: string; fields: string[]; at?: string }
  mostPerSecond?: number
  keptOnDevice?: boolean | number
  listsUnder?: Record<string, Record<string, string>>
  /**
   * How often each list under a thing is read again, said one step in under its own line, for it alone (`ListsUnder`):
   * by the owner's collection, then the property holding it, as `listsUnder` has them.
   */
  listsUnderPace?: Record<string, Record<string, ListPace>>
  /** What a projection's lines say (epic `atmosphere` P17):  see `ProjectionOf`. */
  projection?: ProjectionLines
  /** Where a web server answers a model's question as it comes, and how:  see `RepliesAt` (epic `solid-2-final` Q43). */
  replies?: { at: string; shape: "anthropic" | "openai" }
  /** Which model answers:  see `ModelUsed`. */
  model?: string
  /** The longest reply, in tokens:  see `RepliesAtMost`. */
  mostTokens?: number
  /**
   * What a sign-up sheet's lines say (epic `atmosphere` P27):  `SignUpsFrom`, `RowsOnlyFrom`, `MostRowsEach`;
   * `RowsAllowedEach`, `ConfirmedJoin` (P31).
   */
  sheet?: SheetLines
}

/**
 * One sort a web server's list has a name of its own for, sent as its sort:  `- "completion" as "recency", by end time`.
 * - `name` and `field`:  as compiled code names them.  The server sorts it newest first only (`NamedSorts`).
 */
export type SortOrderName = { name: string; as: string; field: string }

/**
 * How a web server's list is asked which way round its sort goes, in a question of its own:
 * `- newest first with "order" as "desc"` (`SortsByAnyField`).  A way round left out isn't the server's.
 */
export type SortDirections = { param: string; descending?: string; ascending?: string }

/**
 * What a place's lines say it's asked, for every list, or one step in under a list's line, for it alone (`CollectionAt`):
 * its filters, sorts and search.
 */
export type ListAsks = Pick<
  PlaceDetailValue,
  "filters" | "filteredWith" | "sorts" | "sortedWith" | "sortOrders" | "sortDirections" | "searches"
>

/**
 * How often a list is read again, for how long what it read is used as it is, and how long a read of it waits for a
 * reply:  the place's lines say it for every list;  the same lines one step in under a list's line say it for that list
 * alone (`CollectionAt`, `OneThingAt`, `ListsUnder`).
 * - `check it every 30 seconds`, `check it once a day at 5am`, `it is fresh for 10 minutes`, `it never changes`,
 *   `wait up to 30 seconds for a reply`.
 */
export type ListPace = Pick<PlaceDetailValue, "checkedEvery" | "checkedAt" | "freshFor" | "neverChanges" | "readWait">

/** What the place's paging lines say:  for every collection, or one step in under a collection's line, for it alone. */
export type PagingDetails = Pick<
  PlaceDetailValue,
  | "pagesByOffset"
  | "pagesByNumber"
  | "pagesByLastId"
  | "nextPageIn"
  | "nextPageInLink"
  | "nextPageSentAs"
  | "pageSize"
  | "pageSizeAskedWith"
>

/** What a sign-up sheet's lines say:  the kit's `SheetRules`, each line one part of it. */
export type SheetLines = {
  /** The space whose readers sign up here:  `picnic@rs`. */
  signUpsFrom?: string
  /** The collection listing who may add rows:  `attendees`. */
  onlyFrom?: string
  /** At most `most` rows with the same `field`;  several, each line its own (P31). */
  mostEach?: { field: string; most: number } | { field: string; most: number }[]
  /** Each person's allowance:  as many rows in `collection` as their row on the list says in `field` (P31). */
  allowance?: { collection: string; field: string }
  /** A confirmed row of `collection` joins the space at `address` (P31). */
  joins?: { collection: string; address: string }
}

/** What a projection's lines say:  where it's written, which fields it shows, which things. */
export type ProjectionLines = {
  /** The space it's written into, by its address:  `@rs/picnic`. */
  into?: string
  /** The fields shown, by the names compiled code gives them:  `["person", "shift"]`. */
  fields?: string[]
  /** Only things whose field has this text, by field:  `{ status: "confirmed" }`. */
  where?: Record<string, string>
}

/**
 * A line under a place, saying something about it:  the base of each one (epic `data` P11).
 * - They compile to nothing by themselves:  `create_place` gathers what they say into its own `core.place()`.
 * - Only under a place:  each is plain words anywhere else.
 * - A line's old words still read, with a warning naming the new line (`oldWords`):
 *   `its key is the secret "X"` says to write `it is authenticated with the secret "X"`.
 */
export abstract class PlaceDetail<Groups extends string> extends SpellStatement<Groups> {
  @proto static alias = "statement"
  @proto static priority = Priority.declaration
  /** What `specialize()` takes:  whether its words are the old ones. */
  declare static readonly SpecializeWith: { oldWords: boolean }
  /** Are its words the old ones, which still read with a warning naming the new line (`authenticationLines`)? */
  @proto static oldWords = false
  /**
   * Is it a TYPE's line, only in a type's block, saying where its list is and how it's read (epic `data` P67):
   * `it is loaded from "/posts"`, `its comments are loaded from "..."`?
   */
  @proto static onlyInAType = false

  /**
   * Under a place;  or in a type's block, for the type's own list (epic `data` P67):  its address, its settings
   * (`check it every 30 seconds`, `it filters by user-id`, `it gives up to 100 at a time`), its id.
   * - In a type, the line notes the type's list (`data.list`) for the place its type lives in, which gathers it
   *   (`CreatePlace.detailsOf()`);  a type in no place refuses it, once the project has parsed.
   * - A place line that says anything else about the place, in a type:  not ours.
   * - Refuses a dot in a field's name:  what's inside a field is its own thing, read in words, so nobody ever reaches for a path.
   */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const subject = P.SubjectScope.of(scope)?.subjectType
    if (!subject) return undefined
    const isInAPlace = subject.isA("Place")
    if (isInAPlace && this.onlyInAType) return undefined
    const match = super.parse(scope, tokens)
    if (!match) return undefined
    if (!isInAPlace) {
      const list: TypesList = { collection: collectionOfType(subject), typeName: subject.name, type: subject }
      ;(match.data as PlaceDetailData).list = list
      if (!this.onlyInAType && !PlaceDetail.saysOfItsList(match, this.detailOf(match as never))) return undefined
      const language = SP.Language.of(scope)
      const message = () => language.parserMessage("type-line-with-no-place", { type: typeWordsOf(subject) })
      SP.SpellWarnings.refuseIf(match, message, () => !subject.savedPlace())
    }
    const groups = match.groups as Record<string, P.Match | P.Match[] | undefined>
    for (const group of FIELD_GROUPS) {
      const field = textIn(groups[group] as P.Match | undefined)
      if (field.includes(".")) {
        const [first, ...rest] = field.split(".").reverse()
        const words = `${first} of its ${rest.reverse().join(" of its ")}`
        const message = SP.Language.of(scope).parserMessage("no-dotted-field", { field, words })
        return SpellStatement.refuse(match, message)
      }
    }
    if (this.oldWords) this.noteOldWords(match)
    const moved = isInAPlace ? this.movedToType(match as P.MatchFor<this>) : undefined
    if (moved) return PlaceDetail.reportMoved(match, moved) ?? match
    return match
  }

  /**
   * Is this line, under a place, about a typed list, so it goes in that type's own block now (epic `data` P67, Q144)?
   * Its type and what to write there;  `undefined` for a line that stays.
   * - Each rule whose line moves says how:  `posts live at "/posts"` => `it is loaded from "/posts"`.
   */
  protected movedToType(_match: P.MatchFor<this>): MovedLine | undefined {
    return undefined
  }

  /**
   * `match`, a typed list's line under its place, reported as Spell's old form `type-address`:  an error at once
   * (Q144), its message quoting the whole new line, its fix moving it into the type's block (`SP.TypeLineMoves`).
   */
  static reportMoved(match: P.Match, moved: MovedLine): P.Match | undefined {
    const language = SP.Language.of(match.scope)
    const { type, how = "line", property, suffix, nestedToTypeLevel } = moved
    const lineNow = () => (typeof moved.line === "string" ? moved.line : moved.line())
    const typeWords = typeWordsOf(type)
    const aType = language.withArticle("indefinite", typeWords, type)
    const key = how === "address" ? "type-address-moved" : how === "list" ? "type-list-moved" : "type-line-moved"
    const list = textIn(match.groups.property as never)
    const params = () => {
      const header = headerOf(type) ?? `${language.withArticle("indefinite", `"${typeWords}"`, type)} ...`
      return { AType: upperFirst(aType), aType, header, line: lineNow(), list, property: moved.propertyLine ?? "" }
    }
    const move = {
      typeWords,
      ...(how === "address" && { isAddress: true }),
      ...(nestedToTypeLevel && { nestedToTypeLevel }),
      ...(property !== undefined && { property, suffix }),
      ...(moved.ownType && { ownType: moved.ownType })
    } as TypeLineMove
    // its line as the whole file says it, once it's parsed
    Object.defineProperty(move, "line", { get: lineNow, enumerable: true })
    // only when its type's block is in this file, where its fix can move it:  a type may be declared further down
    const isInThisFile = () => !!type.declaredBy && fileOf(type.declaredBy.scope) === fileOf(match.scope)
    const message = () => language.parserMessage(key, params())
    SP.OldForms.reportIf(match, match.tokens, { id: "type-address", message, move }, isInThisFile)
    return undefined
  }

  /**
   * The line declaring `type`'s property `words` (`comments`), as it'd be written:  `its "comments" is a list of
   * comments`;  `undefined` when the type has none, as far as it's known.
   */
  static propertyLineOf(match: P.Match, type: P.TypeScope, words: string): string | undefined {
    const squashed = (each: string) => each.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")
    const isIt = (variable: P.ScopeVariable) => squashed(`${variable.name}`) === squashed(words)
    const variable = type.variables.scan(isIt).find(isIt)
    if (!variable?.datatype) return undefined
    const language = SP.Language.of(match.scope)
    const datatype = `${variable.datatype}`
      .replace(/-/g, " ")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .toLowerCase()
    return `${PlaceDetail.typeLine(match, "its", {})} "${words}" ${language.words.typeLines?.isWord ?? "is"} ${language.withArticle("indefinite", datatype)}`
  }

  /**
   * The line the block of a list's own type takes, when a list under each thing of `owner` is a type of its own
   * (Q159):  `it is loaded from "{path}"`, its path filled in by the move (`SP.TypeLineMoves`), and the brace naming
   * the owner's id, `{netlist's id}`, Spanish's `{identificador de netlist}` (Q160).
   */
  static ownTypeOf(match: P.Match, owner: P.TypeScope): TypeLineMove["ownType"] {
    const language = SP.Language.of(match.scope)
    const ownerId = PlaceDetail.othersIdBrace(language, typeWordsOf(owner))
    return { line: PlaceDetail.loadedFromLine(match, "{path}"), ownerId, lang: language.lang }
  }

  /**
   * The brace naming ANOTHER type's id in an address, in `language`'s words (Q159, Q160):
   * `othersIdBrace(english, "netlist")` => `{netlist's id}`;  Spanish's `{identificador de netlist}`.
   */
  static othersIdBrace(language: SP.Language, typeWords: string): string {
    const words = language.words.typeLines ?? SP.Language.default.words.typeLines!
    return `{${words.othersId.replace("{type}", typeWords)}}`
  }

  /**
   * The braces naming ANOTHER type's id that a file in `language` reads, its own words first:  each one's group 1 is
   * that type's words.
   * - Its own, `{identificador de netlist}`, and English's, `{netlist's id}`, which every language reads too.
   */
  static othersIdPatterns(language: SP.Language): RegExp[] {
    const languages = [...new Set([language, SP.Language.default])]
    return languages.map((each) => {
      const words = (each.words.typeLines ?? SP.Language.default.words.typeLines!).othersId
      const [before, after] = words.split("{type}").map(asPattern)
      return new RegExp(`\\{${before}([^{}/]+?)${after}\\}`, "iu")
    })
  }

  /**
   * The type `words` names, when it's a type of the program's, so a line about its list goes in its block:
   * a type saved in no place yet, or in this one.  `undefined` for a list with no type of its own (`sky tasks`).
   */
  static typedListOf(match: P.Match, words: string): P.TypeScope | undefined {
    const type = match.scope.getType(P.typeCase(words.trim().replace(/\s+/g, "-")))
    // the program's own type, declared above or further down (a stub till then):  not a built-in
    if (!type || !(type.declaredBy || type.stub) || type.isA("Place")) return undefined
    const place = P.SubjectScope.of(match.scope)?.subjectType
    const savedIn = type.saved?.placeType
    return !savedIn || savedIn === place ? type : undefined
  }

  /**
   * A typed list's line in its type's block, in `match`'s language (`words.typeLines`), its braces filled:
   * `typeLine(match, "searchedAt", { path: "/search.json" })` => `it is searched at "/search.json"`.
   */
  static typeLine(match: P.Match, which: keyof TypeLineWords, params: Record<string, string> = {}): string {
    const language = SP.Language.of(match.scope)
    const words = language.words.typeLines ?? SP.Language.default.words.typeLines!
    return words[which].replace(/\{(\w+)\}/g, (all, name: string) => params[name] ?? all)
  }

  /**
   * Where a typed list is loaded from, in its type's block:  `it is loaded from "/posts"`;  in a file with more than
   * one place, naming this one, `it is loaded from the published sheet at "volunteers"`.
   */
  static loadedFromLine(match: P.Match, path: string): string {
    const place = P.SubjectScope.of(match.scope)?.subjectType
    if (placesInFileOf(match.scope).length <= 1) return PlaceDetail.typeLine(match, "loadedFrom", { path })
    return PlaceDetail.typeLine(match, "loadedFromPlace", { path, place: (place?.placeName ?? "").replace(/_/g, " ") })
  }

  /** SIDE EFFECT:  a warning on `match`, saying the line to write now, from its language's `authenticationLines`. */
  private noteOldWords(match: P.Match): void {
    const language = SP.Language.of(match.scope)
    const lines = language.words.authenticationLines ?? SP.Language.default.words.authenticationLines
    const line = this.name === undefined ? undefined : lines?.[this.name]
    if (!line) return
    const groups = match.groups as Record<string, P.Match | P.Match[] | undefined>
    const filled = line.replace(/\{(\w+)\}/g, (_all: string, group: string) =>
      textIn(groups[group] as P.Match | undefined)
    )
    SP.SpellWarnings.note(match, language.parserMessage("say-is-able", { line: filled, old: match.inputText.trim() }))
  }

  /** What this line says. */
  abstract detailOf(match: P.MatchFor<this>): PlaceDetailValue

  /**
   * Does `detail`, a place line written in a type's block, say only what that type's own list may say:
   * how it pages, what it's asked, how often it's read again, where it tells of its changes, its id, or where its rows
   * are (epic `data` I86)?
   */
  static isTypesOwn(detail: PlaceDetailValue): boolean {
    const keys = Object.keys(detail)
    if (!keys.length) return false
    return keys.every((key) => key === "idColumn") || keys.every((key) => key === "rowsIn") || isListsOwnDetail(detail)
  }

  /**
   * Does `match`, a place line in a type's block, say only what that type may say of its own list there:
   * its settings and its id (`isTypesOwn()`), or a line about `it` that names only its list (`it is searched at "..."`,
   * `it is read on startup`, `its "cover i" is a picture at "..."`:  Q143)?
   */
  private static saysOfItsList(match: P.Match, detail: PlaceDetailValue): boolean {
    if (PlaceDetail.isTypesOwn(detail)) return true
    // a line under another that says nothing by itself:  a named sort under `it can be sorted by:`
    if (!Object.keys(detail).length) return true
    const list = PlaceDetail.listOf(match)
    const saysIt = Object.values(match.groups).some(
      (group) => group instanceof P.Match && /^subject_/.test(`${group.ruleName ?? group.name ?? ""}`)
    )
    const { collections, readOnStartup, ...rest } = detail
    const others = Object.keys(collections ?? {}).filter((name) => name !== list?.collection)
    return saysIt && !Object.keys(rest).length && !others.length && (!!collections || !!readOnStartup)
  }

  /**
   * The name of the list `match`'s line is about:  in a type's block, that type's (`listOf()`);
   * under a place, the one its words name, `{collection:plural_type}` or `{owner:known_type}`.
   */
  static listNamed(match: P.Match, group: P.Match | undefined, { plural = true } = {}): string {
    const list = PlaceDetail.listOf(match)
    if (list) return list.collection
    const words = `${group?.raw ?? ""}`
    return collectionNameFor(plural ? words.replace(/s$/, "") : words)
  }

  /** The type's list a line in a type's block is about (`parse()`):  `undefined` for a place's own line. */
  static listOf(match: P.Match): TypesList | undefined {
    return (match.data as PlaceDetailData).list
  }

  /** Nothing:  see the class. */
  getAST(match: P.MatchFor<this>): P.ASTStatementGroup {
    return new P.ASTStatementGroup(match, { statements: [] })
  }
}

/** Declared, so a `specialize()`d instance reads its own. */
export interface PlaceDetail<Groups extends string> {
  oldWords: boolean
  onlyInAType: boolean
}

/** The list of a type, its block's lines say more of (epic `data` P67). */
export type TypesList = {
  /** Its collection's name, as `core.place()` knows it:  `posts`. */
  collection: string
  /** Its type's class name:  `Post`. */
  typeName: string
  /** Its type:  where it's saved is read once the project has parsed. */
  type: P.TypeScope
}

/** A typed list's line under its place, and what it is in its type's block:  `PlaceDetail.movedToType()`. */
export type MovedLine = {
  /** The type whose block it goes in. */
  type: P.TypeScope
  /**
   * The whole line to write there:  `it is loaded from "/posts"`;  worked out once the project has parsed, when it
   * depends on what's declared further down (how many places its file has).
   */
  line: string | (() => string)
  /** Its kind:  the type's address, a list under each thing, or any other line about it (its id, a search). */
  how?: "address" | "list" | "line"
  /**
   * A list under each thing:  the property holding it, as its line names it (`"comments"`), and what its line takes
   * to say its address, `loaded from "/posts/{id}/comments"`.
   */
  property?: string
  suffix?: string
  /** Do the lines under it go to the type's own level:  a list's own settings? */
  nestedToTypeLevel?: boolean
  /** A list under each thing whose property's line is known:  that line, `its "comments" is a list of comments`. */
  propertyLine?: string
  /** A list under each thing whose things are a type of their own:  see `TypeLineMove.ownType` (Q159). */
  ownType?: TypeLineMove["ownType"]
}

/** The file `scope` is in. */
export function fileOf(scope: P.Scope | undefined): P.Scope | undefined {
  for (let each = scope; each; each = each.parentScope) if (each instanceof P.FileScope) return each
  return undefined
}

/** A type's block's first line, as written:  `a "post" is a thing`;  `undefined` when it isn't known. */
export function headerOf(type: P.TypeScope): string | undefined {
  const written = type.declaredBy?.inputText
    .split(/[\n\t]/)[0]
    ?.trim()
    .replace(/\s*:$/, "")
  return written && /\bis\b|\bes\b/.test(written) ? written : undefined
}

/** What a place line notes while parsing. */
type PlaceDetailData = {
  /** In a type's block:  that type's list. */
  list?: TypesList
}

/** `type`'s name in words, as its line says it:  `JsonplaceholderUser` => `jsonplaceholder user`. */
export function typeWordsOf(type: P.TypeScope): string {
  return snakeCase(type.name).replace(/_/g, " ")
}

/** The name of `type`'s collection:  its words, plural, `jsonplaceholder users` => `jsonplaceholder_users`. */
export function collectionOfType(type: P.TypeScope): string {
  return collectionNameFor(typeWordsOf(type))
}

/** The groups that name a field of the place's answer. */
const FIELD_GROUPS = ["name", "field", "inner", "outer", "more"]

/** A text's words, without its quotes. */
export function textIn(text: P.Match | undefined): string {
  return `${text?.raw ?? ""}`.trim().replace(/^["'`]|["'`]$/g, "")
}

/**
 * Where a field is that's inside others, as the engine reads it:  `the "items" of its "data"` => `data.items`.
 * - The dots stop here:  a program never writes one (`PlaceDetail.parse()`).
 */
export function fieldPathOf(groups: { field: P.Match; inner?: P.Match; outer?: P.Match }): string {
  const { field, inner, outer } = groups
  return [field, outer, inner].flatMap((each) => (each ? [textIn(each)] : [])).join(".")
}

/** The fields a line names, as compiled code names them;  no fields named:  every field. */
export function fieldsOrEvery(fields: P.Match | undefined): "every field" | string[] {
  if (!fields) return "every field"
  return (fields as P.Match & { items: P.Match[] }).items.map((item) => fieldNamed(textIn(item)))
}

/** A property's name as its row calls it, from its words:  what compiled code names it. */
export function fieldNamed(words: string): string {
  return P.JSWriter.instance.nameOf(snakeCase(words.trim()))
}

/** `words` as a pattern:  each run of spaces any run of them, everything else as itself. */
function asPattern(words = ""): string {
  return words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")
}
