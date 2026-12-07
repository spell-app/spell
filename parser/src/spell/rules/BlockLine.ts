import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { Wording } from "spell/parser/spell/rules/expressions"
import { SpellType, SubjectRule } from "spell/parser/spell/rules/types"
import { SpellStatement, commitStatement } from "./Statement"
import { Block, type BlockMatchData } from "./Block"
import { SpellJSX } from "./JSX"
import { JoinedLines } from "./JoinedLines"
import { ParseError } from "./ParseError"

/**
 * A blank line, compiling to `P.ASTBlankLine`.
 * - The parser's own `P.BlankLine` has no `getAST()`, and spell always converts to AST before compiling.
 * - Subclass rather than patching `P.BlankLine.prototype`, which would change it for every language.
 * - Class named `SpellBlankLine`, so it doesn't read as the parser's `P.BlankLine`.
 */
export class SpellBlankLine extends P.BlankLine {
  static ruleName = "blank_line"

  getAST(match: P.MatchFor<this>) {
    return new P.ASTBlankLine(match)
  }
}

/**
 * Parse a single `LineToken` in a `BlockToken` as:
 * - a `statement`
 * - an optional `comment` at the end of the line
 * - if the statement takes a nested body and the next item in `lines` is a `BlockToken`, we'll let the
 *   statement attempt to parse that next line as well -- see `commitStatement()`.
 */
export class BlockLine extends P.Rule<P.RuleProps, never, BlockMatchData> {
  /** Registered as `line`:  the class name would give `block_line`. */
  static ruleName = "line"

  /**
   * The innermost `line` match at `offset` in a file's `match`, e.g. the line the cursor is on -- `undefined` if none.
   * - At the very end of a line the stack starts with the NEXT `line`:  back up one character and look again.
   * - The app's spell tree pane and the language server's `spell/lineTree` both use it.
   */
  static lineAt(match: P.Match, offset: number): P.Match | undefined {
    let stack = match.matchStackForOffset(offset).reverse()
    if (stack[0]?.rule instanceof BlockLine) stack = match.matchStackForOffset(offset - 1).reverse()
    return stack.find((each) => each.rule instanceof BlockLine)
  }

  /**
   * SIDE EFFECT: calls `statement.rule.mutateScope()` on the parsed statement,
   * so a locked-in statement can e.g. add variables to `scope` as it's parsed.
   * - A nested block's errors are folded in too.
   * - SIDE EFFECT:  then notes a warning on the statement for each article which doesn't agree with its noun,
   *   e.g. `a apple` -- see `SP.SpellWarnings.noteArticles()`.
   */
  parse(scope: P.Scope, lines: P.Token[]): P.Match | undefined {
    const written = lines[0]
    if (!written) return undefined
    const matched: (P.Match | P.Token)[] = []
    const errors: P.Match[] = []
    const tokensMatched: P.Token[] = [written]
    let lineStatement: P.Match | undefined
    let lineBodyMark: P.JournalMark | undefined
    let lineBodyEndMark: P.JournalMark | undefined
    let fromBody: string | undefined
    let bodyErrorsAt: number | undefined
    // a rule read what's indented under the line, to say what the line is -- see `SpellStatement.below`
    let readsBelow = false
    if (!(written instanceof P.LineToken)) {
      console.warn("BlockLine.parse(): got non-line", written)
      return undefined
    }
    // a page's head or tag line reads as its code-spell twin, with the body that takes:  only in a page file, so
    // plain Spell's lines pay nothing for it;  or a line the page tokenizer read in plain Spell, a `<for>` inside an
    // element's lines (epic `language` P45)
    const [head] = written.tokens
    const isPage =
      (scope.parser as SP.SpellParser | undefined)?.form === "page" ||
      head instanceof SP.PageTagToken ||
      head instanceof SP.PageCloserToken
    const twin = isPage ? SP.PageTwin.of(scope, written, lines[1]) : undefined
    if (isPage) errors.push(...SP.PageTwin.errorsIn(scope, written))
    const line = twin?.line ?? written
    const nextItem = twin ? twin.body : lines[1]
    if (twin?.swallowsNextItem) tokensMatched.push(lines[1]!)
    if (twin?.skipped) {
      if (twin.takesNextItem) tokensMatched.push(lines[1]!)
      const result: P.MatchFor<this> = new P.Match({ rule: this, matched: errors, tokens: tokensMatched, scope })
      if (errors.length) result.data.errors = errors
      return result
    }
    const { tokens } = line
    // Blank line
    if (tokens.length === 0) {
      // NOTE: only `line.newline` is ever a usable `Token` here.
      // `line.leading` (once a fallback) is a plain `string`:
      // pushing it into `matched` / `tokens` below would fail `Match`'s own runtime assertions.
      const token = line.newline
      if (token) {
        matched.push(
          new P.Match({
            rule: scope.getRuleOrDie("blank_line"),
            matched: [token],
            tokens: [token],
            scope
          })
        )
      }
    }
    // parse as a `statement` with optional `comment`
    else {
      const start = 0
      let end = tokens.length

      // pop the comment (a single token) off of the end if found
      const comments: P.Match[] = []
      const comment = end > 0 ? scope.parser?.parse([tokens[end - 1]!], "comment", scope) : undefined
      if (comment) {
        comments.push(comment)
        end -= 1
        // a note after the code, `// ...`:  the old way, its place now the first line inside (epic `language` T166)
        // one of Spell's old forms:  a warning, or an error once Spell drops it (`SP.OldForms`, epic `language` P68)
        const lineEndNote = line === written ? SP.LineEndComments.endingLine(line) : undefined
        if (lineEndNote) {
          const error = SP.OldForms.report(comment, [lineEndNote], {
            id: "line-end-comment",
            message: SP.Language.of(scope).parserMessage("line-end-comment"),
            replacement: `-- ${String(lineEndNote.value ?? "").trim()}`.trimEnd()
          })
          if (error) errors.push(error)
        }
      }
      // add comments BEFORE statement
      matched.push(...comments)

      // parse the statement (which may parse an inline body as well)
      const unparsed = tokens.slice(start, end)
      // an outline's bullet, e.g. `- it has a deck`:  kept as a token, never part of the statement
      if (BlockLine.isBullet(unparsed)) matched.push(unparsed.shift()!)
      // what's indented under it, for a line with no colon that takes it as its body (epic `language` P48)
      const outerBelow = SpellStatement.below
      const outerReadBelow = SpellStatement.readBelow
      SpellStatement.below = nextItem instanceof P.BlockToken ? nextItem : undefined
      SpellStatement.readBelow = false
      let statement: P.Match | undefined
      try {
        statement = scope.parser?.parse(unparsed, "statement", scope)
      } finally {
        readsBelow = SpellStatement.readBelow
        SpellStatement.below = outerBelow
        SpellStatement.readBelow = outerReadBelow
      }
      // a statement its rule refused, saying why -- see `SpellStatement.refuse()`:  an error, never committed
      if (statement?.is(ParseError)) {
        errors.push(statement)
        matched.push(statement)
        unparsed.splice(0, statement.length)
        statement = undefined
      }
      if (statement) {
        lineStatement = statement
        // a call on its own line:  what it gives back is `the result` (epic `language` P64)
        SpellStatement.noteRunAsStatement(statement)
        matched.push(statement)
        unparsed.splice(0, statement.length)
      }

      // add anything unparsed at the end as a parse error -- saying why, for an outline line out of its body
      if (unparsed.length && !statement && BlockLine.isOutlineLineOutsideBody(scope, unparsed)) {
        const message = SP.Language.of(scope).parserMessage("outline-line-outside")
        const error = SP.spellParser.createParseError(scope, unparsed, message)
        errors.push(error)
        matched.push(error)
      } else if (unparsed.length) {
        // a line no list's words are on, ending in `:` with values one to a line under it (`for each size in:`):
        // what's under it is its steps -- one error for them all, the lines its own
        const misplaced = statement ? undefined : SP.DashedList.misplacedUnder(scope, nextItem, { words: unparsed })
        const error = misplaced
          ? SP.spellParser.createParseError(scope, unparsed, misplaced)
          : scope.parser?.parse(unparsed, "parse_error", scope)
        if (misplaced && !twin) tokensMatched.push(nextItem!)
        if (error) {
          errors.push(error)
          matched.push(error)
        }
      }

      if (statement) {
        // Errors inside JSX `{...}` -- reported here, but compiled where they are, so NOT added to `matched`.
        errors.push(...SpellJSX.parseErrorsIn(statement))
        // one of spell's old words, e.g. `parts` in `it has parts "front"`:  an old form naming its new word, the line
        // still compiled -- a warning, or an error once Spell drops it (`SP.OldForms`)
        errors.push(...SpellType.reportRetiredWords(statement))

        const inlineBody = statement.rule instanceof SpellStatement ? statement.rule.getBody(statement) : undefined
        const committed = commitStatement(statement, nextItem)
        // once committed:  a type this line declares has its gender -- see `SpellWarnings.noteArticles()`
        SP.SpellWarnings.noteArticles(statement)
        // a list one item to a line, its items under the line:  what's wrong with them, and its lines, the line's own
        errors.push(...SP.DashedList.errorsIn(statement))
        // a bracketed list of things ending the line:  one of Spell's old forms, written one to a line now
        const bracketed = SP.DashedList.reportBracketedThings(statement)
        if (bracketed) errors.push(bracketed)
        if (committed.listBelow) {
          if (!twin) tokensMatched.push(nextItem!)
          else if (twin.takesNextItem) tokensMatched.push(lines[1]!)
        }
        const nestedBlockMatch = committed.body
        // values one to a line under a line that took them as no body:  `its "sizes" is:` reads a value worked out
        if (!nestedBlockMatch && !committed.listBelow && nextItem instanceof P.BlockToken) {
          const misplaced = SP.DashedList.misplacedUnder(scope, nextItem, { statement })
          const header = statement.tokens.filter((token) => !(token instanceof P.BlockToken))
          if (misplaced) errors.push(SP.spellParser.createParseError(scope, header, misplaced))
          if (misplaced && !twin) tokensMatched.push(nextItem)
        }
        lineBodyMark = committed.bodyMark
        lineBodyEndMark = committed.bodyEndMark
        fromBody = committed.fromBody
        if (nestedBlockMatch) {
          // add any errors in the nestedBlock to `errors`
          bodyErrorsAt = errors.length
          // values one to a line, where the body is steps or a value worked out:  one error saying what to write
          // its own errors as parsed:  never `Block.getParseErrors()`, whose refusals are worked out once the project has parsed
          const misplaced = (nestedBlockMatch.data as { errors?: P.Match[] }).errors?.length
            ? SP.DashedList.misplacedUnder(scope, nextItem, { statement })
            : undefined
          const header = statement.tokens.filter((token) => !(token instanceof P.BlockToken))
          if (misplaced) errors.push(SP.spellParser.createParseError(scope, header, misplaced))
          else if (nestedBlockMatch.is(Block)) errors.push(...(nestedBlockMatch.data.errors ?? []))
          // a body that's ONE expression, e.g. `return` with its markup on the lines below:  errors in its JSX
          else
            errors.push(
              ...SpellJSX.parseErrorsIn(nestedBlockMatch),
              ...SpellStatement.typedMarkErrorsOf(nestedBlockMatch)
            )
          // add the nestedBlock to `tokensMatched` to account for it in the output:  a twin's, the block it took
          if (!twin) tokensMatched.push(nextItem!)
          else if (twin.takesNextItem) tokensMatched.push(lines[1]!)
        }

        // Add parse error if we got both an inline body and a nested one
        if (inlineBody && nestedBlockMatch) {
          const error = SP.spellParser.createParseError(
            scope,
            [line, nextItem].filter((item): item is P.Token => item !== undefined),
            SP.Language.of(scope).parserMessage("inline-and-nested-body")
          )
          errors.push(error)
          matched.push(error)
        }
      }
    }
    const result: P.MatchFor<this> = new P.Match({
      rule: this,
      matched,
      tokens: tokensMatched,
      scope
    })
    if (errors.length) result.data.errors = errors
    if (lineStatement) result.data.statement = lineStatement
    if (bodyErrorsAt !== undefined) result.data.bodyErrorsAt = bodyErrorsAt
    if (lineBodyMark) result.data.bodyMark = lineBodyMark
    if (lineBodyEndMark) result.data.bodyEndMark = lineBodyEndMark
    if (fromBody !== undefined) result.data.fromBody = fromBody
    if (readsBelow) result.data.readsBelow = true
    return result
  }

  /**
   * Do `tokens` start with an outline's bullet:  a `-` with a space after it, and more after that?
   * - e.g. `- it has a deck`, in an outline-style type's body (epic page `outline-spell`) -- or any line:
   *   a statement never starts `- `.
   * - NOT `-5`, nor a lone `-`.
   */
  static isBullet(tokens: P.Token[]): boolean {
    const [first] = tokens
    return tokens.length > 1 && first instanceof P.SymbolToken && first.value === "-" && !!first.whitespace
  }

  /**
   * Is `tokens` an outline body's line, e.g. `it has a deck` or `its "suit" is ...`, NOT in a type's body,
   * so it didn't parse?
   * - Its error then says where it belongs (epic page `outline-spell`, P6).
   * - `it` / `its` (`subject_it`, `subject_its`), then a quoted name or phrase, or `has` / `belongs`
   *   (`has_or_belongs`):  each language's own words.
   */
  static isOutlineLineOutsideBody(scope: P.Scope, tokens: P.Token[]): boolean {
    const [subject, next] = tokens
    const isSubject =
      SubjectRule.reads(scope, "subject_it", subject) || SubjectRule.reads(scope, "subject_its", subject)
    if (!isSubject || P.SubjectScope.of(scope) || scope instanceof P.MethodScope) return false
    return next instanceof P.TextToken || Wording.lengthAt(scope, "has_or_belongs", tokens, 1) > 0
  }

  /**
   * Re-parse ONLY the nested body of `line` from `blockToken`,
   * keeping its header statement's match -- and so the scope changes that made -- as they are.
   * - SEE:  `P.IncrementalParse`.
   * - Returns a new `line` match, or `undefined` if that's not safe, so caller does a full parse:
   *   - no statement, or its body isn't an indented block of statements
   *   - body shares the header's scope, so its variables land outside it
   *   - old or new body `changesGlobalScope()`, e.g. declares a type or a method
   *   - what the statement records once its body has parsed changed, e.g. the type a method returns:
   *     later lines may read it -- see `SpellStatement.mutateScopeFromBody()`
   * - The new body gets a FRESH nested scope:  we re-parse on a clone of the statement, without its old body.
   * - SIDE EFFECT:  the old statement's `replacedBy` is the clone, so its scope records read the new body.
   */
  reparseBody(line: P.MatchFor<this>, blockToken: P.BlockToken): P.Match | undefined {
    const { statement, bodyErrorsAt } = line.data
    if (!statement || !(statement.rule instanceof SpellStatement) || bodyErrorsAt === undefined) return undefined
    // what the line IS depends on what's under it, e.g. a property worked out by the lines under it (P48)
    if (line.data.readsBelow) return undefined
    const oldBody = statement.rule.getBody(statement)
    if (!oldBody?.is(Block) || line.tokens[1] !== oldBody.tokens[0]) return undefined
    if (statement.nestedScope === statement.scope || P.IncrementalParse.changesGlobalScope(oldBody)) return undefined

    // Statement without its old body, re-bodied.
    const header = BlockLine.headerOf(statement, oldBody)
    const newBody = statement.rule.parseNestedBlock(header, blockToken)
    if (!newBody?.is(Block) || P.IncrementalParse.changesGlobalScope(newBody)) return undefined
    const fromBody = statement.rule.mutateScopeFromBody(header)
    if (fromBody !== line.data.fromBody) return undefined
    return BlockLine.rebodied(line, header, oldBody, newBody, blockToken, fromBody)
  }

  /**
   * Re-parse ONLY the innermost body an edit changed inside `line`'s body, `blockToken` now:
   * e.g. one action's steps in a type's outline, keeping the type, its other members and everything after it.
   * - SEE:  `P.IncrementalParse`, "body";  `reparseBody()` does the body it re-parses.
   * - Goes down one body at a time while only ONE body under it changed, the rest of the text the same:
   *   `line`'s body, then the member whose body changed, and so on.
   *   - A body it goes through must be read as a plain block (`parseNestedBlock()`), record nothing once it's parsed
   *     (`mutateScopeFromBody()`), and its lines can't depend on what's under them (`readsBelow`), nor join
   *     (`JoinedLines`):  e.g. a type's outline, an event's steps;  NOT an action's or a property's.
   *   - The body it re-parses is the deepest that can be (`reparseBody()`):  the steps of `if` share their action's
   *     scope, so the action's are.
   * - Never `line`'s own body:  `undefined` then, and the caller re-parses it, as before.
   * - Rewinds and replays `journal` itself:  re-parsed => it holds the new body, the rest as it was;
   *   `undefined` => unchanged.
   * - SIDE EFFECT:  moves the kept tokens after the change to their places in `text`.
   */
  reparseInnerBody(
    line: P.Match,
    blockToken: P.BlockToken,
    { oldText, text, journal }: { oldText: string; text: string; journal: P.ParseJournal }
  ): P.Match | undefined {
    const moved: P.Token[][] = []
    const result = BlockLine.rebodyInside(line, blockToken, { oldText, text, journal, moved })
    if (!result) return undefined
    const delta = text.length - oldText.length
    for (const tokens of moved) line.scope.parser!.tokenizer.moveTokens(tokens, delta, text)
    return result.line
  }

  /**
   * `line` with its body re-parsed somewhere inside it, the body token it has now -- see `reparseInnerBody()`.
   * - `moved`:  each run of kept tokens after the change, for the caller to move once it's settled.
   */
  private static rebodyInside(
    line: P.Match,
    blockToken: P.BlockToken,
    context: InnerBodyContext
  ): { line: P.Match; body: P.BlockToken } | undefined {
    const { oldText, text } = context
    const statement = line.data.statement as P.Match | undefined
    const oldToken = line.tokens[1]
    if (!statement || !(statement.rule instanceof SpellStatement) || !(oldToken instanceof P.BlockToken))
      return undefined
    if (line.data.bodyErrorsAt === undefined || line.data.readsBelow) return undefined
    const { rule } = statement
    // a body read as a plain block, recording nothing once it's parsed:  rebuilt here as that read builds it
    if (rule.parseNestedBlock !== SpellStatement.prototype.parseNestedBlock || rule.bodySpec?.nestedAs !== "block")
      return undefined
    if (rule.mutateScopeFromBody !== SpellStatement.prototype.mutateScopeFromBody) return undefined
    if ((line.scope.parser as SP.SpellParser | undefined)?.form === "page") return undefined
    const oldBody = rule.getBody(statement)
    if (!oldBody?.is(Block) || oldBody.tokens[0] !== oldToken) return undefined
    // lines joined, before or after the edit:  how they're cut may change (`and ...` lines under a line)
    const joins = (token: P.BlockToken) => JoinedLines.of(oldBody.scope, token.tokens) !== token.tokens
    if (joins(oldToken) || joins(blockToken)) return undefined

    // the ONE item under it that changed:  a body, with the text around it the same
    const oldItems = oldToken.tokens
    const newItems = blockToken.tokens
    if (oldItems.length !== newItems.length) return undefined
    const at = oldItems.findIndex((item, index) => itemText(item, oldText) !== itemText(newItems[index]!, text))
    const [oldItem, newItem] = [oldItems[at], newItems[at]]
    if (!(oldItem instanceof P.BlockToken && newItem instanceof P.BlockToken)) return undefined
    const end = (token: P.Token) => token.start + token.length
    if (oldText.slice(0, oldItem.start) !== text.slice(0, newItem.start)) return undefined
    if (oldText.slice(end(oldItem)) !== text.slice(end(newItem))) return undefined
    const lines = oldBody.matched as P.Match[]
    const child = lines.find((item) => item.tokens[1] === oldItem)
    if (!child?.is(BlockLine)) return undefined
    // the last line of a body that gives back its last line's value was read as that value:  not rebuilt here
    const index = lines.indexOf(child)
    if (index === lines.length - 1 && rule.returnsLastLine(statement)) return undefined

    const inner = BlockLine.rebodyInside(child, newItem, context) ?? BlockLine.rebodyHere(child, newItem, context)
    if (!inner) return undefined

    // this body again, the new line in the old one's place, its kept tokens moved by the caller
    context.moved.push(oldItems.slice(at + 1))
    const body = new P.BlockToken({
      ...oldToken.record,
      tokens: oldItems.map((item, i) => (i === at ? inner.body : item))
    })
    const matched = lines.map((item) => (item === child ? inner.line : item))
    const newBody = (oldBody.rule as Block).assembleBlock(oldBody.scope, body, matched)!
    const { enclose, describes, returnsLast } = oldBody.data
    if (enclose) newBody.data.enclose = enclose
    if (describes) newBody.data.describes = describes
    if (returnsLast) newBody.data.returnsLast = returnsLast
    const header = BlockLine.headerOf(statement, oldBody)
    // its lines were read in the old statement's scope:  the clone keeps it
    header.derived("nestedScope", () => statement.nestedScope)
    header.addMatch(newBody, "body")
    header.data.body = newBody
    return {
      line: BlockLine.rebodied(line, header, oldBody, newBody, body, line.data.fromBody as string | undefined),
      body
    }
  }

  /**
   * `line`'s own body re-parsed for `blockToken`, journaled:  rewound to its `bodyMark`, re-parsed, then the rest
   * replayed from its `bodyEndMark` -- see `reparseBody()`.
   * - `undefined` when it can't be, with the journal as it was.
   */
  private static rebodyHere(
    line: P.MatchFor<BlockLine>,
    blockToken: P.BlockToken,
    { journal }: InnerBodyContext
  ): { line: P.Match; body: P.BlockToken } | undefined {
    const { bodyMark, bodyEndMark } = line.data
    if (!bodyMark || !bodyEndMark || !journal.has(bodyMark) || !journal.has(bodyEndMark)) return undefined
    const undone = journal.rewindTo(bodyMark)
    const result = (line.rule as BlockLine).reparseBody(line, blockToken)
    if (!result) {
      journal.rewindTo(bodyMark)
      journal.replay(undone)
      return undefined
    }
    journal.replay(undone.slice(undone.indexOf(bodyEndMark)))
    return { line: result, body: blockToken }
  }

  /** A clone of `statement` without its body `oldBody`, to give a new one. */
  private static headerOf(statement: P.Match, oldBody: P.Match): P.Match {
    const bodyTokens = new Set(oldBody.tokens)
    const header = statement.clone({
      matched: statement.matched.filter((item) => item !== oldBody),
      tokens: statement.tokens.filter((token) => !bodyTokens.has(token))
    })
    header.data.body = undefined
    return header
  }

  /**
   * `line` again, its statement now `header` with `newBody` (on `blockToken`) in place of `oldBody`.
   * - `fromBody`:  what its statement recorded once the new body parsed.
   * - Its errors:  the old body's swapped for the new body's, in place.
   * - SIDE EFFECT:  the old statement's `replacedBy` is `header`:  see `P.Match.current`.
   */
  private static rebodied(
    line: P.Match,
    header: P.Match,
    oldBody: P.Match,
    newBody: P.Match,
    blockToken: P.BlockToken,
    fromBody: string | undefined
  ): P.Match {
    const { statement, bodyErrorsAt } = line.data as BlockMatchData
    const errors = [...((line.data as BlockMatchData).errors ?? [])]
    const { errors: oldErrors } = oldBody.data as BlockMatchData
    errors.splice(bodyErrorsAt!, oldErrors?.length ?? 0, ...((newBody.data as BlockMatchData).errors ?? []))
    const result = line.clone({
      matched: line.matched.map((item) => (item === statement ? header : item)),
      tokens: [line.tokens[0]!, blockToken]
    })
    result.data.statement = header
    result.data.errors = errors.length ? errors : undefined
    result.data.fromBody = fromBody
    statement!.replacedBy = header
    return result
  }

  /**
   * `Match.compile()` always prefers `getAST()` (below) over calling `rule.compile()` directly, but
   * `Rule.compile()` is abstract, so provide the equivalent fallback for completeness.
   */
  compile(match: P.MatchFor<this>): unknown {
    return match.AST?.compile()
  }

  /** If only one matched item (statement, comment, or blank line), return its AST directly; else group them. */
  getAST(match: P.MatchFor<this>): P.ASTNode {
    // ???  If only one matched item, return it by itself
    const first = match.matched[0]
    if (match.matched.length === 1 && first instanceof P.Match) return first.AST!
    // otherwise
    return new P.ASTStatementGroup(match, {
      // `match.matched` here is always `Match`es (never raw `Token`s) -- not staticaly representable.
      statements: match.matched
        .filter((item): item is P.Match => item instanceof P.Match)
        .map((item) => item.AST) as Array<P.ASTStatement | P.ASTExpression | P.ASTComment | P.ASTBlankLine>
    })
  }
}

/** What `BlockLine.reparseInnerBody()` hands down as it goes:  the texts, the journal, the tokens to move. */
type InnerBodyContext = { oldText: string; text: string; journal: P.ParseJournal; moved: P.Token[][] }

/** `token`'s own text in `text`. */
function itemText(token: P.Token, text: string): string {
  return text.slice(token.start, token.start + token.length)
}
