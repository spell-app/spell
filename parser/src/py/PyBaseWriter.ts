import { dedent, elementTagFor } from "spell/util"

import { P } from "spell/parser/parser"
// Import directly to avoid circular import
import * as pyText from "./pyText"
import { pyNativeName } from "./pyFunctions"

const { attributeName, isCoreCall, kindFromDatatype, loopBody, textValue, unwrapped } = P.jsShapes

/****************
 * ### `PyBaseWriter`
 * Writes a spell tree as Python, all but waiting (epic `python-target`):
 * what `PY.PyWriter`, the `py` target's writer, builds on.
 * - As idiomatic as Python can be (Owen, Q8):  what a Python programmer would write by hand.
 *   - names as PEP 8 says:  `play_fizzbuzz`, `Card`, `Card.RANKS`, a keyword stepping aside as `class_` (`naming`)
 *   - Python's own words where it has them:
 *     `for number in range(1, 101):`, `print(...)`, `x is None`, `(number / 15).is_integer()`
 *   - `core`, `spell_core`'s one object, only where Python has no word for what spell says:
 *     spell's tests, a seeded shuffle, spell's forgiving types
 * - Knows what each value is as the JS writer does:  `kindOf()`, from `P.ProgramWriter`.
 * - ONE method per kind of node, as every `P.Writer`.
 *   A kind it can't write yet throws, naming it.
 * - A block is its indent (`pyText`):  a statement's text may span lines, each block indented under its `:`.
 ****************/
export class PyBaseWriter extends P.ProgramWriter {
  /** The writer with no project, e.g. for one file in the editor. */
  static readonly instance = new PyBaseWriter()

  /** PEP 8's names, a keyword stepping aside with a trailing `_` -- see `Naming.PYTHON`. */
  naming = new P.Naming(P.Naming.PYTHON, P.Naming.PYTHON_CLASHES)

  /** Our code files are Python's, `clipboard.py`:  see `P.ProgramWriter.nativeLanguage`. */
  readonly nativeLanguage: P.NativeLanguage = "py"

  /** Between each source file's code:  a comment line, two blank lines either side, as PEP 8 spaces top-level code. */
  readonly fileSeparator = "\n\n\n# -----------\n\n\n"

  /** The loop variables of a `for` over a range of whole numbers:  `print()` writes them as Python does. */
  protected wholeNumbers = new Set<string>()

  /**
   * The import lines:  `from spell_core import core, Thing` for spell's runtime -- only what the code uses,
   * as Python's linters ask (see `module()`).
   * - Another project's names:  from its module, by project id (see `projectModule()`),
   *   e.g. `@spell/test/cards` => `cards`.
   */
  importsHeader(imports: P.ModuleImport[]): string {
    const lines = imports
      .filter(({ names }) => names.length)
      .map(({ module, names, kind }) => {
        // one of the project's code files, beside the program:  its module is its file's name (`clipboard`)
        if (kind === "native") return `from ${module} import ${names.join(", ")}`
        const from = module === "@spell/core" ? "spell_core" : PyBaseWriter.projectModule(module)
        return `from ${from} import ${names.join(", ")}`
      })
    // two blank lines after them, as PEP 8 wants before a top-level `def` or `class`
    return `${lines.join(pyText.NEWLINE)}\n\n\n`
  }

  /** What `spell_core` gives besides spell's runtime names, imported when the code uses them -- see `module()`. */
  static CORE_EXTRAS = [
    "prop",
    "h",
    "position",
    "spell_position",
    "end_position",
    "with_spell_positions",
    "Element",
    "SentEvent"
  ]

  /** How Python says nothing:  `None`, for a range with no end -- see `P.ProgramWriter.positionArgs()`. */
  nothing = "None"

  /** The Python module a project's compiled code is, from its `@spell/project/<id>`:  its name, snake_case. */
  static projectModule(module: string): string {
    const id = module.replace(/^@spell\/project\//, "")
    const name = (id.split("/").at(-1) ?? id).replace(/[^\w$]+/g, "_")
    return new P.Naming({ all: "snake_case" }).nameOf(name, "variable")
  }

  /**
   * The finished module:  `spell_core`'s import keeps only the names the code uses, as Python's linters ask
   * (`ruff`'s F401, an unused import).
   */
  module(code: string): string {
    const events = this.eventDeclarations()
    if (events) code = `${code.replace(/\n*$/, "")}\n\n\n${events}\n`
    const imported = code.replace(/^from spell_core import (.*)$/m, (_line, names: string) => {
      const body = code.slice(code.indexOf("\n"))
      // what the code says that only Python's writer does:  a stored property, an element
      const all = [...names.split(/,\s*/), ...PyBaseWriter.CORE_EXTRAS]
      // a function by its call, `position(...)`:  a variable may say the word
      const used = all.filter((name) => usesCoreName(body, name))
      return used.length ? `from spell_core import ${used.join(", ")}` : ""
    })
    // the standard library's modules it uses, first, in order, as PEP 8 orders imports:
    // rounding, `math.floor(...)`;  a pattern, `re.compile(...)`;  a hint spell couldn't tell, `Any`
    const standard = [
      /\bmath\.\w+\(/.test(imported) && "import math",
      /\bre\.compile\(/.test(imported) && "import re",
      typingImport(imported)
    ].filter(Boolean)
    // then a blank line, then the rest:  PEP 8's groups
    const withStandard = standard.length ? `${standard.join("\n")}\n\n${imported.replace(/^\n+/, "")}` : imported
    // no import left, or a heading that writes nothing:  no blank lines first
    const written = withStandard.replace(/^\n+/, "")
    // hints:  read when needed, so one may name a class written further down (`-> Pile` in `Card`)
    return /\) -> |\w: [A-Z]\w*\b/.test(written) ? `${PyBaseWriter.FUTURE}\n${written}` : written
  }

  /** The line a module with type hints starts with:  every hint is read only when asked for (PEP 563). */
  static FUTURE = "from __future__ import annotations\n"

  /**
   * A `.css` file's part, `core.installStyles("@group/project/styles.css", \`...\`)`, as Python:
   * `core.install_styles("@group/project/styles.css", """...""")`, its lines as they were (javascript's has them as `¬`).
   * - Anything else that comes as javascript code:  a comment saying so, as Python can't run it.
   */
  codePart(code: string): string {
    const styles = /^core\.installStyles\((undefined|"[^"]*"), `([\s\S]*)`\)$/.exec(code.trim())
    if (styles) {
      const file = styles[1] === "undefined" ? "None" : styles[1]
      const css = styles[2]!.replace(/¬/g, "\n").replace(/\\/g, "\\\\").replace(/"""/g, '\\"\\"\\"')
      return `core.install_styles(${file}, """${css}""")`
    }
    return code.trim() ? pyText.comment(`javascript, which Python can't run:\n${code}`) : ""
  }

  /** Text in Python's quotes:  `"name"`. */
  quoted(text: string): string {
    return pyText.inQuotes(text)
  }

  ////////////////
  // ## Lists
  ////////////////

  /** `items`, written, between `delimiter`s. */
  list(items: Array<P.ASTNode | null | undefined> | undefined, delimiter = ", "): string {
    return (items ?? []).map((item) => (item == null ? "None" : this.bare(item as P.ASTExpression))).join(delimiter)
  }

  ////////////////
  // ## Literals
  ////////////////

  ASTBlankLine(node: P.ASTBlankLine): string {
    return ""
  }

  /** An expression, its comment after it:  `x  # comment`. */
  ASTExpressionWithComment(node: P.ASTExpressionWithComment): string {
    return `${this.write(node.expression)}  # ${node.comment.value}`
  }

  /** A number as is;  anything else literal as its text. */
  ASTLiteral(node: P.ASTLiteral): string {
    return String(node.value)
  }

  /** A pattern:  `re.compile(r"...")`, its flags as Python's (`re.IGNORECASE`);  `module()` imports `re`. */
  ASTRegExpLiteral(node: P.ASTRegExpLiteral): string {
    const pattern = node.value as RegExp
    const flags = pattern.flags
      .split("")
      .map((flag) => ({ i: "re.IGNORECASE", m: "re.MULTILINE", s: "re.DOTALL" })[flag])
      .filter(Boolean)
    const source = `r"${pattern.source.replace(/"/g, '\\"')}"`
    return flags.length ? `re.compile(${source}, ${flags.join(" | ")})` : `re.compile(${source})`
  }

  /** Text in double quotes;  a fragment (no quote) as is. */
  ASTStringLiteral(node: P.ASTStringLiteral): string {
    return node.quote ? this.quoted(node.value) : node.value
  }

  /**
   * A type's name as text, e.g. `prop(type="Pile")` (epic `drawable-thing`, J29):
   * - one of the project's own types:  as we write a type's name
   * - else as written
   */
  ASTTypeNameLiteral(node: P.ASTTypeNameLiteral): string {
    return this.project.isClass(node.value) ? this.quoted(this.typeNameOf(node.value)) : this.ASTStringLiteral(node)
  }

  ASTBooleanLiteral(node: P.ASTBooleanLiteral): string {
    return node.value ? "True" : "False"
  }

  ASTMissingExpression(node: P.ASTMissingExpression): string {
    return "None"
  }

  ASTNothingLiteral(node: P.ASTNothingLiteral): string {
    return "None"
  }

  /** The thing a method runs on:  `self`. */
  ASTSelfLiteral(node: P.ASTSelfLiteral): string {
    return "self"
  }

  ASTArrayLiteral(node: P.ASTArrayLiteral): string {
    return pyText.call("", this.items(node.items), ["[", "]"])
  }

  ASTEnumeration(node: P.ASTEnumeration): string {
    return pyText.call("", this.items(node.enumeration), ["[", "]"])
  }

  /** A quoted word, e.g. an enumeration's value:  `"clubs"`. */
  ASTQuotedExpression(node: P.ASTQuotedExpression): string {
    return this.quoted(String(this.write(node.expression)))
  }

  /** Its spell `value`, as Python says it:  text in double quotes, `"up"`, a number as is. */
  ASTConstantExpression(node: P.ASTConstantExpression): string {
    return typeof node.value === "number" ? String(node.value) : this.quoted(node.value)
  }

  ////////////////
  // ## Properties & variables
  ////////////////

  /** A property's name, by our name. */
  ASTPropertyLiteral(node: P.ASTPropertyLiteral): string {
    return this.nameOf(node.value, "property")
  }

  /**
   * `object.property`, by our name:  `card.is_face_up`.
   * - A class's constant, `Card.RANKS`;  bare in that class's own body, `RANKS`, as the class isn't made yet there --
   *   but not in a `lambda` there, which runs once it is:  `prop(one_of=lambda: Card.SUITS)` (`inlineFunction()`).
   * - Off what may be nothing (`mayBeNothing()`), as spell reads off nothing as nothing:
   *   `getattr(deck.last_item, "name", None)`.
   * - `getattr(object, "name")` for one that isn't a name.
   */
  ASTPropertyExpression(node: P.ASTPropertyExpression): string {
    const object = unwrapped(node.object)
    if (object instanceof P.ASTTypeExpression) {
      const name = this.staticName(node.property.value)
      return this.inClassBody && object.name === this.currentClass ? name : `${this.write(object)}.${name}`
    }
    const written = this.tight(node.object)
    const name = this.nameOf(node.property.value, "property")
    // a key read as written, `the "run_by" of its meta`:  that key, there or not
    if (!node.property.isLegalIdentifier || node.property.asWritten)
      return `getattr(${written}, ${this.quoted(node.property.value)}, None)`
    if (this.mayBeNothing(node.object) && !this.isSettingNow(node))
      return `getattr(${written}, ${this.quoted(name)}, None)`
    this.assertThere(node.object, written)
    return `${written}.${name}`
  }

  /** What's being set, while it's written:  read off with `.`, as `getattr()` can't be set. */
  protected settingNow: P.ASTNode | undefined

  /** Is `node` what an assignment sets, being written now? */
  protected isSettingNow(node: P.ASTNode): boolean {
    return this.settingNow === node
  }

  /** `name`, by our name;  `name=default` for a parameter with a default value. */
  ASTVariableExpression(node: P.ASTVariableExpression): string {
    const name = this.variableName(node)
    return node.default ? `${name}=${this.bare(node.default)}` : name
  }

  /** `node`'s name as we write a variable's:  `start_pile`;  the core as `core`, a spell variable of that name `core_`. */
  variableName(node: P.ASTVariableExpression): string {
    if (node instanceof P.ASTCoreExpression) return "core"
    // the thing a method runs on, where the tree still names it javascript's way
    if (node.name === "this") return "self"
    return node.type === "global" ? node.name : this.nameOf(node.name, "variable")
  }

  ////////////////
  // ## Comments
  ////////////////

  /** `# text`. */
  ASTLineComment(node: P.ASTLineComment): string {
    return `#${node.initialWhitespace ?? " "}${node.value}`
  }

  ASTBlockComment(node: P.ASTBlockComment): string {
    return pyText.comment(node.value)
  }

  /** A docstring alone, where nothing below it takes it:  as `#` lines.  See `ASTStatementGroup()`. */
  ASTDocComment(node: P.ASTDocComment): string {
    return pyText.comment(node.lines.join(pyText.NEWLINE))
  }

  /**
   * A declaration's marker, `/*! SPELL: DECLARES ... *\/`, as every target writes it.
   * - `SP.SpellDeclarations` takes it out before the code is saved, so it never reaches the Python file.
   */
  ASTPreservedComment(node: P.ASTPreservedComment): string {
    return `/*! ${node.lines.join("\n")} */`
  }

  /** `# ## heading`, between two rules. */
  ASTBannerComment(node: P.ASTBannerComment): string {
    const heading = `# ## ${node.value}`
    const rule = "#".repeat(heading.length)
    return [rule, heading, rule].join(pyText.NEWLINE)
  }

  ASTParserAnnotation(node: P.ASTParserAnnotation): string {
    return `# ${node.annotation} ${node.value}`
  }

  ////////////////
  // ## Operators & expressions
  ////////////////

  /** `(expression)`. */
  ASTParenthesizedExpression(node: P.ASTParenthesizedExpression): string {
    return `(${this.write(node.expression)})`
  }

  /** `not x`;  `x is None` for `is not defined`. */
  ASTNotExpression(node: P.ASTNotExpression): string {
    const inner = unwrapped(node.expression)
    if (isCoreCall(inner) && (inner as P.ASTScopedMethodInvocation).methodName === "isDefined") {
      const [value] = (inner as P.ASTScopedMethodInvocation).args.args ?? []
      if (value) return `${this.operand(value, "equals", "lhs")} is None`
    }
    // `is not empty`, for a list or text:  itself, as Python tests it -- `if discards:`
    if (isCoreCall(inner) && (inner as P.ASTScopedMethodInvocation).methodName === "isEmpty") {
      const [value] = (inner as P.ASTScopedMethodInvocation).args.args ?? []
      const kind = value && this.kindOf(value)
      if (value && (this.isList(value) || kind === "array" || kind === "text")) return this.bare(value)
    }
    return `not ${this.operand(node.expression, "and", "rhs")}`
  }

  /**
   * `lhs op rhs`, `op` Python's for its `operator`'s meaning;  `is` / `is not` as a person writes it.
   * - `+` building text:  an f-string, `f"{self.rank}-of-{self.suit}"` -- see `textJoin()`.
   */
  ASTInfixExpression(node: P.ASTInfixExpression): string {
    const text = node.operator === "plus" && this.textJoin(node)
    if (text) return text
    const comparison = this.comparison(node)
    if (comparison) return comparison
    const operator = PyBaseWriter.OPERATORS[node.operator]
    if (node.operator === "and") this.noteChecked(node.lhs, node.rhs)
    return `${this.operand(node.lhs, node.operator, "lhs")} ${operator} ${this.operand(node.rhs, node.operator, "rhs")}`
  }

  /**
   * `node`, a chain of `+` that builds text, as an f-string:  `"Score: " + score` => `f"Score: {score}"`.
   * - Python won't add text and a number:  an f-string writes each value as text, as javascript's `+` does.
   * - Text written out in the chain, first or second:  `"Score: " + score`, `rank + " of " + suit`
   * - Or no text written out, but the chain gives text and not every value in it is known to be text:
   *   a card's `rank + suit + direction`, its rank 10 or a letter (Owen's `Card.spell`)
   *   - Not when the first two are numbers:  javascript adds those first
   * - `undefined` when it isn't:  no text in the chain, every value text already (Python's `+` joins them),
   *   or text only after two values (`a + b + "!"` adds `a` and `b` first).
   */
  textJoin(node: P.ASTInfixExpression): string | undefined {
    const parts: P.ASTExpression[] = []
    let rest: P.ASTExpression = node
    while (rest instanceof P.ASTInfixExpression && rest.operator === "plus") {
      parts.unshift(rest.rhs)
      rest = unwrapped(rest.lhs)
    }
    parts.unshift(rest)
    const textAt = parts.findIndex((part) => textLiteral(part) !== undefined)
    if (textAt === 0 || textAt === 1) return this.fString(parts.map((part) => textLiteral(part) ?? { value: part }))
    if (textAt < 0 && this.joinsTextAndMore(node, parts)) return this.fString(parts.map((value) => ({ value })))
    return undefined
  }

  /**
   * Does chain `node`, `parts` added up, give text from values not all known to be text -- see `textJoin()`?
   * - Not when its first two are numbers:  javascript adds those first.
   */
  joinsTextAndMore(node: P.ASTInfixExpression, parts: P.ASTExpression[]): boolean {
    if (this.kindOf(node) !== "text") return false
    const kinds = parts.map((part) => this.kindOf(part))
    if (kinds.every((kind) => kind === "text")) return false
    return !(kinds[0] === "number" && kinds[1] === "number")
  }

  /**
   * Spell's `is` / `is not` as Python says it -- `undefined` for a plain `==`:
   * - nothing:  `x is None`, `x is not None`, as PEP 8 asks
   * - a choice compared to yes or no:  bare, `if pile.droppable:`, `not pile.droppable`
   */
  comparison(node: P.ASTInfixExpression): string | undefined {
    const { operator, lhs, rhs } = node
    if (operator !== "equals" && operator !== "not equals") return undefined
    const isNot = operator === "not equals"
    const isNothing = (it: P.ASTExpression) => unwrapped(it) instanceof P.ASTNothingLiteral
    if (isNothing(rhs)) return `${this.operand(lhs, operator, "lhs")} ${isNot ? "is not" : "is"} None`
    if (isNothing(lhs)) return `${this.operand(rhs, operator, "lhs")} ${isNot ? "is not" : "is"} None`
    const [value, boolean] = unwrapped(rhs) instanceof P.ASTBooleanLiteral ? [lhs, rhs] : [rhs, lhs]
    const yesOrNo = unwrapped(boolean)
    if (yesOrNo instanceof P.ASTBooleanLiteral && this.kindOf(value) === "choice") {
      // one that can be nothing (`yes, no or nothing`):  no is `False`, not `None` too
      if (!yesOrNo.value && this.canBeNothing(value)) return `${this.tight(value)} ${isNot ? "is not" : "is"} False`
      return yesOrNo.value !== isNot ? this.bare(value) : `not ${this.operand(value, "and", "rhs")}`
    }
    return undefined
  }

  /** `operand` of `operator`, in parentheses where Python needs them, or a reader would want them. */
  operand(operand: P.ASTExpression, operator: P.ASTOperator, side: "lhs" | "rhs"): string {
    const inner = unwrapped(operand)
    if (inner instanceof P.ASTTernaryExpression) return `(${this.write(inner)})`
    if (!(inner instanceof P.ASTInfixExpression)) return this.tight(inner)
    const mine = PRECEDENCE[inner.operator]
    const theirs = PRECEDENCE[operator]
    const needsParens =
      mine < theirs || (mine === theirs && side === "rhs") || (mine <= 4 && theirs <= 4 && mine !== theirs)
    return needsParens ? `(${this.write(inner)})` : String(this.write(inner))
  }

  /** An `if`'s condition, without its parentheses. */
  condition(node: P.ASTExpression): string {
    return this.bare(node)
  }

  /** `node` written without the parentheses around it. */
  bare(node: P.ASTExpression): string {
    return String(this.write(unwrapped(node)))
  }

  /** `node`, in parentheses unless it binds at least as tightly as `.`:  before a `.`, a call's `(`. */
  tight(node: P.ASTExpression): string {
    const inner = unwrapped(node)
    const text = String(this.write(inner))
    const isTight =
      inner instanceof P.ASTLiteral ||
      inner instanceof P.ASTVariableExpression ||
      inner instanceof P.ASTPropertyExpression ||
      inner instanceof P.ASTArrayLiteral ||
      inner instanceof P.ASTListExpression ||
      inner instanceof P.ASTEnumeration ||
      inner instanceof P.ASTTypeExpression ||
      inner instanceof P.ASTSelfLiteral ||
      inner instanceof P.ASTObjectLiteral ||
      inner instanceof P.ASTTemplateString ||
      inner instanceof P.ASTNewInstanceExpression ||
      inner instanceof P.ASTJSXElement ||
      inner instanceof P.ASTQuotedExpression ||
      inner instanceof P.ASTConstantExpression ||
      (inner instanceof P.ASTMethodInvocation && !/^not |\bis (not )?None$/.test(text))
    return isTight ? text : `(${text})`
  }

  ////////////////
  // ## Method invocations
  ////////////////

  ASTInvocationArgs(node: P.ASTInvocationArgs): string {
    return pyText.call("", this.items(node.args))
  }

  /** `items`, each written -- `None` for one left out -- for a call or a literal to put between its brackets. */
  items(items: Array<P.ASTNode | null | undefined> | undefined): string[] {
    return (items ?? []).map((item) => (item == null ? "None" : this.bare(item as P.ASTExpression)))
  }

  /** `name(args)`, by our name:  `play_fizzbuzz()`;  one argument a line when it's long -- see `pyText.call()`. */
  ASTMethodInvocation(node: P.ASTMethodInvocation): string {
    return pyText.call(this.nameOf(node.methodName), this.items(node.args.args))
  }

  /** A function from one of the project's code files, in Python's case:  `copyText` => `copy_text(text)`. */
  ASTNativeCall(node: P.ASTNativeCall): string {
    return pyText.call(PyBaseWriter.nativeName(node.methodName), this.items(node.args.args))
  }

  /**
   * A code file's function, as Python names it:  its name in Python's case, through the writers' shared naming,
   * `copyText` => `copy_text`.
   * - What `call native` says, written in Python:  `pyNativeName()`'s.
   */
  static nativeName(name: string): string {
    return pyNativeName(name)
  }

  /**
   * `thing.method(args)`, by our name:  `card.move_to_pile(end_pile)`.
   * - A `core` helper is written as Python says it where it can:  see `coreCall()`.  Else `core.<name>()`.
   */
  ASTScopedMethodInvocation(node: P.ASTScopedMethodInvocation): string {
    if (node instanceof P.ASTConsoleMethodInvocation) return this.consoleCall(node)
    if (node.thing instanceof P.ASTCoreExpression) {
      this.noteLoopItems(node)
      const cleared = this.clearedValue(node)
      if (cleared) return this.ASTAssignmentStatement(cleared)
      const written = this.coreCall(node)
      if (written !== undefined) return written
      const name = node.methodName
      const takesPositions = name in P.ProgramWriter.POSITION_ARGS || P.ProgramWriter.POSITION_LOOPS.has(name)
      const args = takesPositions
        ? this.positionArgs(name, node.args.args ?? [])
        : (node.args.args ?? []).map((arg) => this.bare(arg))
      const call = pyText.call(`core.${this.nameOf(name)}`, args)
      return P.ProgramWriter.POSITION_RESULTS.has(name) ? this.positionOut(call) : call
    }
    const thing = this.tight(node.thing)
    this.assertThere(node.thing, thing)
    return pyText.call(`${thing}.${this.nameOf(node.methodName)}`, this.items(node.args.args))
  }

  /**
   * `print the number, "fizz"`, as Python prints it.
   * - Python's own `print(number, "fizz")`, where every value prints as spell's does:  text, and whole numbers.
   * - Else `core.console.log(...)`, which prints yes / no as `true` / `false`, `3.0` as `3`.
   * - `print warning` / `print error`:  `core.console.warn(...)` / `error(...)`, to stderr.
   */
  consoleCall(node: P.ASTConsoleMethodInvocation): string {
    const args = node.args.args ?? []
    const written = args.map((arg) => this.bare(arg))
    const native = node.methodName === "log" && args.every((arg) => this.printsNatively(arg))
    if (native) return pyText.call("print", written)
    return pyText.call(`core.console.${this.nameOf(node.methodName)}`, written)
  }

  /** Does Python's `print()` write `node` as spell does?  Text, and whole numbers. */
  printsNatively(node: P.ASTExpression): boolean {
    const inner = unwrapped(node)
    if (this.kindOf(inner) === "text") return true
    if (inner instanceof P.ASTNumericLiteral) return Number.isInteger(Number(inner.value))
    return inner instanceof P.ASTVariableExpression && this.wholeNumbers.has(inner.name)
  }

  ////////////////
  // ## `core`'s helpers, as Python says them
  ////////////////

  /**
   * A `core` helper as Python says it, where it can -- `undefined` for `core.<name>()`:
   * - `heading`:  nothing, a comment above says it (Python has no Thing Explorer to tell)
   * - `is an integer`:  `(x).is_integer()`, an `int`'s and a `float`'s own
   * - `is defined`:  `x is not None`
   * - a range of whole numbers written out:  `range(1, 101)`, its end one past spell's
   */
  coreCall(node: P.ASTScopedMethodInvocation): string | undefined {
    const args = node.args.args ?? []
    const [first, second] = args
    const name = node.methodName
    switch (name) {
      case "heading":
        return ""
      case "isDefined":
        return first ? `${this.operand(first, "equals", "lhs")} is not None` : undefined
      case "isOfType":
        return first && second ? this.typeTest(first, second) : undefined
      case "getRange":
        return this.range(first, second)
      // Python's own rounding (Owen, on Q29):  `round` as javascript's `Math.round()`, a half up,
      // not Python's `round()`, which rounds a half to the even number (2.5 is 2)
      case "round":
        return first ? `math.floor(${this.operand(first, "plus", "lhs")} + 0.5)` : undefined
      case "roundUp":
        return first ? `math.ceil(${this.bare(first)})` : undefined
      case "roundDown":
        return first ? `math.floor(${this.bare(first)})` : undefined
      case "test":
        // a test called from a value, not a statement:  `core.test(name, fn)`
        return undefined
      case "trigger": {
        // its payload as keywords, as Python passes named values:  `core.trigger("card-click", card=self)`
        const payload = second && unwrapped(second)
        if (!first || !(payload instanceof P.ASTObjectLiteral)) return undefined
        return pyText.call("core.trigger", [this.bare(first), ...this.keywords(payload)])
      }
      case "textBefore":
      case "textAfter": {
        // its options as keywords:  `core.text_after(path, "/", at=-1, exactly=True)` (`after the last "/"`)
        const [, mark, options] = args
        const keywords = options && unwrapped(options)
        if (!first || !mark || !(keywords instanceof P.ASTObjectLiteral)) return undefined
        return pyText.call(`core.${this.nameOf(name, "method")}`, [
          this.bare(first),
          this.bare(mark),
          ...this.keywords(keywords)
        ])
      }
    }
    if (!first) return undefined
    const kind = this.kindOf(first)
    const rest = args.slice(1)
    if (name === "itemCountOf" && (this.isList(first) || kind === "array" || kind === "text")) {
      return `len(${this.bare(first)})`
    }
    if (name === "isEmpty" && (this.isList(first) || kind === "array" || kind === "text")) {
      return `not ${this.tight(first)}`
    }
    // a plain list's own:  `state.append(pile.state)`
    if (name === "append" && rest.length === 1 && kind === "array") {
      return `${this.tight(first)}.append(${this.bare(rest[0]!)})`
    }
    const inPython =
      kind === "text" ? this.isExactSearch(name, rest) : name === "includes" && (kind === "array" || this.isList(first))
    if (inPython && rest.length === 1) {
      return `${this.operand(rest[0]!, "equals", "lhs")} in ${this.tight(first)}`
    }
    if ((name === "upperCase" || name === "lowerCase") && kind === "text") {
      return `${this.tight(first)}.${name === "upperCase" ? "upper" : "lower"}()`
    }
    if (this.isList(first)) return this.listCall(name, first, rest)
    return undefined
  }

  /** `object`'s properties as Python's keywords, `card=self`:  a shorthand one, `{ card }`, its own name. */
  private keywords(object: P.ASTObjectLiteral): string[] {
    return object.properties.flatMap((property) =>
      property instanceof P.ASTObjectLiteralProperty
        ? [
            `${this.nameOf(property.property.value, "variable")}=${
              property.value ? this.bare(property.value) : this.nameOf(property.property.value, "variable")
            }`
          ]
        : []
    )
  }

  /**
   * `core.isOfType(thing, type)` as Python tests a type -- `undefined` to leave it to `core`:
   * - a class:  `isinstance(x, Tableau)`
   * - a number:  `isinstance(x, (int, float))`;  text:  `isinstance(x, str)`
   * - a whole number:  `(x).is_integer()`, an `int`'s and a `float`'s own
   */
  typeTest(thing: P.ASTExpression, type: P.ASTExpression): string | undefined {
    const name = textValue(type)
    if (name === undefined) return undefined
    if (name === "integer") return `${this.tight(thing)}.is_integer()`
    if (name === "number") return `isinstance(${this.bare(thing)}, (int, float))`
    if (name === "text") return `isinstance(${this.bare(thing)}, str)`
    if (this.project.isClass(name)) return `isinstance(${this.bare(thing)}, ${this.typeNameOf(name)})`
    return undefined
  }

  /**
   * One of spell's `List`s doing it itself, as `spell_core`'s List does it:
   * `deck.first_item`, `deck.filter(lambda card: ...)`, `deck[2]`.
   * - `undefined` for a helper it has no method for.
   * - Positions:
   *   - a number written out:  Python's own index, from 0 (`deck[2]` for spell's `card 3`, counting from 1)
   *   - else the list's own `get_item(n)`, counting as the project does
   *   - an index out of range is nothing (`None`), as spell reads it
   */
  listCall(name: string, list: P.ASTExpression, rest: P.ASTExpression[]): string | undefined {
    const self = this.tight(list)
    this.assertThere(list, self)
    const [second, third] = rest
    const fn = (arg: P.ASTExpression) => this.functionArg(arg)
    switch (name) {
      case "getItemAt": {
        if (rest.length !== 1) return undefined
        const index = this.literalIndex(second)
        if (index === 0) return `${self}.first_item`
        if (index === -1) return `${self}.last_item`
        // Python's own index:  `deck[2]`, `deck[position(column)]` (which reads nothing for spell's item 0)
        return `${self}[${this.index(second!)}]`
      }
      case "filter":
      case "all":
      case "any":
      case "removeWhere":
        return second ? `${self}.${this.nameOf(name)}(${fn(second)})` : undefined
      case "map":
      case "forEach":
        return second ? `${self}.${this.nameOf(name)}(${this.positionedCallback(second, fn(second))})` : undefined
      case "randomItemOf":
        return `${self}.random_item()`
      case "randomItemsOf":
        return second ? `${self}.random_items(${this.bare(second)})` : undefined
      case "largestOf":
        return `${self}.largest`
      case "smallestOf":
        return `${self}.smallest`
      case "positionOf":
        return rest.length === 1 ? this.positionOut(`${self}.position_of(${this.bare(second!)})`) : undefined
      case "remove":
      case "includesAny":
      case "append":
      case "prepend":
      case "addBefore":
      case "addAfter":
        return `${self}.${this.nameOf(name)}(${rest.map((arg) => this.bare(arg)).join(", ")})`
      case "reverse":
      case "randomize":
        return `${self}.${name}()`
      case "rangeStartingAt": {
        if (rest.length !== 1) return undefined
        const inner = unwrapped(second!)
        if (isCoreCall(inner) && (inner as P.ASTScopedMethodInvocation).methodName === "positionOf") {
          const [ofList, item] = (inner as P.ASTScopedMethodInvocation).args.args ?? []
          if (ofList && item && this.write(ofList) === this.write(list))
            return `${self}.starting_with(${this.bare(item)})`
        }
        return `${self}.starting_from(${this.index(second!)})`
      }
      case "rangeBetween": {
        // Python's own slice (Owen, on J41):  `items 2 to 4` is `deck[1:4]`;  to the last, `deck[1:]`
        if (rest.length !== 2) return undefined
        return `${self}[${this.index(second!)}:${this.endIndex(third!) ?? ""}]`
      }
      case "duplicateList": {
        if (!(second instanceof P.ASTTypeExpression)) return `${self}.clone()`
        const own = this.kindOf(list)
        const isAlready = !!own && this.project.isSubclassOf(own, second.name)
        return isAlready ? `${self}.clone()` : `${self}.clone_as(${this.typeNameOf(second.name)})`
      }
      case "mergeLists":
        return second instanceof P.ASTTypeExpression ? `${self}.merged(${this.typeNameOf(second.name)})` : undefined
    }
    return undefined
  }

  /** A function given to a list's method:  a `lambda`, or a lifted `def`'s name -- see `inlineFunction()`. */
  functionArg(arg: P.ASTExpression): string {
    const inner = unwrapped(arg)
    return inner instanceof P.ASTMethodDefinition ? this.inlineFunction(inner) : this.bare(arg)
  }

  /**
   * A spell test, `core.test(name, function)`, as a block:
   *
   * ```python
   * with core.test("test card setup"):
   *     core.expect(...)
   * ```
   *
   * - `undefined` for anything else.
   */
  testBlock(node: P.ASTExpression | undefined): string | undefined {
    const call = node && unwrapped(node)
    if (!call || !isCoreCall(call) || (call as P.ASTScopedMethodInvocation).methodName !== "test") return undefined
    const [name, method] = (call as P.ASTScopedMethodInvocation).args.args ?? []
    const body = method && unwrapped(method)
    if (!name || !(body instanceof P.ASTMethodDefinition)) return undefined
    const block = this.inBlock(() => this.blockBody(body.body))
    return pyText.block(`with core.test(${this.bare(name)})`, block)
  }

  /**
   * `range(start, end + 1)` for spell's range of whole numbers from `start` to `end`, counting up.
   * - Else `undefined`.
   */
  range(start: P.ASTExpression | undefined, end: P.ASTExpression | undefined): string | undefined {
    const from = start && unwrapped(start)
    const to = end && unwrapped(end)
    if (!(from instanceof P.ASTNumericLiteral) || !(to instanceof P.ASTNumericLiteral)) return undefined
    const [a, b] = [Number(from.value), Number(to.value)]
    if (!Number.isInteger(a) || !Number.isInteger(b) || a > b) return undefined
    return a === 0 ? `range(${b + 1})` : `range(${a}, ${b + 1})`
  }

  /**
   * A loop as Python says it, `for item in items:`.
   * - For `core.map()` / `forEach()` with a function of its own, written as a statement.
   * - `undefined` for anything else.
   * - With the position too, `for item, index in my-list`:
   *   `for index, item in enumerate(items):`, from 1 unless the project counts from 0.
   * - A bare `return` in the body ends that turn only:  `continue`.
   * - A one-line body that's a value, `for each x in xs: print x`, is that value as a statement:
   *   javascript's callback returns it, `(x) => core.console.log(x)`, but a loop has nothing to return it to.
   */
  loop(node: P.ASTNode): string | undefined {
    const call = unwrapped(node as P.ASTExpression)
    if (!isCoreCall(call)) return undefined
    const { methodName, args } = call as P.ASTScopedMethodInvocation
    if (!P.CORE_LOOPS.has(methodName)) return undefined
    const [collection, callback] = args.args ?? []
    const method = callback && unwrapped(callback)
    if (!collection || !(method instanceof P.ASTMethodDefinition)) return undefined
    const [item, position] = method.args ?? []
    if (!item) return undefined
    const range = isCoreCall(unwrapped(collection)) && this.write(unwrapped(collection))
    const isRange = !!range && /^range\(/.test(String(range))
    const items = this.bare(collection)
    const previous = this.returnContinues
    this.returnContinues = true
    this.noteLoopItems(call as P.ASTScopedMethodInvocation)
    const body = this.inBlock(() => {
      this.noteParams(method)
      if (isRange) this.wholeNumbers.add(item.name)
      try {
        return this.blockBody(loopBody(method))
      } finally {
        this.wholeNumbers.delete(item.name)
        this.returnContinues = previous
      }
    })
    const looped = position
      ? `${this.variableName(position)}, ${this.variableName(item)} in enumerate(${items}${this.listsStartAt === 0 ? "" : ", 1"})`
      : `${this.variableName(item)} in ${items}`
    return pyText.block(`for ${looped}`, body)
  }

  ////////////////
  // ## Statements
  ////////////////

  /**
   * A file's or a block's statements, one a line.
   * - A docstring right above a `def` or `class` goes inside it, as Python's docstring.
   *   A declaration's marker between them stays above.
   * - Two blank lines around a top-level `def` or `class` (PEP 8);  one at most anywhere else.
   */
  ASTStatementGroup(node: P.ASTStatementGroup): string {
    return this.statementLines(flattened(node), true)
  }

  /** `statements` as lines;  `topLevel`:  a module's, with PEP 8's two blank lines around a `def` or `class`. */
  statementLines(statements: P.ASTNode[], topLevel = false): string {
    const lines: string[] = []
    let doc: P.ASTDocComment | undefined
    // where the declaration markers right above the next statement start, in `lines`:  they go with it
    let markers: number | undefined
    const pushDoc = () => {
      if (doc) lines.push(String(this.ASTDocComment(doc)))
      doc = undefined
    }
    for (const statement of statements) {
      // a member written outside its class goes in its class's body (`withProjectMembers()`):  written there, not here
      if (!this.inClassBody && this.project.moved.has(statement)) continue
      if (statement instanceof P.ASTBlankLine) {
        pushDoc()
        markers = undefined
        if (lines.length && lines.at(-1) !== "") lines.push("")
        continue
      }
      if (statement instanceof P.ASTDocComment) {
        pushDoc()
        doc = statement
        continue
      }
      if (statement instanceof P.ASTPreservedComment) {
        markers ??= lines.length
        lines.push(String(this.write(statement)))
        continue
      }
      const isDefinition = isDefinitionStatement(statement) || isHandlerCall(statement)
      const written = this.withLifted(() =>
        isDefinition ? this.definition(statement, doc) : this.statement(statement)
      )
      if (isDefinition) doc = undefined
      else pushDoc()
      const above = markers ?? lines.length
      markers = undefined
      if (!written) continue
      // PEP 8:  two blank lines around a top-level `def` or `class`, one around a method
      const gap = topLevel ? 2 : statement instanceof P.ASTClassMember ? 1 : 0
      // a top-level step that waits is a `def` of its own too, run where it was (`PyWriter.topLevelStep()`)
      const spaced = isDefinition || (topLevel && written.startsWith("async def "))
      if (spaced && gap) separateAt(lines, above, gap)
      lines.push(written)
      if (spaced && gap) lines.push(...Array<string>(gap).fill(""))
    }
    pushDoc()
    while (lines.at(-1) === "") lines.pop()
    return collapseBlankLines(lines.join(pyText.NEWLINE), topLevel)
  }

  /**
   * `write()`'s statement, the functions it lifted (`inlineFunction()`) written above it, a blank line between:
   * `def _each_1(card): ...` then `deck.for_each(_each_1)`.
   */
  withLifted(write: () => string): string {
    const outer = this.lifted
    this.lifted = []
    try {
      const written = write()
      return this.lifted.length ? [...this.lifted, written].join("\n\n") : written
    } finally {
      this.lifted = outer
    }
  }

  /** One statement:  a class member in its class's body, a loop as Python says it (`loop()`), else as written. */
  statement(statement: P.ASTNode): string {
    const project = P.jsShapes.elementTagProject(statement)
    if (project !== undefined) return this.elementTag(project, P.jsShapes.elementTagName(statement))
    if (statement instanceof P.ASTClassMember) return String(this.writeAsMember(statement))
    const expression = statement instanceof P.ASTExpression ? statement : undefined
    const previous = this.asserts
    this.asserts = []
    try {
      const written =
        this.loop(statement) ??
        this.testBlock(expression) ??
        this.handlerBlock(expression) ??
        String(this.write(statement))
      // what it reads off a value hinted `X | None`, checked first -- see `assertThere()`
      return this.asserts.length ? `${this.asserts.join(pyText.NEWLINE)}${pyText.NEWLINE}${written}` : written
    } finally {
      this.asserts = previous
    }
  }

  /**
   * A view class's element tag, in its body:  `element_tag = "solitaire-card"`, from project `project`.
   * - Javascript's `static elementTag = core.defineElement(this, "Solitaire")`, named the same way (`elementTagFor()`):
   *   so the page Python prints draws each view as its element, as javascript's does (`core.draw_thing()`).
   * - Named here, as text:  Python's class body can't hand the class to the core as it's made.
   * - The page that draws a Python program defines the element itself, from its javascript (`PY.ElementsWriter`).
   * - `name`:  the tag's own word when it isn't the class's, e.g. an app's `App`:  `element_tag = "solitaire-app"`.
   */
  elementTag(project: string, name?: string): string {
    return `element_tag = ${this.quoted(elementTagFor(project, name ?? this.typeNameOf(this.currentClass ?? "")))}`
  }

  /** The `assert`s the statement being written needs, before it -- see `assertThere()`. */
  protected asserts: string[] | undefined

  /**
   * SIDE EFFECT:  `object`, written `written`, is read off:
   * if its hint says it may be nothing (`X | None`, e.g. a card's `pile`),
   * the statement says first that it isn't, `assert card.pile is not None`, so pyright knows.
   * - Why, in Owen's words (epic `python-target` P25, Q31 D):  "spell's knowledge, else assert".
   * - Once a block:  after it, pyright knows.
   * - Only for a name or a path of names, `start_pile`, `card.pile`.
   */
  protected assertThere(object: P.ASTExpression, written: string): void {
    // a read a check just before it found there:  pyright narrows it too -- see `noteChecked()`
    if (this.isCheckedRead(object)) return
    if (!this.asserts || !/^[\w.]+$/.test(written) || !this.hintedMaybeNothing(object)) return
    const key = `\0asserted:${written}`
    if (this.localValue(key)) return
    this.locals.at(-1)!.set(key, P.ProgramWriter.FOUND)
    this.asserts.push(`assert ${written} is not None`)
  }

  /**
   * Does `node`'s hint say it may be nothing, `X | None`?
   * - A getter so hinted (`returnHint()`), e.g. a card's `pile`, `Pile | None`;  a variable set to one, unchecked.
   */
  protected hintedMaybeNothing(node: P.ASTExpression, depth = 0): boolean {
    if (depth > 8) return false
    const inner = unwrapped(node)
    if (inner instanceof P.ASTPropertyExpression && !(unwrapped(inner.object) instanceof P.ASTTypeExpression)) {
      const owner = this.kindOf(inner.object)
      // an imported class's `a card belongs to one pile`:  its pile may be none
      if (this.project.owners.has(`${owner}.${inner.property.value}`)) return true
      const getter = this.project.getterOf(owner, inner.property.value)
      return !!getter && /\| None$/.test(this.returnHint(getter) ?? "")
    }
    if (inner instanceof P.ASTVariableExpression && !(inner instanceof P.ASTCoreExpression)) {
      const value = this.localValue(inner.name)
      if (!value || value === P.ProgramWriter.FOUND || value === node) return false
      return this.hintedMaybeNothing(value, depth + 1)
    }
    return false
  }

  /** A `def` or `class` -- a method or a getter in a class body too -- with `doc` as its docstring, if any. */
  definition(statement: P.ASTNode, doc: P.ASTDocComment | undefined): string {
    if (statement instanceof P.ASTMethodDefinition) return this.methodDefinition(statement, doc)
    if (statement instanceof P.ASTClassDeclaration)
      return this.classDeclaration(this.withProjectMembers(statement), doc)
    if (statement instanceof P.ASTPropertyDefinition) {
      // outside a class body:  a class this one doesn't write, e.g. one imported under another name (`Card:Playingcard`)
      return this.inClassBody ? this.memberDefinition(statement, doc) : this.ASTPropertyDefinition(statement, doc)
    }
    if (statement instanceof P.ASTStaticMethod) return this.staticMethod(statement, doc)
    if (statement instanceof P.ASTExpression) {
      const handler = this.handlerBlock(statement)
      // its docstring inside the handler's `def`
      if (handler && doc)
        return handler.replace(/^((?:@.*\n)*def .*:\n)/, `$1${pyText.indented(pyText.docstring(doc.lines))}\n`)
      if (handler) return handler
    }
    return String(this.write(statement))
  }

  /** A block's statements, indented by whoever puts it under its `:`. */
  ASTStatementBlock(node: P.ASTStatementBlock): string {
    return this.inBlock(() => this.blockBody(node))
  }

  /** `node`'s statements, one a line, `pass` for none -- see `pyText.block()`. */
  blockBody(node: P.ASTStatementBlock | P.ASTNode): string {
    const statements = node instanceof P.ASTStatementBlock ? [...(node.statements ?? [])] : [node]
    this.noteCheckedElses(statements)
    return this.statementLines(statements)
  }

  /** `try:`, then `except Exception as error:` and `finally:` as spell said them. */
  ASTTryCatchBlock(node: P.ASTTryCatchBlock): string {
    const { body, errorArg, catchBlock, finallyBlock } = node
    const parts = [pyText.block("try", this.blockBody(body))]
    if (catchBlock) {
      const caught = errorArg ? ` as ${this.write(errorArg)}` : ""
      parts.push(pyText.block(`except Exception${caught}`, this.blockBody(catchBlock)))
    }
    if (finallyBlock) parts.push(pyText.block("finally", this.blockBody(finallyBlock)))
    return parts.join(pyText.NEWLINE)
  }

  /**
   * A line of the program's start, e.g. `start the game`:  the line alone, `game.start()`.
   * - javascript skips it while an edit keeps the last run's things (epic `drawable-thing` P17):
   *   `if (!core.isCarryingOver)`.
   *   A Python program never keeps them, so here it always runs.
   * - Written as its statement is at this level:
   *   at the top, one that waits still runs through `asyncio.run()`.
   */
  ASTProgramStart(node: P.ASTProgramStart): string {
    const [statement] = node.statements.statements ?? []
    return statement ? this.statement(statement) : ""
  }

  /** `if condition:` and its statements. */
  ASTIfStatement(node: P.ASTIfStatement): string {
    this.noteChecked(node.condition, node.statements)
    const written = pyText.block(`if ${this.condition(node.condition)}`, this.blockBody(node.statements))
    this.noteGuard(node)
    return written
  }

  ASTElseIfStatement(node: P.ASTElseIfStatement): string {
    return pyText.block(`elif ${this.condition(node.condition)}`, this.blockBody(node.statements))
  }

  ASTElseStatement(node: P.ASTElseStatement): string {
    return pyText.block("else", this.blockBody(node.statements))
  }

  /** `yes if condition else no`. */
  ASTTernaryExpression(node: P.ASTTernaryExpression): string {
    this.noteChecked(node.condition, node.trueValue)
    this.noteChecked(node.condition, node.falseValue, "when false")
    const yes = this.operand(node.trueValue, "or", "lhs")
    const no = this.operand(node.falseValue, "or", "rhs")
    return `${yes} if ${this.bare(node.condition)} else ${no}`
  }

  /**
   * `return value`, or a bare `return`.
   * - A spell test's `return core.test(...)`:  its `with core.test(...):` block -- see `testBlock()`.
   */
  ASTReturnStatement(node: P.ASTReturnStatement): string {
    // in a loop's body, written from a function per item:  ends that turn only
    if (!node.value) return this.returnContinues ? "continue" : "return"
    // calling a method that gives nothing:  just the call, as at a body's last line (I47) -- see `returnAfter()`
    if (this.givesNothing(node.value)) return `${this.bare(node.value)}${this.returnAfter(node)}`
    this.returnsInPlace.set(node, this.mayBeNothing(node.value))
    return this.testBlock(node.value) ?? `return ${this.bare(node.value)}`
  }

  /** `name = value`:  Python has no `let` or `const`. */
  ASTAssignmentStatement(node: P.ASTAssignmentStatement): string {
    this.noteLocal(node)
    const previous = this.settingNow
    this.settingNow = node.thing
    try {
      return `${this.write(node.thing)} = ${this.bare(node.value)}`
    } finally {
      this.settingNow = previous
    }
  }

  /** `card = event.card`, a line each:  Python takes a tuple apart, not an object -- by our names. */
  ASTDestructuredAssignment(node: P.ASTDestructuredAssignment): string {
    const thing = this.tight(node.thing)
    return node.variables
      .map((variable) => `${this.write(variable)} = ${thing}.${this.nameOf(variable.name, "property")}`)
      .join(pyText.NEWLINE)
  }

  /** `await x`:  what it waits for, plain -- `PY.PyWriter` says the `await`, where it works out what waits. */
  ASTAwaitExpression(node: P.ASTAwaitExpression): string {
    return this.loop(node.expression) ?? String(this.write(node.expression))
  }

  ////////////////
  // ## Objects & text
  ////////////////

  /** `{"key": value}`:  a dict. */
  ASTObjectLiteral(node: P.ASTObjectLiteral): string {
    const entries = node.properties.map((property) =>
      property instanceof P.ASTMethodDefinition
        ? `${this.quoted(this.nameOf(property.methodName ?? ""))}: ${this.inlineFunction(property)}`
        : String(this.write(property))
    )
    return pyText.call("", entries, ["{", "}"])
  }

  /** `"key": value`;  with no value, the variable of its name. */
  ASTObjectLiteralProperty(node: P.ASTObjectLiteralProperty): string {
    const key = this.quoted(this.nameOf(node.property.value, "property"))
    const value = node.value ? this.bare(node.value) : this.nameOf(node.property.value, "variable")
    return `${key}: ${value}`
  }

  /**
   * Text with values in it:  an f-string, `f"{self.rank}-of-{self.suit}"`.
   * - Its text parts are as written, escapes and all (`\n`):  read first, so Python quotes the text itself.
   * - A view type's style sheet, javascript's `` css`...` `` (epic `drawable-thing` P10), is its text:  a plain string.
   */
  ASTTemplateString(node: P.ASTTemplateString): string {
    return this.fString(node.parts.map((part) => (typeof part === "string" ? unescaped(part) : { value: part })))
  }

  /**
   * A view type's style sheet, javascript's `` css`...` ``:  its text as the tag hands it back, its shared indent taken off,
   * in triple quotes, `css = """:host { ... }"""`.
   * - Its tabs indent as spaces:  its lines sit in the class's block, and Python's lint refuses tabs after spaces.
   * - Any other tag, or a sheet with a value in it:  as text with values in it, `ASTTemplateString()`.
   */
  ASTTaggedTemplate(node: P.ASTTaggedTemplate): string {
    if (node.tag !== "css" || node.parts.some((part) => typeof part !== "string")) return this.ASTTemplateString(node)
    const sheet = dedent(node.parts.join(""))
      .replace(/^\t+/gm, (tabs) => "  ".repeat(tabs.length))
      .replace(/\\/g, "\\\\")
      .replace(/"""/g, '\\"\\"\\"')
    return `"""${sheet}\n"""`
  }

  /** Spell source quoted in a test's line, e.g. `` `the rank of the card` ``:  plain text, or an f-string. */
  ASTBackTickExpression(node: P.ASTBackTickExpression): string {
    return this.fString([{ value: node.expression }])
  }

  ASTBacktickSubstitution(node: P.ASTBacktickSubstitution): string {
    return `{${this.bare(node.expression)}}`
  }

  ASTTripleBackTickExpression(node: P.ASTTripleBackTickExpression): string {
    return `"""${String(this.write(node.expression)).replace(/"""/g, '\\"\\"\\"')}"""`
  }

  /**
   * `parts`, text and values, as Python text:  `"plain"` when all text, else `f"{a}-of-{b}"`.
   * - Braces in the text are doubled, as an f-string reads them.
   */
  fString(parts: Array<string | { value: P.ASTExpression }>): string {
    if (parts.every((part) => typeof part === "string")) return this.quoted(parts.join(""))
    const body = parts
      .map((part) =>
        typeof part === "string"
          ? pyText.inQuotes(part).slice(1, -1).replace(/[{}]/g, "$&$&")
          : // Python 3.12 lets a value in braces use the f-string's own quotes (PEP 701)
            `{${this.bare(part.value)}}`
      )
      .join("")
    return `f"${body}"`
  }

  ////////////////
  // ## Drawing
  ////////////////

  /**
   * An element, as `spell_core`'s `h()` makes it:  `h("span", {"class": "suit"}, self.short_suit)`.
   * - It makes HTML text, as Python has no page (Q2).
   * - A value the page would track (`() => value` in javascript) is just the value:  the HTML is made once.
   * - A handler, `on_click=...`, is kept, for a page that can call back one day;  `h()` leaves it out of the HTML.
   * - A button for one of the program's actions (`<action "auto play"/>`) is the core's:
   *   `core.draw_action(self, "auto_play", {"class": "Play"})`, from the action's title, icon, key and enabled.
   */
  ASTJSXElement(node: P.ASTJSXElement): string {
    const attrs = (node.attrs ?? [])
      .map((attribute) => {
        const value = attribute.propValue
        // by the page's names, `class` first, as javascript draws them:  the core contract compares the HTML
        const key = attributeName(node.tagName, attribute.name, this.mayHoldObject(value))
        return `${this.quoted(key)}: ${value ? this.bare(value) : "True"}`
      })
      .sort((a, b) => Number(b.startsWith('"class"')) - Number(a.startsWith('"class"')))
    const props = attrs.length ? [pyText.call("", attrs, ["{", "}"])] : []
    const children = node.childValues.map((child) => this.bare(child))
    // a right-click menu, `<context-menu>`:  the core's hidden element, as javascript's
    if (node.contextMenu) {
      const items = node.contextMenu.map((item) => {
        if (typeof item === "string") return this.quoted(item === "-" ? item : this.nameOf(item, "method"))
        // a menu's items, by its name as written (epic `language` T156):  the page finds it
        if ("menu" in item) return pyText.call("", [`${this.quoted("menu")}: ${this.quoted(item.menu)}`], ["{", "}"])
        // an item with attributes:  its name and them, `["undo", {"icon-only": True}]`
        const props = Object.entries(item.props).map(
          ([key, value]) =>
            `${this.quoted(key)}: ${typeof value === "boolean" ? (value ? "True" : "False") : this.quoted(value)}`
        )
        return pyText.call(
          "",
          [this.quoted(this.nameOf(item.action, "method")), pyText.call("", props, ["{", "}"])],
          ["[", "]"]
        )
      })
      return pyText.call("core.draw_context_menu", ["self", pyText.call("", items, ["[", "]"])])
    }
    // a button for one of the program's actions, `<action "auto play"/>`:  the core draws it, from the action
    if (node.action) {
      const name = this.quoted(this.nameOf(node.action, "method"))
      const given = props.length ? props : children.length ? ["{}"] : []
      return pyText.call("core.draw_action", ["self", name, ...given, ...children])
    }
    return pyText.call("h", [this.quoted(node.tagName), ...props, ...children])
  }

  /**
   * A fragment, `<>...</>`:  a list of its children, `[h("a"), h("b")]`.
   * - `h()` opens a list up where it's a child, and so does a page drawing one (`drawn_children()`).
   */
  ASTJSXFragment(node: P.ASTJSXFragment): string {
    return pyText.call(
      "",
      node.childValues.map((child) => this.bare(child)),
      ["[", "]"]
    )
  }

  /** The value itself:  HTML text is made once -- see `ASTJSXElement()`. */
  ASTJSXLiveValue(node: P.ASTJSXLiveValue): string {
    return this.bare(node.expression)
  }

  ////////////////
  // ## Functions
  ////////////////

  /** A function of its own (see `methodDefinition()`), or one where a value goes (see `inlineFunction()`). */
  ASTMethodDefinition(node: P.ASTMethodDefinition): string {
    return node.inline ? this.inlineFunction(node) : this.methodDefinition(node, undefined)
  }

  /**
   * `def name(args) -> hint:` and its body, `doc` its docstring.
   * - Its parameters are its body's own, so what they are is known (`kindOf()`).
   * - Type hints where spell knows the kind (P13):  `def is_a_suit(self, suit: str) -> bool:` -- see `hintOf()`.
   */
  methodDefinition(
    node: P.ASTMethodDefinition,
    doc: P.ASTDocComment | undefined,
    { name, first, decorators = [] }: { name?: string; first?: "self" | "cls"; decorators?: string[] } = {}
  ): string {
    const defName = name ?? (node.methodName ? this.nameOf(node.methodName) : "_")
    const { inClassBody, returnContinues } = this
    this.inClassBody = false
    // a bare `return` in it is its own, even in a loop's body
    this.returnContinues = false
    try {
      // a method's parameter may be named for a property of its class;  a function inside it, nothing to do with one
      const memberOf = inClassBody ? this.currentClass : undefined
      const params = [...(first ? [first] : []), ...(node.args ?? []).map((arg) => this.param(arg, memberOf))]
      const body = this.inBlock(() => {
        this.noteParams(node)
        return this.blockBody(node.body)
      })
      // after its body:  what each `return` gives was noted in its place, after any guard -- see `returnsInPlace`
      const returns = this.returnHint(node)
      const docstring = doc ? `${pyText.docstring(doc.lines)}\n` : ""
      // spell can't tell what it gives:  `Any`, said out loud (Owen, Q30)
      const signature = `${pyText.call(`def ${defName}`, params)} -> ${returns ?? "Any"}`
      // a top-level action:  one undo step, run through the core -- see `actionDecorator()`
      const decorated = node.action ? [this.actionDecorator(node.action), ...decorators] : decorators
      const header = [...decorated.map((decorator) => `@${decorator}`), signature]
      return pyText.block(header.join(pyText.NEWLINE), `${docstring}${body}`)
    } finally {
      this.inClassBody = inClassBody
      this.returnContinues = returnContinues
    }
  }

  /**
   * What makes a top-level ACTION (`to deal the cards` outside any type) one undo step, or none
   * (epic `language` J149):  `core.as_action({"undone_as": "Deal the Cards"})`, above its `def`.
   * - A type's is described after its class instead, `core.describe_action(...)`.
   */
  protected actionDecorator(action: P.ASTActionUndo): string {
    const fields = Object.entries(action).map(
      ([key, value]) =>
        `${this.quoted(this.nameOf(key, "property"))}: ${value === true ? "True" : this.quoted(value as string)}`
    )
    return `core.as_action({${fields.join(", ")}})`
  }

  /**
   * A parameter, by our name, with its hint where spell knows its kind:  `suit: Suit`, `pile: Pile | None = None`.
   * - `memberOf`:  the class it's a method of, so it may be named for a property, or a value kind -- see `paramHint()`.
   */
  param(arg: P.ASTVariableExpression, memberOf?: string): string {
    const name = this.variableName(arg)
    // spell can't tell what it is:  `Any`, said out loud (Owen, Q30)
    const hint = this.paramHint(arg, memberOf) ?? "Any"
    const defaultValue = arg.default ? this.bare(arg.default) : undefined
    return defaultValue === undefined ? `${name}: ${hint}` : `${name}: ${hint} = ${defaultValue}`
  }

  /**
   * What parameter `arg` is, as a hint, as `TSWriter.paramType()` works it out:
   * - spell's own datatype for it
   * - a template's handler's `event`:  its event's own type, `KeyDownEvent`, once anything says what it holds
   * - a method's parameter named for a property of its class:  that property's -- `is_a_rank(self, rank: Rank)`
   * - a value kind's parameter named for it:  one of its values
   * - `undefined` if spell can't tell
   */
  paramHint(arg: P.ASTVariableExpression, memberOf: string | undefined): string | undefined {
    const declared = this.hintOf(kindOfDatatype(arg.datatype ?? arg.variable?.datatype))
    if (declared) return declared
    if (arg.handles && this.eventShapeOf(arg.handles.event)) return this.eventTypeName(arg.handles.event)
    if (!memberOf) return undefined
    const property = this.slotProperty(arg)
    if (property) return this.hintOf(this.propertyKind(property))
    const list = this.valueKindList(arg)
    return list && this.valueListHint(list)
  }

  /**
   * What `method` returns, as a hint:
   * - `None` when it never returns a value
   * - else the kind all its returns share, `str`, with `| None` after it when one may give nothing
   * - `Element` for a drawing, `None` for a test:  Python's `with` block returns nothing
   * - `undefined` when they differ or can't be told
   * - Worked out in its class, its parameters known -- see `ProgramWriter.returnedKinds()`.
   */
  returnHint(method: P.ASTMethodDefinition): string | undefined {
    const returns: P.ASTReturnStatement[] = []
    forEachReturn(method.body, (node) => returns.push(node))
    if (!returns.some((it) => it.value && !this.givesNothing(it.value))) return "None"
    if (returns.every((it) => it.value && isTestCall(it.value))) return "None"
    const isDrawing = returns.every((it) => it.value && unwrapped(it.value) instanceof P.ASTJSXElement)
    // a class of the program's may take the name
    if (isDrawing) return this.project.isClass("Element") ? undefined : "Element"
    const kinds = this.inPlace({ typeName: this.currentClass ?? "", methods: [method] }, () =>
      this.returnedKinds(method)
    )
    const values = kinds ? [...kinds] : []
    // one that may end without a `return`, or `return` alone:  nothing too
    const mayBeNothing =
      !kinds || kinds.has("nothing") || returns.some((it) => it.value && this.returnsNothingMaybe(it.value, method, it))
    const known = new Set(values.filter((kind) => kind !== "nothing"))
    if (known.size !== 1) return undefined
    const hint = this.hintOf([...known][0])
    return hint && mayBeNothing ? `${hint} | None` : hint
  }

  /**
   * May `value`, returned from `method`, be nothing?  As `mayBeNothing()` says, in `method`'s place.
   * - Also the list that owns a thing, `Pile.owner_of(card)`, as a card may be in no pile.
   */
  returnsNothingMaybe(value: P.ASTExpression, method: P.ASTMethodDefinition, node?: P.ASTReturnStatement): boolean {
    const inner = unwrapped(value)
    if (inner instanceof P.ASTScopedMethodInvocation && inner.methodName === "ownerOf") return true
    // as it was written, in its place:  after `if the pile is empty return 0`, its last item is there
    const inPlace = node && this.returnsInPlace.get(node)
    if (inPlace !== undefined) return inPlace
    return this.inPlace({ typeName: this.currentClass ?? "", methods: [method] }, () => this.mayBeNothing(value))
  }

  /**
   * What returning `value` gives:  through a call of the program's own method, what THAT returns --
   * `return await self.put_on_pile(pile)` gives what `put_on_pile()` gives.
   * - TypeScript has no need:  it works this out by itself.
   * - One already being worked out can't be told.
   */
  protected returnKindsOf(value: P.ASTExpression): Array<string | undefined> {
    const inner = unwrapped(value)
    const call = inner instanceof P.ASTAwaitExpression ? unwrapped(inner.expression) : inner
    if (!(call instanceof P.ASTScopedMethodInvocation) || call.thing instanceof P.ASTCoreExpression) {
      return super.returnKindsOf(value)
    }
    const method = this.project.methodOf(this.kindOf(call.thing), call.methodName)
    if (!method || this.returnsBeingTold.has(method)) return super.returnKindsOf(value)
    this.returnsBeingTold.add(method)
    try {
      const owner = this.kindOf(call.thing) ?? ""
      const kinds = this.inPlace({ typeName: owner, methods: [method] }, () => this.returnedKinds(method))
      return kinds ? [...kinds] : [undefined]
    } finally {
      this.returnsBeingTold.delete(method)
    }
  }

  /** The methods `returnKindsOf()` is working out:  one that calls itself can't be told. */
  private returnsBeingTold = new Set<P.ASTMethodDefinition>()

  /** May each `return` written give nothing, as `mayBeNothing()` said in its place -- see `returnsNothingMaybe()`. */
  protected returnsInPlace = new WeakMap<P.ASTReturnStatement, boolean>()

  /**
   * Python's hint for a value of `kind` (`kindOf()`) -- `undefined` for one it can't tell:
   * - `str`, `bool`, a class
   * - `float`, which takes an `int` too, as PEP 484 has it
   * - `List` (spell's), `list` (Python's)
   * - a list of values' own name, `Rank` -- see `valueListHint()`
   */
  hintOf(kind: string | undefined): string | undefined {
    if (kind === "text") return "str"
    if (kind === "number") return "float"
    if (kind === "choice") return "bool"
    if (kind === "list") return "List"
    if (kind === "array") return "list"
    const list = this.valueListOfKind(kind)
    if (list) return this.valueListHint(list)
    return kind && this.project.isClass(kind) ? this.typeNameOf(kind) : undefined
  }

  /**
   * The type of each event the program's templates handle:  `TSWriter.eventDeclarations()`, as Python says it.
   * - `ClickEvent = SentEvent` for one holding only what every event does.
   * - A class for one holding more, so its fields can be read:  an event is made as a `SentEvent`, its fields read by
   *   name, so a class only ever says what it has.
   * - `""` if none.
   */
  eventDeclarations(): string {
    const basics: string[] = []
    const classes: string[] = []
    for (const name of this.project.handledEvents.keys()) {
      const shape = this.eventShapeOf(name)
      if (!shape) continue
      const typeName = this.eventTypeName(name)
      if (!shape.size) basics.push(`${typeName} = SentEvent`)
      else {
        const fields = [...shape].map(([field, kind]) => {
          const hint = this.isNameableKind(kind) ? this.hintOf(kind) : undefined
          return `${this.nameOf(field, "variable")}: ${hint ?? "Any"}`
        })
        classes.push(pyText.block(`class ${typeName}(SentEvent)`, fields.join(pyText.NEWLINE)))
      }
    }
    const written = [...(basics.length ? [basics.join(pyText.NEWLINE)] : []), ...classes]
    return written.length ? `# what each event this program hears holds\n${written.join("\n\n\n")}` : ""
  }

  /**
   * The hint for one of `list`'s values:  its alias, `Rank`, written above its class (`valueListAliases()`);
   * without a name free for one, `Literal["red", "black"]` -- `undefined` if `Literal` can't say its values.
   */
  valueListHint(list: P.TSList): string | undefined {
    const literal = this.literalOf(list)
    return literal && (list.type ? this.typeNameOf(list.type) : literal)
  }

  /**
   * `list`'s values as a hint:  `Literal["ace", 2, "king"]`.
   * - `undefined` when it holds what `Literal` can't say:  a number with a fraction, or anything but plain values.
   */
  literalOf(list: P.TSList): string | undefined {
    const value = unwrapped(list.definition.value)
    if (!(value instanceof P.ASTEnumeration)) return undefined
    if (value.values.some((it) => typeof it === "number" && !Number.isInteger(it))) return undefined
    return `Literal${pyText.call("", this.items(value.enumeration), ["[", "]"])}`
  }

  /**
   * What goes above class `node`:  a name for one of each of its lists' values, `Rank = Literal["ace", 2, ...]`.
   * - As TypeScript's `export type Rank = (typeof Card.Ranks)[number]`.
   * - Python can't work a `Literal` out from the tuple, so it says the values again.
   */
  valueListAliases(node: P.ASTClassDeclaration): string {
    const lists = [...this.project.lists.values()]
    const own = (node.members ?? []).flatMap((member) => lists.filter((list) => list.definition === member))
    return own
      .flatMap((list) => {
        const literal = this.literalOf(list)
        return list.type && literal ? [`${this.typeNameOf(list.type)} = ${literal}`] : []
      })
      .join(pyText.NEWLINE)
  }

  /**
   * A function written where a value goes, e.g. a list's `filter()`'s:
   * - `lambda card: card.rank == "queen"` when it returns one expression
   *   (or only calls or sets one thing it doesn't need to)
   * - else a name, its `def` written above the statement it's in -- see `lifted`
   */
  inlineFunction(node: P.ASTMethodDefinition): string {
    const statements = (node.body.statements ?? []).filter((it) => !(it instanceof P.ASTBlankLine))
    const [only] = statements
    const params = (node.args ?? []).map((arg) => this.variableName(arg)).join(", ")
    const lambda = (body: string) => (params ? `lambda ${params}: ${body}` : `lambda: ${body}`)
    if (statements.length === 1) {
      const value =
        only instanceof P.ASTReturnStatement ? only.value : only instanceof P.ASTExpression ? only : undefined
      if (value) {
        // run later, once its class is made:  a class's own constant is `Card.SUITS` there, even in its body
        const { inClassBody } = this
        this.inClassBody = false
        try {
          return this.inBlock(() => {
            this.noteParams(node)
            return lambda(this.bare(value))
          })
        } finally {
          this.inClassBody = inClassBody
        }
      }
    }
    // more than one statement:  a `def` of its own, above the statement that uses it
    const name = `_${this.nameOf(node.methodName ?? "each")}_${this.lifted.length + 1}`
    this.lifted.push(this.methodDefinition(node, undefined, { name }))
    return name
  }

  /**
   * An event's handler, `core.on("card-click", (event) => {...})`, as Python registers one:
   * a decorator on a function named for the event --
   *
   * ```python
   * @core.on("card-click")
   * def on_card_click(event):
   *     ...
   * ```
   *
   * - `undefined` for anything else, e.g. a handler that's a name already.
   */
  handlerBlock(node: P.ASTExpression | undefined): string | undefined {
    const call = node && unwrapped(node)
    if (!call || !isCoreCall(call)) return undefined
    const { methodName, args } = call as P.ASTScopedMethodInvocation
    if (methodName !== "on" && methodName !== "once") return undefined
    const [event, handler] = args.args ?? []
    const method = handler && unwrapped(handler)
    const eventName = event && textValue(event)
    if (!eventName || !(method instanceof P.ASTMethodDefinition)) return undefined
    const name = this.nameOf(`on_${eventName.replace(/[^\w]+/g, "_")}`)
    return this.methodDefinition(method, undefined, {
      name,
      decorators: [`core.${methodName}(${this.bare(event)})`]
    })
  }

  /** The functions of the statement being written that are too long for a `lambda`:  written above it. */
  protected lifted: string[] = []

  /** Are we writing a class's body, outside its methods?  There, the class's own constants are bare names. */
  protected inClassBody = false

  /** While writing a loop's body (`loop()`):  a bare `return` in it is `continue`. */
  protected returnContinues = false

  ////////////////
  // ## Classes & instances
  ////////////////

  /** A class, by itself:  see `classDeclaration()`. */
  ASTClassDeclaration(node: P.ASTClassDeclaration): string {
    return this.classDeclaration(this.withProjectMembers(node), undefined)
  }

  /**
   * `class Card(Thing):`, `doc` its docstring, then its members:
   * - its constants
   * - its properties, `rank = prop(one_of=RANKS)`
   * - its getters (`@property`) and methods, one blank line between methods (PEP 8)
   */
  classDeclaration(node: P.ASTClassDeclaration, doc: P.ASTDocComment | undefined): string {
    const { type, superType, members } = node
    // our own class of an imported one:  the imported one, as it's imported here (`P.WriterProject.importedBases`)
    const imported = this.project.importedBases.get(type.name)
    const base = superType ? `(${imported ?? this.typeNameOf(superType.name)})` : ""
    const docstring = doc ? pyText.docstring(doc.lines) : ""
    const previous = this.inClassBody
    this.inClassBody = true
    try {
      const body = this.inClass(type.name, () => this.statementLines(members ?? []))
      const written = pyText.block(
        `class ${this.typeNameOf(type.name)}${base}`,
        [docstring, body].filter(Boolean).join("\n\n")
      )
      const aliases = this.valueListAliases(node)
      return aliases ? `${aliases}\n\n\n${written}` : written
    } finally {
      this.inClassBody = previous
    }
  }

  /** `Card(rank="queen", suit="spades")`:  a new thing, its props as keywords, by our names;  `Card()` for none. */
  ASTNewInstanceExpression(node: P.ASTNewInstanceExpression): string {
    const props = (node.props?.properties ?? []).map((property) => {
      if (property instanceof P.ASTMethodDefinition) return this.inlineFunction(property)
      const key = this.staticName(property.property.value)
      const value = property.value ? this.bare(property.value) : this.nameOf(property.property.value, "variable")
      return `${key}=${value}`
    })
    const type = String(this.write(node.type))
    // one of a library's own types:  the running program's class of its name (`makesByName()`)
    return pyText.call(this.makesByName(node.type.name) ? `core.class_to_make(${type})` : type, props)
  }

  /** `[a, b]`. */
  ASTListExpression(node: P.ASTListExpression): string {
    return pyText.call("", this.items(node.items), ["[", "]"])
  }

  /** A type, by our name:  `Card`. */
  ASTTypeExpression(node: P.ASTTypeExpression): string {
    return this.typeNameOf(node.name)
  }

  /** A type's prototype:  in Python, the class itself. */
  ASTPrototypeExpression(node: P.ASTPrototypeExpression): string {
    return String(this.write(node.type))
  }

  ////////////////
  // ## Class members
  ////////////////

  /** In its class's body:  a getter, `@property` and its `def`, or a method's `def`, `self` first -- see below. */
  ASTPropertyDefinitionAsMember(node: P.ASTPropertyDefinition): string {
    return this.memberDefinition(node, undefined)
  }

  /** `node`, a getter or method, in its class's body, `doc` its docstring:  `def is_a_suit(self, suit):`. */
  memberDefinition(node: P.ASTPropertyDefinition, doc: P.ASTDocComment | undefined): string {
    const name = this.nameOf(node.property.value)
    if (node.get) return this.methodDefinition(node.get, doc, { name, first: "self", decorators: ["property"] })
    return this.methodDefinition(node.method!, doc, { name, first: "self" })
  }

  /**
   * From outside its class:  its function, set on the class by `spell_core`'s decorator.
   * - `@Card.add_method("play")` above `def _card_play(self)`;  `@Card.add_property("pile")` for a getter.
   * - For a class of another project:  our own class of it has it in its body (`SP.subclassImportedTypes()`).
   * - `doc`:  its docstring, if any.
   */
  ASTPropertyDefinition(node: P.ASTPropertyDefinition, doc?: P.ASTDocComment): string {
    const type = this.typeNameOf(node.typeName)
    const name = this.nameOf(node.property.value)
    const helper = `_${this.nameOf(node.typeName, "variable")}_${name}`
    return this.inClass(node.typeName, () => {
      const method = node.get ?? node.method!
      // set on its class by `spell_core`'s decorator:
      // pyright refuses `Card.play = _card_play` (epic `python-target` P25)
      const decorator = `${type}.${node.get ? "add_property" : "add_method"}(${this.quoted(name)})`
      return this.methodDefinition(method, doc, { name: helper, first: "self", decorators: [decorator] })
    })
  }

  /**
   * A stored property in its class's body:  `rank = prop(one_of=RANKS)`.
   * - Made by `spell_core`'s `prop()` (a descriptor).
   * - its check's keys as keywords:  `oneOf` => `one_of`
   * - its first value:  `default=` (a value) or `init=` (made new for each thing)
   */
  ASTReactivePropertyAsMember(node: P.ASTReactiveProperty): string {
    // the spell that made it, above it (Owen, epic `people-and-orgs` P19)
    return this.withSpell(node, `${this.nameOf(node.property.value, "property")} = prop(${this.propArguments(node)})`)
  }

  /** From outside its class:  `Deck.declare_prop("is_set_up", type="choice")`. */
  ASTReactiveProperty(node: P.ASTReactiveProperty): string {
    const name = this.quoted(this.nameOf(node.property.value, "property"))
    const args = this.propArguments(node)
    return this.withSpell(node, `${this.write(node.type)}.declare_prop(${args ? `${name}, ${args}` : name})`)
  }

  /** `code`, below a comment saying the spell that made `node`, if any (`spellOf()`). */
  withSpell(node: P.ASTNode, code: string): string {
    const spell = this.spellOf(node)
    return spell ? [pyText.comment(spell), code].join(pyText.NEWLINE) : code
  }

  /** A stored property's `prop()` keywords:  its check's, then `default=` or `init=` -- see above. */
  propArguments(node: P.ASTReactiveProperty): string {
    const args = (node.check?.properties ?? []).flatMap((property) => {
      if (!(property instanceof P.ASTObjectLiteralProperty) || !property.value) return []
      const key = this.nameOf(property.property.value, "property")
      const value = unwrapped(property.value)
      // a type's name:  as we name types, e.g. `type="Pile"`
      const isType = key === "type" && value instanceof P.ASTStringLiteral && this.project.isClass(value.value)
      return [`${key}=${isType ? this.quoted(this.typeNameOf((value as P.ASTStringLiteral).value)) : this.bare(value)}`]
    })
    const initial = node.initializer && unwrapped(node.initializer)
    if (initial) {
      const isValue = initial instanceof P.ASTLiteral || initial instanceof P.ASTConstantExpression
      args.push(isValue ? `default=${this.bare(initial)}` : `init=lambda: ${this.bare(initial)}`)
      if (this.madeEarly(node)) args.push("early=True")
    }
    return args.join(", ")
  }

  /**
   * In its class's body:  `RANKS = ("ace", 2, ...)`, a constant in capitals;  the item type, `item_type = Card`.
   * - A list of values written out is a tuple, as it never changes.
   *   A list there would be one list every thing shares (ruff's RUF012).
   */
  ASTStaticDefinitionAsMember(node: P.ASTStaticDefinition): string {
    const value = unwrapped(node.value)
    const items =
      value instanceof P.ASTEnumeration
        ? value.enumeration
        : value instanceof P.ASTArrayLiteral
          ? value.items
          : undefined
    const written = items
      ? pyText.call("", [...this.items(items), ...(items.length === 1 ? [""] : [])], ["(", ")"])
      : this.bare(node.value)
    return this.withSpell(node, `${this.staticName(node.name)} = ${written.replace(/, \)$/, ",)")}`)
  }

  ASTStaticDefinition(node: P.ASTStaticDefinition): string {
    return this.withSpell(node, `${this.write(node.type)}.${this.staticName(node.name)} = ${this.bare(node.value)}`)
  }

  /**
   * A class-level name, by our name:
   * - a list of values in capitals, a constant:  `Ranks` => `RANKS`
   * - spell's `instanceType` is `spell_core`'s `item_type`
   * - the rest as any member:  `exclusive`
   */
  staticName(name: string): string {
    if (name === "instanceType") return "item_type"
    return /^[A-Z]/.test(name) ? this.nameOf(name, "constant") : this.nameOf(name, "property")
  }

  /** In its class's body:  `@staticmethod` and its `def`. */
  ASTStaticMethodAsMember(node: P.ASTStaticMethod): string {
    return this.staticMethod(node, undefined)
  }

  /** `@staticmethod`, `doc` its docstring;  a getter too:  Python has no class-level property. */
  staticMethod(node: P.ASTStaticMethod, doc: P.ASTDocComment | undefined): string {
    return this.methodDefinition(node.method, doc, { name: this.nameOf(node.name), decorators: ["staticmethod"] })
  }

  /** From outside its class:  `Card.name = staticmethod(...)`, its function written first. */
  ASTStaticMethod(node: P.ASTStaticMethod): string {
    const type = this.write(node.type)
    const name = this.nameOf(node.name)
    const helper = `_${this.nameOf(node.typeName, "variable")}_${name}`
    const def = this.methodDefinition(node.method, undefined, { name: helper })
    return `${def}\n\n\n${type}.${name} = staticmethod(${helper})`
  }

  /** Its `member`, set on its class from outside, wherever that class is written. */
  ASTPatchedMember(node: P.ASTPatchedMember): string {
    return String(this.write(node.member))
  }

  /** A property's rules, from outside its class:  `Card.declare_rules("title", [{"type": "empty"}])`. */
  ASTPropertyRules(node: P.ASTPropertyRules): string {
    const name = this.quoted(this.nameOf(node.property.value, "property"))
    return this.withSpell(node, `${this.write(node.type)}.declare_rules(${name}, ${this.bare(node.rules)})`)
  }

  /**
   * What a template says about an action or event, from outside its class (epic `elemental-spell` P5):
   * `core.describe_action(Card, "turn_over", {"title": "turn it over", "shortcuts": ["meta+T"]})`,
   * `core.describe_event(Card, "flipped", {"params": {"side": "direction"}})`.
   * - Fields and members by Python's names:  `"enabled_when": "turn_over_is_enabled"`.
   */
  /** A member's name as text, as Python names it:  `"move_to_queue"`. */
  ASTMemberNameLiteral(node: P.ASTMemberNameLiteral): string {
    return this.quoted(this.nameOf(node.name))
  }

  ASTTypeDescription(node: P.ASTTypeDescription): string {
    const method = {
      action: "describe_action",
      event: "describe_event",
      menu: "describe_menu",
      after: "add_after_hook",
      hook: "add_action_hook",
      timer: "add_timer"
    }[node.describes]
    const name = this.quoted(node.describes === "event" ? node.name : this.nameOf(node.name))
    const fields = Object.entries(node.description).map(([key, value]) => {
      return `${this.quoted(this.nameOf(key, "property"))}: ${this.descriptionValue(value)}`
    })
    const code = `core.${method}(${this.write(node.type)}, ${name}, {${fields.join(", ")}})`
    // an event's and a menu's one line says it;  an action's spell, an after hook's, a hook's and a timer's, is the method above
    return node.describes === "event" || node.describes === "menu" ? this.withSpell(node, code) : code
  }

  /** One field of a type's description as Python -- see `P.ASTDescriptionValue`. */
  protected descriptionValue(value: P.ASTDescriptionValue): string {
    if (value === true) return "True"
    if (typeof value === "number") return String(value)
    if (typeof value === "string") return this.quoted(value)
    if (Array.isArray(value)) return `[${value.map((item) => this.quoted(item)).join(", ")}]`
    if ("member" in value && typeof value.member === "string") return this.quoted(this.nameOf(value.member))
    if ("type" in value && typeof value.type === "string") return `lambda: ${this.typeNameOf(value.type)}`
    if ("members" in value && Array.isArray(value.members)) {
      return `[${value.members.map((item) => this.quoted(item === "-" ? item : this.nameOf(item))).join(", ")}]`
    }
    const entries = Object.entries(value as Record<string, string>)
    return `{${entries.map(([key, text]) => `${this.quoted(key)}: ${this.quoted(text)}`).join(", ")}}`
  }

  ////////////////
  // ## Settings
  ////////////////

  /** Python for each infix operator's meaning (`P.ASTOperator`). */
  static OPERATORS: Record<P.ASTOperator, string> = {
    and: "and",
    or: "or",
    equals: "==",
    "not equals": "!=",
    "exactly equals": "==",
    "not exactly equals": "!=",
    "less than": "<",
    "greater than": ">",
    "at most": "<=",
    "at least": ">=",
    plus: "+",
    minus: "-",
    times: "*",
    "divided by": "/"
  }
}

/** How tightly each operator binds in Python:  higher binds tighter. */
const PRECEDENCE: Record<P.ASTOperator, number> = {
  or: 3,
  and: 4,
  equals: 8,
  "not equals": 8,
  "exactly equals": 8,
  "not exactly equals": 8,
  "less than": 8,
  "greater than": 8,
  "at most": 8,
  "at least": 8,
  plus: 11,
  minus: 11,
  times: 12,
  "divided by": 12
}

/** SIDE EFFECT:  calls `callback` with each `return` in `body` -- not one in a function inside it, which is its own. */
function forEachReturn(body: unknown, callback: (node: P.ASTReturnStatement) => void): void {
  if (Array.isArray(body)) return body.forEach((item) => forEachReturn(item, callback))
  if (!(body instanceof P.ASTNode) || body instanceof P.ASTMethodDefinition) return
  if (body instanceof P.ASTReturnStatement) callback(body)
  for (const [key, value] of Object.entries(body)) if (key !== "match") forEachReturn(value, callback)
}

/** Is `value` spell's test, `core.test(name, fn)`?  Python writes it as a `with` block, which returns nothing. */
function isTestCall(value: P.ASTExpression): boolean {
  const inner = unwrapped(value)
  return isCoreCall(inner) && (inner as P.ASTScopedMethodInvocation).methodName === "test"
}

/**
 * Does module `body` use `spell_core`'s `name`?
 * - A function by its call, `position(...)`:  a variable may say the word.
 * - `Element` by its hint:  a comment may say the word.
 */
function usesCoreName(body: string, name: string): boolean {
  if (name === "Element") return /-> Element\b/.test(body)
  return new RegExp(`\\b${name}\\b${CALLED.has(name) ? "\\(" : ""}`).test(body)
}

/** `from typing import ...`, for the hints `code` says:  `Any`, a hint spell couldn't tell;  `Literal`, a list's values. */
function typingImport(code: string): string | false {
  const names = [/(?:: |-> |\[)Any\b/.test(code) && "Any", /\bLiteral\[/.test(code) && "Literal"].filter(Boolean)
  return names.length > 0 && `from typing import ${names.join(", ")}`
}

/** The kind (`kindOf()`'s word) of a value spell declares as `datatype`:  `text`, `number`, a class's name. */
function kindOfDatatype(datatype: P.Datatype | RegExpConstructor | undefined): string | undefined {
  return kindFromDatatype(datatype)
}

/** `group`'s statements, and those of the groups in it, in order. */
function flattened(group: P.ASTStatementGroup): P.ASTNode[] {
  return (group.statements ?? []).flatMap((statement) =>
    statement instanceof P.ASTStatementGroup && !(statement instanceof P.ASTTryCatchBlock)
      ? flattened(statement)
      : [statement]
  )
}

/**
 * Is `node` an event's handler, `core.on("card-click", (event) => {...})`?
 * - Written as a `def` -- see `handlerBlock()`.
 */
function isHandlerCall(node: P.ASTNode): boolean {
  const call = node instanceof P.ASTExpression ? unwrapped(node) : undefined
  if (!call || !isCoreCall(call)) return false
  const { methodName, args } = call as P.ASTScopedMethodInvocation
  const handler = args.args?.[1]
  return (
    (methodName === "on" || methodName === "once") && !!handler && unwrapped(handler) instanceof P.ASTMethodDefinition
  )
}

/** Is `node` a `def` or a `class` of its own -- a method or a getter too -- which a docstring above goes inside? */
function isDefinitionStatement(node: P.ASTNode): boolean {
  return (
    (node instanceof P.ASTMethodDefinition && !node.inline) ||
    node instanceof P.ASTClassDeclaration ||
    node instanceof P.ASTPropertyDefinition ||
    node instanceof P.ASTStaticMethod
  )
}

/** The text of `node` if it's quoted text written out, `"-of-"` -- `undefined` for anything else. */
function textLiteral(node: P.ASTExpression): string | undefined {
  const inner = unwrapped(node)
  return inner instanceof P.ASTStringLiteral && inner.quote ? inner.value : undefined
}

/**
 * SIDE EFFECT:  `count` blank lines at `index` of `lines`, as PEP 8 wants before a `def` or `class`.
 * - They go above the declaration markers that go with it.
 * - None at the very top.
 */
function separateAt(lines: string[], index: number, count: number): void {
  let start = index
  while (start > 0 && lines[start - 1] === "") start--
  const gap = start === 0 ? [] : Array<string>(count).fill("")
  lines.splice(start, index - start, ...gap)
}

/** `text` with no more than two blank lines in a row at the top level, one inside a block. */
function collapseBlankLines(text: string, topLevel: boolean): string {
  return text.replace(topLevel ? /\n{4,}/g : /\n{3,}/g, topLevel ? "\n\n\n" : "\n\n")
}

/** `spell_core`'s functions imported only when the code CALLS them:  a variable may be named `position` too. */
const CALLED = new Set(["position", "spell_position", "end_position", "with_spell_positions"])

/** Text written with javascript's escapes, as a template's part is (`a\nb`), read:  the text itself. */
function unescaped(written: string): string {
  return written.replace(/\\([\s\S])/g, (_escape, char: string) => ({ n: "\n", t: "\t", r: "\r" })[char] ?? char)
}
