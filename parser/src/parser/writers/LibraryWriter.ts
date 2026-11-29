import { P } from "spell/parser/parser"

// Import directly to avoid circular import
import * as jsText from "./jsText"
import { TSWriter } from "./TSWriter"

/**
 * What a compiled LIBRARY imports its core from:  the core with no drawing, so no Solid -- `spell/parser/core/model`.
 * - By the core's PACKAGE name, as its `package.json` exports it, never the `spell/parser/core/...` alias.
 *   - The repo's aliases reach only the files a `tsconfig.json` includes.
 *   - A library lives with its project, e.g. spell-app's `spaces/@spell/...`, which none includes.
 *   - node, vite and `tsx` all read a package's exports, wherever the importing file is.
 */
export const LIBRARY_CORE_MODULE = "spell/parser/core/model"

/****************
 * ### `LibraryWriter`
 * Writes a project as a LIBRARY:  its classes as ONE TypeScript module, for other code to import.
 * - e.g. `import { Person } from "./People.lib.ts"`
 * - the `ts/lib` target (epic `people-and-orgs` P3)
 * - As `TSWriter`, with:
 *   - its classes as they are:  their properties, getters, methods, statics, with the types spell knows
 *   - its top-level functions, as they are
 *   - the program's top-level STEPS left out:  headings, tests, `print`, the things it makes
 *     - So importing it runs nothing but the class declarations.
 *   - its core imported from `spell/parser/core/model` (`LIBRARY_CORE_MODULE`), and only what it uses:
 *     no Solid, and a thing it makes registers in no program's list
 * - One file, its own types, with no `.d.ts` beside it (Owen's pick, the layout page's Q5).
 *   - The repo's code imports it as it imports any TypeScript (vite, `tsx`, `tsc`).
 *   - A browser page with no build step, or plain node, can't load it as is:  it needs a build, as the core does.
 * - A project that draws can't be a library:  its target says it can't draw (`SP.TARGETS`).
 ****************/
export class LibraryWriter extends TSWriter {
  /** A library's core has no running program to ask, so each `new` is its own class. */
  protected override makesByName(): boolean {
    return false
  }

  /** The writer with no project, made the first time it's asked for (as `TSWriter.instance`). */
  static override get instance(): LibraryWriter {
    return (LibraryWriter.library ??= new LibraryWriter())
  }

  /** `instance`, once made. */
  private static library: LibraryWriter | undefined

  /** A library's core holds no Solid:  a getter that waits is plain async, and so is one over it. */
  protected readsThroughSolid = false

  /** Writing a file's own top level, where only the declarations are kept -- see `ASTStatementGroup()`. */
  protected atTopLevel = true

  /** As `TSWriter`'s, starting at a file's top level. */
  forProject(files: P.ASTNode[][], scope?: P.Scope, options?: P.WriterOptions): this {
    const writer = super.forProject(files, scope, options)
    writer.atTopLevel = true
    return writer
  }

  /** `method`, a getter that waits, as a plain async getter, since a library's core holds no drawing. */
  waitedGetter(method: P.ASTMethodDefinition, name: string, thisType?: string): string {
    const answer = `return (async () => ${this.write(method.body)})()`
    return `${name}${this.params(method, thisType)} ${jsText.Block({ children: answer })}`
  }

  /**
   * Never steps:  a library's core (`spell/parser/core/model`) has no `core.steps()`, and no page to hold for;
   * what waits is plain `async`.
   */
  protected writesAsSteps(_method: P.ASTMethodDefinition): boolean {
    return false
  }

  /** It answers with a promise:  see `waitedGetter()`. */
  protected answersAtOnce(_method: P.ASTMethodDefinition): boolean {
    return false
  }

  /** `await` the promise itself:  a library's core has no `answerOf()`. */
  protected answerOf(_node: P.ASTPropertyExpression, object: string, name: string): string {
    return `await ${object}.${name}`
  }

  /** A file's statements, at the top level:  only its declarations (`libraryHalf()`);  any other group as `TSWriter`'s. */
  ASTStatementGroup(node: P.ASTStatementGroup): string {
    if (!this.atTopLevel) return super.ASTStatementGroup(node)
    this.atTopLevel = false
    try {
      return super.ASTStatementGroup(new P.ASTStatementGroup(node.match, { statements: libraryHalf(node.statements) }))
    } finally {
      this.atTopLevel = true
    }
  }

  /** As `TSWriter`'s, its core import from `spell/parser/core/model`, naming only what the code uses. */
  module(code: string): string {
    return libraryImports(super.module(code))
  }
}

////////////////
// ## Helpers
////////////////

/**
 * Of `statements`, the top level of a file, what a library keeps:
 * - its declarations (`isDeclaration()`)
 * - its top-level functions
 * - A nested group's (e.g. under a heading), the same way.
 *   A `try` block is a step, and goes.
 * - A docstring goes with what it documents:
 *   a heading's `/** Using them *\/`, above the steps, goes too.
 */
export function libraryHalf(statements: P.ASTNode[] = []): P.ASTNode[] {
  const kept: P.ASTNode[] = []
  statements.forEach((statement, index) => {
    if (statement instanceof P.ASTStatementGroup && !(statement instanceof P.ASTTryCatchBlock)) {
      kept.push(...libraryHalf(statement.statements))
    } else if (statement instanceof P.ASTDocComment ? documentsKept(statements, index) : isKept(statement)) {
      kept.push(statement)
    }
  })
  return kept
}

/** Does a library keep `statement`, at a file's top level:  a declaration, or a top-level function? */
function isKept(statement: P.ASTNode): boolean {
  return isDeclaration(statement) || (statement instanceof P.ASTMethodDefinition && !!statement.methodName)
}

/** Is the docstring at `statements[index]` above something a library keeps (`isKept()`), past blank lines? */
function documentsKept(statements: P.ASTNode[], index: number): boolean {
  const next = statements.slice(index + 1).find((it) => !(it instanceof P.ASTBlankLine))
  return !!next && !(next instanceof P.ASTDocComment) && isKept(next)
}

/**
 * Is `statement` part of a file's declarations, kept as it is where only declarations are written:
 * a class, what's added to one, a comment.
 * - `LibraryWriter` keeps them;  so does Python's page writer, `PY.ElementsWriter`.
 */
export function isDeclaration(statement: P.ASTNode): boolean {
  return declarationKinds().some((kind) => statement instanceof kind)
}

/** `code`'s `@spell/core` import as a library's:  from `spell/parser/core/model`, naming only what the rest of `code` uses. */
function libraryImports(code: string): string {
  return code.replace(P.jsShapes.CORE_IMPORT, (_line, imported: string) => {
    const body = code.replace(P.jsShapes.CORE_IMPORT, "")
    const used = imported.split(/,\s*/).filter((name) => new RegExp(`\\b${name}\\b`).test(body))
    return used.length ? `import { ${used.join(", ")} } from "${LIBRARY_CORE_MODULE}"` : ""
  })
}

/** The kinds of statement `isDeclaration()` keeps.  Made when first asked for. */
function declarationKinds(): Array<abstract new (...args: never[]) => P.ASTNode> {
  return (DECLARATION_KINDS ??= [
    P.ASTClassDeclaration,
    P.ASTPropertyDefinition,
    P.ASTReactiveProperty,
    P.ASTStaticDefinition,
    P.ASTStaticMethod,
    P.ASTPatchedMember,
    P.ASTPropertyRules,
    P.ASTDocComment,
    P.ASTPreservedComment,
    P.ASTLineComment,
    P.ASTBlockComment,
    P.ASTBannerComment,
    P.ASTBlankLine
  ])
}

/** See `declarationKinds()`:  made then, as the AST classes may not be loaded when this module is. */
let DECLARATION_KINDS: Array<abstract new (...args: never[]) => P.ASTNode> | undefined
