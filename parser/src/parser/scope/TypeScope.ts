import { snakeCase, type PropRule } from "spell/util"
import { P } from "spell/parser/parser"
// Import directly to avoid circular import
import { BlockScope } from "./BlockScope"

/**
 * `TypeScope` -- a scope which encapsulates a known class or type.
 *  - `name` is the name of the type.
 *  - `superType` is name of the superclass, if any.
 *  - `methods` (from BlockScope) are instance methods' records -- see `ScopeMethod`.
 *  - `variables` (from BlockScope) are instance fields
 *  - `classMethods` and `classVariables` are static to the class.
 *  - `itemType`:  what a list type holds, e.g. `Card` for `a deck is a list of cards`.
 *  - `a card belongs to one pile`:  the item type's member naming its pile -- see `declareOwnerMember()`.
 *  - Member lookup walks the super-type chain:  `chain()`, `isA()`, `getMember()`.
 */
/** Where a type is saved, as `- it is saved in the family cookbook` says. */
export type SavedPlace = {
  /** The place's name, as `core.place()` knows it:  `family_cookbook`. */
  place: string
  /** The place's type:  what the compiler asks what it can do. */
  placeType: TypeScope
  /** The collection its things are in:  `recipes`. */
  collection: string
  /**
   * The type's own block, whose lines say more of its list there (epic `data` P67):
   * `it is loaded from "/posts"`, `check it every 30 seconds` ...;  read by its place as the project compiles.
   */
  block?: P.Match
}

/**
 * What a place's lines say that the compiler asks about, for a place another project declared (epic `data` I19).
 * - In that project's declarations, as plain data:  an imported place has no `declaredBy` to read the lines from.
 * - The same names as a place's own lines give them (`CreatePlace.detailsOf()`).
 */
export type ImportedPlaceDetails = {
  /** Asks what changed this often:  `check it every 5 seconds`.  In seconds. */
  checkedEvery?: number
  /** Its own search:  `it searches names with "q"`. */
  searches?: ImportedPlaceSearch
  /** Nothing can be written to it, as far as the compiler can tell:  a sheet at a plain address, say. */
  readOnly?: boolean
  /** The fields it filters by itself, for every list:  `it filters by cuisine`.  Left out:  none. */
  filters?: "every field" | string[]
  /** The fields it sorts by itself, for every list:  `it sorts by title`.  Left out:  none. */
  sorts?: "every field" | string[]
  /** The sorts every list has names of its own for:  `it can be sorted by:`, under the place's line. */
  sortOrders?: { name: string; as: string; field: string }[]
  /** How every list is asked which way round:  under `it can be sorted by any field, with "sort"`. */
  sortDirections?: { param: string; descending?: string; ascending?: string }
  /** What its lines say of each collection, by the name a type's `savedIn` knows it by:  only what's said. */
  collections?: Record<string, ImportedPlaceCollection>
}

/** How a place, or one of its collections, is searched. */
export type ImportedPlaceSearch = {
  /** The query parameter:  `q`. */
  param: string
  /** The fields it looks through. */
  fields: string[]
}

/** What a place's lines say of one collection -- see `ImportedPlaceDetails`. */
export type ImportedPlaceCollection = {
  /** Where it is, when its line says:  `/page/summary/{name}`. */
  at?: string
  /** How this one is searched, on its own. */
  searches?: ImportedPlaceSearch
  /** Given only to a search, with no list of them all. */
  searchedOnly?: boolean
  /** The fields it's asked for by, each a query parameter. */
  askedBy?: string[]
  /** The fields this one filters by itself, said under its own line:  `it filters by job id`. */
  filters?: "every field" | string[]
  /** The sorts it has names of its own for:  `{ name: "creation", as: "created_at", field: "createdAt" }`. */
  sortOrders?: { name: string; as: string; field: string }[]
  /** The fields this one sorts by itself:  `jobs can be sorted by any field, with "sort"`. */
  sorts?: "every field" | string[]
  /** How it's asked which way round:  `- newest first with "order" as "desc"`;  a way left out isn't its. */
  sortDirections?: { param: string; descending?: string; ascending?: string }
}

/** How a type's records are published, as `- it is published as "..."` says. */
export type PublishedAs = {
  /** Its Lexicon's name, an NSID, when the line names one:  `xyz.statusphere.status`. */
  name?: string
}

export class TypeScope extends BlockScope {
  /** Name of the type, which should be singular.  Will be normalized to PascalCase. */
  declare name: string
  /** Name of superclass, which should be singular.  Will be normalized to PascalCase. */
  declare superType?: string
  /**
   * Short name the type goes by too, e.g. `Account` for `a bank account aka account is a thing`.
   * - `scope.types` finds the type by it, singular or plural -- after every type's own name.
   * - Normalized to PascalCase, like `name`.
   */
  declare aka?: string
  /**
   * The grammatical gender its name has, in the language it was declared in -- `undefined` for none.
   * - e.g. `feminine` for `una carta es una cosa`, read off its declaration's article (epic `spanish` P8):
   *   the language pack's `genderOf()` says which.
   * - English types have none.
   * - Read when a later article must agree with it, e.g. `el carta` warns "`la carta`?" -- see `SP.Language.agreement()`.
   */
  declare gender?: string
  /**
   * Keys of the properties its files declare, found by a scan before they parse -- `undefined` if none.
   * - So `the X` can read a property declared further down:  see `P.Parser.stubDeclaredProperties()`.
   * - Journaled:  see `declarePropertyAhead()`.  Read through `knowsPropertyAhead()`.
   */
  declare propertiesAhead?: string[]
  /** If true, the type was created as a stub. */
  declare stub?: boolean
  /**
   * Path of the file it's the head of:  a page alone in its file, known to the project by its name and properties
   * before its file parses (`P.FileHead`).
   * - The page's own declaration goes in the page's own scope, beside this:  see `IncrementalProject`.
   */
  declare alonePage?: string
  /**
   * The language its declaration is written in, e.g. `en`, when a stub knows it before its declaration parses:
   * `P.Parser.stubDeclaredTypes()` sets it from the declaring file's parser (epic `spanish` J89).
   * - Spell asks it through `SP.SpellType.languageOf()`, which reads a declared type's from its `declaredBy`.
   */
  declare lang?: string
  /**
   * What a list type holds, e.g. `Card` for `a deck is a list of cards` -- `undefined` for any other type.
   * - Set when declared (`claim()` for a stub), so journaled with it.
   * - Read through `scope.getItemType()`, which walks the super-type chain:  a sub-type of `Deck` holds cards too.
   */
  declare itemType?: P.Datatype
  /**
   * A VALUE kind's values, and where its list is kept -- `undefined` for any other type.
   * - e.g. `Suit`, from `"suits" as one of clubs, ...` in a deck's outline body:
   *   `{ values: ["clubs", ...], listOn: "Deck", listName: "Suits" }`
   * - Or a property's own list's kind, e.g. `CardSuit` from a card's `its "suit" is one of clubs, ...`:
   *   see `ValueKind.property`.
   * - Its values stay plain text or numbers when the code runs;  its properties are static methods of its class,
   *   read as `Suit.color(value)` (epic page `outline-spell`, Q10).  See spell's `value_kind`.
   * - Set when declared (`claim()` for a stub), so journaled with it.
   */
  declare valueKind?: ValueKind
  /**
   * A view's SLOTS:  the named drawings it places, which it or a type built on it draws (epic `elemental-spell` P5),
   * e.g. a two sided view's `front` and `back` -- `undefined` if it has none.
   * - Declared by spell's `- it has slots "front" and "back"`, or by a slot's own drawing, `- to draw its front:`.
   * - Journaled:  see `declareSlot()`.  Read through `hasSlot()`, which walks the super-type chain.
   */
  declare slots?: string[]
  /**
   * A DIMENSION's units, e.g. `Length`'s meter, centimeter, inch ... (epic `language` P23).
   * - `undefined` for any other type.
   * - Declared by spell's `- its base is "meter", aka "m"` and `- one "inch", aka "in", is 2.54 cm` in a dimension's
   *   body;  the built-in dimensions' come from their compiled table (spell's `loadBuiltInDimensions()`).
   * - Journaled:  see `declareUnit()`.  Read through `unitNamed()`.
   */
  declare units?: DimensionUnit[]
  /**
   * A SITE's pages by their addresses, e.g. `{ "/films/:film": "film page" }` (epic `mockup` P1).
   * - `undefined` for any type but a site.
   * - Declared by its body's `- it has a film page at "/films/:film"` lines, so a second page at the same address
   *   is refused:  see spell's `site_page`.
   * - Journaled:  see `declareSitePage()`.
   */
  declare sitePages?: Record<string, string>
  /**
   * A site's dialogs and sidebars (and its not found and error pages), by the words its lines name them:
   * `settings dialog` (epic `mockup` P3, T6).
   * - What `go to the ...` / `show the ...` are checked against, with `sitePages`, once the project has parsed.
   * - Journaled:  see `declareSiteOverlay()`.
   */
  declare siteOverlays?: readonly string[]
  /**
   * Where we're saved:  the place's name, its type, and our collection there (epic `data` P11).
   * - Journaled:  see `declareSaved()`.  Read through `savedPlace()`, which walks the super-type chain.
   * - Read when a project compiles, off the record a read found while parsing, as a kind's list is:
   *   so a read above the line that says it means the place too (decision 1 of The Words).
   */
  declare saved?: SavedPlace
  /** `- it keeps no times`:  it has no `created` or `modified` (epic `data` T57).  Journaled:  see `declareKeepsNoTimes()`. */
  declare keepsNoTimes?: boolean
  /**
   * What its place lets be done to its things, by its line (epic `data` P49):  `enabled operations are read, add`,
   * each as compiled code names it (`read`, `add`, `change`, `delete`, `all`, an action's method);
   * `all operations are disabled` is none.
   * - Left out:  every one.  Journaled:  see `declareEnabledOperations()`.
   */
  declare enabledOperations?: readonly string[]
  /**
   * Its records are published as a Lexicon, AT Protocol's schema language (epic `atmosphere` P10):
   * `- it is published as "xyz.statusphere.status"`, or `- it is published`, named by its project's address.
   * - What the language's round-trip warnings watch.
   * - Journaled:  see `declarePublished()`.
   */
  declare published?: PublishedAs
  /** A place's kind, in the words `core.place()` knows, e.g. `sheet`:  what the compiler can say about it.  A library's:  none. */
  declare placeKind?: string
  /** A place's name, as its lines say it:  `family_cookbook`. */
  declare placeName?: string
  /**
   * The project a place is declared in, when it has an address:  `@test/store-b` (epic `language` J310).
   * - With `placeName`, the place's id as the running program knows it:  `@test/store-b#store`, so two projects'
   *   places of one name both work in one program.  The spell folder works it out (`SP.placeIdOf()`).
   */
  declare placeProject?: string
  /**
   * Where a project data folder's things are, as the page server serves them:  `/api/places/spaces/...`.
   * - What a projection of it names as its source (epic `atmosphere` P17).  Any other place:  none.
   */
  declare placeAt?: string
  /**
   * What the compiler asks about a place from another project's lines:  see `ImportedPlaceDetails`.
   * - None for a place of our own, whose lines are read through `declaredBy`.
   */
  declare importedPlaceDetails?: ImportedPlaceDetails
  /**
   * The name each of our slots compiles by, when it isn't its own -- e.g. a two sided view's Spanish `frente` draws
   * with `drawFront()` (epic `elemental-spell` Q71):  a built-in template has ONE class, whatever language says it.
   * - Read through `slotOutput()`, which walks the super-type chain.
   */
  declare slotOutputs?: Record<string, string>
  /**
   * Name of our class when the code runs, if not `name` -- e.g. `Card` for a type imported as `Playingcard`.
   * - Why:  runtime type checks compare class names as strings, e.g. `core.isOfType(thing, 'Card')`.
   *   Compiled code names the class by `name` -- `import { Card as Playingcard }` -- but that doesn't rename it.
   * - See `P.ASTTypeExpression.runtimeName`.
   */
  declare runtimeName?: string
  /**
   * Match whose `mutateScope()` declared this type, if it came from source -- for go-to-definition etc.
   * - For a `stub`, its FIRST mention, e.g. a property definition before the type's own `is a` line.
   */
  declare declaredBy: P.Match | undefined
  /** Where it was declared, if IMPORTED -- so there's no `declaredBy`.  See `P.DeclaredAt`. */
  declare declaredAt?: P.DeclaredAt

  /** Create with a string `typeName`, or `TypeScopeProps` object; normalizes `name`/`superType` to PascalCase. */
  constructor(typeName: string)
  constructor(props: TypeScopeProps)
  constructor(input: string | TypeScopeProps) {
    // If passed in as a string, use it as the name
    if (typeof input === "string") super({ name: input })
    else super(input)

    if (!this.name) throw new TypeError("Types must be created with a 'name'")

    // Make sure type `name` and `superType` are in PascalCase
    this.name = P.classCase(this.name)
    if (this.superType) this.superType = P.classCase(this.superType)
    if (this.aka) this.aka = P.classCase(this.aka)
  }

  ////////////////
  // ## Declaring
  ////////////////

  /**
   * SIDE EFFECT:  `name` is one of our slots -- see `slots`.  Journaled, so incremental parsing can take it back.
   * - Once only:  a second declaration of the same slot changes nothing.
   */
  declareUnit(unit: DimensionUnit): void {
    const units = [...(this.units ?? []).filter((it) => it.id !== unit.id), unit]
    P.ParseJournal.assign(this.parser?.journal, this as TypeScope, { units })
  }

  /** Our unit written as `name` (its name or an `aka`, any case for a name of several letters) -- see `units`. */
  unitNamed(name: string): DimensionUnit | undefined {
    const exact = this.units?.find((unit) => unit.names.includes(name))
    return (
      exact ??
      this.units?.find((unit) => unit.names.some((it) => it.length > 2 && it.toLowerCase() === name.toLowerCase()))
    )
  }

  /** Is this a dimension, a kind of measure:  `Length`, or a program's own `data size is a dimension`?  See `units`. */
  get isDimension(): boolean {
    return this.superType === "Dimension" || !!this.units
  }

  declareSlot(name: string, declaredBy: P.Match): void {
    if (this.slots?.includes(name)) return
    P.ParseJournal.assign(declaredBy.scope.parser?.journal, this as TypeScope, { slots: [...(this.slots ?? []), name] })
  }

  /** SIDE EFFECT:  page `page` of this site is at `address` -- see `sitePages`.  Journaled. */
  declareSitePage(address: string, page: string, declaredBy: P.Match): void {
    if (this.sitePages?.[address] === page) return
    P.ParseJournal.assign(declaredBy.scope.parser?.journal, this as TypeScope, {
      sitePages: { ...this.sitePages, [address]: page }
    })
  }

  /** SIDE EFFECT:  `name` is one of this site's dialogs or sidebars -- see `siteOverlays`.  Journaled. */
  declareSiteOverlay(name: string, declaredBy: P.Match): void {
    if (this.siteOverlays?.includes(name)) return
    P.ParseJournal.assign(declaredBy.scope.parser?.journal, this as TypeScope, {
      siteOverlays: [...(this.siteOverlays ?? []), name]
    })
  }

  /** SIDE EFFECT:  we're saved as `saved` says -- see `saved`.  Journaled. */
  declareSaved(saved: SavedPlace, declaredBy: P.Match): void {
    P.ParseJournal.assign(declaredBy.scope.parser?.journal, this as TypeScope, { saved })
  }

  /**
   * The types saved in us, a place, by a line in their own block (epic `data` P67):  their blocks say more of
   * their lists here.  Journaled:  see `declareSavedHere()`.
   */
  declare savedHere?: readonly TypeScope[]

  /** SIDE EFFECT:  `type` is saved in us, a place, by a line in its own block -- see `savedHere`.  Journaled. */
  declareSavedHere(type: TypeScope, declaredBy: P.Match): void {
    if (this.savedHere?.includes(type)) return
    P.ParseJournal.assign(declaredBy.scope.parser?.journal, this as TypeScope, {
      savedHere: [...(this.savedHere ?? []), type]
    })
  }

  /** SIDE EFFECT:  we do without `created` and `modified` -- see `keepsNoTimes`.  Journaled. */
  declareKeepsNoTimes(declaredBy: P.Match): void {
    P.ParseJournal.assign(declaredBy.scope.parser?.journal, this as TypeScope, { keepsNoTimes: true })
  }

  /** SIDE EFFECT:  our place lets only these be done to our things -- see `enabledOperations`.  Journaled. */
  declareEnabledOperations(enabledOperations: readonly string[], declaredBy: P.Match): void {
    P.ParseJournal.assign(declaredBy.scope.parser?.journal, this as TypeScope, { enabledOperations })
  }

  /** SIDE EFFECT:  our records are published, as `published` says -- see `published`.  Journaled. */
  declarePublished(published: PublishedAs, declaredBy: P.Match): void {
    P.ParseJournal.assign(declaredBy.scope.parser?.journal, this as TypeScope, { published })
  }

  /** SIDE EFFECT:  we're this place, of this kind -- see `placeKind`, `placeName`, `placeAt`.  Journaled. */
  declarePlace(
    place: { placeKind?: string; placeName: string; placeAt?: string; placeProject?: string },
    declaredBy: P.Match
  ): void {
    P.ParseJournal.assign(declaredBy.scope.parser?.journal, this as TypeScope, place)
  }

  /** Where we or a super-type of ours is saved -- `undefined` for a type kept in memory. */
  savedPlace(): SavedPlace | undefined {
    return this.chain().find((type) => type.saved)?.saved
  }

  /**
   * SIDE EFFECT:  property `words` is declared somewhere in our files -- see `propertiesAhead`.  Journaled.
   * - Redone, it's added to our names ahead as they are then (epic `language` P59):  another file's stubs may have
   *   changed them since.
   */
  declarePropertyAhead(words: string): void {
    const key = snakeCase(words)
    if (this.propertiesAhead?.includes(key)) return
    let previous = this.propertiesAhead
    const redo = () => {
      previous = this.propertiesAhead
      if (!previous?.includes(key)) this.propertiesAhead = [...(previous ?? []), key]
    }
    redo()
    this.parser?.journal?.record({
      undo: () => (this.propertiesAhead = previous),
      redo,
      change: { kind: "note", target: this, value: `${AHEAD}${key}` }
    })
  }

  /**
   * The member `name` we inherit:  the nearest one a type we're built on declares -- `undefined` if none does.
   * - The member itself, NOT one of ours:  what a line giving an inherited member a value must compile to.
   */
  inheritedMember(name: string): P.ScopeVariable | undefined {
    const superType = this.superType ? this.getType(this.superType) : undefined
    for (const type of superType?.chain() ?? []) {
      const member = type.variables.get(name, "LOCAL_ONLY")
      if (member) return member
    }
    return undefined
  }

  /**
   * Each property of ours, own or inherited, whose list of values holds `word`, with the value as it's listed.
   * - The word as listed, or its singular or plural:  `club` is `clubs`.
   * - Text values only:  `2` never names a rank.
   * - The nearest record of each name:  a subtype's line about a property keeps its list.
   * - A lookup:  call it WHILE PARSING.
   */
  propertiesListing(word: string): Array<{ property: P.ScopeVariable; value: string }> {
    const singular = P.singularize(word)
    const found = new Map<string, { property: P.ScopeVariable; value: string }>()
    const lists = (property: P.ScopeVariable) =>
      !!property.listedValues?.some(
        (listed) => typeof listed === "string" && P.singularize(P.spellValueOf(listed)) === singular
      )
    for (const owner of this.chain()) {
      // only a property listing the word matters (`P.Outline`)
      for (const property of owner.variables.scan(lists)) {
        if (!property.listedValues || found.has(property.name)) continue
        for (const listed of property.listedValues) {
          if (typeof listed !== "string") continue
          const value = P.spellValueOf(listed)
          if (P.singularize(value) === singular) {
            found.set(property.name, { property, value })
            break
          }
        }
      }
    }
    return [...found.values()]
  }

  /** Is `words` a property a scan found on us, or on a type we're built on?  See `propertiesAhead`. */
  knowsPropertyAhead(words: string): boolean {
    const key = snakeCase(words)
    return this.chain().some((type) => {
      P.ScopeList.outline?.lookedUp(type, `${AHEAD}${key}`)
      return type.propertiesAhead?.includes(key)
    })
  }

  /**
   * For a caller reading our `propertiesAhead` itself, by the words it was said with:
   * note each name ahead those words start with, in the outline of the file parsing (`P.Outline`).
   * - e.g. `short name changes` notes `short`, `short_name` and `short_name_changes`.
   */
  notePropertiesAheadSaid(said: string): void {
    const { outline } = P.ScopeList
    if (!outline) return
    const words = said.split(" ").filter(Boolean)
    for (let count = 1; count <= words.length; count++) {
      outline.lookedUp(this, `${AHEAD}${snakeCase(words.slice(0, count).join(" "))}`)
    }
  }

  /** Do we have a property called `words`, inherited or declared further down?  NOT a method. */
  hasProperty(words: string): boolean {
    return this.getMember(words) instanceof P.ScopeVariable || this.knowsPropertyAhead(words)
  }

  /** Is `name` a slot of ours, or of a type we're built on?  See `slots`. */
  hasSlot(name: string): boolean {
    return this.chain().some((type) => type.slots?.includes(name))
  }

  /** The name slot `name` compiles by, e.g. `front` for a two sided view's `frente` -- itself if no type says.  See `slotOutputs`. */
  slotOutput(name: string): string {
    return this.chain().find((type) => type.slotOutputs?.[name])?.slotOutputs?.[name] ?? name
  }

  /**
   * Type `name` in `scope.types`, or a new STUB for it if there isn't one yet.
   * - Lets a property or method be declared on a type before the type's own `is a` line,
   *   e.g. a forward reference, or a type defined later in the same file.
   * - `declaredBy` (the mentioning match) is a stub's `declaredBy`, until `claim()` upgrades it.
   */
  static getOrStub(scope: P.Scope, name: string, declaredBy: P.Match): TypeScope {
    return scope.types?.get(name) ?? scope.types!.add({ name, stub: true, declaredBy })[0]!
  }

  /**
   * `declaredBy` really declares us, with `superType`:  we were stubbed by an earlier mention (see `getOrStub()`),
   * or left by an earlier parse of the same statement (see `sameStatement()`).
   * - Clears `stub`, takes `declaredBy`, `superType`, its short name (`aka`), its `gender` and -- for a list type --
   *   `itemType`.
   *   Journaled, so incremental parsing can take that back.
   * - Changes THIS object, NOT `types.replace()`:  matches parsed so far point at it (`data.scopeType`),
   *   and it may already hold property `classVariables`.
   * - `superType` MUST be right:  a project's declarations read it -- see `SP.SpellDeclarations`.
   */
  claim(declaredBy: P.Match, superType?: string, { itemType, valueKind, aka, gender }: ClaimListOptions = {}): void {
    P.ParseJournal.assign(declaredBy.scope.parser?.journal, this as TypeScope, {
      stub: false,
      declaredBy,
      superType: superType && P.classCase(superType),
      itemType,
      valueKind,
      aka: aka && P.classCase(aka),
      gender
    })
    // now IT declares us -- see `ScopeList.noteDeclared()`
    P.ScopeList.noteDeclared(this)
  }

  /**
   * Record property `name` as one of our instance `variables`, declared by `declaredBy`.
   * - `name`:  how it compiles, e.g. `short_rank`.
   * - `asWritten`:  how it's written, if different, e.g. `short rank`.
   * - Either finds it (`getMember()`):  `variables` normalize their keys.
   * - Its `datatype`, if the statement gives one, e.g. `number`:
   *   a later `the X of Y` reads it (`getMember()`), as do editors.
   * - Compiled output still comes from each statement's own AST.
   * - `autoDeclared`:  its type never declared it, so its first `set` did -- see `P.ScopeVariable.autoDeclared`.
   * - The FIRST declaration of a name wins, as for types:  a later getter for the same property adds nothing.
   *   - But one the type wrote itself takes over a saved time:  `isSavedTime` (epic `data` T57).
   * - A getter's `datatype` comes once its body has parsed:  what it returns -- see spell's `property_value_getter`.
   */
  declareProperty(
    name: string,
    declaredBy: P.Match,
    {
      asWritten,
      datatype,
      autoDeclared,
      readAs,
      measure,
      output,
      valueOutputs,
      listedValues,
      isSavedTime
    }: DeclarePropertyOptions = {}
  ): void {
    const existing = this.variables.get(name, "LOCAL_ONLY")
    if (existing?.isSavedTime && !isSavedTime && existing.declaredBy !== declaredBy) {
      const takeOver = { declaredBy, datatype, isSavedTime: undefined }
      P.ParseJournal.assign(declaredBy.scope.parser?.journal, existing, takeOver)
    } else if (!existing) {
      // only what's there:  a declaration writes out what a record holds -- see spell's `SpellDeclarations`
      const props: P.ScopeVariableProps = { name, datatype, declaredBy }
      if (asWritten && asWritten !== name) props.asWritten = asWritten
      if (autoDeclared) props.autoDeclared = true
      if (isSavedTime) props.isSavedTime = true
      if (readAs) props.readAs = readAs
      if (measure) props.measure = measure
      if (output) props.output = output
      if (valueOutputs) props.valueOutputs = valueOutputs
      if (listedValues) props.listedValues = listedValues
      this.variables.add(props)
    }
    // an earlier parse of THIS statement left it:  it's ours again -- see `sameStatement()`
    else if (existing.declaredBy !== declaredBy && TypeScope.sameStatement(existing.declaredBy, declaredBy)) {
      P.ParseJournal.assign(declaredBy.scope.parser?.journal, existing, { declaredBy })
      P.ScopeList.noteDeclared(existing)
    }
  }

  /**
   * Add `rules` to property `name`, said by `declaredBy`:  what its value must be, beyond its type.
   * - See `P.ScopeVariable.rules` (epic `property-editor` P9).
   * - Said on a line of its own, `- its title must not be empty`,
   *   or on the property's own line, `..., which must ...`.
   * - Kept by statement:  `declaredBy` parsed again replaces what it said before.
   *   Journaled, so an incremental parse neither loses nor doubles them.
   * - Returns `false` when we have no property `name` (yet):  the caller says so.
   */
  addPropertyRules(name: string, rules: readonly PropRule[], declaredBy: P.Match): boolean {
    const variable = this.variables.get(name, "LOCAL_ONLY")
    if (!variable) return false
    const sources = [
      ...(variable.ruleSources ?? []).filter(
        (it) => it.declaredBy !== declaredBy && !TypeScope.sameStatement(it.declaredBy, declaredBy)
      ),
      { declaredBy, rules }
    ]
    const next = { ruleSources: sources, rules: sources.flatMap((it) => it.rules) }
    P.ParseJournal.assign(declaredBy.scope.parser?.journal, variable, next)
    return true
  }
  /**
   * SIDE EFFECT:  `itemType` gains the read-only member naming us, the list type it belongs to ONE of,
   * e.g. `pile` on `Card` for `a card belongs to one pile`:  the pile holding a card, or nothing.
   * - Declared by that statement (`declaredBy`, so go-to-definition lands there).
   *   An import loads it from the member's own declaration instead -- see `SP.SpellDeclarations`.
   * - Its `datatype` is us, and it's `exclusive`, so a `set` of it is refused:  moving the item to a list does it.
   * - Its name is our class's when the code runs (`runtimeName`):  that's the getter compiled spell defines.
   * - REPLACES a property of that name another statement declared, journaled,
   *   e.g. one auto-declared by `set the pile of the card to ...`
   * - Ours from an earlier parse of the same statement:  ours again, as `declareProperty()`.
   * - `name`:  another member the statement gives, also naming one of us, e.g. `last pile`, the pile a card left
   *   (epic `language` P56):  read-only too.
   */
  declareOwnerMember(itemType: TypeScope, declaredBy: P.Match, name = this.ownerMemberName): void {
    const lastOwner = name !== this.ownerMemberName || undefined
    const existing = itemType.variables.get(name, "LOCAL_ONLY")
    if (existing && existing.declaredBy === declaredBy) return
    if (existing?.exclusive && TypeScope.sameStatement(existing.declaredBy, declaredBy)) {
      P.ParseJournal.assign(declaredBy.scope.parser?.journal, existing, { declaredBy })
      P.ScopeList.noteDeclared(existing)
      return
    }
    // only what's there:  a declaration writes out what a record holds
    const props: P.ScopeVariableProps = { name, datatype: this.name, exclusive: true, lastOwner, declaredBy }
    if (!existing) {
      itemType.variables.add(props)
      return
    }
    const [replaced] = itemType.variables.replace(props)
    P.ScopeList.noteDeclared(replaced)
  }

  /** The member naming us on a type that belongs to one of us, e.g. `pile` on `Card`:  `declareOwnerMember()`. */
  get ownerMemberName(): string {
    return P.instanceCase(this.runtimeName ?? this.name)
  }

  /**
   * Our member naming the ONE list of `listType`'s family holding us -- `undefined` if we belong to none of it.
   * - e.g. `pile` on `Card` for a `Column`, after `a card belongs to one pile` and `a column is a pile`.
   * - `listType` itself, or any of its super-types, may be the family:  as `declareOwnerMember()` named it.
   * - Why:  `the card is in a column` asks the card's own pile, not every column (epic `language` J148).
   */
  ownerMemberIn(listType: TypeScope): P.ScopeVariable | undefined {
    for (const family of listType.chain()) {
      const member = this.getMember(P.instanceCase(family.runtimeName ?? family.name))
      if (member instanceof P.ScopeVariable && member.exclusive && member.datatype === family.name) return member
    }
    return undefined
  }

  /**
   * Is `old` an earlier parse of the same statement as `match`:  same rule, same line of the same file?
   * - Why:  incremental parsing can REPLAY a record an old match added (e.g. an item's last good entries,
   *   `keepLastGood`), so a re-parsed statement finds "its" record already there -- declared by a match that's gone.
   *   It should take it back, as a full parse would have it declare it.
   * - Its TEXT may differ, e.g. `a card is a t` while typing `a card is a thing`:  what the line says now wins.
   * - A genuine second declaration, e.g. the same line twice, is on another line:  the first still wins.
   */
  static sameStatement(old: P.Match | undefined, match: P.Match): boolean {
    if (!old || old === match) return false
    return (
      old.rule === match.rule &&
      old.line === match.line &&
      old.getScopeOfType(P.FileScope) === match.getScopeOfType(P.FileScope)
    )
  }

  ////////////////
  // ## Members
  ////////////////

  /**
   * Us, then our super-type, and so on up -- stopping at one we've seen, in case of a cycle.
   * - Each super-type is looked up from where WE were declared, e.g. `Thing` from a project's `Card`.
   */
  chain(): TypeScope[] {
    const chain: TypeScope[] = [this]
    for (let at = this.superTypeScope(); at && !chain.includes(at); at = at.superTypeScope()) chain.push(at)
    return chain
  }

  /** Our super-type's record, looked up from where we were declared -- `undefined` if none, or unknown. */
  superTypeScope(): TypeScope | undefined {
    return this.superType ? this.parentScope?.types?.get(this.superType) : undefined
  }

  /** Are we `ancestor`, or a sub-type of it?  By record, or by name, e.g. `"thing"`. */
  isA(ancestor: TypeScope | string): boolean {
    const name = typeof ancestor === "string" ? P.classCase(ancestor) : undefined
    return this.chain().some((type) => (name ? type.name === name : type === ancestor))
  }

  /**
   * Our member `words`, or the nearest super-type's -- `undefined` if none says.
   * - A property (`ScopeVariable`) or a method (`ScopeMethod`).
   * - A property first, then a method, at each step.
   * - `LOCAL_ONLY` at each step:  a type's lists fall back to its parent SCOPE's, not its super-type's.
   */
  getMember(words: string): P.ScopeVariable | P.ScopeMethod | undefined {
    for (const type of this.chain()) {
      const member = type.variables.get(words, "LOCAL_ONLY") ?? type.methods.get(words, "LOCAL_ONLY")
      if (member) return member
    }
    return undefined
  }

  /**
   * Our class variable `words`, or the nearest super-type's -- `undefined` if none declares it.
   * - e.g. `Suits` for a joker's `suits`, when `Joker` is a `Card`
   * - `LOCAL_ONLY` at each step, as for `getMember()`.
   */
  getClassVariable(words: string): P.ScopeVariable | undefined {
    for (const type of this.chain()) {
      const found = type.classVariables.get(words, "LOCAL_ONLY")
      if (found) return found
    }
    return undefined
  }

  /**
   * Syntactic sugar for the type name.
   * - e.g. if type name is `Card`, `instanceName` would be `card`.
   */
  get instanceName() {
    return P.instanceCase(this.name)
  }

  /** Named `ScopeVariable`s static to this class, keyed by (snake_case-normalized) name; `kind` set to `"static"`. */
  /*@memoize*/
  get classVariables() {
    return this.derived(
      "classVariables",
      () =>
        new P.ScopeList({
          target: this,
          keyProp: "name",
          normalizeKey: snakeCase,
          transformer(item) {
            if (!(item instanceof P.ScopeVariable)) item = new P.ScopeVariable(item)
            item.scope = this.target
            item.kind = "static"
            return item
          }
        })
    )
  }

  /** `ScopeMethod`s static to this class, keyed by (snake_case-normalized) name; `kind` set to `"static"`. */
  /*@memoize*/
  get classMethods(): P.ScopeList<P.ScopeMethod, P.ScopeMethod | P.ScopeMethodProps> {
    return this.derived(
      "classMethods",
      () =>
        new P.ScopeList({
          target: this,
          keyProp: "name",
          normalizeKey: snakeCase,
          transformer(item) {
            if (!(item instanceof P.ScopeMethod)) item = new P.ScopeMethod(item)
            item.scope = this.target
            item.kind = "static"
            return item
          }
        })
    )
  }
}

/** What else `TypeScope.claim()` takes:  for a list type, a value kind, a short name, a gender -- each optional. */
export type ClaimListOptions = {
  /** See `TypeScope.aka`. */
  aka?: string
  /** See `TypeScope.gender`. */
  gender?: string
  /** What it holds, e.g. `Card`. */
  itemType?: P.Datatype
  /** Its values, if it's a value kind. */
  valueKind?: ValueKind
}

/** A value kind's values, and where its list is kept -- see `TypeScope.valueKind`. */
export type ValueKind = {
  /** Its values, spell's, e.g. `["clubs", "diamonds"]` or `[2, 3]`. */
  values: Array<string | number>
  /** Type whose class variable holds the list, e.g. `Deck`. */
  listOn: string
  /** That class variable, e.g. `Suits`. */
  listName: string
  /**
   * The property whose own list of values it is, e.g. `suit` for `card suit`, from a card's
   * `its "suit" is one of clubs, ...` (epic `spanish` P22) -- `undefined` for `"suits" as one of ...` (`value_kind`).
   * - Such a kind has no class of its own:  nothing compiles for it, and a project neither exports it
   *   nor writes it in its declarations.  An importer makes it again from the property's.
   * - A type declared with the same name takes its place:  see spell's `TypeDeclaration.declareType()`.
   */
  property?: string
}

/**
 * One unit of a dimension -- see `TypeScope.units`:
 * its id, the words it's written as, and how it converts to the dimension's base unit.
 * - `base = value * factor + offset`:  the core's `DimensionUnit`, the same shape.
 */
export type DimensionUnit = {
  /** its id, compiled code's:  `centimeter` */
  id: string
  /** its name, then each `aka`:  `["centimeter", "cm"]` */
  names: string[]
  /** base units in one of it */
  factor: number
  /** base units added after the factor, e.g. for a fahrenheit */
  offset?: number
}

/** What a number measures, and in which unit:  `{ dimension: "Length", unit: "centimeter" }` -- see `P.ScopeVariable.measure`. */
export type Measure = {
  /** the dimension's type name, `Length` */
  dimension: string
  /** the unit's id, `centimeter` */
  unit: string
}

/** What `TypeScope.declareProperty()` takes besides a name -- each optional. */
export type DeclarePropertyOptions = {
  /** Its words as written, e.g. `short rank` -- see `P.ScopeVariable.asWritten`. */
  asWritten?: string
  /** A saved type's `created` or `modified` -- see `P.ScopeVariable.isSavedTime`. */
  isSavedTime?: boolean
  /** What it holds, e.g. `number`. */
  datatype?: P.Datatype
  /** Declared by its first `set` -- see `P.ScopeVariable.autoDeclared`. */
  autoDeclared?: boolean
  /** How a read compiles, e.g. `Suit.color({it})` for a value kind's property -- see `P.ScopeVariable.readAs`. */
  readAs?: string
  /** What it measures, e.g. a length in cm -- see `P.ScopeVariable.measure`. */
  measure?: Measure
  /** What it compiles to, when that isn't its name -- see `P.ScopeVariable.output`. */
  output?: string
  /** What each of its values compiles to, when that isn't itself -- see `P.ScopeVariable.valueOutputs`. */
  valueOutputs?: Record<string, string>
  /** The words its value can be -- see `P.ScopeVariable.listedValues`. */
  listedValues?: ReadonlyArray<string | number>
}

/** Constructor props for `TypeScope`. */
export type TypeScopeProps = {
  /** Name of the type, which should be singular.  Will be normalized to PascalCase. */
  name: string
  /** Name of superclass, which should be singular.  Will be normalized to PascalCase. */
  superType?: string
  /** See `TypeScope.aka`. */
  aka?: string
  /** See `TypeScope.gender`. */
  gender?: string
  /** If true, the type was created as a stub. */
  stub?: boolean
  /** See `TypeScope.alonePage`. */
  alonePage?: string
  /** See `TypeScope.lang`. */
  lang?: string
  /** See `TypeScope.valueKind`. */
  valueKind?: ValueKind
  /** See `TypeScope.itemType`. */
  itemType?: P.Datatype
  /** See `TypeScope.runtimeName`. */
  runtimeName?: string
  /** See `TypeScope.declaredBy`. */
  declaredBy?: P.Match
  /** See `TypeScope.declaredAt`. */
  declaredAt?: P.DeclaredAt
}

/** What an outline notes `knowsPropertyAhead()` asked of a type, before the property's key:  see `P.Outline`. */
const AHEAD = "ahead:"
