import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"
import { TypeDeclaration } from "./TypeDeclaration"

/**
 * `preference_per_collection` rule:  values kept for the person for each property of each collection a page shows
 * (epic `data-explorer` P4, I5):
 *
 * ```spell
 * "visible properties" is a preference per collection, stored on this device
 * 	for each property in the collection
 * 		its "visible" is yes or no, with default yes
 * ```
 *
 * - Declares a type of its own, named as the preference is, made singular (`visible property`), made from `property`:
 *   one of its things for each property of each collection, which says what the property does (`its name`,
 *   `its kind` ...) and holds the values its body declares (`its visible`).
 *   - `every visible property in the collection` reads them:  `core.propertiesWhere()`, `EveryPropertyWhere`.
 * - Its body's one line, `for each property in the collection` (`preference_for_each_property`), holds its values'
 *   declarations:  each one a preference, kept as `its "theme" is a preference` is (`remembered`), so the same keys
 *   and the same reactivity do the work (`core/remembered.ts`).
 * - Kept per place AND collection:  each thing's id is `visible properties/<place>/<collection>/<property>`, so a
 *   column hidden in one collection never changes another's, nor another place's collection of the same name.
 * - `, stored on this device` may be said;  `, for each tab` keeps them for this browser tab only.
 * - Compiles to `export class VisibleProperty extends Thing { static preference = "visible properties" }`, and
 *   its body's values as any type's properties.  Its things are made by the core, never by the program.
 */
export class PreferencePerCollection extends TypeDeclaration<
  "type|each_tab?|with_nested_statements?|body?",
  { preferencePerCollection?: { remembered: true | "tab" } }
> {
  @proto static declares: P.DeclaresSpec = { kind: "type", name: "type", detail: "type" }

  /**
   * Notes how its values are kept, for its body's declarations (`rememberedOf()`);  then refuses a name some other
   * type goes by already (`TypeDeclaration.refuseTakenNames()`).
   */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    match.data.preferencePerCollection = { remembered: match.groups.each_tab ? "tab" : true }
    return this.refuseTakenNames(match)
  }

  /** Its body takes the line under it, colon or not. */
  takesNestedBody(_match: P.Match): boolean {
    return true
  }

  /** SIDE EFFECT:  declares its type, made from the built-in `property`, so its things read as properties do. */
  mutateScope(match: P.MatchFor<this>) {
    this.declareType(match, PROPERTY_TYPE)
  }

  /**
   * How a property declared on `type` is kept, when `type` is a preference per collection's:  `true` on this device,
   * `"tab"` for this browser tab only;  `undefined` for any other type.
   */
  static rememberedOf(type: P.TypeScope | undefined): true | "tab" | undefined {
    const data = type?.declaredBy?.data as { preferencePerCollection?: { remembered: true | "tab" } } | undefined
    return data?.preferencePerCollection?.remembered
  }

  /** Is `type` a preference per collection's? */
  static isPreferenceType(type: P.TypeScope | undefined): boolean {
    return PreferencePerCollection.rememberedOf(type) !== undefined
  }

  /** The preference's words, as its line says them:  `visible properties`;  `undefined` for any other type. */
  static wordsOf(type: P.TypeScope | undefined): string | undefined {
    if (!PreferencePerCollection.isPreferenceType(type)) return undefined
    const written = (type!.declaredBy as P.MatchFor<PreferencePerCollection>).groups.type
    return PreferencePerCollection.writtenWords(written)
  }

  /** A quoted type's words, without their quotes:  `visible properties`. */
  private static writtenWords(type: P.Match): string {
    return `${type.raw ?? type.value}`.replace(/^["']|["']$/g, "")
  }

  /**
   * `export class VisibleProperty extends Thing { static preference = "visible properties" }`:  a thing, though
   * the language reads it as a property, since its things are the core's (`core.propertiesWhere()`).
   */
  getAST(match: P.MatchFor<this>): P.ASTStatementGroup {
    const { type } = match.groups
    const typeAST = P.matchAST<P.ASTTypeExpression>(type)
    const words = PreferencePerCollection.writtenWords(type)
    const preference = new P.ASTStaticDefinition(match, {
      type: typeAST,
      name: "preference",
      value: new P.ASTStringLiteral(match, JSON.stringify(words))
    })
    return new P.ASTStatementGroup(match, {
      statements: [
        new P.ASTClassDeclaration(match, {
          type: typeAST,
          superType: new P.ASTTypeExpression(match, { raw: "thing", name: P.BUILT_IN_CLASS_NAMES.thing! }),
          members: [preference]
        })
      ]
    })
  }
}

/**
 * `preference_for_each_property` rule:  a preference per collection's body, `for each property in the collection`,
 * the values it keeps for each property indented under it -- see `PreferencePerCollection`.
 * - Only there:  anywhere else it's refused, saying where it goes.
 * - Its body is about the preference's type:  `its "visible" is ...` declares a value of each of its things.
 * - Compiles to nothing itself:  its body's lines compile beside it, into the preference's class (`flatBody`).
 */
export class PreferenceForEachProperty extends SpellStatement<"with_nested_statements?|body?"> {
  @proto static alias = "statement"
  @proto static flatBody = true

  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    if (PreferenceForEachProperty.preferenceOf(scope)) return match
    const message = SP.Language.of(scope).parserMessage("for-each-property-outside-preference")
    return SpellStatement.refuse(match, message)
  }

  /** Its body takes the lines under it, colon or not. */
  takesNestedBody(_match: P.Match): boolean {
    return true
  }

  /** Its body is the preference's:  `its` is the preference's type. */
  getNestedScopeForMatch(match: P.MatchFor<this>): P.Scope {
    return match.scope
  }

  /** The preference per collection whose body `scope` is:  `undefined` anywhere else. */
  private static preferenceOf(scope: P.Scope): P.Match | undefined {
    if (!(scope instanceof P.SubjectScope)) return undefined
    const declaredBy = scope.declaredBy
    return declaredBy?.rule instanceof PreferencePerCollection ? declaredBy : undefined
  }

  /** Nothing of its own:  its body's lines compile beside it. */
  getAST(match: P.MatchFor<this>): P.ASTStatementGroup {
    return new P.ASTStatementGroup(match, { statements: [] })
  }
}

/** The built-in type a preference per collection's type is made from. */
const PROPERTY_TYPE = "property"
