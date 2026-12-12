import { P } from "spell/parser/parser"
// Import directly to avoid circular import
import { DrawnMarkup } from "./DrawnMarkup"

/** The core calls that draw a whole thing on a line of their own:  `draw the card`, `draw a bar chart of ...`. */
const DRAW_CALLS = new Set(["drawThing", "drawChart"])

/**
 * A drawing's body, its DRAWN LINES gathered into what it returns (epic `elemental-spell` C28).
 * - Each drawn line compiles to `return <markup>` (`drawn_markup`):  alone, the first one reached is the drawing.
 * - A drawing of several, in order, returns them all, as a list Solid draws in order:
 *
 *   ```spell
 *   - to draw it:
 *   	<ui-text>Klondike</ui-text>
 *   	draw its card
 *   	for each column in its columns
 *   		<ui-segment>{draw the column}</ui-segment>
 *   ```
 *
 *   ```js
 *   draw() {
 *     return [
 *       h("ui-text", "Klondike"),
 *       this.drawCard(),
 *       core.map(this.columns, (column) => h("ui-segment", () => core.drawThing(column)))
 *     ]
 *   }
 *   ```
 *
 * - What draws:
 *   - a drawn line (`drawn_markup`):  its markup
 *     - lines of markup one after another are ONE line already:  the tokenizer reads them as one fragment
 *   - a loop with drawn lines in it (`for each`, `repeat`):  one drawing per time round, `core.map(...)` --
 *     its body gathered the same way
 *   - an `if` chain with drawn lines in it:  alone, as it is, each branch returning its own;
 *     among other drawn lines, the drawing its condition picks, `cond ? a : b` (`null` when no branch is picked)
 *     - in a loop's item, `core.drawIf(() => cond, () => a, () => b)`, as inside markup:  an item is drawn once, so
 *       a plain `if` there never saw its condition change, and drew nothing for good when it first didn't hold
 *       (`<for report in every status report>` then `<if the node is not nothing>`) -- see `followedInItem()`
 * - Lines that draw nothing stay where they are, before the drawing.
 *   - One AFTER a drawn line, among others:  moved before the drawing (J) -- the drawing is made once, and returned
 *     at the end, so nothing could run after it.
 * - An `if` among other drawn lines whose branch does more than draw (`set ...` before its markup) can't be one
 *   value:  that branch draws nothing, and says why in a parse error comment (C).
 * - Pure:  reads and builds AST only, called from `getAST()` (`draw_it`'s, `to_do_something`'s).
 */
export class DrawnLines {
  /**
   * `lines`, a drawing's body, with its drawn lines gathered into ONE `return` -- see the class.
   * - As they were when nothing (or one thing, last) draws.
   */
  static gather(lines: Line[]): Line[] {
    const units = DrawnLines.unitsOf(lines)
    for (const unit of units) DrawnLines.asRead(unit)
    for (const unit of units) DrawnLines.followedInItem(unit)
    const drawing = units.filter((unit) => unit.draws)
    if (!drawing.length) return lines
    if (drawing.length === 1) return DrawnLines.gatherOne(units, drawing[0]!)
    const before: Line[] = []
    const values: P.ASTExpression[] = []
    for (const unit of units) {
      if (unit.draws) values.push(...DrawnLines.valuesOf(unit))
      else before.push(...unit.lines)
    }
    const match = drawing[0]!.lines[0]!.match
    const list = new P.ASTArrayLiteral(match, { items: values, wrap: true })
    return [...before, new P.ASTReturnStatement(match, { value: list })]
  }

  /** A drawing that's one line, `for films`, with nothing under it:  it draws each item, as a body of lines would. */
  static gatherLoopAlone<Body extends P.ASTNode | undefined>(body: Body): Body {
    if (!DrawnLines.isLoop(body as Line) || !DrawnLines.lineDraws(body as Line)) return body
    const [line] = DrawnLines.gather([body as Line])
    return line as unknown as Body
  }

  /** Does `lines` have a drawn line anywhere in it -- a loop's, a branch's? */
  static draws(lines: Line[] | undefined): boolean {
    return !!lines?.some((line) => DrawnLines.lineDraws(line))
  }

  ////////////////
  // ## One thing drawn
  ////////////////

  /**
   * `units` where `only` is the one that draws:  as it is, its `return` already the drawing --
   * except a loop, whose `core.map(...)` IS the drawing, returned;  and an `if` chain's branches, gathered each.
   */
  private static gatherOne(units: Unit[], only: Unit): Line[] {
    const out: Line[] = []
    for (const unit of units) {
      if (unit !== only) out.push(...unit.lines)
      else if (unit.kind === "drawn value") {
        out.push(new P.ASTReturnStatement(unit.lines[0]!.match, { value: unit.lines[0] as P.ASTExpression }))
      } else if (unit.kind === "loop") {
        DrawnLines.gatherLoop(unit.lines[0] as P.ASTCoreMethodInvocation)
        out.push(new P.ASTReturnStatement(unit.lines[0]!.match, { value: unit.lines[0] as P.ASTExpression }))
      } else if (unit.kind === "drawn" && DrawnLines.isDrawCall(DrawnLines.statementOf(unit.lines[0]!))) {
        const value = DrawnLines.statementOf(unit.lines[0]!) as P.ASTExpression
        out.push(new P.ASTReturnStatement(value.match, { value }))
      } else if (unit.kind === "if") {
        for (const branch of unit.lines) DrawnLines.gatherBranch(branch)
        out.push(...unit.lines)
      } else out.push(...unit.lines)
    }
    return out
  }

  ////////////////
  // ## Values
  ////////////////

  /** What `unit` draws, as values in the drawing's list:  a fragment's elements spread into it. */
  private static valuesOf(unit: Unit): P.ASTExpression[] {
    if (unit.kind === "loop") {
      const loop = unit.lines[0] as P.ASTCoreMethodInvocation
      DrawnLines.gatherLoop(loop)
      return [loop]
    }
    if (unit.kind === "drawn value") return [unit.lines[0] as P.ASTExpression]
    if (unit.kind === "if") return [DrawnLines.choiceOf(unit.lines as Branch[])]
    const statement = DrawnLines.statementOf(unit.lines[0]!)
    if (DrawnLines.isDrawCall(statement)) return [statement as P.ASTExpression]
    const { value } = statement as P.ASTReturnStatement
    if (!value) return []
    // `<a/>` and `<b/>` on lines of their own are one fragment:  its elements, in the drawing's list
    if (value instanceof P.ASTJSXFragment) {
      const items = value.childValues
      if (items.every((item) => item instanceof P.ASTJSXElement)) return items as P.ASTExpression[]
    }
    return [value]
  }

  /**
   * `unit`, with its riders, or a loop of things saved in a place, of `everyone here`, or drawn by another loop's item
   * (`itemsDrawing`), as a read:  `core.drawRead(() => list, (item) => ..., { riders })`.
   * - So it has its own "…", its own Try again, and its items are kept by identity:  typing in one doesn't draw them all again.
   * - A drawn line with riders:  `core.drawRead(() => value, null, { riders })`.
   * - Its function is named as a drawing is:  a drawing never waits, it shows what it has (`P.DRAWING_NAME`).
   */
  private static asRead(unit: Unit): void {
    if (unit.kind === "loop") DrawnLines.takeRidersFromBody(unit)
    const riders = unit.riders?.map((rider) => {
      const kind = rider.match.rule as unknown as { kind: string }
      const method = rider.args?.args?.[1] as P.ASTMethodDefinition
      if (method.body?.statements) method.body.statements = DrawnLines.gather(method.body.statements)
      return new P.ASTObjectLiteralProperty(rider.match, { property: kind.kind as never, value: method })
    })
    const only = unit.lines[0]!
    const statement = DrawnLines.statementOf(only)
    if (unit.kind === "loop") {
      const loop = statement as P.ASTCoreMethodInvocation
      const { itemType } = (loop.match?.data ?? {}) as { itemType?: P.TypeScope }
      const [list, each] = loop.args!.args!
      const isPeopleHere = list instanceof P.ASTCoreMethodInvocation && list.methodName === "peopleHere"
      const followsItem = unit.draws && DrawnLines.itemsDrawing > 0 && !DrawnLines.isFixed(list as P.ASTExpression)
      if (!riders?.length && !itemType?.savedPlace() && !isPeopleHere && !followsItem) return
      DrawnLines.gatherLoop(loop)
      const read = DrawnLines.readAsDrawn(list as P.ASTExpression)
      unit.lines = [DrawnLines.drawRead(loop.match, read, each as P.ASTExpression, riders)]
      unit.kind = "drawn value"
    } else if (unit.kind === "drawn" && riders?.length) {
      const value = DrawnLines.isDrawCall(statement) ? statement : (statement as P.ASTReturnStatement).value
      if (!value) return
      unit.lines = [
        DrawnLines.drawRead(value.match, value as P.ASTExpression, new P.ASTNothingLiteral(value.match), riders)
      ]
      unit.kind = "drawn value"
    }
  }

  /**
   * A loop's body:  its riders join the loop's, as a `<for>`'s attributes and its `<failed>` are written there.
   * - With nothing left in it, each item draws itself:  `<for films />`, `draw the film`.
   */
  private static takeRidersFromBody(unit: Unit): void {
    const loop = DrawnLines.statementOf(unit.lines[0]!) as P.ASTCoreMethodInvocation
    const method = DrawnLines.callbackOf(loop)
    if (!method) return
    const statements = method.body?.statements ?? []
    const riders = statements.map((line) => DrawnLines.statementOf(line)).filter(DrawnLines.isRider)
    if (riders.length) {
      unit.riders = [...riders, ...(unit.riders ?? [])]
      method.body!.statements = statements.filter((line) => !DrawnLines.isRider(DrawnLines.statementOf(line)))
    }
    const hasLines = method.body?.statements?.some(
      (line) => !(line instanceof P.ASTComment) && !(line instanceof P.ASTBlankLine)
    )
    if (hasLines) return
    const [item] = method.args ?? []
    if (!item) return
    const draw = new P.ASTCoreMethodInvocation(loop.match, { methodName: "drawThing", args: [item as P.ASTExpression] })
    method.body = new P.ASTStatementGroup(loop.match, { statements: [draw] }) as never
    unit.draws = true
  }

  /**
   * `list`, when all that's done with it is draw it:  a plain read of a place says so, `core.savedThings(Recipe, {}, "as drawn")`,
   * so its later pages wait until they're near the view -- sorted or matching too (`P.jsShapes.plainPlaceRead()`).
   * - Not a read that says how to look (`"looks through"`), or anything that goes on from the read.
   * - A property holding such a read, `its rows`, is read as drawn when javascript is written:  `JSWriter.drawnRead()`.
   */
  private static readAsDrawn(list: P.ASTExpression): P.ASTExpression {
    const read = P.jsShapes.plainPlaceRead(list)
    if (!read) return list
    return P.jsShapes.readSaying(read, new P.ASTStringLiteral(list.match, { value: JSON.stringify("as drawn") }))
  }

  /** `core.drawRead(() => read, each, { riders })`. */
  private static drawRead(
    match: P.AnyMatch,
    read: P.ASTExpression,
    each: P.ASTExpression,
    riders: P.ASTObjectLiteralProperty[] = []
  ): P.ASTCoreMethodInvocation {
    return new P.ASTCoreMethodInvocation(match, {
      methodName: "drawRead",
      args: [
        new P.ASTMethodDefinition(match, {
          inline: true,
          methodName: "drawRead",
          body: new P.ASTReturnStatement(match, { value: read })
        }),
        each,
        ...(riders.length ? [new P.ASTObjectLiteral(match, { properties: riders })] : [])
      ]
    })
  }

  /**
   * A loop's body, gathered:  it then makes one drawing per time round.
   * - As a drawing it's `core.drawEach(...)`, not `core.map(...)`:  a long list draws what fits, and more as you scroll.
   */
  private static gatherLoop(loop: P.ASTCoreMethodInvocation) {
    const body = DrawnLines.callbackOf(loop)?.body
    // asked first:  gathered, its lines are `return`s
    if (DrawnLines.draws(body?.statements)) loop.methodName = "drawEach"
    if (!body?.statements) return
    DrawnLines.itemsDrawing++
    try {
      body.statements = DrawnLines.gather(body.statements)
    } finally {
      DrawnLines.itemsDrawing--
    }
  }

  /**
   * How many loops' items are being gathered, around the lines `gather()` is on now.
   * - An item is drawn once, and nothing follows what its drawing read:  so a loop it draws, over a list that can
   *   change (`<for film in its films>` in a shelf's item), is a read, `core.drawRead(() => shelf.films, ...)`,
   *   which follows its list as the row's fields arrive.
   */
  private static itemsDrawing = 0

  /** Is `list` one that never changes:  written out in the code, a literal (`[1, 2, 3]`)? */
  private static isFixed(list: P.ASTExpression): boolean {
    return list instanceof P.ASTLiteral
  }

  /** A branch of an `if` chain, gathered:  its body returns its drawing. */
  private static gatherBranch(branch: Line) {
    const block = (branch as Branch).statements
    if (block?.statements) block.statements = DrawnLines.gather(block.statements)
  }

  /**
   * An `if` chain among other drawn lines, as ONE value:  `a ? x : b ? y : z`, `null` when no branch is picked.
   * - A branch that does more than draw:  `null`, with a parse error comment saying why (C).
   */
  private static choiceOf(branches: Branch[]): P.ASTExpression {
    const [first, ...rest] = branches
    const match = first!.match
    const value = DrawnLines.branchValue(first!)
    if (first instanceof P.ASTElseStatement) return value
    const otherwise = rest.length ? DrawnLines.choiceOf(rest) : new P.ASTNothingLiteral(match)
    return new P.ASTTernaryExpression(match, {
      condition: (first as P.ASTIfStatement | P.ASTElseIfStatement).condition,
      trueValue: value,
      falseValue: otherwise
    })
  }

  /**
   * `unit`, an `if` chain that draws in a loop's item, as `core.drawIf(() => c1, () => a, () => b)`:  the branch drawn
   * follows its condition, as an if-chain inside markup does (`SpellJSX.ifChain()`).
   * - An item is drawn once (`itemsDrawing`):  a plain `if` there, or `cond ? a : b`, read its condition once, so
   *   an item whose condition first didn't hold (its read still on its way) drew nothing for good.
   * - Only when every branch only draws:  one doing more (`set ...` before its markup) stays as it was.
   */
  private static followedInItem(unit: Unit): void {
    if (unit.kind !== "if" || !unit.draws || DrawnLines.itemsDrawing === 0) return
    const branches = unit.lines as Branch[]
    const values = branches.map((branch) => DrawnLines.onlyDrawingOf(branch))
    if (values.some((value) => !value)) return
    const match = branches[0]!.match
    const drawn = (value: P.ASTExpression) =>
      new P.ASTMethodDefinition(value.match ?? match, {
        inline: true,
        body: new P.ASTReturnStatement(value.match ?? match, { value })
      })
    const args = branches.flatMap((branch, at) =>
      branch instanceof P.ASTElseStatement ? [drawn(values[at]!)] : [drawn(branch.condition), drawn(values[at]!)]
    )
    unit.lines = [new P.ASTCoreMethodInvocation(match, { methodName: "drawIf", args })]
    unit.kind = "drawn value"
  }

  /** What `branch` draws, when that's all it does:  its one drawing -- `undefined` when it does more, or nothing. */
  private static onlyDrawingOf(branch: Branch): P.ASTExpression | undefined {
    const lines = DrawnLines.gather(branch.statements?.statements ?? [])
    const steps = lines.filter((line) => !(line instanceof P.ASTComment) && !(line instanceof P.ASTBlankLine))
    const only = steps.length === 1 ? DrawnLines.statementOf(steps[0]!) : undefined
    return only instanceof P.ASTReturnStatement ? only.value : undefined
  }

  /** What `branch` draws, as one value -- see `choiceOf()`. */
  private static branchValue(branch: Branch): P.ASTExpression {
    const value = DrawnLines.onlyDrawingOf(branch)
    if (value) return value
    return new P.ASTExpressionWithComment(branch.match, {
      expression: new P.ASTNothingLiteral(branch.match),
      comment: new P.ASTParseError(branch.match, { value: IF_DOES_MORE })
    })
  }

  ////////////////
  // ## Lines
  ////////////////

  /** `lines` as units:  an `if` with its `otherwise`s one unit, every other line its own. */
  private static unitsOf(lines: Line[]): Unit[] {
    const units: Unit[] = []
    for (const line of lines) {
      const statement = DrawnLines.statementOf(line)
      // a closer, `</if>`, is nothing:  an `<otherwise>` after it goes on with the `<if>` it closed (epic `spell-main` I19)
      if (DrawnLines.isCloser(statement)) continue
      const last = units.at(-1)
      if (DrawnLines.isRider(statement) && (last?.kind === "loop" || last?.kind === "drawn")) {
        ;(last.riders ??= []).push(statement)
        continue
      }
      if (
        (statement instanceof P.ASTElseIfStatement || statement instanceof P.ASTElseStatement) &&
        last?.kind === "if"
      ) {
        last.lines.push(statement)
        last.draws ||= DrawnLines.lineDraws(statement)
        continue
      }
      const kind: Unit["kind"] =
        statement instanceof P.ASTIfStatement
          ? "if"
          : DrawnLines.isLoop(statement)
            ? "loop"
            : DrawnLines.isDrawnLine(statement)
              ? "drawn"
              : "other"
      // an `if` or loop unit holds the statement itself;  a drawn or other line keeps its comment
      units.push({
        kind,
        lines: [kind === "if" || kind === "loop" ? statement! : line],
        draws: DrawnLines.lineDraws(line)
      })
    }
    return units
  }

  /** Is `statement` a closer on its own line, `</if>` (`page_closer`), which compiles to a blank line? */
  private static isCloser(statement: Line | undefined): boolean {
    return statement instanceof P.ASTBlankLine && statement.match.rule?.name === "page_closer"
  }

  /** Does `line` draw:  a drawn line, or a loop or branch with one in it? */
  private static lineDraws(line: Line): boolean {
    const statement = DrawnLines.statementOf(line)
    if (DrawnLines.isDrawnLine(statement) || DrawnLines.isDrawnValue(statement)) return true
    if (DrawnLines.isLoop(statement)) {
      const body = DrawnLines.callbackOf(statement as P.ASTCoreMethodInvocation)!.body
      // nothing in it at all, or only what shows around it (`<for films />`):  each item draws itself
      const lines = (body instanceof P.ASTStatementBlock ? (body.statements ?? []) : body ? [body] : []) as Line[]
      const steps = lines
        .map((each) => DrawnLines.statementOf(each))
        .filter((each) => !(each instanceof P.ASTBlankLine))
      const isItsOwn = !steps.length || steps.some((each) => DrawnLines.isRider(each))
      return isItsOwn || DrawnLines.draws(body?.statements)
    }
    const branch = statement as Branch | undefined
    if (
      branch instanceof P.ASTIfStatement ||
      branch instanceof P.ASTElseIfStatement ||
      branch instanceof P.ASTElseStatement
    ) {
      return DrawnLines.draws(branch.statements?.statements)
    }
    return false
  }

  /** `line`'s statement:  a group's (a line with its comment), else the line. */
  private static statementOf(line: Line): Line | undefined {
    if (line instanceof P.ASTStatementGroup) {
      return line.statements?.find((each) => !(each instanceof P.ASTComment) && !(each instanceof P.ASTBlankLine))
    }
    return line
  }

  /** Is `statement` a drawn line, `drawn_markup`'s `return <markup>`, or `draw the card` on a line of its own (epic `data` I14)? */
  private static isDrawnLine(statement: Line | undefined): boolean {
    if (DrawnLines.isDrawCall(statement)) return true
    return statement instanceof P.ASTReturnStatement && !!statement.match?.is?.(DrawnMarkup)
  }

  /** Is `statement` `core.drawThing(card)` or `core.drawChart(rows, description)`, on a line of its own? */
  private static isDrawCall(statement: Line | undefined): boolean {
    return statement instanceof P.ASTCoreMethodInvocation && DRAW_CALLS.has(statement.methodName)
  }

  /** Is `statement` a line `asRead()` has made? */
  private static isDrawnValue(statement: Line | undefined): boolean {
    return statement instanceof P.ASTCoreMethodInvocation && statement.methodName === "drawRead"
  }

  /** Is `statement` a read's rider, `while waiting:` ...? */
  private static isRider(statement: Line | undefined): statement is P.ASTCoreMethodInvocation {
    return statement instanceof P.ASTCoreMethodInvocation && statement.methodName === "readRider"
  }

  /** A loop's body, as a method:  `core.map(list, (item) => ...)`'s second argument. */
  private static callbackOf(loop: P.ASTCoreMethodInvocation): P.ASTMethodDefinition | undefined {
    const callback = loop.args?.args?.[1]
    return callback instanceof P.ASTMethodDefinition ? callback : undefined
  }

  /** Is `statement` a loop, `core.map(list, (item) => ...)` -- see `SpellStatement.loops`? */
  private static isLoop(statement: Line | undefined): statement is P.ASTCoreMethodInvocation {
    if (!(statement instanceof P.ASTCoreMethodInvocation)) return false
    if (statement.methodName !== "map" && statement.methodName !== "drawEach") return false
    const rule = statement.match?.rule as { loops?: boolean } | undefined
    return rule?.loops === true && !!DrawnLines.callbackOf(statement)
  }
}

/** A line of a body, as a block holds them. */
type Line = P.ASTStatement | P.ASTExpression | P.ASTComment | P.ASTBlankLine

/** A branch of an `if` chain. */
type Branch = P.ASTIfStatement | P.ASTElseIfStatement | P.ASTElseStatement

/** A body's lines, as `gather()` sees them:  an `if` with its `otherwise`s is ONE unit. */
type Unit = {
  /** what it is */
  kind: "drawn" | "drawn value" | "loop" | "if" | "other"
  /** its riders:  `while waiting:` ... */
  riders?: P.ASTCoreMethodInvocation[]
  /** its lines:  one, or an `if` chain's branches */
  lines: Line[]
  /** does it draw anything */
  draws: boolean
}

/** Why an `if` among other drawn lines can't draw a branch that does more than draw. */
const IF_DOES_MORE =
  "an `if` among other drawn lines can only draw:  move this branch's other lines above the drawing, " +
  "or make the `if` the drawing's only part"
