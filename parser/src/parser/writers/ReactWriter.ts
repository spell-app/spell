import { FieldNames, nameStyleLike, type NameStyle } from "spell/places/FieldNames"
import { P } from "spell/parser/parser"

// Import directly to avoid circular import
import { TSWriter } from "./TSWriter"
import { forEachNode } from "./WriterProject"
import { isCoreCall, kindFromDatatype, objectText, unwrapped } from "./jsShapes"
import type { ReactProfile } from "./ReactProfile"
import { HELPER_FUNCTIONS, HELPER_WORDS, VALUE_HELPERS, tight } from "./ReactValues"

/** `core`'s helpers the writer writes itself, from the tree, besides the value helpers (`VALUE_HELPERS`). */
export const WRITTEN_BY_THE_WRITER = [
  // `x is defined`:  `x !== undefined`
  "isDefined",
  // `now`:  `new Date()`
  "now",
  // a Spell test:  Vitest's `test()` and `expect()`
  "test",
  "expect",
  // a list a page holds, changed:  its setter, handed a new array
  "append",
  "prepend",
  "remove",
  "clear"
] as const

/** `core`'s calls that read or write a place:  the drawing and data phase's (`ReactWriter.dataCall()`). */
const DATA_CALLS = new Set(
  (
    "savedThings savedThingsSortedBy savedThingsMatching savedCount placeTotalOf savedThingAt savedThingWithId " +
    "savedThingsWithIds linked saveThing removeSaved draftOf saveDraft discardDraft reloadSaved callPlace " +
    "savedThingOrMissing drawRead"
  ).split(" ")
)

/** A list a page holds, changed in place by `core`:  written as its setter, handed a new array. */
const LIST_CHANGES = new Set(["append", "prepend", "remove", "clear"])

/** Spell's rounding, as `Math`'s. */
const ROUNDING: Record<string, string> = { round: "round", roundUp: "ceil", roundDown: "floor" }

/** A comment naming an epic or one of its items:  left out of what's written (`P3`, `epic data`). */
const NAMES_AN_ID = /\bepic\b|\b[PTIJQDCRM]\d+\b/

/** A type's drawing, by its member's name:  `draw`, `drawChecklist`. */
const DRAWING = /^draw(?:[A-Z]|$)/

/** Spell's two times a saved type gets from `it is loaded from`:  not on the wire unless it says so. */
const TIMES = new Set(["created", "modified"])

/****************
 * ### `ReactWriter`
 * Writes a Spell project as React 18 and TypeScript, as a React developer writes it by hand,
 * into the files and folders of the app it's for:  that app's PROFILE says where each goes (`ReactProfile`).
 * - It extends `TSWriter`, as `LibraryWriter` does:  expressions, statements and types as TypeScript writes them,
 *   but each value helper of Spell's core as plain TypeScript (`ReactValues`), never a call into Spell's runtime.
 * - What it writes, from each type the project declares (`exportProject()`):
 *   - a PAGE (a `Page`, or a type named `... page`):  a function component, default-exported;
 *     its properties `useState`s, its derived values constants (`useMemo` when they walk a list),
 *     its actions handler functions;  in that order, then its data hooks, then its drawing
 *   - a VIEW (any other type that draws):  a function component, its properties its props
 *   - a thing read from a place, or one inside one:  a type in `types.ts`, with the server's field names
 *     (`FieldNames`), and its derived values as plain functions in `lib/`, `labelOf(product)`;
 *     one that draws gets a component too, `<Type>Item`, its thing a prop
 *   - any other thing (a `Thing`, or a type of ours below one):  a type in `types.ts`, with our names;
 *     never a place, an app or a site, which React has none of
 *   - Spell's tests (`to test ...`) of a type of the last two kinds:  Vitest tests, beside its `lib/` file
 * - What it can't write it never guesses at:  each is noted (`cantWrite`), and `ReactExport.check()` stops the export,
 *   naming each.  A core helper it can't write says why, from React's not-ported list (`reactNotPortedYet.json5`).
 * - Two seams the drawing and data phase (P3) fills:
 *   - `drawing()`:  a component's JSX, from its `draw` methods
 *   - `dataHooks()`, `dataCall()`:  its reads of places as the app's data hooks, and its writes as mutations
 *   - Until then each notes what it can't write.
 * - Comments carried over are the docstrings above each member, less any naming an epic or an item.
 * - NOT here:  listing it among the targets (P6), writing files and formatting them (P5).
 ****************/
export class ReactWriter extends TSWriter {
  /** The writer with no project, made the first time it's asked for (as `TSWriter.instance`). */
  static override get instance(): ReactWriter {
    return (ReactWriter.react ??= new ReactWriter())
  }

  /** `instance`, once made. */
  private static react: ReactWriter | undefined

  /** The app it writes for:  set by `exportProject()`. */
  profile: ReactProfile | undefined

  /** What it couldn't write, so far:  see `ReactExport.cantWrite`. */
  readonly cantWrite: CantWrite[] = []

  /** The component, lib file or test being written:  how `it` and its members are written. */
  protected frame: Frame | undefined

  /** The types written to `types.ts`, by name:  each one's fields, and how its server spells them. */
  protected readonly dataTypes = new Map<string, DataType>()

  /** Each derived value of a data type, as its `lib/` function's name, by `<Type>.<spell name>`:  `labelOf`. */
  protected readonly libFunctions = new Map<string, string>()

  ////////////////
  // ## The export
  ////////////////

  /**
   * `parts`, a project's files as their trees, written for the app `profile` describes:  see `ReactExport`.
   * - `scope`:  the project's, parsed (`parseSpellProject()`'s `scope`).
   * - `feature`:  the feature folder its files go in, `public-servers`.
   * - NEVER throws for what it can't write:  `ReactExport.check()` does.
   */
  static exportProject({
    parts,
    scope,
    profile,
    feature
  }: {
    parts: Array<P.ASTNode | undefined>
    scope: P.Scope
    profile: ReactProfile
    feature: string
  }): ReactExport {
    const files = parts.map((part) =>
      part instanceof P.ASTStatementGroup ? (part.statements ?? []) : part ? [part] : []
    )
    const write = () => {
      const writer = ReactWriter.instance.forProject(files, scope)
      writer.profile = profile
      return writer.exportFiles(files, feature)
    }
    const parser = scope.parser
    return parser ? parser.inPlay(write) : write()
  }

  /** Every file of `files`, a project's statements, for `feature`:  see `exportProject()`. */
  protected exportFiles(files: P.ASTNode[][], feature: string): ReactExport {
    const profile = this.profile!
    const classes = this.classesIn(files)
    this.noteDataTypes(files, classes)
    const written = new Map<string, string>()
    const paths = new ReactPaths(profile, feature)

    // types.ts:  every type that isn't a page or a view
    const types = [...this.dataTypes.values()].map((type) => this.typeDeclaration(type))
    if (types.length) written.set(paths.types, types.join("\n\n") + "\n")

    // lib/<type>.ts:  each data type's derived values
    for (const type of this.dataTypes.values()) {
      const lib = this.libFile(classes.get(type.name)!, type)
      if (lib) written.set(paths.lib(type), this.withImports(lib, paths.lib(type), paths))
    }

    // pages and views
    for (const declaration of classes.values()) {
      const name = declaration.type.name
      if (!this.draws(declaration) && !this.isPage(declaration)) continue
      const kind: FrameKind = this.dataTypes.has(name) ? "item" : this.isPage(declaration) ? "page" : "view"
      const path =
        kind === "page" ? paths.page(this.componentName(name, kind)) : paths.component(this.componentName(name, kind))
      written.set(path, this.withImports(this.component(declaration, kind), path, paths))
    }

    // Spell's tests
    for (const [typeName, tests] of this.testsIn(files)) {
      const type = this.dataTypes.get(typeName)
      if (!type) {
        this.noteCantWrite(`a test of '${typeName}', which isn't a thing read or kept as data`, tests[0])
        continue
      }
      const path = paths.libTest(type)
      written.set(path, this.withImports(this.testFile(tests, type), path, paths))
    }
    // each file ends with one newline
    for (const [path, code] of written) written.set(path, code.replace(/\n*$/, "\n"))
    return new ReactExport(written, this.cantWrite)
  }

  ////////////////
  // ## What each type is
  ////////////////

  /** Each class the project declares, by name, with its members from every file (`withProjectMembers()`). */
  protected classesIn(files: P.ASTNode[][]): Map<string, P.ASTClassDeclaration> {
    const classes = new Map<string, P.ASTClassDeclaration>()
    forEachNode(files, (node) => {
      if (node instanceof P.ASTClassDeclaration && !classes.has(node.type.name)) {
        classes.set(node.type.name, this.withProjectMembers(node))
      }
    })
    return classes
  }

  /** Does `declaration` draw:  a `draw` method, or a part's (`drawChecklist`)? */
  protected draws(declaration: P.ASTClassDeclaration): boolean {
    return membersOf(declaration).some(
      (member) => member instanceof P.ASTPropertyDefinition && !!member.method && DRAWING.test(member.property.value)
    )
  }

  /**
   * Is `declaration` a page:  a `Page`, or a type named `... page` (`a "jsonplaceholder page" is a thing`)?
   * - Any other type that draws is a view.
   * - TODO: P4 finishes it -- the profile may name the project's pages
   */
  protected isPage(declaration: P.ASTClassDeclaration): boolean {
    return declaration.superType?.name === "Page" || /Page$/.test(declaration.type.name)
  }

  /**
   * SIDE EFFECT:  notes every type of `classes` written to `types.ts` (`dataTypes`):
   * - each saved in a place, and each a field of one holds, its server's names
   * - each other type that doesn't draw, our names
   */
  protected noteDataTypes(files: P.ASTNode[][], classes: Map<string, P.ASTClassDeclaration>): void {
    const styles = placeStylesIn(files)
    const saved = this.reads?.savedTypes ?? new Map<string, { place: string }>()
    const add = (name: string, style: NameStyle | undefined, isSaved: boolean) => {
      const declaration = classes.get(name)
      if (!declaration || this.dataTypes.has(name)) return
      const type: DataType = { name, typeName: this.typeNameOf(name), fields: [], isSaved, style }
      this.dataTypes.set(name, type)
      type.fields = this.fieldsOf(declaration, type)
      for (const field of type.fields)
        if (field.typeName && classes.has(field.typeName)) add(field.typeName, style, false)
    }
    for (const [name, { place }] of saved) add(name, styles.get(place), true)
    for (const [name, declaration] of classes) {
      const isThing =
        !declaration.superType || declaration.superType.name === "Thing" || classes.has(declaration.superType.name)
      if (isThing && !this.draws(declaration) && !this.isPage(declaration)) add(name, undefined, false)
    }
    // a type that draws, read from a place:  its type here, its component an item's
    for (const type of this.dataTypes.values()) {
      for (const getter of gettersOf(classes.get(type.name)!)) {
        this.libFunctions.set(`${type.name}.${getter.property.value}`, `${this.nameOf(getter.property.value)}Of`)
      }
    }
  }

  /** The fields of data type `type`, declared by `declaration`, each as it's sent. */
  protected fieldsOf(declaration: P.ASTClassDeclaration, type: DataType): DataField[] {
    const properties = membersOf(declaration).filter(
      (member): member is P.ASTReactiveProperty => member instanceof P.ASTReactiveProperty
    )
    const named: Record<string, string> = {}
    for (const property of properties) {
      const storedAs = property.check && objectText(property.check, "storedAs")
      if (storedAs) named[this.propertyName(property.property)] = storedAs
    }
    const names = new FieldNames(named, type.style)
    const fields: DataField[] = type.isSaved ? [{ name: "id", spellName: "id", wireName: "id", type: "number" }] : []
    for (const property of properties) {
      // a link, or a list loaded from an address of its own:  read by its own request, not on the wire
      if (property.linksTo || property.loadedBy) continue
      const spellName = property.property.value
      const name = this.propertyName(property.property)
      if (TIMES.has(name) && /^\s*it is loaded/.test(property.match?.inputText ?? "")) continue
      if (name === "id") continue
      const typeName = this.fieldTypeName(property)
      fields.push({
        name,
        spellName,
        wireName: names.serverName(name),
        type: this.fieldType(property, type.isSaved || type.style !== undefined),
        ...(typeName && { typeName })
      })
    }
    return fields
  }

  /** The type a field of a data type holds, or lists, when it's one of ours:  `Address`, `Comment`. */
  protected fieldTypeName(property: P.ASTReactiveProperty): string | undefined {
    const name =
      (property.check && (objectText(property.check, "itemType") ?? objectText(property.check, "type"))) ??
      this.propertyKind(property)
    return name && /^[A-Z]/.test(name) ? name : undefined
  }

  /**
   * A field's TypeScript type:  `string`, `number`, `boolean`, `Address`, `Comment[]`.
   * - `onTheWire`:  as its server sends it, a date as text.
   */
  protected fieldType(property: P.ASTReactiveProperty, onTheWire: boolean): string {
    const check = property.check
    const item = check && objectText(check, "itemType")
    if (item) return `${this.plainType(item, onTheWire)}[]`
    const type = (check && objectText(check, "type")) ?? this.propertyKind(property)
    return this.plainType(type, onTheWire)
  }

  /** Spell's kind `kind` as a plain TypeScript type:  `text` => `string`;  a list of things;  a type's name. */
  protected plainType(kind: string | undefined, onTheWire = false): string {
    if (!kind) return "unknown"
    if (kind === "text") return "string"
    if (kind === "number" || kind === "integer") return "number"
    if (kind === "choice") return "boolean"
    if (kind === "date") return onTheWire ? "string" : "Date"
    if (kind === "list" || kind === "array") return "unknown[]"
    const item = P.itemTypeOf(kind)
    if (item) return `${this.plainType(item, onTheWire)}[]`
    return /^[A-Z]/.test(kind) ? this.typeNameOf(kind) : "unknown"
  }

  ////////////////
  // ## types.ts
  ////////////////

  /** `export type Todo = { id: number; userId: number; ... }`, as its server sends it. */
  protected typeDeclaration(type: DataType): string {
    const fields = type.fields.map((field) => {
      const optional = field.typeName && !field.type.endsWith("[]") ? "?" : ""
      return `  ${quotedKey(field.wireName)}${optional}: ${field.type}`
    })
    return `export type ${type.typeName} = {\n${fields.join("\n")}\n}`
  }

  ////////////////
  // ## lib/<type>.ts
  ////////////////

  /** Each derived value of data type `type`, a function of its thing:  `export function labelOf(product: Product) {...}`. */
  protected libFile(declaration: P.ASTClassDeclaration, type: DataType): string | undefined {
    const getters = gettersOf(declaration)
    if (!getters.length) return undefined
    const self = this.selfName(type.name)
    return this.inFrame({ kind: "lib", typeName: type.name, self, members: new Map() }, () =>
      getters
        .map((getter) => {
          const name = this.libFunctions.get(`${type.name}.${getter.property.value}`)!
          const comment = this.commentAbove(declaration, getter)
          const code = `export function ${name}(${self}: ${type.typeName}) ${this.functionBody(getter.get!)}`
          return comment + code
        })
        .join("\n\n")
    )
  }

  ////////////////
  // ## Components
  ////////////////

  /**
   * `declaration`, a type that draws, as a function component of `kind`:
   * - `page`:  `export default function Deck() {...}`, its properties state
   * - `view`:  `export function StatusPill({ status }: { status: string }) {...}`, its properties props
   * - `item`:  `export function TodoItem({ todo }: { todo: Todo }) {...}`, its thing a prop
   * - Its body in the house order:  state, data hooks, derived values, handlers, then its drawing.
   */
  protected component(declaration: P.ASTClassDeclaration, kind: FrameKind): string {
    const typeName = declaration.type.name
    const members = membersOf(declaration)
    const frame: Frame = {
      kind,
      typeName,
      members: new Map(),
      ...(kind === "item" && { self: this.selfName(typeName) })
    }
    const properties =
      kind === "item" ? [] : members.filter((it): it is P.ASTReactiveProperty => it instanceof P.ASTReactiveProperty)
    const getters = kind === "item" ? [] : gettersOf(declaration)
    const actions = members.filter(
      (it): it is P.ASTPropertyDefinition =>
        it instanceof P.ASTPropertyDefinition && !!it.method && !DRAWING.test(it.property.value)
    )
    const drawings = members.filter(
      (it): it is P.ASTPropertyDefinition =>
        it instanceof P.ASTPropertyDefinition && !!it.method && DRAWING.test(it.property.value)
    )
    for (const property of properties) {
      const name = this.propertyName(property.property)
      frame.members.set(
        property.property.value,
        kind === "page" ? { kind: "state", name, setter: `set${upperFirst(name)}` } : { kind: "prop", name }
      )
    }
    const placeReads = getters.filter((getter) => this.readsAPlace(getter.get!))
    for (const getter of getters)
      frame.members.set(getter.property.value, { kind: "derived", name: this.nameOf(getter.property.value) })
    for (const action of actions)
      frame.members.set(action.property.value, {
        kind: "handler",
        name: `handle${upperFirst(this.nameOf(action.property.value))}`
      })

    return this.inFrame(frame, () => {
      const name = this.componentName(typeName, kind)
      const state = properties.map((property) => this.useState(declaration, property, frame))
      const hooks = this.dataHooks(declaration, placeReads, frame)
      const derived = orderedByUse(
        getters.filter((it) => !placeReads.includes(it)),
        frame
      ).map((getter) => this.derivedValue(declaration, getter, frame))
      const handlers = actions.map((action) => this.handler(declaration, action, frame))
      const drawing = this.drawing(declaration, drawings, frame)
      const body = [state.join("\n"), hooks.join("\n"), derived.join("\n"), handlers.join("\n\n"), `return ${drawing}`]
        .filter(Boolean)
        .join("\n\n")
      const exported =
        kind === "page" && this.profile?.app.page.export !== "named function"
          ? "export default function"
          : "export function"
      return `${exported} ${name}(${this.propsOf(properties, frame)}) {\n${indented(body)}\n}\n`
    })
  }

  /** A component's name:  a page's without `Page` (`Deck`), an item's with `Item` (`TodoItem`), a view's as it is. */
  componentName(typeName: string, kind: FrameKind): string {
    const name = this.typeNameOf(typeName)
    if (kind === "page") return name.replace(/(.)Page$/, "$1")
    return kind === "item" ? `${name}Item` : name
  }

  /** A component's props, destructured and typed:  `{ todo }: { todo: Todo }`;  `""` for none. */
  protected propsOf(properties: P.ASTReactiveProperty[], frame: Frame): string {
    if (frame.kind === "item") return `{ ${frame.self} }: { ${frame.self}: ${this.typeNameOf(frame.typeName)} }`
    if (frame.kind !== "view" || !properties.length) return ""
    const names = properties.map((property) => this.propertyName(property.property))
    const types = properties.map(
      (property) => `${this.propertyName(property.property)}: ${this.fieldType(property, false)}`
    )
    return `{ ${names.join(", ")} }: { ${types.join("; ")} }`
  }

  /** A page's property as its state:  `const [search, setSearch] = useState("")`. */
  protected useState(declaration: P.ASTClassDeclaration, property: P.ASTReactiveProperty, frame: Frame): string {
    const member = frame.members.get(property.property.value)!
    const type = this.fieldType(property, true)
    const given = property.initializer && unwrapped(property.initializer)
    const isNewList = given instanceof P.ASTNewInstanceExpression && given.type.name === "List"
    const initial = given && !isNewList ? this.bare(property.initializer!) : defaultFor(type)
    const typed = /^(?:string|number|boolean)$/.test(type)
      ? ""
      : initial === "undefined"
        ? `<${type} | undefined>`
        : `<${type}>`
    const comment = this.commentAbove(declaration, property)
    return `${comment}const [${member.name}, ${member.setter}] = useState${typed}(${initial === "undefined" ? "" : initial})`
  }

  /** A derived value:  `const label = first?.name || "-"`;  one that walks a list in `useMemo()`. */
  protected derivedValue(declaration: P.ASTClassDeclaration, getter: P.ASTPropertyDefinition, frame: Frame): string {
    const name = frame.members.get(getter.property.value)!.name
    const method = getter.get!
    const comment = this.commentAbove(declaration, getter)
    const value = this.inBlock(() => this.valueOf(method))
    if (!this.remembersGetter(getter)) {
      return `${comment}const ${name} = ${value.expression ?? `(() => ${value.block})()`}`
    }
    const deps = this.depsOf(method, frame)
    return `${comment}const ${name} = useMemo(() => ${value.expression ?? value.block}, [${deps.join(", ")}])`
  }

  /** An action as a handler:  `function handleClear() { setSearch("") }`. */
  protected handler(declaration: P.ASTClassDeclaration, action: P.ASTPropertyDefinition, frame: Frame): string {
    const name = frame.members.get(action.property.value)!.name
    const method = action.method!
    const async = method.isAsync ? "async " : ""
    return `${this.commentAbove(declaration, action)}${async}function ${name}${this.params(method)} ${this.functionBody(method)}`
  }

  /**
   * SEAM (the drawing and data phase's):  the JSX a component returns, from its `draw` methods.
   * - Until then:  `null`, and noted as not written.
   */
  protected drawing(declaration: P.ASTClassDeclaration, drawings: P.ASTPropertyDefinition[], _frame: Frame): string {
    if (drawings.length)
      this.noteCantWrite(
        `the drawing of '${declaration.type.name}'`,
        drawings[0],
        "Drawing:  JSX, which the drawing and data phase writes"
      )
    return "null"
  }

  /**
   * SEAM (the drawing and data phase's):  the lines that read `getters`, which read a place, as the app's data hooks:
   * `const { data: todos, isLoading } = useGetTodosQuery(...)`, each named as the getter is.
   * - Until then:  none, and each noted as not written.
   */
  protected dataHooks(
    _declaration: P.ASTClassDeclaration,
    getters: P.ASTPropertyDefinition[],
    _frame: Frame
  ): string[] {
    for (const getter of getters) this.noteCantWrite(`'${getter.property.value}', read from a place`, getter, DATA_WHY)
    return []
  }

  /**
   * SEAM (the drawing and data phase's):  `node`, a core call that reads or writes a place (`DATA_CALLS`),
   * e.g. `core.saveThing(todo)`, as the app's mutation.
   * - Until then:  noted as not written.
   */
  protected dataCall(node: P.ASTScopedMethodInvocation): string {
    this.noteCantWrite(`'${node.methodName}', which reads or writes a place`, node, DATA_WHY)
    return `${node.methodName}${this.argsOf(node)}`
  }

  /** Does `method` read a place:  a core call that does (`DATA_CALLS`)? */
  protected readsAPlace(method: P.ASTMethodDefinition): boolean {
    let reads = false
    forEachNode(method.body, (node) => {
      if (isCoreCall(node) && DATA_CALLS.has((node as P.ASTScopedMethodInvocation).methodName)) reads = true
    })
    return reads
  }

  ////////////////
  // ## Tests
  ////////////////

  /** Each test of a type (`to test it`, its `it` made first), by the type it makes. */
  protected testsIn(files: P.ASTNode[][]): Map<string, P.ASTMethodDefinition[]> {
    const tests = new Map<string, P.ASTMethodDefinition[]>()
    forEachNode(files, (node) => {
      if (!(node instanceof P.ASTMethodDefinition)) return
      const run = testRunOf(node)
      if (!run) return
      let made: string | undefined
      forEachNode(run.body, (inner) => {
        if (!made && inner instanceof P.ASTNewInstanceExpression) made = inner.type.name
      })
      if (made) tests.set(made, [...(tests.get(made) ?? []), node])
    })
    return tests
  }

  /** `tests`, of data type `type`, as Vitest's:  `test("test it", () => {...})`. */
  protected testFile(tests: P.ASTMethodDefinition[], type: DataType): string {
    return this.inFrame(
      { kind: "test", typeName: type.name, members: new Map() },
      () =>
        tests
          .map((test) => {
            const call = testCallOf(test)!
            const run = testRunOf(test)!
            const title = call.args.args![0]!
            return `test(${this.bare(title)}, () => ${this.inBlock(() => this.write(run.body))})`
          })
          .join("\n\n") + "\n"
    )
  }

  ////////////////
  // ## Expressions
  ////////////////

  /** `it`:  an item's or a lib function's thing (`todo`);  in a page or a view, not a value React has. */
  ASTSelfLiteral(node: P.ASTSelfLiteral | P.ASTVariableExpression): string {
    if (this.frame?.self) return this.frame.self
    if (this.frame) this.noteCantWrite(`'it', the ${this.frame.kind} itself, as a value`, node)
    return "this"
  }

  /** `this`, as a variable:  as `it`, `ASTSelfLiteral()`. */
  ASTVariableExpression(node: P.ASTVariableExpression): string {
    return isSelf(node) ? this.ASTSelfLiteral(node) : super.ASTVariableExpression(node)
  }

  /**
   * `object.property`, as React has it:
   * - a page's or view's own member, by its name:  `search`, `found`
   * - a data type's derived value, its `lib/` function:  `labelOf(product)`
   * - a data type's field, by its server's name:  `product.hair_color`
   * - safe through nothing, `first?.name`, as Spell's chains are
   */
  ASTPropertyExpression(node: P.ASTPropertyExpression): string {
    const object = unwrapped(node.object)
    const spellName = node.property.value
    if (isSelf(object) && this.frame && !this.frame.self) {
      const member = this.frame.members.get(spellName)
      if (member) return member.name
    }
    const kind = this.kindOf(node.object)
    const type = kind ? this.dataTypes.get(kind) : undefined
    if (type) {
      const lib = this.libFunctions.get(`${type.name}.${spellName}`)
      if (lib) return `${lib}(${this.bare(node.object)})`
      const field = type.fields.find((it) => it.spellName === spellName)
      if (field && field.wireName !== field.name) {
        const written = /^[A-Za-z_$][\w$]*$/.test(field.wireName)
        const dot = this.memberDot(node)
        return written
          ? `${this.memberObject(node.object)}${dot}${field.wireName}`
          : `${this.memberObject(node.object)}${dot === "." ? "" : dot}[${this.quoted(field.wireName)}]`
      }
    }
    return super.ASTPropertyExpression(node)
  }

  /** `?.` off anything that isn't `it` or a variable, as Spell reads off nothing safely;  never when set. */
  memberDot(node: P.ASTPropertyExpression): string {
    if (this.isSetting(node)) return "."
    const object = unwrapped(node.object)
    if (isSelf(object) || object instanceof P.ASTVariableExpression) return super.memberDot(node)
    const kind = this.kindOf(node.object)
    return kind && /^(?:text|number|choice|list|array)$/.test(kind) ? "." : "?."
  }

  /**
   * `set ... to ...`, as React has it:
   * - a page's state:  `setSearch("")`
   * - a field of a thing a page holds:  `setNewTodo({ ...newTodo, title: "" })`
   * - anything else of a page's or view's, noted as not written
   */
  ASTAssignmentStatement(node: P.ASTAssignmentStatement): string {
    const thing = unwrapped(node.thing)
    if (!node.isNewVariable && thing instanceof P.ASTPropertyExpression && this.frame && !this.frame.self) {
      const state = this.stateOf(thing)
      if (state) return `${state.setter}(${this.bare(node.value)})`
      const inner = unwrapped(thing.object)
      const held = inner instanceof P.ASTPropertyExpression ? this.stateOf(inner) : undefined
      if (held) {
        const field = this.fieldNameFor(inner as P.ASTPropertyExpression, thing.property.value)
        return `${held.setter}({ ...${held.name}, ${quotedKey(field)}: ${this.bare(node.value)} })`
      }
      if (this.touchesSelf(thing))
        this.noteCantWrite("a change to something a page or view holds, but not its state", node)
    }
    return super.ASTAssignmentStatement(node)
  }

  /** `node`'s call, as React has it:  a page's own action, `handleClear()`;  a core helper, `coreCall()`'s. */
  protected call(node: P.ASTScopedMethodInvocation): string {
    const thing = unwrapped(node.thing)
    if (isSelf(thing) && this.frame && !this.frame.self) {
      const member = this.frame.members.get(node.methodName)
      if (member?.kind === "handler") return `${member.name}${this.argsOf(node)}`
    }
    if (thing instanceof P.ASTCoreExpression && DATA_CALLS.has(node.methodName)) return this.dataCall(node)
    return super.call(node)
  }

  /**
   * A `core` helper as plain TypeScript:
   * - the app's own, where the profile names one (`ReactProfile.helpers`)
   * - else the value helper's (`VALUE_HELPERS`), or one the writer writes itself (`WRITTEN_BY_THE_WRITER`)
   * - else noted as not written, with why (`reactNotPortedYet.json5`)
   */
  coreCall(node: P.ASTScopedMethodInvocation): string | undefined {
    const name = node.methodName
    const args = node.args.args ?? []
    const [first, ...rest] = args
    if (name === "isDefined" && first) return `${this.tight(first)} !== undefined`
    if (first && name in ROUNDING) return `Math.${ROUNDING[name]}(${this.bare(first)})`
    if (name === "now") return "new Date()"
    // a test's step, said as it runs:  Vitest says nothing
    if (name === "echoTestAction" && this.frame?.kind === "test") return ""
    if (name === "expect" && this.frame?.kind === "test") {
      const [, expected] = rest
      return expected
        ? `expect(${this.bare(first!)}).toEqual(${this.bare(expected)})`
        : `expect(${this.bare(first!)}).toBeTruthy()`
    }
    if (LIST_CHANGES.has(name) && first) {
      const changed = this.listChange(name, first, rest)
      if (changed) return changed
    }
    const values = this.positionArgs(name, args)
    const kinds = args.map((arg) => this.valueKind(arg))
    const helper = this.profileHelper(name, values)
    if (helper) return helper
    const written = VALUE_HELPERS[name]?.(values, kinds)
    if (written !== undefined) {
      for (const used of Object.keys(HELPER_FUNCTIONS)) if (written.includes(`${used}(`)) this.frame?.helpers?.add(used)
      return written
    }
    this.noteCantWrite(`'${name}'`, node, NOT_PORTED_WHY, name)
    return `${name}(${values.join(", ")})`
  }

  /**
   * What `node` is, for a value helper:  `kindOf()`'s, a list said as `list` whatever its class,
   * and a property's declared kind where `kindOf()` can't tell (`its cards`, a list of cards).
   */
  protected valueKind(node: P.ASTExpression): string | undefined {
    const kind = this.kindOf(node)
    if (kind === "List" || (kind && this.project.isListClass(kind))) return "list"
    if (kind) return kind
    if (this.isList(node)) return "list"
    const inner = unwrapped(node)
    const datatype = inner.match?.datatype
    if (typeof datatype === "string" && datatype.startsWith("list")) return "list"
    if (inner instanceof P.ASTPropertyExpression) {
      const owner = isSelf(inner.object) ? this.frame?.typeName : this.kindOf(inner.object)
      const property = this.project.propertyOf(owner, inner.property.value)
      if (property?.check && objectText(property.check, "itemType")) return "list"
      const declared = property?.check && objectText(property.check, "type")
      if (declared) return kindFromDatatype(declared) ?? declared
    }
    return kindFromDatatype(datatype)
  }

  /** A list a page holds, changed:  `setCards([...cards, card])`;  `undefined` for any other list. */
  protected listChange(name: string, list: P.ASTExpression, rest: P.ASTExpression[]): string | undefined {
    const inner = unwrapped(list)
    const state = inner instanceof P.ASTPropertyExpression ? this.stateOf(inner) : undefined
    if (!state) return undefined
    const items = rest.map((it) => this.bare(it))
    if (name === "clear") return `${state.setter}([])`
    if (name === "append") return `${state.setter}([...${state.name}, ${items.join(", ")}])`
    if (name === "prepend") return `${state.setter}([${items.join(", ")}, ...${state.name}])`
    if (name === "remove" && items.length === 1)
      return `${state.setter}(${state.name}.filter((item) => item !== ${items[0]}))`
    return undefined
  }

  /** The app's own helper for core helper `name`, called with `values`:  see `ReactProfile.helpers`. */
  protected profileHelper(name: string, values: string[]): string | undefined {
    for (const [key, helper] of Object.entries(this.profile?.helpers ?? {})) {
      if (key === name) return `${helper.use}(${values.join(", ")})`
      const words = HELPER_WORDS[key]
      if (!words || words.helper !== name) continue
      const given = values.slice(values.length - words.given.length)
      if (given.length === words.given.length && given.every((value, at) => value === words.given[at])) {
        this.frame?.imports?.add(helper)
        return `${helper.use}(${values.slice(0, values.length - words.given.length).join(", ")})`
      }
    }
    return undefined
  }

  /** A position known when it runs, as an index:  `n - 1`, counting from 1 (no `position()` to call). */
  index(node: P.ASTExpression): string {
    const written = super.index(node)
    const called = /^position\((.*)\)$/s.exec(written)
    return called ? `${tight(called[1]!)} - 1` : written
  }

  /** An index coming out as a position:  `+ 1`, counting from 1. */
  positionOut(written: string): string {
    return this.listsStartAt === 0 ? written : `${written} + 1`
  }

  /** A range's end known when it runs:  as it is, Spell's last included is `slice()`'s end. */
  endIndex(node: P.ASTExpression): string | undefined {
    const written = super.endIndex(node)
    const called = written && /^endPosition\((.*)\)$/s.exec(written)
    return called ? called[1] : written
  }

  /** A position helper of Spell's core:  none in React, so noted as not written. */
  protected positionHelper(name: string): string {
    this.noteCantWrite(`'${name}', a list's position, here`, undefined)
    return name
  }

  /** A thing made:  a data type's as an object of its fields, `{ userId: 1, title: "", completed: false }`. */
  ASTNewInstanceExpression(node: P.ASTNewInstanceExpression): string {
    const type = this.dataTypes.get(node.type.name)
    if (!type) {
      this.noteCantWrite(`a new '${node.type.name}', which is a page or a view`, node)
      return super.ASTNewInstanceExpression(node)
    }
    const given = new Map<string, string>()
    for (const property of node.props?.properties ?? []) {
      if (property instanceof P.ASTObjectLiteralProperty && property.value) {
        given.set(property.property.value, this.bare(property.value))
      }
    }
    const fields = type.fields
      .filter((field) => field.name !== "id" && !field.typeName)
      .map(
        (field) =>
          `${quotedKey(field.wireName)}: ${given.get(field.spellName) ?? given.get(field.name) ?? defaultFor(field.type)}`
      )
    return `{ ${fields.join(", ")} }`
  }

  /** A docstring, as a `//` comment above what it documents:  left out when it names an epic or an item. */
  ASTDocComment(node: P.ASTDocComment): string {
    const text = node.lines.join(" ").trim()
    return !text || NAMES_AN_ID.test(text) ? "" : `// ${text}`
  }

  ////////////////
  // ## Helpers
  ////////////////

  /** `write()`, with `frame` as the frame:  how `it` and its members are written. */
  protected inFrame(frame: Frame, write: () => string): string {
    const outer = this.frame
    this.frame = { helpers: new Set(), imports: new Set(), ...frame }
    try {
      return this.inClass(frame.typeName, write) + this.helpersOf(this.frame)
    } finally {
      this.frame = outer
    }
  }

  /** The helper functions `frame` used, written after its code, and the profile's helpers, noted for its imports. */
  private helpersOf(frame: Frame): string {
    for (const helper of frame.imports ?? []) this.fileImports.add(helper)
    const used = [...(frame.helpers ?? [])].map((name) => HELPER_FUNCTIONS[name])
    return used.length ? `\n\n${used.join("\n\n")}\n` : ""
  }

  /** The profile's helpers the file being written uses:  `withImports()` imports them. */
  protected readonly fileImports = new Set<{ use: string; from: string }>()

  /** `method`'s body as a function's:  `{ return ... }`. */
  protected functionBody(method: P.ASTMethodDefinition): string {
    return this.inBlock(() => this.inFunction(false, () => String(this.write(method.body))))
  }

  /** `method`'s value:  the expression it returns, when that's all it does, else its block. */
  protected valueOf(method: P.ASTMethodDefinition): { expression?: string; block: string } {
    const statements = (method.body.statements ?? []).filter((it) => !(it instanceof P.ASTBlankLine))
    const [only] = statements
    if (statements.length === 1 && only instanceof P.ASTReturnStatement && only.value) {
      const value = unwrapped(only.value)
      const expression = this.bare(only.value)
      return { expression: value instanceof P.ASTObjectLiteral ? `(${expression})` : expression, block: "" }
    }
    return { block: this.functionBody(method) }
  }

  /** The members of the frame `method` reads, for a `useMemo()`'s dependencies:  `[cards, search]`. */
  protected depsOf(method: P.ASTMethodDefinition, frame: Frame): string[] {
    if (frame.self) return [frame.self]
    const read = new Set<string>()
    forEachNode(method.body, (node) => {
      if (node instanceof P.ASTPropertyExpression && isSelf(node.object)) {
        const member = frame.members.get(node.property.value)
        if (member && member.kind !== "handler") read.add(member.name)
      }
    })
    return [...read]
  }

  /** The state a page holds that `node` reads:  `its search`. */
  protected stateOf(node: P.ASTPropertyExpression): Member | undefined {
    if (!isSelf(node.object)) return undefined
    const member = this.frame?.members.get(node.property.value)
    return member?.kind === "state" ? member : undefined
  }

  /** Does `node` read from `it`, at its root? */
  protected touchesSelf(node: P.ASTExpression): boolean {
    let inner = unwrapped(node)
    while (inner instanceof P.ASTPropertyExpression) inner = unwrapped(inner.object)
    return isSelf(inner)
  }

  /** What field `spellName` of what `holder` holds is called:  its server's name, for a data type. */
  protected fieldNameFor(holder: P.ASTExpression, spellName: string): string {
    const kind = this.kindOf(holder)
    const field = kind ? this.dataTypes.get(kind)?.fields.find((it) => it.spellName === spellName) : undefined
    return field?.wireName ?? this.nameOf(spellName, "property")
  }

  /** The name a thing of `typeName` goes by, as a prop or a parameter:  `todo`, `placeholderUser`. */
  protected selfName(typeName: string): string {
    const name = this.typeNameOf(typeName)
    return name.charAt(0).toLowerCase() + name.slice(1)
  }

  /** The docstrings right above `member` in `declaration`, as `//` comments, each on its own line. */
  protected commentAbove(declaration: P.ASTClassDeclaration, member: P.ASTNode): string {
    const members = membersOf(declaration)
    const lines: string[] = []
    for (let at = members.indexOf(member as never) - 1; at >= 0; at--) {
      const above = members[at]
      if (!(above instanceof P.ASTDocComment)) break
      const written = this.ASTDocComment(above)
      if (written) lines.unshift(written)
    }
    return lines.map((line) => `${line}\n`).join("")
  }

  /** SIDE EFFECT:  notes `what`, at `node`'s line, as something it can't write:  see `ReactExport.cantWrite`. */
  noteCantWrite(what: string, node: P.ASTNode | undefined, why?: string, helper?: string): void {
    const line = node?.match?.inputText?.split(/\r?\n/)[0]?.trim()
    if (this.cantWrite.some((it) => it.what === what && it.line === line)) return
    this.cantWrite.push({ what, ...(line && { line }), ...(why && { why }), ...(helper && { helper }) })
  }

  /**
   * `code`, a file at `path`, led by its imports:
   * - React's hooks it calls
   * - the types of `types.ts` it names, and the `lib/` functions it calls
   * - the profile's helpers it calls
   */
  protected withImports(code: string, path: string, paths: ReactPaths): string {
    const lines: string[] = []
    const hooks = ["useMemo", "useState"].filter((hook) => new RegExp(`\\b${hook}\\b`).test(code))
    if (hooks.length) lines.push(`import { ${hooks.join(", ")} } from "react"`)
    if (path.endsWith(".test.ts")) lines.push(`import { expect, test } from "vitest"`)
    if (lines.length) lines.push("")
    const helpers = new Map<string, Set<string>>()
    for (const helper of this.fileImports) {
      if (new RegExp(`\\b${helper.use}\\(`).test(code))
        helpers.set(helper.from, (helpers.get(helper.from) ?? new Set()).add(helper.use))
    }
    this.fileImports.clear()
    for (const [from, names] of helpers) lines.push(`import { ${[...names].sort().join(", ")} } from "${from}"`)
    const libs = new Map<string, Set<string>>()
    for (const [key, name] of this.libFunctions) {
      const type = this.dataTypes.get(key.split(".")[0]!)!
      const libPath = paths.lib(type)
      if (libPath !== path && new RegExp(`\\b${name}\\(`).test(code))
        libs.set(libPath, (libs.get(libPath) ?? new Set()).add(name))
    }
    for (const [libPath, names] of libs)
      lines.push(`import { ${[...names].sort().join(", ")} } from "${relativeModule(path, libPath)}"`)
    const types = [...this.dataTypes.values()]
      .map((type) => type.typeName)
      .filter((name) => path !== paths.types && new RegExp(`\\b${name}\\b`).test(code))
    if (types.length)
      lines.push(`import type { ${types.sort().join(", ")} } from "${relativeModule(path, paths.types)}"`)
    const header = lines.join("\n").replace(/\n+$/, "")
    return header ? `${header}\n\n${code}` : code
  }
}

////////////////
// ## The export
////////////////

/****************
 * ### `ReactExport`
 * What `ReactWriter.exportProject()` wrote:  its files, by path, and what it couldn't write.
 * - Paths are under the app's source folder (`ReactProfile.app.src`):  `features/public-servers/types.ts`.
 * - Unformatted:  the export formats them as the profile says (P5).
 ****************/
export class ReactExport {
  constructor(
    /** Each file's code, by its path under the app's source folder. */
    readonly files: Map<string, string>,
    /** What the writer couldn't write:  each stops the export (`check()`). */
    readonly cantWrite: readonly CantWrite[]
  ) {}

  /**
   * The files, once the writer wrote everything.
   * - throws a `P.ParserError` naming each thing it couldn't write, with its line and why
   */
  check(): Map<string, string> {
    if (!this.cantWrite.length) return this.files
    const each = this.cantWrite.map(
      ({ what, line, why }) => `- ${what}${line ? `, in "${line}"` : ""}${why ? `:  ${why}` : ""}`
    )
    throw new P.ParserError({
      message: `The React export can't write these yet:\n${each.join("\n")}`,
      activity: "ReactExport.check",
      params: { count: this.cantWrite.length }
    })
  }
}

/** Something the React writer can't write:  see `ReactExport.cantWrite`. */
export type CantWrite = {
  /** What it is:  `'whileWaiting'`, `the drawing of 'Deck'`. */
  what: string
  /** The Spell line it's in, its first line. */
  line?: string
  /** Why, in a few words. */
  why?: string
  /**
   * A core helper's name, when it's one not written yet:  its group in `reactNotPortedYet.json5` says why,
   * for the export's "what dropped" report (P5).
   */
  helper?: string
}

/** Where each file goes, from the profile's paths:  `{feature}`, `{Page}`, `{View}`, `{name}` filled in. */
class ReactPaths {
  constructor(
    private readonly profile: ReactProfile,
    private readonly feature: string
  ) {}

  /** `types.ts`. */
  get types(): string {
    return this.filled(this.profile.app.api.types)
  }

  /** A data type's `lib/` file. */
  lib(type: DataType): string {
    return this.filled(this.profile.app.api.lib, {
      name: type.typeName.charAt(0).toLowerCase() + type.typeName.slice(1)
    })
  }

  /** The tests of a data type, beside its `lib/` file. */
  libTest(type: DataType): string {
    return this.lib(type).replace(/\.ts$/, ".test.ts")
  }

  /** A page's file. */
  page(name: string): string {
    return this.filled(this.profile.app.page.file, { Page: name })
  }

  /** A view's or an item's file. */
  component(name: string): string {
    return this.filled(this.profile.app.component.file, { View: name })
  }

  /** `template` with its `{feature}` and `fills` filled in. */
  private filled(template: string, fills: Record<string, string> = {}): string {
    return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
      key === "feature" ? this.feature : (fills[key] ?? whole)
    )
  }
}

////////////////
// ## Types
////////////////

/** What a frame writes:  a component of one of three kinds, a type's `lib/` functions, or its tests. */
type FrameKind = "page" | "view" | "item" | "lib" | "test"

/** The component, lib file or test being written:  see `ReactWriter.frame`. */
type Frame = {
  /** What's written. */
  kind: FrameKind
  /** The type it's for, Spell's name:  `DeckPage`. */
  typeName: string
  /** How `it` is written, where it's a value:  an item's prop, a lib function's parameter (`todo`). */
  self?: string
  /** A page's or view's own members, by Spell's name. */
  members: Map<string, Member>
  /** The helper functions it calls (`HELPER_FUNCTIONS`), written after it. */
  helpers?: Set<string>
  /** The profile's helpers it calls, to import. */
  imports?: Set<{ use: string; from: string }>
}

/** A page's or view's member, as React has it. */
type Member = {
  /** Its kind. */
  kind: "state" | "prop" | "derived" | "handler"
  /** Its name in the component:  `search`, `handleClear`. */
  name: string
  /** A state's setter:  `setSearch`. */
  setter?: string
}

/** A type written to `types.ts`. */
type DataType = {
  /** Spell's name:  `JsonplaceholderUser`. */
  name: string
  /** As TypeScript names it. */
  typeName: string
  /** Its fields, in order. */
  fields: DataField[]
  /** It's saved in a place:  it has an `id`. */
  isSaved: boolean
  /** How its server spells names, when it says (`it writes names like "hair_color"`). */
  style: NameStyle | undefined
}

/** A field of a data type. */
type DataField = {
  /** Our name:  `userId`. */
  name: string
  /** Spell's:  `user_id`. */
  spellName: string
  /** Its server's:  `user_id`, or `userId`. */
  wireName: string
  /** Its TypeScript type. */
  type: string
  /** The type of ours it holds or lists, if any. */
  typeName?: string
}

/** Why a core helper isn't written:  its group in the list says more (`CantWrite.helper`). */
const NOT_PORTED_WHY = "not written as plain TypeScript yet (reactNotPortedYet.json5)"

/** Why a read or write of a place isn't written:  the drawing and data phase writes them. */
const DATA_WHY = "reads and writes of a place become the app's data hooks, which the drawing and data phase writes"

////////////////
// ## Helpers
////////////////

/** Is `node` `it`, the thing a method is of:  `this`, as a literal or a variable. */
function isSelf(node: P.ASTExpression): boolean {
  const inner = unwrapped(node)
  return inner instanceof P.ASTSelfLiteral || (inner instanceof P.ASTVariableExpression && inner.name === "this")
}

/** `core.test(title, run)`, the call a Spell test is written as:  its whole body, or what it returns. */
function testCallOf(method: P.ASTMethodDefinition): P.ASTScopedMethodInvocation | undefined {
  const body = method.body as P.ASTNode
  const statements = body instanceof P.ASTStatementBlock ? (body.statements ?? []) : [body]
  const [only] = statements.filter((it) => !(it instanceof P.ASTBlankLine))
  const value = only instanceof P.ASTReturnStatement ? only.value : only
  if (!value || !isCoreCall(value) || (value as P.ASTScopedMethodInvocation).methodName !== "test") return undefined
  return value as P.ASTScopedMethodInvocation
}

/** A Spell test's own steps:  `core.test()`'s function. */
function testRunOf(method: P.ASTMethodDefinition): P.ASTMethodDefinition | undefined {
  const run = testCallOf(method)?.args.args?.[1]
  const inner = run && unwrapped(run)
  return inner instanceof P.ASTMethodDefinition ? inner : undefined
}

/** A class's members, from every file. */
function membersOf(declaration: P.ASTClassDeclaration): P.ASTNode[] {
  return (declaration.members ?? []) as P.ASTNode[]
}

/** A class's getters, its derived values. */
function gettersOf(declaration: P.ASTClassDeclaration): P.ASTPropertyDefinition[] {
  return membersOf(declaration).filter(
    (it): it is P.ASTPropertyDefinition => it instanceof P.ASTPropertyDefinition && !!it.get
  )
}

/** How each place's server spells names, by the place's name:  its `core.place(..., { namesLike })`. */
function placeStylesIn(files: P.ASTNode[][]): Map<string, NameStyle | undefined> {
  const styles = new Map<string, NameStyle | undefined>()
  forEachNode(files, (node) => {
    if (!isCoreCall(node) || (node as P.ASTScopedMethodInvocation).methodName !== "place") return
    const details = (node as P.ASTScopedMethodInvocation).args.args?.[1]
    const object = details && unwrapped(details)
    if (!(object instanceof P.ASTObjectLiteral)) return
    const name = objectText(object, "name")
    const example = objectText(object, "namesLike")
    if (name) styles.set(name, example ? nameStyleLike(example) : undefined)
  })
  return styles
}

/** `getters` in an order each is declared after those it reads (a constant can't be read before it's set). */
function orderedByUse(getters: P.ASTPropertyDefinition[], frame: Frame): P.ASTPropertyDefinition[] {
  const byName = new Map(getters.map((getter) => [getter.property.value, getter]))
  const ordered: P.ASTPropertyDefinition[] = []
  const visiting = new Set<P.ASTPropertyDefinition>()
  const visit = (getter: P.ASTPropertyDefinition) => {
    if (ordered.includes(getter) || visiting.has(getter)) return
    visiting.add(getter)
    forEachNode(getter.get!.body, (node) => {
      if (node instanceof P.ASTPropertyExpression && isSelf(node.object)) {
        const read = byName.get(node.property.value)
        if (read && frame.members.get(node.property.value)?.kind === "derived") visit(read)
      }
    })
    ordered.push(getter)
  }
  getters.forEach(visit)
  return ordered
}

/** React's not-ported list's shape, as Python's:  `{ about, groups: [{ why, names }] }`. */
export type NotPortedList = { about: string; groups: Array<{ why: string; names: string[] }> }

/** A plain value of TypeScript type `type`, for a state or a field with none given:  `""`, `0`, `false`, `[]`. */
function defaultFor(type: string): string {
  if (type === "string") return '""'
  if (type === "number") return "0"
  if (type === "boolean") return "false"
  if (type.endsWith("[]")) return "[]"
  return "undefined"
}

/** `name` as an object's key:  quoted when it isn't a plain name (`"hair color"`). */
function quotedKey(name: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name)
}

/** `name` with its first letter a capital. */
function upperFirst(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/** `code`, each line indented 2 spaces. */
function indented(code: string): string {
  return code
    .split("\n")
    .map((line) => (line ? `  ${line}` : line))
    .join("\n")
}

/** `to`'s module, as `from` imports it:  `../types`. */
function relativeModule(from: string, to: string): string {
  const fromParts = from.split("/").slice(0, -1)
  const toParts = to.replace(/\.tsx?$/, "").split("/")
  let shared = 0
  while (shared < fromParts.length && fromParts[shared] === toParts[shared]) shared++
  const up = fromParts.length - shared
  const rest = toParts.slice(shared).join("/")
  return up ? `${"../".repeat(up)}${rest}` : `./${rest}`
}
