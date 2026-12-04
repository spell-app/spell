import { camelCase, proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { PreferencePerCollection } from "spell/parser/spell/rules/classes/PreferencePerCollection"
import { SpellExpression } from "spell/parser/spell/rules/expressions"
import { Priority } from "spell/parser/spell/rules/rules.types"

/** A place's collection, as a datatype:  `every collection in ...`'s items. */
const COLLECTION = "collection"

/** One of a collection's properties, as a datatype:  `collection's properties`' items. */
const PROPERTY = "property"

/** A yes or no, as a datatype. */
const YES_OR_NO = "choice"

/**
 * `every_property_where` rule:  a collection's properties whose yes or no, said as a describing word, is yes
 * (epic `data-explorer` P4, I5);  with no word, every one of them.
 * - e.g. `every visible property in the collection`;  Spanish `cada propiedad visible en la colección`
 * - The word is a yes or no a preference per collection keeps for each property:
 *   `"visible properties" is a preference per collection`, then `its "visible" is yes or no, with default yes` under its
 *   `for each property in the collection`.  Its things are what's answered, so `prop's visible` reads the one kept for
 *   that property of that collection, and `set prop's visible to no` keeps it, taking it out of the list.
 *   - Or a yes or no every property has:  `every sortable property in the collection`.
 * - Each item reads as a property does:  `its name`, `the row's (prop) property`.
 * - A word no property's yes or no goes by is an error, once every type the program declares is known;  so is a word
 *   that's both a property's own and a preference's, `sortable` kept by a preference too (epic `data-explorer` P10, Q7).
 * - Compiles to `core.propertiesWhere(collection, "visible", VisibleProperty)`, read again as a kept value changes.
 * - With no word, `every property in the collection`:  every one, the hidden ones too, each the preference's thing
 *   holding its kept values (epic `data-explorer` P10, Q5) -- `core.propertiesIn(collection, VisibleProperty)`.
 *   - The program's one preference per collection;  with none, its plain properties;  with more than one, an error
 *     saying which words pick one.
 */
export class EveryPropertyWhere extends SpellExpression<"word?|collection"> {
  @proto static priority = Priority.mostSpecific

  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    if (!EveryPropertyWhere.holdsACollection(match.groups.collection)) return undefined
    const language = SP.Language.of(scope)
    if (!match.groups.word) {
      const preferences = () => EveryPropertyWhere.preferencesOf(match.scope)
      SP.SpellWarnings.refuseIf(
        match,
        () =>
          language.parserMessage("every-property-which-preference", {
            preferences: EveryPropertyWhere.namesOf(preferences())
          }),
        () => preferences().length > 1
      )
      return match
    }
    const word = `${match.groups.word.value}`
    // one refusal a line:  a word no property has, or one that's both a property's own and a preference's
    SP.SpellWarnings.refuseIf(
      match,
      () => {
        const preference = EveryPropertyWhere.preferenceOf(match)?.type
        if (!preference) return language.parserMessage("property-describing-word-unknown", { word })
        const words = PreferencePerCollection.wordsOf(preference) ?? preference.name
        return language.parserMessage("property-describing-word-both", { word, preference: words })
      },
      () => EveryPropertyWhere.isUnknown(match) || EveryPropertyWhere.isBoth(match)
    )
    return match
  }

  /** A list of the preference's type, when a preference keeps the word;  else of the built-in `property`. */
  getDatatype(match: P.MatchFor<this>): P.Datatype | undefined {
    const preference = match.groups.word
      ? EveryPropertyWhere.preferenceOf(match)?.type
      : EveryPropertyWhere.onlyPreferenceOf(match.scope)
    return P.listOf(preference ? preference.name : PROPERTY)
  }

  getAST(match: P.MatchFor<this>): P.ASTCoreMethodInvocation {
    if (!match.groups.word) {
      const preference = EveryPropertyWhere.onlyPreferenceOf(match.scope)
      const args: P.ASTExpression[] = [P.asAST<P.ASTExpression>(match.groups.collection.AST)]
      if (preference) args.push(new P.ASTTypeExpression(match, { name: preference.name }))
      return new P.ASTCoreMethodInvocation(match, { methodName: "propertiesIn", args })
    }
    const preference = EveryPropertyWhere.preferenceOf(match)
    // a property's own yes or no by the key its read names, in any language's words:  `ordenable` => `sortable`
    const builtIn = preference ? undefined : EveryPropertyWhere.builtInMember(match)
    const key =
      preference?.member.output ??
      /^\{it\}\.(\w+)$/.exec(builtIn?.readAs ?? "")?.[1] ??
      camelCase(`${match.groups.word?.value}`)
    const args: P.ASTExpression[] = [
      P.asAST<P.ASTExpression>(match.groups.collection.AST),
      new P.ASTStringLiteral(match, { value: JSON.stringify(key) })
    ]
    if (preference) args.push(new P.ASTTypeExpression(match, { name: preference.type.name }))
    return new P.ASTCoreMethodInvocation(match, { methodName: "propertiesWhere", args })
  }

  /**
   * Does `value` hold a place's collection:  its datatype, else, for a property declared further down (a stub as it
   * was read), what its owner's type says of it by now -- as `FirstFewThingsIn` asks.
   */
  private static holdsACollection(value: P.Match): boolean {
    if (value.datatype !== undefined) return value.datatype === COLLECTION
    const { ownerType } = value.data as { ownerType?: P.TypeScope }
    const words = (value.groups as { property?: P.Match }).property?.raw
    const member = words === undefined ? undefined : ownerType?.getMember(`${words}`)
    return member instanceof P.ScopeVariable && member.datatype === COLLECTION
  }

  /** Every preference per collection's type `scope` sees. */
  private static preferencesOf(scope: P.Scope): P.TypeScope[] {
    return EveryPropertyWhere.typesOf(scope).filter((type) => PreferencePerCollection.isPreferenceType(type))
  }

  /** The program's one preference per collection's type:  `undefined` for none, or more than one. */
  private static onlyPreferenceOf(scope: P.Scope): P.TypeScope | undefined {
    const preferences = EveryPropertyWhere.preferencesOf(scope)
    return preferences.length === 1 ? preferences[0] : undefined
  }

  /** The preferences, as their lines say them:  `"visible properties", "column widths"`. */
  private static namesOf(types: readonly P.TypeScope[]): string {
    return types.map((type) => `"${PreferencePerCollection.wordsOf(type) ?? type.name}"`).join(", ")
  }

  /** The preference per collection whose things keep the word as a yes or no, and that member:  `undefined` if none. */
  private static preferenceOf(
    match: P.MatchFor<EveryPropertyWhere>
  ): { type: P.TypeScope; member: P.ScopeVariable } | undefined {
    const word = `${match.groups.word?.value}`
    for (const type of EveryPropertyWhere.typesOf(match.scope)) {
      if (!PreferencePerCollection.isPreferenceType(type)) continue
      const member = type.variables.get(word, "LOCAL_ONLY")
      if (member instanceof P.ScopeVariable && member.datatype === YES_OR_NO) return { type, member }
    }
    return undefined
  }

  /** The built-in `property`'s yes or no the word names:  `sortable`. */
  private static builtInMember(match: P.MatchFor<EveryPropertyWhere>): P.ScopeVariable | undefined {
    const member = match.scope.getType(PROPERTY)?.variables.get(`${match.groups.word?.value}`, "LOCAL_ONLY")
    return member instanceof P.ScopeVariable && member.datatype === YES_OR_NO ? member : undefined
  }

  /** Is the word no property's yes or no, with every type the program declares known (none a stub still)? */
  private static isUnknown(match: P.MatchFor<EveryPropertyWhere>): boolean {
    if (EveryPropertyWhere.preferenceOf(match) || EveryPropertyWhere.builtInMember(match)) return false
    return !EveryPropertyWhere.typesOf(match.scope).some((type) => type.stub)
  }

  /** Is the word both a preference's yes or no and the built-in `property`'s own:  `sortable`, kept by a preference? */
  private static isBoth(match: P.MatchFor<EveryPropertyWhere>): boolean {
    return !!EveryPropertyWhere.preferenceOf(match) && !!EveryPropertyWhere.builtInMember(match)
  }

  /** Every type `scope` sees, its own and its parents'. */
  private static typesOf(scope: P.Scope): P.TypeScope[] {
    const types: P.TypeScope[] = []
    for (let list = scope.types; list; list = list.parent) {
      types.push(...list.scan((type) => PreferencePerCollection.isPreferenceType(type) || !!type.stub))
    }
    return types
  }
}
