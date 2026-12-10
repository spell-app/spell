import type { P } from "spell/parser/parser"

/**
 * What each `{subrule}` matched at each place, remembered while ONE statement is parsed (epic `language` P69):
 * so a rule tried at the same place again gets its match back, instead of parsing it again.
 * - Why:  rules try alternatives that read the same words over and over, a field's value as a whole expression, then
 *   cut short before each `,` (`Sequence.giveBack()`), each re-reading what follows.
 *   Without it, each field of `a new run with name = a or b, source = ...` multiplied the work by 2 to 10.
 * - Normal parsing's twin of the expecting-mode memo, `P.Expectations.memoized()`.
 * - Dynamic scope:  `current` is set ONLY while `during()` runs, which `Parser.parse()` does around each parse;
 *   a parse within a parse (a statement's, inside its line's) has a memo of its own, so each lives one statement.
 * - Read by `Subrule.parse()`;  NEVER state on rules, which stay frozen.
 */
export class ParseMemo {
  /** The memo for the parse under way, if any. */
  static current: ParseMemo | undefined

  /**
   * Run `work` with a fresh memo, putting back the one before after:  `Parser.parse()` does it around each parse.
   * - So what's remembered is let go as soon as the parse is done.
   */
  static during<T>(work: () => T): T {
    const outer = ParseMemo.current
    ParseMemo.current = new ParseMemo()
    try {
      return work()
    } finally {
      ParseMemo.current = outer
    }
  }

  /**
   * Run `parse` with what it reads besides its tokens set to `context`, e.g. spell's `SuffixLeft`, the operand an
   * operator follows.
   * - What's remembered under one context is never handed out under another:  a rule may parse differently after a
   *   different left side.
   * - By identity, so a rule that marks its context (`, filtered here` marks the read it follows) runs again for each:
   *   a copy of the same left side is another context.
   * - Any object:  a line that changes how what's inside it reads passes one of its own, e.g. spell's list line
   *   `add ... to names before "c"`, where a text cut gives way (`TextBeforeOrAfter.whileAddingToAList()`).
   */
  static within<T>(context: object | undefined, parse: () => T): T {
    const memo = ParseMemo.current
    if (!memo) return parse()
    const outer = memo.context
    memo.context = context
    try {
      return parse()
    } finally {
      memo.context = outer
    }
  }

  /**
   * Parse the rule `name` at the head of `tokens`, remembered as a `{subrule}` naming it is (`Subrule.parse()`).
   * - For a rule that parses another on tokens it cut itself, e.g. spell's possessive owner, up to each `'s`:
   *   the same cut, asked by an owner tried on a longer slice, is parsed once.
   */
  static parseRule(scope: P.Scope, name: string, tokens: P.Token[]): P.Match | undefined {
    const rule = scope.getRuleOrDie(name)
    const memo = ParseMemo.current
    if (!memo || !rule.memoized || !tokens.length) return rule.parse(scope, tokens)
    return memo.parse(name, scope, tokens, () => rule.parse(scope, tokens))
  }

  /** What the rules read besides their tokens right now -- see `within()`. */
  private context: object | undefined
  /** Each subrule's match (or none), by context + scope + first token, then token count + rule name. */
  private memo = new Map<object | undefined, Map<P.Scope, Map<P.Token, Map<string, MemoEntry>>>>()

  /**
   * `parse()` the rule `name` at the head of `tokens` -- or, if we have already, a COPY of the same match again.
   * - Keyed as `P.Expectations.memoized()` is:  scope, first token, token count, rule name.
   *   Every slice of a statement's tokens runs on from one place, so those pin it down;
   *   the last token is checked too, for tokens a rule put together itself.
   * - A copy every time, the first too (`P.Match.copy()`):  callers set things on the match they get, e.g.
   *   `Subrule.parse()` its `matchGroup`, a `Choice` its `choiceRule`, so the one remembered stays as it was made.
   *   - Its `data` is the one remembered's, so what the rule noted as it parsed (a warning, asked later) sees what's
   *     marked on any copy.
   * - No match is remembered too:  most tries fail, and fail again.
   */
  parse(name: string, scope: P.Scope, tokens: P.Token[], parse: () => P.Match | undefined): P.Match | undefined {
    let byScope = this.memo.get(this.context)
    if (!byScope) this.memo.set(this.context, (byScope = new Map()))
    let byToken = byScope.get(scope)
    if (!byToken) byScope.set(scope, (byToken = new Map()))
    const first = tokens[0]!
    let byName = byToken.get(first)
    if (!byName) byToken.set(first, (byName = new Map()))
    const key = `${tokens.length}:${name}`
    const last = tokens.at(-1)!
    let entry = byName.get(key)
    if (!entry || entry.last !== last) {
      entry = { match: parse(), last }
      byName.set(key, entry)
    }
    return entry.match?.copy()
  }
}

/** One remembered parse -- see `ParseMemo.parse()`. */
type MemoEntry = {
  /** What it matched, never handed out itself:  copies only, sharing its `data`. */
  match: P.Match | undefined
  /** The last token it was handed. */
  last: P.Token
}
