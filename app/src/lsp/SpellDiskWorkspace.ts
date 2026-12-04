import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs"
import { basename, dirname, resolve } from "path"
import { fileURLToPath, pathToFileURL } from "url"

import { SP } from "spell/parser/spell"
import { writeSpellVersion } from "spell/parser/spell/node/projectFile"
import environment from "spell/app/spaces/server/node/environment"
import { diskFetch, installDiskFetch, locationForDiskPath } from "spell/app/spaces/server/node/projects/disk-fetch"
import { LSP } from "spell/app/lsp"

/**
 * The stdio language server's view of the editor's files:
 * the same `SP.SpellProject` / `SP.SpellFile` the app uses, loading from disk.
 * - Maps editor document URIs <=> `SpellFile`s (`LSP.FileAddresses`).
 * - A file's project is the nearest folder with a project file:  see `locationForDiskPath()`.
 * - A project it imports that was never compiled is compiled first, before the project parses:
 *   its built files are what the import reads (epic `elemental-spell` C13) -- see `compileNeverCompiled()`.
 * - Open documents' text wins over disk:  it goes through `project.updateText()`, as the app's editor's does.
 * - Every method that changes anything returns the spell files whose parse changed,
 *   so the server can publish their diagnostics.
 * - SIDE EFFECT (constructor):  makes EVERY `LoadableFile` load from disk -- see `installDiskFetch()`.
 * - NOTE: node-only, so deliberately NOT in the `spell/app/lsp` barrel:  import it from this file.
 */
export class SpellDiskWorkspace implements LSP.FileAddresses {
  /** Latest text of each open document, by URI. */
  #openText = new Map<string, string>()
  /** URI for each file we've mapped, by `file.path` -- the one the editor sent, if it has one. */
  #uriByPath = new Map<string, string>()
  /** `SpellFile` for each URI we've mapped, or `null` if it isn't one. */
  #fileByUri = new Map<string, SP.SpellFile | null>()
  /** First full parse of each project we've seen:  resolves once it's done, successfully or not. */
  #firstParses = new Map<SP.SpellProject, Promise<void>>()

  /** SIDE EFFECT:  `installDiskFetch()`. */
  constructor() {
    installDiskFetch()
  }

  ////////////////
  // ## Files
  ////////////////

  /**
   * `SpellFile` for document `uri`, or `undefined` if it isn't a `.spell` file on disk we can place in a project.
   * - Cached per URI:  finding the project looks for a project file up the folder tree.
   */
  fileFor(uri: string): SP.SpellFile | undefined {
    let file = this.#fileByUri.get(uri)
    if (file === undefined) {
      const location = uri.startsWith("file:") ? locationForDiskPath(fileURLToPath(uri)) : undefined
      file = location?.isSpellFile ? new SP.SpellFile(location.path) : null
      this.#fileByUri.set(uri, file)
      if (file) this.#uriByPath.set(file.path, uri)
    }
    return file ?? undefined
  }

  /** URI for `file`:  the one the editor sent, else its `file:` URL on disk;  for a project, its folder's. */
  uriFor(file: SP.SpellFile | SP.SpellJSFile | SP.SpellProject): string {
    let uri = this.#uriByPath.get(file.path)
    if (!uri) {
      uri = pathToFileURL(file.location.serverPath).href
      this.#uriByPath.set(file.path, uri)
    }
    return uri
  }

  /**
   * URI and text of spell file `path`, which no project holds:  a built-in template's source, in the core's
   * `templates/` folder (`SP.builtInTemplateFileFor()`), so hover and go-to open it (epic `elemental-spell` C20).
   * - `undefined` for any other path, or one not on disk.
   */
  sourceFor(path: string): { uri: string; text: string } | undefined {
    const name = SP.builtInTemplateFileFor(path)
    const diskPath = name && resolve(environment.coreDir, "templates", name)
    if (!diskPath || !existsSync(diskPath)) return undefined
    return { uri: pathToFileURL(diskPath).href, text: readFileSync(diskPath, "utf8") }
  }

  /**
   * Javascript of the code file compiled spell imports as `module`, for `call native` (epic `from-console` P10):
   * `@spell/native/owen@spell/clipboard/clipboard.ts` => `clipboard.ts` from disk, its types taken out.
   * - What VS Code's runner links in (`spell/codeFile`), as the editor's runner links what the page server makes of it:
   *   the same `codeFileAsJavascript()`.
   * - Read afresh each time, so an edit to it shows on the next run.
   * - throws `MissingResourceError` when it's not on disk, esbuild's error when it isn't valid TypeScript
   */
  async codeFileJavascript(module: string): Promise<string> {
    const path = SP.SpellUrls.codeFilePathFor(module)
    const code = await diskFetch<string>({ url: SP.SpellUrls.fileUrl(path) })
    // loaded when asked:  its file brings esbuild and Solid's compiler, which nothing else here needs
    const { codeFileAsJavascript } = await import("spell/parser/spell/node/buildTsx")
    // bundled with what it imports by a relative path, as the page server's is
    return codeFileAsJavascript(code, { filename: basename(path), path: new SP.SpellLocation(path).serverPath })
  }

  ////////////////
  // ## Changes
  ////////////////

  /**
   * Document `uri` opened, or changed, to `text`.
   * - The first file of a project parses that whole project from disk, then applies `text`.
   * - Returns the spell files whose parse changed -- all of the project's, the first time.
   */
  async update(uri: string, text: string): Promise<SP.SpellFile[]> {
    const file = this.fileFor(uri)
    if (!file) return []
    this.#openText.set(uri, text)
    const { project } = file
    const isFirst = !this.#firstParses.has(project)
    await this.parseOnce(project)
    // Another change may have come in while we waited:  apply the latest.
    const changed = await project.updateText(file, this.#openText.get(uri) ?? text)
    return isFirst ? project.spellFiles : changed
  }

  /** Document `uri` closed:  its file goes back to what's on disk. */
  async close(uri: string): Promise<SP.SpellFile[]> {
    const file = this.fileFor(uri)
    this.#openText.delete(uri)
    if (!file || !this.#firstParses.has(file.project)) return []
    return this.reloadFromDisk(file)
  }

  /**
   * A file changed on disk, e.g. a `git checkout`, or another editor saved it.
   * - a project file, or a `.spell` file appearing / disappearing:  the file list may have changed,
   *   so the project re-reads its index and parses from scratch.
   * - A `.spell` file that isn't open:  reloads it.
   * - An open one keeps the editor's text.
   */
  async diskChanged(uri: string, change: LSP.DiskChange): Promise<SP.SpellFile[]> {
    const path = uri.startsWith("file:") ? fileURLToPath(uri) : undefined
    const location = path ? locationForDiskPath(path) : undefined
    if (!path || !location) return []
    const project = new SP.SpellProject(location.projectId)
    if (!this.#firstParses.has(project)) return []

    if (SP.isProjectFile(basename(path)) || (location.isSpellFile && change !== "changed")) {
      this.#fileByUri.clear()
      return this.refresh(project)
    }
    if (!location.isSpellFile || this.#openText.has(uri)) return []
    return this.reloadFromDisk(new SP.SpellFile(location.path))
  }

  /**
   * Parse `project` if we haven't yet, and keep it up to date from then on, as its files change on disk.
   * - e.g. a project another one imports, which no open file belongs to
   * - See `diskChanged()`.
   */
  track(project: SP.SpellProject): Promise<void> {
    return this.parseOnce(project)
  }

  ////////////////
  // ## Upgrading old Spell
  ////////////////

  /**
   * Bring `project` up to date on disk (epic `language` P68):  each of its files with Spell's old forms rewritten the new
   * way (`SP.OldForms`), then its project file naming the Spell it now matches (`writeSpellVersion()`).
   * - The same rewrite `spell upgrade` makes;  for the language server's notice, and `spell.upgradeOnOpen`.
   * - Writes the files, NOT the editor's copies:  an open file reloads from disk, as the editor sees it change.
   * - Not a test project's:  they stay frozen.
   * - Returns how many old forms it rewrote.
   */
  upgrade(project: SP.SpellProject): number {
    const folder = new SP.SpellLocation(project.projectId).serverPath
    if (folder.startsWith(environment.testFilesRoot)) return 0
    let count = 0
    for (const file of project.spellFiles) {
      const uses = SP.OldForms.uses(file)
      if (!uses.length) continue
      writeFileSync(file.location.serverPath, SP.OldForms.upgraded(file.parseText, uses))
      count += uses.length
    }
    if (writeSpellVersion(folder) && project.contents) project.contents.spellVersion = SP.SPELL_VERSION
    return count
  }

  ////////////////
  // ## Scope packs
  ////////////////

  /**
   * Write `project`'s scope pack, `<Project>.scopes.js` (`SpellProject.scopesFile`) -- see `LSP.ScopePack`.
   * - Parses -- and tracks -- each project it imports compiled first, to show their sources.
   * - SIDE EFFECT:  makes its folder, if there's none yet.
   * - Returns the path written.
   */
  async writeScopes(project: SP.SpellProject, explorer: LSP.ScopeExplorer): Promise<string> {
    await this.track(project)
    for (const imported of LSP.ScopeExplorer.importedProjects(project)) await this.track(imported)
    const path = project.scopesFile.location.serverPath
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, LSP.scopePackScript(explorer.exportPack(project)))
    return path
  }

  /** Parse `project` from scratch if we haven't yet.  Resolves once that's done, successfully or not. */
  private parseOnce(project: SP.SpellProject): Promise<void> {
    let firstParse = this.#firstParses.get(project)
    if (!firstParse) {
      firstParse = this.parseProject(project)
      this.#firstParses.set(project, firstParse)
    }
    return firstParse
  }

  /**
   * Has `project` never been compiled:  no `<Project>.spell.js` or `<Project>.declarations.json5` in its build folder?
   * - A project that imports it reads those files, so it can't parse until they're there.
   */
  static isNeverCompiled(project: SP.SpellProject): boolean {
    return [project.outputFile, project.declarationsFile].some((file) => !existsSync(file.location.serverPath))
  }

  /**
   * Compile each project `project` imports -- and what THEY import, first -- that was never compiled:
   * so a fresh checkout's editor reads an import nobody compiled yet, as `spell` commands do
   * (`CliSession.compileImports()`, which also recompiles stale ones on request).
   * - SIDE EFFECT:  writes each one's built files.
   * - NEVER throws:  an import that won't compile stays as it was, and the project's parse says so.
   */
  async compileNeverCompiled(project: SP.SpellProject, seen = new Set<SP.SpellProject>()): Promise<void> {
    try {
      await project.load(undefined)
    } catch {
      return
    }
    for (const imported of LSP.ScopeExplorer.importedProjects(project)) {
      if (seen.has(imported)) continue
      seen.add(imported)
      await this.compileNeverCompiled(imported, seen)
      if (SpellDiskWorkspace.isNeverCompiled(imported)) await imported.compile().catch(() => undefined)
    }
  }

  /**
   * Parse `project` (from scratch unless its incremental parse is good), after compiling its never-compiled imports.
   * - A crash is left in `project.parseError`.
   */
  private async parseProject(project: SP.SpellProject): Promise<void> {
    await this.compileNeverCompiled(project)
    await project.parse().catch(() => undefined)
  }

  /** Re-read `project`'s index -- which drops its incremental parse -- and parse it from scratch. */
  private async refresh(project: SP.SpellProject): Promise<SP.SpellFile[]> {
    await project.reload(undefined).catch(() => undefined)
    await this.parseProject(project)
    return project.spellFiles
  }

  /** Reload `file` from disk and re-parse whatever that changes. */
  private async reloadFromDisk(file: SP.SpellFile): Promise<SP.SpellFile[]> {
    try {
      await file.reload(undefined)
    } catch {
      return []
    }
    return file.project.updateText(file, file.contents ?? "")
  }
}
