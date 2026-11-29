import { fileURLToPath } from "url"
import { DiagnosticSeverity } from "vscode-languageserver"

import { pathInside } from "spell/server/RealPath"
import { SP } from "spell/parser/spell"
import { LSP } from "spell/app/lsp"
import { SpellDiskWorkspace } from "spell/app/lsp/SpellDiskWorkspace"
import { CLI } from "spell/app/cli"

/**
 * One run of a `spell` command:  its flags, and spell loaded from disk -- what every command needs.
 * - Loads projects through the language server's `SpellDiskWorkspace`, and answers questions about them
 *   with its `SpellLanguageService`, so the CLI sees exactly what an editor does.
 * - Output goes straight to `process.stdout` / `stderr`:  `console.*` is spell's logging, see `consoleGuard.ts`.
 * - SIDE EFFECT (constructor):  makes EVERY `LoadableFile` load from disk -- see `installDiskFetch()`.
 */
export class CliSession {
  /** Flags for this run. */
  declare options: CLI.GlobalOptions
  /** Loads projects from disk, and keeps each parsed once. */
  declare workspace: SpellDiskWorkspace
  /** Answers questions about parsed files, e.g. their errors, as the language server would. */
  declare service: LSP.SpellLanguageService
  /** Builds the Type Explorer's tree -- made on first use, see `explorer`. */
  #explorer?: LSP.ScopeExplorer

  constructor(options: CLI.GlobalOptions = {}) {
    this.options = options
    this.workspace = new SpellDiskWorkspace()
    this.service = new LSP.SpellLanguageService(this.workspace)
  }

  /** Builds the Type Explorer's tree, e.g. for `spell describe`. */
  get explorer(): LSP.ScopeExplorer {
    return (this.#explorer ??= new LSP.ScopeExplorer(this.service))
  }

  /**
   * Can we ask questions and draw screens?
   * - Screens draw on STDERR, so `spell compile --stdout | less` can still ask which project.
   */
  get isInteractive(): boolean {
    return !!process.stdin.isTTY && !!process.stderr.isTTY
  }

  ////////////////
  // ## Projects
  ////////////////

  /**
   * What `args` name, in order, with each bare root turned into its projects -- see `projectsFor()`.
   * - No `args`:  see `defaultProject()`.
   * - Throws `CLI.CliError` for anything it can't place.
   */
  async projects(args: string[]): Promise<CLI.ResolvedProject[]> {
    const projects: CLI.ResolvedProject[] = []
    for (const arg of args.length ? args : [await this.defaultProject()]) {
      const resolved = await CLI.resolveProject(arg)
      if (resolved.kind !== "root") {
        projects.push(resolved)
        continue
      }
      for (const projectId of await this.projectsFor(resolved)) {
        projects.push({ kind: "project", arg: projectId, project: new SP.SpellProject(projectId) })
      }
    }
    return projects
  }

  /**
   * The project when none was given:
   * - In a project's folder, or below it:  that project, `@here`.
   * - Otherwise, in a terminal:  ask, at a `<ProjectPrompt>`.  Throws `CLI.CliError` if cancelled.
   * - Otherwise:  throws `CLI.CliError`, saying to name one.
   */
  async defaultProject(): Promise<string> {
    if (CLI.projectDirAbove(process.cwd())) return CLI.HERE_ARG
    if (!this.isInteractive) {
      throw new CLI.CliError("No spell project here -- name one, e.g. @spell/examples/Solitaire, or `spell projects`")
    }
    const picked = await CLI.promptForProject()
    if (!picked) throw new CLI.CliError("Cancelled")
    return picked
  }

  /**
   * Which of `root`'s projects to use.
   * - Just one:  that one.
   * - `--all`:  all of them.
   * - Otherwise we ask, with "All projects" first -- or, with no terminal to ask on, throw listing them.
   */
  async projectsFor(root: Extract<CLI.CliProject, { kind: "root" }>): Promise<string[]> {
    const { projectIds } = root
    if (!projectIds.length) throw new CLI.CliError(`No projects in ${root.title}`)
    if (projectIds.length === 1 || this.options.all) return projectIds
    if (!this.isInteractive) {
      const list = projectIds.map((projectId) => `  ${projectId}`)
      throw new CLI.CliError([`${root.arg} holds several projects -- name one, or pass --all:`, ...list].join("\n"))
    }
    const picked = await CLI.pickProjects(root)
    if (!picked.length) throw new CLI.CliError("Cancelled")
    return picked
  }

  ////////////////
  // ## Parsing
  ////////////////

  /**
   * Parse `project` once, after compiling whatever it imports that's never been compiled, or is out of date -- see
   * `compileImports()`.
   * - Out of date too:  a compiled import is read from its declarations, which say what its places' lines say (what a
   *   list filters and sorts by);  read stale, a read the import's place now takes is an error here.
   * - A crash is left in `project.parseError`, NOT thrown.
   */
  async parse(project: SP.SpellProject, status?: CLI.StatusReporter): Promise<void> {
    await this.compileImports(project, status, { stale: true })
    await this.workspace.track(project)
  }

  /**
   * Compile each project `project` imports -- and what THEY import -- which has no `<Project>.spell.js` or
   * `<Project>.declarations.json5` yet:  both are in its build folder, never committed.
   * - Why:  a compiled import is read from those files, so parsing `project` fails without them.
   * - NOTE: an existing one is used as is, even if its sources have changed since -- unless:
   *   - `stale` (`spell compile --stale`, and every `parse()`:  `spell lint` and the rest):  recompiles those that are
   *     out of date, see `CLI.staleBecause()`
   *   - `force` (`spell compile --force`):  recompiles them all
   *   - either way, what they import first
   * - Shows each on `status`, if given.
   * - Compiled as a built site's (`compiledFor: "built"`), as `spell compile` compiles.
   */
  async compileImports(
    project: SP.SpellProject,
    status?: CLI.StatusReporter,
    { force = false, stale = false }: { force?: boolean; stale?: boolean } = {},
    seen = new Set<SP.SpellProject>()
  ) {
    await project.load(undefined)
    for (const imported of LSP.ScopeExplorer.importedProjects(project)) {
      if (seen.has(imported)) continue
      seen.add(imported)
      // what it imports first:  with `stale`, a rebuilt import makes this one out of date too
      await this.compileImports(imported, status, { force, stale }, seen)
      const why = force
        ? "forced"
        : stale
          ? await CLI.staleBecause(imported)
          : SpellDiskWorkspace.isNeverCompiled(imported)
            ? "never compiled"
            : undefined
      if (!why) continue

      const row = status?.start(`${imported.projectId}  (imported by ${project.projectName})`)
      // what it's built from, kept beside its build for `--stale` (`CLI.staleBecause()`)
      const fingerprint = await CLI.fingerprintOf(imported)
      // read by what imports it, never shown in an editor:  no editor text (`compiledFor`)
      await imported.compile(undefined, { compiledFor: "built" })
      CLI.writeFingerprint(imported, fingerprint)
      const wrote = `wrote ${this.relative(imported.outputFile.location.serverPath)}`
      if (row) this.report(status!, row, imported, { note: `${why} · ${wrote}` })
    }
  }

  /**
   * Parse each project `project` imports compiled, from its own sources -- see `ScopeExplorer.importedProjects()`.
   * - Why:  a compiled import's scope holds just its declarations, so the Type Explorer tree, hover and
   *   `workspaceSymbols()` (`spell explain`) need its own parse to show it.
   */
  async parseImports(project: SP.SpellProject): Promise<void> {
    for (const imported of LSP.ScopeExplorer.importedProjects(project)) await this.workspace.track(imported)
  }

  /**
   * `project`'s Type Explorer tree, once it -- and every project it imports -- has parsed.
   * - Shows parsing progress only in a terminal, and clears it off once done:  it isn't the output.
   */
  async scopeTree(project: SP.SpellProject): Promise<LSP.ScopeNode> {
    const status = this.isInteractive ? new CLI.StatusReporter(true) : undefined
    const row = status?.start(`Parsing ${project.projectId}`)
    try {
      await this.parse(project, status)
      await this.parseImports(project)
      if (row) status!.done(row, "ok")
    } finally {
      status?.finish({ clear: true })
    }
    return this.explorer.tree(project)
  }

  /**
   * Where node or member `path` of `project`'s `tree` is declared -- `undefined` if it isn't in a file,
   * e.g. a built-in.  See `CLI.declaredAt()`.
   */
  declaredAt(project: SP.SpellProject, tree: LSP.ScopeNode, path: string): CLI.DeclaredAt | undefined {
    return CLI.declaredAt(tree, path, this.explorer.details(project, path))
  }

  /** `at` as people read it:  `path:line`, the path relative to the current folder. */
  whereIs({ uri, line }: CLI.DeclaredAt): string {
    return `${this.relative(fileURLToPath(uri))}:${line}`
  }

  /**
   * Options for describing `project`'s `tree` as text -- see `CLI.describeOverview()`:
   * `options`, plus how to find each thing's details, and where it's declared.
   */
  describeOptions(
    project: SP.SpellProject,
    tree: LSP.ScopeNode,
    options: Omit<CLI.DescribeTextOptions, "detailsOf" | "whereIs">
  ): CLI.DescribeTextOptions {
    return {
      ...options,
      detailsOf: (path) => this.explorer.details(project, path),
      whereIs: (path) => {
        const at = this.declaredAt(project, tree, path)
        return at && this.whereIs(at)
      }
    }
  }

  ////////////////
  // ## Problems
  ////////////////

  /**
   * Errors in `project` -- or only those in `file`, if given -- as an editor would show them.
   * - A parse which crashed outright is ONE problem, with no file:  the editor shows it atop every file.
   */
  problems(project: SP.SpellProject, file?: SP.SpellFile): CLI.Problem[] {
    const { projectId, parseError } = project
    if (parseError) return [{ project: projectId, message: `Parser crashed:  ${parseError}` }]
    return this.diagnosticsOf(project, file, DiagnosticSeverity.Error)
  }

  /**
   * Warnings in `project` -- or only those in `file`, if given -- as an editor would show them,
   * e.g. a property with no type (`SP.SpellWarnings`).
   * - NEVER errors:  listed, but no command counts them, nor exits on them.
   * - None from a parse which crashed:  `problems()` says so.
   */
  warnings(project: SP.SpellProject, file?: SP.SpellFile): CLI.Problem[] {
    if (project.parseError) return []
    return this.diagnosticsOf(project, file, DiagnosticSeverity.Warning).map((it) => ({ ...it, severity: "warning" }))
  }

  /** `project`'s diagnostics of `severity`, as problems -- only `file`'s, if given. */
  private diagnosticsOf(
    { projectId, spellFiles }: SP.SpellProject,
    file: SP.SpellFile | undefined,
    severity: DiagnosticSeverity
  ): CLI.Problem[] {
    return (file ? [file] : spellFiles).flatMap((it) =>
      this.service.diagnostics(it).flatMap(({ range: { start }, message, severity: its, code, codeDescription }) => {
        if (its !== severity) return []
        const path = it.location.serverPath
        const text = typeof message === "string" ? message : message.value
        const coded = code !== undefined && codeDescription ? { code: String(code), href: codeDescription.href } : {}
        return [
          { project: projectId, path, line: start.line + 1, column: start.character + 1, message: text, ...coded }
        ]
      })
    )
  }

  /**
   * `problem` on one line:  `path:line:col  message`, which terminals and editors can click.
   * - A warning says so:  `path:line:col  warning:  message`.
   * - A lint rule's problem names it last:  `...  message  (description-before-example)`.
   * - A coded one, its code and the page with its fix:  `...  message  (S014:  http://localhost:4747/...#s014)`.
   * - Its path is relative to the current folder.
   */
  problemLine({ project, path, line, column, message: _message, severity, rule, code, href }: CLI.Problem): string {
    const named = rule ?? (code && href ? `${code}:  ${href}` : code)
    const message = (severity === "warning" ? `warning:  ${_message}` : _message) + (named ? `  (${named})` : "")
    return path ? `${this.relative(path)}:${line}:${column}  ${message}` : `${project}:  ${message}`
  }

  /**
   * Finish `row` for `project` -- or just its `file`:  ok, or how many errors, listing them under it.
   * - Its warnings follow, counted and listed too -- but they never make it `"errors"`, nor are they returned.
   * - `note` follows the counts, e.g. where the output went.
   * - `list: false` leaves the errors and warnings out, e.g. when they're printed elsewhere.
   * - `details`:  more lines under it, after them, e.g. `tsc`'s on a `ts/solid` target -- not counted.
   * - Returns its problems:  its errors.
   */
  report(
    status: CLI.StatusReporter,
    row: CLI.StatusRow,
    project: SP.SpellProject,
    {
      note,
      file,
      list = true,
      details: more = []
    }: { note?: string; file?: SP.SpellFile; list?: boolean; details?: string[] } = {}
  ): CLI.Problem[] {
    const problems = this.problems(project, file)
    const warnings = this.warnings(project, file)
    const counts = [
      problems.length && `${problems.length} error${problems.length === 1 ? "" : "s"}`,
      warnings.length && `${warnings.length} warning${warnings.length === 1 ? "" : "s"}`
    ]
    const listed = list ? [...problems, ...warnings].map((problem) => this.problemLine(problem)) : []
    const details = [...listed, ...more]
    status.done(
      row,
      problems.length ? "errors" : "ok",
      [...counts, note].filter(Boolean).join(" · "),
      details.length ? details : undefined
    )
    return problems
  }

  ////////////////
  // ## Output
  ////////////////

  /** Write `text` to stdout, on its own line. */
  out(text: string): void {
    process.stdout.write(text.endsWith("\n") ? text : `${text}\n`)
  }

  /** Write `text` to stderr, on its own line. */
  err(text: string): void {
    process.stderr.write(text.endsWith("\n") ? text : `${text}\n`)
  }

  /** `path` relative to the current folder, if it's under it. */
  relative(path: string): string {
    return pathInside(process.cwd(), path) ?? path
  }
}
