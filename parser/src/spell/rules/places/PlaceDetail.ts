import { proto, snakeCase } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { Priority } from "spell/parser/spell/rules/rules.types"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"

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
   * Only under a place.
   * - Refuses a dot in a field's name:  what's inside a field is its own thing, read in words, so nobody ever reaches for a path.
   */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    if (!P.SubjectScope.of(scope)?.subjectType?.isA("Place")) return undefined
    const match = super.parse(scope, tokens)
    if (!match) return undefined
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
    return match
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

  /** Nothing:  see the class. */
  getAST(match: P.MatchFor<this>): P.ASTStatementGroup {
    return new P.ASTStatementGroup(match, { statements: [] })
  }
}

/** Declared, so a `specialize()`d instance reads its own. */
export interface PlaceDetail<Groups extends string> {
  oldWords: boolean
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
