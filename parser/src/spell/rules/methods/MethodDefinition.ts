import { initialCaps, kebabCase, proto } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { Wording } from "spell/parser/spell/rules/expressions"
// Through the folder:  read only when called, once the folder has loaded
import { CreateOneOfAKind, DrawnLines, DrawnMarkup } from "spell/parser/spell/rules/classes"
// Import directly to avoid circular import
import { SpellStatement, type SpellStatementProps } from "spell/parser/spell/rules/Statement"
import { SpellType, SubjectRule } from "spell/parser/spell/rules/types"
import { ActionDetail, type ActionDetails } from "./ActionDetail"
import { DynamicMethodRule } from "./DynamicMethodRule"
import { MethodInfixRule } from "./MethodInfixRule"
import { MethodPostfixRule } from "./MethodPostfixRule"
// Read only when called, once the folder has loaded
import { CancelThisAction } from "./CancelThisAction"
import type { MethodArgData, MethodSignatureData } from "./methods.shared"

/**
 * Base for method-DEFINITION rules built on `method_signature`:
 * `to_do_something`, `create_animation` and `quoted_type_expression`.  See `to_do_something`.
 * - Turns a parsed signature into one of:
 *   - a loose function
 *   - an instance method, when a captured type is promoted via `inlineInitialType`
 *   - a postfix/infix expression (`quoted_type_expression` only)
 * - Also registers the generated call-site rule (`getRule()`) onto `scope.parser` (`mutateScope()`),
 *   so the new syntax is usable immediately after the definition.
 * - Generic pass-through:  each subclass has its own `signature` group typing,
 *   e.g. `ToDoSomething extends MethodDefinition<"asTest?|signature|body?">`.
 *   - `MethodDefinitionData` is ALWAYS added on top of whatever `MatchData` a subclass declares:
 *     its `signature` is the processed, cached result of `getSignature()`.
 */
export class MethodDefinition<
  Groups extends string | P.AnyGroups = P.AnyGroups,
  MatchData extends P.AnyMatchData = P.AnyMatchData
> extends SpellStatement<Groups, MatchData & MethodDefinitionData> {
  /**
   * `true` to promote the signature's FIRST captured type arg (e.g. `(a card)`)
   * into an instance-method receiver instead of a call argument:  see `processSignature()`.
   * - Defaults `false`;  `to_do_something` and `create_animation` turn it on.
   */
  declare inlineInitialType: boolean
  @proto static inlineInitialType = false
  /**
   * `true` when each method it makes is an ACTION, one undo step by itself, named by its title
   * (Owen, 2026-11-14, epic `language` P55, Q60):  `to_do_something`'s.
   * - On a type, and outside any (J149):  a top-level one runs its body through the core (`topLevelAction()`).
   * - Not a question (it gives back yes or no), a drawing, a hook (`create_hook`) or a test.
   * - `can't be undone` says otherwise;  `undoable as "Turn Card"` names its step.
   * - What another action calls joins that one's step, as the core runs it.
   */
  declare undoableByDefault: boolean
  @proto static undoableByDefault = false
  /**
   * `true` when its steps may `cancel` (`cancel_this_action`, epic `language` P56):  an action's, `to_do_something`'s,
   * and an `after` hook's -- but not a test's, a drawing's or a creation hook's (`takesCancel()`).
   */
  declare cancelable: boolean
  @proto static cancelable = false
  /** `true` when each method it makes calls a server, `operation_at`'s:  its failure steps end with the app's (epic `data` P50). */
  declare callsServer: boolean
  @proto static callsServer = false
  /** TYPE-ONLY: props `parser.addRule()` accepts for this rule -- see `P.Rule`'s `Props`. */
  declare readonly Props: MethodDefinitionProps

  /**
   * Promote a captured type argument to an instance-method receiver (`thisArg`), when `inlineInitialType`.
   * - Only converts the FIRST type found that isn't `isSimple`:
   *   a real declared type, not a primitive like `text` / `number`.
   *   - So a typed parameter before it doesn't stop it (epic `output-targets`, Q24:  spell asks for that type):
   *     `to append (digit as text) to (a calculator)` is still `Calculator.append_$digit_to_calculator(digit)`.
   *   - It used to be the FIRST type, simple or not:  a free function, whose `its` read a `this` it hadn't got.
   * - The method's NAME drops the type, unless that leaves a little word dangling (epic `output-targets`, Q44).
   *   - Then it keeps the type's name:
   *     `to update the total of (a calculator)` => `update_the_total_of_calculator`, not `update_the_total_of`.
   *     See `isDangling()`:  the language's `danglingWords`.
   *   - Nothing dangles with the receiver first:  `to move (a card) to (a pile)` => `move_to_$pile`.
   *   - These are spell's names:  compiled javascript says them in camelCase, `moveToPile()` (`JSWriter.nameOf()`).
   * - SIDE EFFECT: mutates `signature` in place:
   *   - removes the type's arg / method / syntax bits, and replaces the syntax bit with `{thisArg:expression}`
   *   - adds an alias variable when the arg's own name differs from the type name,
   *     e.g. `to show (thing as a card)` aliases `thing` to `this`
   * - Also promotes to a `test` method when `asTest`:
   *   prefixes `test` onto the method name, and the word it was written with (`test`, `probar`) onto its syntax.
   * - In a type's outline body, a signature that names no type is the type's own:  see `takeSubject()`.
   */
  processSignature(groups: P.MatchGroups, signature: MethodSignatureData, scope: P.Scope): MethodSignatureData {
    const uiHook = this.inlineInitialType ? MethodDefinition.uiHookOf(signature, scope) : undefined
    if (uiHook) return uiHook
    const initialType = signature.types.find((type) => !type.isSimple)
    const subject = this.inlineInitialType && !initialType ? P.SubjectScope.of(scope)?.subjectType : undefined
    if (subject && (groups as { asTest?: P.Match }).asTest) {
      // a test in a template's outline tests the template:  a test as any other, its `it` a new one (Q21)
      signature.testOf = subject.name
    } else if (subject) {
      MethodDefinition.itForItsName(signature, subject, scope)
      MethodDefinition.takeSubject(signature, subject, scope)
    } else if (this.inlineInitialType && initialType) {
      signature.instanceType = initialType.name
      // remove instance bits from args and method signature
      const [receiver] = signature.args.splice(initialType.argIndex, 1)
      const wordBefore = signature.methodBits[initialType.methodIndex - 1]
      if (wordBefore && isDangling(wordBefore, scope)) {
        // keep the type's name in its place, as a word:  `of_calculator`, not `of_$calculator`
        signature.methodBits[initialType.methodIndex] = initialType.name.replace(/-/g, "_")
      } else {
        signature.methodBits.splice(initialType.methodIndex, 1)
      }
      // replace in syntax with `thisArg` and add a variable alias for `this`
      signature.syntaxBits[initialType.syntaxIndex] = "{thisArg:expression}"
      if (initialType.varName && initialType.varName !== initialType.name) {
        // of its type, as its argument was:  `row's asset location` reads a two-word member by it
        const datatype = receiver && MethodDefinition.argDatatype(receiver)
        signature.extraVars.push({ name: initialType.varName, output: "this", type: "alias", datatype })
      }
    }
    // `draw()` or `create()`, whatever the language's words for them:  see `hookOf()`
    const hook = signature.instanceType ? MethodDefinition.hookOf(signature.methodBits, scope) : undefined
    if (hook) signature.methodBits = [hook]
    const { asTest } = groups as { asTest?: P.Match }
    if (asTest) {
      // its name is spell's own, `test_...`;  its call says the language's word, as written:  `probar ...` in Spanish
      signature.methodBits.unshift("test")
      signature.syntaxBits.unshift(`${asTest.raw ?? asTest.value}`.toLowerCase())
    }
    return signature
  }

  /**
   * `signature` as the hook of a Spell UI element it overrides, in a type built on one:
   * `to give the row class of (an item)` in a `ui tree view`'s body is `rowClass(item)`, the type's own method.
   * - Its arguments stay arguments, whatever their type:  the element calls it with them.
   *   One of a type the program doesn't have, `(an item)`, holds the element's own data, typed as nothing.
   * - `undefined` outside such a type's body, or for words that aren't one of its hooks (`SP.UIViews.hookFor()`).
   * - SIDE EFFECT:  names `signature`'s method for the hook, on the type.
   */
  private static uiHookOf(signature: MethodSignatureData, scope: P.Scope): MethodSignatureData | undefined {
    const subject = P.SubjectScope.of(scope)?.subjectType
    const hook = subject && SP.UIViews.hookFor(subject, signature)
    if (!subject || !hook) return undefined
    signature.instanceType = subject.name
    signature.methodBits = [hook.name]
    signature.uiHook = hook.name
    // what the element hands it is the element's own data:  `(an item)` names no type of the program's
    signature.args = signature.args.map((arg) =>
      arg.datatype && !scope.getType(`${arg.datatype}`)
        ? new P.ASTVariableExpression(arg.match, { name: arg.name, type: arg.type })
        : arg
    )
    return signature
  }

  /**
   * The hook a type's method is, by its words with its type taken out:  `draw` or `create`, else `undefined`.
   * - Then the method is the type's drawing, `draw()`, or what runs as one is made, `create()`,
   *   whatever the language's verb (epic `spanish` J84, J96).
   * - Spanish's sentence style:  `para dibujar una carta:` => `Carta.prototype.draw`, as `- para dibujarla:` is;
   *   `para crear un mazo:` and `- para crearlo:` => `create()`.
   *   Its words alone would make `dibujar()` or `crear()`, which nothing calls.
   * - Read by the `draw_method` and `create_method` word rules, the words then the language's word for `it`
   *   as an object (`dibujar eso`):  English's `draw` and `create` are the hooks' names already.
   */
  static hookOf(methodBits: string[], scope: P.Scope): Hook | undefined {
    const words = methodBits.join(" ")
    if (!words) return undefined
    const itWords = SP.Language.of(scope).words.itWords ?? []
    return HOOKS.find(({ ruleName, hook }) => {
      if (!scope.parser?.rules[ruleName]) return false
      return [...itWords].some((it) => Wording.reads(scope, ruleName, `${words} ${it}`, hook))
    })?.hook
  }

  /**
   * A method in a type's outline body that names no type is the type's own (epic page `outline-spell`, P20, I15).
   * - `- to debug it:` is `to debug a solitaire`:  `it` is where the receiver goes, `debug the solitaire`.
   *   - After a little word, the method's name keeps the type's:  `- to cheat at it:` => `cheat_at_solitaire`.
   * - `it` is the language's word for the subject, `subject_it`:  see `SubjectRule.reads()`.
   * - With no `it`, `- animation deal the cards:` takes its receiver after `of`:  `deal the cards of the solitaire`.
   *   - `of` is the language's word, the `receiver_of` word rule's syntax:  `(de|del)` in Spanish.
   *   - One word reads as a verb, so the receiver comes straight after:  `- to reset:` is `reset the solitaire`.
   *   - And inside the type's own methods, the words alone call it on this one:  `deal the cards`.
   *     So its receiver is optional:  `deal the cards (of {thisArg:expression})?`.
   * - SIDE EFFECT: mutates `signature` in place, as `processSignature()` does.
   */
  static takeSubject(signature: MethodSignatureData, subject: P.TypeScope, scope: P.Scope): void {
    // in the words a signature names a type with, `stock-pile`, as `(a stock pile)` gives
    const typeWords = kebabCase(subject.name).replace(/^-/, "")
    signature.instanceType = typeWords
    // its class is the type's own name:  its words, cased again, would singularize a plural, `lista de tareas` => `ListaDeTarea`
    signature.instanceTypeName = subject.name
    const isSubjectWord = (bit: string) =>
      !/^[{(]/.test(bit) && SubjectRule.reads(scope, "subject_it", scope.parser?.tokenize(bit)?.[0])
    MethodDefinition.splitFusedIt(signature, scope)
    const at = signature.syntaxBits.findIndex((bit) => bit === FUSED_IT || isSubjectWord(bit))
    const methodAt = signature.methodBits.findIndex((bit) => bit === FUSED_IT || isSubjectWord(bit))
    const isFused = signature.syntaxBits[at] === FUSED_IT
    if (at >= 0 && methodAt >= 0) {
      const wordBefore = signature.methodBits[methodAt - 1]
      if (wordBefore && isDangling(wordBefore, scope)) {
        signature.methodBits[methodAt] = typeWords.replace(/-/g, "_")
      } else {
        signature.methodBits.splice(methodAt, 1)
      }
      // fused, its receiver may be left out inside the type's own methods, as `subject_implied` leaves out `it`:
      // `voltear boca arriba` turns this one -- see `DynamicMethodRule.onThis()`
      signature.syntaxBits[at] = isFused ? "{thisArg:expression}?" : "{thisArg:expression}"
      return
    }
    // one word reads as a verb, `reset the solitaire`;  more, as a phrase, `deal the cards of the solitaire`
    // -- and left out, the call is on this one:  see `DynamicMethodRule.onThis()`
    if (signature.syntaxBits.length === 1) signature.syntaxBits.push("{thisArg:expression}?")
    else signature.syntaxBits.push(`(${scope.getRuleOrDie("receiver_of").syntax} {thisArg:expression})?`)
  }

  /**
   * A hook in a type's outline body that names its type, or a one of a kind by its own name, as `it`:
   * `- to draw the deck:` (`to draw a deck`), `- to draw solitaire:` (`the solitaire`) ~== `- to draw it:`
   * (Owen, 2026-11-14, epic `language` T122);  Spanish's `- para dibujar el mazo:`, `- para dibujar el solitario:`.
   * - Its last words, an article or not, then the type's words (`deck`) or the one of a kind's name (`solitaire`).
   * - Or, after an article, the built-in kind it is:  `- to draw the app:` in `solitaire is an app`
   *   (epic `language` T129;  `namesForItself()`).
   * - Only for a hook (`hookOf()`, `draw` or `create`):  `- to shuffle the deck:` stays a method of those words.
   * - A slot's drawing isn't one:  `- to draw its front:` names no type.
   * - SIDE EFFECT: mutates `signature` in place:  those words become the place `it` was, as `splitFusedIt()` marks it.
   */
  private static itForItsName(signature: MethodSignatureData, subject: P.TypeScope, scope: P.Scope): void {
    const { methodBits, syntaxBits } = signature
    if (methodBits.length !== syntaxBits.length || syntaxBits.some((bit) => /^[{(]/.test(bit))) return
    for (const { words: named, needsArticle } of MethodDefinition.namesForItself(subject, scope)) {
      const count = named.split(" ").length
      let start = syntaxBits.length - count
      if (start < 1 || syntaxBits.slice(start).join(" ").toLowerCase() !== named) continue
      const article = syntaxBits[start - 1]!
      const isArticle = ["definite_article", "indefinite_article"].some((rule) => Wording.reads(scope, rule, article))
      if (start > 1 && isArticle) start--
      else if (needsArticle) continue
      // English's hooks are their words already, `draw`;  another language's, its own:  `dibujar`
      const verb = methodBits.slice(0, start)
      if (!HOOKS.some(({ hook }) => hook === verb.join(" ")) && !MethodDefinition.hookOf(verb, scope)) continue
      methodBits.splice(start, methodBits.length - start, FUSED_IT)
      syntaxBits.splice(start, syntaxBits.length - start, FUSED_IT)
      return
    }
  }

  /**
   * The words a hook in `subject`'s outline may name it by, as `it` -- see `itForItsName()`, `CreateHook`:
   * - its type's words, `deck`, `stock pile`
   * - a one of a kind's own name, `solitaire`
   * - after an article only, each built-in kind it is, in the file's language (epic `language` T129):
   *   `app` for `solitaire is an app`, Spanish's `aplicación`;  `view`, `thing` too
   * - A lookup:  call it WHILE PARSING.
   */
  static namesForItself(subject: P.TypeScope, scope: P.Scope): Array<{ words: string; needsArticle: boolean }> {
    const declaredBy = P.SubjectScope.of(scope)?.declaredBy
    const name = declaredBy?.is(CreateOneOfAKind) ? CreateOneOfAKind.variableName(declaredBy) : undefined
    const own = [kebabCase(subject.name).replace(/^-/, "").replace(/-/g, " "), name]
    const { typeWords } = SP.Language.of(scope)
    const kinds = Object.keys(typeWords).filter((words) => subject.isA(typeWords[words]!))
    return [
      ...own.filter((words): words is string => !!words).map((words) => ({ words, needsArticle: false })),
      ...kinds.map((words) => ({ words: words.toLowerCase(), needsArticle: true }))
    ]
  }

  /**
   * A method's first word with `it` fused onto it (`SP.LanguageWords.fusedIt`), split in two:
   * the verb, then a marker where `it` was, which `takeSubject()` puts the receiver in place of.
   * - e.g. Spanish's `- para barajarla:` => `barajar`, then the receiver:  `barajar el mazo`
   * - e.g. `- para voltearla boca arriba:` => `voltear {thisArg:expression}? boca arriba`, as English's
   *   `- to turn it face up:`
   * - Only the FIRST word, the verb:  a later word ending so is a word (`perla`).
   * - SIDE EFFECT: mutates `signature` in place.
   */
  private static splitFusedIt(signature: MethodSignatureData, scope: P.Scope): void {
    const { fusedIt } = SP.Language.of(scope).words
    if (!fusedIt) return
    const [firstMethod] = signature.methodBits
    const [firstSyntax] = signature.syntaxBits
    if (!firstMethod || !firstSyntax || /^[{(]/.test(firstSyntax)) return
    const verb = fusedIt.exec(firstSyntax)?.[1]
    if (!verb) return
    signature.methodBits.splice(0, 1, verb.toLowerCase(), FUSED_IT)
    signature.syntaxBits.splice(0, 1, verb.toLowerCase(), FUSED_IT)
  }

  /**
   * Compute (and cache in `match.data.signature`) the processed method signature -- see `computeSignature()`.
   */
  getSignature(match: P.MatchFor<this>): MethodSignatureData | undefined {
    return (match.data.signature ??= this.computeSignature(match))
  }

  /**
   * Process the matched `signature` sub-match into a flattened `MethodSignatureData`:
   * runs `processSignature()`, then joins `methodBits` / `syntaxBits` into final `methodName` / `syntax` strings.
   * - Bails (`undefined`) if `signature` didn't match at all, e.g. a quoted-signature parse failed upstream.
   * - `signature` is a REQUIRED group on every `MethodDefinition` subclass
   *   (`to_do_something`, `create_animation`, `quoted_type_expression`),
   *   but `Groups` is generic here, so TS can't see that structurally:  cast once.
   * - SIDE EFFECT: mutates (and returns) the `method_signature` match's OWN `data` object in place:
   *   `processSignature()` splices its `args` / `methodBits` / `syntaxBits`.
   *   - So this must run exactly once per match.
   *   - `getSignature()`'s `??=` caching is what guarantees that.
   */
  private computeSignature(match: P.MatchFor<this>): MethodSignatureData | undefined {
    const signatureMatch = (match.groups as { signature?: P.Match }).signature
    if (!(signatureMatch instanceof P.Match)) return undefined
    const signature = this.processSignature(
      match.groups as P.MatchGroups,
      signatureMatch.data as MethodSignatureData,
      match.scope
    )
    signature.methodName = MethodDefinition.contractedName(signature.methodBits.join("_"), match.scope)
    signature.syntax = MethodDefinition.withContractions(signature.syntaxBits, match.scope).join(" ")
    return signature
  }

  /**
   * A method's name with each little word's pair contracted:  `dar_la_vuelta_a_el_mazo` => `dar_la_vuelta_al_mazo`,
   * so either way of writing it makes ONE method (`SP.LanguageWords.contractions`, epic `spanish` J96).
   */
  static contractedName(name: string, scope: P.Scope): string {
    const { contractions } = SP.Language.of(scope).words
    if (!contractions) return name
    return Object.entries(contractions).reduce(
      (named, [short, expanded]) =>
        named.replace(new RegExp(`(^|_)${expanded.replace(/ /g, "_")}(?=_|$)`, "giu"), `$1${short}`),
      name
    )
  }

  /**
   * A call's syntax bits, where each little word takes its contraction too (`SP.LanguageWords.contractions`):
   * so a method's words and its calls may say either (epic `spanish` J96).
   * - `al` => `(al|a el)`, and `a el` => `(a el|al)`:  `dar la vuelta al mazo` is called `dar la vuelta a el mazo`
   * - `a` before an argument => `(a|al)`:  `mover (una carta) a (una pila)` is called `mover la carta al montón`,
   *   as the argument then starts with its own `el`, `el montón`, which the call folds into `al`.
   * - A copy:  `bits` stay as they were, which `getRule()` and `callAhead()` both read through `syntax`.
   */
  static withContractions(bits: string[], scope: P.Scope): string[] {
    const { contractions } = SP.Language.of(scope).words
    if (!contractions) return bits
    const isSlot = (bit: string | undefined) => !!bit && /^[{(]/.test(bit)
    const result: string[] = []
    for (let index = 0; index < bits.length; index++) {
      const bit = bits[index]!
      const next = bits[index + 1]
      const word = bit.toLowerCase()
      const contracted = Object.entries(contractions).find(([, expanded]) => expanded === `${word} ${next}`)?.[0]
      const startsOne = Object.entries(contractions).find(([, expanded]) => expanded.startsWith(`${word} `))?.[0]
      if (contractions[word]) result.push(`(${bit}|${contractions[word]})`)
      else if (contracted) {
        result.push(`(${bit} ${next}|${contracted})`)
        index++
      } else if (startsOne && isSlot(next)) result.push(`(${bit}|${startsOne})`)
      else result.push(bit)
    }
    return result
  }

  /**
   * Build the `MethodScope` for the method body.
   * - Adds `args` as scope variables, each with its datatype.
   * - When `processSignature()` set `instanceType`, aliases `it` to `this` via `mapItTo`/`thisVar` --
   *   both of that type, e.g. `Card`.
   * - SIDE EFFECT: adds `extraVars` (e.g. a `with_props_arg`'s prop names, or the promoted type's own
   *   var-name alias) directly onto the new scope's `variables`.
   */
  getNestedScopeForMatch(match: P.MatchFor<this>): P.MethodScope {
    const { methodName, args, extraVars, instanceType, instanceTypeName, valueKindOf, testOf } =
      this.getSignature(match)!
    // Generic `Groups` keeps `MatchFor<this>` from narrowing to a plain `P.Match` -- cast once.
    const declaredBy = match as P.Match
    // a template's test:  `it` is a new one of the template, made as the test starts -- see `getAST()`
    // - a variable, not an alias:  so a `get` in it declares `it_2`, as after any `it`
    // - the thing its lines run on, as an action's are on `this`:  `the total`, a bare `add the input` (epic `language` T86)
    if (testOf) {
      return new P.MethodScope({
        parentScope: match.scope,
        name: methodName,
        thisVar: "it",
        itDatatype: SP.typeName(testOf),
        thingName: "it",
        declaredBy
      })
    }
    // a value kind's phrase:  `it` / `the rank` are its argument, the value -- see `MethodSignatureData.valueKindOf`
    if (valueKindOf && instanceType) {
      const datatype = SP.typeName(valueKindOf)
      return new P.MethodScope({
        parentScope: match.scope,
        name: methodName,
        args: [new P.ScopeVariable({ name: instanceType, datatype })],
        mapItTo: instanceType,
        itDatatype: datatype,
        declaredBy
      })
    }
    const methodScope = new P.MethodScope({
      parentScope: match.scope,
      name: methodName,
      // each keeps its type, e.g. `Pile` for `(a pile)`, `text` for `(x as text)`
      args: args.map((arg) => new P.ScopeVariable({ name: arg.name, datatype: MethodDefinition.argDatatype(arg) })),
      thisVar: instanceType,
      mapItTo: instanceType && "this",
      // its class by name when the signature has it:  the words of `a card deck` cased again name no type
      itDatatype: instanceType && (instanceTypeName ?? SP.typeName(instanceType)),
      declaredBy
    })

    // add other random variables
    if (extraVars.length) {
      methodScope.variables.add(
        ...extraVars.map((it) => (typeof it === "string" ? { name: it, declaredBy } : { ...it, declaredBy }))
      )
    }
    return methodScope
  }

  /**
   * The method `match` defines:  an instance method of `instanceType` if it has one, else a loose function.
   * - Reads the signature `getSignature()` cached while parsing -- pure, like `getAST()`.
   */
  getDeclaration(match: P.MatchFor<this>): P.Declaration | undefined {
    const signature = (match.data as Partial<MethodDefinitionData>).signature
    const nameMatch = (match.groups as { signature?: P.Match }).signature
    if (!signature || !nameMatch) return undefined
    return {
      kind: signature.instanceType ? "method" : "function",
      name: nameMatch.inputText.trimEnd(),
      nameMatch,
      of: signature.instanceType,
      detail: signature.methodName && `${P.JSWriter.instance.nameOf(signature.methodName)}()`
    }
  }

  /**
   * SIDE EFFECT: registers the generated call-site rule (`getRule()`) onto `scope.parser`,
   * making the new syntax immediately usable after this definition -- and its record (`addMethod()`).
   */
  mutateScope(match: P.MatchFor<this>): void {
    this.getRule(match)
    this.addMethod(match)
  }

  /**
   * An action or `to ...` method gives back its last line's value, as a property does (epic `language` I47, Owen's C):
   * `to double it:` ending `its n * 2` returns it.  See `SpellStatement.returnsLastLine()`.
   * - NOT a test's body:  a test gives back nothing.
   * - NOT a drawing's (`to draw:`):  its lines draw, gathered by `DrawnLines`.
   */
  returnsLastLine(statement: P.Match): boolean {
    if ((statement.groups as { asTest?: P.Match }).asTest) return false
    return !/^draw/.test((statement.nestedScope as P.Scope & { name?: string }).name ?? "")
  }

  /**
   * SIDE EFFECT:  now our body has parsed, record what the method returns on its record --
   * `P.ScopeMethod.returns`, which a call's `datatype` is.  See `getReturnedDatatype()`.
   * - Journaled.  Returns it, so `BlockLine.reparseBody()` can tell when an edit changes it.
   */
  mutateScopeFromBody(match: P.Match): string | undefined {
    const method = (match.data as MethodDefinitionData).scopeMethod
    const returns = this.returnedDatatypeOf(match)
    if (method && method.returns !== returns) P.ParseJournal.assign(match.scope.parser?.journal, method, { returns })
    return returns
  }

  /**
   * What the method `match` defines gives back:  its body's (`getReturnedDatatype()`) -- yes or no for an action that
   * may `cancel` and gives back nothing else (epic `language` P56):  `if put the card on the pile` reads it.
   */
  private returnedDatatypeOf(match: P.Match): P.Datatype | undefined {
    const returns = this.getReturnedDatatype(match)
    if (returns !== undefined && returns !== "nothing") return returns
    return this.cancels(match as P.MatchFor<this>) ? "choice" : returns
  }

  /**
   * Do the steps of the method `definition` defines take `cancel`:  see `cancelable`.
   * - Not a test (`to test ...`), a drawing (`draw()`) or a creation hook (`create()`).
   */
  takesCancel(definition: P.Match): boolean {
    if (!this.cancelable || (definition.groups as { asTest?: P.Match }).asTest) return false
    const methodName = (definition.data as MethodDefinitionData).signature?.methodName
    return !HOOKS.some(({ hook }) => hook === methodName)
  }

  /** Does the action `match` defines say `cancel` anywhere in its steps?  Pure:  reads only matches. */
  cancels(match: P.MatchFor<this>): boolean {
    return this.takesCancel(match as P.Match) && CancelThisAction.isIn(this.getBody(match))
  }

  /**
   * Record the method `match` defines as a `P.ScopeMethod`,
   * so a call knows what it returns, and editors what it takes:
   * - its words
   * - its parameters, with their types
   * - its owner
   * - A method of a type this project declares:  in that type's `methods`.
   * - Else in the project's `methods`, with `of` saying whose:
   *   a free function, or a method of a type from elsewhere, e.g. `Thing` or an import.
   *   - Why:  so the project's journal can take it back.
   *     A built-in or imported type's lists belong to every project using it.
   * - Through `ScopeList.add()`:  journaled, and noted as what `match` declared -- see `SP.SpellDeclarations`.
   */
  addMethod(match: P.MatchFor<this>): void {
    const { methodName } = this.getSignature(match)!
    if (!methodName) return
    // Generic `Groups` keeps `MatchFor<this>` from narrowing to a plain `P.Match` -- cast once.
    const declaredBy = match as P.Match
    const project = declaredBy.getScopeOfType(P.RootScope) as P.RootScope | undefined
    const { type, of, params } = this.getOwnerAndParams(match)
    const record: P.ScopeMethodProps = {
      name: methodName,
      asWritten: (match.groups as { signature?: P.Match }).signature?.inputText.trimEnd(),
      params,
      of,
      declaredBy
    }
    const [added] =
      type && type.parentScope === project ? type.methods.add(record) : (project?.methods.add(record) ?? [])
    match.data.scopeMethod = added
  }

  /**
   * What the method `match` defines takes -- what its `P.ScopeMethod` record and its call rule both hold:
   * - `type`, `of`:  the type it's ON -- its record, if known, and its name
   * - `params`:  its parameters, each with its datatype if the signature says
   * - A lookup:  call it from `mutateScope()`.
   */
  getOwnerAndParams(match: P.MatchFor<this>): { type?: P.TypeScope; of?: string; params: P.ScopeParam[] } {
    const { args, instanceType } = this.getSignature(match)!
    const type = instanceType ? match.scope.types?.get(instanceType) : undefined
    return {
      type,
      of: type?.name ?? (instanceType && P.typeCase(instanceType)),
      params: args.map((arg) => MethodDefinition.paramOf(arg))
    }
  }

  /**
   * Record of method `name`:  of the type `datatype` names (or a super-type), else a free function.
   * - `undefined` if none known.  See `addMethod()`.
   * - A lookup:  call it WHILE PARSING.
   */
  static findMethod(scope: P.Scope, name: string, datatype: P.Datatype | undefined): P.ScopeMethod | undefined {
    const type = scope.getType(datatype)
    if (type) {
      const member = type.getMember(name)
      if (member instanceof P.ScopeMethod) return member
      // a method of a type from elsewhere, recorded in the project -- see `addMethod()`
      const recorded = scope.methods?.get(name)
      return recorded?.of && type.isA(recorded.of) ? recorded : undefined
    }
    const recorded = datatype ? undefined : scope.methods?.get(name)
    return recorded && !recorded.of ? recorded : undefined
  }

  /**
   * Register the CALL SITE rule directly onto `match.scope.parser`, called by `mutateScope()`.
   * - This is what makes `notify 1`, `card.play()`, `card is a bug`, etc. parseable
   *   after their `to` / `animation` / quoted definitions.
   * - `asPostfixExpression` / `asInfixExpression` (set by `QuotedTypeExpression.processSignature()`)
   *   register a `MethodPostfixRule` / `MethodInfixRule`.
   * - Otherwise registers a `DynamicMethodRule`:
   *   aliased `"statement"` when `asTest` (so it can't be used as an expression), else `["statement", "expression"]`.
   * - Each is `specialize()`d with:
   *   - the generated method's name as `output`, which it works out the rest from
   *   - `alias`
   *   - the owner `of` and `params` it checks arguments against:  see `getOwnerAndParams()`
   *   - So the definition is just `{ syntax }`, as for every other spell rule,
   *     and a project's declarations can rebuild it elsewhere.
   * - Registers through `scope.addRule(RuleClass, definition)`:
   *   it puts the rule on the scope's parser, and records the class + definition on the scope itself.
   *   - These generated rules MUST keep their alias,
   *     so the parser finds them by category (`statement` / `expression` / `expression_suffix`) on the very next line.
   *   - The recorded pair is what lets a scope export the methods it defined.
   */
  getRule(match: P.MatchFor<this>): void {
    const { asTest } = match.groups as { asTest?: P.Match }
    const signature = this.getSignature(match)!
    const { methodName = "", syntax = "", asPostfixExpression, asInfixExpression, valueKindOf } = signature
    // `- to it:`, nothing but its thing:  there's nothing to call it by
    if (!methodName) {
      const message = SP.Language.of(match.scope).parserMessage("action-without-a-name", {
        text: match.inputText.trim()
      })
      return SP.SpellWarnings.refuseIf(match as unknown as P.Match, message, () => true)
    }
    const { scope } = match
    // Generic `Groups` keeps `MatchFor<this>` from narrowing to a plain `P.Match` -- cast once.
    const declaredBy = match as P.Match

    const output = methodName
    const { of, params } = this.getOwnerAndParams(match)
    if (asPostfixExpression) {
      const declared = valueKindOf ? { output, of, staticOf: valueKindOf } : { output, of }
      scope.addRule(MethodPostfixRule.specialize(declared), { syntax }, declaredBy)
      return
    }
    if (asInfixExpression) {
      scope.addRule(MethodInfixRule.specialize({ output, of, params }), { syntax }, declaredBy)
      return
    }
    const alias = asTest ? "statement" : ["statement", "expression"]
    scope.addRule(DynamicMethodRule.specialize({ output, alias, of, params }), { syntax }, declaredBy)
  }

  /**
   * Make the method `match` defines callable AHEAD of its definition (epic page `outline-spell`, P22).
   * - e.g. `play the card` above `to play a card`
   * - `match` is its first line alone, parsed before the project's files are:
   *   see `SP.SpellParser.stubDeclaredMethods()`.
   * - Registers the same call rule `getRule()` will, marked `ahead`:  it steps aside once the definition has run.
   * - Added straight to the parser, journaled, so a rewind takes it back:
   *   NOT to the scope's rules, which a project's declarations export.
   * - A type's question too (epic `language` I154):  `where it can go up` above `- it "can go up" if ...`.
   *   - Not a value kind's (`a rank "is a face card"`):  it reads its kind's static method (`staticOf`),
   *     and a type not declared yet, of no known kind, may be one (`declaredSuperTypes()` leaves values out).
   */
  callAhead(match: P.MatchFor<this>): void {
    const { asTest } = match.groups as { asTest?: P.Match }
    const signature = this.getSignature(match)
    if (!signature?.methodName || !signature.syntax) return
    const { type, of, params } = this.getOwnerAndParams(match)
    const output = signature.methodName
    let rule: P.RuleConstructor
    if (signature.asPostfixExpression) {
      if (signature.valueKindOf || (type?.stub && !type.superType)) return
      rule = MethodPostfixRule.specialize({ output, of, ahead: true })
    } else if (signature.asInfixExpression) {
      rule = MethodInfixRule.specialize({ output, of, params, ahead: true })
    } else {
      const alias = asTest ? "statement" : ["statement", "expression"]
      rule = DynamicMethodRule.specialize({ output, alias, of, params, ahead: true })
    }
    match.scope.parser?.addRule(rule, { syntax: signature.syntax })
  }

  /** If `signature.props` return `DestructuredAssignment` to pull those props into scope. */
  getPropsAssignment(match: P.MatchFor<this>): P.ASTDestructuredAssignment | undefined {
    const { props } = this.getSignature(match)!
    // none named:  a server's action's inputs, given whole (`OperationAt.processSignature()`)
    if (!props?.length) return undefined
    return new P.ASTDestructuredAssignment(match, {
      // `props` argument will be the last thing in args
      thing: new P.ASTVariableExpression(match, { name: "props" }),
      variables: props,
      isNewVariable: true
    })
  }

  /**
   * Build the AST for a method DEFINITION:  the `P.ASTMethodDefinition` itself, and one of
   * a `PropertyDefinition` on the type's prototype, or a loose function / `test(...)` wrapper.
   * - Which depends on `instanceType` / `asTest` / `asPostfixExpression`.
   * - `asTest`:  SIDE EFFECT
   *   - rewrites the body to `echoInTests`-wrap every top-level statement / expression (via `EchoInvocation`),
   *     so test output shows what ran, unless a node opts out with `echoInTests === false`
   *   - wraps the whole thing in a `test(...)` call instead of a bare function, when there's no `instanceType`
   * - `props`:  SIDE EFFECT -- unshifts a `DestructuredAssignment` (from `getPropsAssignment()`)
   *   onto the START of the body, so prop variables are in scope before the rest of the method runs.
   *   What runs once at a time is the queue's job now, where a person's action enters (`ActionQueue`, `core`).
   * - `instanceType` set:  emits a `PropertyDefinition` for `Type`,
   *   a getter when `asPostfixExpression`, else a method.
   * - No `instanceType`:  emits a loose function;
   *   when `asTest`, a loose function whose body is itself a `test(...)` call.
   */
  getAST(match: P.MatchFor<this>): P.ASTStatementGroup {
    const { asTest } = match.groups as { asTest?: P.Match }
    const signature = this.getSignature(match)!
    const { methodName = "", args, props, instanceType, instanceTypeName, asPostfixExpression, testOf } = signature
    // what it declared is said by its `/*! SPELL: DECLARES` comment -- see `SP.SpellDeclarations.commentFor()`
    const output: Array<P.ASTStatement | P.ASTExpression | P.ASTComment | P.ASTBlankLine> = []

    const method = new P.ASTMethodDefinition(match, {
      methodName,
      args,
      // body's `.AST` is generically typed `ASTNode`, but is always a
      // StatementBlock/Statement/Expression by construction of block / inline-statement parsing.
      body: this.bodyAST(match),
      // an action that may `cancel` answers yes or no, however it ends (epic `language` P56)
      ...(this.cancels(match) ? { datatype: "choice" } : {})
    })

    if (asTest) {
      // HACK: echo all non-console / non-expect lines inside the test so we can tell what's going on!
      const statements: Array<P.ASTStatement | P.ASTExpression | P.ASTComment | P.ASTBlankLine> = []
      method.body.statements?.forEach((line) => {
        // `echoInTests` is only declared on some AST node subclasses (e.g. `EchoInvocation`, `StatementGroup`),
        // not on the shared `Statement`/`Expression` base -- read it duck-typed here.
        const echoInTests = (line as unknown as { echoInTests?: boolean }).echoInTests
        if ((line instanceof P.ASTStatement || line instanceof P.ASTExpression) && echoInTests !== false) {
          statements.push(
            new P.ASTEchoInvocation(line.match, { methodName: "echoTestAction", expression: line.match.value })
          )
        }
        statements.push(line)
      })
      method.body.statements = statements
    }

    // an action's description lines (`- shortcut meta+T`) are no steps of it:  `describedAction()` writes them
    if (method.body.statements) {
      method.body.statements = method.body.statements.filter(
        (line) => !ActionDetail.isDetailLine(line.match as P.Match)
      )
    }

    // a drawing (English's `to draw it:`):  several drawn lines, or a loop of them, draw all of them (C28)
    if (DrawnLines.draws(method.body.statements)) method.body.statements = DrawnLines.gather(method.body.statements!)
    else if (!method.body.statements && method.methodName === "draw")
      method.body = DrawnLines.gatherLoopAlone(method.body)

    // Add props assignment to START of method body
    if (props) {
      const propsAssignment = this.getPropsAssignment(match)
      if (propsAssignment) (method.body.statements ??= []).unshift(propsAssignment)
    }

    // a template's test starts with a new one of the template, its `it`:  `const it = new Card()`
    if (testOf) {
      const type = new P.ASTTypeExpression(match, { name: SP.typeName(testOf) })
      const newOne = new P.ASTAssignmentStatement(match, {
        thing: new P.ASTVariableExpression(match, { name: "it" }),
        value: new P.ASTNewInstanceExpression(match, { type }),
        isNewVariable: true
      })
      ;(method.body.statements ??= []).unshift(newOne)
    }

    if (instanceType) {
      // its class:  the type's own name, e.g. `TicTacToe` for `tic tac toe`, which `typeCase()` alone can't say
      const typeName = instanceTypeName ?? P.typeCase(instanceType)
      // a value kind's phrase:  its static method, given the value -- see `MethodSignatureData.valueKindOf`
      if (asPostfixExpression && signature.valueKindOf) {
        const value = new P.ASTVariableExpression(match, { name: instanceType })
        const { body } = method
        output.push(
          new P.ASTStaticMethod(match, {
            type: signature.valueKindOf,
            name: methodName,
            method: new P.ASTMethodDefinition(match, { args: [value], body, datatype: "choice" })
          })
        )
      } else if (asPostfixExpression) {
        // console.warn("APE:", method)
        output.push(
          new P.ASTPropertyDefinition(match, {
            type: typeName,
            property: methodName,
            get: method
          })
        )
      } else {
        output.push(
          new P.ASTPropertyDefinition(match, {
            type: typeName,
            property: methodName,
            method
          })
        )
        output.push(...this.describedAction(match, typeName, methodName))
        // English's `to draw it`:  what its tags declare, as members after it (epic `language` P55, Q52)
        if (methodName === "draw") {
          const type = new P.ASTTypeExpression(match, { name: typeName })
          output.push(...DrawnMarkup.membersDeclared(this.getBody(match), type))
        }
      }
    }
    // No instance type: create as a loose function -- `export`ed at file level, so another project can import it.
    // NOTE: not a scope LOOKUP, just where it was written -- as `ASTAssignmentStatement.exportVar` decides.
    // A template's test too, written in its outline:  it runs as every test does (Q21).
    else if (asTest) {
      output.push(
        new P.ASTMethodDefinition(match, {
          methodName,
          exported: isTopLevel(match.scope) || !!testOf,
          body: new P.ASTCoreMethodInvocation(match, {
            methodName: "test",
            args: [new P.ASTQuotedExpression(match, signature.methodBits.join(" ")), method]
          })
        })
      )
    } else {
      method.exported = isTopLevel(match.scope)
      // a top-level action is one undo step too, run through the core:  no class to describe it on (J149)
      method.action = this.topLevelAction(match, methodName, method)
      output.push(method)
    }

    return new P.ASTStatementGroup(match, { statements: output })
  }

  /** What the method does:  its body's lines, as a rule with no body of its own may say otherwise (`operation_at`). */
  protected bodyAST(match: P.MatchFor<this>): P.ASTStatementBlock | P.ASTStatement | P.ASTExpression | undefined {
    return this.getBody(match)?.AST as P.ASTStatementBlock | P.ASTStatement | P.ASTExpression | undefined
  }

  /**
   * What action `match` says about itself, when its body's lines describe it (`ActionDetail`, epic `elemental-spell` P5):
   * a getter for each condition, then the description, after the class -- none when it says nothing.
   * - e.g. `- enabled when it is face down` => `get turnOverIsEnabled() { return this.isFaceDown }`
   *   - `- disabled when it is face up` => the same getter, `return !this.isFaceUp`
   * - then `core.describeAction(Card, "turnOver", { title: "turn it over", enabledWhen: "turnOverIsEnabled" })`
   * - Its title is its words as written in title case, `Turn It Over` (`titleOf()`), unless it says one:
   *   `titled "Turn Over"`, or on its head line, `to "turn it over" with title "Turn Over"`
   *   (a fill-in:  a getter, `turnOverTitle`, and `titleFrom`, so it follows the program).
   * - Pure:  reads only matches.
   */
  private describedAction(match: P.MatchFor<this>, typeName: string, methodName: string): P.ASTStatement[] {
    // Generic `Groups` keeps `MatchFor<this>` from narrowing to a plain `P.Match` -- cast once.
    const action = match as P.Match
    const isAction = this.isUndoableByDefault(match, methodName)
    const details = ActionDetail.detailsOf(action, this.getBody(match)) ?? (isAction ? { shortcuts: [] } : undefined)
    if (!details) return []
    const description: Record<string, P.ASTDescriptionValue> = { title: this.titleOf(match) }
    if (details.shortcuts.length) description.shortcuts = details.shortcuts
    if (details.icon) description.icon = details.icon
    const statements: P.ASTStatement[] = []
    // `- disabled when ...` is `enabled when` turned round:  the same getter, giving back `not` of it
    const conditions = [
      ["enabled", details.enabled ?? details.disabled, !details.enabled && !!details.disabled],
      ["selected", details.selected, false]
    ] as const
    for (const [moment, condition, isNegated] of conditions) {
      if (!condition) continue
      const getter = `${methodName}_is_${moment}`
      const expression = condition.AST as P.ASTExpression
      const body = isNegated ? new P.ASTNotExpression(condition, { expression }) : expression
      statements.push(
        new P.ASTPropertyDefinition(condition, {
          type: typeName,
          property: getter,
          get: new P.ASTMethodDefinition(condition, { body })
        })
      )
      description[`${moment}_when`] = { member: getter }
    }
    if (details.undoneAs) description.undone_as = details.undoneAs
    if (details.replacesLast) description.replaces_last = true
    if (this.cancels(match)) description.cancels = true
    if (this.callsServer) description.calls_server = true
    // its title as written:  plain, it IS the title;  with a fill-in, a getter whose text is its title now
    let title: string | undefined
    if (details.title) {
      title = ActionDetail.textOf(details.title)
      if ((details.title.data as { fillIns?: unknown }).fillIns) {
        const getter = `${methodName}_title`
        const body = details.title.AST as P.ASTExpression
        statements.push(
          new P.ASTPropertyDefinition(details.title, {
            type: typeName,
            property: getter,
            get: new P.ASTMethodDefinition(details.title, { body })
          })
        )
        description.title_from = { member: getter }
      } else description.title = title
    }
    // its undo:  an action is one step by itself (Q60), named by its title, unless it `can't be undone`
    const undo = this.undoOfAction(details, isAction, description.title as string)
    if (undo && "cantBeUndone" in undo) {
      delete description.undone_as
      description.cant_be_undone = undo.cantBeUndone
    } else if (undo) description.undone_as = undo.undoneAs
    statements.push(
      new P.ASTTypeDescription(action, { type: typeName, describes: "action", name: methodName, description, title })
    )
    return statements
  }

  /**
   * How top-level function `method`, which `match` makes, meets undo, when it's an action (epic `language` J149):
   * `undefined` if it isn't one, or does nothing.
   * - As an action on a type (`describedAction()`):  ONE step by itself, named by its title,
   *   unless it `can't be undone`, or says its step's name (`undoable as "Deal"`).
   * - Its title:  its words in Initial Caps, or the one it says (`with title "Deal"`);
   *   one with a fill-in is named by its words, as a type's.
   * - Pure:  reads only matches, and `method`'s body.
   */
  private topLevelAction(
    match: P.MatchFor<this>,
    methodName: string,
    method: P.ASTMethodDefinition
  ): P.ASTActionUndo | undefined {
    // nothing to undo:  `to start the game` with no steps (or only comments) stays as it is
    if (!method.body.statements?.some((line) => !NOT_STEPS.some((Kind) => line instanceof Kind))) return undefined
    const action = match as P.Match
    const isAction = this.isUndoableByDefault(match, methodName)
    const details = ActionDetail.detailsOf(action, this.getBody(match)) ?? (isAction ? { shortcuts: [] } : undefined)
    if (!details) return undefined
    const plainTitle =
      details.title && !(details.title.data as { fillIns?: unknown }).fillIns
        ? ActionDetail.textOf(details.title)
        : undefined
    const undo = this.undoOfAction(details, isAction, plainTitle ?? this.titleOf(match))
    return undo && this.cancels(match) ? { ...undo, cancels: true } : undo
  }

  /**
   * How the action this rule makes meets undo:  as `undoOf()` says, unless the rule knows better --
   * a server's action can't be undone, whatever it says (`operation_at`).
   */
  protected undoOfAction(details: ActionDetails, isAction: boolean, title: string): P.ASTActionUndo | undefined {
    return MethodDefinition.undoOf(details, isAction, title)
  }

  /**
   * How an action meets undo, from what it says (`details`), titled `title` by default:  `undefined` for neither.
   * - `can't be undone`:  `cantBeUndone`, whatever else it says
   * - `undoable as "Turn Card"`:  that step's name
   * - `undoable`, or an action by itself (Q60, `isAction`):  its title
   */
  private static undoOf(details: ActionDetails, isAction: boolean, title: string): P.ASTActionUndo | undefined {
    if (details.cantBeUndone) return { cantBeUndone: CANT_BE_UNDONE }
    if (details.undoneAs) return { undoneAs: details.undoneAs }
    if (details.undoable || isAction) return { undoneAs: title }
    return undefined
  }

  /**
   * Its words as written, in title case:  an action's title said nowhere (epic `language` P48).
   * - e.g. `Auto Play` for `to auto play`, `Compile and Run` for `to "compile and run"`
   * - each blank as the kind of thing it takes, with no article:
   *   `to put (a card) on (a pile)` is `Put Card on Pile` (epic `language` J156;  Owen:  "Undo label should be `Put Card on Pile`")
   *   - a blank of a built-in kind says its own name instead:  `to append (digit as text) to (a calculator)` is
   *     `Append Digit to Calculator`, not `Append Text to Calculator`
   *   - never its kind or default as written (J179):  `to notify (message = "Really?")` is `Notify Message`
   *   - a `(with ...)` clause, its call's optional extras, says nothing:  `to notify (with reply = "yep")` is `Notify`
   * - the language's little words in lower case, unless first (`SP.LanguageWords.titleSmallWords`):
   *   `on`, `the`, `and`;  Spanish's `en`, `la`, `y`
   */
  private titleOf(match: P.MatchFor<this>): string {
    const signature = (match.groups as { signature?: P.Match }).signature
    const items = (signature?.data as Partial<MethodSignatureData> | undefined)?.items
    const words = items
      ? items.map(MethodDefinition.titleWordsOf).filter(Boolean).join(" ")
      : `${signature?.inputText ?? ""}`
          .trim()
          .replace(/^"(.*)"$/, "$1")
          .replace(/[()]/g, "")
    const { titleSmallWords } = SP.Language.of(match.scope).words
    return words
      .split(/\s+/)
      .filter(Boolean)
      .map((word, index) =>
        index > 0 && titleSmallWords.has(word.toLowerCase()) ? word.toLowerCase() : initialCaps(word)
      )
      .join(" ")
  }

  /**
   * One signature item's words in its action's title:  a keyword as written, a blank by its kind or its name.
   * - `(a card)`, `a card`:  `card`;  `(another as a card)`:  `card`
   * - `(digit as text)`, `(x)`:  `digit`, `x`:  a built-in kind (or none) says less than the blank's name
   * - `(with reply = "yep")`:  nothing, as its call may leave it out
   */
  private static titleWordsOf(item: MethodArgData): string {
    const { keyword, type, arg, props } = item
    if (keyword) return `${keyword.inputText}`.trim()
    if (props) return ""
    if (type && !SpellType.isSimpleType(type.raw!)) return `${type.raw}`.trim()
    return `${arg?.name ?? ""}`.replace(/_/g, " ")
  }

  /**
   * Is the method `match` makes an action, one undo step by itself (`undoableByDefault`)?
   * - Not a hook (`draw()`, `create()`), nor a question:  one whose words end in `?`, or that gives back yes or no.
   * - Pure:  reads only `match` and what it noted while parsing.
   */
  private isUndoableByDefault(match: P.MatchFor<this>, methodName: string): boolean {
    if (!this.undoableByDefault || HOOKS.some(({ hook }) => hook === methodName)) return false
    // an element's hook, `rowClass`, is asked as it draws:  never an undo step
    if (this.getSignature(match)?.uiHook) return false
    const signature = (match.groups as { signature?: P.Match }).signature
    if (`${signature?.inputText ?? ""}`.trim().replace(/"$/, "").endsWith("?")) return false
    // an action that may `cancel` gives back yes or no, and is still an action
    return match.data.scopeMethod?.returns !== "choice" || this.cancels(match)
  }

  /**
   * Datatype method argument `arg` was declared with, e.g. `Card` for `(a card)` -- `undefined` if none.
   * - `ASTNode.datatype` may be a `RegExp` constructor, for a regex literal:  never an argument's.
   */
  private static argDatatype(arg: P.ASTVariableExpression): P.Datatype | undefined {
    const { datatype } = arg
    return typeof datatype === "string" ? datatype : undefined
  }

  /** Parameter record for method argument `arg`:  its name, and its datatype if it was declared with one. */
  private static paramOf(arg: P.ASTVariableExpression): P.ScopeParam {
    const datatype = MethodDefinition.argDatatype(arg)
    return datatype ? { name: arg.name, datatype } : { name: arg.name }
  }
}

/**
 * Props bag accepted by `MethodDefinition`.
 * - `inlineInitialType`:  first arg's type is part of the method name, e.g. `to draw a card` => `Card.draw()`.
 */
export type MethodDefinitionProps = Prettify<SpellStatementProps & { inlineInitialType?: boolean }>

/** What `MethodDefinition` (and subclasses) stash in `match.data`, on top of whatever they declare via `MatchData`. */
type MethodDefinitionData = {
  /** Cached result of `getSignature()` -- see that method. */
  signature?: MethodSignatureData
  /** Record of the method it declared -- see `addMethod()`. */
  scopeMethod?: P.ScopeMethod
}

/** What a function's body may hold that are no steps of it:  a top-level one of only these is no action (J149). */
const NOT_STEPS = [P.ASTBlankLine, P.ASTComment, P.ASTParseError]

/** What an action that `can't be undone` does to the history:  the steps before it stay (`core.describeAction()`). */
export const CANT_BE_UNDONE = "keeps history"

/** The hooks a type's method may be, and the word rule that says each:  see `MethodDefinition.hookOf()`. */
const HOOKS = [
  { ruleName: "draw_method", hook: "draw" },
  { ruleName: "create_method", hook: "create" }
] as const

/** A hook's name:  `draw` or `create`. */
type Hook = (typeof HOOKS)[number]["hook"]

/** Where a fused `it` was in a signature's bits, until `takeSubject()` puts the receiver there:  see `splitFusedIt()`. */
const FUSED_IT = "\u0000it"

/** Is `scope` a file's (or project's) top level, where a definition is `export`ed? */
function isTopLevel(scope: P.Scope): boolean {
  return scope instanceof P.FileScope || scope instanceof P.ProjectScope
}

/**
 * Is `word` one of the language's little words a method's name keeps its receiver's type after?
 * - e.g. `of`:  `to update the total of (a calculator)` => `update_the_total_of_calculator`
 * - `scope`'s language's (`SP.LanguageWords.danglingWords`), NOT the one in play:
 *   a method read ahead (`callAhead()`) works out its name out of a parse, where English is the fallback in play.
 *   So Spanish's `para dar la vuelta a una carta` and its call agree on `dar_la_vuelta_a_carta`.
 */
function isDangling(word: string, scope: P.Scope): boolean {
  return SP.Language.of(scope).words.danglingWords.has(word.toLowerCase())
}
