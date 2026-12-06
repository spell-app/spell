import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { PlaceWords } from "spell/parser/spell/ingest/PlaceWords"
import { JoinedLines } from "./JoinedLines"

/**
 * `Block`s are generally the root entity that we parse in spell -- a top-level construct, e.g. used to
 * parse an entire file.
 * - Composed of `block_lines` and nested `blocks`, and correspond roughly to a `Scope`
 *   (see `parser/scope/Scope`).
 */

export class Block extends P.Rule<P.RuleProps, never, BlockMatchData> {
  /**
   * Parse errors collected on a `block` or `line` match, if any.
   * - Static, for a match you can't narrow with `match.is()`, e.g. `Block` can't import `BlockLine` without a cycle.
   */
  static getParseErrors(match: P.Match): P.Match[] | undefined {
    const { errors } = (match as P.Match<P.MatchGroups, BlockMatchData>).data
    // what `SP.SpellWarnings.refuseIf()` refuses is worked out when asked:  a line elsewhere may settle it
    if (!(match.rule instanceof Block)) return errors
    const refused = SP.SpellWarnings.refusalsIn(match)
    return refused.length ? [...(errors ?? []), ...refused] : errors
  }

  /**
   * Recurse into nested `BlockToken`s, parsing each `LineToken` as `"line"` (via `BlockLine`).
   * - SIDE EFFECT: `console.warn`s (rather than throwing) on unproductive items, then skips past them --
   *   parsing tries to make progress through the whole file even when individual lines are broken.
   */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    if (!tokens.length) return undefined
    if (tokens.length !== 1) console.warn(`Block.parse(): unexpectedly got ${tokens.length} tokens:`, tokens)

    const block = tokens[0]!
    if (!(block instanceof P.BlockToken)) {
      console.warn("parseBlock: got non-block", block)
      return undefined
    }

    // build up matches for individual items
    const matched: P.Match[] = []
    // a condition said over several lines is one line (`and` / `or` ending a line, or a line of its own)
    const items: (P.LineToken | P.BlockToken)[] = [...JoinedLines.of(scope, block.tokens)]
    while (items.length) {
      // a nested block, or a line plus any indented body it takes -- see `SpellParser.parseItem()`
      const match = scope.parser?.parseItem(scope, items)
      if (match) {
        matched.push(match)
        // pop the matched items off of the list
        items.splice(0, match.length)
      } else {
        console.warn("Block.parse(): Got unproductive item", items[0])
        items.shift()
      }
    }
    return this.assembleBlock(scope, block, matched)
  }

  /**
   * Build the match for `block` once its items are parsed, collecting their parse errors into `data.errors`.
   * - `matched` is one match per item:  a line (with any body it took), or a nested block.
   * - Returns `undefined` if no items matched.
   * - `parse()` ends with this, and so does an incremental re-parse -- see `SpellParser.assembleFile()`.
   */
  assembleBlock(scope: P.Scope, block: P.BlockToken, matched: P.Match[]): P.MatchFor<this> | undefined {
    if (matched.length === 0) return undefined
    const result: P.MatchFor<this> = new P.Match({
      rule: this,
      matched,
      scope,
      tokens: [block]
    })
    const errors = matched.flatMap((match) => Block.getParseErrors(match) ?? [])
    if (errors.length) result.data.errors = errors
    // what catches the line above it needs one:  `if that fails:`, as the errors are gathered
    // and what reads the statement above it, comment lines aside:  `return 0 otherwise` (epic `language` I96)
    // -- a function, so what walks a match's `data` (its warnings) never reaches the line above
    let statementAbove: P.Match | undefined
    matched.forEach((item, index) => {
      const { statement } = item.data
      if (!(statement instanceof P.Match)) return
      if (index > 0) statement.data.lineAbove = true
      const above = statementAbove
      statement.data.statementAbove = () => above
      statementAbove = statement
    })
    return result
  }

  /**
   * `Match.compile()` always prefers `getAST()` (below) over calling `rule.compile()` directly, but
   * `Rule.compile()` is abstract, so provide the equivalent fallback for completeness.
   */
  compile(match: P.MatchFor<this>): unknown {
    return match.AST?.compile()
  }

  /**
   * Build `P.ASTStatementBlock` (wrapped in `{}`) if `match.enclose`, else a plain `P.ASTStatementGroup`.
   * - A declaration's docstring (see `getDocComments()`) compiles as ONE `/** ... *\/` just above it,
   *   instead of its `//` lines.
   * - A statement which declares something gets its `/*! SPELL: DECLARES {...} *\/` comment BELOW any
   *   docstring, right on its code -- see `SP.SpellDeclarations.commentFor()`.
   * - A declaring line's docstring, comment and code are ONE `P.ASTStatementGroup`, so they move together:
   *   each class member moves into its class's body, if that's in this block -- see `SP.hoistClassMembers()`.
   * - At a FILE's top level, a class declared below the file's first running code moves up above it,
   *   so the program can use it as it loads -- see `SP.hoistClassDeclarations()`.
   * - A `##` heading followed by a regular comment compiles as a banner -- see `P.ASTBannerComment`.
   * - A heading at a FILE's top level also says so as the program runs, just above its own lines:
   *   `core.heading("set up all piles")`.
   *   - So the Thing Explorer knows which heading's code made each thing.
   *   - See `P.ASTHeadingInvocation`.
   * - A line of the program's START at a FILE's top level runs only when it starts afresh:
   *   `if (!core.isCarryingOver) game.start()` -- see `codeOf()`.
   * - A FILE also declares each property a `set` in it declared, as its type never did:
   *   once, at its top -- or right after its type's declaration, if that's in this file.
   *   - Never moved into a class:  it mustn't change another file's output.
   *   - See `SP.AutoDeclaredProperty` and `autoDeclarations()`.
   */
  getAST(match: P.MatchFor<this>): P.ASTStatementBlock | P.ASTStatementGroup {
    const docs = this.getDocComments(match)
    const docComments = new Set([...docs.values()].flatMap((doc) => doc.comments))
    const statements: SP.HoistableStatement[] = []
    const isFileTopLevel = !match.data.enclose && match.scope instanceof P.FileScope
    // each `set`'s auto-declared property, by the statement declaring its type -- see `autoDeclarations()`
    const autoDeclared = new Map<P.Match | undefined, SP.HoistableStatement[]>()
    if (isFileTopLevel) {
      const declaringItems = new Set(match.matched.map((item) => item instanceof P.Match && this.statementOf(item)))
      for (const { statement, declared } of Block.autoDeclarations(match)) {
        const after = declaringItems.has(declared.typeDeclaredBy) ? declared.typeDeclaredBy : undefined
        autoDeclared.set(after, [...(autoDeclared.get(after) ?? []), Block.autoDeclarationAST(statement, declared)])
      }
    }
    const context: StatementsContext = { block: match, docs, docComments, isFileTopLevel }
    // a declaration's body:  its first lines, comments up to a blank line or code, are the declaration's description,
    // written above it (P48)
    const described = match.data.describes ? Block.descriptionLinesOf(match).length : 0
    match.matched.forEach((item, index) => {
      // `Block.parse()` only ever pushes `Match`es onto `matched`, each a `line` / nested `block` whose rule
      // returns a statement-shaped node -- not statically representable.
      if (!(item instanceof P.Match)) return
      if (index < described) return
      context.group = this.groupOpenedBy(match, index) ?? context.group
      const from = statements.length
      statements.push(...this.statementsFor(item, index, context))
      const statement = this.statementOf(item)
      // `if that fails:` in an action takes the line above it inside its `try`
      if (statement) (statement.rule as CatchesLineAbove).catchesLineAbove?.(statement, statements, from)
      if (statement && autoDeclared.has(statement)) statements.push(...autoDeclared.get(statement)!)
      if (statement) statements.push(...Block.headStatements(statement), ...Block.flatBodyStatements(statement))
    })
    statements.unshift(...(autoDeclared.get(undefined) ?? []))
    // a body giving back its last line's value -- see `SpellStatement.returnsLastLine()`
    if (match.data.returnsLast?.AST) Block.returnValue(statements, match.data.returnsLast.AST as P.ASTExpression)
    const [members] = SP.hoistClassMembers([statements])
    // a file's classes before its running code -- see `SP.hoistClassDeclarations()`
    const hoisted = isFileTopLevel ? SP.hoistClassDeclarations(members) : members
    if (match.data.enclose) return new P.ASTStatementBlock(match, { statements: hoisted })
    return new P.ASTStatementGroup(match, { statements: hoisted })
  }

  /**
   * What line or nested block `item` -- the `index`th of `block` -- compiles to, for `getAST()`:
   * - its heading's call
   * - its docstring
   * - its `SPELL: DECLARES` comment
   * - its code
   */
  private statementsFor(item: P.Match, index: number, context: StatementsContext): SP.HoistableStatement[] {
    const { block, docs, docComments, isFileTopLevel, group } = context
    const statements: SP.HoistableStatement[] = []
    const heading = isFileTopLevel ? this.headingText(item) : undefined
    if (heading) statements.push(new P.ASTHeadingInvocation(item, { heading }))
    // a file's group, `group "The piles"`:  its heading's banner, as `## The piles` writes it (epic `language` P55)
    if (heading && this.groupHeadingOf(item)) {
      statements.push(new P.ASTBannerComment(item, { value: heading }))
      return statements
    }
    if (this.isBannerHeading(item, block.matched[index + 1])) {
      statements.push(new P.ASTBannerComment(item, { value: this.commentText(this.commentOnlyLine(item)!) }))
      return statements
    }
    // a nested block no line took, under a declaration:  its first comments are that declaration's description (P48)
    if (item.is(Block)) {
      const taken = new Set<P.Match>(Block.descriptionLinesOf(item))
      const comments = [...taken].map((line) => this.commentOnlyLine(line)!)
      if (comments.length && docComments.has(comments[0]!) && item.AST instanceof P.ASTStatementGroup) {
        for (const comment of comments) taken.add(comment)
        const rest = (item.AST.statements ?? []).filter((node) => !taken.has(node.match as P.Match))
        statements.push(new P.ASTStatementGroup(item, { statements: rest }))
        return statements
      }
    }
    const statement = this.statementOf(item)
    // an auto-declaring `set` says what it declared where its file declares it -- see `autoDeclarationAST()`
    const declarations =
      statement && !Block.isAutoDeclaring(statement) ? SP.SpellDeclarations.commentFor(statement, group) : undefined
    // a group's description goes with its first member's declaration only
    if (declarations && group?.description) context.group = { name: group.name }
    const doc = statement && docs.get(statement)
    if (!doc) {
      // a comment-only line that's part of a docstring compiles with its statement, below
      const comment = this.commentOnlyLine(item)
      if (comment && docComments.has(comment)) return statements
      if (!declarations) statements.push(this.codeOf(item, statement, isFileTopLevel))
      else if (item.AST) statements.push(new P.ASTStatementGroup(item, { statements: [declarations, item.AST] }))
      else statements.push(declarations)
      return statements
    }
    // docstring first, then what it declares right on top of its code
    const declaring: SP.HoistableStatement[] = [new P.ASTDocComment(item, { lines: doc.lines })]
    if (declarations) declaring.push(declarations)
    // the line, without a docstring comment at its end
    for (const it of item.matched) {
      if (!(it instanceof P.Match) || docComments.has(it)) continue
      if (it.AST) declaring.push(it.AST as P.ASTStatement)
    }
    statements.push(new P.ASTStatementGroup(item, { statements: declaring }))
    return statements
  }

  /**
   * `item`'s code:  its AST, as a `P.ASTProgramStart` if it's a line of the program's start.
   * - A line of the start, at a file's top level:
   *   a statement whose rule says so (`SpellStatement.startsTheProgram()`), e.g. `start the game`.
   * - Then it runs only when the program starts afresh:  NOT when an edit keeps the last run's things.
   * - Its own code only:  a comment at the line's end stays outside, below it.
   * - Duck-typed:  `Block` can't import `SpellStatement` without a cycle.
   */
  private codeOf(item: P.Match, statement: P.Match | undefined, isFileTopLevel: boolean): P.ASTStatement {
    const rule = statement?.rule as { startsTheProgram?(match: P.Match): boolean } | undefined
    if (!isFileTopLevel || !statement?.AST || !rule?.startsTheProgram?.(statement)) return item.AST as P.ASTStatement
    const start = new P.ASTProgramStart(statement, { statement: statement.AST as P.ASTStatement })
    if (item.AST === statement.AST) return start
    const rest = item.matched.filter((it): it is P.Match => it instanceof P.Match && it !== statement && !!it.AST)
    return new P.ASTStatementGroup(item, { statements: [start, ...rest.map((it) => it.AST as P.ASTComment)] })
  }

  /**
   * Is `item`, one of a block's matches, a line of code:  not blank, and not only a comment?
   * - A nested block is, when a line in it is:  a comment indented under a body's last line isn't its last line
   *   (epic `language` I181).
   * - e.g. for a body's LAST line of code -- see `SpellStatement.returnsLastLine()`.
   */
  static isCodeLine(item: P.Match): boolean {
    if (item.is(Block)) return item.matched.some((line) => line instanceof P.Match && Block.isCodeLine(line))
    // nor is a comment being typed, a lone `-`:  its own error, never the body's value
    const [written] = item.tokens
    if (written instanceof P.LineToken && item.scope.parser?.tokenizer.isAside(written)) return false
    return item.matched.some(
      (it) =>
        it instanceof P.Match &&
        it.rule.name !== "blank_line" &&
        !(it.tokens.length === 1 && it.tokens[0] instanceof P.CommentToken)
    )
  }

  /**
   * SIDE EFFECT:  `value`, the last code in `statements`, becomes `return value` -- a body's last line's value.
   * - Looks from the end, past blank lines and comments, into a line's group (a comment at its end).
   * - Leaves `statements` as they are if the last code isn't `value`.
   */
  private static returnValue(statements: P.ASTNode[], value: P.ASTExpression): boolean {
    for (let index = statements.length - 1; index >= 0; index--) {
      const node = statements[index]
      if (node instanceof P.ASTBlankLine || node instanceof P.ASTComment) continue
      if (node === value) {
        statements[index] = new P.ASTReturnStatement(value.match, { value })
        return true
      }
      if (node instanceof P.ASTStatementGroup && node.statements) {
        if (Block.returnValue(node.statements, value)) return true
        // a block of comments alone, under the value's line or beside it
        if (Block.holdsOnlyComments(node)) continue
      }
      return false
    }
    return false
  }

  /** Is `node` a group of comments and blank lines alone, however deep? */
  private static holdsOnlyComments(node: P.ASTNode): boolean {
    if (node instanceof P.ASTBlankLine || node instanceof P.ASTComment) return true
    return node instanceof P.ASTStatementGroup && !!node.statements?.every((each) => Block.holdsOnlyComments(each))
  }

  /**
   * What `statement`'s head line says beyond its own code, first among its body's statements:
   * e.g. a type's abilities, `a "card" is a draggable two sided view` (epic `language` P48) --
   * see `TypeDeclaration.abilitiesOf()`.
   * - Duck-typed:  `Block` can't import `TypeDeclaration` without a cycle.
   */
  private static headStatements(statement: P.Match): SP.HoistableStatement[] {
    return (statement.rule as { abilitiesOf?(match: P.Match): SP.HoistableStatement[] }).abilitiesOf?.(statement) ?? []
  }

  /**
   * `statement`'s nested body's statements, if its rule compiles that body FLAT:
   * they go in the block holding `statement`, after it -- see `SpellStatement.flatBody`.
   * - e.g. an outline-style type's bulleted body.
   * - `[]` for any other statement.
   * - Duck-typed:  `Block` can't import `SpellStatement` without a cycle.
   */
  private static flatBodyStatements(statement: P.Match): SP.HoistableStatement[] {
    if (!(statement.rule as { flatBody?: boolean }).flatBody) return []
    const { body } = statement.data as { body?: unknown }
    if (!(body instanceof P.Match) || !body.is(Block)) return []
    const AST = body.AST
    return AST instanceof P.ASTStatementGroup ? [...(AST.statements ?? [])] : []
  }

  ////////////////
  // ## Auto-declared properties
  ////////////////

  /**
   * Each property a `set` in `file` declared, as its type never did, with that `set`.
   * - In source order, nested bodies included.  See `SP.AutoDeclaredProperty`.
   * - Reads only matches and their `data`, as noted while parsing:  `getAST()` may call it.
   */
  static autoDeclarations(file: P.Match): Array<{ statement: P.Match; declared: SP.AutoDeclaredProperty }> {
    const found: Array<{ statement: P.Match; declared: SP.AutoDeclaredProperty }> = []
    const seen = new Set<P.Match>()
    visit(file)
    return found

    /** Note `match`'s auto-declared property, if any, then visit what's inside it -- its body too. */
    function visit(match: P.Match) {
      if (seen.has(match)) return
      seen.add(match)
      const { autoDeclared, body } = match.data as { autoDeclared?: SP.AutoDeclaredProperty; body?: unknown }
      if (autoDeclared) found.push({ statement: match, declared: autoDeclared })
      for (const child of match.matched) if (child instanceof P.Match) visit(child)
      if (body instanceof P.Match) visit(body)
    }
  }

  /**
   * `declared`, as its file compiles it, for `set` statement `statement`:
   *   `Card.declareProp('pile', { type: 'Pile' })` + the accessor, as `P.ASTReactiveProperty` patches one on.
   * - Under `statement`'s `SPELL: DECLARES` comment:  HERE, not on the `set` line, which may be in a method's body.
   * - Why:  a body's AST is memoized, and kept when an edit above it only moves it,
   *   so a comment there would keep its old `defined` offsets.  A file's AST is built afresh.
   */
  static autoDeclarationAST(statement: P.Match, declared: SP.AutoDeclaredProperty): P.ASTStatementGroup {
    const { typeName, property, checkType } = declared
    const check = checkType ? new P.ASTObjectLiteral(statement) : undefined
    // a type's name as text, so a writer can read the type:  `TSWriter` types the property from it
    check?.addProp("type", new P.ASTTypeNameLiteral(statement, { value: checkType!, quote: "'" }))
    const member = new P.ASTReactiveProperty(statement, { type: typeName, property, check })
    const comment = SP.SpellDeclarations.commentFor(statement)
    const patched = new P.ASTPatchedMember(statement, { member })
    return new P.ASTStatementGroup(statement, { statements: comment ? [comment, patched] : [patched] })
  }

  /** Did `statement` declare a property at its first `set` -- see `autoDeclarations()`? */
  static isAutoDeclaring(statement: P.Match): boolean {
    return !!(statement.data as { autoDeclared?: unknown }).autoDeclared
  }

  ////////////////
  // ## Docstrings
  ////////////////

  /**
   * Docstring of each statement in `block` that DECLARES something (see `Rule.getDeclaration()`), by statement:
   * - the comment-only lines directly above its line, with no blank line between
   * - a `##` section heading ends it:  it's the docstring only if it's DIRECTLY above, e.g. `## Game bits`,
   *   and nothing above a heading joins -- `## Cards` then `// a playing card` documents with just the second
   * - else the comment at the end of its own line
   * - Read when asked, from the lines as they are now:  NOT stored while parsing, as an incremental parse
   *   re-parses an edited comment line on its own, which would leave a stored docstring stale.
   * - Only `block`'s own lines -- ask each nested block for its own.
   */
  getDocComments(block: P.Match): Map<P.Match, DocComment> {
    const docs = new Map<P.Match, DocComment>()
    block.matched.forEach((item, index) => {
      const statement = item instanceof P.Match ? this.statementOf(item) : undefined
      if (
        !statement ||
        !(statement.rule.getDeclaration(statement) || this.describesItsMethod(item as P.Match, statement))
      )
        return
      // the first comments under it, in its body or a block no line took (epic `language` P48)
      const below = this.descriptionBelow(statement, block.matched[index + 1])
      if (below.length) {
        docs.set(statement, { lines: below.map((it) => this.commentText(it)), comments: below })
        return
      }
      const above: P.Match[] = []
      // a body's first lines, its declaration's description, are never also a docstring of the line under them
      const stop = block.data.describes ? Block.descriptionLinesOf(block).length : 0
      for (let before = index - 1; before >= stop; before--) {
        const comment = this.commentOnlyLine(block.matched[before])
        if (!comment) break
        if (this.isHeading(comment)) {
          if (above.length === 0) above.push(comment)
          break
        }
        above.unshift(comment)
      }
      // its line's own comment, `- group "rank"   // Ace is low`
      const onLine = (item as P.Match).matched.filter((it): it is P.Match => this.isComment(it))
      const comments = above.length ? above : onLine
      if (comments.length) docs.set(statement, { lines: comments.map((it) => this.commentText(it)), comments })
    })
    return docs
  }

  /**
   * The comments that are `statement`'s description, the first lines under it (epic `language` P48) -- none if none:
   * - its body's first lines, comments:  `its "state" is`, then `// Its shorthand`, then its lines
   * - else the first lines of the block indented under it that no line took, when they're comments:
   *   `its "hint" is text`, then `// Said beside the score`
   * - See `descriptionLinesOf()`:  up to a blank line or a line of code, never a `#` heading.
   */
  private descriptionBelow(statement: P.Match, next: P.Match | P.Token | undefined): P.Match[] {
    const body = (statement.data as { body?: unknown }).body
    let lines: P.Match[] = []
    if (body instanceof P.Match && body.is(Block)) {
      if (body.data.describes) lines = Block.descriptionLinesOf(body)
    } else if (next instanceof P.Match && next.is(Block)) lines = Block.descriptionLinesOf(next)
    return lines.map((line) => this.commentOnlyLine(line)!)
  }

  /**
   * The lines of `block` that are a description (epic `language` P48):  the whole run of comment-only lines at its
   * top, up to its first blank line, line of code or `#` heading -- none if its first line isn't one.
   * - A comment lower down, after a blank line, is about the code under it:  a plain comment still.
   * - An ingest's dated mark ends it too, `-- NEW as of 2026-11-18`:  it's no one's words (`PlaceWords.markIn()`).
   */
  static descriptionLinesOf(block: P.Match): P.Match[] {
    const lines: P.Match[] = []
    for (const line of block.matched) {
      if (!(line instanceof P.Match) || line.matched.length !== 1) break
      const [only] = line.matched
      const token = only instanceof P.Match && only.tokens.length === 1 ? only.tokens[0] : undefined
      if (!(token instanceof P.CommentToken) || token.commentSymbol.startsWith("#")) break
      if (PlaceWords.markIn(`${token.value}`)) break
      lines.push(line)
    }
    return lines
  }

  /**
   * Is `item` a `##` section heading line followed directly by a comment-only line that isn't one?
   * - Compiles as a banner, NOT as part of a docstring -- see `getAST()`.
   */
  private isBannerHeading(item: P.Match | P.Token | undefined, next: P.Match | P.Token | undefined): boolean {
    const heading = this.commentOnlyLine(item)
    const following = this.commentOnlyLine(next)
    return !!heading && this.isHeading(heading) && !!following && !this.isHeading(following)
  }

  /**
   * Does `item`'s line end in a description, `-- ...`, of a method it makes that declares nothing:
   * a drawing, `to draw its placeholder  -- a grey ace` (epic `language` P55, Q55)?
   */
  private describesItsMethod(item: P.Match, statement: P.Match): boolean {
    const onLine = item.matched.find((it): it is P.Match => this.isComment(it))
    const symbol = onLine && (onLine.tokens[0] as P.CommentToken).commentSymbol
    return symbol === DESCRIPTION_SYMBOL && statement.AST instanceof P.ASTPropertyDefinition
  }

  /** `item`'s statement, if it's a `line` with one. */
  private statementOf(item: P.Match): P.Match | undefined {
    const { statement } = (item as P.Match<P.MatchGroups, BlockMatchData>).data
    return statement instanceof P.Match ? statement : undefined
  }

  /** `item`'s comment, if it's a line holding nothing else. */
  private commentOnlyLine(item: P.Match | P.Token | undefined): P.Match | undefined {
    if (!(item instanceof P.Match) || item.matched.length !== 1) return undefined
    const [only] = item.matched
    return only instanceof P.Match && this.isComment(only) ? only : undefined
  }

  /** Is `item` a comment's match? */
  private isComment(item: P.Match | P.Token): boolean {
    return item instanceof P.Match && item.tokens.length === 1 && item.tokens[0] instanceof P.CommentToken
  }

  /** Is `comment` a section heading -- `#`, `##`, `###` ...? */
  private isHeading(comment: P.Match): boolean {
    return (comment.tokens[0] as P.CommentToken).commentSymbol.startsWith("#")
  }

  /**
   * The group of members line `item` opens, if it opens one (epic `debut` P26):
   * - a group's line, `- group "rank"`, its description the comment on its line,
   *   else the comment-only lines directly above it (`// Ace is low`, then `- group "rank"`)
   * - a heading's, `## turning it over`
   * - The members below it are in it, up to the next:  `getAST()` hands it to their declarations,
   *   its description to the first of them only (`statementsFor()`).
   * - Duck-typed:  `Block` can't import `DefineGroup` without a cycle.
   */
  private groupOpenedBy(block: P.Match, index: number): SP.MemberGroup | undefined {
    const item = block.matched[index] as P.Match
    const heading = this.headingText(item)
    if (heading) return { name: heading }
    const statement = this.statementOf(item)
    const name = statement && (statement.rule as Partial<SP.GroupRule>).groupName?.(statement)
    if (name === undefined) return undefined
    let comments = item.matched.filter((it): it is P.Match => it instanceof P.Match && this.isComment(it))
    // the first lines under it, comments (epic `language` P48):  `group "Names"`, then `// What a person ... calls it`
    const next = block.matched[index + 1]
    const below =
      next instanceof P.Match && next.is(Block)
        ? Block.descriptionLinesOf(next).map((line) => this.commentOnlyLine(line)!)
        : []
    if (!comments.length && below.length) comments = below
    if (!comments.length) {
      for (let before = index - 1; before >= 0; before--) {
        const comment = this.commentOnlyLine(block.matched[before])
        if (!comment || this.isHeading(comment)) break
        comments = [comment, ...comments]
      }
    }
    const description = comments.map((it) => this.commentText(it).trim()).join(" ")
    return description ? { name, description } : { name }
  }

  /**
   * Text of `item`, if it's a heading's line -- `undefined` for any other, or one with no text, e.g. `#####`.
   * - A file's group is one, `group "The piles"` (`groupHeadingOf()`).
   */
  private headingText(item: P.Match): string | undefined {
    const group = this.groupHeadingOf(item)
    if (group) return (group.rule as unknown as SP.GroupRule).groupName(group)
    const comment = this.commentOnlyLine(item)
    return (comment && this.isHeading(comment) && this.commentText(comment).trim()) || undefined
  }

  /**
   * `item`'s statement, if it's a group with no template, a file's heading:  `group "The piles"` (epic `language` P55).
   * - Duck-typed, as `groupOpenedBy()`:  a group's rule that says `isFileHeading()`.
   */
  private groupHeadingOf(item: P.Match): P.Match | undefined {
    const statement = this.statementOf(item)
    const rule = statement?.rule as Partial<SP.GroupRule> & { isFileHeading?: (match: P.Match) => boolean }
    return statement && rule.isFileHeading?.(statement) ? statement : undefined
  }

  /** Text of `comment`, without its comment symbol. */
  private commentText(comment: P.Match): string {
    return (comment.tokens[0] as P.CommentToken).value
  }
}

/** What `Block.statementsFor()` needs to know about the block it's compiling. */
type StatementsContext = {
  /** The block's match. */
  block: P.Match
  /** Its statements' docstrings -- see `getDocComments()`. */
  docs: Map<P.Match, DocComment>
  /** Every comment in `docs`. */
  docComments: Set<P.Match>
  /** Is it a file's top level? */
  isFileTopLevel: boolean
  /** The group of members the line being compiled is under, if any -- see `groupOpenedBy()`. */
  group?: SP.MemberGroup
}

/** A statement's docstring -- see `Block.getDocComments()`. */
export type DocComment = {
  /** Its lines of text, without comment symbols. */
  lines: string[]
  /** Comment matches it came from. */
  comments: P.Match[]
}

/**
 * What `block` and `line` rules stash on their matches.
 * - Shared by `Block` and `BlockLine` because errors bubble up through both.
 */
export type BlockMatchData = {
  /** Parse errors found while parsing this block / line, including those from nested blocks. */
  errors?: P.Match[]
  /** Set on a `block` match by `SpellStatement.parseNestedBlock()` so it compiles wrapped in `{}`. */
  enclose?: boolean
  /** On a `line` match:  its statement, if one parsed -- see `BlockLine.reparseBody()`. */
  statement?: P.Match
  /** On a `line` match with a nested body:  where that body's errors start in `errors`. */
  bodyErrorsAt?: number
  /** On a `line` match with a nested body:  journal mark just before the body was parsed, if journaled. */
  bodyMark?: P.JournalMark
  /** On a `line` match with a nested body:  journal mark just after it -- see `SP.CommittedStatement.bodyEndMark`. */
  bodyEndMark?: P.JournalMark
  /** On a `line` match:  what its statement's `mutateScopeFromBody()` recorded, if anything. */
  fromBody?: string
  /**
   * On a `line` match:  its statement's rule read the block under it to say what the line is (epic `language` P48),
   * so an edit to that block re-parses the line whole -- see `SP.SpellStatement.below`.
   */
  readsBelow?: boolean
  /**
   * On a `block` match, a declaration's body:  its first line, a comment, is the declaration's description
   * (epic `language` P48), so it compiles above the declaration, not here -- see `Block.getDocComments()`.
   */
  describes?: boolean
  /**
   * On a `block` match, a body that gives back its last line's value:  that line's value, a call or an expression.
   * - Set by `SpellStatement.parseNestedBlock()`;  `Block.getAST()` writes its `return` (epic `language` I47).
   */
  returnsLast?: P.Match
}

/** A rule whose line changes the line above it:  see `IfThatFails.catchesLineAbove()`. */
type CatchesLineAbove = {
  catchesLineAbove?(match: P.Match, statements: P.ASTNode[], from: number): boolean
}

/** A line's description comment, `-- ...`:  `a "column" is a pile  -- A column, built down from king to ace`. */
const DESCRIPTION_SYMBOL = "--"
