/**
 * Property types:  a schema per class, saying what each property holds.
 * - DECLARED props:  both of these land HERE, in the same runtime shape (`agents/solid/solid-2.md`).
 *   - compiled spell's `static { this.declareProp("suit", { type: "text" }) }`
 *   - a hand-written class's `@prop({ type: "text" })`
 *   - Declared types win.
 * - UNDECLARED props, e.g. a hand-written class's bare `setProp("contents", ...)`:
 *   their types are OBSERVED, per class.
 *   - WIDENED on a mismatch (`number | text`), with a dev warning:  never thrown
 *   - `nothing` never counts
 *   - an object counts by its class, compared with `instanceof`:  a `UIError` where an `Error` was is no widening
 */

import type { PropRule } from "./PropRules"

////////////////
// ## `Symbol.metadata`
////////////////

/**
 * `Symbol.metadata`, polyfilled:  `@prop` keeps its options in its class's decorator metadata.
 * - `Symbol.for()`:  esbuild's lowered decorators fall back to `Symbol.for("Symbol.metadata")` when it's missing,
 *   so the polyfill and their output agree whichever loads first.
 * - SIDE EFFECT:  defines `Symbol.metadata` where the engine has none.
 */
;(Symbol as { metadata?: symbol }).metadata ??= Symbol.for("Symbol.metadata")

/** `Symbol.metadata`, now it surely exists. */
const METADATA = (Symbol as unknown as { metadata: symbol }).metadata

////////////////
// ## Schema
////////////////

/** What says only where a prop is and what it reads:  see `Schema.located`. */
const LOCATION_KEYS = new Set(["declaredAt", "readsFrom"])

/** Key of a class's OWN schema, on the class itself -- see `schemaOf()`. */
const SCHEMA = Symbol("schema")

/**
 * One class's property types:  declared ones, plus types observed for undeclared ones.  See the header.
 * - Chained to its parent class's:  a subclass knows what its superclasses declared.
 */
export class Schema {
  /** Props this class declares itself, by name. */
  declared = new Map<string, PropInfo>()
  /** Types seen in each undeclared prop of this class:  type names, or classes for objects. */
  observed = new Map<string, Array<string | Function>>()
  /**
   * What's said only of where a prop is and what it reads, by name:  a worked-out value, usually.
   * - Beside `declared`, so nothing that lists what a class stores counts it:  it declares nothing to store.
   * - See `declareProp()`.
   */
  located = new Map<string, Pick<PropInfo, "declaredAt" | "readsFrom">>()

  /** - `parent` is the schema of the class this one's class extends, if that's an `Observable` too. */
  constructor(public parent?: Schema) {}

  /** What `name` is declared as, here or up the chain -- `undefined` if it's undeclared. */
  info(name: string): PropInfo | undefined {
    return this.declared.get(name) ?? this.parent?.info(name)
  }

  /** What's said of where `name` is and what it reads, here or up the chain:  stored or worked out. */
  locationOf(name: string): Pick<PropInfo, "declaredAt" | "readsFrom"> | undefined {
    return this.located.get(name) ?? this.declared.get(name) ?? this.parent?.locationOf(name)
  }

  /**
   * `name` was just set to `value`:  answers `name`'s declaration, if it declares a type or legal values,
   * for its class to check `value` against.
   * - Else it observes `value`'s type, widening it with a dev warning if it's new, and answers `undefined`.
   * - `nothing` (`undefined`, `null`) never counts.
   */
  observe(name: string, value: unknown, owner: string): PropInfo | undefined {
    const info = this.info(name)
    if (info && (info.type || info.oneOf)) return info
    if (value === undefined || value === null) return undefined
    let seen = this.observed.get(name)
    if (!seen) this.observed.set(name, (seen = []))
    if (seen.some((type) => (typeof type === "function" ? value instanceof type : type === spellTypeOf(value)))) {
      return undefined
    }
    const type = typeof value === "object" ? ((value as object).constructor ?? "object") : spellTypeOf(value)
    if (seen.length) warnInDev(`${owner}.${name}:  was ${typeNames(seen)}, now also ${typeName(type)}`)
    seen.push(type)
    return undefined
  }

  /** Names of the props whose value is made with the instance (`PropInfo.early`), its parents' schemas' first. */
  earlyProps(): string[] {
    const own = [...this.declared].filter(([, info]) => info.early && info.init).map(([name]) => name)
    return [...(this.parent?.earlyProps() ?? []), ...own]
  }

  /** `name`'s type as a person would say it, e.g. `text`, `number | text` -- `unknown` if never set. */
  typeOf(name: string): string {
    const declared = this.info(name)?.type
    if (declared) return declared
    const seen = this.observedOf(name)
    return seen?.length ? typeNames(seen) : "unknown"
  }

  /** Types observed for `name`, here or up the chain. */
  private observedOf(name: string): Array<string | Function> | undefined {
    return this.observed.get(name) ?? this.parent?.observedOf(name)
  }
}

/**
 * `Class`'s OWN schema, made on first use and kept on the class.
 * - Starts with what `@prop` declared on it (its decorator metadata), chained to its parent class's schema.
 * - NOTE: `Object.hasOwn()`, NOT `in`:  a subclass would otherwise share its parent's.
 */
export function schemaOf(Class: Function): Schema {
  const holder = Class as unknown as Record<symbol, Schema | undefined>
  if (Object.hasOwn(Class, SCHEMA)) return holder[SCHEMA]!
  const Parent = Object.getPrototypeOf(Class) as Function | null
  const schema = new Schema(Parent && Parent !== Function.prototype && hasSchema(Parent) ? schemaOf(Parent) : undefined)
  for (const [name, info] of decoratedProps(Class)) schema.declared.set(name, info)
  Object.defineProperty(Class, SCHEMA, { value: schema })
  return schema
}

/**
 * Declare prop `name` of `Class`:  its type, default, legal values -- see `PropInfo`.
 * - What compiled spell calls, as `static { this.declareProp(...) }` in its class, or `Card.declareProp(...)` after it.
 * - Same runtime shape as `@prop(info)`:  both end up in `schemaOf(Class)`.
 * - Saying only where it is, and what it reads (`declaredAt`, `readsFrom`):  it stores nothing, so it's noted beside
 *   what's declared (`Schema.located`), and what lists a class's fields never sees it.
 */
export function declareProp(Class: Function, name: string, info: PropInfo): void {
  if (Object.keys(info).every((key) => LOCATION_KEYS.has(key))) {
    schemaOf(Class).located.set(name, info)
    return
  }
  const { declared } = schemaOf(Class)
  // keep rules declared before it, from a line of their own:  see `declareRules()`
  const rules = declared.get(name)?.rules
  declared.set(name, rules ? { ...info, rules: [...(info.rules ?? []), ...rules] } : info)
}

/**
 * Add `rules` to prop `name` of `Class`:  what its value must be, beyond its type -- see `PropRule`.
 * - What compiled spell calls for a rule on a line of its own, after the class:
 *   `Card.declareRules("title", [{ type: "empty" }])` for `- its title must not be empty`.
 * - Call it before or after the prop's own declaration:  `declareProp()` keeps the rules either way.
 */
export function declareRules(Class: Function, name: string, rules: readonly PropRule[]): void {
  const { declared } = schemaOf(Class)
  const info = declared.get(name) ?? {}
  declared.set(name, { ...info, rules: [...(info.rules ?? []), ...rules] })
}

/**
 * Record `@prop(info)` for prop `name` in its class's decorator `metadata` -- read by `schemaOf()`.
 * - NOTE: each class gets its OWN `props` map:  `metadata` inherits from its parent class's through its prototype.
 */
export function declareInMetadata(metadata: DecoratorMetadataObject, name: string, info: PropInfo): void {
  const holder = metadata as { [PROPS]?: Map<string, PropInfo> }
  if (!Object.hasOwn(holder, PROPS)) holder[PROPS] = new Map()
  holder[PROPS]!.set(name, info)
}

/**
 * Spell's name for `value`'s type:  `number`, `text`, `choice`, `list`, `action`, a class name, or `nothing`.
 * - The runtime's names, as `core.typeOf()` gives them (`choice`, not `boolean`).
 */
export function spellTypeOf(value: unknown): string {
  if (value === null || value === undefined) return "nothing"
  switch (typeof value) {
    case "number":
      return "number"
    case "string":
      return "text"
    case "boolean":
      return "choice"
    case "function":
      return "action"
  }
  if (Array.isArray(value)) return "list"
  return (value as object).constructor?.name ?? "object"
}

/**
 * What a schema knows about a prop.
 * - Compiled spell declares `type` / `oneOf` (what its setter warns about), `init` and `itemType`;
 *   hand-written classes may use any of them through `@prop`.
 */
export type PropInfo = {
  /** Declared type, as the runtime names it, e.g. `text`, `number`, `choice`, `Card`. */
  type?: string
  /**
   * Legal values, e.g. `Card.Suits` -- or a function returning them, read when set,
   * e.g. `() => Deck.Suits` for a list on a class defined after ours.
   */
  oneOf?: readonly unknown[] | (() => readonly unknown[])
  /**
   * Its value while unset -- NOT stored, so it isn't one of `keys()`.
   * - Primitives only:  objects use `init`.
   * - None declared:  its first choice (`oneOf`), else its type's (`defaultFor()`, epic `prefs-and-undo` P7):
   *   `number` 0, `text` "", `choice` false;  a thing's type has none.
   */
  default?: unknown
  /**
   * `true`:  unset, it's nothing, not its type's default:  `its "passed" is yes, no or nothing` reads as nothing
   * until it's set, and a place's row that sends `null` or leaves it out sets nothing.
   */
  orNothing?: boolean
  /**
   * Makes its value on first read, once per instance, e.g. `() => new List()` -- stored, so it's one of `keys()`.
   * - Called with `this` ~== the instance.
   */
  init?: (this: any) => unknown
  /**
   * `true`:  `init` makes its value as the instance is made, not on first read (epic `outline-spell` P19).
   * - Compiled spell, for a starting value that's a thing:
   *   `{ init: () => new Foundation(...), early: true }`, so a solitaire's piles exist as soon as it does.
   * - See `Schema.earlyProps()`.
   */
  early?: boolean
  /**
   * What a LIST prop holds, as the runtime names it:
   * a class name, e.g. `"Task"` for `a project has tasks as a new list of tasks`, or a value's type, e.g. `"text"`.
   * - Compiled spell:  `this.declareProp("tasks", { itemType: "Task", init: () => new List() })`.
   * - For the saver (epic `people-and-orgs`), which needs each item's kind:  nothing checks it yet.
   */
  itemType?: string
  /**
   * What its value must be, beyond its type -- see `PropRule`.
   * - e.g. `[{ type: "empty" }]` for `- its title must not be empty`
   * - A setter WARNS when a value breaks one (epic `property-editor` P9).
   */
  rules?: readonly PropRule[]
  /**
   * `true`:  the running app keeps its value for the next run, in the person's preferences (epic `prefs-and-undo` P8).
   * - `"tab"`:  for this browser tab only, kept across a reload, gone when the tab closes (epic `data-explorer` P4).
   * - Spell's runtime reads and saves it (`spell/parser/core/remembered`):  nothing here does.
   * - Compiled from a preference (epic `data-explorer` P4):  `its "theme" is a preference:  one of light or dark` =>
   *   `this.declareProp("theme", { oneOf: Themes, remembered: true })`;  `, for each tab` => `remembered: "tab"`.
   */
  remembered?: boolean | "tab"
  /**
   * `false`:  left out of every undo step, e.g. a selection or a hover (epic `prefs-and-undo` P6, Q10).
   * - Spell's runtime reads it (`spell/parser/core/undoing`);  nothing here does.
   * - Only `false` says anything:  every other prop is undone with the action that set it.
   */
  undoable?: boolean
  /**
   * `false`:  no place holds it, so none is asked for it, e.g. a view's `thumbnail`, a file of its project.
   * - Spell's runtime reads it (`spell/parser/core/placeKinds`, `saved`);  nothing here does.
   * - Only on Spell's own classes:  a type that declares a field of that name has its own, which places do hold.
   */
  inPlaces?: boolean
  /**
   * The line that declares it, for the editor's side bar (`Places.originOf()`), on a saved property or a worked-out value that reads a place.
   * - The compiler writes it (epic `data` P12):  one small value per such property, in every build (J3).
   * - A worked-out getter may declare only this and `readsFrom`, and still counts as worked out.
   */
  declaredAt?: PropDeclaredAt
  /**
   * The places a worked-out value reads, as the compiler found them (epic `data` P12):
   * what one run can't say, a branch not taken, a list with nothing in it, a read through a memo.
   */
  readsFrom?: readonly string[]
  /**
   * What the place it's kept in calls it, when that isn't its words:  `avg_ht` for `its "average height" is a number, stored as "avg_ht"`.
   * - Left out:  the place's field is found by its words, `average_height` or `averageHeight` (`spell/places/FieldNames`).
   */
  storedAs?: string
  /**
   * The words its place writes for no value, a number's:  `["unknown"]` for `its "height" is a number or "unknown"`.
   * - Read as nothing, quietly;  saving nothing writes the first back (`spell/parser/core/saving`).
   */
  nothingAs?: readonly string[]
  /** It may hold the address of a thing of its `type` until something follows it:  `spell/parser/core`'s `core.linked()`. */
  link?: boolean
  /**
   * A link that holds nothing itself:  the property holding the id it's loaded by, `"jobId"` for
   * `its "job" is a job, loaded by job id` (epic `data-explorer` P7).  `core.linked()` follows that id;
   * a table's column of it shows the id (`nameTableColumns()`), so drawing one asks for nothing.
   */
  loadedBy?: string
  /**
   * Called when it's read and unset, with what it's read from:  a place's read may have left it out (`spell/parser/core/saved`).
   * - Only on that path:  a set value's read costs nothing.
   */
  whenUnset?: (target: object) => void
}

/**
 * Where a property is declared:  a file, and where its statement starts and ends in it.
 * - The same shape as the parser's `P.DeclaredAt`, which an editor already goes to.
 *   The command line's `CLI.DeclaredAt` (`uri`, `line`) is what it prints, worked out from this one.
 */
export type PropDeclaredAt = {
  /** Full path of its file, e.g. `@spell/examples/Solitaire/Card.spell`. */
  path: string
  /** Character offset in that file where its declaring statement starts. */
  start: number
  /** Character offset where that statement ends. */
  end: number
}

////////////////
// ## Helpers
////////////////

/** Key of `@prop`'s declarations in a class's decorator metadata. */
const PROPS = Symbol("props")

/** Does `Class` (or a superclass) have a schema to chain to:  is it below `Observable`?  Marked by `Observable`. */
function hasSchema(Class: Function): boolean {
  return (Class as { [HAS_SCHEMA]?: boolean })[HAS_SCHEMA] === true
}

/**
 * Marks a class whose instances keep a schema -- `Observable` sets it, statically, so every subclass inherits it.
 * - Exported for `Observable` only.
 */
export const HAS_SCHEMA = Symbol("hasSchema")

/** What `@prop` declared on `Class` ITSELF -- not inherited from its parent's metadata. */
function decoratedProps(Class: Function): Map<string, PropInfo> {
  const metadata = (Class as unknown as Record<symbol, Record<symbol, unknown> | undefined>)[METADATA]
  if (!metadata || !Object.hasOwn(metadata, PROPS)) return new Map()
  const Parent = Object.getPrototypeOf(Class) as Record<symbol, unknown> | null
  // a class without decorators of its own sees its parent's metadata as a static:  not its own
  if (Parent && Parent[METADATA] === metadata) return new Map()
  return metadata[PROPS] as Map<string, PropInfo>
}

/** `seen` as a person would say it, e.g. `number | text`. */
function typeNames(seen: Array<string | Function>): string {
  return seen.map(typeName).join(" | ")
}

/** A type name, or a class's name. */
function typeName(type: string | Function): string {
  return typeof type === "function" ? type.name || "object" : type
}

/**
 * `console.warn()`, in development only.
 * - NEVER `process.env.NODE_ENV`:  `vite.config.ts` replaces `process.env` with `{}` in the browser.
 */
function warnInDev(message: string): void {
  if (import.meta.env?.PROD) return
  console.warn(`spell property type widened:  ${message}`)
}
