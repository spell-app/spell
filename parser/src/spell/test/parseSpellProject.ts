import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"

// every language pack, past English:  tests read them all (epic `solid-2-final` P11)
import "spell/parser/spell/languages/all"

/**
 * Parse + compile a spell project headlessly, the same way `SpellProject` does in the app:
 * - ONE `ProjectScope` with a clone of the root spell parser
 * - every type and method the files declare stubbed first, as `P.IncrementalProject` does:
 *   `parser.stubDeclaredTypes()`, `stubDeclaredVariables()`, `stubDeclaredMethods()`, `stubDeclaredProperties()`
 * - one `FileScope` per file under it, all sharing that parser, parsed in order
 * - ALL files parsed first, THEN all compiled, so lazy compile-time lookups see the whole project
 * - NOTE: skips `SpellFile` / `SpellProject` themselves, as they load contents from the server.
 * - Used as the "same as a full parse" reference for incremental parsing:  compare `summarize()` results.
 * - `parentScope` defaults to the root scope of the files' languages (`SP.Language.rootScopeFor()`)
 *   -- pass a `P.ImportScope` to parse against imports, or another language's root.
 * - Each file in the language its path names, as `SpellProject` reads it (epic `spanish` P19):
 *   `/Carta.es.spell` by Spanish's rules, with the project parser's twin (`SP.SpellParser.twinFor()`).
 *   - A path naming none, `/test.spell`, reads as `parentScope`'s language:  English, unless you pass another's root.
 * - Projects written in the test, inline.
 *   The frozen test projects (`@spell/test`) are spell-app's, read with its `spell/app/spaces/test`:
 *   spell-parser's tests never read a higher repo's files.
 */
export function parseSpellProject(
  files: SpellSourceFile[],
  {
    parentScope = SP.Language.rootScopeFor(languagesOf(files)),
    projectPath = "/test-project",
    natives = [],
    targets = [],
    holdReadsFor
  }: {
    parentScope?: P.Scope
    /** The project's address, for a line that reads it:  `@spell/examples/recipe-box`.  Default:  none. */
    projectPath?: string
    /**
     * Its code files, `/clipboard.ts` and `/clipboard.py` with their text:  what `call native` calls
     * (`SP.NativeCode`).  Default:  none.
     */
    natives?: SP.NativeSource[]
    /** What its project file says it compiles to besides javascript, e.g. `["py"]`, for a line that warns.  Default:  none. */
    targets?: string[]
    /** What its project file says its places hold what they read for, in seconds (`holdReadsFor`).  Default:  none. */
    holdReadsFor?: number
  } = {}
): ParsedSpellProject {
  const projectScope = new P.ProjectScope({
    name: "test-project",
    path: projectPath,
    parser: parentScope.parser!.clone({ module: projectPath }),
    parentScope
  })
  SP.SpellWarnings.compilesTo(projectScope, targets)
  SP.SpellProject.setHoldReadsFor(projectScope, holdReadsFor)
  if (natives.length) SP.NativeCode.listIn(projectScope, SP.NativeCode.of(natives, projectPath.replace(/^\//, "")))
  const parsers = files.map(({ path, contents }) => parserFor(projectScope, path, contents))

  // every type, one-of-a-kind, method and property the files declare,
  // so a line can name or call one declared further down
  files.forEach(({ contents }, index) => parsers[index]!.stubDeclaredTypes(projectScope, [contents]))
  files.forEach(({ contents }, index) => parsers[index]!.stubDeclaredVariables(projectScope, [contents]))
  files.forEach(({ contents }, index) => parsers[index]!.stubDeclaredMethods(projectScope, [contents]))
  files.forEach(({ contents }, index) => parsers[index]!.stubDeclaredProperties(projectScope, [contents]))
  const parsed = files.map(({ path, contents }, index) => {
    const parser = parsers[index]!
    const own = parser === projectScope.parser ? {} : { parser }
    const scope = new P.FileScope({ name: path, path, parentScope: projectScope, ...own })
    const start = performance.now()
    const match = scope.parse(contents, "block")
    const parseMsec = performance.now() - start
    return { path, contents, scope, match, parseMsec }
  })

  const parsedFiles = parsed.map(({ path, contents, scope, match, parseMsec }) => {
    const start = performance.now()
    // the file's language in play, as a compile has it:  its words go singular and plural by its rules
    const compiled = scope.parser!.inPlay(() => (P.JSWriter.instance.writeMatch(match) as string | undefined) ?? "")
    const compileMsec = performance.now() - start
    const errors = describeParseErrors(match)
    return { path, contents, scope, match, compiled, errors, warnings: describeWarnings(match), parseMsec, compileMsec }
  })

  return { scope: projectScope, files: parsedFiles }
}

/**
 * `files` compiled as a project would be:
 * - `marked`:  each file's code, with its statements' `/*! SPELL: DECLARES` markers inline,
 *   as `SpellProject` combines them, before `split()`
 *   - a class member's in its class's body
 * - `code`:  that, markers out, as its `<Project>.spell.js`
 *   - led by its import lines when it imports a project (`parentScope`), as a compile's is
 * - `declarations`:  as its `<Project>.declarations.json5`, read back as another project would
 * - `map`:  with `options.sourceMap`, its source map, marks made as it was written (`P.SourceMarks`);
 *   `code` is then the code with the marks taken out again, which must be what it is without them
 */
export function compiledSpellProject(
  files: SpellSourceFile[],
  options: {
    version?: string
    exports?: string[]
    parentScope?: P.Scope
    languages?: string[]
    sourceMap?: boolean
    /** A debugging build's, where each line may stop:  `P.WriterOptions.debugging`, see `P.DebugSteps`. */
    debugging?: boolean
    /** Its code files, for `call native`:  see `parseSpellProject()`. */
    natives?: SP.NativeSource[]
    /** Its writer:  javascript's by default;  `PY.PyWriter.instance` for Python. */
    writer?: P.ProgramWriter
    /** Its address, `@test/store-a`:  see `parseSpellProject()`.  Default:  none. */
    projectPath?: string
  } = {}
) {
  const { scope, files: parsed } = parseSpellProject(files, {
    parentScope: options.parentScope,
    natives: options.natives,
    ...(options.projectPath !== undefined && { projectPath: options.projectPath })
  })
  const parts = parsed.map(({ match, compiled }) => (match?.AST instanceof P.ASTStatementGroup ? match.AST : compiled))
  const sourceMarks = options.sourceMap
    ? new P.SourceMarks(SP.SpellProject.sourcePlaceOf, SP.SpellProject.partPlaceOf)
    : undefined
  // what it imports, as a project's compile has it:  its import lines, and its own class of an imported type
  // - none with no imports, so a built-in template's code lines (`codeLines`) count from its first class
  const writer = options.writer ?? P.JSWriter.instance
  const header = scope.parentScope instanceof P.ImportScope ? SP.SpellProject.importHeaderFor(scope, writer) : ""
  // what its project file says that changes the code, e.g. its `exports` made by name (`writerOptionsFor()`)
  const writerOptions = {
    ...SP.SpellProject.writerOptionsFor(options),
    ...(options.debugging && { debugging: { placeOf: SP.SpellProject.debugPlaceOf } })
  }
  // a function from its code files this target has no file for:  as a project's compile, refused
  const refusal = SP.NativeCode.refusalFor(writer, parts)
  if (refusal) throw new P.ParserError({ message: refusal, activity: "compiledSpellProject", params: {} })
  const combine = () => SP.SpellProject.combineCompiled(parts, writer, header, scope, writerOptions)
  const marked = sourceMarks ? P.SourceMarks.during(sourceMarks, combine) : combine()
  const languages = [...new Set(languagesOf(files).map((language) => language.lang))]
  const split = SP.SpellDeclarations.split(marked, scope, { languages, ...options })
  const mapped = sourceMarks?.extract(split.code, {
    sources: new Map(files.map(({ path, contents }) => [path, contents] as const))
  })
  return {
    marked,
    code: mapped?.code ?? split.code,
    map: mapped?.map,
    declarations: SP.SpellDeclarations.read(JSON.stringify(split.declarations))!
  }
}

/**
 * What must NOT change between a full parse and an incremental one:  compiled output, errors and warnings per file.
 * - Leaves out timings and `Match` objects.
 */
export function summarize(project: ParsedSpellProject): SpellProjectSummary {
  return project.files.map(({ path, compiled, errors, warnings }) => ({ path, compiled, errors, warnings }))
}

/** `"<line>:<ch> <message>"` for each parse error in `match`, 1-based line to match editor. */
export function describeParseErrors(match: P.Match | undefined): string[] {
  if (!match) return ["no match"]
  return (SP.Block.getParseErrors(match) ?? []).map((error) => {
    // `.value` is `ASTParseError`-specific -- same lookup as `SpellFile.parse()`.
    const message = (error.AST as unknown as { value?: string } | undefined)?.value ?? error.inputText
    return `${(error.line ?? 0) + 1}:${error.char ?? 0} ${message}`
  })
}

/** `"<line>:<ch> <message>"` for each warning in `match` -- see `SP.SpellWarnings` -- 1-based line to match editor. */
export function describeWarnings(match: P.Match | undefined): string[] {
  if (!match) return []
  return SP.SpellWarnings.in(match).map(({ at, message }) => `${(at.line ?? 0) + 1}:${at.char ?? 0} ${message}`)
}

/**
 * Fresh `P.IncrementalProject` of `files`, set up as `parseSpellProject()` sets up a project.
 * - `keepLastGood`:  a broken line keeps its last working declarations (see `P.IncrementalProject`).
 * - `parentScope` and `projectPath`:  as `parseSpellProject()` takes them, e.g. a project's imports.
 * - Compare it with a full parse:  `summarizeIncremental(project)` against `summarize(parseSpellProject(files))`.
 */
export function incrementalSpellProject(
  files: SpellSourceFile[],
  keepLastGood = false,
  {
    parentScope = SP.Language.rootScopeFor(languagesOf(files)),
    projectPath = "/test-project"
  }: { parentScope?: P.Scope; projectPath?: string } = {}
): P.IncrementalProject {
  const scope = new P.ProjectScope({
    name: "test-project",
    path: projectPath,
    parser: parentScope.parser!.clone({ module: projectPath }),
    parentScope
  })
  return new P.IncrementalProject({
    scope,
    keepLastGood,
    files: files.map(({ path, contents }) => ({ path, text: contents, parser: parserFor(scope, path, contents) }))
  })
}

/** The languages `files` are written in, by their paths, in order:  `/Carta.es.spell` is Spanish (epic `spanish` P19). */
function languagesOf(files: SpellSourceFile[]): SP.Language[] {
  return [...new Set(files.map(({ path }) => SP.Language.forFile(path)))]
}

/**
 * The parser file `path` parses with in `projectScope`:  its parser's twin in the language its path names
 * and the shape `contents` is in (`SP.SpellParser.twinFor()`) -- else that parser itself.
 */
function parserFor(projectScope: P.Scope, path: string, contents: string): SP.SpellParser {
  const parser = projectScope.parser as SP.SpellParser
  const lang = SP.Language.langOfFile(path)
  const form = SP.formOfText(contents)
  return parser.twinFor(lang ? SP.Language.for(lang) : (parser.language ?? SP.Language.default), form)
}

/** Same as `summarize()`, for a `P.IncrementalProject`. */
export function summarizeIncremental(project: P.IncrementalProject): SpellProjectSummary {
  return project.files.map(({ path, parse }) => ({
    path,
    compiled: (P.JSWriter.instance.writeMatch(parse!.match) as string | undefined) ?? "",
    errors: describeParseErrors(parse!.match),
    warnings: describeWarnings(parse!.match)
  }))
}

/** One spell file to parse. */
export type SpellSourceFile = {
  /** Project-relative path, e.g. `/Card.spell`. */
  path: string
  /** File text. */
  contents: string
}

/** Result of `parseSpellProject()`. */
export type ParsedSpellProject = {
  /** Shared project scope, e.g. to inspect declared types / rules. */
  scope: P.ProjectScope
  /** Per-file results, in parse order. */
  files: Array<{
    path: string
    contents: string
    scope: P.FileScope
    match: P.Match | undefined
    compiled: string
    errors: string[]
    warnings: string[]
    parseMsec: number
    compileMsec: number
  }>
}

/** Result of `summarize()`. */
export type SpellProjectSummary = Array<{ path: string; compiled: string; errors: string[]; warnings: string[] }>
