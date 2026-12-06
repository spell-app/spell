import { P } from "spell/parser/parser"
import { eventKey, isCoreCall, placeReadOf, textValue, unwrapped } from "./jsShapes"

/****************
 * ### `WriterProject`
 * What a javascript writer (`P.JSWriter`, `TSWriter`) must know about a whole project
 * BEFORE it writes any of it:
 * - what each value is
 * - which variables are set again
 * - which members move into their classes
 * - which lists become typed constants
 * - what values the program gives each member
 *
 * - Made once per compile, from every file's statements:
 *   `WriterProject.of(files)`, through `JSWriter.forProject()`.
 * - Both writers read what it knows of values, and move members into their classes;
 *   the typed constants are TypeScript's alone.
 * - Which functions wait, for every target:  `findWaiting()`.
 * - Plain facts, worked out from the tree alone:  no scope lookups, nothing written.
 * - An empty one (`new WriterProject()`) knows nothing, e.g. for `JSWriter.instance` writing one node.
 *   Then every new variable is `const`, and nothing moves.
 ****************/
export class WriterProject {
  /** Variables set AFTER they're declared, by spell's name, e.g. `state`:  `let`;  any other new variable is `const`. */
  readonly reassigned = new Set<string>()
  /**
   * Members written OUTSIDE a class the project declares, by the class's name, with the comments above each.
   * - They're written inside the class instead:  one class body per type.
   * - e.g. `the pile of a card`, set first in `Pile.spell` (an `ASTPatchedMember`, which spell itself never moves).
   */
  readonly movedMembers = new Map<string, Array<P.ASTClassMember | P.ASTComment | P.ASTBlankLine>>()
  /** Every statement moved into a class, so it's written nowhere else. */
  readonly moved = new Set<P.ASTNode>()
  /** Each list class's own item type, e.g. `Card` for `Pile`:  `Pile<Card>`, a list item's type -- see `itemTypeOf()`. */
  readonly itemTypes = new Map<string, string>()
  /** Each class's super-type, by name, e.g. `Pile` for `Tableau`. */
  readonly superTypes = new Map<string, string>()
  /**
   * Each class that names the Spell UI element it draws as, `static uiElement = "ui-tree"` (epic `from-console` P11):
   * by name, its element's tag.  See `uiElementOf()`.
   */
  readonly uiElements = new Map<string, string>()
  /**
   * What each class declares, by name:  its properties, getters and methods, by spell's names.
   * - Ours, an imported one's (`importedMembers`), and what it gets for TypeScript only (`undeclared`).
   * - See `isInherited()`.
   */
  readonly members = new Map<string, Set<string>>()
  /**
   * What each variable the files set at their top level is set to, by spell's name,
   * e.g. `all_piles` => `new List<Pile>(...)`.
   * - So the writer knows it's a list, even where it's read before it's set (in a class above it).
   */
  readonly moduleValues = new Map<string, P.ASTExpression>()
  /** Each class's lists of values written out, as `<Class>.<Static>`, e.g. `Deck.Suits`:  plain arrays. */
  readonly staticLists = new Set<string>()
  /** Each class's own getters, by spell's name:  see `getterOf()`. */
  readonly getterMethods = new Map<string, Map<string, P.ASTMethodDefinition>>()
  /** Each class's own methods, by spell's name:  see `methodOf()`. */
  readonly ownMethods = new Map<string, Map<string, P.ASTMethodDefinition>>()
  /** Each class's own properties, by name:  see `propertyOf()`. */
  readonly properties = new Map<string, Map<string, P.ASTReactiveProperty>>()
  /**
   * Each list a property's values come from, typed, by `<Class>.<Static>`:
   * e.g. `Card.Ranks`, type `Rank`.  See `TSList`.
   */
  readonly lists = new Map<string, TSList>()
  /**
   * Each value kind's class, by name, and the hoisted list its values come from, e.g. `Suit` => `Deck.Suits`'s.
   * - A value kind (`"suits" as one of ...` in a deck's body) is a class with the name its values' type would have:
   *   so that type is `(typeof SUITS)[number]` -- see `TSWriter.valueKindType()`.
   */
  readonly valueKinds = new Map<string, TSList>()
  /**
   * The kind of each property's values, by name, and where its list is, by `<Class>.<Static>`:
   * e.g. `CardSuit` => `Card.Suits`, from a card's `its "suit" is one of ...` (epic `spanish` P22).
   * - It has no class of its own (`P.ValueKind.property`):  a value of it is typed as one of its list's,
   *   see `TSWriter.typeFor()`.
   */
  readonly propertyKinds = new Map<string, string>()
  /**
   * Members a class gets for TypeScript only, by the class's name (Q25):
   * ones its program uses on it, or on a class below it, but never declares there.  See `TSUndeclared`.
   * - A value given when one is made, `a new foundation with symbol = "♣️"`:
   *   on the class shared by every class it's given to, e.g. `droppable` on `Pile`, given to each kind of pile.
   * - A method two or more classes define, that the class they share doesn't:
   *   `can_pick_up_$card` on `Pile`, defined by each kind of pile.
   */
  readonly undeclared = new Map<string, TSUndeclared[]>()
  /**
   * Each class the project imports, by its name here, and the members its own project declares:
   * e.g. `Pile` from `Cards`.  The end of a class chain, for `undeclared`.
   */
  readonly importedMembers = new Map<string, Set<string>>()
  /**
   * Each imported class the project makes its own class of, by name, and the name its base is imported by here
   * (epic `language` P26):  e.g. `Card` => `CardsCard`, for `export class Card extends CardsCard`.
   * - The project's class is declared as extending ITSELF:  see `SP.subclassImportedTypes()`.
   */
  readonly importedBases = new Map<string, string>()
  /**
   * Each built-in runtime class, by its name in compiled code, e.g. `Thing`, and its type in the root scope.
   * - Its members are every class's below it, e.g. `id` (epic `people-and-orgs`):
   *   never one a class gets for TypeScript only.  See `isBuiltInMember()`.
   */
  readonly builtInTypes = new Map<string, P.TypeScope>()
  /**
   * Each `<Class>.<member>` that says which list of a family holds it (epic `python-target` P25),
   * e.g. `Card.pile` from `a card belongs to one pile`:  nothing while it's in none.
   * - An imported class's, from its declarations' `exclusive` properties;  our own are getters (`getterOf()`).
   */
  readonly owners = new Set<string>()
  /**
   * Every value the program gives a member, by the member's name, e.g. `name` => `"stock"`, `"discards"` ...
   * - What types a property whose type the program never says (Q54):  see `JSWriter.givenKind()`.
   * - Given when one is made:  `a new stock-pile with name = "stock"`.
   * - Set on one:  `set the name of the pile to ...`.
   */
  readonly givenValues = new Map<string, GivenValue[]>()
  /**
   * The events the program's templates handle, by name, each with what its handlers say:
   * e.g. `score-change`, its property, and `with` fields -- see `ProgramWriter.eventShapeOf()`.
   */
  readonly handledEvents = new Map<string, EventHandlers>()
  /** What each template's declaration says comes with an event, by its name:  `flipped` => `{ side: "Direction" }`. */
  readonly declaredEvents = new Map<string, Record<string, string>>()
  /** What the program sends with each event, by its name, then the field:  `trigger` and `send`'s `with` properties. */
  readonly sentEvents = new Map<string, Map<string, GivenValue[]>>()
  /** The spell names of the functions and methods that wait -- see `findWaiting()`. */
  readonly waitingNames = new Set<string>()
  /** The functions that wait, as the tree holds them. */
  readonly waitingMethods = new WeakSet<P.ASTMethodDefinition>()
  /** The functions the program listens with, `on hit:` at its top level, by event. */
  readonly listeners = new Map<string, P.ASTMethodDefinition[]>()
  /**
   * The program's own top-level steps that wait, `solitaire.startANewGame()`:  written `core.holdWhile(...)`, which
   * doesn't hold the first draw, while people's actions wait for them.
   * - And the steps that wait in a `create()` that can't wait itself (javascript's):
   *   `when creating it` dealing the cards, `core.holdWhile(() => this.restartTheGame())`.
   */
  readonly heldSteps = new WeakSet<P.ASTNode>()
  /**
   * The `return`s that END their function:  nothing in it runs after them -- see `noteEndingReturns()`.
   * - So one the person wrote (`explicit`) returning a call that gives nothing needs no `return` of its own:
   *   the call alone, as at a body's last line (epic `language` I47).
   * - Any other keeps it, after the call:  `return auto play` inside a loop leaves the loop (I156).
   * - An empty project (`JSWriter.instance` writing one node) knows none:  every one keeps it.
   */
  readonly endingReturns = new WeakSet<P.ASTReturnStatement>()
  /** The calls written `await`:  each in a function that waits, of something that waits. */
  readonly awaited = new WeakSet<P.ASTNode>()
  /** Names of the getters that wait, or read one that does, by spell's name:  each read of one is an answer to wait for. */
  readonly waitingValues = new Set<string>()
  /** The getters that wait, and their names by spell's name. */
  readonly waitedGetters = new Map<P.ASTMethodDefinition, string>()
  /**
   * Names of the getters that wait whose value is a read of a place, alone (`P.jsShapes.placeReadOf()`), by spell's
   * name:  `rows`, for `its "rows" is every recipe`.  A drawing reads one a page at a time (`JSWriter.drawnRead()`).
   */
  readonly placeReadGetters = new Set<string>()
  /** A drawing's values that read what waits, with a spot of their own for a "…":  `Total: {the total}`. */
  readonly spotsThatWait = new WeakSet<P.ASTNode>()
  /**
   * A drawing's elements, inside another, whose attributes read what waits:  each in a spot of its own, a spinner
   * there while it waits (`core.drawWaiting()`), so the rest of the drawing shows at once.
   */
  readonly elementsThatWait = new WeakSet<P.ASTJSXElement>()
  /** Drawings that read what waits somewhere with no spot of its own, an `if` or the outermost element's attribute:  held whole. */
  readonly heldDrawings = new WeakSet<P.ASTPropertyDefinition>()
  /**
   * A drawing's if-chains inside markup (`core.drawIf()`) whose conditions read what waits:  each in a spot of its own,
   * ONE spinner there while it waits (`core.drawWaiting()`), so the rest of the drawing shows at once.
   */
  readonly ifsThatWait = new WeakSet<P.ASTNode>()
  /**
   * The functions a drawing calls as it draws:  each item's of a loop, an if-chain's conditions and branches
   * (`core.drawIf()`).  Part of the drawing, so they never wait, and what they read is the drawing's.
   */
  readonly drawnFunctions = new WeakSet<P.ASTMethodDefinition>()
  /** Has `findWaiting()` run?  With none, e.g. `JSWriter.instance` writing one node, only `core`'s own calls wait. */
  hasFoundWaiting = false
  /**
   * What to tell the person writing the program, found as what waits is:  `P.WriterOptions.noteForAuthor` hears each.
   * - A drawing's value read from a place with nothing for when that fails (epic `solid-2-final` P34):
   *   see `noteUnhandledFailure()`.
   */
  readonly notes: P.ReadNote[] = []
  /**
   * Names of the functions and values that can FAIL:  each reads a place, however far off -- see `noteFailing()`.
   * - Not one that only pauses, or asks the person something:  that waits, but never fails.
   */
  protected readonly failingNames = new Set<string>()
  /** Names of the program's own functions and values:  a waiting one that isn't, a library's or a place's field, can fail. */
  protected readonly ownNames = new Set<string>()

  /**
   * SIDE EFFECT:  notes which functions in `files` wait, for every target, and sets each `method.waiting`:
   * - any that waits itself (`method.waitsItself`), or is imported as one that does (`P.ScopeMethod.waits`)
   * - then, until nothing changes, any that calls one, by name
   * - by NAME:  every method of a name waits if one does, so a call needn't know which one it reaches
   *
   * - The places that can't simply wait:
   *   - a program's top level:  it isn't a function, and it mustn't hold the first draw.
   *     `core`'s own calls wait there, as they always have;  the program's own start and carry on.
   *   - a function inside another, e.g. a handler:  its own, waiting when it's called.
   *     But a loop's function runs right there:  if that waits, so does what holds it.
   *   - what `canWait` says no to:  javascript's drawings, `create()` and tests, which must answer at once
   *
   * - A getter that waits, and a read of one, by name:  `waitingValues`.
   *   - An action reading one waits for the answer.
   *   - A plain getter over one:  on Solid (`readsThroughSolid`), "not yet" passes through it, so it stays plain;
   *     anywhere else it waits too.
   *   - A drawing never waits:  see `noteDrawing()`.
   * - A read of a property by a name held in a variable, `row's (prop) property`, may be one that waits, a link:
   *   an action (not a getter, a drawing or an inline function) waits for its answer (`readsNamedProperty()`).
   */
  findWaiting(
    files: P.ASTNode[][],
    scope: P.Scope | undefined,
    how: {
      /** May this function wait? */
      canWait: (name: string | undefined, isGetter: boolean) => boolean
      /** Does this call of `core` wait, given what's known so far? */
      coreCallWaits: (call: P.ASTScopedMethodInvocation) => boolean
      /** Does "not yet" pass through a plain getter over a value that waits? */
      readsThroughSolid: boolean
      /** The language of the code files a native call reaches:  it waits if its function there does (`P.ASTNativeCall`). */
      nativeLanguage?: P.NativeLanguage
      /**
       * Does every action and handler wait, so it can be held between its lines?  A debugging build's, see `P.DebugSteps`.
       * - Getters, drawings, `create()` and tests still answer at once:  `canWait` says so.
       */
      actionsWait?: boolean
    }
  ): void {
    this.hasFoundWaiting = true
    this.noteImportedWaiting(scope)
    const named = new Map<P.ASTMethodDefinition, string | undefined>()
    const getters = new Set<P.ASTMethodDefinition>()
    forEachNode(files, (node) => {
      for (const drawn of this.drawnFunctionsOf(node)) named.set(drawn, DRAWN_FUNCTION_NAME)
      if (node instanceof P.ASTPropertyDefinition && node.method) named.set(node.method, node.property.value)
      else if (node instanceof P.ASTPropertyDefinition && node.get) {
        named.set(node.get, node.property.value)
        getters.add(node.get)
      } else if (node instanceof P.ASTStaticMethod) named.set(node.method, node.name)
      else if (node instanceof P.ASTMethodDefinition && !named.has(node)) named.set(node, node.methodName)
      else if (isCoreCall(node) && (node as P.ASTMethodInvocation).methodName === "on") this.noteListener(node)
    })
    // reading a field that follows an address waits, on Solid;  anywhere else a place can't be read yet
    if (how.readsThroughSolid) {
      forEachNode(files, (node) => {
        if (node instanceof P.ASTReactiveProperty && node.linksTo) this.waitingValues.add(node.property.value)
      })
      this.noteLinkedElsewhere(scope)
    }
    const allowed = new Map<P.ASTMethodDefinition, boolean>()
    for (const [method, name] of named) {
      method.waiting = false
      allowed.set(method, how.canWait(name, getters.has(method)))
    }
    const callWaits = (node: P.ASTNode) => {
      if (!(node instanceof P.ASTMethodInvocation)) return false
      if (node instanceof P.ASTNativeCall) return !!node.waitsIn[how.nativeLanguage ?? "js"]
      if (isCoreCall(node)) return how.coreCallWaits(node as P.ASTScopedMethodInvocation)
      return this.waitingNames.has(node.methodName)
    }
    const mark = (method: P.ASTMethodDefinition, name: string | undefined) => {
      this.waitingMethods.add(method)
      method.waiting = true
      if (name) this.waitingNames.add(name)
      if (name && getters.has(method)) {
        this.waitedGetters.set(method, name)
        this.waitingValues.add(name)
        if (placeReadOf(method)) this.placeReadGetters.add(name)
      }
    }
    const readWaits = (node: P.ASTNode) => this.readsWaitingValue(node)
    // a property read by a name held in a variable may be one that waits, a link:  only running tells, so an action
    // waits for its answer (epic `data-explorer` I24);  a getter, a drawing and an inline function read it as ever
    const namedReadWaits = (node: P.ASTNode) => how.readsThroughSolid && this.readsNamedProperty(node)
    // a debugging build's:  every action and handler, so each can stop between its lines
    const actions = how.actionsWait ? actionNamesIn(files) : undefined
    const isAction = (method: P.ASTMethodDefinition, name: string | undefined) =>
      !!actions &&
      !getters.has(method) &&
      (!!method.action || (!!name && (actions.has(name) || HANDLER_NAME.test(name))))
    let changed = true
    while (changed) {
      changed = false
      for (const [method, name] of named) {
        if (this.waitingMethods.has(method) || !allowed.get(method)) continue
        const byName = !!name && this.waitingNames.has(name)
        if (byName || method.isAsync || isAction(method, name) || this.callsWaiting(method, callWaits)) {
          mark(method, name)
          changed = true
        } else if (!DRAWING_NAME.test(name ?? "") && this.callsWaiting(method, readWaits)) {
          if (!getters.has(method) || !how.readsThroughSolid) {
            mark(method, name)
            changed = true
          } else if (name && !this.waitingValues.has(name)) {
            this.waitingValues.add(name)
            changed = true
          }
        } else if (
          !getters.has(method) &&
          !method.inline &&
          !DRAWING_NAME.test(name ?? "") &&
          this.callsWaiting(method, namedReadWaits)
        ) {
          mark(method, name)
          changed = true
        }
      }
    }
    const callOrReadWaits = (node: P.ASTNode) => callWaits(node) || readWaits(node) || namedReadWaits(node)
    for (const method of named.keys()) if (method.isAsync) this.noteAwaited(method.body, callOrReadWaits)
    for (const file of files) for (const statement of file) this.noteHeldSteps(statement, callWaits)
    // a `create()` that can't wait (javascript's):  its steps that wait are held as a top level's are,
    // e.g. Solitaire's `when creating it` dealing the cards, so a click during the deal waits its turn
    for (const [method, name] of named) {
      if (name !== "create" || allowed.get(method)) continue
      for (const statement of method.body.statements ?? []) {
        // its last line, a call:  `return this.restartTheGame()` as the tree has it
        const step = statement instanceof P.ASTReturnStatement ? statement.value : statement
        if (step) this.noteHeldSteps(step, callWaits)
      }
    }
    // the top level:  only what `core` itself always waits for, and on Solid an answer read there
    this.noteAwaited(
      files,
      (node) =>
        (isCoreCall(node) && P.CORE_CALLS_THAT_WAIT.has((node as P.ASTMethodInvocation).methodName)) ||
        (how.readsThroughSolid && readWaits(node))
    )
    if (how.readsThroughSolid) {
      this.noteFailing(named, callWaits)
      forEachNode(files, (node) => {
        if (node instanceof P.ASTPropertyDefinition && node.method && DRAWING_NAME.test(node.property.value)) {
          this.noteDrawing(node)
        }
      })
    }
  }

  /** SIDE EFFECT:  notes `statement`, of a file's top level, or those of its group, if it's a call that waits. */
  protected noteHeldSteps(statement: P.ASTNode, callWaits: (node: P.ASTNode) => boolean): void {
    if (statement.constructor === P.ASTStatementGroup) {
      for (const each of (statement as P.ASTStatementGroup).statements ?? []) this.noteHeldSteps(each, callWaits)
    } else if (!isCoreCall(statement) && callWaits(statement)) this.heldSteps.add(statement)
    else if (this.togetherWaits(statement, (run) => run.isAsync)) this.heldSteps.add(statement)
  }

  /**
   * SIDE EFFECT:  notes the `return`s in `statements`, a function's body, that end it (`endingReturns`):
   * - its last line of code, through the groups it's in
   * - when that's an `if` (and its `otherwise`s), each branch's last line, the same way:
   *   after any of them, the function ends
   * - nothing inside a loop or a `try`
   */
  protected noteEndingReturns(statements: P.ASTNode[] | undefined): void {
    const code = linesOf(statements).filter((it) => !(it instanceof P.ASTBlankLine || it instanceof P.ASTComment))
    const last = code.at(-1)
    if (last instanceof P.ASTReturnStatement) this.endingReturns.add(last)
    if (!isBranch(last)) return
    // back from the last branch to its `if`
    for (let index = code.length - 1; index >= 0; index--) {
      const branch = code[index]
      if (!isBranch(branch)) return
      this.noteEndingReturns(branch.statements.statements)
      if (branch instanceof P.ASTIfStatement) return
    }

    /** `nodes`, each plain group (a line with a comment at its end ...) taken apart into its statements. */
    function linesOf(nodes: P.ASTNode[] | undefined): P.ASTNode[] {
      return (nodes ?? []).flatMap((node) =>
        node.constructor === P.ASTStatementGroup ? linesOf((node as P.ASTStatementGroup).statements) : [node]
      )
    }

    /** Is `node` a branch of an `if`:  the `if`, an `otherwise if`, or the last `otherwise`? */
    function isBranch(
      node: P.ASTNode | undefined
    ): node is P.ASTIfStatement | P.ASTElseIfStatement | P.ASTElseStatement {
      return (
        node instanceof P.ASTIfStatement || node instanceof P.ASTElseIfStatement || node instanceof P.ASTElseStatement
      )
    }
  }

  /** Is `node` a read of a value that waits, by name?  Not a type's own value, `Card.Suits`. */
  readsWaitingValue(node: P.ASTNode): boolean {
    // a read of a place in a drawing, as `there are no recipes` compiles to
    if (isCoreCall(node) && (node as P.ASTMethodInvocation).methodName === "waitedValue") return true
    // a property a drawing shows, `{its pick}` of a thing's type:  `core.propertyShown(this, "pick")` reads it
    const shown = shownPropertyOf(node)
    if (shown !== undefined) return this.waitingValues.has(shown)
    if (!(node instanceof P.ASTPropertyExpression) || unwrapped(node.object) instanceof P.ASTTypeExpression)
      return false
    return this.waitingValues.has(node.property.value)
  }

  /**
   * Is `node` a read of a property by a name held in a variable, `row's (prop) property` (`core.propertyNamed()`)?
   * - It may be a value that waits, a link:  only running tells.  In a function that waits it's read with its answer,
   *   `await core.answerNamed(row, prop)` (epic `data-explorer` I24).
   */
  readsNamedProperty(node: P.ASTNode): boolean {
    return isCoreCall(node) && (node as P.ASTMethodInvocation).methodName === PROPERTY_NAMED
  }

  /**
   * SIDE EFFECT:  notes where drawing `definition` reads what waits:
   * - a child value alone:  its own "…", `spotsThatWait`
   * - an attribute of an element inside another:  that element in a spot of its own, `elementsThatWait`
   * - anywhere else, an `if` or the outermost element's attribute:  the whole thing is held, `heldDrawings`
   * - not in a function inside it, a click's handler:  that's its own, and it waits when it's called
   *   - but a loop's is the drawing's, and an if-chain's:  `drawnFunctions`
   * - an if-chain inside markup whose conditions wait:  the chain in a spot of its own, `ifsThatWait`;
   *   its branches, as an element's children
   */
  protected noteDrawing(definition: P.ASTPropertyDefinition): void {
    const isOwnFunction = (node: P.ASTNode) => node instanceof P.ASTMethodDefinition && !this.drawnFunctions.has(node)
    // the first read here that can fail with nothing for when it does:  what the person is told of
    let unhandled: P.ASTNode | undefined
    // the values the whole drawing waits for (`heldDrawings`):  read again inside it, they've answered by then
    const held = new Set<string>()
    const nameOf = (node: P.ASTNode) =>
      node instanceof P.ASTPropertyExpression ? node.property.value : shownPropertyOf(node)
    const reads = (node: unknown, handled: boolean): boolean => {
      if (Array.isArray(node)) return node.some((each) => reads(each, handled))
      if (!(node instanceof P.ASTNode) || isOwnFunction(node) || isStillArrivingCall(node)) return false
      if (this.readsWaitingValue(node)) {
        const isHeld = held.has(nameOf(node) ?? "")
        if (!handled && !unhandled && !isHeld && this.canFail(node)) unhandled = node
        return true
      }
      const inside = handled || handlesFailure(node)
      return Object.entries(node).some(([key, value]) => key !== "match" && reads(value, inside))
    }
    const visit = (node: unknown, handled: boolean): void => {
      if (Array.isArray(node)) return node.forEach((each) => visit(each, handled))
      if (!(node instanceof P.ASTNode) || isOwnFunction(node) || isStillArrivingCall(node)) return
      // held whole:  no element round it to say what shows if it fails, so nothing to tell
      if (this.readsWaitingValue(node)) {
        this.heldDrawings.add(definition)
        const name = nameOf(node)
        if (name) held.add(name)
        return
      }
      const inside = handled || handlesFailure(node)
      if (!(node instanceof P.ASTJSXElement)) {
        for (const [key, value] of Object.entries(node)) if (key !== "match") visit(value, inside)
        return
      }
      visit(node.attrs, inside)
      visitChildren(node, inside)
    }
    const visitChildren = (node: P.ASTJSXElement, handled: boolean): void => {
      for (const child of node.childValues) {
        const chain = child instanceof P.ASTJSXLiveValue ? ifChainOf(child.expression) : undefined
        const inside = handled || handlesFailure(child)
        if (chain && child instanceof P.ASTJSXLiveValue) {
          if (chain.conditions.some((condition) => reads(condition, inside))) {
            this.ifsThatWait.add(child).add(child.expression)
          }
          for (const branch of chain.branches) {
            if (branch instanceof P.ASTJSXElement) visitChildren(branch, inside || handlesFailure(branch))
            else visit(branch, inside)
          }
        } else if (child instanceof P.ASTJSXLiveValue && reads(child.expression, inside)) {
          this.spotsThatWait.add(child).add(child.expression)
        } else if (child instanceof P.ASTJSXElement && reads(child.attrs, inside)) {
          this.elementsThatWait.add(child)
          visitChildren(child, inside)
        } else visit(child, inside)
      }
    }
    visit(definition.method!.body, false)
    if (unhandled) this.noteUnhandledFailure(unhandled)
  }

  /**
   * SIDE EFFECT:  tells the person that a drawing shows `read`, which reads a place, with nothing for when that fails:
   * a "⚠" is all that would show (epic `solid-2-final` P34, the warning `failure-not-handled`).
   * - Once a drawing, at its first such read:  one `<failed>` round them usually settles them all.
   * - Only a read with a spot of its own inside an element (`spotsThatWait`, `elementsThatWait`, `ifsThatWait`):
   *   one that holds the whole drawing (`heldDrawings`) has no element round it to say what shows instead,
   *   and what it read has answered by the time the rest draws:  `if its forecast`, then `{its forecast's timezone}`.
   * - A warning, never a refusal:  the drawing compiles as it is.
   * - `<failed>` in an element round it, or a list's `if that fails:` (its `<failed>`, `failed="..."`), settles it.
   */
  protected noteUnhandledFailure(read: P.ASTNode): void {
    if (read.match) this.notes.push({ match: read.match, kind: "failure not handled" })
  }

  /**
   * Can `node`, a read of a value that waits (`readsWaitingValue()`), fail?
   * - A read of a place in a drawing, `core.waitedValue(...)`:  yes.
   * - A value of the program's own:  if it reads a place, however far off (`failingNames`).
   * - Any other, a library's or a field that follows an address:  yes, as Spell can't see inside it.
   */
  protected canFail(node: P.ASTNode): boolean {
    const name = node instanceof P.ASTPropertyExpression ? node.property.value : shownPropertyOf(node)
    if (name === undefined) return true
    return this.failingNames.has(name) || !this.ownNames.has(name)
  }

  /**
   * SIDE EFFECT:  notes which of the program's functions and values can fail (`failingNames`):
   * each that reads a place, calls one that does, or reads such a value, until nothing changes.
   * - `named`:  every function, by its name, as `findWaiting()` found them.
   * - `callWaits`:  does a call wait?  A call of a function that waits but isn't the program's (a library's) can fail.
   */
  protected noteFailing(
    named: Map<P.ASTMethodDefinition, string | undefined>,
    callWaits: (node: P.ASTNode) => boolean
  ): void {
    for (const name of named.values()) if (name) this.ownNames.add(name)
    const failing = new Set<P.ASTMethodDefinition>()
    const fails = (node: P.ASTNode): boolean => {
      if (node instanceof P.ASTNativeCall) return callWaits(node)
      if (isCoreCall(node)) return failingCoreCallsSet().has((node as P.ASTMethodInvocation).methodName)
      if (node instanceof P.ASTMethodInvocation) {
        const { methodName } = node
        return this.failingNames.has(methodName) || (!this.ownNames.has(methodName) && callWaits(node))
      }
      return this.readsWaitingValue(node) && this.canFail(node)
    }
    let changed = true
    while (changed) {
      changed = false
      for (const [method, name] of named) {
        const waits = this.waitingMethods.has(method) || (!!name && this.waitingValues.has(name))
        if (failing.has(method) || !waits) continue
        if (!this.callsWaiting(method, fails, (callback) => failing.has(callback))) continue
        failing.add(method)
        if (name) this.failingNames.add(name)
        changed = true
      }
    }
  }

  /**
   * SIDE EFFECT:  notes the functions `node` draws with, if it's a drawing's loop (the one it draws each item with)
   * or an if-chain (each condition and branch), and returns them.
   */
  protected drawnFunctionsOf(node: P.ASTNode): P.ASTMethodDefinition[] {
    if (!isCoreCall(node)) return []
    const { methodName, args } = node as P.ASTScopedMethodInvocation
    const given =
      methodName === DRAW_IF
        ? (args.args ?? [])
        : DRAWN_LOOPS.has(methodName)
          ? [args.args?.[1], ...drawnRidersOf(args.args?.[2])]
          : methodName === IS_STILL_ARRIVING
            ? [args.args?.[0]]
            : []
    const functions = given
      .map((arg) => arg && unwrapped(arg))
      .filter((arg): arg is P.ASTMethodDefinition => arg instanceof P.ASTMethodDefinition)
    for (const each of functions) this.drawnFunctions.add(each)
    return functions
  }

  /**
   * `this`'s members `method`, a getter that waits, reads, by name:
   * so the value follows them, even read after its first wait (`core.waitedValue()`'s `follows`).
   * - An inline function's too:  a `where`'s runs after the wait, `every recipe where its title includes the search`.
   * - Not a function of its own:  nothing says it runs.
   */
  ownReadsOf(method: P.ASTMethodDefinition): P.ASTPropertyExpression[] {
    const found = new Map<string, P.ASTPropertyExpression>()
    const visit = (node: unknown): void => {
      if (Array.isArray(node)) return node.forEach(visit)
      if (!(node instanceof P.ASTNode) || (node instanceof P.ASTMethodDefinition && !node.inline)) return
      if (node instanceof P.ASTPropertyExpression && !this.readsWaitingValue(node)) {
        // `its how many`, in a getter, is a variable named `this`:  the same thing read
        const object = unwrapped(node.object)
        const isOwn =
          object instanceof P.ASTSelfLiteral || (object instanceof P.ASTVariableExpression && object.name === "this")
        if (isOwn) found.set(node.property.value, node)
      }
      for (const [key, value] of Object.entries(node)) if (key !== "match") visit(value)
    }
    visit(method.body)
    return [...found.values()]
  }

  /** Does a handler of event `eventName`, dashed, wait?  A thing's `on_hit`, by name, or a listener of the program's. */
  eventWaits(eventName: string): boolean {
    if (this.waitingNames.has(`on_${eventName.replace(/-/g, "_")}`)) return true
    return !!this.listeners.get(eventName)?.some((listener) => this.waitingMethods.has(listener))
  }

  /** SIDE EFFECT:  notes the function `on(...)`, `node`, listens with -- see `listeners`. */
  protected noteListener(node: P.ASTNode): void {
    const [event, listener] = (node as P.ASTScopedMethodInvocation).args.args ?? []
    const eventName = event && quotedText(event)
    if (!eventName || !(listener instanceof P.ASTMethodDefinition)) return
    this.listeners.set(eventName, [...(this.listeners.get(eventName) ?? []), listener])
  }

  /**
   * SIDE EFFECT:  notes each field another of the project's files declares that follows an address (epic `data` P29):
   * a page's file reading `the first item of its authors`,
   * a field of the API file's, `its "authors" is a list of authors`.
   * - From the declaring line's own tree:  the types' records don't say it.
   */
  protected noteLinkedElsewhere(scope: P.Scope | undefined): void {
    const seen = new Set<P.TypeScope>()
    for (let layer = scope; layer; layer = layer.parentScope) {
      if (!(layer instanceof P.ProjectScope || layer instanceof P.FileScope)) continue
      for (const type of layer.types?.get() ?? []) {
        if (seen.has(type) || !type.savedPlace()) continue
        seen.add(type)
        for (const variable of type.variables?.get() ?? []) {
          for (const name of linkedFieldsOf(variable.declaredBy?.current.AST)) this.waitingValues.add(name)
        }
      }
    }
  }

  /** SIDE EFFECT:  notes what the project IMPORTS that waits, from its declarations:  Klondike's `turn face up`, from Cards. */
  protected noteImportedWaiting(scope: P.Scope | undefined): void {
    const imports = scope?.parentScope
    if (!(imports instanceof P.ImportScope)) return
    const methods = [...imports.methods.get(), ...imports.types.get().flatMap((type) => type.methods.get())]
    for (const method of methods) if (method.waits) this.waitingNames.add(method.name)
  }

  /** Does `method`'s own body call a function that waits?  Not counting a function inside it, which is its own. */
  protected callsWaiting(
    method: P.ASTMethodDefinition,
    callWaits: (node: P.ASTNode) => boolean,
    isWaiting = (callback: P.ASTMethodDefinition) => this.waitingMethods.has(callback)
  ): boolean {
    let found = false
    const visit = (node: unknown) => {
      if (found || node === undefined) return
      if (Array.isArray(node)) return node.forEach(visit)
      if (!(node instanceof P.ASTNode)) return
      // a function inside it is its own, e.g. a click's handler:  it waits when it's called, not now
      if (node instanceof P.ASTMethodDefinition && node !== method) return
      // ...but a loop runs its function right there, and a `where` its condition
      if (callWaits(node) || this.functionWaits(node, isWaiting) || this.togetherWaits(node, isWaiting)) {
        found = true
        return
      }
      for (const [key, value] of Object.entries(node)) if (key !== "match") visit(value)
    }
    visit(method.body)
    return found
  }

  /**
   * Is `node` one of `core`'s loops, a `where` (`filter`, `itemWhere`), or a sort (`sortedBy`), whose function `waits`
   * says yes to?
   */
  protected functionWaits(node: P.ASTNode, waits: (callback: P.ASTMethodDefinition) => boolean): boolean {
    if (!isCoreCall(node)) return false
    const { methodName, args } = node as P.ASTScopedMethodInvocation
    if (!P.CORE_LOOPS.has(methodName) && !IN_TURN_TWINNED.has(methodName)) return false
    const arg = args.args?.[1]
    const callback = arg && unwrapped(arg)
    return callback instanceof P.ASTMethodDefinition && waits(callback)
  }

  /** Is `node` `at the same time:`, or its loop, with a function that `waits` says yes to? */
  togetherWaits(node: P.ASTNode, waits: (run: P.ASTMethodDefinition) => boolean): boolean {
    if (!isCoreCall(node)) return false
    const { methodName, args } = node as P.ASTScopedMethodInvocation
    if (!P.CORE_TOGETHER.has(methodName)) return false
    return !!args.args?.some((arg) => {
      const run = unwrapped(arg)
      return run instanceof P.ASTMethodDefinition && waits(run)
    })
  }

  /** Is `node` a loop or a `where` to run one by one?  Its function waits. */
  waitsInTurn(node: P.ASTNode): boolean {
    return this.functionWaits(node, (callback) => callback.isAsync)
  }

  /**
   * SIDE EFFECT:  notes each call in `body` to write `await`, not in a function inside it:
   * - what `callWaits` says, except what's already said `wait for`
   * - a loop or a `where` whose function waits
   */
  protected noteAwaited(body: unknown, callWaits: (node: P.ASTNode) => boolean): void {
    const visit = (node: unknown, saidAwait = false) => {
      if (Array.isArray(node)) return node.forEach((item) => visit(item))
      if (!(node instanceof P.ASTNode) || node instanceof P.ASTMethodDefinition) return
      if (node instanceof P.ASTAwaitExpression) return visit(unwrapped(node.expression), true)
      const waits = callWaits(node) || this.waitsInTurn(node) || this.togetherWaits(node, (run) => run.isAsync)
      if (!saidAwait && waits && !this.heldSteps.has(node)) this.awaited.add(node)
      for (const [key, value] of Object.entries(node)) if (key !== "match") visit(value)
    }
    visit(body)
  }

  /**
   * What `files`' statements say, and the import layer above `scope`, if any -- see the class docs.
   * - And what `scope`'s project says of its types, from their records.
   *   - For ONE file written alone (the editor's view of a file, `JSWriter.writeMatch()`):
   *     a type another of its files declares is known as an imported one is.
   */
  static of(files: P.ASTNode[][], scope?: P.Scope): WriterProject {
    const project = new WriterProject()
    const projectLayers: P.Scope[] = []
    let imports: P.ImportScope | undefined
    for (let layer = scope; layer; layer = layer.parentScope) {
      if (layer instanceof P.ImportScope) {
        imports = layer
        project.noteTypes(layer)
      } else if (layer instanceof P.ProjectScope || layer instanceof P.FileScope) projectLayers.push(layer)
      else if (layer instanceof P.RootScope) project.noteBuiltInTypes(layer)
    }
    const classes = new Map<string, P.ASTClassDeclaration>()
    // a loop's function:  its body runs again for the next item, so its end isn't where anything ends
    const loopFunctions = new WeakSet<P.ASTNode>()
    for (const statements of files) {
      for (const statement of statements) {
        forEachNode(statement, (node) => {
          if (isCoreCall(node) && P.CORE_LOOPS.has((node as P.ASTScopedMethodInvocation).methodName)) {
            const callback = (node as P.ASTScopedMethodInvocation).args.args?.[1]
            if (callback) loopFunctions.add(unwrapped(callback))
          } else if (node instanceof P.ASTMethodDefinition && !loopFunctions.has(node)) {
            project.noteEndingReturns(node.body.statements)
          }
          if (node instanceof P.ASTClassDeclaration) classes.set(node.type.name, node)
          else if (node instanceof P.ASTAssignmentStatement && !node.isNewVariable) {
            if (node.thing instanceof P.ASTVariableExpression) project.reassigned.add(node.thing.name)
          } else if (node instanceof P.ASTDestructuredAssignment && !node.isNewVariable) {
            for (const variable of node.variables) project.reassigned.add(variable.name)
          }
        })
      }
    }
    for (const [name, declaration] of classes) {
      if (declaration.superType?.name !== name) continue
      project.importedBases.set(name, WriterProject.importedBaseName(name, imports?.origins.get(name) ?? ""))
    }
    for (const layer of projectLayers) project.noteTypes(layer, classes)
    for (const statements of files) project.moveMembers(statements, classes)
    for (const declaration of classes.values()) project.noteClass(declaration, classes)
    project.noteGivenValues(files, { methods: [] })
    project.noteUndeclared(classes)
    for (const statements of files) project.noteModuleValues(statements)
    return project
  }

  /**
   * The name imported class `name`, from project `origin`, is imported by in a project that makes its own `name`
   * (`importedBases`):  the project's last word, then the class's, e.g. `CardsCard` for `@spell/library/cards`'s `Card`.
   * - The same in every language we write:  a type's case, no dashes.
   */
  static importedBaseName(name: string, origin: string): string {
    const project = origin.slice(origin.lastIndexOf("/") + 1)
    const words = project.split(/[^A-Za-z0-9]+/).filter(Boolean)
    return `${words.map((word) => word[0]!.toUpperCase() + word.slice(1)).join("")}${name}`
  }

  /**
   * Does the built-in class `typeName` comes from have member `name`, e.g. `id` for `Person`, from `Thing`?
   * - Walks up to the first built-in class:  `Person` => `Thing`, `Pile` => `List`.
   * - `name` as compiled code names it:  a built-in template's property said in another language is its
   *   class's own, `direction` for Spanish's `dirección` (epic `language` T74).
   */
  isBuiltInMember(typeName: string, name: string): boolean {
    for (let type: string | undefined = typeName; type; type = this.superTypes.get(type)) {
      const builtIn = this.builtInTypes.get(type)
      if (!builtIn) continue
      if (builtIn.getMember(name)) return true
      return builtIn.chain().some((each) => each.variables.get().some((variable) => variable.output === name))
    }
    return false
  }

  /** Does a class ABOVE class `typeName` declare member `name`, e.g. a card's `color` getter, above a joker? */
  isInherited(typeName: string, name: string): boolean {
    for (let type = this.superTypes.get(typeName); type; type = this.superTypes.get(type)) {
      if (this.members.get(type)?.has(name)) return true
    }
    return false
  }

  /** Class `typeName`'s property `name`, its own or a super-type's -- `undefined` if it has none. */
  propertyOf(typeName: string | undefined, name: string): P.ASTReactiveProperty | undefined {
    for (let type = typeName; type; type = this.superTypes.get(type)) {
      const property = this.properties.get(type)?.get(name)
      if (property) return property
    }
    return undefined
  }

  /** Is class `typeName` a spell `List`, or one of its sub-classes, e.g. `Pile`, `Tableau`? */
  isListClass(typeName: string | undefined): boolean {
    return WriterProject.LIST_CLASSES.some((list) => this.isSubclassOf(typeName, list))
  }

  /** Spell's built-in list classes:  `List`, and `ViewableList`, a list drawn as its own element. */
  static LIST_CLASSES = ["List", "ViewableList"]

  /** Is class `typeName` class `ancestor`, or below it, e.g. a `DiscardPile` a `Pile`? */
  isSubclassOf(typeName: string | undefined, ancestor: string): boolean {
    for (let type = typeName; type; type = this.superTypes.get(type)) {
      if (type === ancestor) return true
    }
    return false
  }

  /** Class `typeName`'s getter `name`, its own or a super-type's -- `undefined` if it has none. */
  getterOf(typeName: string | undefined, name: string): P.ASTMethodDefinition | undefined {
    for (let type = typeName; type; type = this.superTypes.get(type)) {
      const getter = this.getterMethods.get(type)?.get(name)
      if (getter) return getter
    }
    return undefined
  }

  /** Class `typeName`'s method `name`, its own or a super-type's -- `undefined` if it has none. */
  methodOf(typeName: string | undefined, name: string): P.ASTMethodDefinition | undefined {
    for (let type = typeName; type; type = this.superTypes.get(type)) {
      const method = this.ownMethods.get(type)?.get(name)
      if (method) return method
    }
    return undefined
  }

  /**
   * The Spell UI element class `typeName` draws as, its own or a super-type's, e.g. `ui-tree` for a netlist column --
   * `undefined` for a view drawn as its own element.
   * - As the core reads it, `core.uiElementOf()`:  a sub-class inherits it.
   */
  uiElementOf(typeName: string | undefined): string | undefined {
    for (let type = typeName; type; type = this.superTypes.get(type)) {
      const tag = this.uiElements.get(type)
      if (tag) return tag
    }
    return undefined
  }

  /** Is `typeName` a class the project declares or imports, e.g. `Tableau`? */
  isClass(typeName: string): boolean {
    return this.members.has(typeName) || this.importedMembers.has(typeName)
  }

  /** SIDE EFFECT:  notes each variable `statements` set at the top of a file, in `moduleValues`.  Looks inside groups. */
  private noteModuleValues(statements: P.ASTNode[]) {
    for (const statement of statements) {
      if (statement instanceof P.ASTStatementGroup && !(statement instanceof P.ASTTryCatchBlock)) {
        this.noteModuleValues(statement.statements ?? [])
      } else if (statement instanceof P.ASTAssignmentStatement && statement.isNewVariable) {
        if (statement.thing instanceof P.ASTVariableExpression)
          this.moduleValues.set(statement.thing.name, statement.value)
      }
    }
  }

  /** Class `typeName`'s item type, its own or a super-type's, e.g. `Card` for a `Tableau`, which is a `Pile`. */
  itemTypeOf(typeName: string | undefined): string | undefined {
    for (let type = typeName; type; type = this.superTypes.get(type)) {
      const itemType = this.itemTypes.get(type)
      if (itemType) return itemType
    }
    return undefined
  }

  /**
   * The list `oneOf` names, if it's one we hoist, e.g. `Card.Ranks` -- see `lists`.
   * - Or read when set, `() => Deck.Suits`:  for a list on a class further down.
   */
  listFor(oneOf: P.ASTExpression | undefined): TSList | undefined {
    const list = oneOf && listNamedBy(oneOf)
    if (!(list instanceof P.ASTPropertyExpression) || !(list.object instanceof P.ASTTypeExpression)) return undefined
    return this.lists.get(`${list.object.name}.${list.property.value}`)
  }

  ////////////////
  // ## Working it out
  ////////////////

  /** SIDE EFFECT:  notes each built-in runtime class's type in `root`, in `builtInTypes`. */
  private noteBuiltInTypes(root: P.RootScope) {
    for (const [datatype, className] of Object.entries(P.BUILT_IN_CLASS_NAMES)) {
      const type = root.types.get(datatype, "LOCAL_ONLY")
      if (type) this.builtInTypes.set(className, type)
    }
  }

  /**
   * SIDE EFFECT:  `superType` is what `typeName` is made from.
   * - NEVER one that closes a loop:  `app is an app`, which won't compile, is still written.  Every walk up `superTypes` ends
   *   only because there's none, so one such type would hang the compiler.
   */
  private noteSuperType(typeName: string, superType: string): void {
    for (let type: string | undefined = superType; type; type = this.superTypes.get(type)) {
      if (type === typeName) return
    }
    this.superTypes.set(typeName, superType)
  }

  /**
   * SIDE EFFECT:  notes what the types `layer` declares say they have.
   * - Each type NOT in `written` (the classes the files declare), and not noted already, is noted as imported:
   *   its members in `importedMembers`, its super-type in `superTypes`.
   * - The kind of a property's values in `propertyKinds` instead:  it has no class.
   */
  private noteTypes(layer: P.Scope, written = new Map<string, P.ASTClassDeclaration>()) {
    for (const type of layer.types?.get() ?? []) {
      // a property's kind, e.g. `CardSuit`:  no class, only its list -- see `propertyKinds`
      const { valueKind } = type
      if (valueKind?.property) {
        this.propertyKinds.set(type.name, `${valueKind.listOn}.${valueKind.listName}`)
        continue
      }
      const members = new Set<string>()
      for (const method of type.methods?.get() ?? []) members.add(method.name)
      for (const variable of type.variables?.get() ?? []) {
        members.add(variable.name)
        if (variable.exclusive) this.owners.add(`${type.name}.${variable.name}`)
      }
      if (written.has(type.name) || this.importedMembers.has(type.name)) continue
      this.importedMembers.set(type.name, members)
      if (type.superType) this.noteSuperType(type.name, type.superType)
    }
  }

  /**
   * SIDE EFFECT:  notes each member in `statements` written outside a class in `classes`,
   * and the comments right above it, into `movedMembers` and `moved`.
   * - Looks inside groups, never inside a class or a method.
   *   - The comments right above a group go with its first member:
   *     e.g. `a card belongs to one pile`'s docstring and `SPELL: DECLARES` above its two members,
   *     so the declaration's code is still found below it (`SP.SpellDeclarations.split()`).
   */
  private moveMembers(
    statements: P.ASTNode[],
    classes: Map<string, P.ASTClassDeclaration>,
    above: Array<P.ASTComment | P.ASTBlankLine> = []
  ) {
    let comments: Array<P.ASTComment | P.ASTBlankLine> = [...above]
    for (const statement of statements) {
      if (statement instanceof P.ASTComment) {
        comments.push(statement)
        continue
      }
      if (statement instanceof P.ASTBlankLine) {
        comments = []
        continue
      }
      const member = statement instanceof P.ASTPatchedMember ? statement.member : statement
      if (member instanceof P.ASTClassMember && classes.has(member.typeName)) {
        const moved = this.movedMembers.get(member.typeName) ?? []
        if (moved.length) moved.push(new P.ASTBlankLine(member.match))
        moved.push(...comments, member)
        this.movedMembers.set(member.typeName, moved)
        for (const comment of comments) this.moved.add(comment)
        this.moved.add(statement)
      } else if (statement instanceof P.ASTStatementGroup && statement.statements) {
        this.moveMembers(statement.statements, classes, comments)
      }
      comments = []
    }
  }

  /** SIDE EFFECT:  notes `declaration`'s item type, and the lists its properties' values come from. */
  private noteClass(declaration: P.ASTClassDeclaration, classes: Map<string, P.ASTClassDeclaration>) {
    if (declaration.superType) this.noteSuperType(declaration.type.name, declaration.superType.name)
    const members = [...(declaration.members ?? []), ...(this.movedMembers.get(declaration.type.name) ?? [])]
    for (const member of members) {
      if (member instanceof P.ASTStaticDefinition && isListLiteral(member.value)) {
        this.staticLists.add(`${declaration.type.name}.${member.name}`)
      }
      if (member instanceof P.ASTStaticDefinition && member.name === "uiElement") {
        // `CreateType` writes its tag quoted, as code:  `"ui-tree"`
        const { value } = member
        if (value instanceof P.ASTStringLiteral)
          this.uiElements.set(declaration.type.name, value.value.replace(/^"|"$/g, ""))
      }
      if (member instanceof P.ASTStaticDefinition && member.name === "instanceType") {
        if (member.value instanceof P.ASTTypeExpression) this.itemTypes.set(declaration.type.name, member.value.name)
      }
      // read when made, for an item class further down:  `static get instanceType() { return Card }`
      if (member instanceof P.ASTStaticMethod && member.getter && member.name === "instanceType") {
        const returned = listNamedBy(member.method)
        if (returned instanceof P.ASTTypeExpression) this.itemTypes.set(declaration.type.name, returned.name)
      }
      if (member instanceof P.ASTPropertyDefinition && member.get) {
        const getters = this.getterMethods.get(declaration.type.name) ?? new Map()
        this.getterMethods.set(declaration.type.name, getters.set(member.property.value, member.get))
      }
      if (member instanceof P.ASTPropertyDefinition && member.method) {
        const methods = this.ownMethods.get(declaration.type.name) ?? new Map()
        this.ownMethods.set(declaration.type.name, methods.set(member.property.value, member.method))
      }
      if (!(member instanceof P.ASTReactiveProperty)) continue
      const own = this.properties.get(declaration.type.name) ?? new Map()
      this.properties.set(declaration.type.name, own.set(member.property.value, member))
      const oneOf = member.check?.properties?.find(
        (property): property is P.ASTObjectLiteralProperty =>
          property instanceof P.ASTObjectLiteralProperty && property.property.value === "oneOf"
      )?.value
      this.noteList(oneOf, member, classes)
    }
  }

  /** SIDE EFFECT:  notes in `undeclared` what each class gets for TypeScript only -- see there. */
  private noteUndeclared(classes: Map<string, P.ASTClassDeclaration>) {
    // what each class declares itself, by name:  its properties, getters and methods
    const declared = this.members
    // each method name, and the classes defining it
    const definedBy = new Map<string, Array<{ type: string; method: P.ASTMethodDefinition }>>()
    for (const [type, declaration] of classes) {
      const names = new Set<string>()
      for (const member of [...(declaration.members ?? []), ...(this.movedMembers.get(type) ?? [])]) {
        if (!(member instanceof P.ASTReactiveProperty || member instanceof P.ASTPropertyDefinition)) continue
        names.add(member.property.value)
        if (member instanceof P.ASTPropertyDefinition && member.method) {
          const defining = definedBy.get(member.property.value) ?? []
          definedBy.set(member.property.value, [...defining, { type, method: member.method }])
        }
      }
      declared.set(type, names)
    }
    for (const [type, members] of this.importedMembers) declared.set(type, new Set(members))
    // a class's chain:  itself and the classes above it, ours, then an imported one, e.g. `Tableau`, `Pile`
    const chainOf = (type: string) => {
      const chain: string[] = []
      for (let it: string | undefined = type; it && declared.has(it); it = this.superTypes.get(it)) chain.push(it)
      return chain
    }
    const shared = (types: string[]) =>
      chainOf(types[0]!).find((it) => types.every((type) => chainOf(type).includes(it)))
    const isDeclaredAbove = (type: string, name: string) =>
      chainOf(type).some((it) => declared.get(it)?.has(name)) || this.isBuiltInMember(type, name)
    const add = (type: string, undeclared: TSUndeclared) => {
      this.undeclared.set(type, [...(this.undeclared.get(type) ?? []), undeclared])
      declared.get(type)!.add(undeclared.name)
    }

    // values given when one is made:  `new Foundation({ symbol: "♣️" })`
    for (const [name, given] of this.givenValues) {
      const made = new Set(given.flatMap((it) => (it.made && classes.has(it.made) ? [it.made] : [])))
      const type = made.size ? shared([...made]) : undefined
      if (type && !isDeclaredAbove(type, name)) add(type, { name, isValue: true })
    }

    // a method two or more classes define, which the class they share doesn't
    for (const [name, defining] of definedBy) {
      if (defining.length < 2) continue
      const type = shared(defining.map((it) => it.type))
      if (type && !isDeclaredAbove(type, name)) add(type, { name, method: defining[0]!.method, definitions: defining })
    }
  }

  /**
   * SIDE EFFECT:  notes in `givenValues` each value `node`, and everything under it, gives a member,
   * with `where` it's given:  in which class, inside which methods.
   */
  private noteGivenValues(node: unknown, where: ProgramPlace) {
    if (Array.isArray(node)) {
      for (const item of node) this.noteGivenValues(item, where)
      return
    }
    if (!(node instanceof P.ASTNode)) return
    this.noteEvent(node, where)
    if (node instanceof P.ASTClassDeclaration) where = { ...where, typeName: node.type.name }
    else if (node instanceof P.ASTClassMember) where = { ...where, typeName: node.typeName }
    else if (node instanceof P.ASTMethodDefinition) where = { ...where, methods: [...where.methods, node] }
    else if (node instanceof P.ASTNewInstanceExpression) {
      for (const property of node.props?.properties ?? []) {
        if (!(property instanceof P.ASTObjectLiteralProperty) || !property.value) continue
        this.noteGiven(property.property.value, { value: property.value, made: node.type.name, where })
      }
    } else if (node instanceof P.ASTAssignmentStatement && node.thing instanceof P.ASTPropertyExpression) {
      const { object, property } = node.thing
      this.noteGiven(property.value, { value: node.value, object, where })
    }
    for (const [key, value] of Object.entries(node)) {
      if (key !== "match") this.noteGivenValues(value, where)
    }
  }

  /** SIDE EFFECT:  notes what `node` says of an event:  in `handledEvents`, `declaredEvents` or `sentEvents`. */
  private noteEvent(node: P.ASTNode, where: ProgramPlace) {
    if (node instanceof P.ASTTypeDescription && node.describes === "event") {
      const params = (node.description.params ?? {}) as Record<string, string>
      this.declaredEvents.set(eventKey(node.name), { ...this.declaredEvents.get(eventKey(node.name)), ...params })
    } else if (node instanceof P.ASTMethodDefinition && node.args?.[0]?.handles) {
      this.noteHandler(node, node.args[0].handles, where)
    } else if (isCoreCall(node)) {
      const { methodName, args } = node as P.ASTScopedMethodInvocation
      if (methodName !== "send" && methodName !== "trigger") return
      const [name, props] = methodName === "send" ? (args.args ?? []).slice(1) : (args.args ?? [])
      this.noteSent(name, props, where)
    }
  }

  /** SIDE EFFECT:  notes handler `method` of the event `handles` says, and what it says comes with it. */
  private noteHandler(method: P.ASTMethodDefinition, handles: P.HandledEvent, where: ProgramPlace) {
    const key = eventKey(handles.event)
    const handlers: EventHandlers = this.handledEvents.get(key) ?? { properties: [], fields: new Map() }
    this.handledEvents.set(key, handlers)
    if (handles.changedProperty && where.typeName) {
      handlers.properties.push({ typeName: where.typeName, name: handles.changedProperty })
    }
    const [first] = (method.body.statements ?? []).filter((it) => !(it instanceof P.ASTBlankLine))
    if (!(first instanceof P.ASTDestructuredAssignment)) return
    for (const variable of first.variables) {
      handlers.fields.set(variable.name, variable.datatype ?? variable.variable?.datatype)
    }
  }

  /** SIDE EFFECT:  notes what a `send` or `trigger` of event `name` gives each of `props`' fields. */
  private noteSent(name: P.ASTExpression | undefined, props: P.ASTExpression | undefined, where: ProgramPlace) {
    const text = textValue(name)
    if (text === undefined) return
    const key = eventKey(text)
    const fields = this.sentEvents.get(key) ?? new Map<string, GivenValue[]>()
    this.sentEvents.set(key, fields)
    const literal = props && unwrapped(props)
    if (!(literal instanceof P.ASTObjectLiteral)) return
    for (const property of literal.properties) {
      if (!(property instanceof P.ASTObjectLiteralProperty)) continue
      const field = property.property.value
      const value = property.value ?? new P.ASTVariableExpression(property.match, { name: field })
      fields.set(field, [...(fields.get(field) ?? []), { value, where }])
    }
  }

  /** SIDE EFFECT:  notes `given`, a value the program gives member `name`, in `givenValues`. */
  private noteGiven(name: string, given: GivenValue) {
    this.givenValues.set(name, [...(this.givenValues.get(name) ?? []), given])
  }

  /**
   * SIDE EFFECT:  notes the list `oneOf` names in `lists`, if it's a list of values on a class of ours,
   * e.g. `Card.Ranks`, `static Ranks = ['ace', 2, ...]` -- named for `property`, the first that uses it.
   */
  private noteList(
    oneOf: P.ASTExpression | undefined,
    property: P.ASTReactiveProperty,
    classes: Map<string, P.ASTClassDeclaration>
  ) {
    const list = oneOf && listNamedBy(oneOf)
    if (!(list instanceof P.ASTPropertyExpression) || !(list.object instanceof P.ASTTypeExpression)) return
    const owner = list.object.name
    const key = `${owner}.${list.property.value}`
    if (this.lists.has(key)) return
    const ownerMembers = [...(classes.get(owner)?.members ?? []), ...(this.movedMembers.get(owner) ?? [])]
    const definition = ownerMembers.find(
      (member): member is P.ASTStaticDefinition =>
        member instanceof P.ASTStaticDefinition && member.name === list.property.value
    )
    if (!definition || !isListLiteral(definition.value)) return

    const taken = new Set([...classes.keys(), ...[...this.lists.values()].map((it) => it.type)])
    // read where it lives, in its class:  `Card.Directions` (Owen, epic page `outline-spell`, P26)
    const constant = `${owner}.${definition.name}`
    const type = typeCaseOf(property.property.value)
    const hoisted = { definition, owner, constant, type: taken.has(type) ? undefined : type }
    this.lists.set(key, hoisted)
    if (classes.has(type)) this.valueKinds.set(type, hoisted)
  }
}

/**
 * A list a property's values come from, typed where it lives, in its class:
 * ```
 * export type Rank = (typeof Card.Ranks)[number]
 * export class Card extends Thing {
 *   static Ranks = ["ace", 2, ...] as const
 *   @prop({ oneOf: () => Card.Ranks })
 * ```
 * - `oneOf` is read when a value is set:  a decorator's arguments run while its class is being made,
 *   so `@prop({ oneOf: Card.Ranks })` couldn't read `Card` yet.
 * - It was a constant above the class, `const RANKS`, until epic page `outline-spell` P26:
 *   Owen, "`DIRECTIONS` should only be defined as Card.Directions".
 */
export type TSList = {
  /** Its `static` in its class, e.g. `static Ranks = [...]`:  its values. */
  definition: P.ASTStaticDefinition
  /** The class it's in, e.g. `Card`. */
  owner: string
  /** Where it's read, e.g. `Card.Ranks`, in spell's names:  a writer names it its way, `TSWriter.listRef()`. */
  constant: string
  /** The type of one of its values, e.g. `Rank`;  none if that name's taken:  `(typeof Card.Ranks)[number]` instead. */
  type: string | undefined
}

/**
 * A member a class gets for TypeScript only:  see `WriterProject.undeclared`.  The javascript doesn't change.
 * - A value given when one is made:  `declare symbol: string` in its class.
 * - A method:  merged in after its class, `export interface Pile { canPickUpCard(card: Card): boolean }`.
 *   A `declare` property would clash with the classes below that define it as a method.
 */
export type TSUndeclared = {
  /** Its name, spell's. */
  name: string
  /** A value given when one is made:  typed by every value the program gives it -- see `WriterProject.givenValues`. */
  isValue?: boolean
  /** For a method:  one class's definition of it, typing its parameters. */
  method?: P.ASTMethodDefinition
  /** For a method:  each class defining it, with its definition there.  What they all return types it (Q54). */
  definitions?: Array<{ type: string; method: P.ASTMethodDefinition }>
}

/** What a program's handlers of one event say -- see `WriterProject.handledEvents`. */
export type EventHandlers = {
  /** For a property's change, `score-change`:  each class and property it's the change of. */
  properties: Array<{ typeName: string; name: string }>
  /** Each field a handler takes, `with a card`, and its datatype, if it says. */
  fields: Map<string, P.Datatype | RegExpConstructor | undefined>
}

/**
 * A value the program gives a member -- see `WriterProject.givenValues`.
 * - Given when one is made:  `a new stock-pile with name = "stock"`.
 * - Set on one:  `set the name of the pile to ...`.
 */
export type GivenValue = {
  /** The value given, e.g. `"stock"`. */
  value: P.ASTExpression
  /** Given when one is made:  the class made, e.g. `StockPile`. */
  made?: string
  /** Set on one:  what it's set on, e.g. `the pile`. */
  object?: P.ASTExpression
  /** Where it's given:  so the writer can tell what `object` and `value` are. */
  where: ProgramPlace
}

/** Where in a program something is:  in which class's members, if any, and inside which methods. */
export type ProgramPlace = {
  /** The class whose member it's in, e.g. `Tableau`:  what `this` is there. */
  typeName?: string
  /** The methods it's inside, outermost first:  their parameters are known there. */
  methods: P.ASTMethodDefinition[]
}

////////////////
// ## Helpers
////////////////

/**
 * Call `callback` for `node` and every AST node under it:  its fields, and arrays of them.
 * - Skips `match`, and anything that isn't an AST node, e.g. a scope record (`ASTVariableExpression.variable`).
 */
/** `node`'s text, when it's text written out:  a quoted name, e.g. an event's. */
/**
 * A drawing's name:  `draw`, a slot's `drawFront`, a list's `draw_each_item`.
 * - NOT an action that says draw:  `to draw a card` is `draw_card`, and may wait.
 */
/** `core`'s calls that draw a list, handed the function that draws each item. */
const DRAWN_LOOPS = new Set(["drawEach", "drawRead"])

/**
 * A read's riders that draw (`core.drawRead()`'s `ReadRiders`):  what goes around its items (a table, its head
 * reading the page's things), around it all, and what shows while it waits, when there are none, when it fails.
 */
const DRAWN_RIDERS = new Set(["items", "whole", "waiting", "none", "failed"])

/** The functions of `riders`, a read's riders (an object literal), that draw:  `DRAWN_RIDERS`'. */
function drawnRidersOf(riders: P.ASTNode | undefined): P.ASTNode[] {
  if (!(riders instanceof P.ASTObjectLiteral)) return []
  return riders.properties.flatMap((property) =>
    property instanceof P.ASTObjectLiteralProperty && DRAWN_RIDERS.has(property.property.value) && property.value
      ? [property.value]
      : []
  )
}

/** `core`'s calls that wait, but never fail:  its pause, its questions to the person, and a recording. */
const NEVER_FAILING_WAITS = new Set([
  "pauseFor",
  "alert",
  "warn",
  "confirm",
  "prompt",
  "choose",
  "chooseColor",
  "recordFromMicrophone"
])

/**
 * `core`'s calls that wait and can FAIL:  each reads or writes a place (`P.CORE_CALLS_THAT_WAIT`, but its pause and its
 * questions to the person, `NEVER_FAILING_WAITS`), and a drawing's read of a place, `waitedValue` -- see
 * `WriterProject.noteFailing()`.
 */
let failingCoreCalls: Set<string> | undefined
/** Made on first use:  `P` isn't whole while this file loads (a circular import). */
function failingCoreCallsSet(): Set<string> {
  return (failingCoreCalls ??= new Set([
    ...[...P.CORE_CALLS_THAT_WAIT].filter((name) => !NEVER_FAILING_WAITS.has(name)),
    "waitedValue"
  ]))
}

/** `core`'s call that draws an if-chain inside markup, handed each condition and branch as a function. */
const DRAW_IF = "drawIf"

/**
 * `core.isStillArriving(() => read)`, `if the matches are still arriving` (epic `solid-2-final` P35):  its read is the drawing's,
 * never waited for, and it waits for nothing itself, so a drawing asking it shows at once, never held for a first load.
 */
const IS_STILL_ARRIVING = "isStillArriving"

/** Is `node` a call of `core.isStillArriving()`? */
function isStillArrivingCall(node: P.ASTNode): boolean {
  return isCoreCall(node) && (node as P.ASTMethodInvocation).methodName === IS_STILL_ARRIVING
}

/**
 * The fields declaring line `ast` declares that follow an address (`P.ASTReactiveProperty`'s `linksTo`), by name:
 * see `noteLinkedElsewhere()`.
 * - Kept per tree:  every file written alone asks again of the same lines, e.g. each declaration of a project's
 *   scope pack (`ScopeExplorer`), so a big project's compile walked its API file's trees thousands of times.
 *   A line's tree is made once (`Match.AST`), and a parse makes a new one.
 */
function linkedFieldsOf(ast: P.ASTNode | undefined): readonly string[] {
  if (!ast) return []
  let names = linkedFields.get(ast)
  if (!names) {
    const found: string[] = []
    forEachNode([ast], (node) => {
      if (node instanceof P.ASTReactiveProperty && node.linksTo) found.push(node.property.value)
    })
    linkedFields.set(ast, (names = found))
  }
  return names
}

/** `core`'s calls with a function that waits written as their twin that waits for each answer (`JSWriter.inTurn()`). */
const IN_TURN_TWINNED = new Set(["filter", "itemWhere", "sortedBy"])

/** Each declaring line's tree's fields that follow an address:  `linkedFieldsOf()`. */
const linkedFields = new WeakMap<P.ASTNode, readonly string[]>()

/** What `findWaiting()` calls a function a drawing draws with:  a name `DRAWING_NAME` knows, so it never waits. */
const DRAWN_FUNCTION_NAME = "drawEach"

/** What `row's (prop) property` compiles to, a call of `core`'s (`readsNamedProperty()`). */
export const PROPERTY_NAMED = "propertyNamed"

/**
 * The property `node` shows, when it's `core.propertyShown(owner, "name")` with its name written out
 * (`SpellJSXExpression.shownAST()`, `{its job}` of a thing's type):  `"name"`;  else `undefined`.
 */
function shownPropertyOf(node: P.ASTNode): string | undefined {
  if (!isCoreCall(node) || (node as P.ASTMethodInvocation).methodName !== "propertyShown") return undefined
  const name = (node as P.ASTMethodInvocation).args.args?.[1]
  return name instanceof P.ASTStringLiteral ? name.value : undefined
}

/**
 * Does `node` say what shows when what's read inside it fails?
 * - An element with a `<failed>` inside it (`ASTJSXElement.looking`).
 * - A list's read with an `if that fails:`, or `if that fails say "..."` (its `<failed>`, `failed="..."`):
 *   `core.drawRead(..., { failed })`.
 */
function handlesFailure(node: P.ASTNode): boolean {
  if (node instanceof P.ASTJSXElement) return !!node.looking?.failed
  if (!isCoreCall(node) || (node as P.ASTScopedMethodInvocation).methodName !== "drawRead") return false
  const riders = (node as P.ASTScopedMethodInvocation).args.args?.[2]
  return (
    riders instanceof P.ASTObjectLiteral &&
    riders.properties.some(
      (rider) => rider instanceof P.ASTObjectLiteralProperty && FAILURE_RIDERS.has(rider.property.value)
    )
  )
}

/** A list's riders that say what shows when its read fails:  `if that fails:`, `if that fails say "..."`. */
const FAILURE_RIDERS = new Set(["failed", "failedSay"])

/**
 * `expression`'s if-chain, if it's one (`core.drawIf(() => c1, () => [...], ...)`):  its conditions' and its
 * branches' values, each its function's `return`.
 */
function ifChainOf(expression: P.ASTExpression): { conditions: P.ASTNode[]; branches: P.ASTNode[] } | undefined {
  const call = unwrapped(expression)
  if (!isCoreCall(call) || (call as P.ASTScopedMethodInvocation).methodName !== DRAW_IF) return undefined
  const values = ((call as P.ASTScopedMethodInvocation).args.args ?? []).map((arg) => {
    const method = unwrapped(arg)
    const [statement] = method instanceof P.ASTMethodDefinition ? (method.body.statements ?? []) : []
    return statement instanceof P.ASTReturnStatement && statement.value ? statement.value : arg
  })
  // condition, branch ... and a last branch alone, the `<otherwise>`
  return {
    conditions: values.filter((_, at) => at % 2 === 0 && at + 1 < values.length),
    branches: values.filter((_, at) => at % 2 === 1 || at + 1 === values.length)
  }
}

/**
 * A handler's name, by spell's name:  `on_click`, `whenCardDroppedOn`, `after_move_to_$pile`.
 * - Not `while...DraggedOver`:  it runs as the mouse moves.
 */
const HANDLER_NAME = /^(?:on|when|after)(?:_|[A-Z])/

/** The names of the actions `files` describe, by spell's name:  `move_to_$pile` for `to "move a card to a pile"`. */
function actionNamesIn(files: P.ASTNode[][]): Set<string> {
  const names = new Set<string>()
  forEachNode(files, (node) => {
    if (node instanceof P.ASTTypeDescription && node.describes === "action") names.add(node.name)
  })
  return names
}

export const DRAWING_NAME = /^draw(?:$|[A-Z]|_each_item$|_its_placeholder$)/

export function quotedText(node: P.ASTExpression): string | undefined {
  const inner = unwrapped(node)
  const literal = inner instanceof P.ASTQuotedExpression ? inner.expression : inner
  return literal instanceof P.ASTStringLiteral ? literal.value : undefined
}

/**
 * Does getter `method` loop over a list, e.g. `for each card in pile`?  Worth remembering until what it read changes:
 * TypeScript's `@derived`, javascript's `core.rememberGetter()`.
 * - A loop is a call of one of the core's walks over a list (`LIST_WALKS`):  `for part in its parts` is `core.map()`.
 * - Not any function inside it:  a read that waits hands the core one too (`core.answerAsItComes(..., () => this.question)`),
 *   and remembering that would keep its first answer.
 */
export function loopsOverAList(method: P.ASTMethodDefinition): boolean {
  let loops = false
  forEachNode(method.body, (node) => {
    if (isCoreCall(node) && LIST_WALKS.has((node as P.ASTScopedMethodInvocation).methodName ?? "")) loops = true
  })
  return loops
}

/** The core's walks over a list, each handed what to do with each item:  `core.map(parts, (part) => ...)`. */
const LIST_WALKS = new Set([
  "forEach",
  "forEachSequential",
  "map",
  "mapToList",
  "pickFromEach",
  "filter",
  "sortedBy",
  "all",
  "any"
])

/** Call `callback` on every AST node in `node` (a node, or an array of them, nested), parents first;  never its `match`. */
export function forEachNode(node: unknown, callback: (node: P.ASTNode) => void): void {
  if (Array.isArray(node)) {
    for (const item of node) forEachNode(item, callback)
    return
  }
  if (!(node instanceof P.ASTNode)) return
  callback(node)
  // `for...in`, not `Object.entries()`:
  // no array per node, since every compile walks its program several times (epic `language` P22)
  const fields = node as unknown as Record<string, unknown>
  for (const key in fields) {
    if (key === "match" || !Object.hasOwn(fields, key)) continue
    const value = fields[key]
    if (value && typeof value === "object") forEachNode(value, callback)
  }
}

/**
 * The list a `oneOf` check names:  `value` itself, or what it returns when it's read when set, `() => Deck.Suits`.
 */
export function listNamedBy(value: P.ASTExpression): P.ASTExpression {
  if (!(value instanceof P.ASTMethodDefinition)) return value
  const [returned] = value.body.statements ?? []
  return returned instanceof P.ASTReturnStatement && returned.value ? returned.value : value
}

/** Is `value` a list written out, e.g. `['ace', 2, ...]`? */
function isListLiteral(value: P.ASTExpression): boolean {
  return value instanceof P.ASTArrayLiteral || value instanceof P.ASTEnumeration || value instanceof P.ASTListExpression
}

/** `Ranks` => `RANKS`, `Short_Names` => `SHORT_NAMES`, `ShortNames` => `SHORT_NAMES`. */
export function constantCaseOf(name: string): string {
  return name.replace(P.CAMEL_WORD_BOUNDARY, "_").replace(/[$_]+/g, "_").toUpperCase()
}

/** `rank` => `Rank`, `short_suit` => `ShortSuit`. */
export function typeCaseOf(name: string): string {
  const camel = camelCaseOf(name)
  return camel.charAt(0).toUpperCase() + camel.slice(1)
}

/**
 * Spell's `name` in camelCase, as javascript and TypeScript write every name (`JSWriter.nameOf()`):
 * `is_a_$suit` => `isASuit`, `turn_face_up` => `turnFaceUp`, `it_2` => `it2`.
 * - `$` marks where a value goes in a spell name:  dropped, as `_` is.
 * - A name with neither is as is, e.g. `play`, `Card`.
 */
export function camelCaseOf(name: string): string {
  if (!/[_$]/.test(name)) return name
  const [first = "", ...rest] = name.split(/[_$]+/).filter(Boolean)
  return first + rest.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join("")
}
