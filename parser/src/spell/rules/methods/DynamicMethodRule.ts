import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import type { SP } from "spell/parser/spell"
// Import directly to avoid circular import
import { SpellStatement, type SpellStatementProps } from "spell/parser/spell/rules/Statement"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { SpellIdentifier } from "spell/parser/spell/rules/variables"
// Through the folder:  read only when called, once the folder has loaded
import { MemberReadExpression } from "spell/parser/spell/rules/properties"
import { MethodDefinition } from "./MethodDefinition"
import type { MethodRuleDeclared } from "./methods.shared"

/** A test's method name:  `test_card_setup`, from `to test card setup`. */
const TEST_METHOD = /^test_/

/**
 * Rule `constructor` for a plain (non-instance, non-operator) dynamically-defined method's CALL SITE,
 * e.g. matching `notify 1` after `to notify (message): ...` defined it.
 * - `MethodDefinition.getRule()` registers `DynamicMethodRule.specialize({ output, alias, of, params })`
 *   for every generated method that isn't a postfix/infix expression -- see `specialize()`.
 * - TYPED:  a call whose argument is KNOWN to be the wrong type isn't ours,
 *   so `put the chip on the pot` finds Chip's `put`, not Card's -- see `parse()`.
 * - As a statement, its LAST argument is a whole expression:  `notify x + y` => `notify(x + y)`.
 *   - Inside an expression, an operand:  `if double x is 4` => `double(x) == 4`.
 *   - See `operandInExpressions`.
 * - NOTE: not made a generic pass-through like `MethodDefinition`:
 *   every dynamically-generated rule built on top of it uses the same `thisArg`/`callArgs`/`props` syntax convention,
 *   so there's no subclass that needs a different `Groups`/`MatchData`.
 */
export class DynamicMethodRule extends SpellStatement<"thisArg?|callArgs[]?|props?", DynamicMethodData> {
  /** what it is to a reader, in the bubbly look:  its syntax is built while parsing, so its roles are its class's */
  declare roles: SP.BubblyRuleRoles
  @proto static roles: SP.BubblyRuleRoles = { match: "action call" }
  @proto static importableAs = "method_call"
  @proto static operandInExpressions = true
  // a call is a value:  as an action's last line, what it gives back (epic `language` I47)
  @proto static givesValue = true

  /** Generated method name to invoke -- fixed per rule by `specialize()`, shared by every match of it. */
  declare methodName: string
  @proto static methodName?: string
  /** Type the method is ON, e.g. `Card` -- `undefined` for a free function.  See `parse()`. */
  declare thisType: P.Datatype | undefined
  /**
   * `true`:  registered AHEAD of its method's definition, so a line above it can call it (epic page `outline-spell`, P22).
   * - Steps aside once the definition has run:  its own rule, registered then, takes over.  See `test()`.
   * - See `MethodDefinition.callAhead()`.
   */
  declare ahead: boolean
  @proto static ahead = false
  /** Datatype of each `callArgs` slot, in order -- `undefined` where the signature doesn't say.  See `parse()`. */
  declare paramTypes: Array<P.Datatype | undefined> | undefined
  /** TYPE-ONLY: props `parser.addRule()` accepts for this rule -- see `P.Rule`'s `Props`. */
  declare readonly Props: DynamicMethodRuleProps

  /** TYPE-ONLY: what `specialize()` takes -- see `P.SpecializeWith`. */
  declare static readonly SpecializeWith: MethodRuleDeclared & { alias?: string | string[]; ahead?: boolean }
  /**
   * Call to generated method `output`, e.g. `play_fizzbuzz` -- also our `ruleName`.
   * - `of` / `params`:  the method's owner and parameters, as its `P.ScopeMethod` record says --
   *   our `thisType` and `paramTypes`, which `parse()` checks arguments against.
   * - What a project's `SPELL: DECLARES` comment holds for us -- see `SP.SpellDeclarations`.
   *   `of` / `params` are the method record's, in the same comment:  loading hands us the whole of it.
   */
  static specialize<T extends AbstractClass<P.Rule>>(this: T, declared: P.SpecializeWith<T>): T {
    const { output, alias, of, params, ahead } = declared as (typeof DynamicMethodRule)["SpecializeWith"]
    const statics: P.RuleStatics<DynamicMethodRule> = {
      ruleName: output,
      methodName: output,
      alias,
      thisType: of,
      paramTypes: params?.map((param) => param.datatype),
      ...(ahead && { ahead })
    }
    return super.specialize(statics, declared) as unknown as T
  }

  /** What we write into our statement's `SPELL: DECLARES` comment -- see `P.Rule.declarationProps()`. */
  static declarationProps({ output, alias }: (typeof DynamicMethodRule)["SpecializeWith"], syntax: string | undefined) {
    return { syntax, output, alias }
  }

  /** Quick test:  one registered `ahead` of its method steps aside once the method's defined. */
  test(scope: P.Scope, tokens: P.Token[], start = 0) {
    if (super.test(scope, tokens, start) === false) return false
    return !(this.ahead && MethodDefinition.findMethod(scope, this.methodName, this.thisType))
  }

  /**
   * Is `match` a call on THIS thing, its receiver left out (epic page `outline-spell`, P20)?
   * - e.g. `deal the cards` in the solitaire's `reset`,
   *   after `- animation deal the cards:` in its body, whose receiver is optional (`MethodDefinition.takeSubject()`).
   * - That is:  a method of a type, with no `thisArg` matched.
   */
  onThis(match: P.MatchFor<this>): boolean {
    return !!this.thisType && !match.groups.thisArg
  }

  /**
   * Is `scope` inside a method of our type (or a sub-type), where `this` is one of ours?
   * - The nearest method with a `this`:  a loop's body has none of its own.
   */
  insideOurType(scope: P.Scope): boolean {
    const type = P.MethodScope.thingTypeOf(scope)
    return !!type && !!this.thisType && type.isA(this.thisType)
  }

  /**
   * Match, unless an argument is the wrong type.
   * - Then note the method we call, while we can look it up (`MethodDefinition.findMethod()`):
   *   on `thisArg`'s type, if it has one, else a free function.
   * - Wrong type:  KNOWN, and can't be what the method takes (`scope.couldBeA()`),
   *   e.g. a `Chip` for Card's `put (a card) on (a pile)`, or a `Deck` for its pile.
   * - Unknown always fits, so untyped code parses as it did.
   * - Its receiver left out (`onThis()`):  only inside our type's own methods,
   *   or anywhere on a one-of-a-kind app's one instance (`theOnlyOne()`),
   *   unless the type the call is inside reads the same words itself (`ownReadingWins()`).
   * - A call that's all words, no arguments, is `specific`:  the project's own phrase beats a built-in reading of
   *   the same words (Owen, epic page `outline-spell`):  `draw its placeholder` is the pile's `drawItsPlaceholder()`,
   *   not drawing a property `placeholder`.  One with arguments isn't:  `draw the card` stays `draw_thing`'s.
   *   - Nor one whose words go on, past it (epic `language` I20):  in `add the new recipe to the recipes`,
   *     `add the new recipe` is the start of a longer sentence, which the longest reading takes.
   */
  parse(scope: P.Scope, tokens: P.Token[]) {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match || !this.argumentsFit(match)) return undefined
    // a typed slot given a member nobody declares:  any other reading of the words wins (epic `language` T90)
    if (this.takesUndeclaredMember(match)) match.priority = Priority.overridable
    // on this thing:  inside our type's own methods, or anywhere on a one-of-a-kind app (`solitaire is an app`)
    if (this.onThis(match) && !this.insideOurType(scope)) {
      const only = this.theOnlyOne(scope)
      if (!only || this.ownReadingWins(match, tokens)) return undefined
      match.data.onlyOne = only.output ?? only.name
      SpellIdentifier.refuseIfNotMadeYet(match, only)
    } else if (this.onThis(match)) {
      // in a template's test:  on the test's own thing, `it` (epic `language` T86)
      match.data.onlyOne = P.MethodScope.withThing(scope)?.thingName
    }
    const thisDatatype = this.onThis(match) ? this.thisType : match.groups.thisArg?.datatype
    match.data.method = MethodDefinition.findMethod(scope, this.methodName, thisDatatype)
    const { thisArg, callArgs, props } = match.groups
    if (!thisArg && !callArgs?.length && !props && !DynamicMethodRule.wordsGoOn(match, tokens)) {
      match.priority = Priority.specific
    }
    return match
  }

  /**
   * Inside another type's method, does that type's own action read `match`'s words, as far or further?
   * - Then it's what the call means, not ours on the one of a kind (Owen, 2026-12-06):
   *   a view's `flip heading`, inside the view, is its own `to flip (heading as text)`,
   *   not a page's `to flip (key as text)`.
   * - Its own reading is a call rule on its type (or a super-type) which matches these tokens with the receiver
   *   left out:  one defined, or one registered `ahead` of its definition.
   * - Only the rules that can start with the call's first word are tried, and only here:  a call left without its
   *   receiver, on a one of a kind, inside another type's method.
   * - A lookup:  call it WHILE PARSING.
   */
  private ownReadingWins(match: P.MatchFor<this>, tokens: P.Token[]): boolean {
    const { scope } = match
    const inside = P.MethodScope.thingTypeOf(scope)
    const first = tokens[0]
    const statements = scope.parser?.rules.statement
    if (!inside || !first || !statements) return false
    const rules = statements instanceof P.Choice ? statements.firstWordIndex.rulesFor(first) : [statements]
    return rules.some((rule) => {
      if (rule === this || !(rule instanceof DynamicMethodRule) || !rule.thisType || !inside.isA(rule.thisType)) {
        return false
      }
      const own = rule.parse(scope, tokens)
      return !!own && rule.onThis(own) && own.length >= match.length
    })
  }

  /** Does a word follow `match`, in the `tokens` it was read from:  is it the start of a longer sentence? */
  private static wordsGoOn(match: P.Match, tokens: P.Token[]): boolean {
    return tokens[match.length] instanceof P.WordToken
  }

  /**
   * Do we call a TEST, `test card setup`?
   * Then a top-level call is part of the program's start, skipped when an edit keeps its things.
   * - A test is a method defined `to test ...`:
   *   its name starts `test_`, and it's a statement only (`MethodDefinition.getRule()`).
   * - The same tests `spell test` finds:  every exported function named `test...`.
   */
  startsTheProgram(): boolean {
    return this.alias === "statement" && TEST_METHOD.test(this.methodName)
  }

  /**
   * The variable holding the one thing of our type, if it's one of a kind:  `solitaire` after `solitaire is an app`.
   * - A variable of kind `only`, of our type, as `create_one_of_a_kind` declares it.
   * - A lookup:  call it WHILE PARSING.
   */
  theOnlyOne(scope: P.Scope): P.ScopeVariable | undefined {
    const type = scope.getType(this.thisType)
    if (!type) return undefined
    const name = type.name.replace(P.CAMEL_WORD_BOUNDARY, "_").toLowerCase()
    const variable = scope.variables?.get(name)
    return variable?.kind === "only" && variable.datatype === type.name ? variable : undefined
  }

  /** Could each of `match`'s arguments be what we take?  See `parse()`. */
  argumentsFit(match: P.MatchFor<this>): boolean {
    const { scope } = match
    const { thisArg, callArgs = [] } = match.groups
    if (thisArg && !scope.couldBeA(thisArg.datatype, this.thisType)) return false
    return callArgs.every((arg, index) => scope.couldBeA(arg.datatype, this.paramTypes?.[index]))
  }

  /**
   * Is one of `match`'s typed arguments a read of a member its type never declares?
   * - e.g. Film's `play (a film)` reading `play the opening of the guide`, a guide having no `opening`:
   *   the guide's own `play the opening`, given `of the guide`, is what it says.
   * - Then it's `Priority.overridable`:  it still reads when nothing else does, e.g. a member a `set` declares later.
   */
  private takesUndeclaredMember(match: P.MatchFor<this>): boolean {
    const { thisArg, callArgs = [] } = match.groups
    const typed = [
      this.thisType ? thisArg : undefined,
      ...callArgs.map((arg, index) => (this.paramTypes?.[index] ? arg : undefined))
    ]
    return typed.some((arg) => !!arg && MemberReadExpression.readsUndeclared(arg))
  }

  /** What the method returns, if known -- see `P.ScopeMethod.returns`. */
  getDatatype(match: P.MatchFor<this>): P.Datatype | undefined {
    return match.data.method?.returns
  }

  /** Normalize `callArgs` to an array -- a single arg's `{callArgs:expression}` match isn't already one. */
  getGroupsForMatch(match: P.MatchFor<this>): DynamicMethodRuleGroups {
    const groups = super.getGroupsForMatch(match) as DynamicMethodRuleGroups
    const { callArgs } = groups
    if (callArgs && !Array.isArray(callArgs)) groups.callArgs = [callArgs]
    return groups
  }

  /**
   * Build the `P.ASTMethodInvocation` (loose function call) or `P.ASTScopedMethodInvocation` (instance
   * method call, when `thisArg` matched) for one call site.
   * - `props` (from a `with_props_arg`) is always appended as the LAST arg -- see the NOTE below on the
   *   required-args assumption this depends on.
   */
  getAST(match: P.MatchFor<this>): P.ASTMethodInvocation | P.ASTScopedMethodInvocation | P.ASTCoreMethodInvocation {
    const call = this.callAST(match)
    // run as a statement on its own line, what it gives back is `the result` (epic `language` P64, Q70)
    if (match.data.runAsStatement && match.data.method && DynamicMethodRule.givesBack(match.data.method)) {
      return new P.ASTCoreMethodInvocation(match, { methodName: "answered", args: [call] })
    }
    return call
  }

  /**
   * Does `method`, run as a statement, give back a value, so `the result` is it (epic `language` P64, Q70)?
   * - Its `return`s, or its last line's value (I47):  `deal the cards`, then `if the result is ...`.
   * - NOT an action that gives back nothing, nor one whose only yes / no is whether it was cancelled
   *   (`cancel`, P56:  `if put the card on the pile`), nor a test, nor one with no steps of its own (a server's).
   * - Read from another file's declarations, a yes / no:  no, as it may be only whether it was cancelled.
   * - A lookup:  call it once the whole program has parsed, as `getAST()` is.
   */
  private static givesBack(method: P.ScopeMethod): boolean {
    const { returns, declaredBy } = method
    if (returns === "nothing") return false
    if (returns !== undefined && returns !== "choice") return true
    // read from another file's declarations:  a yes / no may be only whether it was cancelled, so it's not counted
    if (!declaredBy || !(declaredBy.rule instanceof MethodDefinition)) return false
    // no steps of its own, e.g. a server's operation (`to complete a job is at "/jobs/{id}/complete"`)
    if (!declaredBy.rule.getBody(declaredBy)) return false
    const given = declaredBy.rule.getReturnedDatatype(declaredBy)
    // `undefined`:  values of more than one kind, or none known -- but a test's or a drawing's lines give back nothing
    return given !== "nothing" && (given !== undefined || declaredBy.rule.returnsLastLine(declaredBy))
  }

  /** `getAST()`'s call itself:  a loose function's, or a thing's method's. */
  private callAST(match: P.MatchFor<this>): P.ASTMethodInvocation | P.ASTScopedMethodInvocation {
    const { methodName } = this
    const { thisArg, callArgs, props } = match.groups
    const { onlyOne } = match.data
    const thing = this.onThis(match)
      ? new P.ASTVariableExpression(match, { name: onlyOne ?? "this" })
      : (thisArg?.AST as P.ASTExpression | undefined)
    // `match.AST` is typed as the generic `ASTNode` (from `Rule.getAST()`);
    // `callArgs`/`props` are always parsed via `{callArgs:expression}` / `object_literal_properties`,
    // so their AST is always an Expression.
    const args = (callArgs?.map((arg) => arg.AST) ?? []) as P.ASTExpression[]
    // Add `props` to the end of the args if found.
    // NOTE: This assumes that all inline arguments are REQUIRED by the syntax:
    //       if we decide to match syntax with optional args we'll need to update this.
    if (props) args.push(props.AST as P.ASTExpression)

    // if `thing` is defined, method is scoped
    if (thing) return new P.ASTScopedMethodInvocation(match, { thing, methodName, args })
    return new P.ASTMethodInvocation(match, { methodName, args })
  }
}

/** What `DynamicMethodRule` stashes on its matches. */
type DynamicMethodData = {
  /** Record of the method it calls, found while parsing -- `undefined` if none known. */
  method?: P.ScopeMethod
  /** It runs as a statement, on its own line or as an inline body (`SpellStatement.noteRunAsStatement()`, P64). */
  runAsStatement?: boolean
  /**
   * A call with its receiver left out, on a one-of-a-kind app:  that app's variable, e.g. `solitaire`.  See `parse()`.
   * - In a template's test:  the test's own thing, `it` (`P.MethodScope.thingName`).
   */
  onlyOne?: string
}

/**
 * Props bag accepted by `DynamicMethodRule`.
 * - `methodName`:  the generated method it compiles a call to
 * - `thisType` / `paramTypes`:  what it takes -- see `DynamicMethodRule.parse()`
 */
export type DynamicMethodRuleProps = Prettify<
  SpellStatementProps & {
    methodName?: string
    thisType?: P.Datatype
    paramTypes?: Array<P.Datatype | undefined>
  }
>

/** `match.groups` for `DynamicMethodRule`, once `getGroupsForMatch()` has normalized `callArgs` to an array. */
type DynamicMethodRuleGroups = P.GroupsFor<"thisArg?|callArgs[]?|props?">
