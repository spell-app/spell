import { P } from "spell/parser/parser"
// Import directly to avoid circular import
import { Writer } from "./Writer"
import {
  alike,
  eventKey,
  isCoreCall,
  isLoopCall,
  isKnownType,
  kindFromDatatype,
  kindOfType,
  newListItemName,
  PLAIN_KINDS,
  readsMember,
  textValue,
  unwrapped
} from "./jsShapes"
import { WriterProject, forEachNode, typeCaseOf, type ProgramPlace } from "./WriterProject"
import { DebugSteps } from "./DebugSteps"
import { type Naming, type NameKind } from "./Naming"

/**
 * The events a thing hears from its page, by name, and what each adds to what every event shares:
 * `parser/README-spell.md`'s table, "Every event a thing hears".
 * - Their names are the same in every language.
 */
const BUILT_IN_EVENTS: Record<string, Record<string, string>> = {
  click: {},
  "double-click": {},
  "right-click": {},
  "long-press": {},
  "center-click": {},
  "mouse-down": {},
  "mouse-up": {},
  "mouse-enter": {},
  "mouse-leave": {},
  "mouse-still-down": {},
  "key-down": { key: "text" },
  drag: {},
  "drag-cancelled": {}
}

/** The browser's own types an event's type mustn't hide:  a reader would take `DragEvent` for the browser's. */
const BROWSER_EVENT_TYPES = new Set(
  "Animation Clipboard Composition Custom Drag Error Focus Input Keyboard Message Mouse Pointer Progress Storage Submit Toggle Touch Transition UI Wheel"
    .split(" ")
    .map((word) => `${word}Event`)
)

/**
 * The core's helpers that always give text, `""` for nothing:  its text-case helpers (`as upper case`,
 * `as lower case`, `as title case`) and its cuts (`before "@"`, `after the last "/"`).
 */
const TEXT_CASES = new Set(["upperCase", "lowerCase", "titleCase", "textBefore", "textAfter"])

/** Built-in classes whose sub-classes nobody replaces, so a project's are never made by name:  see `makesByName()`. */
const NEVER_REPLACED = ["App", "Place"]

/****************
 * ### `ProgramWriter`
 * What every writer of a PROGRAM shares, whatever language it writes (epic `python-target` P4):
 * what it knows of the project, and so what each value is.
 * - `P.JSWriter` (and `TSWriter` on it) and `spell/parser/py`'s `PY.PyBaseWriter` (and `PY.PyWriter` on it) extend it.
 *   It writes no code itself.
 * - What the whole project says, before writing any of it:  `forProject()`, a `WriterProject`.
 * - What a value is, as far as writing it goes:  `kindOf()` -- text, a number, a choice, a list, a class.
 * - What may be nothing:  `mayBeNothing()`, from what each new variable is set to (`locals`).
 * - Where the project's lists start counting, `listsStartAt`:  each position written as an index -- see `index()`.
 * - How it writes spell's names:  `naming`, set by each language's writer.
 ****************/
export abstract class ProgramWriter extends Writer {
  /** What we know of the project we're writing -- see `WriterProject`. */
  readonly project: WriterProject

  /** What the project reads from what it saves in places:  none, with nothing saved -- see `P.ReadGathering`. */
  reads: P.ReadGathering | undefined

  /**
   * How we write each kind of name, e.g. a type in PascalCase.
   * - Each language's writer sets its own -- see `Naming`.
   */
  abstract naming: Naming

  /**
   * Between each source file's code, when a project's files are written as one module, e.g. `\n// -----------\n`.
   * - A comment line in the language written:  readers find each file's part of the module by it.
   */
  abstract readonly fileSeparator: string

  /**
   * The lines a module starts with:  what it imports, by module, in order.
   * - e.g. `import { core, Thing } from "@spell/core"`
   * - spell's runtime first, then other projects
   * - Ends with a blank line, ready for the code.
   */
  abstract importsHeader(imports: P.ModuleImport[]): string

  /** `node`, a value, written with no parentheses around it -- each language's own, e.g. `JSWriter.bare()`. */
  abstract bare(node: P.ASTExpression): string

  /**
   * A project part that comes as code, not a tree, in our language,
   * e.g. a `.css` file's `core.installStyles(...)`.
   * - As it is by default:  javascript's.  Python writes its own -- see `PyWriter`'s.
   */
  codePart(code: string): string {
    return code
  }

  /**
   * Where the project's lists start counting, 1 or 0 (`project.json`'s `"listsStartAt"`) -- see `forProject()`.
   * - The code counts from 0 either way:  spell's positions are written as indexes -- see `index()`.
   */
  listsStartAt: 0 | 1 = 1

  /** The project's own types another project may extend:  see `P.WriterOptions.extendable`, `makesByName()`. */
  extendable: string[] | true | undefined

  /** Where a debugging build's lines stop:  none in any other build -- see `P.WriterOptions.debugging`. */
  debugSteps: DebugSteps | undefined

  /** Who the code is for:  the editor (the default), or a built site, which leaves out the editor's text -- see `P.WriterOptions.compiledFor`. */
  compiledFor: P.CompiledFor = "editor"

  /** Is it a built site's code, with no editor text (`compiledFor`)? */
  get isBuilt(): boolean {
    return this.compiledFor === "built"
  }

  /**
   * The language of the project's code files we call, `call native copyText`:
   * `js` for javascript and TypeScript (`clipboard.ts`), `py` for Python (`clipboard.py`) -- see `P.ASTNativeCall`.
   */
  readonly nativeLanguage: P.NativeLanguage = "js"

  /**
   * Is a new `typeName` made by name, as the running program's class (`core.classToMake()`), not as ours?
   * - Only one of our own classes, which the project lets others extend (`extendable`).
   * - Never its app or a place, with no list naming them:  nobody replaces those.
   */
  protected makesByName(typeName: string): boolean {
    const { extendable, project } = this
    if (!extendable || !project.members.has(typeName)) return false
    if (extendable === true) return !NEVER_REPLACED.some((base) => project.isSubclassOf(typeName, base))
    return extendable.includes(typeName)
  }

  /** The class we're writing, e.g. `Tableau`:  what `this` is -- see `kindOf()`. */
  protected currentClass: string | undefined

  /** What the program gives each member, worked out once, by `<Class>.<member>` -- see `givenKind()`. */
  protected givenKinds = new Map<string, string | undefined>()
  /** The members `givenKind()` is working out, by `<Class>.<member>`:  one asked for again can't be told. */
  protected workingOut = new Set<string>()

  constructor(project = new WriterProject()) {
    super()
    this.project = project
  }

  /**
   * A writer of our class for the project whose files' statements are `files`, parsed in `scope`:
   * see `WriterProject`.
   */
  forProject(files: P.ASTNode[][], scope?: P.Scope, options?: P.WriterOptions): this {
    const Class = this.constructor as new (project: WriterProject) => this
    const writer = new Class(WriterProject.of(files, scope))
    // our language's names, as set on us
    writer.naming = this.naming
    writer.listsStartAt = options?.listsStartAt ?? 1
    writer.extendable = options?.extendable
    writer.compiledFor = options?.compiledFor ?? "editor"
    writer.project.findWaiting(files, scope, {
      canWait: (name, isGetter) => writer.canWait(name, isGetter),
      coreCallWaits: (call) => writer.coreCallWaits(call),
      readsThroughSolid: writer.readsThroughSolid,
      nativeLanguage: writer.nativeLanguage,
      actionsWait: !!options?.debugging
    })
    // a debugging build's:  where its lines stop, once what waits is known
    if (options?.debugging) writer.debugSteps = new DebugSteps(files, options.debugging)
    writer.reads = P.ReadGathering.of(files, writer.project, { scope })
    for (const note of [...(writer.reads?.notes ?? []), ...writer.project.notes]) options?.noteForAuthor?.(note)
    return writer
  }

  /**
   * Does a value that waits draw on Solid, so "not yet" passes through a plain getter over it?
   * - Else, as in Python and a library, a getter over it waits too:  see `P.WriterProject.findWaiting()`.
   */
  protected readsThroughSolid = false

  /** May a function of `name` wait?  Any can, as in Python;  see `JSWriter`'s. */
  protected canWait(_name: string | undefined, _isGetter: boolean): boolean {
    return true
  }

  /** Does `call`, of `core`, wait?  What it always waits for;  see `JSWriter`'s, for sending. */
  protected coreCallWaits(call: P.ASTScopedMethodInvocation): boolean {
    return P.CORE_CALLS_THAT_WAIT.has(call.methodName)
  }

  /** Is `call`, of `core`, a `send` that waits?  Only if a handler of its event does (epic `language`, J4). */
  protected sendWaits(call: P.ASTScopedMethodInvocation): boolean {
    if (call.methodName !== "send") return false
    const eventName = call.args.args?.map(P.quotedText).find(Boolean)
    return !!eventName && this.project.eventWaits(eventName)
  }

  /**
   * `core.clear(value)` of what isn't a list, as setting it back to its empty value:  `square.mark = ""`.
   * - Text to `""`, a number to `0`, a yes / no to `no`, as `list_empty` compiles one it knows as it parses.
   * - Why here too:  a property declared in a LATER file is known ahead by name only, with no datatype,
   *   so `clear the mark of the square` parses as a list's clear;  the whole project knows the mark is text
   *   (epic `language` T85).
   * - `undefined` for a list, or what can't be told:  `core.clear()` empties it.
   */
  protected clearedValue(node: P.ASTScopedMethodInvocation): P.ASTAssignmentStatement | undefined {
    const [value] = node.args.args ?? []
    if (node.methodName !== "clear" || !value || !(node.thing instanceof P.ASTCoreExpression)) return undefined
    const kind = this.kindOf(value)
    const empty =
      kind === "text"
        ? new P.ASTStringLiteral(node.match, { value: "", quote: '"' })
        : kind === "number"
          ? new P.ASTNumericLiteral(node.match, 0)
          : kind === "choice"
            ? new P.ASTBooleanLiteral(node.match, false)
            : undefined
    return empty && new P.ASTAssignmentStatement(node.match, { thing: value, value: empty })
  }

  /**
   * `match`'s code (a file's, a statement's or a rule test's), written as if it were the whole project.
   * - In its scope (`forProject()`):
   *   so a getter its project declares, or imports, is read by its member name, `card.isFaceUp`.
   * - For code alone, e.g. the editor's view of one file, a hover, a rule test:
   *   a project's is written whole, by `SP.SpellProject.combineCompiled()`.
   * - A rule with no tree compiles itself.
   */
  writeMatch(match: P.Match | undefined): unknown {
    // the match's language in play:  its words go singular and plural by its rules as they're written
    const parser = match?.scope?.parser
    if (parser && P.Parser.current !== parser) return parser.inPlay(() => this.writeMatch(match))
    const ast = match?.rule.getAST ? match.AST : undefined
    if (!ast) return match?.compile()
    const statements = ast instanceof P.ASTStatementGroup ? (ast.statements ?? []) : [ast]
    return this.forProject([statements], match!.scope).write(ast)
  }

  /**
   * How we write spell's `name`, e.g. `add_card_to_pile`:
   * each writer says how it writes names (epic `output-targets`, Q51, Q56).
   * - The case for each kind of name is `naming`'s, e.g. `type` => PascalCase (epic `drawable-thing`, P11):
   *   - javascript (and TypeScript) write every member in camelCase:  `addCardToPile`, `isSetUp`
   *   - Python writes them in snake_case:  `add_card_to_pile`
   * - A member's name is a method's unless `kind` says otherwise:
   *   one rule for every member, so a read, `deck.isSetUp`, needn't know which kind it is.
   */
  nameOf(name: string, kind: NameKind | "member" = "member"): string {
    return this.naming.nameOf(name, kind === "member" ? "method" : kind)
  }

  /**
   * The spell that made `node`, as written:  `- its "friend-lists" is a list of friend-lists`.
   * - `undefined` when there's none to show (a node made by the writer).
   * - Written in a comment above a property, by every target (Owen, epic `people-and-orgs` P19).
   * - Its statement on one line.
   *   A property with its rules indented under it gets a line for each rule too, indented, as written
   *   (epic `property-editor` P9).
   * - A property that lists its values (`its "role" is one of guest, member ...`):
   *   above the list, `static Roles = [...]`, which its statement writes first.
   */
  spellOf(node: P.ASTNode): string | undefined {
    if (node instanceof P.ASTReactiveProperty && listsItsValues(node)) return undefined
    if (node instanceof P.ASTStaticDefinition && !(unwrapped(node.value) instanceof P.ASTEnumeration)) return undefined
    // a property's own line, then each line indented under it (its rules and aliases):  its body --
    // the reactive property's, or its list of values' (epic `elemental-spell` P5);  a getter's bulleted members
    // (`property_value_getter`'s `data.members`) come after its body
    const ownsBody = node instanceof P.ASTReactiveProperty || node instanceof P.ASTStaticDefinition
    const membersText = ownsBody ? (node.match?.data.members as P.Match | undefined)?.inputText : ""
    const whole = node.match?.inputText ?? ""
    const input = membersText && whole.endsWith(membersText) ? whole.slice(0, -membersText.length) : whole
    const bodyText = ownsBody ? (node.match?.data.body as P.Match | undefined)?.inputText : ""
    const first = bodyText && input.endsWith(bodyText) ? input.slice(0, -bodyText.length) : input
    const body = [bodyText, membersText].flatMap((text) => (text ? text.split(/\r?\n/) : []))
    const text = first.replace(/\s+/g, " ").trim()
    if (!text) return undefined
    // an outline line (`it` / `its` the type it's in) gets back the dash it was written with, which isn't matched
    const line = /^its?\b/.test(text) ? `- ${text}` : text
    // a comment in its body isn't one of its rules:  its first is its description (epic `language` P48)
    const rules = body.map((it) => it.replace(/\s+/g, " ").trim()).filter((it) => it && !/^(\/\/|#)/.test(it))
    return [line, ...rules.map((it) => `  ${it}`)].join("\n")
  }

  /**
   * `node` with the members the project wrote for it elsewhere -- see `WriterProject.movedMembers`.
   * - After its own members;  except a kind's FILE SETTING, `static savedInFile = true` (`a person is saved in its own
   *   file`) or `savedInline`, which goes FIRST, with its comments, wherever its sentence sits (Owen, epic
   *   `people-and-orgs` P19).
   */
  protected withProjectMembers(node: P.ASTClassDeclaration): P.ASTClassDeclaration {
    const moved = this.project.movedMembers.get(node.type.name)
    if (!moved?.length) return node
    // each moved member with the comments above it, as moving them grouped them:  blank lines between
    const groups: Array<typeof moved> = [[]]
    for (const item of moved) {
      if (item instanceof P.ASTBlankLine) groups.push([])
      else groups.at(-1)!.push(item)
    }
    const settings = groups.filter((group) => group.some(isFileSetting))
    const rest = groups.filter((group) => group.length && !group.some(isFileSetting))
    const own = node.members ?? []
    const blank = () => new P.ASTBlankLine(node.match)
    const parts = [...settings, ...(own.length ? [own] : []), ...rest]
    const members = parts.flatMap((part, index) => (index ? [blank(), ...part] : part))
    const { match, type, superType } = node
    return new P.ASTClassDeclaration(match, { type, superType, members })
  }

  /** spell's type `name`, e.g. `BankAccount`, as we write a type's name -- `naming`'s `type`;  a value type as is. */
  typeNameOf(name: string): string {
    return P.isValueType(name) ? name : this.nameOf(name, "type")
  }

  /**
   * A position said with an ordinal word, e.g. `the first card`'s `1`:  spell's number, as it is.
   * - As a position, it's written through `index()`, which makes it an index:  `0`.
   */
  ASTOrdinalLiteral(node: P.ASTOrdinalLiteral): number {
    return node.value
  }

  /** A number written in hex, e.g. `0x1F0A0`:  the same in javascript, TypeScript and Python. */
  ASTHexLiteral(node: P.ASTHexLiteral): string {
    return `0x${node.raw}`
  }

  ////////////////
  // ## Positions:  indexes in the code, from 0, whatever the project counts from (epic `python-target` P23)
  //  - Owen's Q28:  "listsStartAt is a *spell language* thing, emitted code is canonical for platform".
  //  - Counting from 1 (spell's own):  a number written out is folded as it compiles, `item 4` is `getItem(3)`;
  //    one known only when it runs goes through the core's `position()`, `getItem(position(column))`.
  //  - Counting from 0:  as it is.
  //  - A position coming out, `the position of the ace in the deck`, goes back through `spellPosition()`.
  ////////////////

  /**
   * `core`'s helpers that take positions, by the argument each is:  `index` or a range's included `end`
   * -- see `index()`, `endIndex()`.
   */
  static POSITION_ARGS: Record<string, Array<"index" | "end" | undefined>> = {
    getItemAt: [undefined, "index"],
    setItemAt: [undefined, "index"],
    removeItemAt: [undefined, "index"],
    addAtPosition: [undefined, "index"],
    rangeBetween: [undefined, "index", "end"],
    removeRangeBetween: [undefined, "index", "end"],
    rangeStartingAt: [undefined, "index"],
    // the item at a place among those a `where` says yes to:  `core.itemWhere(list, condition, 0)`
    itemWhere: [undefined, undefined, "index"],
    itemWhereInTurn: [undefined, undefined, "index"]
  }

  /** `core`'s helpers that give a position:  what they give is an index -- see `positionOut()`. */
  static POSITION_RESULTS = new Set(["positionOf"])

  /** `core`'s loops, which hand their function the position too -- see `positionedCallback()`. */
  static POSITION_LOOPS = new Set(["map", "forEach", "forEachSequential", "drawEach"])

  /** How our language says nothing, for a range with no end:  javascript's `undefined`. */
  nothing = "undefined"

  /**
   * The core's position helper `name` (`position`, `spellPosition`, `endPosition`, `withSpellPositions`)
   * as our language calls it, noting it's used:  javascript imports it by name -- see `JSWriter.coreImports`.
   */
  protected positionHelper(name: string): string {
    return this.nameOf(name, "method")
  }

  /**
   * Position `node`, spell's, as an index from 0, written:
   * - a number written out, folded:  `item 4` is `3`, `the first` is `0`, `the last` is `-1`
   * - counting from 1, one known only when it runs:  `position(column)`
   * - counting from 0:  as it is, but an ordinal word, which counts from 1 either way
   * - spell's `item 0`, counting from 1:  `position(0)`, which reads nothing
   */
  index(node: P.ASTExpression): string {
    const inner = unwrapped(node)
    if (inner instanceof P.ASTOrdinalLiteral) return String(inner.value > 0 ? inner.value - 1 : inner.value)
    if (this.listsStartAt === 0) return this.bare(node)
    if (inner instanceof P.ASTNumericLiteral && Number(inner.value) !== 0) {
      const n = Number(inner.value)
      return String(n > 0 ? n - 1 : n)
    }
    return `${this.positionHelper("position")}(${this.bare(node)})`
  }

  /** `written`, a live value's words:  a loop's, in `core.listDrawn()`, as its answer may be a `List`. */
  loopDrawn(node: P.ASTExpression, written: string): string {
    return isLoopCall(node) ? `core.listDrawn(${written})` : written
  }

  /**
   * `written`, an element's child in braces:  a list's, in `core.listShown()`, as Solid can't draw a `List`.
   * - e.g. `{its author name}` (epic `data` I57).
   * - A loop's answer is `loopDrawn()`'s.
   */
  listChildDrawn(node: P.ASTExpression, written: string): string {
    const isList = !isLoopCall(node) && P.itemTypeOf(unwrapped(node).match?.datatype)
    return isList ? `core.listShown(${written})` : written
  }

  /**
   * Is this search of text one its language's own can do:  capitals count, or there's no letter for them to matter?
   * - `text includes exactly x`, `text includes "."`:  as `text.includes(x)`, `x in text`.
   * - Any other `includes` ignores capitals, so it's `core.includes()` (epic `language`, Q12).
   */
  isExactSearch(name: string, rest: P.ASTExpression[]): boolean {
    if (rest.length !== 1) return false
    if (name === "includesExactly") return true
    const looking = textValue(rest[0]!)
    return name === "includes" && looking !== undefined && !/\p{L}/u.test(looking)
  }

  /**
   * A range's END position `node`, which spell's range includes, as the end of a `slice()`, which doesn't:
   * `items 2 to 4` ends at `4`;  `undefined` for one that runs to the end, `the last`.
   * - Known only when it runs:  `endPosition(n)` (counting from 0:  `endPosition(spellPosition(n))`).
   */
  endIndex(node: P.ASTExpression): string | undefined {
    const inner = unwrapped(node)
    const literal =
      inner instanceof P.ASTOrdinalLiteral
        ? inner.value
        : inner instanceof P.ASTNumericLiteral
          ? Number(inner.value) + (this.listsStartAt === 0 && Number(inner.value) >= 0 ? 1 : 0)
          : undefined
    if (literal !== undefined) return literal === -1 ? undefined : String(literal < -1 ? literal + 1 : literal)
    const n = this.listsStartAt === 0 ? `${this.positionHelper("spellPosition")}(${this.bare(node)})` : this.bare(node)
    return `${this.positionHelper("endPosition")}(${n})`
  }

  /** `written`, a helper's index coming out, as spell's position:  `spellPosition(...)` counting from 1. */
  positionOut(written: string): string {
    return this.listsStartAt === 0 ? written : `${this.positionHelper("spellPosition")}(${written})`
  }

  /**
   * `callback`, a loop's function, written.
   * - Counting from 1, one that takes the position too gets spell's:  `withSpellPositions((card, position) => ...)`.
   */
  positionedCallback(callback: P.ASTExpression | undefined, written: string): string {
    const method = callback && unwrapped(callback)
    const takesPosition =
      method instanceof P.ASTMethodDefinition && (method.args?.length ?? 0) >= 2 && this.takesPositionAsWritten(written)
    return takesPosition && this.listsStartAt !== 0
      ? `${this.positionHelper("withSpellPositions")}(${written})`
      : written
  }

  /** Does `written`, a loop's function as we wrote it, still take the position?  Yes, unless a language drops it. */
  protected takesPositionAsWritten(written: string): boolean {
    return true
  }

  /**
   * `core` helper `name`'s `args`, written:
   * - its positions as indexes -- see `POSITION_ARGS`
   * - a loop's function as `positionedCallback()` says
   * - a range's open end as `nothing`
   */
  positionArgs(name: string, args: P.ASTExpression[]): string[] {
    const kinds = ProgramWriter.POSITION_ARGS[name] ?? []
    const written = args.map((arg, at) => {
      if (kinds[at] === "index") return this.index(arg)
      if (kinds[at] === "end") return this.endIndex(arg) ?? this.nothing
      if (at === 1 && ProgramWriter.POSITION_LOOPS.has(name)) return this.positionedCallback(arg, this.bare(arg))
      return this.bare(arg)
    })
    // an open end, last:  left out
    while (written.length && written.at(-1) === this.nothing && kinds[written.length - 1] === "end") written.pop()
    return written
  }

  /** The index position `node` folds to, a number written out:  `undefined` for one known only when it runs. */
  literalIndex(node: P.ASTExpression | undefined): number | undefined {
    if (!node) return undefined
    const written = this.index(node)
    return /^-?\d+$/.test(written) ? Number(written) : undefined
  }

  ////////////////
  // ## What a value is
  ////////////////

  /**
   * May JSX value `value` (an attribute's `propValue`) hold an object (a thing, a list, a date)?
   * - One that can change (`ASTJSXLiveValue`):  yes, unless `kindOf()` says text, a number or yes / no (`PLAIN_KINDS`).
   *   One it can't tell counts as an object, as every live value did before (epic `solid-17`, J12 B).
   * - One that can't (a literal, an element, a function):  only when `kindOf()` names an object,
   *   e.g. `it` in a view's drawing, `<card-image card={it} />` (epic `language` I104):
   *   written as an attribute, it was `card="[object Object]"`.
   * - What `attributeName()` asks:  on a dashed tag, an object is written `prop:name`, the rest by its plain name.
   */
  mayHoldObject(value: P.ASTExpression | undefined): boolean {
    if (!value) return false
    if (!(value instanceof P.ASTJSXLiveValue)) {
      const kind = this.kindOf(value)
      return kind !== undefined && !PLAIN_KINDS.has(kind)
    }
    return !PLAIN_KINDS.has(this.kindOf(value.expression) ?? "")
  }

  /**
   * What `node` is, as far as writing it goes -- or `undefined` if the writer can't tell:
   * `"text"`, `"number"`, `"choice"`, `"array"` (JavaScript's), `"list"` (spell's `List`),
   * or a class's name, e.g. `"Pile"`.
   * - From where it came from:  a literal, `new Pile(...)`, `this` in a class, what a variable was set to,
   *   a property's declared type, a `core` helper's result -- else spell's own datatype for it.
   * - Spell's `list` datatype is left out:  it's a `List` or a plain array, and only where it came from tells.
   */
  kindOf(node: P.ASTExpression, depth = 0): string | undefined {
    if (depth > 8) return undefined
    const inner = unwrapped(node)
    if ((inner instanceof P.ASTStringLiteral && inner.quote) || inner instanceof P.ASTQuotedExpression) return "text"
    if (inner instanceof P.ASTTemplateString) return "text"
    if (inner instanceof P.ASTNumericLiteral) return "number"
    if (inner instanceof P.ASTBooleanLiteral) return "choice"
    if (
      inner instanceof P.ASTArrayLiteral ||
      inner instanceof P.ASTEnumeration ||
      inner instanceof P.ASTListExpression
    ) {
      return "array"
    }
    if (inner instanceof P.ASTSelfLiteral) return this.currentClass
    // what it waits for is what it gives
    if (inner instanceof P.ASTAwaitExpression) return this.kindOf(inner.expression, depth + 1)
    if (inner instanceof P.ASTNewInstanceExpression) return inner.type.name === "List" ? "list" : inner.type.name
    if (inner instanceof P.ASTInfixExpression) return this.infixKindOf(inner, depth)
    if (inner instanceof P.ASTNotExpression) return "choice"
    // a choice between two literals, `nothing` or a text:  that text's kind, e.g. an if-chain's `hidden` (`SpellJSX`)
    if (inner instanceof P.ASTTernaryExpression) {
      const sides = [inner.trueValue, inner.falseValue].filter(
        (side) => !(unwrapped(side) instanceof P.ASTNothingLiteral)
      )
      const literal = sides.every((side) => unwrapped(side) instanceof P.ASTLiteral)
      const kinds = new Set(sides.map((side) => this.kindOf(side, depth + 1)))
      if (literal && kinds.size === 1) return [...kinds][0]
    }
    if (inner instanceof P.ASTVariableExpression && !(inner instanceof P.ASTCoreExpression)) {
      if (inner.name === "this") return this.currentClass
      const value = this.localValue(inner.name) ?? this.project.moduleValues.get(inner.name)
      // a parameter (noted as itself):  its own datatype
      const isParameter = value instanceof P.ASTVariableExpression && value.name === inner.name
      const valueKind = value && !isParameter ? this.kindOf(value, depth + 1) : undefined
      const declared = isParameter ? value : inner
      const datatypeKind = kindFromDatatype(declared.datatype ?? declared.variable?.datatype)
      return valueKind ?? datatypeKind ?? (isParameter ? this.loopItemKind(inner.name, depth) : undefined)
    }
    if (inner instanceof P.ASTPropertyExpression) {
      if (inner.object instanceof P.ASTTypeExpression && this.isStaticList(inner)) return "array"
      const owner = this.kindOf(inner.object, depth + 1)
      const name = inner.property.value
      const property = this.project.propertyOf(owner, name)
      const kind = property
        ? this.propertyKind(property)
        : (this.undeclaredKind(owner, name) ?? this.getterKind(owner, name, depth))
      if (kind) return kind
    }
    if (inner instanceof P.ASTScopedMethodInvocation) {
      if (inner.thing instanceof P.ASTTypeExpression && inner.methodName === "ownerOf") return inner.thing.name
      if (inner.thing instanceof P.ASTCoreExpression) {
        const kind = this.coreKindOf(inner, depth)
        if (kind) return kind
      } else {
        const kind = this.methodKind(this.kindOf(inner.thing, depth + 1), inner.methodName, depth)
        if (kind) return kind
      }
    }
    return kindFromDatatype(inner.datatype ?? inner.match?.datatype)
  }

  /**
   * Is `node` a property declared as a yes or no that can be nothing, `its "passed" is yes, no or nothing`
   * (its `check` says `orNothing`)?  So `its passed is no` means no, not nothing too.
   */
  canBeNothing(node: P.ASTExpression): boolean {
    const inner = unwrapped(node)
    if (!(inner instanceof P.ASTPropertyExpression)) return false
    const property = this.project.propertyOf(this.kindOf(inner.object), inner.property.value)
    return !!property?.check?.properties?.some(
      (each) =>
        each instanceof P.ASTObjectLiteralProperty &&
        each.property.value === "orNothing" &&
        unwrapped(each.value as P.ASTExpression) instanceof P.ASTBooleanLiteral
    )
  }

  /** Is `node` one of spell's `List`s, so it has its own methods?  See `kindOf()`. */
  isList(node: P.ASTExpression): boolean {
    const kind = this.kindOf(node)
    return kind === "list" || this.project.isListClass(kind)
  }

  /**
   * Is property `node`'s starting value a THING, made with the thing that has it, not when first read?
   * - e.g. `- its clubs is a new foundation with ...` (epic `outline-spell` P19):
   *   so the solitaire's piles exist as soon as it does, and `every pile` finds them.
   * - A new list (`as a new list of tasks`) is still made when first read:  a saved thing never gets an empty one.
   * - Or said outright, `node.early`:  a page's named sound or video (epic `language` P65).
   * - Its class's schema says so:  `early: true` (`PropInfo.early`).
   */
  madeEarly(node: P.ASTReactiveProperty): boolean {
    if (node.early) return true
    const initializer = node.initializer && unwrapped(node.initializer)
    return initializer instanceof P.ASTNewInstanceExpression && initializer.type.name !== "List"
  }

  /**
   * What property `node` holds, as `kindOf()` says it -- `undefined` for a list, or what can't be told.
   * - From its `check`:
   *   - `{ type: 'text' }` => `"text"`
   *   - a list of values hoisted as a typed constant => its type, e.g. `"Rank"` (`WriterProject.lists`)
   * - Else from its initializer:  the class it makes, its datatype.
   * - Else what the program gives it (`givenKind()`).
   */
  propertyKind(node: P.ASTReactiveProperty): string | undefined {
    for (const property of node.check?.properties ?? []) {
      if (!(property instanceof P.ASTObjectLiteralProperty) || !property.value) continue
      const key = property.property.value
      if (key === "type" && property.value instanceof P.ASTStringLiteral) return kindOfType(property.value.value)
      if (key === "oneOf") return this.project.listFor(property.value)?.type
    }
    const initializer = node.initializer && unwrapped(node.initializer)
    if (initializer instanceof P.ASTNewInstanceExpression) {
      // made when first read, `as a new task-list`:  the class it makes, e.g. `TaskList`;  a new list is a list
      if (initializer.type.name !== "List") return kindOfType(initializer.type.name)
      if (newListItemName(initializer)) return undefined
    }
    const initial = node.initializer?.datatype
    if (isKnownType(initial)) return kindOfType(initial)
    // the program never says:  what it gives it (Q54)
    return kindOfType(this.givenKind(node.typeName, node.property.value, node.initializer))
  }

  /**
   * What a value class `owner` gets for TypeScript only is (`WriterProject.undeclared`),
   * e.g. `droppable`:  a choice.
   */
  private undeclaredKind(owner: string | undefined, name: string): string | undefined {
    for (let type = owner; type; type = this.project.superTypes.get(type)) {
      const found = this.project.undeclared.get(type)?.some((it) => it.name === name && it.isValue)
      if (found) return this.givenKind(type, name)
    }
    return undefined
  }

  /**
   * What event `name` holds, beyond what every event shares, by field:  each one's kind, `undefined` for one that
   * can't be told -- `undefined` if nothing says what it holds.  From, in order:
   * - the events a thing hears:  `key down` adds `key`, a click nothing
   * - what a template's declaration says:  `it sends "flipped" with a side as a direction`
   * - a property's change:  its new `value`, and what it `was`
   * - what the program sends with it, each value alike (`trigger card-click with a card`)
   * - what a handler takes from it:  `on flipped with a side`
   * - Each writer spells them its own way:  see `TSWriter.eventDeclarations()`.
   */
  eventShapeOf(name: string): Map<string, string | undefined> | undefined {
    const key = eventKey(name)
    if (this.eventShapes.has(key)) return this.eventShapes.get(key)
    const { declaredEvents, handledEvents, sentEvents } = this.project
    const builtIn = BUILT_IN_EVENTS[key]
    const declared = declaredEvents.get(key)
    const handled = handledEvents.get(key)
    const sent = sentEvents.get(key)
    const isKnown = builtIn || declared || handled?.properties.length || handled?.fields.size || sent
    const shape = isKnown ? new Map<string, string | undefined>() : undefined
    if (shape) {
      for (const [field, type] of Object.entries({ ...builtIn, ...declared })) shape.set(field, kindOfType(type))
      if (handled?.properties.length) {
        const kind = alike(new Set(handled.properties.map((it) => this.propertyKindOf(it.typeName, it.name))))
        shape.set("value", kind).set("was", kind)
      }
      for (const [field, given] of sent ?? []) {
        if (shape.has(field)) continue
        shape.set(field, alike(new Set(given.map((it) => this.inPlace(it.where, () => this.kindOf(it.value))))))
      }
      for (const [field, datatype] of handled?.fields ?? []) {
        if (!shape.get(field)) shape.set(field, kindOfType(datatype))
      }
    }
    this.eventShapes.set(key, shape)
    return shape
  }

  /** Each event worked out so far, by name:  see `eventShapeOf()`. */
  private eventShapes = new Map<string, Map<string, string | undefined> | undefined>()

  /** The kind of class `typeName`'s property `name`, in that class. */
  private propertyKindOf(typeName: string, name: string): string | undefined {
    const property = this.project.propertyOf(typeName, name)
    return property && this.inPlace({ typeName, methods: [] }, () => this.propertyKind(property))
  }

  /**
   * Can a writer name a type for `kind`, a kind `eventShapeOf()` said?
   * - Spell's own words, a class the project has, a list of values.
   * - NOT a name a template's declaration says that the project doesn't have:  it's unknown here.
   */
  isNameableKind(kind: string | undefined): kind is string {
    if (!kind) return false
    return !/^\p{Lu}/u.test(kind) || this.project.isClass(kind) || !!this.valueListOfKind(kind)
  }

  /**
   * The type name for event `name`, in every language:  `KeyDownEvent` for `key-down`.
   * - A name that's taken, by a class the program has or the browser's own (`DragEvent`):  `DragSpellEvent` here.
   */
  eventTypeName(name: string): string {
    const words = eventKey(name).replace(/[^\p{L}\p{M}\d]+/gu, "_")
    const typeName = `${typeCaseOf(words)}Event`
    const isTaken = this.project.isClass(typeName) || BROWSER_EVENT_TYPES.has(typeName)
    return isTaken ? typeName.replace(/Event$/, "SpellEvent") : typeName
  }

  /**
   * The list of values a value of `kind` comes from, e.g. `Card.Ranks`'s for `Rank` or `CardRank`:
   * a language spells a value of it its own way -- `undefined` for any other kind, or a list another project holds.
   */
  valueListOfKind(kind: string | undefined): P.TSList | undefined {
    if (!kind) return undefined
    const constant = this.project.propertyKinds.get(kind)
    if (constant) return this.project.lists.get(constant)
    return [...this.project.lists.values()].find((list) => list.type === kind)
  }

  /**
   * The property of the class we're writing that method parameter `arg` is named for:
   * e.g. `suit` in `a card "is a (suit)" for its suits`, the slot ranging over a card's suits.
   * - `undefined` if there's none.
   */
  slotProperty(arg: P.ASTVariableExpression): P.ASTReactiveProperty | undefined {
    return this.project.propertyOf(this.currentClass, arg.name)
  }

  /**
   * The list of values of the value kind we're writing, when parameter `arg` is named for it,
   * e.g. `Deck.Suits`'s for `suit` in `static color(suit)` on `Suit` -- see `WriterProject.valueKinds`.
   * - `undefined` for any other.
   */
  valueKindList(arg: P.ASTVariableExpression): P.TSList | undefined {
    const list = this.currentClass ? this.project.valueKinds.get(this.currentClass) : undefined
    return list && typeCaseOf(arg.name) === this.currentClass ? list : undefined
  }

  /**
   * What the program gives member `name` of class `typeName` (or of a class below it),
   * when every value given is alike, e.g. `"text"` for a pile's `name`, given `"stock"`, `"discards"` ... (Q54)
   * - `undefined` when they differ, when any can't be told, or when nothing is given.
   * - Given when one is made, `a new stock-pile with name = "stock"`,
   *   or set on one, `set the name of the pile to ...` -- see `WriterProject.givenValues`.
   *   Set on something the writer can't tell is one:  it doesn't count.
   * - And `initial`, a property's initial value, if it has one.
   * - A value read off the same member, `set the name of a to the name of b`, says nothing new:  it doesn't count.
   */
  givenKind(typeName: string, name: string, initial?: P.ASTExpression): string | undefined {
    const key = `${typeName}.${name}`
    if (this.givenKinds.has(key)) return this.givenKinds.get(key)
    // asked again while working it out:  a value read off it can't be told
    if (this.workingOut.has(key)) return undefined
    this.workingOut.add(key)
    const kinds = new Set<string | undefined>()
    try {
      if (initial) kinds.add(this.inPlace({ typeName, methods: [] }, () => this.kindOf(initial)))
      for (const given of this.project.givenValues.get(name) ?? []) {
        if (readsMember(given.value, name)) continue
        this.inPlace(given.where, () => {
          const owner = given.made ?? this.kindOf(given.object!)
          if (this.project.isSubclassOf(owner, typeName)) kinds.add(this.kindOf(given.value))
        })
      }
    } finally {
      this.workingOut.delete(key)
    }
    const kind = alike(kinds)
    // worked out while another was:  it may have read that one as unknown, so it's not kept
    if (!this.workingOut.size) this.givenKinds.set(key, kind)
    return kind
  }

  /**
   * What every class's definition of a method returns, when all alike,
   * e.g. `"choice"` for each pile's `can_play_$card` (Q54) -- `undefined` when they differ, or any can't be told.
   * - Spell's own datatype for a definition, if it knows it;  else what its `return`s give, `returnedKind()`.
   */
  definitionsKind(definitions: Array<{ type: string; method: P.ASTMethodDefinition }>): string | undefined {
    const kinds = definitions.map(
      ({ type, method }) =>
        kindFromDatatype(method.datatype) ??
        this.inPlace({ typeName: type, methods: [method] }, () => this.returnedKind(method))
    )
    return alike(new Set(kinds))
  }

  /**
   * What `method` returns, when every `return` in it gives a value, and all alike -- `undefined` otherwise.
   * - `return card === this.lastItem` and `return false` are choices.
   * - Not one that waits (it returns a promise),
   *   nor one that may end without a `return`:  see `returnedKinds()`.
   */
  private returnedKind(method: P.ASTMethodDefinition): string | undefined {
    const kinds = method.isAsync ? undefined : this.returnedKinds(method)
    return kinds && !kinds.has("nothing") ? alike(kinds) : undefined
  }

  /**
   * What each `return` in `method` gives, as `kindOf()` says it:  `"nothing"` for a bare `return`,
   * `undefined` for one that can't be told.
   * - `undefined` for a method that may end without a `return`:  its last statement isn't one.
   * - Its new variables are known by what they're set to;  a `return` in a function inside it isn't its own.
   */
  protected returnedKinds(method: P.ASTMethodDefinition): Set<string | undefined> | undefined {
    const statements = (method.body.statements ?? []).filter((it) => !(it instanceof P.ASTBlankLine))
    if (!(statements.at(-1) instanceof P.ASTReturnStatement)) return undefined
    const returns: P.ASTReturnStatement[] = []
    const visit = (node: unknown) => {
      if (Array.isArray(node)) return node.forEach(visit)
      if (!(node instanceof P.ASTNode) || node instanceof P.ASTMethodDefinition) return
      if (node instanceof P.ASTReturnStatement) returns.push(node)
      if (node instanceof P.ASTAssignmentStatement) this.noteLocal(node)
      for (const [key, value] of Object.entries(node)) if (key !== "match") visit(value)
    }
    return this.inBlock(() => {
      visit(method.body.statements)
      return new Set(returns.flatMap((it) => (it.value ? this.returnKindsOf(it.value) : ["nothing"])))
    })
  }

  /**
   * Does `value` call one of the program's own methods that never gives a value?
   * - `this.playFromTheStock()`, whose body has no `return` with a value, nor one of these
   * - or one the parser says gives nothing (its call's match's `datatype`, from the method's record)
   * - So a body's last line calling it (I47:  a last line is its value) is written as the call alone,
   *   and Python's hint for its method stays `-> None`, not `-> Any`.
   * - One already being worked out (it calls itself) can't be told:  `false`.
   */
  givesNothing(value: P.ASTExpression): boolean {
    const inner = unwrapped(value)
    const call = inner instanceof P.ASTAwaitExpression ? unwrapped(inner.expression) : inner
    if (!(call instanceof P.ASTScopedMethodInvocation) || call.thing instanceof P.ASTCoreExpression) return false
    // what the parser recorded for its method:  a built-in's too (a two sided view's `turn face up`)
    if (call.match?.datatype === "nothing") return true
    const owner = this.kindOf(call.thing)
    const method = this.project.methodOf(owner, call.methodName)
    if (!method || method.inline || this.nothingBeingTold.has(method)) return false
    // it says what it gives back:  an action that may `cancel` answers yes or no (epic `language` P56)
    if (method.datatype && method.datatype !== "nothing") return false
    this.nothingBeingTold.add(method)
    try {
      // its own returns:  not one in a function inside it
      const values: P.ASTExpression[] = []
      const visit = (node: unknown) => {
        if (Array.isArray(node)) return node.forEach(visit)
        if (!(node instanceof P.ASTNode) || node instanceof P.ASTMethodDefinition) return
        if (node instanceof P.ASTReturnStatement && node.value) values.push(node.value)
        for (const [key, value] of Object.entries(node)) if (key !== "match") visit(value)
      }
      visit(method.body.statements)
      return this.inPlace({ typeName: owner ?? "", methods: [method] }, () =>
        values.every((it) => this.givesNothing(it))
      )
    } finally {
      this.nothingBeingTold.delete(method)
    }
  }

  /** The methods `givesNothing()` is working out:  one that calls itself can't be told. */
  private nothingBeingTold = new Set<P.ASTMethodDefinition>()

  /**
   * What goes after the call a `return` gives, when that call gives nothing (`givesNothing()`) and so is written alone:
   * - a `return` on the next line, when the person wrote `return` and more runs after it,
   *   e.g. `return auto play` inside a loop (epic `language` I156)
   *   - `return`, never a loop's `continue`:  what the person wrote leaves the whole function
   * - else nothing:  a body's last line, or a `return` nothing runs after (`P.WriterProject.endingReturns`)
   * - Every language we write says a bare `return` the same way.
   */
  protected returnAfter(node: P.ASTReturnStatement): string {
    return node.explicit && !this.project.endingReturns.has(node) ? "\nreturn" : ""
  }

  /** What returning `value` gives, as `returnedKinds()` counts it:  `kindOf()`, one kind -- see `PyBaseWriter`. */
  protected returnKindsOf(value: P.ASTExpression): Array<string | undefined> {
    return [this.kindOf(value)]
  }

  /**
   * `work()`, as if writing what's at `where`:
   * `this` is its class, and the parameters of the methods it's inside are known.
   * Nothing else written so far is.
   */
  protected inPlace<T>(where: ProgramPlace, work: () => T): T {
    const { currentClass, locals } = this
    this.currentClass = where.typeName
    this.locals = [new Map()]
    try {
      for (const method of where.methods) {
        this.locals.push(new Map())
        this.noteParams(method)
      }
      return work()
    } finally {
      this.currentClass = currentClass
      this.locals = locals
    }
  }

  /** `write()` with `this` being class `typeName`:  for a member written outside its class. */
  protected inClass<T>(typeName: string, write: () => T): T {
    const previous = this.currentClass
    this.currentClass = typeName
    try {
      return write()
    } finally {
      this.currentClass = previous
    }
  }

  /**
   * What getter `name` of class `owner` gives, from what it returns:  the kind ALL its returns share,
   * e.g. `"text"` for a card's `color` (`"red"` or `"black"`) -- `undefined` if they differ, or any can't tell.
   */
  private getterKind(owner: string | undefined, name: string, depth: number): string | undefined {
    const getter = this.project.getterOf(owner, name)
    if (!getter || depth > 4) return undefined
    const kinds = new Set<string | undefined>()
    forEachNode(getter.body, (node) => {
      if (node instanceof P.ASTReturnStatement && node.value) kinds.add(this.kindOf(node.value, depth + 1))
    })
    return alike(kinds)
  }

  /** What a method of the project returns, when every `return` of it says the same, e.g. `list` -- see `kindOf()`. */
  private methodKind(owner: string | undefined, name: string, depth: number): string | undefined {
    const method = owner && this.project.methodOf(owner, name)
    if (!method || depth > 4) return undefined
    // its own returns:  not one in a function inside it (a `where`'s test answers yes or no)
    const kinds = new Set<string | undefined>()
    const visit = (node: unknown) => {
      if (Array.isArray(node)) return node.forEach(visit)
      if (!(node instanceof P.ASTNode) || node instanceof P.ASTMethodDefinition) return
      if (node instanceof P.ASTReturnStatement && node.value) kinds.add(this.kindOf(node.value, depth + 1))
      for (const [key, value] of Object.entries(node)) if (key !== "match") visit(value)
    }
    visit(method.body.statements)
    return alike(kinds)
  }

  /** What a `core` helper's result is, from what it's given -- see `kindOf()`. */
  private coreKindOf(node: P.ASTScopedMethodInvocation, depth: number): string | undefined {
    const [first, second] = node.args.args ?? []
    switch (node.methodName) {
      case "getRange":
        return "array"
      case "getItemAt":
      case "randomItemOf": {
        // one of a list's items:  its class's item type, e.g. a `Card` of a `Pile`
        const list = first && this.kindOf(first, depth + 1)
        return this.project.isListClass(list) ? this.project.itemTypeOf(list) : undefined
      }
      case "filter":
      case "rangeStartingAt":
      case "rangeBetween":
      case "randomItemsOf":
        return first && this.kindOf(first, depth + 1)
      case "duplicateList":
      case "mergeLists":
        if (second instanceof P.ASTTypeExpression) return second.name
        return node.methodName === "duplicateList" && first ? this.kindOf(first, depth + 1) : undefined
      case "upperCase":
      case "lowerCase":
      case "titleCase":
      case "textBefore":
      case "textAfter":
        return "text"
      case "itemCountOf":
      case "positionOf":
        return "number"
      case "isEmpty":
      case "includes":
      case "includesExactly":
      case "startsWith":
      case "startsWithExactly":
      case "endsWith":
      case "endsWithExactly":
      case "isOfType":
      case "isDefined":
        return "choice"
    }
    return undefined
  }

  /**
   * What an operator's result is:  text for `+` with text, a number for sums, a choice for the rest.
   * - `a or b` is what its two sides both are, when they agree:  `its status or "unknown"` is text.
   */
  private infixKindOf(node: P.ASTInfixExpression, depth: number): string | undefined {
    if (node.operator === "or") {
      const lhs = this.kindOf(node.lhs, depth + 1)
      return lhs !== undefined && lhs === this.kindOf(node.rhs, depth + 1) ? lhs : "choice"
    }
    if (!["plus", "minus", "times", "divided by"].includes(node.operator)) return "choice"
    const lhs = this.kindOf(node.lhs, depth + 1)
    const rhs = this.kindOf(node.rhs, depth + 1)
    if (node.operator === "plus" && (lhs === "text" || rhs === "text")) return "text"
    return lhs === "number" && rhs === "number" ? "number" : undefined
  }

  /** Is `node`, `Card.Ranks`, a class's list of values written out?  A plain array. */
  private isStaticList(node: P.ASTPropertyExpression): boolean {
    const owner = (node.object as P.ASTTypeExpression).name
    return !!this.project.listFor(node) || this.project.staticLists.has(`${owner}.${node.property.value}`)
  }

  ////////////////
  // ## What may be nothing
  ////////////////

  /**
   * What each new variable of the blocks being written is set to, by spell's name -- see `mayBeNothing()`.
   * - One map per block, innermost last.
   * - The first holds a file's own top level.
   */
  protected locals: Array<Map<string, P.ASTExpression>> = [new Map()]

  /** SIDE EFFECT:  notes `method`'s parameters as the block's own, so what they are is known -- see `kindOf()`. */
  protected noteParams(method: P.ASTMethodDefinition) {
    for (const arg of method.args ?? []) this.locals.at(-1)!.set(arg.name, arg)
    // a loop's item:  one of its list's, e.g. a `Square` of `this.board` (`noteLoopItems()`)
    const list = this.loopLists.get(method)
    const [item] = method.args ?? []
    if (list && item) this.locals.at(-1)!.set(ProgramWriter.loopItemKey(item.name), list)
  }

  /**
   * SIDE EFFECT:  notes the list a loop's function goes through, for its item's kind -- see `loopItemKind()`.
   * - `core.forEach(this.board, (square) => ...)`:  `square` is one of the board's items.
   * - Each writer calls it before it writes a `core` call.
   */
  protected noteLoopItems(node: P.ASTScopedMethodInvocation): void {
    if (!(node.thing instanceof P.ASTCoreExpression) || !ProgramWriter.ITEM_LOOPS.has(node.methodName)) return
    const [list, callback] = node.args.args ?? []
    const method = callback && unwrapped(callback)
    if (list && method instanceof P.ASTMethodDefinition) this.loopLists.set(method, list)
  }

  /**
   * The kind of a loop's item `name`, from its list's class, e.g. `Square` for a board's -- `undefined` if not a loop's.
   * - What a loop's variable is when spell couldn't tell as it parsed:
   *   a list type declared further down, `for square in its board` above `a "board" is a list of squares`
   *   (epic `language` T85).
   */
  protected loopItemKind(name: string, depth: number): string | undefined {
    const list = this.localValue(ProgramWriter.loopItemKey(name))
    const kind = list && this.kindOf(list, depth + 1)
    return this.project.isListClass(kind) ? this.project.itemTypeOf(kind) : undefined
  }

  /** The key `locals` notes a loop's list under, by its item's name -- see `noteParams()`. */
  static loopItemKey(name: string): string {
    return `\0item of:${name}`
  }

  /** The `core` helpers that call a function with each item of a list, its first parameter. */
  static ITEM_LOOPS = new Set([
    "map",
    "forEach",
    "forEachSequential",
    "filter",
    "all",
    "any",
    "removeWhere",
    "itemWhere"
  ])

  /** Each loop's function, and the list it goes through -- see `noteLoopItems()`. */
  private loopLists = new WeakMap<P.ASTMethodDefinition, P.ASTExpression>()

  /** `write()` inside a block of its own:  its new variables are forgotten when it's written. */
  protected inBlock<T>(write: () => T): T {
    this.locals.push(new Map())
    try {
      return write()
    } finally {
      this.locals.pop()
    }
  }

  /** SIDE EFFECT:  notes what `node`, a new variable, is set to -- in a block only:  a writer is shared by programs. */
  protected noteLocal(node: P.ASTAssignmentStatement) {
    if (!node.isNewVariable || !(node.thing instanceof P.ASTVariableExpression) || this.locals.length < 2) return
    this.locals.at(-1)!.set(node.thing.name, node.value)
  }

  /**
   * SIDE EFFECT:  notes that after a guard, the value it checks is THERE for the rest of the block:
   * read off it with `.`, not `?.` -- see `mayBeNothing()`.
   * - A guard:  `if (!core.isDefined(endPile)) return false`.
   */
  protected noteGuard(node: P.ASTIfStatement) {
    const condition = unwrapped(node.condition)
    const [only] = (node.statements.statements ?? []).filter((it) => !(it instanceof P.ASTBlankLine))
    if (!(only instanceof P.ASTReturnStatement)) return
    // after `if the pile is empty return 0`, the pile has items, its first and last there (epic `python-target` P25)
    if (isCoreCall(condition) && (condition as P.ASTScopedMethodInvocation).methodName === "isEmpty") {
      const [list] = (condition as P.ASTScopedMethodInvocation).args.args ?? []
      if (list) this.locals.at(-1)!.set(ProgramWriter.nonEmptyKey(this.bare(list)), ProgramWriter.FOUND)
      return
    }
    if (!(condition instanceof P.ASTNotExpression)) return
    const checked = unwrapped(condition.expression)
    const isDefined =
      checked instanceof P.ASTScopedMethodInvocation &&
      checked.thing instanceof P.ASTCoreExpression &&
      checked.methodName === "isDefined"
    const [value] = isDefined ? ((checked as P.ASTScopedMethodInvocation).args.args ?? []) : []
    const variable = value && unwrapped(value)
    if (variable instanceof P.ASTVariableExpression) this.locals.at(-1)!.set(variable.name, ProgramWriter.FOUND)
  }

  /** The key `locals` notes a list a guard found has items under:  by how we write it, `self` -- see `noteGuard()`. */
  static nonEmptyKey(written: string): string {
    return `\0has items:${written}`
  }

  /** Has a guard found that `list` has items, in the blocks being written?  See `noteGuard()`. */
  hasItems(list: P.ASTExpression): boolean {
    return this.localValue(ProgramWriter.nonEmptyKey(this.bare(list))) === ProgramWriter.FOUND
  }

  /** What a variable a guard checked is noted as:  there -- see `noteGuard()`. */
  static FOUND: P.ASTExpression = Object.freeze({}) as P.ASTExpression

  /** What new variable `name` was set to, in the blocks being written -- `undefined` if it wasn't. */
  localValue(name: string): P.ASTExpression | undefined {
    for (let index = this.locals.length - 1; index >= 0; index--) {
      const value = this.locals[index]!.get(name)
      if (value) return value
    }
    return undefined
  }

  ////////////////
  // ## Reads a check already made
  ////////////////

  /**
   * The reads a check just before them already found there, read off with `.`, not `?.` (epic `data`, T121, J182):
   * - `this.page && this.page.fits`, `if (this.person) return this.person.drawCard()`
   * - Python:  `self.person.draw_card()`, not `getattr(...)`
   * - TypeScript:  no `!` -- it narrows the same reads
   * - Noted as each check is written -- see `noteChecked()`.
   */
  private checkedReads = new WeakSet<P.ASTNode>()

  /** Did a check just before `node` find it there?  See `noteChecked()`. */
  isCheckedRead(node: P.ASTExpression): boolean {
    return this.checkedReads.has(node) || this.checkedReads.has(unwrapped(node))
  }

  /**
   * SIDE EFFECT:  notes the reads in `region` that `condition`, true, already found there -- see `checkedReads`.
   * - `condition`:  a read (`its page`), `X is something`, or several joined with `and`.
   * - `region`:  what runs only when it's true, right after it:
   *   an `and`'s right side, an `if`'s statements, a `?`'s yes.
   * - `runs: "when false"`:  `region` runs only when it's FALSE (an `otherwise`, a `?`'s no):
   *   then only `not X` / `X is nothing` counts.
   * - Kept simple, so it's safe:  the same path of names, read right away --
   *   never inside a function the program writes (a drawing's `() => this.page?.summary` runs later),
   *   nor after a statement that calls anything or waits, nor where `region` sets the path.
   */
  noteChecked(
    condition: P.ASTExpression,
    region: P.ASTNode | undefined,
    runs: "when true" | "when false" = "when true"
  ) {
    if (!region) return
    const checked = runs === "when false" ? this.uncheckedPaths(condition) : this.checkedPaths(condition)
    if (!checked.length) return
    // the paths `region` sets anywhere aren't found there any more
    forEachNode(region, (node) => {
      if (!(node instanceof P.ASTAssignmentStatement)) return
      const set = this.pathKey(node.thing)
      if (set === undefined) return
      for (let index = checked.length - 1; index >= 0; index--) {
        const path = checked[index]!
        if (path === set || path.startsWith(`${set}.`)) checked.splice(index, 1)
      }
    })
    if (checked.length) this.markChecked(region, new Set(checked))
  }

  /** SIDE EFFECT:  `noteChecked()` for an `otherwise` right after an `if not X`, in `statements`. */
  noteCheckedElses(statements: readonly P.ASTNode[]) {
    for (let index = 0; index < statements.length - 1; index++) {
      const [check, otherwise] = [statements[index], statements[index + 1]]
      if (check instanceof P.ASTIfStatement && otherwise instanceof P.ASTElseStatement) {
        this.noteChecked(check.condition, otherwise.statements, "when false")
      }
    }
  }

  /** The paths of names `condition`, true, finds there:  `its page`, `X is something`, each side of an `and`. */
  private checkedPaths(condition: P.ASTExpression): string[] {
    const inner = unwrapped(condition)
    if (inner instanceof P.ASTInfixExpression && inner.operator === "and") {
      return [...this.checkedPaths(inner.lhs), ...this.checkedPaths(inner.rhs)]
    }
    const read = this.isDefinedRead(inner) ?? this.comparedToNothing(inner, "not equals") ?? inner
    const path = this.pathKey(read)
    return path === undefined ? [] : [path]
  }

  /** The paths of names `condition`, FALSE, finds there:  `not its page`, `X is nothing` -- one only. */
  private uncheckedPaths(condition: P.ASTExpression): string[] {
    const inner = unwrapped(condition)
    const isNothing = this.comparedToNothing(inner, "equals")
    if (isNothing) return this.checkedPaths(isNothing)
    if (!(inner instanceof P.ASTNotExpression)) return []
    const checked = unwrapped(inner.expression)
    if (checked instanceof P.ASTInfixExpression) return []
    return this.checkedPaths(checked)
  }

  /** What `X is nothing` (`operator` `equals`) or `X is not nothing` (`not equals`) compares, else `undefined`. */
  private comparedToNothing(node: P.ASTNode, operator: "equals" | "not equals"): P.ASTExpression | undefined {
    if (!(node instanceof P.ASTInfixExpression)) return undefined
    const exactly = operator === "equals" ? "exactly equals" : "not exactly equals"
    if (node.operator !== operator && node.operator !== exactly) return undefined
    if (unwrapped(node.rhs) instanceof P.ASTNothingLiteral) return node.lhs
    if (unwrapped(node.lhs) instanceof P.ASTNothingLiteral) return node.rhs
    return undefined
  }

  /** What `X is something` (`core.isDefined(X)`) checks, else `undefined`. */
  private isDefinedRead(node: P.ASTNode): P.ASTExpression | undefined {
    if (!(isCoreCall(node) && (node as P.ASTScopedMethodInvocation).methodName === "isDefined")) return undefined
    return ((node as P.ASTScopedMethodInvocation).args.args ?? [])[0]
  }

  /**
   * `node` as a path of names, `this.page`, `v:card.pile` -- `undefined` for anything else:
   * a call, a read that waits, a class's own (`Card.SUITS`).
   */
  private pathKey(node: P.ASTNode | undefined): string | undefined {
    const inner = node && unwrapped(node)
    if (inner instanceof P.ASTSelfLiteral) return "this"
    if (inner instanceof P.ASTCoreExpression) return undefined
    if (inner instanceof P.ASTVariableExpression) return `v:${inner.name}`
    if (!(inner instanceof P.ASTPropertyExpression) || this.project.awaited.has(inner)) return undefined
    const object = this.pathKey(inner.object)
    return object === undefined ? undefined : `${object}.${inner.property.value}`
  }

  /**
   * SIDE EFFECT:  marks each read in `node` of one of `paths` as checked -- only where it's read right away:
   * through `and`, `not`, `?`, a property, a call of the program's own and its arguments, a `return`, a setting.
   * - NOT into a `core` helper (it may be handed a function, `core.drawRead(() => ...)`), a function, a drawing,
   *   or a read that waits.
   * - A block:  its statements in turn, until one calls anything or waits.
   */
  private markChecked(node: P.ASTNode | undefined, paths: Set<string>) {
    if (!node) return
    if (node instanceof P.ASTStatementBlock) {
      for (const statement of node.statements ?? []) {
        this.markChecked(statement, paths)
        if (this.callsOrWaits(statement)) return
      }
      return
    }
    if (node instanceof P.ASTExpression) {
      const path = this.pathKey(node)
      if (path !== undefined && paths.has(path)) this.checkedReads.add(node)
    }
    if (node instanceof P.ASTParenthesizedExpression || node instanceof P.ASTNotExpression) {
      this.markChecked(node.expression, paths)
    } else if (node instanceof P.ASTInfixExpression) {
      this.markChecked(node.lhs, paths)
      this.markChecked(node.rhs, paths)
    } else if (node instanceof P.ASTTernaryExpression) {
      this.markChecked(node.condition, paths)
      this.markChecked(node.trueValue, paths)
      this.markChecked(node.falseValue, paths)
    } else if (node instanceof P.ASTPropertyExpression) {
      if (!this.project.awaited.has(node)) this.markChecked(node.object, paths)
    } else if (node instanceof P.ASTMethodInvocation) {
      if (isCoreCall(node) || this.project.awaited.has(node)) return
      if (node instanceof P.ASTScopedMethodInvocation) this.markChecked(node.thing, paths)
      for (const arg of node.args.args ?? []) this.markChecked(arg, paths)
    } else if (node instanceof P.ASTReturnStatement) {
      this.markChecked(node.value, paths)
    } else if (node instanceof P.ASTAssignmentStatement) {
      this.markChecked(node.value, paths)
      this.markChecked(node.thing, paths)
    }
  }

  /** Does `statement` call anything, or wait?  After it, what was checked may have changed -- see `markChecked()`. */
  private callsOrWaits(statement: P.ASTNode): boolean {
    let calls = false
    forEachNode(statement, (node) => {
      if (node instanceof P.ASTMethodInvocation || node instanceof P.ASTAwaitExpression) calls = true
      else if (node instanceof P.ASTExpression && this.project.awaited.has(node)) calls = true
    })
    return calls
  }

  /**
   * May `node` be nothing?
   * - Yes for:  an item read from a list (`core.getItemAt(pile, -1)`), what's read off one,
   *   or a variable set to one.
   * - And for one of the program's things found by name or place, `core.thingNamed(Tableau, "T1")`:
   *   the program may not have made it (yet).
   * - And for a field that holds another kind of thing, `its sprites`:  nobody may have set it yet
   *   (a Pokémon from a list has only its name, until its own page is read) -- see `isThingField()`.
   *   So `the other of its sprites` is nothing then, not a throw (epic `data`, I45).
   * - And for one saved thing, by its id or its place, `the jsonplaceholder user whose id is 1`:
   *   the place may hold none -- also read through a property set to one, `the posts of its person`
   *   (see `isSavedThingRead()`;  epic `data` P30).
   * - And for the list holding a thing, `its pile` from `a card belongs to one pile`:
   *   a new card is in no pile yet, so `the top card of its pile` is nothing then, not a throw (epic `editor` I394).
   * - Reading off it is written `?.`, so spell reads off nothing as nothing and never throws
   *   (epic `output-targets`, Q38).
   * - NOT a read a check just before it found there, `this.page && this.page.fits` -- see `noteChecked()`.
   */
  mayBeNothing(node: P.ASTExpression): boolean {
    const inner = unwrapped(node)
    // a read a check just before it found there:  see `noteChecked()`
    if (this.isCheckedRead(node)) return false
    if (inner instanceof P.ASTScopedMethodInvocation && inner.thing instanceof P.ASTCoreExpression) {
      if (ProgramWriter.ITEM_READS.has(inner.methodName)) {
        // the first or last item of a list a guard found has items:  there
        const [list, position] = inner.args.args ?? []
        const index = inner.methodName === "getItemAt" && position ? this.literalIndex(position) : undefined
        return !(list && (index === 0 || index === -1) && this.hasItems(list))
      }
      // text written in another case, or cut, is text, `""` for nothing
      if (TEXT_CASES.has(inner.methodName)) return false
      // a helper given what may be nothing gives nothing back, e.g. the cards of a random pile
      const [first] = inner.args.args ?? []
      return !!first && this.mayBeNothing(first)
    }
    // read off what may be nothing:  `?.`, so it may be nothing too
    if (inner instanceof P.ASTPropertyExpression) {
      return (
        this.mayBeNothing(inner.object) ||
        this.isThingField(inner) ||
        this.isSavedThingRead(inner) ||
        this.isOwnerRead(inner)
      )
    }
    if (inner instanceof P.ASTScopedMethodInvocation) return this.mayBeNothing(inner.thing)
    if (!(inner instanceof P.ASTVariableExpression) || inner instanceof P.ASTCoreExpression) return false
    const value = this.localValue(inner.name)
    if (!value || value === ProgramWriter.FOUND || value === node) return false
    return this.mayBeNothing(value)
  }

  /**
   * Does `node` read a field that holds another kind of thing, which may not have been set yet?  See `mayBeNothing()`.
   * - Yes for `its sprites`, a Pokémon's `- its "sprites" is a sprite`:  a class the project has.
   * - NOT for a field with a starting value:  `as a new pile` is made when first read, or with the thing.
   * - NOT for a field of text, a number, yes / no, a list, or one of a list of values (`Suit`).
   */
  isThingField(node: P.ASTPropertyExpression): boolean {
    if (node.object instanceof P.ASTTypeExpression) return false
    const owner = this.kindOf(node.object)
    const property = this.project.propertyOf(owner, node.property.value)
    if (!property || property.initializer) return false
    const kind = this.propertyKindOf(property.typeName, property.property.value)
    return !!kind && this.project.isClass(kind) && !this.project.valueKinds.has(kind)
  }

  /**
   * Does `node` read a property whose value is one saved thing, which the place may not hold?  See `mayBeNothing()`.
   * - Yes for `its person`, a page's `its "person" is the jsonplaceholder user whose id is 1`:
   *   a getter that returns `core.savedThingWithId()` or `core.savedThingAt()`.
   * - Only what it returns itself, never through a variable:  the getter's variables aren't the ones being written.
   */
  isSavedThingRead(node: P.ASTPropertyExpression): boolean {
    if (node.object instanceof P.ASTTypeExpression) return false
    const getter = this.project.getterOf(this.kindOf(node.object), node.property.value)
    if (!getter) return false
    let readsOne = false
    forEachNode(getter.body, (each) => {
      if (!(each instanceof P.ASTReturnStatement) || !each.value) return
      let value = unwrapped(each.value)
      if (value instanceof P.ASTAwaitExpression) value = unwrapped(value.expression)
      if (value instanceof P.ASTCoreMethodInvocation && ProgramWriter.SAVED_ONE_READS.has(value.methodName)) {
        readsOne = true
      }
    })
    return readsOne
  }

  /**
   * Does `node` read the list of a family that holds a thing, `its pile` from `a card belongs to one pile`?
   * See `mayBeNothing()`.
   * - Nothing while it's in none of them, e.g. a card just made;  `its last pile` before its first move.
   * - An imported class's from `WriterProject.owners`;  our own, a getter that returns `Pile.ownerOf(this)`.
   */
  isOwnerRead(node: P.ASTPropertyExpression): boolean {
    if (node.object instanceof P.ASTTypeExpression) return false
    const owner = this.kindOf(node.object)
    if (this.project.owners.has(`${owner}.${node.property.value}`)) return true
    const getter = this.project.getterOf(owner, node.property.value)
    if (!getter) return false
    let readsOwner = false
    forEachNode(getter.body, (each) => {
      if (!(each instanceof P.ASTReturnStatement) || !each.value) return
      const value = unwrapped(each.value)
      if (value instanceof P.ASTScopedMethodInvocation && ProgramWriter.OWNER_READS.has(value.methodName))
        readsOwner = true
    })
    return readsOwner
  }

  /**
   * The `core` helpers that read ONE item, which may be nothing:  see `mayBeNothing()`.
   * - one item of a list:  `getItemAt()`, `randomItemOf()`
   * - one of the program's things, by its name or place:  `tableau T1`, `the first tableau` (epic `drawable-thing` P19)
   */
  static ITEM_READS = new Set(["getItemAt", "randomItemOf", "thingNamed", "thingAtPlace"])

  /**
   * The `core` helpers that read ONE saved thing, which the place may not hold:  see `isSavedThingRead()`.
   * - by its id, `the wiki page whose id is its name`;  by its place, `the first film`
   */
  static SAVED_ONE_READS = new Set(["savedThingWithId", "savedThingAt"])

  /** How a list type reads the list of its family holding a thing:  see `isOwnerRead()`. */
  static OWNER_READS = new Set(["ownerOf", "lastOwnerOf"])
}

/** A kind's file setting:  `static savedInFile = true` or `static savedInline = true` -- see `withProjectMembers()`. */
function isFileSetting(member: P.ASTNode): boolean {
  return member instanceof P.ASTStaticDefinition && (member.name === "savedInFile" || member.name === "savedInline")
}

/**
 * Whether `property`'s own statement listed its values, as a static above it:
 * `cards have a suit as one of clubs ...` writes `Card.Suits`, then `suit` as one of them.
 */
function listsItsValues(property: P.ASTReactiveProperty): boolean {
  const oneOf = property.check?.properties.find(
    (it): it is P.ASTObjectLiteralProperty => it instanceof P.ASTObjectLiteralProperty && it.property.value === "oneOf"
  )?.value
  return oneOf instanceof P.ASTPropertyExpression && oneOf.match === property.match
}
