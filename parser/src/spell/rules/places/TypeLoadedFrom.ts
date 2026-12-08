import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"
import { SavedInPlace } from "./SavedInPlace"
import { PlaceDetail, collectionOfType, fieldNamed, textIn, typeWordsOf, type PlaceDetailValue } from "./PlaceDetail"
import { placesInFileOf } from "./places.shared"

/** The first brace in an address:  a thing's id, whatever it says (`{name}`, `{login}`), as `are found at` reads it. */
const FIRST_BRACE = /\{[^{}/]*\}/

/**
 * `type_loaded_from` rule:  where a type's things are read, in its own block (epic `data` P67, r11).
 * - e.g. `it is loaded from "/posts"`:  its list, at that address of the one place its file declares
 * - e.g. `it is loaded from the published sheet at "volunteers"`:  in a file with more than one place, naming it;
 *   the short form there is refused, naming the file's places
 * - It says what `it lives in jsonplaceholder` says, and the server's `posts live at "/posts"` too:
 *   the type lives in that place, its list at that address.
 * - A brace in the address, `it is loaded from "/users/{name}"`:  each is read one at a time, by its id, with no list
 *   of them all (Q141), as `users are found at` read before.
 *   - With `many are loaded from "/users"` beside it (`ManyLoadedFrom`, Q157):  the list is there, and one thing is
 *     read at this line's address.
 * - A brace naming ANOTHER type's id, `it is loaded from "/netlists/{netlist's id}/revisions"` (Q159):
 *   these are a list under each of that type's things.  That type's list property of them,
 *   `its "revisions" is a list of netlist revisions`, reads them there, the brace filled from its id.
 *   - Spanish's brace:  `se carga desde "/netlists/{identificador de netlist}/revisions"` (Q160);
 *     English's reads in every language (`PlaceDetail.othersIdPatterns()`).
 * - Its settings are lines of their own in the same block (`check it every 30 seconds`, `it filters by user-id`),
 *   gathered with it by its place (`CreatePlace.detailsOf()`).
 * - Compiles as `it lives in` does:  the type's `savedIn`.
 */
export class TypeLoadedFrom extends SavedInPlace<"type|place?|path", TypeLoadedFromData> {
  /**
   * The place it names, else the one place its file declares;  refused in a file with several, naming them.
   * - A brace naming another type's id finds that type's list of these:  refused when it has none, naming the line
   *   to add.
   */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    const language = SP.Language.of(scope)
    const { place, path } = match.groups
    const subject = P.SubjectScope.of(scope)?.subjectType
    if (!subject || subject.isA("Place")) return undefined
    if (place) {
      const placeType = scope.getType(place.datatype)
      if (!placeType?.placeName) return undefined
      match.data.placeType = placeType
    } else {
      const places = placesInFileOf(scope)
      const line = `it is loaded from ${textIn(path) ? `"${textIn(path)}"` : ""}`
      if (places.length !== 1) {
        const names = places.map((each) => each.placeName!.replace(/_/g, " ")).join(", ")
        const key = places.length ? "loaded-from-which-place" : "loaded-from-no-place"
        const first = places[0]?.placeName?.replace(/_/g, " ") ?? ""
        return SpellStatement.refuse(match, language.parserMessage(key, { line, places: names, first }))
      }
      match.data.placeType = places[0]!
      // a place further down the file makes it two:  said once the file has parsed
      const message = () => {
        const all = placesInFileOf(scope).map((each) => each.placeName!.replace(/_/g, " "))
        return language.parserMessage("loaded-from-which-place", { line, places: all.join(", "), first: all[0] })
      }
      SP.SpellWarnings.refuseIf(match, message, () => placesInFileOf(scope).length > 1)
    }
    // a type lives in one place (Q149)
    const already = subject.saved?.placeType
    if (already && already !== match.data.placeType && already.placeName) {
      const message = language.parserMessage("type-in-two-places", { place: already.placeName.replace(/_/g, " ") })
      return SpellStatement.refuse(match, message)
    }
    // its second line, a list under another type's things too:  the type's place is said once, by its first
    match.data.again = already === match.data.placeType
    match.data.collection = collectionOfType(subject)
    const under = othersIdIn(language, textIn(path))
    if (under) {
      const refused = this.findOwner(match, subject, under[1]!.trim())
      if (refused) return refused
    }
    return match
  }

  /**
   * The type `ownerWords` names, whose things these are a list under:  into `match.data.owner`, its list property of
   * these found once the project has parsed (`underOf()`), as it may be declared further down.
   * - `undefined` when found, else the refusal;  no list of these there is refused once the project has parsed,
   *   naming the line to add.
   */
  private findOwner(match: P.MatchFor<this>, subject: P.TypeScope, ownerWords: string): P.Match | undefined {
    const { scope } = match
    const language = SP.Language.of(scope)
    // a name of several words dashed, as a type is named everywhere:  `registry asset` => `RegistryAsset`
    const owner = scope.getType(SP.typeName(ownerWords.split(/\s+/).join("-")))
    if (!owner) {
      return SpellStatement.refuse(match, language.parserMessage("loaded-under-no-type", { type: ownerWords }))
    }
    // its plural in the file's own language, `stepes` in Spanish:  how the owner's list property names its type
    const ours = P.pluralize(typeWordsOf(subject))
    match.data.owner = { type: owner, subject, plural: ours }
    const line = PlaceDetail.typeLine(match, "listOf", { property: ours, type: ours })
    const message = language.parserMessage("loaded-under-no-link", { owner: typeWordsOf(owner), line })
    // at its address, as the short form's own refusal is the line's
    SP.SpellWarnings.refuseIf(match, message, (holder) => !TypeLoadedFrom.underOf(holder), match.groups.path)
    return undefined
  }

  /** Its type's `savedIn`, by its first such line:  a second compiles to nothing of its own. */
  getAST(match: P.MatchFor<this>): P.ASTStatementGroup {
    if (match.data.again) return new P.ASTStatementGroup(match, { statements: [] })
    return super.getAST(match)
  }

  /** SIDE EFFECT:  our type is saved in the place this line names -- see `SavedInPlace.mutateScope()`. */
  mutateScope(match: P.MatchFor<this>) {
    this.declareSavedIn(match as P.Match, match.data.placeType!)
  }

  /**
   * What it adds to its place's lines:  the type's list at its address;  or, read under another type's things,
   * that type's list of them (`listsUnder`).
   * - One by one (a brace in it):  the brace is its id, `{id}`, as `are found at` read it.
   */
  static detailOf(match: P.Match): PlaceDetailValue {
    const { collection, owner } = match.data as TypeLoadedFromData
    const written = textIn(match.groups.path as P.Match)
    if (owner) {
      const under = TypeLoadedFrom.underOf(match)
      if (!under) return {}
      const language = SP.Language.of(match.scope)
      const at = PlaceDetail.othersIdPatterns(language)
        .reduce((each, pattern) => each.replace(pattern, "{id}"), written)
        .replace(/\{([^{}/]*)\}/g, (_brace, name: string) => (name === "id" ? "{id}" : `{${fieldNamed(name)}}`))
      return { listsUnder: { [under.collection]: { [under.field]: at } } }
    }
    return { collections: { [collection!]: { at: written.replace(FIRST_BRACE, "{id}") } } }
  }

  /**
   * Is this type's list read under another type's things (`{netlist's id}`)?  That type's collection, and its
   * property holding these:  its list's own lines are that list's.
   * - Read off the records found while parsing, once the project has parsed.
   * - Its LIST of these:  a single one of them it also has, `its "current revision" is a revision`, isn't it.
   */
  static underOf(match: P.Match): { collection: string; field: string } | undefined {
    const { owner } = match.data as TypeLoadedFromData
    if (!owner) return undefined
    const names = [typeWordsOf(owner.subject), owner.plural, owner.subject.name].map(squashed)
    const isOurs = (variable: P.ScopeVariable) =>
      /^list of /.test(`${variable.datatype ?? ""}`) &&
      names.includes(squashed(`${variable.datatype}`.replace(/^list of /, "")))
    const holder = owner.type.variables.scan(isOurs).find(isOurs)
    return holder && { collection: collectionOfType(owner.type), field: fieldNamed(`${holder.name}`) }
  }

  /** Does its address have a brace:  one is read at a time, by its id? */
  static isOneAtATime(match: P.Match): boolean {
    return FIRST_BRACE.test(textIn(match.groups.path as P.Match))
  }
}

/** What `type_loaded_from` notes while parsing. */
type TypeLoadedFromData = {
  /** The place it's loaded from. */
  placeType?: P.TypeScope
  /** Its type's collection:  `posts`. */
  collection?: string
  /** Read under each thing of another type:  that type, and our own. */
  owner?: { type: P.TypeScope; subject: P.TypeScope; plural: string }
  /** Its type already lives in this place, by a line above:  a list under another type's things too. */
  again?: boolean
}

/** A type's name, any way it's written, the same:  `netlist-revisions`, `NetlistRevision`, `netlist revision`. */
function squashed(words: string): string {
  return words
    .toLowerCase()
    .replace(/[^a-z0-9\p{L}]/gu, "")
    .replace(/s$/, "")
}

/** The brace in `address` naming ANOTHER type's id, in `language`'s words or English's:  its group 1, that type's. */
function othersIdIn(language: SP.Language, address: string): RegExpExecArray | undefined {
  for (const pattern of PlaceDetail.othersIdPatterns(language)) {
    const found = pattern.exec(address)
    if (found) return found
  }
  return undefined
}
